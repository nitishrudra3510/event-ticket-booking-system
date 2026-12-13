import { Prisma } from "../generated/prisma/client";

export function createConditionalAdminPromotionQuery(id: string) {
  return Prisma.sql`
    UPDATE "User"
    SET "role" = 'ADMIN'::"UserRole"
    WHERE "id" = ${id}::uuid
      AND "role" = 'USER'::"UserRole"
  `;
}
