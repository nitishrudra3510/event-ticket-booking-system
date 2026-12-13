import { normalizeAndValidateEmail } from "./auth.validators";

export const ADMIN_PROMOTION_USAGE =
  'Usage: npm run admin:promote -- --email <email> --confirm "PROMOTE <normalized-email> TO ADMIN"';

export interface AdminPromotionRepository {
  findByEmail(email: string): Promise<{ id: string; role: string } | null>;
  promoteIfUser(id: string): Promise<number>;
}

export type AdminPromotionResult =
  | "promoted"
  | "not-found"
  | "already-admin"
  | "unexpected-role"
  | "concurrent-change";

export class InvalidAdminPromotionRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidAdminPromotionRequestError";
  }
}

export function parseAdminPromotionArguments(
  args: readonly string[]
): { email: string } {
  let suppliedEmail: string | undefined;
  let confirmation: string | undefined;

  for (let index = 0; index < args.length; index += 2) {
    const option = args[index];
    const value = args[index + 1];

    if (!value || value.startsWith("--")) {
      throw new InvalidAdminPromotionRequestError(ADMIN_PROMOTION_USAGE);
    }

    if (option === "--email" && suppliedEmail === undefined) {
      suppliedEmail = value;
      continue;
    }

    if (option === "--confirm" && confirmation === undefined) {
      confirmation = value;
      continue;
    }

    throw new InvalidAdminPromotionRequestError(ADMIN_PROMOTION_USAGE);
  }

  if (suppliedEmail === undefined) {
    throw new InvalidAdminPromotionRequestError(ADMIN_PROMOTION_USAGE);
  }

  const email = normalizeAndValidateEmail(suppliedEmail);
  if (!email) {
    throw new InvalidAdminPromotionRequestError(
      "--email must be a valid email address."
    );
  }

  if (confirmation === undefined) {
    throw new InvalidAdminPromotionRequestError(
      '--confirm is required and must exactly match "PROMOTE <normalized-email> TO ADMIN".\n' +
        ADMIN_PROMOTION_USAGE
    );
  }

  if (confirmation !== `PROMOTE ${email} TO ADMIN`) {
    throw new InvalidAdminPromotionRequestError(
      '--confirm must exactly match "PROMOTE <normalized-email> TO ADMIN".'
    );
  }

  return { email };
}

export async function promoteExistingUserToAdmin(
  email: string,
  repository: AdminPromotionRepository
): Promise<AdminPromotionResult> {
  const account = await repository.findByEmail(email);
  if (!account) {
    return "not-found";
  }

  if (account.role === "ADMIN") {
    return "already-admin";
  }

  if (account.role !== "USER") {
    return "unexpected-role";
  }

  const updatedRows = await repository.promoteIfUser(account.id);
  return updatedRows === 1 ? "promoted" : "concurrent-change";
}
