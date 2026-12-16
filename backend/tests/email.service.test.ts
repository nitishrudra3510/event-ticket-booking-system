import {
  bookingConfirmationTemplate,
  enqueueEmailNotification,
  EmailService,
  notificationTemplate,
  type EmailTransport
} from "../src/email/email.service";

describe("email templates", () => {
  it("includes the event, booking reference, quantity and server total", () => {
    const template = bookingConfirmationTemplate({
      bookingReference: "BK-123",
      eventName: "Technology Summit",
      quantity: 2,
      totalPrice: 199
    });

    expect(template.subject).toContain("Technology Summit");
    expect(template.html).toContain("BK-123");
    expect(template.html).toContain("Tickets: 2");
    expect(template.html).toContain("INR 199.00");
  });

  it("escapes untrusted HTML fields and prevents subject header newlines", () => {
    const template = bookingConfirmationTemplate({
      bookingReference: `<img src=x onerror=alert(1)>`,
      eventName: `Summit<script>alert(1)</script>\r\nBcc: victim@example.com`,
      quantity: 1,
      totalPrice: 10
    });

    expect(template.html).toContain(
      "&lt;img src=x onerror=alert(1)&gt;"
    );
    expect(template.html).toContain(
      "Summit&lt;script&gt;alert(1)&lt;/script&gt;"
    );
    expect(template.subject).not.toMatch(/[\r\n]/);
  });

  it.each([
    ["PAYMENT_CONFIRMED", "Booking confirmed"],
    ["BOOKING_CANCELLED", "Booking cancelled"],
    ["PAYMENT_REFUNDED", "Refund completed"],
    ["REFUND_PENDING", "Refund initiated"],
    ["REFUND_REQUIRED", "Payment review required"],
    ["REFUND_FAILED", "Refund needs attention"]
  ] as const)("renders the %s lifecycle notification", (type, title) => {
    const template = notificationTemplate(type, {
      bookingReference: "BK-REFUND",
      quantity: 2,
      totalPrice: 75.5,
      event: { title: "Community concert" }
    });

    expect(template.subject).toContain("BK-REFUND");
    expect(template.html).toContain(`<h1>${title}</h1>`);
    expect(template.html).toContain("Tickets: 2");
    if (type === "PAYMENT_CONFIRMED") {
      expect(template.html).toContain("Payment received: INR 75.50");
    }
  });
});

describe("EmailService outbox delivery", () => {
  const now = new Date("2026-12-15T10:00:00.000Z");
  const queuedNotification = {
    id: "notification-1",
    eventKey: "event:BOOKING_CONFIRMED:booking-1",
    bookingId: "booking-1",
    type: "BOOKING_CONFIRMED",
    recipient: "attendee@example.test",
    attempts: 0,
    status: "PENDING",
    processingAt: null,
    createdAt: now,
    booking: {
      bookingReference: "BK-123",
      quantity: 2,
      totalPrice: { toNumber: () => 199 },
      event: { title: "Technology Summit" }
    }
  } as const;

  function createService(
    notification: Omit<
      typeof queuedNotification,
      "status" | "processingAt" | "attempts"
    > & {
      status: "PENDING" | "PROCESSING";
      processingAt: Date | null;
      attempts: number;
    },
    sendMail = jest.fn().mockResolvedValue({ messageId: "smtp-message-1" })
  ) {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const prisma = {
      emailNotification: {
        findMany: jest.fn().mockResolvedValue([notification]),
        updateMany
      }
    };
    const transport: EmailTransport = { sendMail };
    const service = new EmailService(
      prisma as never,
      {
        host: "smtp.example.test",
        user: "smtp-user",
        password: "test-password",
        from: "tickets@example.test"
      },
      () => transport
    );
    return { service, prisma, updateMany, sendMail };
  }

  it("leaves queued notifications untouched when SMTP is not configured", async () => {
    const findMany = jest.fn();
    const prisma = {
      emailNotification: { findMany }
    };
    const service = new EmailService(prisma as never, {});

    expect(service.isConfigured).toBe(false);
    await expect(service.processPendingNotifications(now)).resolves.toBe(0);
    expect(findMany).not.toHaveBeenCalled();
  });

  it("sends a queued notification and marks it sent after SMTP succeeds", async () => {
    const { service, updateMany, sendMail } = createService(queuedNotification);

    await expect(service.processPendingNotifications(now)).resolves.toBe(1);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "attendee@example.test",
        subject: "Booking confirmed: Technology Summit",
        messageId: expect.stringMatching(
          /^<[\da-f]{64}@event-ticket-booking\.invalid>$/
        )
      })
    );
    expect(updateMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          status: "SENT",
          providerMessageId: "smtp-message-1",
          sentAt: now
        })
      })
    );
  });

  it("reclaims a notification left processing by a stopped worker", async () => {
    const interrupted = {
      ...queuedNotification,
      status: "PROCESSING" as const,
      attempts: 1,
      processingAt: new Date(now.getTime() - 180_000)
    };
    const { service, updateMany, sendMail } = createService(interrupted);

    await expect(service.processPendingNotifications(now)).resolves.toBe(1);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(updateMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: expect.objectContaining({
          status: "PROCESSING",
          processingAt: { lte: new Date(now.getTime() - 120_000) }
        })
      })
    );
  });

  it("schedules a bounded retry without exposing SMTP errors", async () => {
    const sendMail = jest.fn().mockRejectedValue(
      new Error("SMTP password must not be persisted or logged")
    );
    const { service, updateMany } = createService(queuedNotification, sendMail);

    await expect(service.processPendingNotifications(now)).resolves.toBe(0);
    expect(updateMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          status: "PENDING",
          nextAttemptAt: new Date(now.getTime() + 30_000),
          lastError: "SMTP delivery failed",
          processingAt: null
        })
      })
    );
  });

  it("stops after the configured maximum number of attempts", async () => {
    const lastAttempt = { ...queuedNotification, attempts: 4 };
    const sendMail = jest.fn().mockRejectedValue(new Error("provider failure"));
    const { service, updateMany } = createService(lastAttempt, sendMail);

    await expect(service.processPendingNotifications(now)).resolves.toBe(0);
    expect(updateMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: expect.objectContaining({
          status: "FAILED",
          nextAttemptAt: now,
          lastError: "SMTP delivery failed"
        })
      })
    );
  });
});

describe("notification outbox idempotency", () => {
  it("uses a unique event key so webhook retries do not create duplicate notices", async () => {
    const createMany = jest.fn().mockResolvedValue({ count: 0 });
    const transaction = {
      emailNotification: { createMany }
    };

    await enqueueEmailNotification(transaction as never, {
      bookingId: "booking-1",
      eventKey: "event:PAYMENT_CONFIRMED:payment-1",
      recipient: "attendee@example.test",
      type: "PAYMENT_CONFIRMED"
    });

    expect(createMany).toHaveBeenCalledWith({
      data: [
        {
          bookingId: "booking-1",
          eventKey: "event:PAYMENT_CONFIRMED:payment-1",
          recipient: "attendee@example.test",
          type: "PAYMENT_CONFIRMED",
          status: "PENDING"
        }
      ],
      skipDuplicates: true
    });
  });
});
