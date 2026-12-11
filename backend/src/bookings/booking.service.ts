import { BookingValidationError } from "./booking.errors";
import { validateCreateBookingInput } from "./booking.validators";
import type {
  BookingRepository,
  BookingRecord,
  CreateBookingInput
} from "./booking.types";

export class BookingService {
  constructor(private readonly bookings: BookingRepository) {}

  async createBooking(
    userId: string,
    input: CreateBookingInput
  ): Promise<BookingRecord> {
    const validated = validateCreateBookingInput(input);
    if (!validated.valid) {
      throw new BookingValidationError();
    }

    return this.bookings.createBooking(
      userId,
      validated.value.eventId,
      validated.value.quantity,
      new Date()
    );
  }

  getMyBookings(userId: string): Promise<BookingRecord[]> {
    return this.bookings.getByUser(userId);
  }

  cancelBooking(
    userId: string,
    bookingId: string
  ): Promise<BookingRecord | null> {
    if (!isValidUuid(bookingId)) {
      return Promise.resolve(null);
    }

    return this.bookings.cancelBooking(userId, bookingId, new Date());
  }
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value
  );
}
