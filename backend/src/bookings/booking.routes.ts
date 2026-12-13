import { Router } from "express";
import { createAuthenticateToken } from "../middleware/auth.middleware";
import { createBookingController } from "./booking.controller";
import type { BookingServiceContract } from "./booking.types";

export function createBookingRouter(
  service: BookingServiceContract,
  jwtSecret: string
): Router {
  const router = Router();
  const controller = createBookingController(service);
  const authenticate = createAuthenticateToken(jwtSecret);

  router.use(authenticate);
  router.post("/:eventId/book", controller.createForEvent);
  router.post("/", controller.create);
  router.get("/me", controller.listMine);
  router.get("/", controller.listMine);
  router.post("/:id/cancel", controller.cancel);

  return router;
}
