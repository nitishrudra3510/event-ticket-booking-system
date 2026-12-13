import { rateLimit, type Store } from "express-rate-limit";
import type { RequestHandler } from "express";
import { sendApiError } from "../http/api-error";

export function createLoginRateLimiter(store: Store): RequestHandler {
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    store,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_request, response) => {
      sendApiError(
        response,
        429,
        "RATE_LIMITED",
        "Too many login attempts. Please try again later."
      );
    }
  });

  return (request, response, next) => {
    limiter(request, response, (error?: unknown) => {
      if (error) {
        console.error("Login rate-limit store is unavailable");
        sendApiError(
          response,
          503,
          "RATE_LIMIT_UNAVAILABLE",
          "Login is temporarily unavailable. Please try again later."
        );
        return;
      }

      next();
    });
  };
}
