import { Router } from "express";
import {
  createAuthenticateToken,
  requireRole
} from "../middleware/auth.middleware";
import { createEventController } from "./event.controller";
import type { EventServiceContract } from "./event.types";

export function createEventRouter(
  service: EventServiceContract,
  jwtSecret: string
): Router {
  const router = Router();
  const controller = createEventController(service);
  const authenticate = createAuthenticateToken(jwtSecret);
  const requireAdmin = requireRole("ADMIN");

  router.get("/", controller.listUpcoming);
  router.post("/", authenticate, requireAdmin, controller.create);
  router.patch("/:id", authenticate, requireAdmin, controller.update);
  router.delete("/:id", authenticate, requireAdmin, controller.remove);
  router.post("/:id/seats", authenticate, requireAdmin, controller.addSeats);

  return router;
}
