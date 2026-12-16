import { createHash } from "node:crypto";
import nodemailer, { type Transporter } from "nodemailer";
import pino from "pino";
import type { Prisma, PrismaClient } from "../generated/prisma/client";

export type EmailNotificationType =
  | "BOOKING_CONFIRMED"
  | "PAYMENT_CONFIRMED"
  | "BOOKING_CANCELLED"
  | "PAYMENT_FAILED"
  | "PAYMENT_REFUNDED"
  | "REFUND_PENDING"
  | "REFUND_REQUIRED"
  | "REFUND_FAILED";

type EmailMessage = {
  from: string;
  to: string;
  subject: string;
  html: string;
  messageId: string;
};

export interface EmailTransport {
  sendMail(message: EmailMessage): Promise<{ messageId?: string }>;
}

type EmailTransportOptions = {
  host: string;
  port: number;
  secure: boolean;
  auth: { user: string; pass: string };
  connectionTimeout: number;
  greetingTimeout: number;
  socketTimeout: number;
};

export type EmailTransportFactory = (
  options: EmailTransportOptions
) => EmailTransport;

const logger = pino({ level: process.env.LOG_LEVEL ?? "info" });
const MAX_ATTEMPTS = 5;
const RETRY_DELAYS_MS = [30_000, 120_000, 600_000, 1_800_000];
const PROCESSING_LEASE_MS = 120_000;
const BATCH_SIZE = 25;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case "&":
        return "&amp;";
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case '"':
        return "&quot;";
      case "'":
        return "&#39;";
      default:
        return character;
    }
  });
}

function safeSubject(value: string): string {
  return value.replace(/[\r\n]/g, " ");
}

export function bookingConfirmationTemplate(input: {
  bookingReference: string;
  eventName: string;
  quantity: number;
  totalPrice: number;
}) {
  const safeEventName = escapeHtml(input.eventName);
  return {
    subject: safeSubject(`Booking confirmed: ${input.eventName}`),
    html: `<h1>Booking confirmed</h1><p>${safeEventName}</p><p>Reference: ${escapeHtml(input.bookingReference)}</p><p>Tickets: ${input.quantity}</p><p>Total: INR ${input.totalPrice.toFixed(2)}</p>`
  };
}

export function notificationTemplate(
  type: EmailNotificationType,
  booking: {
    bookingReference: string;
    quantity: number;
    totalPrice: number;
    event: { title: string };
  }
) {
  const reference = escapeHtml(booking.bookingReference);
  const eventTitle = escapeHtml(booking.event.title);
  const details = `<p>${eventTitle}</p><p>Reference: ${reference}</p><p>Tickets: ${booking.quantity}</p>`;

  switch (type) {
    case "BOOKING_CONFIRMED":
      return bookingConfirmationTemplate({
        bookingReference: booking.bookingReference,
        eventName: booking.event.title,
        quantity: booking.quantity,
        totalPrice: booking.totalPrice
      });
    case "PAYMENT_CONFIRMED":
      return {
        subject: safeSubject(`Booking confirmed: ${booking.bookingReference}`),
        html: `<h1>Booking confirmed</h1>${details}<p>Payment received: INR ${booking.totalPrice.toFixed(2)}</p>`
      };
    case "BOOKING_CANCELLED":
      return {
        subject: `Booking cancelled: ${booking.bookingReference}`,
        html: `<h1>Booking cancelled</h1>${details}`
      };
    case "PAYMENT_FAILED":
      return {
        subject: `Payment not completed: ${booking.bookingReference}`,
        html: `<h1>Payment not completed</h1>${details}<p>No successful payment was recorded.</p>`
      };
    case "PAYMENT_REFUNDED":
      return {
        subject: `Refund completed: ${booking.bookingReference}`,
        html: `<h1>Refund completed</h1>${details}<p>Refunded: INR ${booking.totalPrice.toFixed(2)}</p>`
      };
    case "REFUND_PENDING":
      return {
        subject: `Refund initiated: ${booking.bookingReference}`,
        html: `<h1>Refund initiated</h1>${details}<p>The payment provider is processing your refund.</p>`
      };
    case "REFUND_REQUIRED":
      return {
        subject: `Payment review required: ${booking.bookingReference}`,
        html: `<h1>Payment review required</h1>${details}<p>Your refund requires manual review. The organizer will provide an update.</p>`
      };
    case "REFUND_FAILED":
      return {
        subject: `Refund update: ${booking.bookingReference}`,
        html: `<h1>Refund needs attention</h1>${details}<p>The payment provider could not complete the refund. The organizer has been notified.</p>`
      };
  }
}

export async function enqueueEmailNotification(
  transaction: Prisma.TransactionClient,
  input: {
    bookingId: string;
    eventKey: string;
    recipient: string;
    type: EmailNotificationType;
  }
): Promise<void> {
  await transaction.emailNotification.createMany({
    data: [
      {
        bookingId: input.bookingId,
        eventKey: input.eventKey,
        recipient: input.recipient,
        type: input.type,
        status: "PENDING"
      }
    ],
    skipDuplicates: true
  });
}

function defaultTransportFactory(
  options: EmailTransportOptions
): EmailTransport {
  const transport: Transporter = nodemailer.createTransport(options);
  return {
    sendMail: (message) => transport.sendMail(message)
  };
}

export class EmailService {
  private readonly transporter: EmailTransport | null;
  private readonly from: string | null;

  constructor(
    private readonly prisma: PrismaClient,
    private readonly options: {
      host?: string;
      port?: number;
      secure?: boolean;
      user?: string;
      password?: string;
      from?: string;
    },
    transportFactory: EmailTransportFactory = defaultTransportFactory
  ) {
    this.from = options.from?.trim() || null;
    this.transporter =
      options.host && options.user && options.password && this.from
        ? transportFactory({
            host: options.host,
            port: options.port ?? 587,
            secure: options.secure ?? false,
            auth: { user: options.user, pass: options.password },
            connectionTimeout: 15_000,
            greetingTimeout: 15_000,
            socketTimeout: 30_000
          })
        : null;
  }

  get isConfigured(): boolean {
    return this.transporter !== null && this.from !== null;
  }

  async processPendingNotifications(now = new Date()): Promise<number> {
    if (!this.transporter || !this.from) return 0;

    const leaseExpiredAt = new Date(now.getTime() - PROCESSING_LEASE_MS);
    const notifications = await this.prisma.emailNotification.findMany({
      where: {
        OR: [
          {
            status: "PENDING",
            attempts: { lt: MAX_ATTEMPTS },
            nextAttemptAt: { lte: now }
          },
          {
            status: "PROCESSING",
            processingAt: { lte: leaseExpiredAt }
          }
        ]
      },
      select: {
        id: true,
        eventKey: true,
        bookingId: true,
        type: true,
        recipient: true,
        attempts: true,
        status: true,
        processingAt: true,
        booking: {
          select: {
            bookingReference: true,
            quantity: true,
            totalPrice: true,
            event: { select: { title: true } }
          }
        }
      },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      take: BATCH_SIZE
    });

    let sentCount = 0;
    for (const notification of notifications) {
      if (notification.status === "PROCESSING") {
        if (notification.attempts >= MAX_ATTEMPTS) {
          const exhausted = await this.prisma.emailNotification.updateMany({
            where: {
              id: notification.id,
              status: "PROCESSING",
              processingAt: { lte: leaseExpiredAt },
              attempts: { gte: MAX_ATTEMPTS }
            },
            data: {
              status: "FAILED",
              processingAt: null,
              lastError: "Delivery attempts exhausted"
            }
          });
          if (exhausted.count === 1) {
            logger.error(
              { notificationId: notification.id, attempts: notification.attempts },
              "Email notification retry limit reached"
            );
          }
          continue;
        }
      }

      const claimWhere =
        notification.status === "PENDING"
          ? {
              id: notification.id,
              status: "PENDING" as const,
              attempts: notification.attempts,
              nextAttemptAt: { lte: now }
            }
          : {
              id: notification.id,
              status: "PROCESSING" as const,
              attempts: notification.attempts,
              processingAt: { lte: leaseExpiredAt }
            };
      const claimed = await this.prisma.emailNotification.updateMany({
        where: claimWhere,
        data: {
          status: "PROCESSING",
          attempts: { increment: 1 },
          processingAt: now
        }
      });
      if (claimed.count !== 1) continue;

      const template = notificationTemplate(notification.type, {
        bookingReference: notification.booking.bookingReference,
        quantity: notification.booking.quantity,
        totalPrice: notification.booking.totalPrice.toNumber(),
        event: notification.booking.event
      });
      const messageId = `${createHash("sha256")
        .update(notification.eventKey)
        .digest("hex")}@event-ticket-booking.invalid`;

      let providerMessageId: string | undefined;
      try {
        const result = await this.transporter.sendMail({
          from: this.from,
          to: notification.recipient,
          subject: template.subject,
          html: template.html,
          messageId: `<${messageId}>`
        });
        providerMessageId = result.messageId;
      } catch (error) {
        const attempts = notification.attempts + 1;
        const exhausted = attempts >= MAX_ATTEMPTS;
        const retryDelay = RETRY_DELAYS_MS[attempts - 1];
        const retryAt = retryDelay === undefined
          ? null
          : new Date(now.getTime() + retryDelay);
        const updated = await this.prisma.emailNotification.updateMany({
          where: {
            id: notification.id,
            status: "PROCESSING",
            processingAt: now
          },
          data: {
            status: exhausted ? "FAILED" : "PENDING",
            processingAt: null,
            nextAttemptAt: retryAt ?? now,
            lastError: "SMTP delivery failed"
          }
        });
        if (updated.count === 1) {
          const errorType = error instanceof Error ? error.name : "UnknownError";
          logger[exhausted ? "error" : "warn"](
            { notificationId: notification.id, attempts, errorType },
            exhausted
              ? "Email notification retry limit reached"
              : "Email notification delivery failed; retry scheduled"
          );
        }
        continue;
      }

      const markedSent = await this.prisma.emailNotification.updateMany({
        where: {
          id: notification.id,
          status: "PROCESSING",
          processingAt: now
        },
        data: {
          status: "SENT",
          processingAt: null,
          providerMessageId: providerMessageId ?? null,
          sentAt: now,
          lastError: null
        }
      });
      if (markedSent.count === 1) sentCount++;
    }
    return sentCount;
  }
}
