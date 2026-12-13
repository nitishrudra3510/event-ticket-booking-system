import "dotenv/config";
import {
  InvalidAdminPromotionRequestError,
  parseAdminPromotionArguments,
  promoteExistingUserToAdmin
} from "../auth/admin-promotion";
import {
  formatPrismaFailure,
  type AdminPromotionOperation
} from "../auth/admin-bootstrap-errors";
import { createConditionalAdminPromotionQuery } from "../auth/admin-promotion-query";
import { createPrismaClient } from "../db/prisma";

async function main(): Promise<void> {
  let operation: AdminPromotionOperation = "validate promotion request";
  let prisma: ReturnType<typeof createPrismaClient> | undefined;

  try {
    const { email } = parseAdminPromotionArguments(process.argv.slice(2));
    operation = "initialize PrismaPg client";
    prisma = createPrismaClient();
    const database = prisma;

    const result = await promoteExistingUserToAdmin(email, {
      findByEmail: (targetEmail) => {
        operation = "look up promotion target";
        return database.user.findUnique({
          where: { email: targetEmail },
          select: { id: true, role: true }
        });
      },
      promoteIfUser: (id) => {
        operation = "conditionally promote administrator";
        return database.$executeRaw(createConditionalAdminPromotionQuery(id));
      }
    });

    switch (result) {
      case "promoted":
        console.log("Existing account promoted to ADMIN.");
        break;
      case "already-admin":
        console.log("Account is already ADMIN; no changes made.");
        break;
      case "not-found":
        console.error("Promotion stopped: account not found.");
        process.exitCode = 1;
        break;
      case "unexpected-role":
        console.error(
          "Promotion stopped: account has an unexpected role; no changes made."
        );
        process.exitCode = 1;
        break;
      case "concurrent-change":
        console.error(
          "Promotion stopped: account changed concurrently; no changes made by this command."
        );
        process.exitCode = 1;
        break;
    }
  } catch (error: unknown) {
    console.error(
      error instanceof InvalidAdminPromotionRequestError
        ? error.message
        : formatPrismaFailure("Admin promotion", operation, error)
    );
    process.exitCode = 1;
  }

  if (prisma) {
    operation = "disconnect PrismaPg client";
    try {
      await prisma.$disconnect();
    } catch (error: unknown) {
      console.error(
        formatPrismaFailure("Admin promotion", operation, error)
      );
      process.exitCode = 1;
    }
  }
}

void main();
