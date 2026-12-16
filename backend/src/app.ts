import express, { type ErrorRequestHandler, type Express } from "express";
import { MemoryStore, type Store } from "express-rate-limit";
import helmet from "helmet";
import { createAuthRouter } from "./auth/auth.routes";
import type { AuthService } from "./auth/auth.service";
import {
  createBookingRouter,
  createEventBookingRouter
} from "./bookings/booking.routes";
import type { BookingServiceContract } from "./bookings/booking.types";
import { createEventRouter } from "./events/event.routes";
import type {
  EventHistoryServiceContract,
  EventServiceContract
} from "./events/event.types";
import { sendApiError } from "./http/api-error";
import { createCorsMiddleware } from "./http/cors";
import {
  createPaymentRouter,
  createPaymentWebhookRouter
} from "./payments/payment.routes";
import type { PaymentService } from "./payments/payment.service";
import { createTicketRouter } from "./tickets/ticket.routes";
import type { TicketService } from "./tickets/ticket.service";
import { createAnalyticsRouter } from "./analytics/analytics.routes";
import type { AnalyticsService } from "./analytics/analytics.service";
import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";

export interface AppOptions {
  loginRateLimitStore?: Store;
  events?: {
    service: EventServiceContract;
    historyService?: EventHistoryServiceContract;
    jwtSecret: string;
  };
  bookings?: {
    service: BookingServiceContract;
    jwtSecret: string;
  };
  payments?: {
    service: PaymentService;
    jwtSecret: string;
  };
  tickets?: {
    service: TicketService;
    jwtSecret: string;
  };
  analytics?: {
    service: AnalyticsService;
    jwtSecret: string;
  };
  readinessCheck?: () => Promise<void>;
}

function isMalformedJson(error: unknown): boolean {
  return (
    error instanceof SyntaxError &&
    "status" in error &&
    error.status === 400 &&
    "body" in error
  );
}

export function createApp(
  authService: AuthService,
  options: AppOptions = {}
): Express {
  const app = express();
  const loginRateLimitStore =
    options.loginRateLimitStore ?? new MemoryStore();
  app.disable("x-powered-by");
  if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }
  app.use(
    pinoHttp({
      level: process.env.LOG_LEVEL ?? "info",
      genReqId(request) {
        const supplied = request.headers["x-request-id"];
        return typeof supplied === "string" &&
          /^[\w.:-]{1,128}$/.test(supplied)
          ? supplied
          : randomUUID();
      },
      serializers: {
        req(request) {
          return {
            id: request.id,
            method: request.method,
            url: request.url.split("?", 1)[0]
          };
        }
      }
    })
  );
  app.use((request, response, next) => {
    response.setHeader("x-request-id", String(request.id));
    next();
  });
  app.use(helmet());
  app.use(createCorsMiddleware());
  if (options.payments) {
    app.use(
      "/api/payments/webhook",
      express.raw({ type: "application/json", limit: "64kb" }),
      createPaymentWebhookRouter(options.payments.service)
    );
  }
  app.use(express.json({ limit: "10kb" }));
  app.get("/health", (_request, response) => {
    response.status(200).json({ status: "ok" });
  });
  app.get("/ready", async (_request, response) => {
    try {
      await options.readinessCheck?.();
      response.status(200).json({ status: "ready" });
    } catch {
      sendApiError(
        response,
        503,
        "NOT_READY",
        "Service dependencies are unavailable"
      );
    }
  });
  app.use(
    "/api/auth",
    createAuthRouter(authService, loginRateLimitStore)
  );
  if (options.events) {
    app.use(
      "/api/events",
      createEventRouter(
        options.events.service,
        options.events.jwtSecret,
        options.events.historyService
      )
    );
  }
  if (options.bookings) {
    app.use(
      "/api/bookings",
      createBookingRouter(
        options.bookings.service,
        options.bookings.jwtSecret
      )
    );
    if (options.events) {
      app.use(
        "/api/events",
        createEventBookingRouter(
          options.bookings.service,
          options.bookings.jwtSecret
        )
      );
    }
  }
  if (options.payments) {
    app.use(
      "/api/payments",
      createPaymentRouter(options.payments.service, options.payments.jwtSecret)
    );
  }
  if (options.tickets) {
    app.use(
      "/api/tickets",
      createTicketRouter(options.tickets.service, options.tickets.jwtSecret)
    );
  }
  if (options.analytics) {
    app.use(
      "/api/admin/analytics",
      createAnalyticsRouter(
        options.analytics.service,
        options.analytics.jwtSecret
      )
    );
  }

  const errorHandler: ErrorRequestHandler = (error, _req, res, next) => {
    if (res.headersSent) {
      next(error);
      return;
    }

    if (isMalformedJson(error)) {
      sendApiError(res, 400, "INVALID_JSON", "Request body must be valid JSON");
      return;
    }

    console.error("Unhandled request error");
    sendApiError(
      res,
      500,
      "INTERNAL_SERVER_ERROR",
      "An unexpected error occurred"
    );
  };
  app.use(errorHandler);

  return app;
}
