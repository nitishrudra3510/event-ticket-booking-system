import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";

export function createPrismaClient(
  connectionString = process.env.DATABASE_URL
): PrismaClient {
  if (!connectionString) {
    throw new Error("DATABASE_URL must be configured");
  }

  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}
