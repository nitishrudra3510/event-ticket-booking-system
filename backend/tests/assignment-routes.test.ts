import { randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it, jest } from "@jest/globals";
import jwt from "jsonwebtoken";
import request from "supertest";
import { AuthService } from "../src/auth/auth.service";
import { createApp } from "../src/app";
import type {
  BookingRecord,
  CreateBookingInput
} from "../src/bookings/booking.types";
import type {
  EventRecord,
  EventSearchFilters,
  UpdateEventInput
} from "../src/events/event.types";

function createFixture() {
  const jwtSecret = randomBytes(32).toString("base64url");
  const eventId = randomUUID();
  const userId = randomUUID();
  const event: EventRecord = {
    id: eventId,
    code: "EVT-2030-001",
    title: "Test Event",
    category: "Testing",
    description: null,
    venue: "Test Hall",
    startsAt: new Date("2030-04-15T18:00:00.000Z"),
    endsAt: null,
    ticketPrice: 25,
    totalSeats: 10,
    availableSeats: 10,
    createdAt: new Date("2029-01-01T00:00:00.000Z"),
    updatedAt: new Date("2029-01-01T00:00:00.000Z")
  };
  const booking: BookingRecord = {
    id: randomUUID(),
    userId,
    eventId,
    quantity: 2,
    totalPrice: 50,
    status: "CONFIRMED",
    createdAt: new Date("2029-01-01T00:00:00.000Z"),
    updatedAt: new Date("2029-01-01T00:00:00.000Z"),
    event: {
      id: event.id,
      code: event.code,
      title: event.title,
      category: event.category,
      venue: event.venue,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      ticketPrice: event.ticketPrice
    }
  };
  const authService = new AuthService(
    {
      findByEmail: async () => null,
      create: async () => {
        throw new Error("Auth repository is not used in this fixture");
      }
    },
    jwtSecret
  );
  const eventService = {
    create: jest.fn(async () => event),
    update: jest.fn(async (_id: string, _input: UpdateEventInput) => event),
    delete: jest.fn(async () => true),
    addSeats: jest.fn(async (_id: string, _quantity: number) => event),
    listUpcoming: jest.fn(async (_filters: EventSearchFilters) => [event])
  };
  const bookingService = {
    createBooking: jest.fn(
      async (_userId: string, _input: CreateBookingInput) => booking
    ),
    getMyBookings: jest.fn(async (_userId: string) => [booking]),
    cancelBooking: jest.fn(
      async (_userId: string, _bookingId: string) => booking
    )
  };
  const app = createApp(authService, {
    events: { service: eventService, jwtSecret },
    bookings: { service: bookingService, jwtSecret }
  });
  const tokenFor = (role: "USER" | "ADMIN") =>
    jwt.sign({ role }, jwtSecret, { subject: userId, expiresIn: "1h" });

  return { app, bookingService, event, eventService, tokenFor, userId };
}

describe("assignment API routes", () => {
  it("supports the public event search route", async () => {
    const { app, eventService } = createFixture();

    const response = await request(app)
      .get("/api/events/search")
      .query({
        name: "Test",
        startDate: "2030-04-01",
        endDate: "2030-04-30"
      });

    expect(response.status).toBe(200);
    expect(response.body.data.events).toHaveLength(1);
    expect(eventService.listUpcoming).toHaveBeenCalledWith({
      name: "Test",
      startDate: "2030-04-01",
      endDate: "2030-04-30"
    });
  });

  it("supports admin event updates through PUT", async () => {
    const { app, event, eventService, tokenFor } = createFixture();

    const response = await request(app)
      .put(`/api/events/${event.id}`)
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send({ title: "Updated Test Event" });

    expect(response.status).toBe(200);
    expect(eventService.update).toHaveBeenCalledWith(event.id, {
      title: "Updated Test Event"
    });
  });

  it("supports admin seat additions at the assignment route", async () => {
    const { app, event, eventService, tokenFor } = createFixture();

    const response = await request(app)
      .post(`/api/events/${event.id}/add-seats`)
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send({ seats: 3 });

    expect(response.status).toBe(200);
    expect(eventService.addSeats).toHaveBeenCalledWith(event.id, 3);
  });

  it("requires authentication for booking and the current user's booking list", async () => {
    const { app, event } = createFixture();

    const responses = await Promise.all([
      request(app)
        .post(`/api/events/${event.id}/book`)
        .send({ tickets: 1 }),
      request(app).get("/api/bookings/me")
    ]);

    expect(responses.map((response) => response.status)).toEqual([401, 401]);
  });

  it("restricts assignment event mutations to administrators", async () => {
    const { app, event, tokenFor } = createFixture();
    const authorization = `Bearer ${tokenFor("USER")}`;

    const responses = await Promise.all([
      request(app)
        .put(`/api/events/${event.id}`)
        .set("Authorization", authorization)
        .send({ title: "Not allowed" }),
      request(app)
        .delete(`/api/events/${event.id}`)
        .set("Authorization", authorization),
      request(app)
        .post(`/api/events/${event.id}/add-seats`)
        .set("Authorization", authorization)
        .send({ seats: 1 })
    ]);

    expect(responses.map((response) => response.status)).toEqual([
      403, 403, 403
    ]);
  });

  it("supports authenticated booking at the event route", async () => {
    const { app, bookingService, event, tokenFor, userId } = createFixture();

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${tokenFor("USER")}`)
      .send({ tickets: 2 });

    expect(response.status).toBe(201);
    expect(bookingService.createBooking).toHaveBeenCalledWith(userId, {
      eventId: event.id,
      quantity: 2
    });
  });

  it("preserves quantity payload compatibility at the event booking route", async () => {
    const { app, bookingService, event, tokenFor, userId } = createFixture();

    const response = await request(app)
      .post(`/api/events/${event.id}/book`)
      .set("Authorization", `Bearer ${tokenFor("USER")}`)
      .send({ quantity: 2 });

    expect(response.status).toBe(201);
    expect(bookingService.createBooking).toHaveBeenCalledWith(userId, {
      eventId: event.id,
      quantity: 2
    });
  });

  it("preserves quantity payload compatibility at the legacy seat route", async () => {
    const { app, event, eventService, tokenFor } = createFixture();

    const response = await request(app)
      .post(`/api/events/${event.id}/seats`)
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send({ quantity: 3 });

    expect(response.status).toBe(200);
    expect(eventService.addSeats).toHaveBeenCalledWith(event.id, 3);
  });

  it("lists only the authenticated user's bookings at /me", async () => {
    const { app, bookingService, tokenFor, userId } = createFixture();

    const response = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${tokenFor("USER")}`);

    expect(response.status).toBe(200);
    expect(response.body.data.bookings).toHaveLength(1);
    expect(bookingService.getMyBookings).toHaveBeenCalledWith(userId);
  });
});
