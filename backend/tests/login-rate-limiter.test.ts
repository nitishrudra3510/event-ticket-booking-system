import { createHash } from "node:crypto";
import express from "express";
import { RedisStore } from "rate-limit-redis";
import type { RedisReply } from "rate-limit-redis";
import type { Store } from "express-rate-limit";
import request from "supertest";
import { createLoginRateLimiter } from "../src/auth/login-rate-limiter";
import { connectRedisLoginRateLimitStore } from "../src/auth/redis-login-rate-limit-store";

interface Counter {
  hits: number;
  resetAt: number;
}

class SharedRedisTestServer {
  private readonly scripts = new Map<string, string>();
  private readonly counters = new Map<string, Counter>();

  async sendCommand(...args: string[]): Promise<RedisReply> {
    const [command, ...parameters] = args;

    if (command === "SCRIPT" && parameters[0] === "LOAD") {
      const script = parameters[1]!;
      const hash = createHash("sha1").update(script).digest("hex");
      this.scripts.set(hash, script);
      return hash;
    }

    if (command === "EVALSHA") {
      const [hash, , key, windowMs] = parameters;
      const script = this.scripts.get(hash!);
      if (!script) throw new Error("NOSCRIPT script is not loaded");

      const now = Date.now();
      const current = this.counters.get(key!);
      if (!current || current.resetAt <= now) {
        this.counters.delete(key!);
      }

      if (script.includes('redis.call("INCR"')) {
        const counter = this.counters.get(key!);
        const next: Counter = counter
          ? { ...counter, hits: counter.hits + 1 }
          : { hits: 1, resetAt: now + Number(windowMs) };
        this.counters.set(key!, next);
        return [next.hits, next.resetAt - now];
      }

      const counter = this.counters.get(key!);
      return counter
        ? [counter.hits, counter.resetAt - now]
        : [false, -2];
    }

    if (command === "DECR") {
      const counter = this.counters.get(parameters[0]!);
      if (counter) counter.hits -= 1;
      return counter?.hits ?? 0;
    }

    if (command === "DEL") {
      return this.counters.delete(parameters[0]!) ? 1 : 0;
    }

    throw new Error("Unsupported Redis test command");
  }
}

function createLoginApp(store: Store) {
  const app = express();
  app.post("/login", createLoginRateLimiter(store), (_request, response) => {
    response.status(401).json({
      error: { code: "UNAUTHORIZED", message: "Invalid credentials" }
    });
  });
  return app;
}

describe("shared login rate-limit store", () => {
  it("shares failed-login counts across separate Redis store instances", async () => {
    const redis = new SharedRedisTestServer();
    const createStore = () =>
      new RedisStore({
        prefix: "login-test:",
        sendCommand: (...args) => redis.sendCommand(...args)
      });
    const firstInstance = createLoginApp(createStore());
    const secondInstance = createLoginApp(createStore());

    for (let attempt = 0; attempt < 5; attempt += 1) {
      await expect(request(firstInstance).post("/login")).resolves.toMatchObject({
        status: 401
      });
      await expect(request(secondInstance).post("/login")).resolves.toMatchObject({
        status: 401
      });
    }

    const limited = await request(firstInstance).post("/login");
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");
  });

  it("fails closed with a safe 503 when the shared store errors", async () => {
    const store: Store = {
      increment: jest
        .fn()
        .mockRejectedValue(
          new Error("redis://user:private-password@private-host")
        ),
      decrement: jest.fn(),
      resetKey: jest.fn()
    };
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    try {
      const response = await request(createLoginApp(store)).post("/login");

      expect(response.status).toBe(503);
      expect(response.body).toEqual({
        error: {
          code: "RATE_LIMIT_UNAVAILABLE",
          message: "Login is temporarily unavailable. Please try again later."
        }
      });
      expect(JSON.stringify(response.body)).not.toContain("private-password");
      expect(log).toHaveBeenCalledWith("Login rate-limit store is unavailable");
    } finally {
      log.mockRestore();
    }
  });

  it("requires a Redis URL for a production store", async () => {
    await expect(connectRedisLoginRateLimitStore(undefined)).rejects.toThrow(
      "REDIS_URL is required"
    );
  });

  it("rejects an unreachable Redis endpoint without exposing its URL", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    try {
      await expect(
        connectRedisLoginRateLimitStore("redis://127.0.0.1:1")
      ).rejects.toThrow("Unable to connect to the required Redis login limiter");
      expect(log).toHaveBeenCalledWith("Login rate-limit Redis client error");
    } finally {
      log.mockRestore();
    }
  });
});
