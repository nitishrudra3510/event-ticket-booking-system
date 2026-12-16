export interface CreateBookingInput {
  eventId: string;
  quantity: number;
}

export interface BookingEventDetails {
  id: string;
  code: string;
  title: string;
  category: string;
  venue: string;
  startsAt: Date;
  endsAt: Date | null;
  ticketPrice: number;
}

export interface BookingRecord {
  id: string;
  userId: string;
  eventId: string;
  quantity: number;
  totalPrice: number;
  status: "CONFIRMED" | "CANCELLED" | "PENDING_PAYMENT";
  paymentStatus?:
    | "CREATED"
    | "PENDING"
    | "SUCCESS"
    | "FAILED"
    | "REFUNDED"
    | "REFUND_REQUIRED"
    | "REFUND_PENDING"
    | null;
  createdAt: Date;
  updatedAt: Date;
  event: BookingEventDetails;
}

export interface BookingRepository {
  createBooking(
    userId: string,
    eventId: string,
    quantity: number,
    now: Date
  ): Promise<BookingRecord>;
  getByUser(userId: string): Promise<BookingRecord[]>;
  cancelBooking(
    userId: string,
    bookingId: string,
    now: Date
  ): Promise<BookingRecord | null>;
}

export interface BookingServiceContract {
  createBooking(
    userId: string,
    input: CreateBookingInput
  ): Promise<BookingRecord>;
  getMyBookings(userId: string): Promise<BookingRecord[]>;
  cancelBooking(
    userId: string,
    bookingId: string
  ): Promise<BookingRecord | null>;
}
