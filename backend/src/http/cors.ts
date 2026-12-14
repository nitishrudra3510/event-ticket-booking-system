import type { RequestHandler } from "express";
import { sendApiError } from "./api-error";

const developmentOrigins = [
  "http://localhost:5173",
  "http://127.0.0.1:5173"
];
const allowedMethods = ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"];
const allowedHeaders = ["authorization", "content-type"];

function parseFrontendOrigin(frontendUrl: string, production: boolean): string {
  let url: URL;
  try {
    url = new URL(frontendUrl);
  } catch {
    throw new Error("FRONTEND_URL must be a valid HTTP(S) origin");
  }

  if (
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    (production && url.protocol !== "https:")
  ) {
    throw new Error("FRONTEND_URL must be a valid HTTP(S) origin");
  }

  return url.origin;
}

function getAllowedOrigins(): Set<string> {
  const isProduction = process.env.NODE_ENV === "production";
  const frontendUrl = process.env.FRONTEND_URL?.trim();
  const origins = new Set<string>();

  if (isProduction && !frontendUrl) {
    throw new Error("FRONTEND_URL must be configured in production");
  }

  if (process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test") {
    developmentOrigins.forEach((origin) => origins.add(origin));
  }

  if (frontendUrl) {
    origins.add(parseFrontendOrigin(frontendUrl, isProduction));
  }

  return origins;
}

function isAllowedPreflightMethod(method: string | undefined): boolean {
  return method === undefined || allowedMethods.includes(method.toUpperCase());
}

function areAllowedPreflightHeaders(headers: string | undefined): boolean {
  return (
    headers === undefined ||
    headers
      .split(",")
      .map((header) => header.trim().toLowerCase())
      .filter(Boolean)
      .every((header) => allowedHeaders.includes(header))
  );
}

export function createCorsMiddleware(): RequestHandler {
  const allowedOrigins = getAllowedOrigins();

  return (request, response, next) => {
    response.vary("Origin");
    const origin = request.get("Origin");

    if (!origin) {
      next();
      return;
    }

    if (!allowedOrigins.has(origin)) {
      sendApiError(
        response,
        403,
        "CORS_ORIGIN_DENIED",
        "Origin is not allowed"
      );
      return;
    }

    if (
      request.method === "OPTIONS" &&
      (!isAllowedPreflightMethod(
        request.get("Access-Control-Request-Method")
      ) ||
        !areAllowedPreflightHeaders(
          request.get("Access-Control-Request-Headers")
        ))
    ) {
      sendApiError(
        response,
        403,
        "CORS_PREFLIGHT_DENIED",
        "Preflight request is not allowed"
      );
      return;
    }

    response.setHeader("Access-Control-Allow-Origin", origin);

    if (request.method === "OPTIONS") {
      response.setHeader("Access-Control-Allow-Methods", allowedMethods.join(", "));
      response.setHeader(
        "Access-Control-Allow-Headers",
        "Authorization, Content-Type"
      );
      response.setHeader("Access-Control-Max-Age", "600");
      response.status(204).end();
      return;
    }

    next();
  };
}
