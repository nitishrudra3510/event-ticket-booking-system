import { randomBytes } from "node:crypto";
import request from "supertest";
import { AuthService } from "../src/auth/auth.service";
import { createApp } from "../src/app";

describe("health endpoint", () => {
  it("responds successfully without authentication or database services", async () => {
    const authService = new AuthService(
      {
        findByEmail: async () => null,
        create: async () => {
          throw new Error("User repository is not used by the health endpoint");
        }
      },
      randomBytes(32).toString("base64url")
    );
    const app = createApp(authService);

    const response = await request(app).get("/health");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: "ok" });
  });
});
