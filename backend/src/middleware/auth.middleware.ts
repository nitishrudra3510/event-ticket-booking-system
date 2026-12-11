import type { RequestHandler } from "express";
import jwt from "jsonwebtoken";
import { isUserRole, type UserRole } from "../auth/auth.types";
import { sendApiError } from "../http/api-error";

export function createAuthenticateToken(jwtSecret: string): RequestHandler {
  if (!jwtSecret.trim()) {
    throw new Error("JWT_SECRET must be configured");
  }

  return (req, res, next) => {
    const authorization = req.get("authorization");
    const [scheme, token, ...extraParts] = authorization?.trim().split(/\s+/) ?? [];
    if (
      scheme?.toLowerCase() !== "bearer" ||
      !token ||
      extraParts.length > 0
    ) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Bearer token is required");
      return;
    }

    let payload: string | jwt.JwtPayload;
    try {
      payload = jwt.verify(token, jwtSecret, { algorithms: ["HS256"] });
    } catch {
      sendApiError(res, 401, "INVALID_TOKEN", "Bearer token is invalid");
      return;
    }

    if (
      typeof payload === "string" ||
      typeof payload.sub !== "string" ||
      !isUserRole(payload.role)
    ) {
      sendApiError(res, 401, "INVALID_TOKEN", "Bearer token is invalid");
      return;
    }

    req.authUser = { id: payload.sub, role: payload.role };
    next();
  };
}

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, res, next) => {
    if (!req.authUser) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Authentication is required");
      return;
    }

    if (!roles.includes(req.authUser.role)) {
      sendApiError(res, 403, "FORBIDDEN", "You do not have permission");
      return;
    }

    next();
  };
}
