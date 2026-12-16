import { Router, type RequestHandler } from "express";
import { createAuthenticateToken, requireRole } from "../middleware/auth.middleware";
import type { AnalyticsService } from "./analytics.service";

export function createAnalyticsRouter(
  service: AnalyticsService,
  jwtSecret: string
): Router {
  const router = Router();
  const authenticate = createAuthenticateToken(jwtSecret);
  router.use(authenticate, requireRole("ADMIN"));
  router.get("/", (async (_req, res, next) => {
    try {
      res.status(200).json({ data: await service.getSummary() });
    } catch (error) {
      next(error);
    }
  }) as RequestHandler);
  return router;
}
