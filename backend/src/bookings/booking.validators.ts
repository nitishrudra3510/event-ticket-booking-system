import { MAX_SEAT_COUNT } from "../events/event.types";
import type { ValidationResult } from "../auth/auth.validators";
import type { CreateBookingInput } from "./booking.types";

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function isValidBookingId(value: unknown): value is string {
  return typeof value === "string" && uuidPattern.test(value);
}

export function validateCreateBookingInput(
  input: unknown
): ValidationResult<CreateBookingInput> {
  if (
    !isRecord(input) ||
    Object.keys(input).some((key) => key !== "eventId" && key !== "quantity") ||
    Object.keys(input).length !== 2 ||
    !isValidBookingId(input.eventId) ||
    typeof input.quantity !== "number" ||
    !Number.isSafeInteger(input.quantity) ||
    input.quantity < 1 ||
    input.quantity > MAX_SEAT_COUNT
  ) {
    return { valid: false };
  }

  return {
    valid: true,
    value: { eventId: input.eventId, quantity: input.quantity }
  };
}
