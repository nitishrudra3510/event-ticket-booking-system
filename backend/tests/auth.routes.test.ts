import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import { MemoryStore, type Store } from "express-rate-limit";
import jwt from "jsonwebtoken";
import request from "supertest";
import { AuthService } from "../src/auth/auth.service";
import { createApp } from "../src/app";

type TestUser = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: "USER" | "ADMIN";
  createdAt: Date;
  updatedAt: Date;
};

function createAuthFixture(loginRateLimitStore?: Store) {
  const users = new Map<string, TestUser>();
  const userRepository = {
    findByEmail: jest.fn(async (email: string) => users.get(email) ?? null),
    create: jest.fn(
      async (input: Pick<TestUser, "name" | "email" | "passwordHash">) => {
        if (users.has(input.email)) {
          throw { code: "P2002" };
        }

        const now = new Date();
        const user: TestUser = {
          ...input,
          id: randomUUID(),
          role: "USER",
          createdAt: now,
          updatedAt: now
        };
        users.set(user.email, user);
        return user;
      }
    )
  };
  const jwtSecret = randomBytes(32).toString("base64url");

  return {
    app: createApp(new AuthService(userRepository, jwtSecret), {
      loginRateLimitStore
    }),
    jwtSecret,
    users,
    userRepository
  };
}

describe("authentication routes", () => {
  it("sets common Helmet security headers", async () => {
    const { app } = createAuthFixture(new MemoryStore());

    const response = await request(app).get("/health");

    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers["content-security-policy"]).toContain(
      "default-src 'self'"
    );
    expect(response.headers["referrer-policy"]).toBe("no-referrer");
  });

  it("registers a user with a bcrypt hash and returns only safe user fields", async () => {
    const { app, users } = createAuthFixture();

    const response = await request(app).post("/api/auth/register").send({
      name: "Ada Lovelace",
      email: "Ada@example.com",
      password: "correct horse battery staple"
    });

    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({
      name: "Ada Lovelace",
      email: "ada@example.com",
      role: "USER"
    });
    expect(response.body.data.user).not.toHaveProperty("passwordHash");

    const storedUser = users.get("ada@example.com");
    expect(storedUser).toBeDefined();
    expect(storedUser?.passwordHash).not.toBe("correct horse battery staple");
    await expect(
      bcrypt.compare("correct horse battery staple", storedUser!.passwordHash)
    ).resolves.toBe(true);
  });

  it("rejects duplicate email registration regardless of email case", async () => {
    const { app } = createAuthFixture();
    const payload = {
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct horse battery staple"
    };

    await request(app).post("/api/auth/register").send(payload);
    const response = await request(app)
      .post("/api/auth/register")
      .send({ ...payload, email: "ADA@example.com" });

    expect(response.status).toBe(409);
    expect(response.body.error.code).toBe("EMAIL_ALREADY_REGISTERED");
  });

  it("logs in valid credentials and returns a verifiable access token", async () => {
    const { app, jwtSecret } = createAuthFixture();
    const credentials = {
      email: "ada@example.com",
      password: "correct horse battery staple"
    };

    await request(app).post("/api/auth/register").send({
      name: "Ada Lovelace",
      ...credentials
    });
    const response = await request(app)
      .post("/api/auth/login")
      .send(credentials);

    expect(response.status).toBe(200);
    expect(response.body.data.user).toMatchObject({
      email: credentials.email,
      role: "USER"
    });
    expect(response.body.data.user).not.toHaveProperty("passwordHash");
    expect(jwt.verify(response.body.data.accessToken, jwtSecret)).toMatchObject({
      sub: expect.any(String),
      role: "USER"
    });
  });

  it("uses the same unauthorized response for unknown users and wrong passwords", async () => {
    const { app } = createAuthFixture();
    const unknownUser = await request(app)
      .post("/api/auth/login")
      .send({ email: "nobody@example.com", password: "wrong-password" });
    await request(app).post("/api/auth/register").send({
      name: "Ada Lovelace",
      email: "ada@example.com",
      password: "correct horse battery staple"
    });
    const wrongPassword = await request(app)
      .post("/api/auth/login")
      .send({ email: "ada@example.com", password: "wrong-password" });

    expect(unknownUser.status).toBe(401);
    expect(wrongPassword.status).toBe(401);
    expect(unknownUser.body.error).toEqual(wrongPassword.body.error);
  });

  it("rate-limits failed login attempts by proxied IP with a safe API error", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    const previousFrontendUrl = process.env.FRONTEND_URL;
    process.env.NODE_ENV = "production";
    process.env.FRONTEND_URL = "https://tickets.example.test";

    try {
      const { app } = createAuthFixture(new MemoryStore());
      expect(app.get("trust proxy")).toBe(1);

      const attemptLogin = (ip: string) =>
        request(app)
          .post("/api/auth/login")
          .set("X-Forwarded-For", ip)
          .send({
            email: "nobody@example.com",
            password: "wrong-password"
          });

      for (let attempt = 0; attempt < 10; attempt += 1) {
        const response = await attemptLogin("198.51.100.10");
        expect(response.status).toBe(401);
      }

      const limitedResponse = await attemptLogin("198.51.100.10");
      expect(limitedResponse.status).toBe(429);
      expect(limitedResponse.body).toEqual({
        error: {
          code: "RATE_LIMITED",
          message: "Too many login attempts. Please try again later."
        }
      });
      expect(limitedResponse.headers["ratelimit-limit"]).toBeDefined();
      await expect(attemptLogin("203.0.113.20")).resolves.toMatchObject({
        status: 401
      });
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
    [{ email: "invalid", password: "password" }],
    [{ email: "ada@example.com", password: "" }]
  ])("returns a validation error for invalid login input", async (payload) => {
    const { app } = createAuthFixture();
    const response = await request(app).post("/api/auth/login").send(payload);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe("VALIDATION_ERROR");
  });
});
