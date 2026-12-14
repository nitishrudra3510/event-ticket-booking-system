import { randomUUID } from "node:crypto";
import { describe, expect, it, jest } from "@jest/globals";
import { BookingValidationError } from "../src/bookings/booking.errors";
import { BookingService } from "../src/bookings/booking.service";
import type {
  BookingRecord,
  BookingRepository
} from "../src/bookings/booking.types";

const userId = randomUUID();
const eventId = randomUUID();
const bookingId = randomUUID();
const booking: BookingRecord = {
  id: bookingId,
  userId,
  eventId,
  quantity: 2,
  totalPrice: 25,
  status: "CONFIRMED",
  createdAt: new Date("2030-01-01T00:00:00.000Z"),
  updatedAt: new Date("2030-01-01T00:00:00.000Z"),
  event: {
    id: eventId,
    code: "BOOKING-2030-001",
    title: "Test Event",
    category: "Testing",
    venue: "Test Hall",
    startsAt: new Date("2030-02-01T00:00:00.000Z"),
    endsAt: null,
    ticketPrice: 12.5
  }
};

function createRepository(): jest.Mocked<BookingRepository> {
  return {
    createBooking: jest.fn(
      async (
        _userId: string,
        _eventId: string,
        _quantity: number,
        _now: Date
      ): Promise<BookingRecord> => booking
    ),
    getByUser: jest.fn(
      async (_userId: string): Promise<BookingRecord[]> => [booking]
    ),
    cancelBooking: jest.fn(
      async (
        _userId: string,
        _bookingId: string,
        _now: Date
      ): Promise<BookingRecord | null> => booking
    )
  };
}

describe("BookingService", () => {
  it("delegates a validated booking with the authenticated user id", async () => {
    const repository = createRepository();
    const service = new BookingService(repository);

    await service.createBooking(userId, { eventId, quantity: 2 });

    expect(repository.createBooking).toHaveBeenCalledWith(
      userId,
      eventId,
      2,
      expect.any(Date)
    );
  });

  it("rejects invalid quantities before reaching persistence", async () => {
    const repository = createRepository();
    const service = new BookingService(repository);

    await expect(
      service.createBooking(userId, { eventId, quantity: 0 })
    ).rejects.toBeInstanceOf(BookingValidationError);
    expect(repository.createBooking).not.toHaveBeenCalled();
  });

  it("retrieves bookings using only the authenticated user's id", async () => {
    const repository = createRepository();
    const service = new BookingService(repository);

    await expect(service.getMyBookings(userId)).resolves.toEqual([booking]);
    expect(repository.getByUser).toHaveBeenCalledWith(userId);
  });

  it("cancels using both the authenticated user id and booking id", async () => {
    const repository = createRepository();
    const service = new BookingService(repository);

    await service.cancelBooking(userId, bookingId);

    expect(repository.cancelBooking).toHaveBeenCalledWith(
      userId,
      bookingId,
      expect.any(Date)
    );
  });
});