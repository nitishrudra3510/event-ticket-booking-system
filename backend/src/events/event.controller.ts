import type {
  NextFunction,
  Request,
  RequestHandler,
  Response
} from "express";
import { sendApiError } from "../http/api-error";
import {
  EventConflictError,
  EventNotFoundError,
  EventValidationError
} from "./event.errors";
import {
  validateCreateEventInput,
  validateEventHistoryQuery,
  validateEventQuery,
  validateSeatAddition,
  validateUpdateEventInput
} from "./event.validators";
import type {
  EventHistoryServiceContract,
  EventServiceContract
} from "./event.types";

function getEventId(request: Request): string | null {
  const id = request.params.id;
  return typeof id === "string" && id.length > 0 ? id : null;
}

function isRecord(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input);
}

function normalizeSeatAdditionInput(input: unknown): unknown {
  if (!isRecord(input)) {
    return input;
  }

  const hasSeats = Object.hasOwn(input, "seats");
  const hasQuantity = Object.hasOwn(input, "quantity");
  if (
    Object.keys(input).some((key) => key !== "seats" && key !== "quantity") ||
    (hasSeats && hasQuantity)
  ) {
    return input;
  }

  return { quantity: hasSeats ? input.seats : input.quantity };
}

function handleEventError(
  error: unknown,
  response: Response,
  next: NextFunction
): void {
  if (error instanceof EventConflictError) {
    sendApiError(
      response,
      409,
      "EVENT_CONFLICT",
      "Event conflicts with existing data"
    );
    return;
  }
  if (error instanceof EventNotFoundError) {
    sendApiError(response, 404, "EVENT_NOT_FOUND", "Event was not found");
    return;
  }
  if (error instanceof EventValidationError) {
    sendApiError(response, 400, "VALIDATION_ERROR", "Invalid event data");
    return;
  }
  next(error);
}

export function createEventController(service: EventServiceContract) {
  const create: RequestHandler = async (req, res, next) => {
    const input = validateCreateEventInput(req.body);
    if (!input.valid) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid event data");
      return;
    }

    try {
      const event = await service.create(input.value);
      res.status(201).json({ data: { event } });
    } catch (error) {
      handleEventError(error, res, next);
    }
  };

  const update: RequestHandler = async (req, res, next) => {
    const input = validateUpdateEventInput(req.body);
    if (!input.valid) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid event data");
      return;
    }

    const id = getEventId(req);
    if (!id) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid event id");
      return;
    }

    try {
      const event = await service.update(id, input.value);
      if (!event) {
        sendApiError(res, 404, "EVENT_NOT_FOUND", "Event was not found");
        return;
      }
      res.status(200).json({ data: { event } });
    } catch (error) {
      handleEventError(error, res, next);
    }
  };

  const remove: RequestHandler = async (req, res, next) => {
    const id = getEventId(req);
    if (!id) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid event id");
      return;
    }

    try {
      const removed = await service.delete(id);
      if (!removed) {
        sendApiError(res, 404, "EVENT_NOT_FOUND", "Event was not found");
        return;
      }
      res.status(204).end();
    } catch (error) {
      handleEventError(error, res, next);
    }
  };

  const addSeats: RequestHandler = async (req, res, next) => {
    const input = validateSeatAddition(normalizeSeatAdditionInput(req.body));
    if (!input.valid) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid seat quantity");
      return;
    }

    const id = getEventId(req);
    if (!id) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid event id");
      return;
    }

    try {
      const event = await service.addSeats(id, input.value.quantity);
      if (!event) {
        sendApiError(res, 404, "EVENT_NOT_FOUND", "Event was not found");
        return;
      }
      res.status(200).json({ data: { event } });
    } catch (error) {
      handleEventError(error, res, next);
    }
  };

  const listUpcoming: RequestHandler = async (req, res, next) => {
    const filters = validateEventQuery(req.query);
    if (!filters.valid) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid event filters");
      return;
    }

    try {
      const events = await service.listUpcoming(filters.value);
      res.status(200).json({ data: { events } });
    } catch (error) {
      next(error);
    }
  };

  return { create, update, remove, addSeats, listUpcoming };
}

export function createEventHistoryController(
  service: EventHistoryServiceContract
): RequestHandler {
  return async (req, res, next) => {
    const query = validateEventHistoryQuery(req.query);
    if (!query.valid) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid event filters");
      return;
    }

    try {
      const { events, pagination } = await service.listAll(query.value);
      res.status(200).json({ data: { events, pagination } });
    } catch (error) {
      next(error);
    }
  };
}

export function createAdminEventByIdController(
  service: EventHistoryServiceContract
): RequestHandler {
  return async (req, res, next) => {
    const id = getEventId(req);
    if (!id) {
      sendApiError(res, 400, "VALIDATION_ERROR", "Invalid event id");
      return;
    }

    try {
      const event = await service.findById(id);
      if (!event) {
        sendApiError(res, 404, "EVENT_NOT_FOUND", "Event was not found");
        return;
      }
      res.status(200).json({ data: { event } });
    } catch (error) {
      next(error);
    }
  };
}
