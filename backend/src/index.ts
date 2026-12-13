import "dotenv/config";
import { AuthService } from "./auth/auth.service";
import { PrismaUserRepository } from "./auth/prisma-user.repository";
import { createApp } from "./app";
import { BookingService } from "./bookings/booking.service";
import { PrismaBookingRepository } from "./bookings/prisma-booking.repository";
import { createPrismaClient } from "./db/prisma";
import { EventService } from "./events/event.service";
import { PrismaEventRepository } from "./events/prisma-event.repository";

function getJwtSecret(): string {
  const jwtSecret = process.env.JWT_SECRET;
  if (
    !jwtSecret ||
    jwtSecret.startsWith("replace-with-") ||
    Buffer.byteLength(jwtSecret, "utf8") < 32
  ) {
    throw new Error(
      "JWT_SECRET must be set to a random secret of at least 32 bytes"
    );
  }

  return jwtSecret;
}

const jwtSecret = getJwtSecret();
const prisma = createPrismaClient();
const authService = new AuthService(new PrismaUserRepository(prisma), jwtSecret);
const eventService = new EventService(new PrismaEventRepository(prisma));
const bookingService = new BookingService(
  new PrismaBookingRepository(prisma)
);
const app = createApp(authService, {
  events: {
    service: eventService,
    historyService: eventService,
    jwtSecret
  },
  bookings: { service: bookingService, jwtSecret }
});
const port = Number(process.env.PORT ?? 5000);
const host =
  process.env.HOST ??
  (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

const server = app.listen(port, host, () => {
  console.log(`Backend listening on ${host}:${port}`);
});

async function shutdown(): Promise<void> {
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.once("SIGINT", () => void shutdown());
process.once("SIGTERM", () => void shutdown());
