import { randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { AuthService } from "../src/auth/auth.service";
import { createApp } from "../src/app";
import type {
  EventHistoryPage,
  EventHistoryQuery,
  EventRecord,
} from "../src/events/event.types";

function makeEvent(id: string, startsAt: string): EventRecord {
  return {
    id,
    code: `EVT-${id}`,
    title: `Event ${id}`,
    category: "Music",
    description: "Event history test",
    venue: "Test Hall",
    startsAt: new Date(startsAt),
    endsAt: null,
    ticketPrice: 25,
    totalSeats: 10,
    availableSeats: 10,
    createdAt: new Date("2029-01-01T00:00:00.000Z"),
    updatedAt: new Date("2029-01-01T00:00:00.000Z")
  };
}

function createFixture() {
  const jwtSecret = randomBytes(32).toString("base64url");
  const pastEvent = makeEvent("past-001", "2020-04-15T18:00:00.000Z");
  const upcomingEvent = makeEvent("future-001", "2030-04-15T18:00:00.000Z");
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
    create: async () => upcomingEvent,
    update: async () => upcomingEvent,
    delete: async () => true,
    addSeats: async () => upcomingEvent,
    listUpcoming: async () => [upcomingEvent]
  };
  const historyService = {
    findById: jest.fn(async (id: string) =>
      [pastEvent, upcomingEvent].find((event) => event.id === id) ?? null
    ),
    listAll: jest.fn(
      async (_query: EventHistoryQuery): Promise<EventHistoryPage> => ({
        events: [pastEvent, upcomingEvent],
        pagination: {
          currentPage: 1,
          pageSize: 10,
          totalEvents: 2,
          totalPages: 1,
          hasNextPage: false,
          hasPreviousPage: false
        }
      })
    )
  };
  const app = createApp(authService, {
    events: {
      service: eventService,
      historyService,
      jwtSecret
    }
  });
  const tokenFor = (role: "USER" | "ADMIN") =>
    jwt.sign({ role }, jwtSecret, {
      subject: randomUUID(),
      expiresIn: "1h"
    });

  return { app, historyService, pastEvent, upcomingEvent, tokenFor };
}

describe("admin event history route", () => {
  it("returns all dates in the standard response envelope without private data", async () => {
    const { app, historyService, pastEvent, upcomingEvent, tokenFor } =
      createFixture();

    const response = await request(app)
      .get("/api/events/admin/history")
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`);

    expect(response.status).toBe(200);
    expect(response.body.data.events).toMatchObject([
      { id: pastEvent.id, title: pastEvent.title },
      { id: upcomingEvent.id, title: upcomingEvent.title }
    ]);
    expect(response.body.data.events[0]).not.toHaveProperty("passwordHash");
    expect(response.body.data.events[0]).not.toHaveProperty("bookings");
    expect(response.body.data.pagination).toEqual({
      currentPage: 1,
      pageSize: 10,
      totalEvents: 2,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false
    });
    expect(historyService.listAll).toHaveBeenCalledWith({
      filters: {},
      page: 1,
      pageSize: 10,
      timeframe: "all"
    });
    expect(historyService.findById).not.toHaveBeenCalled();
  });

  it("rejects unauthenticated callers", async () => {
    const { app, historyService } = createFixture();

    const response = await request(app).get("/api/events/admin/history");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
    expect(historyService.listAll).not.toHaveBeenCalled();
  });

  it("rejects ordinary USER callers", async () => {
    const { app, historyService, tokenFor } = createFixture();

    const response = await request(app)
      .get("/api/events/admin/history")
      .set("Authorization", `Bearer ${tokenFor("USER")}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
    expect(historyService.listAll).not.toHaveBeenCalled();
  });

  it("retrieves a single admin event without scanning paginated history", async () => {
    const { app, historyService, pastEvent, tokenFor } = createFixture();

    const response = await request(app)
      .get(`/api/events/admin/${pastEvent.id}`)
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`);

    expect(response.status).toBe(200);
    expect(response.body.data.event.id).toBe(pastEvent.id);
    expect(historyService.findById).toHaveBeenCalledWith(pastEvent.id);
    expect(historyService.listAll).not.toHaveBeenCalled();
  });

  it("rejects ordinary USER access to the single-event admin route", async () => {
    const { app, historyService, pastEvent, tokenFor } = createFixture();

    const response = await request(app)
      .get(`/api/events/admin/${pastEvent.id}`)
      .set("Authorization", `Bearer ${tokenFor("USER")}`);

    expect(response.status).toBe(403);
    expect(historyService.findById).not.toHaveBeenCalled();
  });

  it("applies validated filters, timeframe, and custom pagination", async () => {
    const { app, historyService, tokenFor } = createFixture();
    const authorization = `Bearer ${tokenFor("ADMIN")}`;

    const valid = await request(app)
      .get(
        "/api/events/admin/history?name=Event&startDate=2030-04-01&endDate=2030-04-30&minPrice=10&page=3&limit=25&timeframe=past"
      )
      .set("Authorization", authorization);

    expect(valid.status).toBe(200);
    expect(historyService.listAll).toHaveBeenCalledWith({
      filters: {
        name: "Event",
        startDate: "2030-04-01",
        endDate: "2030-04-30",
        minPrice: 10
      },
      page: 3,
      pageSize: 25,
      timeframe: "past"
    });
  });

  it.each([
    "page=0",
    "page=1.5",
    "page=9007199254740991&limit=50",
    "limit=0",
    "limit=51",
    "timeframe=cancelled",
    "maxPrice=-1"
  ])("rejects invalid history query parameters: %s", async (query) => {
    const { app, historyService, tokenFor } = createFixture();

    const response = await request(app)
      .get(`/api/events/admin/history?${query}`)
      .set("Authorization", `Bearer ${tokenFor("ADMIN")}`);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
    expect(historyService.listAll).not.toHaveBeenCalled();
  });
});
