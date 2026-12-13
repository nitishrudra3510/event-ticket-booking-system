import type { LoginInput, RegisterInput } from "./auth.types";

export type ValidationResult<T> =
  | { valid: true; value: T }
  | { valid: false };

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeAndValidateEmail(value: unknown): string | undefined {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  return emailPattern.test(email) ? email : undefined;
}

function isValidPassword(password: string): boolean {
  return password.trim().length > 0 && Buffer.byteLength(password, "utf8") <= 72;
}

export function validateRegisterInput(
  input: unknown
): ValidationResult<RegisterInput> {
  if (!isRecord(input)) {
    return { valid: false };
  }

  const name = typeof input.name === "string" ? input.name.trim() : "";
  const email = normalizeAndValidateEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";

  if (!name || !email || !isValidPassword(password)) {
    return { valid: false };
  }

  return { valid: true, value: { name, email, password } };
}

export function validateLoginInput(
  input: unknown
): ValidationResult<LoginInput> {
  if (!isRecord(input)) {
    return { valid: false };
  }

  const email = normalizeAndValidateEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";

  if (!email || !isValidPassword(password)) {
    return { valid: false };
  }

  return { valid: true, value: { email, password } };
}
