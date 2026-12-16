export type UserRole = "USER" | "ADMIN";

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  createdAt: string;
}

export interface Event {
  id: string;
  code: string;
  title: string;
  category: string;
  description: string | null;
  venue: string;
  startsAt: string;
  endsAt: string | null;
  ticketPrice: number;
  totalSeats: number;
  availableSeats: number;
  createdAt: string;
  updatedAt: string;
}

export interface Booking {
  id: string;
  bookingReference?: string;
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
  createdAt: string;
  updatedAt: string;
  event: Pick<
    Event,
    | "id"
    | "code"
    | "title"
    | "category"
    | "venue"
    | "startsAt"
    | "endsAt"
    | "ticketPrice"
  >;
}

export interface EventFilters {
  name?: string;
  venue?: string;
  category?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
}

export interface CreateEventInput {
  code: string;
  title: string;
  category: string;
  description: string | null;
  venue: string;
  startsAt: string;
  endsAt: string | null;
  ticketPrice: number;
  totalSeats: number;
}

export interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
  };
}
