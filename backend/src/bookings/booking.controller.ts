import type {
  NextFunction,
  Request,
  RequestHandler,
  Response
} from "express";
import { sendApiError } from "../http/api-error";
import {
  BookingAlreadyCancelledError,
  BookingEventNotFoundError,
  BookingEventStartedError,
  BookingInsufficientSeatsError,
  BookingRefundRequiredError,
  BookingSeatInvariantError,
  BookingValidationError
} from "./booking.errors";
import {
  isValidBookingId,
  validateCreateBookingInput
} from "./booking.validators";
import type { BookingServiceContract } from "./booking.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function handleBookingError(
  error: unknown,
  response: Response,
  next: NextFunction
): void {
  if (error instanceof BookingValidationError) {
    sendApiError(response, 400, "VALIDATION_ERROR", "Invalid booking data");
    return;
  }
  if (error instanceof BookingEventNotFoundError) {
    sendApiError(response, 404, "EVENT_NOT_FOUND", "Event was not found");
    return;
  }
  if (error instanceof BookingEventStartedError) {
    sendApiError(response, 409, "EVENT_STARTED", "The event has already started");
    return;
  }
  if (error instanceof BookingInsufficientSeatsError) {
    sendApiError(
      response,
      409,
      "INSUFFICIENT_SEATS",
      "Not enough seats are available"
    );
    return;
  }
  if (error instanceof BookingAlreadyCancelledError) {
    sendApiError(
      response,
      409,
      "BOOKING_ALREADY_CANCELLED",
      "Booking has already been cancelled"
    );
    return;
  }
  if (error instanceof BookingRefundRequiredError) {
    sendApiError(
      response,
      409,
      "REFUND_REQUIRED",
      "A successful payment must be refunded before cancellation"
    );
    return;
  }
  if (error instanceof BookingSeatInvariantError) {
    next(error);
    return;
  }
  next(error);
}

export function createBookingController(service: BookingServiceContract) {
  async function submit(
    req: Request,
    res: Response,
    next: NextFunction,
    body: unknown
  ): Promise<void> {
    const input = validateCreateBookingInput(body);
    if (!input.valid) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid booking data");
      return;
    }
    if (!req.authUser) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Authentication is required");
      return;
    }

    try {
      const booking = await service.createBooking(req.authUser.id, input.value);
      res.status(201).json({ data: { booking } });
    } catch (error) {
      handleBookingError(error, res, next);
    }
  }

  const create: RequestHandler = (req, res, next) =>
    submit(req, res, next, req.body);

  const createForEvent: RequestHandler = (req, res, next) => {
    const body: unknown = req.body;
    if (!isRecord(body)) {
      return submit(req, res, next, body);
    }

    const hasTickets = Object.hasOwn(body, "tickets");
    const hasQuantity = Object.hasOwn(body, "quantity");
    if (
      Object.keys(body).some(
        (key) => key !== "tickets" && key !== "quantity"
      ) ||
      (hasTickets && hasQuantity)
    ) {
      return submit(req, res, next, body);
    }

    const normalizedBody = {
      eventId: req.params.id,
      quantity: hasTickets ? body.tickets : body.quantity
    };
    return submit(req, res, next, normalizedBody);
  };

  const listMine: RequestHandler = async (req, res, next) => {
    if (!req.authUser) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Authentication is required");
      return;
    }

    try {
      const bookings = await service.getMyBookings(req.authUser.id);
      res.status(200).json({ data: { bookings } });
    } catch (error) {
      next(error);
    }
  };

  const cancel: RequestHandler = async (req, res, next) => {
    if (!req.authUser) {
      sendApiError(res, 401, "UNAUTHENTICATED", "Authentication is required");
      return;
    }
    if (!isValidBookingId(req.params.id)) {
      sendApiError(res, 404, "BOOKING_NOT_FOUND", "Booking was not found");
      return;
    }

    try {
      const booking = await service.cancelBooking(
        req.authUser.id,
        req.params.id
      );
      if (!booking) {
        sendApiError(res, 404, "BOOKING_NOT_FOUND", "Booking was not found");
        return;
      }
      res.status(200).json({ data: { booking } });
    } catch (error) {
      handleBookingError(error, res, next);
    }
  };

  return { create, createForEvent, listMine, cancel };
}
