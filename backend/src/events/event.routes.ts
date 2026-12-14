import { Router } from "express";
import {
  createAuthenticateToken,
  requireRole
} from "../middleware/auth.middleware";
import {
  createAdminEventByIdController,
  createEventController,
  createEventHistoryController
} from "./event.controller";
import type {
  EventHistoryServiceContract,
  EventServiceContract
} from "./event.types";

export function createEventRouter(
  service: EventServiceContract,
  jwtSecret: string,
  historyService?: EventHistoryServiceContract
): Router {
  const router = Router();
  const controller = createEventController(service);
  const authenticate = createAuthenticateToken(jwtSecret);
  const requireAdmin = requireRole("ADMIN");

  if (historyService) {
    router.get("/admin/history", authenticate, requireAdmin, createEventHistoryController(historyService));
    router.get("/admin/:id", authenticate, requireAdmin, createAdminEventByIdController(historyService));
  }
  router.get("/search", controller.listUpcoming);
  router.get("/", controller.listUpcoming);
  router.post("/", authenticate, requireAdmin, controller.create);
  router.put("/:id", authenticate, requireAdmin, controller.update);
  router.patch("/:id", authenticate, requireAdmin, controller.update);
  router.put("/:id", authenticate, requireAdmin, controller.update);
  router.delete("/:id", authenticate, requireAdmin, controller.remove);
  router.post(
    "/:id/add-seats",
    authenticate,
    requireAdmin,
    controller.addSeats
  );
  router.post("/:id/seats", authenticate, requireAdmin, controller.addSeats);
  router.post("/:id/add-seats", authenticate, requireAdmin, controller.addSeats);

  return router;
}
