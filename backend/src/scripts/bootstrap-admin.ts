import "dotenv/config";
import {
  bootstrapAdminAccount,
  InvalidAdminBootstrapCredentialsError,
  parseAdminBootstrapCredentials
} from "../auth/admin-bootstrap";
import {
  formatAdminBootstrapFailure,
  type AdminBootstrapOperation
} from "../auth/admin-bootstrap-errors";
import { createPrismaClient } from "../db/prisma";

async function main(): Promise<void> {
  let operation: AdminBootstrapOperation = "validate bootstrap credentials";
  let prisma: ReturnType<typeof createPrismaClient> | undefined;

  try {
    const credentials = parseAdminBootstrapCredentials(process.env);
    operation = "initialize PrismaPg client";
    prisma = createPrismaClient();
    const database = prisma;

    const result = await bootstrapAdminAccount(credentials, {
      findByEmail: (email) => {
        operation = "look up administrator";
        return database.user.findUnique({
          where: { email },
          select: { id: true }
        });
      },
      createAdmin: (input) => {
        operation = "insert administrator";
        return database.user.create({ data: input, select: { id: true } });
      }
    });

    console.log(
      result === "created"
        ? "Admin account created."
        : "Admin account already exists; no changes made."
    );
  } catch (error: unknown) {
    console.error(
      error instanceof InvalidAdminBootstrapCredentialsError
        ? error.message
        : formatAdminBootstrapFailure(operation, error)
    );
    process.exitCode = 1;
  }

  if (prisma) {
    operation = "disconnect PrismaPg client";
    try {
      await prisma.$disconnect();
    } catch (error: unknown) {
      console.error(formatAdminBootstrapFailure(operation, error));
      process.exitCode = 1;
    }
  }
}

void main();
