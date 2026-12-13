import { Router } from "express";
import { createAuthController } from "./auth.controller";
import type { AuthService } from "./auth.service";
import type { Store } from "express-rate-limit";
import { createLoginRateLimiter } from "./login-rate-limiter";

export function createAuthRouter(
  authService: AuthService,
  loginRateLimitStore: Store
): Router {
  const router = Router();
  const controller = createAuthController(authService);
  const loginRateLimiter = createLoginRateLimiter(loginRateLimitStore);

  router.post("/register", controller.register);
  router.post("/login", loginRateLimiter, controller.login);

  return router;
}
