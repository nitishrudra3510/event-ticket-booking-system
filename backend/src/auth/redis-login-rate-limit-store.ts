import { RedisStore } from "rate-limit-redis";
import { createClient } from "redis";
import type { Store } from "express-rate-limit";

const REDIS_CONNECT_TIMEOUT_MS = 5_000;
const REDIS_RECONNECT_ATTEMPTS = 3;

export interface RedisLoginRateLimitStore {
  store: Store;
  close: () => Promise<void>;
}

export async function connectRedisLoginRateLimitStore(
  redisUrl: string | undefined
): Promise<RedisLoginRateLimitStore> {
  if (!redisUrl?.trim()) {
    throw new Error("REDIS_URL is required for the production login limiter");
  }

  const client = createClient({
    url: redisUrl,
    disableOfflineQueue: true,
    socket: {
      connectTimeout: REDIS_CONNECT_TIMEOUT_MS,
      reconnectStrategy: (retries) =>
        retries >= REDIS_RECONNECT_ATTEMPTS ? false : retries * 250
    }
  });

  client.on("error", () => {
    console.error("Login rate-limit Redis client error");
  });

  try {
    await client.connect();
  } catch {
    client.destroy();
    throw new Error("Unable to connect to the required Redis login limiter");
  }

  return {
    store: new RedisStore({
      prefix: "event-ticket-booking:login:",
      sendCommand: (...args) => client.sendCommand(args)
    }),
    close: async () => {
      if (client.isOpen) {
        await client.quit();
      }
    }
  };
}
