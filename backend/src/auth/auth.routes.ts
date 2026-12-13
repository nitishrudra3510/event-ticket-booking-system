import { rateLimit } from "express-rate-limit";
import { Router } from "express";
import { createAuthController } from "./auth.controller";
import type { AuthService } from "./auth.service";
import { sendApiError } from "../http/api-error";

export function createAuthRouter(authService: AuthService): Router {
  const router = Router();
  const controller = createAuthController(authService);
  const loginRateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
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

  router.post("/register", controller.register);
  router.post("/login", loginRateLimiter, controller.login);

  return router;
}
