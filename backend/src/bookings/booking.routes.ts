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
  router.get("/me", controller.listMine);
  router.post("/", controller.create);
  router.get("/", controller.listMine);
  router.post("/:id/cancel", controller.cancel);

  return router;
}

export function createEventBookingRouter(
  service: BookingServiceContract,
  jwtSecret: string
): Router {
  const router = Router();
  const controller = createBookingController(service);
  const authenticate = createAuthenticateToken(jwtSecret);

  router.post("/:id/book", authenticate, controller.createForEvent);

  return router;
}
