import type { PrismaClient } from "../generated/prisma/client";
import type { NewUser, UserRecord, UserRepository } from "./auth.types";

export class PrismaUserRepository implements UserRepository {
  constructor(private readonly prisma: PrismaClient) {}

  findByEmail(email: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  create(user: NewUser): Promise<UserRecord> {
    return this.prisma.user.create({ data: user });
  }
}
