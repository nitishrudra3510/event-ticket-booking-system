import "dotenv/config";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import type { Express } from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import { AuthService } from "../src/auth/auth.service";
import { PrismaUserRepository } from "../src/auth/prisma-user.repository";
import { createApp } from "../src/app";
import { createPrismaClient } from "../src/db/prisma";
import { getTestDatabaseUrl } from "../src/db/test-database-url";
import { BookingService } from "../src/bookings/booking.service";
import { PrismaBookingRepository } from "../src/bookings/prisma-booking.repository";
import { PaymentService } from "../src/payments/payment.service";

jest.setTimeout(30000);

type TestUser = {
  id: string;
  role: "USER" | "ADMIN";
};

type EventOptions = {
  startsAt?: Date;
  totalSeats?: number;
  ticketPrice?: number;
};

describe("Booking APIs with PostgreSQL", () => {
  const eventIds = new Set<string>();
  const userIds = new Set<string>();
  const bookingIds = new Set<string>();
  let prisma: ReturnType<typeof createPrismaClient> | undefined;
  let app: Express;
  let jwtSecret: string;
  let regularUser: TestUser;
  let otherUser: TestUser;
  let adminUser: TestUser;

  function database(): ReturnType<typeof createPrismaClient> {
    if (!prisma) {
      throw new Error("PostgreSQL test client is not initialized");
    }
    return prisma;
  }

  function accessToken(user: TestUser): string {
    return jwt.sign({ role: user.role }, jwtSecret, {
      algorithm: "HS256",
      subject: user.id,
      expiresIn: "10m"
    });
  }

  async function createUser(
    role: "USER" | "ADMIN",
    suffix: string
  ): Promise<TestUser> {
    const created = await database().user.create({
      data: {
        name: `Booking Test ${suffix}`,
        email: `booking-test-${suffix}-${randomUUID()}@example.test`,
        passwordHash: "test-only-hash",
        role
      },
      select: { id: true, role: true }
    });
    userIds.add(created.id);
    return created;
  }

  async function createEvent(options: EventOptions = {}) {
    const totalSeats = options.totalSeats ?? 10;
    const event = await database().event.create({
      data: {
        code: `BOOKING-TEST-${randomUUID()}`,
        title: "Temporary Booking API Test Event",
        category: "BookingTest",
        venue: "Temporary Test Hall",
        startsAt:
          options.startsAt ?? new Date(Date.now() + 60 * 60 * 1000),
        ticketPrice: options.ticketPrice ?? 12.5,
        totalSeats,
        availableSeats: totalSeats
      }
    });
    eventIds.add(event.id);
    return event;
  }

  async function book(user: TestUser, eventId: string, quantity: number) {
    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${accessToken(user)}`)
      .send({ eventId, quantity });

    if (
      response.status === 201 &&
      typeof response.body.data?.booking?.id === "string"
    ) {
      bookingIds.add(response.body.data.booking.id);
    }

    return response;
  }

  beforeAll(async () => {
    jwtSecret = process.env.JWT_SECRET ?? "";
    if (Buffer.byteLength(jwtSecret, "utf8") < 32) {
      throw new Error("JWT_SECRET is unavailable or invalid for integration tests");
    }

    prisma = createPrismaClient(getTestDatabaseUrl());
    regularUser = await createUser("USER", "primary");
    otherUser = await createUser("USER", "other");
    adminUser = await createUser("ADMIN", "admin");

    const authService = new AuthService(
      new PrismaUserRepository(database()),
      jwtSecret
    );
    const bookingService = new BookingService(
      new PrismaBookingRepository(database())
    );
    app = createApp(authService, {
      bookings: { service: bookingService, jwtSecret }
    });
  });

  afterAll(async () => {
    if (!prisma) return;

    try {
      const bookingIdList = [...bookingIds];
      if (bookingIdList.length > 0) {
        await prisma.booking.deleteMany({
          where: { id: { in: bookingIdList } }
        });
      }

      const eventIdList = [...eventIds];
      if (eventIdList.length > 0) {
        await prisma.event.deleteMany({
          where: { id: { in: eventIdList } }
        });
      }

      const userIdList = [...userIds];
      if (userIdList.length > 0) {
        await prisma.user.deleteMany({
          where: { id: { in: userIdList } }
        });
      }
    } finally {
      await prisma.$disconnect();
    }
  });

  it("persists a booking, calculates its price, and reduces available seats", async () => {
    const event = await createEvent({ totalSeats: 10, ticketPrice: 12.5 });
    const response = await book(regularUser, event.id, 3);
    const bookingId = response.body.data.booking.id as string;

    expect(response.status).toBe(201);
    expect(response.body.data.booking).toMatchObject({
      userId: regularUser.id,
      eventId: event.id,
      quantity: 3,
      totalPrice: 37.5,
      status: "CONFIRMED"
    });

    const [persisted, updatedEvent] = await Promise.all([
      database().booking.findUnique({
        where: { id: response.body.data.booking.id }
      }),
      database().event.findUnique({ where: { id: event.id } })
    ]);
    expect(persisted).toMatchObject({
      userId: regularUser.id,
      eventId: event.id,
      quantity: 3,
      status: "CONFIRMED"
    });
    expect(persisted?.totalPrice.toNumber()).toBe(37.5);
    expect(persisted?.createdAt).toBeInstanceOf(Date);
    expect(updatedEvent?.availableSeats).toBe(7);
    await expect(
      database().emailNotification.findMany({
        where: { bookingId },
        select: { type: true, eventKey: true, status: true }
      })
    ).resolves.toEqual([]);
  });

  it("does not expire a successful payment or restore its reserved seats", async () => {
    const event = await createEvent({ totalSeats: 8 });
    const created = await book(regularUser, event.id, 2);
    const bookingId = created.body.data.booking.id as string;
    await database().payment.create({
      data: {
        bookingId,
        providerOrderId: `order_${randomUUID()}`,
        providerPaymentId: `pay_${randomUUID()}`,
        amount: created.body.data.booking.totalPrice,
        currency: "INR",
        status: "SUCCESS",
        expiresAt: new Date(Date.now() - 60_000)
      }
    });

    const expired = await new PaymentService(database(), {})
      .expirePendingPayments();
    const [payment, booking, updatedEvent] = await Promise.all([
      database().payment.findUnique({ where: { bookingId } }),
      database().booking.findUnique({ where: { id: bookingId } }),
      database().event.findUnique({ where: { id: event.id } })
    ]);

    expect(expired).toBe(0);
    expect(payment?.status).toBe("SUCCESS");
    expect(booking?.status).toBe("CONFIRMED");
    expect(updatedEvent?.availableSeats).toBe(6);
  });

  it("rejects unauthenticated booking, listing, and cancellation requests", async () => {
    const event = await createEvent();
    const responses = await Promise.all([
      request(app)
        .post("/api/bookings")
        .send({ eventId: event.id, quantity: 1 }),
      request(app).get("/api/bookings"),
      request(app).post(`/api/bookings/${randomUUID()}/cancel`)
    ]);

    expect(responses.map((response) => response.status)).toEqual([
      401, 401, 401
    ]);
  });

  it.each([0, -1, 1.5, "2"])(
    "rejects invalid booking quantity: %s",
    async (quantity) => {
      const response = await request(app)
        .post("/api/bookings")
        .set("Authorization", `Bearer ${accessToken(regularUser)}`)
        .send({ eventId: randomUUID(), quantity });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    }
  );

  it("does not accept client-supplied price or total amount", async () => {
    const event = await createEvent({ totalSeats: 4, ticketPrice: 20 });
    const response = await request(app)
      .post("/api/bookings")
      .set("Authorization", `Bearer ${accessToken(regularUser)}`)
      .send({
        eventId: event.id,
        quantity: 1,
        ticketPrice: 0,
        totalPrice: 0
      });

    expect(response.status).toBe(400);
    const unchanged = await database().event.findUnique({
      where: { id: event.id }
    });
    expect(unchanged?.availableSeats).toBe(4);
  });

  it("rejects a non-existent event", async () => {
    const response = await book(regularUser, randomUUID(), 1);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("EVENT_NOT_FOUND");
  });

  it("rejects booking an event that has already started", async () => {
    const event = await createEvent({
      startsAt: new Date(Date.now() - 60 * 1000)
    });
    const response = await book(regularUser, event.id, 1);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EVENT_STARTED");
    expect(
      await database().event.findUnique({ where: { id: event.id } })
    ).toMatchObject({ availableSeats: 10 });
  });

  it("rejects requests exceeding available seats", async () => {
    const event = await createEvent({ totalSeats: 2 });
    const response = await book(regularUser, event.id, 3);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("INSUFFICIENT_SEATS");
    expect(
      await database().booking.count({ where: { eventId: event.id } })
    ).toBe(0);
    expect(
      await database().event.findUnique({ where: { id: event.id } })
    ).toMatchObject({ availableSeats: 2 });
  });

  it("rejects booking a sold-out event without changing its inventory", async () => {
    const event = await createEvent({ totalSeats: 3 });
    await database().event.update({
      where: { id: event.id },
      data: { availableSeats: 0 }
    });

    const response = await book(regularUser, event.id, 1);
    const persistedEvent = await database().event.findUnique({
      where: { id: event.id }
    });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("INSUFFICIENT_SEATS");
    expect(
      await database().booking.count({ where: { eventId: event.id } })
    ).toBe(0);
    expect(persistedEvent).toMatchObject({
      totalSeats: 3,
      availableSeats: 0
    });
    expect(persistedEvent?.availableSeats).toBeLessThanOrEqual(3);
  });

  it("lists only the authenticated user's bookings with event details", async () => {
    const listOwner = await createUser("USER", "list-owner");
    const listOther = await createUser("USER", "list-other");
    const event = await createEvent();
    const primaryBooking = await book(listOwner, event.id, 1);
    const otherBooking = await book(listOther, event.id, 2);
    expect(primaryBooking.status).toBe(201);
    expect(otherBooking.status).toBe(201);

    const response = await request(app)
      .get("/api/bookings")
      .set("Authorization", `Bearer ${accessToken(listOwner)}`);

    expect(response.status).toBe(200);
    expect(response.body.data.bookings).toHaveLength(1);
    expect(response.body.data.bookings[0]).toMatchObject({
      id: primaryBooking.body.data.booking.id,
      userId: listOwner.id,
      event: {
        id: event.id,
        title: event.title,
        code: event.code
      }
    });
    expect(response.body.data.bookings[0].id).not.toBe(
      otherBooking.body.data.booking.id
    );
  });

  it("prevents other users and admins from cancelling someone else's booking", async () => {
    const event = await createEvent({ totalSeats: 5 });
    const created = await book(regularUser, event.id, 2);
    const bookingId = created.body.data.booking.id;

    const otherUserResponse = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${accessToken(otherUser)}`);
    const adminResponse = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${accessToken(adminUser)}`);

    expect(otherUserResponse.status).toBe(404);
    expect(adminResponse.status).toBe(404);
    expect(
      await database().booking.findUnique({ where: { id: bookingId } })
    ).toMatchObject({ status: "CONFIRMED" });
    expect(
      await database().event.findUnique({ where: { id: event.id } })
    ).toMatchObject({ availableSeats: 3 });
  });

  it("cancels a booking and restores its seats exactly once", async () => {
    const event = await createEvent({ totalSeats: 6 });
    const created = await book(regularUser, event.id, 3);
    const bookingId = created.body.data.booking.id;
    expect(
      await database().event.findUnique({ where: { id: event.id } })
    ).toMatchObject({ availableSeats: 3 });

    const cancelled = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${accessToken(regularUser)}`);
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.booking.status).toBe("CANCELLED");

    const repeated = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${accessToken(regularUser)}`);
    expect(repeated.status).toBe(409);
    expect(repeated.body.error.code).toBe("BOOKING_ALREADY_CANCELLED");

    const [persisted, updatedEvent] = await Promise.all([
      database().booking.findUnique({ where: { id: bookingId } }),
      database().event.findUnique({ where: { id: event.id } })
    ]);
    expect(persisted).toMatchObject({ status: "CANCELLED", quantity: 3 });
    expect(persisted?.updatedAt.getTime()).toBeGreaterThanOrEqual(
      persisted?.createdAt.getTime() ?? 0
    );
    expect(updatedEvent?.availableSeats).toBe(6);
    await expect(
      database().emailNotification.findMany({
        where: { bookingId },
        select: { type: true, status: true }
      })
    ).resolves.toContainEqual({
      type: "BOOKING_CANCELLED",
      status: "PENDING"
    });
  });

  it("rejects cancellation after the event starts without restoring seats", async () => {
    const event = await createEvent({ totalSeats: 5 });
    const created = await book(regularUser, event.id, 2);
    const bookingId = created.body.data.booking.id;
    await database().event.update({
      where: { id: event.id },
      data: { startsAt: new Date(Date.now() - 60 * 1000) }
    });

    const response = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${accessToken(regularUser)}`);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EVENT_STARTED");
    expect(
      await database().booking.findUnique({ where: { id: bookingId } })
    ).toMatchObject({ status: "CONFIRMED" });
    expect(
      await database().event.findUnique({ where: { id: event.id } })
    ).toMatchObject({ availableSeats: 3 });
  });

  it("prevents concurrent bookings from overselling the event", async () => {
    const event = await createEvent({ totalSeats: 5 });
    const results = await Promise.all([
      book(regularUser, event.id, 4),
      book(otherUser, event.id, 4)
    ]);

    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    const [updatedEvent, bookings] = await Promise.all([
      database().event.findUnique({ where: { id: event.id } }),
      database().booking.findMany({ where: { eventId: event.id } })
    ]);
    expect(updatedEvent?.availableSeats).toBe(1);
    expect(bookings).toHaveLength(1);
    expect(bookings[0].quantity).toBe(4);
  });

  it("rolls back the seat decrement if booking persistence fails", async () => {
    const event = await createEvent({ totalSeats: 6 });
    const unknownUser: TestUser = { id: randomUUID(), role: "USER" };
    const response = await book(unknownUser, event.id, 2);

    expect(response.status).toBe(500);
    expect(response.body.error.code).toBe("INTERNAL_SERVER_ERROR");
    expect(response.body.error.message).not.toContain("Foreign key");
    expect(
      await database().booking.count({ where: { eventId: event.id } })
    ).toBe(0);
    expect(
      await database().event.findUnique({ where: { id: event.id } })
    ).toMatchObject({ availableSeats: 6 });
  });
});