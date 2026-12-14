import { api } from "./api";
import type { Booking } from "../types/api";

interface BookingResponse {
  data: { booking: Booking };
}

interface BookingsResponse {
  data: { bookings: Booking[] };
}

export async function createBooking(
  eventId: string,
  quantity: number
): Promise<Booking> {
  const response = await api.post<BookingResponse>(`/events/${eventId}/book`, {
    tickets: quantity
  });
  return response.data.data.booking;
}

export async function listMyBookings(): Promise<Booking[]> {
  const response = await api.get<BookingsResponse>("/bookings/me");
  return response.data.data.bookings;
}

export async function cancelBooking(id: string): Promise<Booking> {
  const response = await api.post<BookingResponse>(`/bookings/${id}/cancel`);
  return response.data.data.booking;
}
