import { randomBytes, randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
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

function createAuthFixture() {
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
    app: createApp(new AuthService(userRepository, jwtSecret)),
    jwtSecret,
    users,
    userRepository
  };
}

describe("authentication routes", () => {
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
