import express, { type ErrorRequestHandler, type Express } from "express";
import { MemoryStore, type Store } from "express-rate-limit";
import helmet from "helmet";
import { createAuthRouter } from "./auth/auth.routes";
import type { AuthService } from "./auth/auth.service";
import { createBookingRouter } from "./bookings/booking.routes";
import type { BookingServiceContract } from "./bookings/booking.types";
import { createEventRouter } from "./events/event.routes";
import type { EventHistoryServiceContract, EventServiceContract } from "./events/event.types";
import { sendApiError } from "./http/api-error";
import { createCorsMiddleware } from "./http/cors";

export interface AppOptions {
  loginRateLimitStore?: Store;
  events?: { service: EventServiceContract; historyService?: EventHistoryServiceContract; jwtSecret: string };
  bookings?: { service: BookingServiceContract; jwtSecret: string };
}

function isMalformedJson(error: unknown): boolean {
  return error instanceof SyntaxError && "status" in error && error.status === 400 && "body" in error;
}

export function createApp(authService: AuthService, options: AppOptions = {}): Express {
  const app = express();
  const loginRateLimitStore = options.loginRateLimitStore ?? new MemoryStore();
  app.disable("x-powered-by");
  if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);
  app.use(helmet());
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: "10kb" }));
  app.get("/health", (_request, response) => response.status(200).json({ status: "ok" }));
  app.use("/api/auth", createAuthRouter(authService, loginRateLimitStore));

  if (options.events) {
    app.use("/api/events", createEventRouter(options.events.service, options.events.jwtSecret, options.events.historyService));
  }
  if (options.bookings) {
    // Assignment-compatible booking URL: POST /api/events/:id/book.
    // This is mounted after the event router so public event reads remain public.
    app.use("/api/events", createBookingRouter(options.bookings.service, options.bookings.jwtSecret));
    app.use("/api/bookings", createBookingRouter(options.bookings.service, options.bookings.jwtSecret));
  }

  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) return next(error);
    if (isMalformedJson(error)) {
      sendApiError(res, 400, "INVALID_JSON", "Request body must be valid JSON");
      return;
    }
    console.error("Unhandled request error");
    sendApiError(res, 500, "INTERNAL_SERVER_ERROR", "An unexpected error occurred");
  };
  app.use(errorHandler);
  return app;
}
