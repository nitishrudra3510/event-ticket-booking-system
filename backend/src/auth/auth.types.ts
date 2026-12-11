import type { UserRole as PrismaUserRole } from "../generated/prisma/client";

export type UserRole = PrismaUserRole;

export function isUserRole(value: unknown): value is UserRole {
  return value === "USER" || value === "ADMIN";
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: Date;
  updatedAt: Date;
}

export type SafeUser = Pick<
  UserRecord,
  "id" | "name" | "email" | "role" | "createdAt"
>;

export type NewUser = Pick<UserRecord, "name" | "email" | "passwordHash">;

export interface UserRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  create(user: NewUser): Promise<UserRecord>;
}

export interface AuthenticatedUser {
  id: string;
  role: UserRole;
}
