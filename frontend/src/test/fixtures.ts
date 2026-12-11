import type { Booking, Event, SafeUser } from "../types/api";

export const regularUser: SafeUser = {
  id: "user-001",
  name: "Riley Guest",
  email: "riley@example.test",
  role: "USER",
  createdAt: "2030-01-01T00:00:00.000Z"
};

export const adminUser: SafeUser = {
  ...regularUser,
  id: "admin-001",
  name: "Alex Organizer",
  email: "alex@example.test",
  role: "ADMIN"
};

export const eventFixture: Event = {
  id: "event-001",
  code: "GATHER-2032",
  title: "Rooftop Sessions",
  category: "Music",
  description: "An evening of live music and good company.",
  venue: "The Skylight",
  startsAt: "2032-06-18T19:00:00.000Z",
  endsAt: "2032-06-18T22:00:00.000Z",
  ticketPrice: 24.5,
  totalSeats: 80,
  availableSeats: 12,
  createdAt: "2032-01-01T00:00:00.000Z",
  updatedAt: "2032-01-01T00:00:00.000Z"
};

export const bookingFixture: Booking = {
  id: "booking-001",
  userId: regularUser.id,
  eventId: eventFixture.id,
  quantity: 2,
  totalPrice: 49,
  status: "CONFIRMED",
  createdAt: "2032-01-01T00:00:00.000Z",
  updatedAt: "2032-01-01T00:00:00.000Z",
  event: {
    id: eventFixture.id,
    code: eventFixture.code,
    title: eventFixture.title,
    category: eventFixture.category,
    venue: eventFixture.venue,
    startsAt: eventFixture.startsAt,
    endsAt: eventFixture.endsAt,
    ticketPrice: eventFixture.ticketPrice
  }
};
