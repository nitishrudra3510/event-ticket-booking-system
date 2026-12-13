import { Router } from "express";
import { createAuthenticateToken } from "../middleware/auth.middleware";
import { createBookingController } from "./booking.controller";
import type { BookingServiceContract } from "./booking.types";

export function createBookingRouter(service: BookingServiceContract, jwtSecret: string): Router {
  const router = Router();
  const controller = createBookingController(service);
  const authenticate = createAuthenticateToken(jwtSecret);

  // Apply authentication only to booking endpoints. A router mounted at
  // /api/events must not intercept public event-list/search requests.
  router.post("/:eventId/book", authenticate, controller.createForEvent);
  router.post("/", authenticate, controller.create);
  router.get("/me", authenticate, controller.listMine);
  router.get("/", authenticate, controller.listMine);
  router.post("/:id/cancel", authenticate, controller.cancel);

  return router;
}
