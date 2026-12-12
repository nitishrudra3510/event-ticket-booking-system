import { validateRegisterInput } from "./auth.validators";
import { hashPassword } from "./password";

export interface AdminBootstrapEnvironment {
  ADMIN_EMAIL?: string;
  ADMIN_PASSWORD?: string;
}

export interface AdminBootstrapCredentials {
  email: string;
  password: string;
}

export interface AdminBootstrapRepository {
  findByEmail(email: string): Promise<{ id: string } | null>;
  createAdmin(input: {
    name: string;
    email: string;
    passwordHash: string;
    role: "ADMIN";
  }): Promise<{ id: string }>;
}

export class InvalidAdminBootstrapCredentialsError extends Error {
  constructor() {
    super(
      "ADMIN_EMAIL must be valid and ADMIN_PASSWORD must be non-empty and at most 72 UTF-8 bytes"
    );
    this.name = "InvalidAdminBootstrapCredentialsError";
  }
}

export function parseAdminBootstrapCredentials(
  environment: AdminBootstrapEnvironment
): AdminBootstrapCredentials {
  const result = validateRegisterInput({
    name: "Administrator",
    email: environment.ADMIN_EMAIL,
    password: environment.ADMIN_PASSWORD
  });

  if (!result.valid) {
    throw new InvalidAdminBootstrapCredentialsError();
  }

  return {
    email: result.value.email,
    password: result.value.password
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

export async function bootstrapAdminAccount(
  credentials: AdminBootstrapCredentials,
  repository: AdminBootstrapRepository
): Promise<"created" | "already-exists"> {
  if (await repository.findByEmail(credentials.email)) {
    return "already-exists";
  }

  const passwordHash = await hashPassword(credentials.password);

  try {
    await repository.createAdmin({
      name: "Administrator",
      email: credentials.email,
      passwordHash,
      role: "ADMIN"
    });
    return "created";
  } catch (error) {
    if (
      isUniqueConstraintError(error) &&
      (await repository.findByEmail(credentials.email))
    ) {
      return "already-exists";
    }

    throw error;
  }
}
