import { randomBytes, randomUUID } from "node:crypto";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import {
  createAuthenticateToken,
  requireRole
} from "../src/middleware/auth.middleware";

const jwtSecret = randomBytes(32).toString("base64url");

function createProtectedApp() {
  const app = express();
  app.get(
    "/protected",
    createAuthenticateToken(jwtSecret),
    requireRole("ADMIN"),
    (req, res) => res.json({ userId: req.authUser?.id, role: req.authUser?.role })
  );
  return app;
}

function createToken(role: "USER" | "ADMIN") {
  return jwt.sign({ role }, jwtSecret, {
    subject: randomUUID(),
    expiresIn: "1h"
  });
}

describe("authentication middleware", () => {
  it("rejects missing bearer tokens", async () => {
    const response = await request(createProtectedApp()).get("/protected");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("rejects invalid bearer tokens", async () => {
    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Authorization", "Bearer invalid.token.value");

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe("INVALID_TOKEN");
  });

  it("rejects a valid USER token when ADMIN is required", async () => {
    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Authorization", `Bearer ${createToken("USER")}`);

    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe("FORBIDDEN");
  });

  it("attaches the authenticated user and allows an ADMIN token", async () => {
    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Authorization", `Bearer ${createToken("ADMIN")}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      userId: expect.any(String),
      role: "ADMIN"
    });
  });

  it("accepts the case-insensitive bearer authentication scheme", async () => {
    const response = await request(createProtectedApp())
      .get("/protected")
      .set("Authorization", `bearer ${createToken("ADMIN")}`);

    expect(response.status).toBe(200);
  });
});
