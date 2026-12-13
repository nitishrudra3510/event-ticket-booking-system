import {
  ADMIN_PROMOTION_USAGE,
  parseAdminPromotionArguments,
  promoteExistingUserToAdmin,
  type AdminPromotionRepository
} from "../src/auth/admin-promotion";
import { createConditionalAdminPromotionQuery } from "../src/auth/admin-promotion-query";

interface StoredAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: string;
  bookings: string[];
  eventIds: string[];
}

const targetEmail = "user@example.com";
const confirmation = `PROMOTE ${targetEmail} TO ADMIN`;

function createAccount(role = "USER"): StoredAccount {
  return {
    id: "user-id",
    name: "Existing User",
    email: targetEmail,
    passwordHash: "unchanged-password-hash",
    role,
    bookings: ["booking-id"],
    eventIds: ["event-id"]
  };
}

function createRepository(
  account: StoredAccount | null,
  beforeConditionalUpdate?: (account: StoredAccount | null) => void
) {
  const repository: AdminPromotionRepository = {
    findByEmail: jest.fn(async (email) =>
      account?.email === email
        ? { id: account.id, role: account.role }
        : null
    ),
    promoteIfUser: jest.fn(async (id) => {
      beforeConditionalUpdate?.(account);
      if (!account || account.id !== id || account.role !== "USER") {
        return 0;
      }

      account.role = "ADMIN";
      return 1;
    })
  };

  return repository;
}

describe("admin promotion request", () => {
  it("normalizes the explicit target email before checking its confirmation phrase", () => {
    expect(
      parseAdminPromotionArguments([
        "--email",
        " USER@EXAMPLE.COM ",
        "--confirm",
        confirmation
      ])
    ).toEqual({ email: targetEmail });
  });

  it("rejects an invalid email", () => {
    expect(() =>
      parseAdminPromotionArguments([
        "--email",
        "invalid-email",
        "--confirm",
        "PROMOTE invalid-email TO ADMIN"
      ])
    ).toThrow("--email must be a valid email address.");
  });

  it("rejects a missing confirmation phrase", () => {
    expect(() =>
      parseAdminPromotionArguments(["--email", targetEmail])
    ).toThrow(ADMIN_PROMOTION_USAGE);
  });

  it("rejects a confirmation phrase that does not match the normalized target", () => {
    expect(() =>
      parseAdminPromotionArguments([
        "--email",
        targetEmail,
        "--confirm",
        "PROMOTE someone-else@example.com TO ADMIN"
      ])
    ).toThrow("--confirm must exactly match");
  });
});

describe("conditional admin role update", () => {
  it("uses a parameterized update that writes only role for a current USER", () => {
    const query = createConditionalAdminPromotionQuery("user-id");

    expect(query.sql).toContain('UPDATE "User"');
    expect(query.sql).toContain('SET "role" = \'ADMIN\'::"UserRole"');
    expect(query.sql).toContain('"id" = ?::uuid');
    expect(query.sql).toContain('"role" = \'USER\'::"UserRole"');
    expect(query.sql).not.toContain("updatedAt");
    expect(query.values).toEqual(["user-id"]);
  });
});

describe("existing user promotion", () => {
  it("changes only the role of an existing USER account", async () => {
    const account = createAccount();
    const before = {
      ...account,
      bookings: [...account.bookings],
      eventIds: [...account.eventIds]
    };
    const repository = createRepository(account);

    await expect(
      promoteExistingUserToAdmin(targetEmail, repository)
    ).resolves.toBe("promoted");

    expect(account).toEqual({ ...before, role: "ADMIN" });
    expect(repository.promoteIfUser).toHaveBeenCalledWith(account.id);
  });

  it("stops without updating when the account does not exist", async () => {
    const repository = createRepository(null);

    await expect(
      promoteExistingUserToAdmin(targetEmail, repository)
    ).resolves.toBe("not-found");

    expect(repository.promoteIfUser).not.toHaveBeenCalled();
  });

  it("leaves an already-admin account unchanged", async () => {
    const account = createAccount("ADMIN");
    const before = { ...account };
    const repository = createRepository(account);

    await expect(
      promoteExistingUserToAdmin(targetEmail, repository)
    ).resolves.toBe("already-admin");

    expect(account).toEqual(before);
    expect(repository.promoteIfUser).not.toHaveBeenCalled();
  });

  it("stops without updating an account with an unexpected role", async () => {
    const account = createAccount("SUSPENDED");
    const before = { ...account };
    const repository = createRepository(account);

    await expect(
      promoteExistingUserToAdmin(targetEmail, repository)
    ).resolves.toBe("unexpected-role");

    expect(account).toEqual(before);
    expect(repository.promoteIfUser).not.toHaveBeenCalled();
  });

  it("does not overwrite a role changed concurrently", async () => {
    const account = createAccount();
    const repository = createRepository(account, (currentAccount) => {
      if (currentAccount) currentAccount.role = "SUSPENDED";
    });

    await expect(
      promoteExistingUserToAdmin(targetEmail, repository)
    ).resolves.toBe("concurrent-change");

    expect(account.role).toBe("SUSPENDED");
    expect(repository.promoteIfUser).toHaveBeenCalledWith(account.id);
  });
});
