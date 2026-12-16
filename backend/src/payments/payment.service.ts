import { createHmac, timingSafeEqual } from "node:crypto";
import Razorpay from "razorpay";
import { Prisma } from "../generated/prisma/client";
import type { PrismaClient } from "../generated/prisma/client";
import { enqueueEmailNotification } from "../email/email.service";
import { ensureBookingTickets } from "../tickets/ticket.repository";
import type { PaymentOrder, PaymentVerificationInput } from "./payment.types";

export class PaymentConfigurationError extends Error {}
export class PaymentBookingError extends Error {}
export class PaymentOrderInProgressError extends Error {}
export class PaymentOrderCreationError extends Error {}
export class PaymentRefundError extends Error {}
export class PaymentRefundInProgressError extends Error {}
export class InvalidPaymentSignatureError extends Error {}

export const PAYMENT_RESERVATION_TTL_MS = 15 * 60 * 1000;

export interface PaymentGatewayRefund {
  id: string;
  payment_id: string;
  amount?: number;
  currency: string;
  status: "pending" | "processed" | "failed";
}

export interface PaymentGatewayClient {
  orders: {
    create(input: {
      amount: number;
      currency: string;
      receipt: string;
      notes: Record<string, string>;
    }): Promise<{ id: string }>;
  };
  payments: {
    fetch(paymentId: string): Promise<{
      status: string;
      order_id: string;
      amount: number;
      currency: string;
    }>;
    fetchMultipleRefund?(
      paymentId: string
    ): Promise<{
      items: PaymentGatewayRefund[];
    }>;
    refund(
      paymentId: string,
      input: { amount: number; receipt: string; notes: Record<string, string> }
    ): Promise<PaymentGatewayRefund>;
  };
}

export class PaymentService {
  constructor(
    private readonly prisma: PrismaClient,
    private readonly options: {
      keyId?: string;
      keySecret?: string;
      webhookSecret?: string;
    },
    private readonly clientFactory?: () => PaymentGatewayClient
  ) {}

  private getClient(): PaymentGatewayClient {
    if (!this.options.keyId || !this.options.keySecret) {
      throw new PaymentConfigurationError();
    }
    if (this.clientFactory) return this.clientFactory();
    const client = new Razorpay({
      key_id: this.options.keyId,
      key_secret: this.options.keySecret
    });
    return {
      orders: {
        create: async (input) => {
          const order = await client.orders.create(input);
          return { id: order.id };
        }
      },
      payments: {
        fetch: async (paymentId) => {
          const payment = await client.payments.fetch(paymentId);
          return {
            status: payment.status,
            order_id: payment.order_id,
            amount:
              typeof payment.amount === "number"
                ? payment.amount
                : Number(payment.amount),
            currency: payment.currency
          };
        },
        fetchMultipleRefund: async (paymentId) =>
          client.payments.fetchMultipleRefund(paymentId),
        refund: async (paymentId, input) => {
          const refund = await client.payments.refund(paymentId, input);
          return {
            id: refund.id,
            payment_id: refund.payment_id,
            amount: refund.amount ?? 0,
            currency: refund.currency,
            status: refund.status
          };
        }
      }
    };
  }

  async createOrder(
    userId: string,
    bookingId: string
  ): Promise<PaymentOrder> {
    const client = this.getClient();
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: { select: { startsAt: true, totalSeats: true } },
        payment: true
      }
    });
    if (!booking || booking.userId !== userId) {
      throw new PaymentBookingError();
    }
    if (booking.payment?.status === "SUCCESS") {
      throw new PaymentBookingError();
    }
    if (booking.payment?.providerOrderId) {
      if (
        booking.payment.expiresAt &&
        booking.payment.expiresAt <= new Date()
      ) {
        await this.expirePendingPayments();
        throw new PaymentBookingError();
      }
      if (!["CREATED", "PENDING"].includes(booking.payment.status)) {
        throw new PaymentBookingError();
      }
      return {
        orderId: booking.payment.providerOrderId,
        amount: booking.payment.amount.toNumber() * 100,
        currency: booking.payment.currency,
        bookingReference: booking.bookingReference,
        keyId: this.options.keyId ?? null
      };
    }
    if (booking.payment) throw new PaymentOrderInProgressError();
    if (
      booking.status !== "CONFIRMED" ||
      booking.event.startsAt <= new Date()
    ) {
      throw new PaymentBookingError();
    }

    const amountPaise = Math.round(booking.totalPrice.toNumber() * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
      throw new PaymentBookingError();
    }

    const payment = await this.prisma.$transaction(async (transaction) => {
      const reservedForPayment = await transaction.booking.updateMany({
        where: {
          id: bookingId,
          userId,
          status: "CONFIRMED"
        },
        data: { status: "PENDING_PAYMENT" }
      });
      if (reservedForPayment.count !== 1) throw new PaymentBookingError();
      return transaction.payment.create({
        data: {
          bookingId,
          provider: "RAZORPAY",
          providerOrderId: null,
          amount: booking.totalPrice,
          currency: "INR",
          status: "PENDING",
          expiresAt: new Date(Date.now() + PAYMENT_RESERVATION_TTL_MS)
        }
      });
    }).catch(async (error: unknown) => {
      const existing = await this.prisma.payment.findUnique({
        where: { bookingId }
      });
      if (existing?.providerOrderId) {
        return existing;
      }
      if (existing?.status === "PENDING") {
        throw new PaymentOrderInProgressError();
      }
      throw error;
    });
    if (payment.providerOrderId) {
      return {
        orderId: payment.providerOrderId,
        amount: payment.amount.toNumber() * 100,
        currency: payment.currency,
        bookingReference: booking.bookingReference,
        keyId: this.options.keyId ?? null
      };
    }

    try {
      const order = await client.orders.create({
        amount: amountPaise,
        currency: "INR",
        receipt: booking.bookingReference,
        notes: { bookingId, userId }
      });
      const saved = await this.prisma.payment.updateMany({
        where: {
          id: payment.id,
          status: "PENDING",
          providerOrderId: null
        },
        data: { providerOrderId: order.id, status: "CREATED" }
      });
      if (saved.count !== 1) throw new PaymentBookingError();

      return {
        orderId: order.id,
        amount: amountPaise,
        currency: "INR",
        bookingReference: booking.bookingReference,
        keyId: this.options.keyId ?? null
      };
    } catch (error) {
      try {
        await this.prisma.$transaction(async (transaction) => {
          const failed = await transaction.payment.updateMany({
            where: { id: payment.id, status: { in: ["PENDING", "CREATED"] } },
            data: { status: "FAILED" }
          });
          const cancelled = await transaction.booking.updateMany({
            where: { id: bookingId, status: "PENDING_PAYMENT" },
            data: { status: "CANCELLED" }
          });
          if (cancelled.count === 1) {
            const bookingDetails = await transaction.booking.findUnique({
              where: { id: bookingId },
              select: { user: { select: { email: true } } }
            });
            if (!bookingDetails) throw new PaymentBookingError();
            await enqueueEmailNotification(transaction, {
              bookingId,
              eventKey: `event:BOOKING_CANCELLED:${bookingId}`,
              recipient: bookingDetails.user.email,
              type: "BOOKING_CANCELLED"
            });
            const restored = await transaction.event.updateMany({
              where: {
                id: booking.eventId,
                availableSeats: { lte: booking.event.totalSeats - booking.quantity }
              },
              data: { availableSeats: { increment: booking.quantity } }
            });
            if (restored.count !== 1) throw new PaymentBookingError();
          }
          if (failed.count === 1) {
            const bookingDetails = await transaction.booking.findUnique({
              where: { id: bookingId },
              select: { user: { select: { email: true } } }
            });
            if (!bookingDetails) throw new PaymentBookingError();
            await enqueueEmailNotification(transaction, {
              bookingId,
              eventKey: `event:PAYMENT_FAILED:${bookingId}`,
              recipient: bookingDetails.user.email,
              type: "PAYMENT_FAILED"
            });
          }
        });
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          "Payment order creation failed and the pending booking could not be safely released"
        );
      }
      throw new PaymentOrderCreationError();
    }

  }

  async expirePendingPayments(now = new Date()): Promise<number> {
    const expiredPayments = await this.prisma.payment.findMany({
      where: {
        status: { in: ["CREATED", "PENDING"] },
        expiresAt: { lte: now }
      },
      select: { id: true }
    });
    let expiredCount = 0;

    for (const payment of expiredPayments) {
      const expired = await this.prisma.$transaction(async (transaction) => {
        const markedFailed = await transaction.payment.updateMany({
          where: {
            id: payment.id,
            status: { in: ["CREATED", "PENDING"] },
            expiresAt: { lte: now }
          },
          data: {
            status: "FAILED",
            failureDescription: "Payment reservation expired"
          }
        });
        if (markedFailed.count !== 1) return false;

        const booking = await transaction.booking.findFirst({
          where: {
            payment: { id: payment.id },
            status: "PENDING_PAYMENT"
          },
          select: {
            id: true,
            eventId: true,
            quantity: true,
            user: { select: { email: true } },
            event: { select: { totalSeats: true } }
          }
        });
        if (!booking) return true;

        await enqueueEmailNotification(transaction, {
          bookingId: booking.id,
          eventKey: `event:PAYMENT_FAILED:${booking.id}`,
          recipient: booking.user.email,
          type: "PAYMENT_FAILED"
        });
        const cancelled = await transaction.booking.updateMany({
          where: { id: booking.id, status: "PENDING_PAYMENT" },
          data: { status: "CANCELLED" }
        });
        if (cancelled.count === 1) {
          await enqueueEmailNotification(transaction, {
            bookingId: booking.id,
            eventKey: `event:BOOKING_CANCELLED:${booking.id}`,
            recipient: booking.user.email,
            type: "BOOKING_CANCELLED"
          });
          const restored = await transaction.event.updateMany({
            where: {
              id: booking.eventId,
              availableSeats: { lte: booking.event.totalSeats - booking.quantity }
            },
            data: { availableSeats: { increment: booking.quantity } }
          });
          if (restored.count !== 1) throw new PaymentBookingError();
        }
        return true;
      });
      if (expired) expiredCount++;
    }

    return expiredCount;
  }

  private async finalizeRefund(
    transaction: Prisma.TransactionClient,
    paymentId: string,
    refundId: string
  ): Promise<void> {
    const payment = await transaction.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          include: {
            user: { select: { email: true } },
            event: { select: { startsAt: true, totalSeats: true } }
          }
        }
      }
    });
    if (!payment) throw new PaymentRefundError();
    if (payment.status === "REFUNDED") return;
    if (
      payment.status !== "REFUND_PENDING" ||
      (payment.providerRefundId && payment.providerRefundId !== refundId)
    ) {
      throw new PaymentRefundInProgressError();
    }

    await transaction.payment.update({
      where: { id: payment.id },
      data: {
        status: "REFUNDED",
        providerRefundId: refundId,
        refundedAt: new Date(),
        failureDescription: null
      }
    });
    const cancelled = await transaction.booking.updateMany({
      where: { id: payment.bookingId, status: "CONFIRMED" },
      data: { status: "CANCELLED" }
    });
    await enqueueEmailNotification(transaction, {
      bookingId: payment.bookingId,
      eventKey: `event:PAYMENT_REFUNDED:${payment.id}`,
      recipient: payment.booking.user.email,
      type: "PAYMENT_REFUNDED"
    });
    if (cancelled.count === 1) {
      await enqueueEmailNotification(transaction, {
        bookingId: payment.bookingId,
        eventKey: `event:BOOKING_CANCELLED:${payment.bookingId}`,
        recipient: payment.booking.user.email,
        type: "BOOKING_CANCELLED"
      });
    }
    await transaction.ticket.updateMany({
      where: {
        bookingId: payment.bookingId,
        status: { in: ["ACTIVE", "CHECKED_IN"] }
      },
      data: { status: "REFUNDED" }
    });
    if (cancelled.count === 1 && payment.booking.event.startsAt > new Date()) {
      const restored = await transaction.event.updateMany({
        where: {
          id: payment.booking.eventId,
          availableSeats: {
            lte:
              payment.booking.event.totalSeats - payment.booking.quantity
          }
        },
        data: { availableSeats: { increment: payment.booking.quantity } }
      });
      if (restored.count !== 1) throw new PaymentRefundError();
    }
  }

  async refundPayment(
    paymentId: string
  ): Promise<{ paymentId: string; status: "REFUND_PENDING" | "REFUNDED" }> {
    const client = this.getClient();
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: { booking: { select: { user: { select: { email: true } } } } }
    });
    if (!payment || !payment.providerPaymentId) {
      throw new PaymentRefundError();
    }
    if (payment.status === "REFUNDED") {
      return { paymentId, status: "REFUNDED" };
    }
    if (payment.status === "REFUND_PENDING") {
      throw new PaymentRefundInProgressError();
    }
    if (payment.status !== "SUCCESS" && payment.status !== "REFUND_REQUIRED") {
      throw new PaymentRefundError();
    }
    const priorStatus = payment.status;
    const claimed = await this.prisma.payment.updateMany({
      where: {
        id: payment.id,
        status: priorStatus
      },
      data: {
        status: "REFUND_PENDING",
        providerRefundId: null,
        failureDescription: null
      }
    });
    if (claimed.count !== 1) throw new PaymentRefundInProgressError();

    let refund: PaymentGatewayRefund;
    try {
      refund = await client.payments.refund(payment.providerPaymentId, {
        amount: Math.round(payment.amount.toNumber() * 100),
        receipt: payment.id,
        notes: { bookingId: payment.bookingId }
      });
    } catch {
      throw new PaymentRefundInProgressError();
    }
    if (
      refund.payment_id !== payment.providerPaymentId ||
      refund.amount !== Math.round(payment.amount.toNumber() * 100) ||
      refund.currency !== payment.currency ||
      !refund.id
    ) {
      throw new PaymentRefundInProgressError();
    }

    const updated = await this.prisma.$transaction(async (transaction) => {
      const saved = await transaction.payment.updateMany({
        where: {
          id: payment.id,
          status: "REFUND_PENDING",
          providerRefundId: null
        },
        data: { providerRefundId: refund.id }
      });
      if (saved.count === 1 && refund.status === "pending") {
        await enqueueEmailNotification(transaction, {
          bookingId: payment.bookingId,
          eventKey: `event:REFUND_PENDING:${refund.id}`,
          recipient: payment.booking.user.email,
          type: "REFUND_PENDING"
        });
      }
      return saved;
    });
    if (updated.count !== 1) {
      const current = await this.prisma.payment.findUnique({
        where: { id: payment.id },
        select: { status: true }
      });
      if (current?.status === "REFUNDED") {
        return { paymentId, status: "REFUNDED" };
      }
      if (current?.status !== "REFUND_PENDING") {
        throw new PaymentRefundInProgressError();
      }
    }

    if (refund.status === "failed") {
      await this.prisma.$transaction(async (transaction) => {
        const failed = await transaction.payment.updateMany({
          where: {
            id: payment.id,
            status: "REFUND_PENDING",
            providerRefundId: refund.id
          },
          data: {
            status: priorStatus,
            providerRefundId: null,
            failureDescription: "The payment provider rejected the refund"
          }
        });
        if (failed.count === 1) {
          await enqueueEmailNotification(transaction, {
            bookingId: payment.bookingId,
            eventKey: `event:REFUND_FAILED:${refund.id}`,
            recipient: payment.booking.user.email,
            type: "REFUND_FAILED"
          });
        }
      });
      throw new PaymentRefundError();
    }
    if (refund.status === "processed") {
      await this.prisma.$transaction(async (transaction) => {
        const claimed = await transaction.payment.updateMany({
          where: {
            id: payment.id,
            status: { in: ["SUCCESS", "REFUND_REQUIRED", "REFUND_PENDING"] }
          },
          data: {
            status: "REFUND_PENDING",
            providerRefundId: refund.id,
            failureDescription: null
          }
        });
        if (claimed.count !== 1) throw new PaymentRefundInProgressError();
        await this.finalizeRefund(transaction, payment.id, refund.id);
      });
      return { paymentId, status: "REFUNDED" };
    }
    return { paymentId, status: "REFUND_PENDING" };
  }

  async reconcileRefund(
    paymentId: string
  ): Promise<{
    paymentId: string;
    status: "REFUND_PENDING" | "REFUNDED";
    providerRefundId: string | null;
  }> {
    const client = this.getClient();
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          include: {
            user: { select: { email: true } },
            event: { select: { startsAt: true, totalSeats: true } }
          }
        }
      }
    });
    if (
      !payment ||
      !payment.providerPaymentId ||
      !["SUCCESS", "REFUND_REQUIRED", "REFUND_PENDING"].includes(payment.status)
    ) {
      throw new PaymentRefundError();
    }
    if (payment.status === "REFUNDED") {
      return {
        paymentId,
        status: "REFUNDED",
        providerRefundId: payment.providerRefundId
      };
    }
    if (!client.payments.fetchMultipleRefund) {
      throw new PaymentConfigurationError();
    }

    const response = await client.payments.fetchMultipleRefund(
      payment.providerPaymentId
    );
    const expectedAmount = Math.round(payment.amount.toNumber() * 100);
    const validRefunds = response.items.filter((refund) =>
      refund.payment_id === payment.providerPaymentId &&
      refund.amount === expectedAmount &&
      refund.currency === payment.currency &&
      Boolean(refund.id)
    );
    if (validRefunds.length === 0) {
      throw new PaymentRefundInProgressError();
    }
    const refund =
      (payment.providerRefundId
        ? validRefunds.find((item) => item.id === payment.providerRefundId)
        : undefined) ??
      validRefunds.find((item) => item.status === "processed") ??
      validRefunds.find((item) => item.status === "pending") ??
      validRefunds.find((item) => item.status === "failed");
    if (!refund) throw new PaymentRefundInProgressError();

    if (refund.status === "processed") {
      await this.prisma.$transaction((transaction) =>
        this.finalizeRefund(transaction, payment.id, refund.id)
      );
      return {
        paymentId,
        status: "REFUNDED",
        providerRefundId: refund.id
      };
    }

    if (refund.status === "failed") {
      await this.prisma.$transaction(async (transaction) => {
        const failed = await transaction.payment.updateMany({
          where: { id: payment.id, status: { in: ["REFUND_PENDING", "REFUND_REQUIRED"] } },
          data: {
            status: "REFUND_REQUIRED",
            providerRefundId: refund.id,
            failureDescription: "The payment provider rejected the refund"
          }
        });
        if (failed.count === 1) {
          await enqueueEmailNotification(transaction, {
            bookingId: payment.bookingId,
            eventKey: `event:REFUND_FAILED:${refund.id}`,
            recipient: payment.booking.user.email,
            type: "REFUND_FAILED"
          });
        }
      });
      return {
        paymentId,
        status: "REFUND_PENDING",
        providerRefundId: refund.id
      };
    }

    await this.prisma.payment.updateMany({
      where: {
        id: payment.id,
        status: { in: ["SUCCESS", "REFUND_REQUIRED", "REFUND_PENDING"] }
      },
      data: {
        status: "REFUND_PENDING",
        providerRefundId: refund.id,
        failureDescription: null
      }
    });
    return {
      paymentId,
      status: "REFUND_PENDING",
      providerRefundId: refund.id
    };
  }

  async listRefundsForAdmin(): Promise<
    Array<{
      paymentId: string;
      status: "REFUND_REQUIRED" | "REFUND_PENDING";
      amount: number;
      currency: string;
      bookingReference: string;
      eventTitle: string;
      quantity: number;
      updatedAt: Date;
    }>
  > {
    const payments = await this.prisma.payment.findMany({
      where: { status: { in: ["REFUND_REQUIRED", "REFUND_PENDING"] } },
      include: {
        booking: {
          select: {
            bookingReference: true,
            quantity: true,
            event: { select: { title: true } }
          }
        }
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }]
    });
    return payments.map((payment) => {
      if (
        payment.status !== "REFUND_REQUIRED" &&
        payment.status !== "REFUND_PENDING"
      ) {
        throw new Error(`Unexpected refund status for payment ${payment.id}`);
      }
      return {
        paymentId: payment.id,
        status: payment.status,
        amount: payment.amount.toNumber(),
        currency: payment.currency,
        bookingReference: payment.booking.bookingReference,
        eventTitle: payment.booking.event.title,
        quantity: payment.booking.quantity,
        updatedAt: payment.updatedAt
      };
    });
  }

  verifySignature(input: PaymentVerificationInput): boolean {
    if (!this.options.keySecret) throw new PaymentConfigurationError();
    const expected = createHmac("sha256", this.options.keySecret)
      .update(`${input.orderId}|${input.paymentId}`)
      .digest();
    if (!/^[\da-f]{64}$/i.test(input.signature)) {
      throw new InvalidPaymentSignatureError();
    }
    const actual = Buffer.from(input.signature, "hex");
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) {
      throw new InvalidPaymentSignatureError();
    }
    return true;
  }

  async verifyPayment(
    userId: string,
    input: PaymentVerificationInput
  ): Promise<{ bookingId: string; ticketToken: string }> {
    this.verifySignature(input);
    const payment = await this.prisma.payment.findUnique({
      where: { providerOrderId: input.orderId },
      include: {
        booking: { include: { user: { select: { email: true } } } }
      }
    });
    if (!payment || payment.booking.userId !== userId) {
      throw new PaymentBookingError();
    }
    if (payment.status === "SUCCESS") {
      if (
        payment.booking.status !== "CONFIRMED" ||
        payment.providerPaymentId !== input.paymentId
      ) {
        throw new PaymentBookingError();
      }
      const ticket = await this.prisma.ticket.findFirst({
        where: { bookingId: payment.bookingId },
        orderBy: { ticketNumber: "asc" }
      });
      if (!ticket || ticket.status !== "ACTIVE") {
        throw new PaymentBookingError();
      }
      return { bookingId: payment.bookingId, ticketToken: ticket.token };
    }
    if (payment.status === "FAILED" || payment.status === "REFUNDED") {
      throw new PaymentBookingError();
    }
    if (payment.booking.status !== "PENDING_PAYMENT") {
      throw new PaymentBookingError();
    }

    const providerPayment = await this.getClient().payments.fetch(
      input.paymentId
    );
    if (
      providerPayment.status !== "captured" ||
      providerPayment.order_id !== input.orderId ||
      providerPayment.amount !== Math.round(payment.amount.toNumber() * 100) ||
      providerPayment.currency !== payment.currency
    ) {
      throw new PaymentBookingError();
    }

    return this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.payment.updateMany({
        where: {
          id: payment.id,
          status: { in: ["CREATED", "PENDING"] },
          providerPaymentId: null
        },
        data: {
          providerPaymentId: input.paymentId,
          status: "SUCCESS"
        }
      });
      if (updated.count !== 1) throw new PaymentBookingError();
      const confirmed = await transaction.booking.updateMany({
        where: { id: payment.bookingId, status: "PENDING_PAYMENT" },
        data: { status: "CONFIRMED" }
      });
      if (confirmed.count !== 1) throw new PaymentBookingError();
      const tickets = await ensureBookingTickets(
        transaction,
        payment.bookingId,
        payment.booking.quantity
      );
      const ticket = tickets[0];
      if (!ticket) throw new PaymentBookingError();
      if (ticket.status !== "ACTIVE") throw new PaymentBookingError();
      await enqueueEmailNotification(transaction, {
        bookingId: payment.bookingId,
        eventKey: `event:PAYMENT_CONFIRMED:${payment.bookingId}`,
        recipient: payment.booking.user.email,
        type: "PAYMENT_CONFIRMED"
      });
      return { bookingId: payment.bookingId, ticketToken: ticket.token };
    });
  }

  verifyWebhook(rawBody: Buffer, signature: string): boolean {
    if (!this.options.webhookSecret) throw new PaymentConfigurationError();
    if (!/^[\da-f]{64}$/i.test(signature)) {
      throw new InvalidPaymentSignatureError();
    }
    const expected = createHmac("sha256", this.options.webhookSecret)
      .update(rawBody)
      .digest("hex");
    const actual = Buffer.from(signature, "utf8");
    const expectedBuffer = Buffer.from(expected, "utf8");
    if (
      actual.length !== expectedBuffer.length ||
      !timingSafeEqual(actual, expectedBuffer)
    ) {
      throw new InvalidPaymentSignatureError();
    }
    return true;
  }

  async processWebhook(
    rawBody: Buffer,
    signature: string
  ): Promise<{ duplicate: boolean }> {
    this.verifyWebhook(rawBody, signature);
    let payload: {
      event?: string;
      payload?: {
        payment?: {
          entity?: {
            id?: string;
            order_id?: string;
            status?: string;
            amount?: number;
            currency?: string;
          };
        };
        refund?: {
          entity?: {
            id?: string;
            payment_id?: string;
            amount?: number;
            currency?: string;
            status?: string;
          };
        };
      };
    };
    try {
      payload = JSON.parse(rawBody.toString("utf8")) as typeof payload;
    } catch {
      throw new InvalidPaymentSignatureError();
    }
    const eventName = payload.event;
    if (!eventName) throw new InvalidPaymentSignatureError();
    const paymentEntity = payload.payload?.payment?.entity;
    const refundEntity = payload.payload?.refund?.entity;
    const isRefundEvent = eventName.startsWith("refund.");
    const webhookEntity = isRefundEvent ? refundEntity : paymentEntity;
    const eventId = webhookEntity?.id
      ? `${eventName}:${webhookEntity.id}`
      : "";
    if (!eventId) throw new InvalidPaymentSignatureError();
    const existing = await this.prisma.paymentWebhookEvent.findUnique({
      where: { provider_eventId: { provider: "RAZORPAY", eventId } }
    });
    if (existing) return { duplicate: true };

    try {
      await this.prisma.$transaction(async (transaction) => {
        if (isRefundEvent) {
          if (!refundEntity?.id || !refundEntity.payment_id) {
            throw new InvalidPaymentSignatureError();
          }
          const payment = await transaction.payment.findUnique({
            where: { providerPaymentId: refundEntity.payment_id },
            include: {
              booking: { select: { user: { select: { email: true } } } }
            }
          });
          if (!payment) throw new PaymentRefundInProgressError();
          await transaction.paymentWebhookEvent.create({
            data: {
              provider: "RAZORPAY",
              eventId,
              providerPaymentId: payment.providerPaymentId,
              providerOrderId: payment.providerOrderId
            }
          });
          if (
            payment.status === "REFUNDED" &&
            payment.providerRefundId === refundEntity.id
          ) {
            return;
          }
          if (eventName === "refund.failed") {
            const failed = await transaction.payment.updateMany({
              where: {
                id: payment.id,
                status: { in: ["SUCCESS", "REFUND_PENDING", "REFUND_REQUIRED"] }
              },
              data: {
                status: "REFUND_REQUIRED",
                providerRefundId: refundEntity.id,
                failureDescription: "The payment provider rejected the refund"
              }
            });
            if (failed.count === 1) {
              await enqueueEmailNotification(transaction, {
                bookingId: payment.bookingId,
                eventKey: `event:REFUND_FAILED:${refundEntity.id}`,
                recipient: payment.booking.user.email,
                type: "REFUND_FAILED"
              });
            }
            return;
          }
          if (eventName === "refund.processed") {
            if (
              refundEntity.status !== "processed" ||
              refundEntity.currency !== payment.currency ||
              refundEntity.amount !== Math.round(payment.amount.toNumber() * 100)
            ) {
              const requiresReview = await transaction.payment.updateMany({
                where: { id: payment.id, status: { not: "REFUNDED" } },
                data: {
                  status: "REFUND_REQUIRED",
                  providerRefundId: refundEntity.id,
                  failureDescription:
                    "Refund amount or currency requires manual reconciliation"
                }
              });
              if (requiresReview.count === 1) {
                await enqueueEmailNotification(transaction, {
                  bookingId: payment.bookingId,
                  eventKey: `event:REFUND_REQUIRED:${refundEntity.id}`,
                  recipient: payment.booking.user.email,
                  type: "REFUND_REQUIRED"
                });
              }
              return;
            }
            await transaction.payment.updateMany({
              where: {
                id: payment.id,
                status: { in: ["SUCCESS", "REFUND_PENDING", "REFUND_REQUIRED"] }
              },
              data: {
                status: "REFUND_PENDING",
                providerRefundId: refundEntity.id
              }
            });
            await this.finalizeRefund(
              transaction,
              payment.id,
              refundEntity.id
            );
            return;
          }
          if (eventName === "refund.created") {
            const pending = await transaction.payment.updateMany({
              where: {
                id: payment.id,
                status: { in: ["SUCCESS", "REFUND_PENDING", "REFUND_REQUIRED"] }
              },
              data: {
                status: "REFUND_PENDING",
                providerRefundId: refundEntity.id
              }
            });
            if (pending.count === 1) {
              await enqueueEmailNotification(transaction, {
                bookingId: payment.bookingId,
                eventKey: `event:REFUND_PENDING:${refundEntity.id}`,
                recipient: payment.booking.user.email,
                type: "REFUND_PENDING"
              });
            }
          }
          return;
        }
        if (!paymentEntity?.order_id || !paymentEntity.id) {
          throw new InvalidPaymentSignatureError();
        }
        const payment = await transaction.payment.findUnique({
          where: { providerOrderId: paymentEntity.order_id }
        });
        if (!payment) throw new PaymentOrderInProgressError();
        await transaction.paymentWebhookEvent.create({
          data: {
            provider: "RAZORPAY",
            eventId,
            providerPaymentId: paymentEntity.id,
            providerOrderId: paymentEntity.order_id
          }
        });
        if (eventName === "payment.captured") {
          if (
            paymentEntity.amount !==
              Math.round(payment.amount.toNumber() * 100) ||
            paymentEntity.currency !== payment.currency ||
            payment.status === "REFUNDED" ||
            (payment.status === "SUCCESS" &&
              payment.providerPaymentId !== paymentEntity.id)
          ) {
            throw new InvalidPaymentSignatureError();
          }
          const booking = await transaction.booking.findUnique({
            where: { id: payment.bookingId },
            select: {
              status: true,
              quantity: true,
              user: { select: { email: true } }
            }
          });
          if (!booking) throw new PaymentBookingError();
          const capturedStatus =
            booking.status === "CANCELLED" ? "REFUND_REQUIRED" : "SUCCESS";
          if (payment.status !== capturedStatus) {
            const captured = await transaction.payment.updateMany({
              where: {
                id: payment.id,
                status:
                  payment.status === "SUCCESS"
                    ? { equals: "SUCCESS" }
                    : { in: ["CREATED", "PENDING", "FAILED"] }
              },
              data: {
                status: capturedStatus,
                providerPaymentId: paymentEntity.id,
                failureDescription:
                  capturedStatus === "REFUND_REQUIRED"
                    ? "Payment was captured after its booking was cancelled; refund required"
                    : null
              }
            });
            if (captured.count !== 1) throw new PaymentBookingError();
          }
          if (booking?.status === "PENDING_PAYMENT") {
            await transaction.booking.update({
              where: { id: payment.bookingId },
              data: { status: "CONFIRMED" }
            });
          }
          if (capturedStatus === "REFUND_REQUIRED") {
            await enqueueEmailNotification(transaction, {
              bookingId: payment.bookingId,
              eventKey: `event:REFUND_REQUIRED:${payment.id}`,
              recipient: booking.user.email,
              type: "REFUND_REQUIRED"
            });
          } else if (
            booking.status === "CONFIRMED" ||
            booking.status === "PENDING_PAYMENT"
          ) {
            await ensureBookingTickets(
              transaction,
              payment.bookingId,
              booking.quantity
            );
            await enqueueEmailNotification(transaction, {
              bookingId: payment.bookingId,
              eventKey: `event:PAYMENT_CONFIRMED:${payment.bookingId}`,
              recipient: booking.user.email,
              type: "PAYMENT_CONFIRMED"
            });
          }
        } else if (
          eventName === "payment.failed" ||
          eventName === "payment.cancelled"
        ) {
          if (payment.status !== "SUCCESS" && payment.status !== "REFUNDED") {
            const failed = await transaction.payment.updateMany({
              where: {
                id: payment.id,
                status: { in: ["CREATED", "PENDING"] }
              },
              data: {
                status: "FAILED",
                providerPaymentId: paymentEntity.id
              }
            });
            if (failed.count === 1) {
              const booking = await transaction.booking.findUnique({
                where: { id: payment.bookingId },
                select: {
                  status: true,
                  quantity: true,
                  eventId: true,
                  user: { select: { email: true } },
                  event: { select: { totalSeats: true } }
                }
              });
              if (!booking) throw new PaymentBookingError();
              await enqueueEmailNotification(transaction, {
                bookingId: payment.bookingId,
                eventKey: `event:PAYMENT_FAILED:${payment.bookingId}`,
                recipient: booking.user.email,
                type: "PAYMENT_FAILED"
              });
              if (booking?.status === "PENDING_PAYMENT") {
                await transaction.booking.update({
                  where: { id: payment.bookingId },
                  data: { status: "CANCELLED" }
                });
                await enqueueEmailNotification(transaction, {
                  bookingId: payment.bookingId,
                  eventKey: `event:BOOKING_CANCELLED:${payment.bookingId}`,
                  recipient: booking.user.email,
                  type: "BOOKING_CANCELLED"
                });
                const restored = await transaction.event.updateMany({
                  where: {
                    id: booking.eventId,
                    availableSeats: {
                      lte: booking.event.totalSeats - booking.quantity
                    }
                  },
                  data: { availableSeats: { increment: booking.quantity } }
                });
                if (restored.count !== 1) throw new PaymentBookingError();
              }
            }
          }
        }
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002" &&
        JSON.stringify(error.meta?.target ?? "").includes("eventId")
      ) {
        return { duplicate: true };
      }
      throw error;
    }
    return { duplicate: false };
  }
}
