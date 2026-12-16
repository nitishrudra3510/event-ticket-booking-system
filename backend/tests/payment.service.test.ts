import { createHmac, randomBytes } from "node:crypto";
import {
  InvalidPaymentSignatureError,
  PaymentConfigurationError,
  PaymentRefundInProgressError,
  PaymentService,
  type PaymentGatewayClient,
} from "../src/payments/payment.service";

describe("PaymentService", () => {
  const keySecret = randomBytes(32).toString("base64url");

  it("requires Razorpay credentials before creating an order", async () => {
    const service = new PaymentService({} as never, {});

    await expect(
      service.createOrder(randomBytes(16).toString("hex"), "booking-id")
    ).rejects.toBeInstanceOf(PaymentConfigurationError);
  });

  it("accepts a valid HMAC payment signature", () => {
    const service = new PaymentService({} as never, { keySecret });
    const orderId = "order_test";
    const paymentId = "pay_test";
    const signature = createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    expect(
      service.verifySignature({ orderId, paymentId, signature })
    ).toBe(true);
  });

  it("rejects an invalid HMAC payment signature", () => {
    const service = new PaymentService({} as never, { keySecret });

    expect(() =>
      service.verifySignature({
        orderId: "order_test",
        paymentId: "pay_test",
        signature: "invalid"
      })
    ).toThrow(InvalidPaymentSignatureError);
  });

  it("queues confirmation only after a captured payment is verified", async () => {
    const keySecret = "verification-test-secret";
    const payment = {
      id: "payment-record",
      bookingId: "booking-id",
      amount: { toNumber: () => 49 },
      currency: "INR",
      status: "PENDING",
      providerPaymentId: null,
      booking: {
        userId: "user-id",
        status: "PENDING_PAYMENT",
        quantity: 1,
        user: { email: "attendee@example.test" }
      }
    };
    const transaction = {
      payment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      booking: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      ticket: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            { ticketNumber: 1, token: "verified-ticket", status: "ACTIVE" }
          ]),
        createMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      emailNotification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) }
    };
    const prisma = {
      payment: { findUnique: jest.fn().mockResolvedValue(payment) },
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const client: PaymentGatewayClient = {
      orders: { create: jest.fn() },
      payments: {
        fetch: jest.fn().mockResolvedValue({
          status: "captured",
          order_id: "order_test",
          amount: 4900,
          currency: "INR"
        }),
        refund: jest.fn()
      }
    };
    const service = new PaymentService(
      prisma as never,
      { keyId: "test-key", keySecret },
      () => client
    );
    const orderId = "order_test";
    const paymentId = "pay_test";
    const signature = createHmac("sha256", keySecret)
      .update(`${orderId}|${paymentId}`)
      .digest("hex");

    await expect(
      service.verifyPayment("user-id", {
        orderId,
        paymentId,
        signature
      })
    ).resolves.toEqual({
      bookingId: "booking-id",
      ticketToken: "verified-ticket"
    });
    expect(transaction.emailNotification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            eventKey: "event:PAYMENT_CONFIRMED:booking-id",
            type: "PAYMENT_CONFIRMED",
            recipient: "attendee@example.test"
          })
        ]
      })
    );
  });

  it("rejects an invalid Razorpay webhook signature", () => {
    const service = new PaymentService({} as never, {
      webhookSecret: "test_webhook_secret"
    });

    expect(() =>
      service.verifyWebhook(
        Buffer.from("{\"event\":\"payment.captured\"}"),
        "invalid"
      )
    ).toThrow(InvalidPaymentSignatureError);
  });

  it("rejects malformed hexadecimal webhook signatures", () => {
    const service = new PaymentService({} as never, {
      webhookSecret: "test_webhook_secret"
    });

    expect(() =>
      service.verifyWebhook(Buffer.from("{}"), "g".repeat(64))
    ).toThrow(InvalidPaymentSignatureError);
  });

  it("rejects signed but malformed webhook JSON before database access", async () => {
    const webhookSecret = "test_webhook_secret";
    const service = new PaymentService({} as never, { webhookSecret });
    const rawBody = Buffer.from("{");
    const signature = createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    await expect(service.processWebhook(rawBody, signature)).rejects.toBeInstanceOf(
      InvalidPaymentSignatureError
    );
  });

  it("rejects a captured webhook when its amount differs from the stored order", async () => {
    const webhookSecret = "test_webhook_secret";
    const transaction = {
      paymentWebhookEvent: { create: jest.fn() },
      payment: {
        findUnique: jest.fn().mockResolvedValue({
          id: "payment-record",
          amount: { toNumber: () => 49 },
          currency: "INR",
          status: "CREATED"
        }),
        updateMany: jest.fn()
      },
      booking: { findUnique: jest.fn() },
      ticket: { createMany: jest.fn(), findMany: jest.fn() }
    };
    const prisma = {
      paymentWebhookEvent: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const service = new PaymentService(prisma as never, { webhookSecret });
    const rawBody = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_test",
              order_id: "order_test",
              amount: 4901,
              currency: "INR"
            }
          }
        }
      })
    );
    const signature = createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    await expect(
      service.processWebhook(rawBody, signature)
    ).rejects.toBeInstanceOf(InvalidPaymentSignatureError);
    expect(transaction.payment.updateMany).not.toHaveBeenCalled();
  });

  it("acknowledges an already-recorded webhook without processing it again", async () => {
    const prisma = {
      paymentWebhookEvent: {
        findUnique: jest.fn().mockResolvedValue({ id: "event-record" })
      },
      $transaction: jest.fn()
    };
    const service = new PaymentService(prisma as never, {
      webhookSecret: "test_webhook_secret"
    });
    const rawBody = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: { payment: { entity: { id: "pay_test" } } }
      })
    );
    const signature = createHmac("sha256", "test_webhook_secret")
      .update(rawBody)
      .digest("hex");

    await expect(service.processWebhook(rawBody, signature)).resolves.toEqual({
      duplicate: true
    });
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("queues one payment confirmation from a verified capture webhook", async () => {
    const webhookSecret = "test_webhook_secret";
    const payment = {
      id: "payment-record",
      bookingId: "booking-id",
      amount: { toNumber: () => 49 },
      currency: "INR",
      status: "PENDING",
      providerPaymentId: null
    };
    const transaction = {
      paymentWebhookEvent: { create: jest.fn() },
      payment: {
        findUnique: jest.fn().mockResolvedValue(payment),
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      booking: {
        findUnique: jest.fn().mockResolvedValue({
          status: "PENDING_PAYMENT",
          quantity: 1,
          user: { email: "attendee@example.test" }
        }),
        update: jest.fn()
      },
      ticket: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            { ticketNumber: 1, token: "opaque-token", status: "ACTIVE" }
          ]),
        createMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      emailNotification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) }
    };
    const webhookEvents = { findUnique: jest.fn().mockResolvedValue(null) };
    const prisma = {
      paymentWebhookEvent: webhookEvents,
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const service = new PaymentService(prisma as never, { webhookSecret });
    const rawBody = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_test",
              order_id: "order_test",
              amount: 4900,
              currency: "INR"
            }
          }
        }
      })
    );
    const signature = createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    await expect(
      service.processWebhook(rawBody, signature)
    ).resolves.toEqual({ duplicate: false });
    expect(transaction.emailNotification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            eventKey: "event:PAYMENT_CONFIRMED:booking-id",
            type: "PAYMENT_CONFIRMED",
            recipient: "attendee@example.test"
          })
        ],
        skipDuplicates: true
      })
    );

    webhookEvents.findUnique.mockResolvedValue({ id: "webhook-record" });
    await expect(
      service.processWebhook(rawBody, signature)
    ).resolves.toEqual({ duplicate: true });
    expect(transaction.emailNotification.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("marks a late capture on a cancelled booking for refund without issuing a ticket", async () => {
    const webhookSecret = "test_webhook_secret";
    const transaction = {
      paymentWebhookEvent: { create: jest.fn() },
      payment: {
        findUnique: jest.fn().mockResolvedValue({
          id: "payment-record",
          bookingId: "booking-id",
          amount: { toNumber: () => 49 },
          currency: "INR",
          status: "FAILED",
          providerPaymentId: null
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      booking: {
        findUnique: jest.fn().mockResolvedValue({
          status: "CANCELLED",
          user: { email: "attendee@example.test" }
        }),
        update: jest.fn()
      },
      emailNotification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      ticket: { createMany: jest.fn(), findMany: jest.fn() }
    };
    const prisma = {
      paymentWebhookEvent: { findUnique: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const service = new PaymentService(prisma as never, { webhookSecret });
    const rawBody = Buffer.from(
      JSON.stringify({
        event: "payment.captured",
        payload: {
          payment: {
            entity: {
              id: "pay_test",
              order_id: "order_test",
              amount: 4900,
              currency: "INR"
            }
          }
        }
      })
    );
    const signature = createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    await expect(
      service.processWebhook(rawBody, signature)
    ).resolves.toEqual({ duplicate: false });
    expect(transaction.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: "REFUND_REQUIRED"
        })
      })
    );
    expect(transaction.ticket.createMany).not.toHaveBeenCalled();
    expect(transaction.emailNotification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            eventKey: "event:REFUND_REQUIRED:payment-record",
            type: "REFUND_REQUIRED"
          })
        ]
      })
    );
  });

  it("finalizes a full refund webhook once and invalidates every ticket", async () => {
    const webhookSecret = "test_webhook_secret";
    const payment = {
      id: "payment-record",
      bookingId: "booking-id",
      providerPaymentId: "pay_test",
      providerRefundId: "rfnd_test",
      amount: { toNumber: () => 98 },
      currency: "INR",
      status: "REFUND_PENDING"
    };
    const refundDetails = {
      ...payment,
      booking: {
        status: "CONFIRMED",
        quantity: 2,
        eventId: "event-id",
        user: { email: "attendee@example.test" },
        event: {
          startsAt: new Date(Date.now() + 60_000),
          totalSeats: 10
        }
      }
    };
    const transaction = {
      paymentWebhookEvent: { create: jest.fn() },
      payment: {
        findUnique: jest.fn().mockImplementation(({ where }) =>
          Promise.resolve(where.providerPaymentId ? payment : refundDetails)
        ),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn()
      },
      booking: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      emailNotification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      ticket: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
      event: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) }
    };
    const existingWebhook = { findUnique: jest.fn().mockResolvedValue(null) };
    const prisma = {
      paymentWebhookEvent: existingWebhook,
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const service = new PaymentService(prisma as never, { webhookSecret });
    const rawBody = Buffer.from(
      JSON.stringify({
        event: "refund.processed",
        payload: {
          refund: {
            entity: {
              id: "rfnd_test",
              payment_id: "pay_test",
              amount: 9800,
              currency: "INR",
              status: "processed"
            }
          }
        }
      })
    );
    const signature = createHmac("sha256", webhookSecret)
      .update(rawBody)
      .digest("hex");

    await expect(
      service.processWebhook(rawBody, signature)
    ).resolves.toEqual({ duplicate: false });
    expect(transaction.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "REFUNDED" })
      })
    );
    expect(transaction.ticket.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ bookingId: "booking-id" }),
        data: { status: "REFUNDED" }
      })
    );
    expect(transaction.event.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { availableSeats: { increment: 2 } }
      })
    );
    expect(transaction.emailNotification.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({ type: "PAYMENT_REFUNDED" })
        ]
      })
    );

    existingWebhook.findUnique.mockResolvedValue({ id: "webhook-record" });
    await expect(
      service.processWebhook(rawBody, signature)
    ).resolves.toEqual({ duplicate: true });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["refund.created", "REFUND_PENDING"],
    ["refund.failed", "REFUND_FAILED"]
  ] as const)(
    "queues the %s lifecycle notification",
    async (eventName, notificationType) => {
      const webhookSecret = "test_webhook_secret";
      const transaction = {
        paymentWebhookEvent: { create: jest.fn() },
        payment: {
          findUnique: jest.fn().mockResolvedValue({
            id: "payment-record",
            bookingId: "booking-id",
            providerPaymentId: "pay_test",
            providerOrderId: "order_test",
            providerRefundId: null,
            status: "REFUND_PENDING",
            amount: { toNumber: () => 49 },
            currency: "INR",
            booking: { user: { email: "attendee@example.test" } }
          }),
          updateMany: jest.fn().mockResolvedValue({ count: 1 })
        },
        emailNotification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) }
      };
      const webhookEvents = { findUnique: jest.fn().mockResolvedValue(null) };
      const prisma = {
        paymentWebhookEvent: webhookEvents,
        $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
          callback(transaction)
        )
      };
      const service = new PaymentService(prisma as never, { webhookSecret });
      const rawBody = Buffer.from(
        JSON.stringify({
          event: eventName,
          payload: {
            refund: {
              entity: {
                id: "rfnd_test",
                payment_id: "pay_test",
                status: eventName === "refund.created" ? "pending" : "failed"
              }
            }
          }
        })
      );
      const signature = createHmac("sha256", webhookSecret)
        .update(rawBody)
        .digest("hex");

      await expect(
        service.processWebhook(rawBody, signature)
      ).resolves.toEqual({ duplicate: false });
      expect(transaction.emailNotification.createMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: [
            expect.objectContaining({
              eventKey: `event:${notificationType}:rfnd_test`,
              type: notificationType
            })
          ],
          skipDuplicates: true
        })
      );
    }
  );

  it("requests a full provider refund and cancels/restores a future booking", async () => {
    const payment = {
      id: "payment-record",
      bookingId: "booking-id",
      providerPaymentId: "pay_test",
      amount: { toNumber: () => 49 },
      currency: "INR",
      status: "REFUND_REQUIRED"
    };
    const transaction = {
      payment: {
        findUnique: jest.fn().mockResolvedValue({
          ...payment,
          status: "REFUND_PENDING",
          providerRefundId: "rfnd_test",
          booking: {
            status: "CONFIRMED",
            quantity: 2,
            eventId: "event-id",
            user: { email: "attendee@example.test" },
            event: {
              startsAt: new Date(Date.now() + 60_000),
              totalSeats: 10
            }
          }
        }),
        update: jest.fn(),
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      emailNotification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      booking: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      ticket: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
      event: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) }
    };
    const prisma = {
      payment: {
        findUnique: jest.fn().mockResolvedValue({
          ...payment,
          booking: { user: { email: "attendee@example.test" } }
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const refund = {
      id: "rfnd_test",
      payment_id: "pay_test",
      amount: 4900,
      currency: "INR",
      status: "processed" as const
    };
    const client: PaymentGatewayClient = {
      orders: { create: jest.fn() },
      payments: {
        fetch: jest.fn(),
        refund: jest.fn().mockResolvedValue(refund)
      }
    };
    const service = new PaymentService(
      prisma as never,
      { keyId: "test-key", keySecret: "test-secret" },
      () => client
    );

    await expect(service.refundPayment(payment.id)).resolves.toEqual({
      paymentId: payment.id,
      status: "REFUNDED"
    });
    expect(client.payments.refund).toHaveBeenCalledWith(
      "pay_test",
      expect.objectContaining({ amount: 4900, receipt: payment.id })
    );
    expect(transaction.booking.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: payment.bookingId, status: "CONFIRMED" }
      })
    );
    expect(transaction.event.updateMany).toHaveBeenCalled();
  });

  it("does not create another refund while a provider refund is pending", async () => {
    const prisma = {
      payment: {
        findUnique: jest.fn().mockResolvedValue({
          id: "payment-record",
          providerPaymentId: "pay_test",
          status: "REFUND_PENDING"
        }),
        updateMany: jest.fn()
      }
    };
    const refund = jest.fn();
    const client: PaymentGatewayClient = {
      orders: { create: jest.fn() },
      payments: { fetch: jest.fn(), refund }
    };
    const service = new PaymentService(
      prisma as never,
      { keyId: "test-key", keySecret: "test-secret" },
      () => client
    );

    await expect(
      service.refundPayment("payment-record")
    ).rejects.toBeInstanceOf(PaymentRefundInProgressError);
    expect(refund).not.toHaveBeenCalled();
  });

  it("does not retry a refund automatically after an ambiguous provider timeout", async () => {
    const payment = {
      id: "payment-record",
      bookingId: "booking-id",
      providerPaymentId: "pay_test",
      amount: { toNumber: () => 49 },
      currency: "INR",
      status: "SUCCESS",
      booking: { user: { email: "attendee@example.test" } }
    };
    const findUnique = jest
      .fn()
      .mockResolvedValueOnce(payment)
      .mockResolvedValue({
        ...payment,
        status: "REFUND_PENDING",
        providerRefundId: null
      });
    const prisma = {
      payment: {
        findUnique,
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      }
    };
    const refund = jest.fn().mockRejectedValue(new Error("network timeout"));
    const client: PaymentGatewayClient = {
      orders: { create: jest.fn() },
      payments: { fetch: jest.fn(), refund }
    };
    const service = new PaymentService(
      prisma as never,
      { keyId: "test-key", keySecret: "test-secret" },
      () => client
    );

    await expect(
      service.refundPayment(payment.id)
    ).rejects.toBeInstanceOf(PaymentRefundInProgressError);
    await expect(
      service.refundPayment(payment.id)
    ).rejects.toBeInstanceOf(PaymentRefundInProgressError);
    expect(refund).toHaveBeenCalledTimes(1);
    expect(prisma.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ status: "REFUND_PENDING" })
      })
    );
  });

  it("reconciles an ambiguous pending refund without creating another refund", async () => {
    const payment = {
      id: "payment-record",
      bookingId: "booking-id",
      providerPaymentId: "pay_test",
      providerRefundId: null,
      amount: { toNumber: () => 49 },
      currency: "INR",
      status: "REFUND_PENDING",
      booking: { user: { email: "attendee@example.test" } }
    };
    const prisma = {
      payment: {
        findUnique: jest.fn().mockResolvedValue(payment),
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      $transaction: jest.fn()
    };
    const refund = jest.fn();
    const fetchMultipleRefund = jest.fn().mockResolvedValue({
      items: [{
        id: "rfnd_accepted",
        payment_id: "pay_test",
        amount: 4900,
        currency: "INR",
        status: "pending"
      }]
    });
    const client: PaymentGatewayClient = {
      orders: { create: jest.fn() },
      payments: {
        fetch: jest.fn(),
        refund,
        fetchMultipleRefund
      }
    };
    const service = new PaymentService(
      prisma as never,
      { keyId: "test-key", keySecret: "test-secret" },
      () => client
    );

    await expect(
      service.reconcileRefund(payment.id)
    ).resolves.toEqual({
      paymentId: payment.id,
      status: "REFUND_PENDING",
      providerRefundId: "rfnd_accepted"
    });
    expect(refund).not.toHaveBeenCalled();
    expect(fetchMultipleRefund).toHaveBeenCalledWith("pay_test");
  });

  it("lists only refunds that need admin reconciliation", async () => {
    const updatedAt = new Date();
    const findMany = jest.fn().mockResolvedValue([
      {
        id: "payment-record",
        status: "REFUND_REQUIRED",
        amount: { toNumber: () => 98 },
        currency: "INR",
        booking: {
          bookingReference: "BK-TEST",
          quantity: 2,
          event: { title: "Test event" }
        },
        updatedAt
      }
    ]);
    const service = new PaymentService(
      { payment: { findMany } } as never,
      {}
    );

    await expect(service.listRefundsForAdmin()).resolves.toEqual([
      {
        paymentId: "payment-record",
        status: "REFUND_REQUIRED",
        amount: 98,
        currency: "INR",
        bookingReference: "BK-TEST",
        eventTitle: "Test event",
        quantity: 2,
        updatedAt
      }
    ]);
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: { in: ["REFUND_REQUIRED", "REFUND_PENDING"] } }
      })
    );
  });

  it("expires pending payments atomically and restores reserved seats", async () => {
    const now = new Date();
    const transaction = {
      payment: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      booking: {
        findFirst: jest.fn().mockResolvedValue({
          id: "booking-id",
          eventId: "event-id",
          quantity: 2,
          user: { email: "attendee@example.test" },
          event: { totalSeats: 10 }
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 })
      },
      emailNotification: { createMany: jest.fn().mockResolvedValue({ count: 1 }) },
      event: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) }
    };
    const prisma = {
      payment: { findMany: jest.fn().mockResolvedValue([{ id: "payment-id" }]) },
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const service = new PaymentService(prisma as never, {});

    await expect(service.expirePendingPayments(now)).resolves.toBe(1);
    expect(transaction.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: "payment-id",
          expiresAt: { lte: now }
        })
      })
    );
    expect(transaction.event.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { availableSeats: { increment: 2 } }
      })
    );
  });

  it("does not release seats when a concurrent payment transition already succeeded", async () => {
    const transaction = {
      payment: { updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
      booking: { findFirst: jest.fn(), updateMany: jest.fn() },
      event: { updateMany: jest.fn() }
    };
    const prisma = {
      payment: { findMany: jest.fn().mockResolvedValue([{ id: "payment-id" }]) },
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const service = new PaymentService(prisma as never, {});

    await expect(service.expirePendingPayments()).resolves.toBe(0);
    expect(transaction.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { in: ["CREATED", "PENDING"] }
        })
      })
    );
    expect(transaction.booking.findFirst).not.toHaveBeenCalled();
    expect(transaction.event.updateMany).not.toHaveBeenCalled();
  });
});
