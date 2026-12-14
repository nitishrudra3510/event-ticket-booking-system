import { randomUUID } from "node:crypto";
import { describe, expect, it } from "@jest/globals";
import { validateCreateBookingInput } from "../src/bookings/booking.validators";

describe("validateCreateBookingInput", () => {
  it("accepts an event id and positive integer quantity", () => {
    const eventId = randomUUID();

    expect(validateCreateBookingInput({ eventId, quantity: 2 })).toEqual({
      valid: true,
      value: { eventId, quantity: 2 }
    });
  });

  it.each([0, -1, 1.5, "2", null])(
    "rejects invalid quantities: %s",
    (quantity) => {
      expect(
        validateCreateBookingInput({ eventId: randomUUID(), quantity })
      ).toMatchObject({ valid: false });
    }
  );

  it("rejects missing or malformed event IDs", () => {
    expect(
      validateCreateBookingInput({ quantity: 1 })
    ).toMatchObject({ valid: false });
    expect(
      validateCreateBookingInput({ eventId: "not-a-uuid", quantity: 1 })
    ).toMatchObject({ valid: false });
  });

  it("rejects client-supplied pricing fields", () => {
    expect(
      validateCreateBookingInput({
        eventId: randomUUID(),
        quantity: 1,
        unitPrice: 0,
        totalPrice: 0
      })
    ).toMatchObject({ valid: false });
  });
});