import { randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { AuthService } from "../src/auth/auth.service";
import { createApp } from "../src/app";
import { EventConflictError } from "../src/events/event.errors";

type TestEvent = {
  id: string;
  code: string;
  title: string;
  category: string;
  venue: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date | null;
  ticketPrice: number;
  totalSeats: number;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
};

const event = (): TestEvent => ({
  id: randomUUID(),
  code: "EVT-2030-001",
  title: "Technology Summit",
  category: "Technology",
  venue: "Main Hall",
  description: "Annual technology conference",
  startsAt: new Date("2030-04-15T18:00:00.000Z"),
  endsAt: new Date("2030-04-15T20:00:00.000Z"),
  ticketPrice: 99.5,
  totalSeats: 120,
  availableSeats: 120,
  createdAt: new Date("2029-01-01T00:00:00.000Z"),
  updatedAt: new Date("2029-01-01T00:00:00.000Z")
});

const eventPayload = {
  code: "EVT-2030-001",
  title: "Technology Summit",
  category: "Technology",
  venue: "Main Hall",
  description: "Annual technology conference",
  startsAt: "2030-04-15T18:00:00.000Z",
  endsAt: "2030-04-15T20:00:00.000Z",
  ticketPrice: 99.5,
  totalSeats: 120
};

function createFixture() {
  const jwtSecret = randomBytes(32).toString("base64url");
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
    create: jest.fn(async () => event()),
    update: jest.fn(async (): Promise<TestEvent | null> => event()),
    delete: jest.fn(async (): Promise<boolean> => true),
    addSeats: jest.fn(async () => event()),
    listUpcoming: jest.fn(async () => [event()])
  };
  const app = createApp(authService, {
    events: { service: eventService, jwtSecret }
  });
  const tokenFor = (role: "USER" | "ADMIN") =>
    jwt.sign({ role }, jwtSecret, {
      subject: randomUUID(),
      expiresIn: "1h"
    });

  return { app, eventService, tokenFor };
}

describe("event management routes", () => {
  it("allows an admin to create an event", async () => {
    const { app, eventService, tokenFor } = createFixture();
    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send(eventPayload);

    expect(response.status).toBe(201);
    expect(response.body.data.event).toMatchObject({
      code: eventPayload.code,
      title: eventPayload.title,
      category: eventPayload.category,
      totalSeats: eventPayload.totalSeats,
      availableSeats: eventPayload.totalSeats
    });
    expect(eventService.create).toHaveBeenCalledWith(
      expect.objectContaining({ code: eventPayload.code })
    );
  });

  it("rejects unauthenticated creation", async () => {
    const { app } = createFixture();
    const response = await request(app).post("/api/events").send(eventPayload);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects creation by a normal user", async () => {
    const { app, tokenFor } = createFixture();
    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor("USER")}`)
      .send(eventPayload);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("rejects event creation when required fields are missing", async () => {
    const { app, tokenFor } = createFixture();
    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send({ title: eventPayload.title });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });

  it.each([
    [{ ...eventPayload, startsAt: "not-a-date" }],
    [{ ...eventPayload, ticketPrice: -0.01 }],
    [{ ...eventPayload, ticketPrice: "99.50" }],
    [{ ...eventPayload, totalSeats: 0 }],
    [{ ...eventPayload, totalSeats: 3.5 }]
  ])("rejects invalid event fields", async (payload) => {
    const { app, tokenFor, eventService } = createFixture();
    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send(payload);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(eventService.create).not.toHaveBeenCalled();
  });

  it("returns conflict for duplicate event codes", async () => {
    const { app, tokenFor, eventService } = createFixture();
    eventService.create.mockRejectedValueOnce(new EventConflictError());
    const response = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send(eventPayload);

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EVENT_CONFLICT");
  });

  it("allows an admin to update an event", async () => {
    const { app, tokenFor, eventService } = createFixture();
    eventService.update.mockResolvedValueOnce({
      ...event(),
      title: "Updated Summit"
    });
    const response = await request(app)
      .patch("/api/events/event-1")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send({ title: "Updated Summit" });

    expect(response.status).toBe(200);
    expect(response.body.data.event).toMatchObject({
      title: "Updated Summit"
    });
    expect(eventService.update).toHaveBeenCalledWith("event-1", {
      title: "Updated Summit"
    });
  });

  it("returns not found when updating a missing event", async () => {
    const { app, tokenFor, eventService } = createFixture();
    eventService.update.mockResolvedValueOnce(null);
    const response = await request(app)
      .patch("/api/events/missing")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send({ title: "Updated Summit" });

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("EVENT_NOT_FOUND");
  });

  it("allows an admin to delete an event", async () => {
    const { app, tokenFor, eventService } = createFixture();
    const response = await request(app)
      .delete("/api/events/event-1")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`);

    expect(response.status).toBe(204);
    expect(eventService.delete).toHaveBeenCalledWith("event-1");
  });

  it("returns not found when deleting a missing event", async () => {
    const { app, tokenFor, eventService } = createFixture();
    eventService.delete.mockResolvedValueOnce(false);
    const response = await request(app)
      .delete("/api/events/missing")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`);

    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe("EVENT_NOT_FOUND");
  });

  it("allows an admin to add seats and updates both seat counts", async () => {
    const { app, tokenFor, eventService } = createFixture();
    eventService.addSeats.mockResolvedValueOnce({
      ...event(),
      totalSeats: 125,
      availableSeats: 125
    });
    const response = await request(app)
      .post("/api/events/event-1/seats")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
      .send({ quantity: 5 });

    expect(response.status).toBe(200);
    expect(response.body.data.event).toMatchObject({
      totalSeats: 125,
      availableSeats: 125
    });
    expect(eventService.addSeats).toHaveBeenCalledWith("event-1", 5);
  });

  it.each([{ quantity: 0 }, { quantity: -2 }, { quantity: 1.5 }])(
    "rejects invalid seat additions",
    async (payload) => {
      const { app, tokenFor, eventService } = createFixture();
      const response = await request(app)
        .post("/api/events/event-1/seats")
        .set("Authorization", `Bearer ${tokenFor("ADMIN")}`)
        .send(payload);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
      expect(eventService.addSeats).not.toHaveBeenCalled();
    }
  );

  it("rejects every protected mutation for unauthenticated callers", async () => {
    const { app } = createFixture();
    const responses = await Promise.all([
      request(app).post("/api/events").send(eventPayload),
      request(app).patch("/api/events/event-1").send({ title: "Updated" }),
      request(app).delete("/api/events/event-1"),
      request(app).post("/api/events/event-1/seats").send({ quantity: 1 })
    ]);

    expect(responses.map((response) => response.status)).toEqual([
      401, 401, 401, 401
    ]);
  });

  it("rejects every protected mutation for normal users", async () => {
    const { app, tokenFor } = createFixture();
    const authorization = `Bearer ${tokenFor("USER")}`;
    const responses = await Promise.all([
      request(app)
        .post("/api/events")
        .set("Authorization", authorization)
        .send(eventPayload),
      request(app)
        .patch("/api/events/event-1")
        .set("Authorization", authorization)
        .send({ title: "Updated" }),
      request(app)
        .delete("/api/events/event-1")
        .set("Authorization", authorization),
      request(app)
        .post("/api/events/event-1/seats")
        .set("Authorization", authorization)
        .send({ quantity: 1 })
    ]);

    expect(responses.map((response) => response.status)).toEqual([
      403, 403, 403, 403
    ]);
  });

  it("lists upcoming events publicly", async () => {
    const { app, eventService } = createFixture();
    const response = await request(app).get("/api/events");

    expect(response.status).toBe(200);
    expect(response.body.data.events).toHaveLength(1);
    expect(eventService.listUpcoming).toHaveBeenCalledWith({});
  });

  it("returns an empty event list when there are no upcoming events", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousFrontendUrl = process.env.FRONTEND_URL;
    process.env.NODE_ENV = "production";
    process.env.FRONTEND_URL = "https://tickets.example.test";

    try {
      const { app, eventService } = createFixture();
      eventService.listUpcoming.mockResolvedValueOnce([]);

      const response = await request(app).get("/api/events");

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ data: { events: [] } });
      expect(eventService.listUpcoming).toHaveBeenCalledWith({});
    } finally {
      if (previousNodeEnv === undefined) {
        delete process.env.NODE_ENV;
      } else {
        process.env.NODE_ENV = previousNodeEnv;
      }

      if (previousFrontendUrl === undefined) {
        delete process.env.FRONTEND_URL;
      } else {
        process.env.FRONTEND_URL = previousFrontendUrl;
      }
    }
  });

  it.each([
    ["name", "Technology"],
    ["venue", "Main"],
    ["category", "Technology"],
    ["date", "2030-04-15"],
    ["minPrice", "50"],
    ["maxPrice", "150"]
  ])("passes the %s filter to the event service", async (key, value) => {
    const { app, eventService } = createFixture();
    const response = await request(app).get(
      "/api/events?" + new URLSearchParams({ [key]: value })
    );

    expect(response.status).toBe(200);
    expect(eventService.listUpcoming).toHaveBeenCalledWith(
      expect.objectContaining({
        [key]: key.includes("Price") ? Number(value) : value
      })
    );
  });

  it.each([
    "date=2030-02-30",
    "minPrice=-1",
    "maxPrice=invalid",
    "minPrice=100&maxPrice=50"
  ])("rejects invalid query parameters: %s", async (query) => {
    const { app, eventService } = createFixture();
    const response = await request(app).get("/api/events?" + query);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(eventService.listUpcoming).not.toHaveBeenCalled();
  });
});
