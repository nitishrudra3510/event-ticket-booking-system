import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import {
  bootstrapAdminAccount,
  parseAdminBootstrapCredentials,
  type AdminBootstrapRepository
} from "../src/auth/admin-bootstrap";

type StoredAccount = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: "USER" | "ADMIN";
};

const validEnvironment = {
  ADMIN_EMAIL: "First.Admin@example.com",
  ADMIN_PASSWORD: randomBytes(24).toString("base64url")
};

function createFixture() {
  const users = new Map<string, StoredAccount>();
  const repository: AdminBootstrapRepository = {
    findByEmail: jest.fn(async (email) => {
      const user = users.get(email);
      return user ? { id: user.id } : null;
    }),
    createAdmin: jest.fn(async (input) => {
      if (users.has(input.email)) {
        throw { code: "P2002" };
      }

      const user: StoredAccount = { id: randomUUID(), ...input };
      users.set(user.email, user);
      return { id: user.id };
    })
  };

  return { repository, users };
}

describe("admin account bootstrap", () => {
  it("creates a normalized account with the ADMIN role", async () => {
    const credentials = parseAdminBootstrapCredentials(validEnvironment);
    const { repository, users } = createFixture();

    await expect(
      bootstrapAdminAccount(credentials, repository)
    ).resolves.toBe("created");

    expect(users.get("first.admin@example.com")).toMatchObject({
      name: "Administrator",
      email: "first.admin@example.com",
      role: "ADMIN"
    });
  });

  it("is idempotent when run more than once", async () => {
    const credentials = parseAdminBootstrapCredentials(validEnvironment);
    const { repository } = createFixture();

    await bootstrapAdminAccount(credentials, repository);
    await expect(
      bootstrapAdminAccount(credentials, repository)
    ).resolves.toBe("already-exists");

    expect(repository.createAdmin).toHaveBeenCalledTimes(1);
  });

  it("does not promote or overwrite an existing account", async () => {
    const credentials = parseAdminBootstrapCredentials(validEnvironment);
    const { repository, users } = createFixture();
    const existing = {
      id: randomUUID(),
      name: "Existing User",
      email: "first.admin@example.com",
      passwordHash: "existing-password-hash",
      role: "USER" as const
    };
    users.set(existing.email, existing);

    await expect(
      bootstrapAdminAccount(credentials, repository)
    ).resolves.toBe("already-exists");

    expect(users.get(existing.email)).toEqual(existing);
    expect(repository.createAdmin).not.toHaveBeenCalled();
  });

  it.each([
    [
      {
        ADMIN_EMAIL: "not-an-email",
        ADMIN_PASSWORD: validEnvironment.ADMIN_PASSWORD
      }
    ],
    [{ ADMIN_EMAIL: "admin@example.com", ADMIN_PASSWORD: "" }],
    [{ ADMIN_EMAIL: "admin@example.com", ADMIN_PASSWORD: "x".repeat(73) }],
    [{}]
  ])("rejects invalid bootstrap credentials", (environment) => {
    expect(() => parseAdminBootstrapCredentials(environment)).toThrow(
      "ADMIN_EMAIL must be valid and ADMIN_PASSWORD must be non-empty and at most 72 UTF-8 bytes"
    );
  });

  it("stores a bcrypt hash that verifies against the provided password", async () => {
    const credentials = parseAdminBootstrapCredentials(validEnvironment);
    const { repository, users } = createFixture();

    await bootstrapAdminAccount(credentials, repository);

    const stored = users.get("first.admin@example.com");
    expect(stored?.passwordHash).not.toBe(validEnvironment.ADMIN_PASSWORD);
    await expect(
      bcrypt.compare(validEnvironment.ADMIN_PASSWORD, stored!.passwordHash)
    ).resolves.toBe(true);
  });
});
