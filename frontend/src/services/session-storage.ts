import type { SafeUser } from "../types/api";

const accessTokenKey = "event-ticket-booking.access-token";
const userKey = "event-ticket-booking.user";

export interface StoredSession {
  accessToken: string;
  user: SafeUser;
}

function isSafeUser(value: unknown): value is SafeUser {
  if (typeof value !== "object" || value === null) return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user.id === "string" &&
    typeof user.name === "string" &&
    typeof user.email === "string" &&
    (user.role === "USER" || user.role === "ADMIN") &&
    typeof user.createdAt === "string"
  );
}

export function readSession(): StoredSession | null {
  const accessToken = localStorage.getItem(accessTokenKey);
  const serializedUser = localStorage.getItem(userKey);
  if (!accessToken || !serializedUser) {
    if (accessToken || serializedUser) clearSession();
    return null;
  }

  try {
    const user: unknown = JSON.parse(serializedUser);
    if (isSafeUser(user)) return { accessToken, user };
  } catch {
    // Discard malformed local session data.
  }

  clearSession();
  return null;
}

export function readAccessToken(): string | null {
  return localStorage.getItem(accessTokenKey);
}

export function writeSession(session: StoredSession): void {
  localStorage.setItem(accessTokenKey, session.accessToken);
  localStorage.setItem(userKey, JSON.stringify(session.user));
}

export function clearSession(): void {
  localStorage.removeItem(accessTokenKey);
  localStorage.removeItem(userKey);
}

export const authExpiredEvent = "ticketing:auth-expired";
