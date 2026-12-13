import { randomBytes } from "node:crypto";
import request from "supertest";
import { AuthService } from "../src/auth/auth.service";
import { createApp } from "../src/app";
import type { EventServiceContract } from "../src/events/event.types";

describe("production request error handling", () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousFrontendUrl = process.env.FRONTEND_URL;

  afterEach(() => {
    jest.restoreAllMocks();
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

  it("does not include exception messages in production logs or responses", async () => {
    process.env.NODE_ENV = "production";
    process.env.FRONTEND_URL = "https://tickets.example.test";

    const jwtSecret = randomBytes(32).toString("base64url");
    const authService = new AuthService(
      {
        findByEmail: async () => null,
        create: async () => {
          throw new Error("Auth repository is not used by this test");
        }
      },
      jwtSecret
    );
    const internalError = new Error("JWT_SECRET=private-value");
    const eventService: EventServiceContract = {
      create: async () => {
        throw internalError;
      },
      update: async () => {
        throw internalError;
      },
      delete: async () => {
        throw internalError;
      },
      addSeats: async () => {
        throw internalError;
      },
      listUpcoming: async () => {
        throw internalError;
      }
    };
    const app = createApp(authService, {
      events: { service: eventService, jwtSecret }
    });
    const errorLog = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await request(app).get("/api/events");
    const logged = JSON.stringify(errorLog.mock.calls);

    expect(response.status).toBe(500);
    expect(response.body.error).toEqual({
      code: "INTERNAL_SERVER_ERROR",
      message: "An unexpected error occurred"
    });
    expect(logged).not.toContain("private-value");
    expect(logged).not.toContain("JWT_SECRET");
    expect(errorLog).toHaveBeenCalledWith("Unhandled request error");
  });
});
