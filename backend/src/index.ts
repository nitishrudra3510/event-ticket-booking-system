import "dotenv/config";
import type { Store } from "express-rate-limit";
import { AuthService } from "./auth/auth.service";
import { connectRedisLoginRateLimitStore } from "./auth/redis-login-rate-limit-store";
import { PrismaUserRepository } from "./auth/prisma-user.repository";
import { createApp } from "./app";
import { BookingService } from "./bookings/booking.service";
import { PrismaBookingRepository } from "./bookings/prisma-booking.repository";
import { createPrismaClient } from "./db/prisma";
import { EventService } from "./events/event.service";
import { PrismaEventRepository } from "./events/prisma-event.repository";
import { PaymentService } from "./payments/payment.service";
import { EmailService } from "./email/email.service";
import { TicketService } from "./tickets/ticket.service";
import { AnalyticsService } from "./analytics/analytics.service";
import pino from "pino";

const logger = pino({ level: process.env.LOG_LEVEL ?? "info" });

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

async function start(): Promise<void> {
  const jwtSecret = getJwtSecret();
  const prisma = createPrismaClient();
  let sharedRateLimitStore: Awaited<
    ReturnType<typeof connectRedisLoginRateLimitStore>
  > | undefined;

  try {
    let loginRateLimitStore: Store | undefined;
    if (process.env.NODE_ENV === "production") {
      sharedRateLimitStore = await connectRedisLoginRateLimitStore(
        process.env.REDIS_URL
      );
      loginRateLimitStore = sharedRateLimitStore.store;
    }

    const authService = new AuthService(
      new PrismaUserRepository(prisma),
      jwtSecret
    );
    const eventService = new EventService(new PrismaEventRepository(prisma));
    const bookingService = new BookingService(
      new PrismaBookingRepository(prisma)
    );
    const paymentService = new PaymentService(prisma, {
      keyId: process.env.RAZORPAY_KEY_ID,
      keySecret: process.env.RAZORPAY_KEY_SECRET,
      webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET
    });
    const expirePendingPayments = () => {
      void paymentService.expirePendingPayments().catch((error: unknown) => {
        const errorType = error instanceof Error ? error.name : "UnknownError";
        logger.error({ errorType }, "Pending payment expiry failed");
      });
    };
    expirePendingPayments();
    const paymentExpiryTimer = setInterval(expirePendingPayments, 30_000);
    paymentExpiryTimer.unref();
    const emailService = new EmailService(prisma, {
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT
        ? Number(process.env.SMTP_PORT)
        : undefined,
      secure: process.env.SMTP_SECURE === "true",
      user: process.env.SMTP_USER,
      password: process.env.SMTP_PASSWORD,
      from: process.env.EMAIL_FROM
    });
    if (!emailService.isConfigured) {
      logger.warn("Email delivery is disabled; outbox notifications will remain queued");
    }
    const processEmailNotifications = () => {
      void emailService.processPendingNotifications().catch((error: unknown) => {
        const errorType = error instanceof Error ? error.name : "UnknownError";
        logger.error({ errorType }, "Email notification worker failed");
      });
    };
    processEmailNotifications();
    const emailNotificationTimer = setInterval(
      processEmailNotifications,
      30_000
    );
    emailNotificationTimer.unref();
    const ticketService = new TicketService(prisma);
    const analyticsService = new AnalyticsService(prisma);
    const app = createApp(authService, {
      loginRateLimitStore,
      events: {
        service: eventService,
        historyService: eventService,
        jwtSecret
      },
      bookings: { service: bookingService, jwtSecret },
      payments: { service: paymentService, jwtSecret },
      tickets: { service: ticketService, jwtSecret },
      analytics: { service: analyticsService, jwtSecret },
      readinessCheck: async () => {
        await prisma.$queryRaw`SELECT 1`;
      }
    });
    const port = Number(process.env.PORT ?? 5000);
    const host =
      process.env.HOST ??
      (process.env.NODE_ENV === "production" ? "0.0.0.0" : "127.0.0.1");

    const server = app.listen(port, host, () => {
      console.log(`Backend listening on ${host}:${port}`);
    });

    async function shutdown(): Promise<void> {
      clearInterval(paymentExpiryTimer);
      clearInterval(emailNotificationTimer);
      server.close(async () => {
        await Promise.all([
          prisma.$disconnect(),
          sharedRateLimitStore?.close()
        ]);
        process.exit(0);
      });
    }

    process.once("SIGINT", () => void shutdown());
    process.once("SIGTERM", () => void shutdown());
  } catch (error) {
    await Promise.all([
      prisma.$disconnect(),
      sharedRateLimitStore?.close()
    ]);
    throw error;
  }
}

void start().catch(() => {
  logger.error(
    "Backend startup failed; verify JWT_SECRET, DATABASE_URL, and production REDIS_URL configuration."
  );
  process.exitCode = 1;
});
