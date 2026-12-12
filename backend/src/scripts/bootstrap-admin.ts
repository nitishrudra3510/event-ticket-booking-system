import "dotenv/config";
import {
  bootstrapAdminAccount,
  InvalidAdminBootstrapCredentialsError,
  parseAdminBootstrapCredentials
} from "../auth/admin-bootstrap";
import { createPrismaClient } from "../db/prisma";

function getErrorCode(error: unknown): string | undefined {
  if (
    typeof error !== "object" ||
    error === null ||
    !("code" in error) ||
    typeof error.code !== "string" ||
    !/^[A-Z0-9_]+$/.test(error.code)
  ) {
    return undefined;
  }

  return error.code;
}

async function main(): Promise<void> {
  const credentials = parseAdminBootstrapCredentials(process.env);
  const prisma = createPrismaClient();

  try {
    const result = await bootstrapAdminAccount(credentials, {
      findByEmail: (email) =>
        prisma.user.findUnique({ where: { email }, select: { id: true } }),
      createAdmin: (input) =>
        prisma.user.create({ data: input, select: { id: true } })
    });

    console.log(
      result === "created"
        ? "Admin account created."
        : "Admin account already exists; no changes made."
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  if (error instanceof InvalidAdminBootstrapCredentialsError) {
    console.error(error.message);
  } else {
    const code = getErrorCode(error);
    console.error(
      code
        ? `Admin bootstrap failed with error code ${code}. Check database connectivity and Prisma migrations; no credentials were printed.`
        : "Admin bootstrap failed. Check database connectivity and Prisma migrations; no credentials were printed."
    );
  }
  process.exitCode = 1;
});
