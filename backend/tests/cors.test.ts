import { randomBytes, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import request from "supertest";
import { AuthService } from "../src/auth/auth.service";
import { createApp } from "../src/app";
import type { EventServiceContract } from "../src/events/event.types";

const productionFrontendOrigin = "https://tickets.example.test";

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
  const event = {
    ...eventPayload,
    description: eventPayload.description,
    startsAt: new Date(eventPayload.startsAt),
    endsAt: new Date(eventPayload.endsAt),
    id: randomUUID(),
    availableSeats: eventPayload.totalSeats,
    createdAt: new Date("2029-01-01T00:00:00.000Z"),
    updatedAt: new Date("2029-01-01T00:00:00.000Z")
  };
  const eventService: EventServiceContract = {
    create: async () => event,
    update: async () => event,
    delete: async () => true,
    addSeats: async () => event,
    listUpcoming: async () => [event]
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
  const app = createApp(authService, {
    events: { service: eventService, jwtSecret }
  });
  const adminToken = jwt.sign(
    { role: "ADMIN" },
    jwtSecret,
    { subject: randomUUID(), expiresIn: "1h" }
  );

  return { app, adminToken };
}

describe("CORS configuration", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousFrontendUrl = process.env.FRONTEND_URL;

  afterEach(() => {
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
  });

  function configure(environment: string, frontendUrl?: string) {
    process.env.NODE_ENV = environment;
    if (frontendUrl === undefined) {
      delete process.env.FRONTEND_URL;
    } else {
      process.env.FRONTEND_URL = frontendUrl;
    }
  }

  it("allows the configured production frontend origin", async () => {
    configure("production", productionFrontendOrigin);
    const { app } = createFixture();

    const response = await request(app)
      .get("/api/events")
      .set("Origin", productionFrontendOrigin);

    expect(response.status).toBe(200);
    expect(response.headers["access-control-allow-origin"]).toBe(
      productionFrontendOrigin
    );
    expect(response.headers.vary).toContain("Origin");
  });

  it("rejects an origin that is not configured", async () => {
    configure("production", productionFrontendOrigin);
    const { app } = createFixture();

    const response = await request(app)
      .get("/api/events")
      .set("Origin", "https://unconfigured.example.test");

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("CORS_ORIGIN_DENIED");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("handles preflight and permits Authorization and Content-Type headers", async () => {
    configure("production", productionFrontendOrigin);
    const { app } = createFixture();

    const response = await request(app)
      .options("/api/events")
      .set("Origin", productionFrontendOrigin)
      .set("Access-Control-Request-Method", "PUT")
      .set("Access-Control-Request-Headers", "authorization,content-type");

    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe(
      productionFrontendOrigin
    );
    const allowedMethods =
      response.headers["access-control-allow-methods"].split(", ");
    expect(allowedMethods).toEqual(
      expect.arrayContaining(["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"])
    );
    expect(
      response.headers["access-control-allow-headers"]
        .toLowerCase()
        .split(",")
        .map((header: string) => header.trim())
    ).toEqual(expect.arrayContaining(["authorization", "content-type"]));
    expect(response.headers["access-control-allow-credentials"]).toBeUndefined();
  });

  it("supports authenticated API requests from the configured frontend", async () => {
    configure("production", productionFrontendOrigin);
    const { app, adminToken } = createFixture();

    const response = await request(app)
      .post("/api/events")
      .set("Origin", productionFrontendOrigin)
      .set("Authorization", `Bearer ${adminToken}`)
      .send(eventPayload);

    expect(response.status).toBe(201);
    expect(response.headers["access-control-allow-origin"]).toBe(
      productionFrontendOrigin
    );
  });

  it("preserves authentication requirements for allowed origins", async () => {
    configure("production", productionFrontendOrigin);
    const { app } = createFixture();

    const response = await request(app)
      .post("/api/events")
      .set("Origin", productionFrontendOrigin)
      .send(eventPayload);

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
    expect(response.headers["access-control-allow-origin"]).toBe(
      productionFrontendOrigin
    );
  });

  it("allows only explicit localhost origins in development", async () => {
    configure("development");
    const { app } = createFixture();

    const localResponse = await request(app)
      .get("/api/events")
      .set("Origin", "http://localhost:5173");
    const otherPortResponse = await request(app)
      .get("/api/events")
      .set("Origin", "http://localhost:5174");

    expect(localResponse.status).toBe(200);
    expect(localResponse.headers["access-control-allow-origin"]).toBe(
      "http://localhost:5173"
    );
    expect(otherPortResponse.status).toBe(403);
  });

  it("fails clearly when FRONTEND_URL is missing in production", () => {
    configure("production");

    expect(() => createFixture()).toThrow(
      "FRONTEND_URL must be configured in production"
    );
  });

  it("rejects a wildcard production frontend origin", () => {
    configure("production", "*");

    expect(() => createFixture()).toThrow(
      "FRONTEND_URL must be a valid HTTP(S) origin"
    );
  });
});
