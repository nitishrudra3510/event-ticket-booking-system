import { Router, type RequestHandler } from "express";
import { createAuthenticateToken, requireRole } from "../middleware/auth.middleware";
import { sendApiError } from "../http/api-error";
import {
  TicketAccessError,
  TicketInvalidError,
  TicketNotEligibleError,
  TicketService
} from "./ticket.service";

export function createTicketRouter(
  service: TicketService,
  jwtSecret: string
): Router {
  const router = Router();
  const authenticate = createAuthenticateToken(jwtSecret);

  router.get("/:bookingId/qr", authenticate, (async (req, res, next) => {
    if (!req.authUser) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Authentication is required");
      return;
    }
    try {
      const bookingId =
        typeof req.params.bookingId === "string"
          ? req.params.bookingId
          : "";
      if (!bookingId) {
        sendApiError(res, 400, "VALIDATION_ERROR", "Booking id is required");
        return;
      }
      const ticket = await service.getQrDataUrl(
        req.authUser.id,
        req.authUser.role,
        bookingId
      );
      res.status(200).json({ data: ticket });
    } catch (error) {
      if (error instanceof TicketAccessError) {
        sendApiError(res, 404, "TICKET_NOT_FOUND", "Ticket was not found");
        return;
      }
      if (error instanceof TicketNotEligibleError) {
        sendApiError(res, 409, "TICKET_NOT_ELIGIBLE", "Ticket is not eligible");
        return;
      }
      next(error);
    }
  }) as RequestHandler);

  router.get("/:bookingId/download", authenticate, (async (req, res, next) => {
    if (!req.authUser) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Authentication is required");
      return;
    }
    try {
      const bookingId =
        typeof req.params.bookingId === "string"
          ? req.params.bookingId
          : "";
      if (!bookingId) {
        sendApiError(res, 400, "VALIDATION_ERROR", "Booking id is required");
        return;
      }
      const pdf = await service.createPdf(
        req.authUser.id,
        req.authUser.role,
        bookingId
      );
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="event-ticket.pdf"'
      );
      res.status(200).send(pdf);
    } catch (error) {
      if (error instanceof TicketAccessError) {
        sendApiError(res, 404, "TICKET_NOT_FOUND", "Ticket was not found");
        return;
      }
      if (error instanceof TicketNotEligibleError) {
        sendApiError(res, 409, "TICKET_NOT_ELIGIBLE", "Ticket is not eligible");
        return;
      }
      next(error);
    }
  }) as RequestHandler);

  router.post(
    "/verify",
    authenticate,
    requireRole("ADMIN"),
    (async (req, res, next) => {
      if (typeof req.body?.token !== "string") {
        sendApiError(res, 400, "VALIDATION_ERROR", "Ticket token is required");
        return;
      }
      try {
        const result = await service.verifyToken(req.body.token);
        res.status(200).json({ data: result });
      } catch (error) {
        if (error instanceof TicketInvalidError) {
          sendApiError(res, 404, "INVALID_TICKET", "Ticket is invalid");
          return;
        }
        next(error);
      }
    }) as RequestHandler
  );

  router.post(
    "/check-in",
    authenticate,
    requireRole("ADMIN"),
    (async (req, res, next) => {
      if (typeof req.body?.token !== "string") {
        sendApiError(res, 400, "VALIDATION_ERROR", "Ticket token is required");
        return;
      }
      try {
        const result = await service.checkIn(req.body.token);
        res.status(200).json({ data: result });
      } catch (error) {
        if (error instanceof TicketInvalidError) {
          sendApiError(res, 409, "INVALID_TICKET", "Ticket is invalid or already used");
          return;
        }
        next(error);
      }
    }) as RequestHandler
  );

  return router;
}
