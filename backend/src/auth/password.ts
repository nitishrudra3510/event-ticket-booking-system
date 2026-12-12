import bcrypt from "bcrypt";

const passwordSaltRounds = 12;

export function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, passwordSaltRounds);
}
