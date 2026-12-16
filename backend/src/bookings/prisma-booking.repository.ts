import { Prisma, type PrismaClient } from "../generated/prisma/client";
import { enqueueEmailNotification } from "../email/email.service";
import { MAX_SEAT_COUNT } from "../events/event.types";
import {
  BookingAlreadyCancelledError,
  BookingEventNotFoundError,
  BookingEventStartedError,
  BookingInsufficientSeatsError,
  BookingRefundRequiredError,
  BookingSeatInvariantError,
  BookingValidationError
} from "./booking.errors";
import type {
  BookingRecord,
  BookingRepository
} from "./booking.types";

const bookingWithEvent = {
  payment: { select: { status: true } },
  user: { select: { email: true } },
  event: {
    select: {
      id: true,
      code: true,
      title: true,
      category: true,
      venue: true,
      startsAt: true,
      endsAt: true,
      ticketPrice: true
    }
  }
} satisfies Prisma.BookingInclude;

type BookingWithEvent = Prisma.BookingGetPayload<{
  include: typeof bookingWithEvent;
}>;

const maximumBookingTotal = new Prisma.Decimal("99999999.99");

function toBookingRecord(booking: BookingWithEvent): BookingRecord {
  return {
    id: booking.id,
    userId: booking.userId,
    eventId: booking.eventId,
    quantity: booking.quantity,
    totalPrice: booking.totalPrice.toNumber(),
    status: booking.status,
    paymentStatus: booking.payment?.status ?? null,
    createdAt: booking.createdAt,
    updatedAt: booking.updatedAt,
    event: {
      ...booking.event,
      ticketPrice: booking.event.ticketPrice.toNumber()
    }
  };
}

export class PrismaBookingRepository implements BookingRepository {
  constructor(private readonly prisma: PrismaClient) {}

  createBooking(
    userId: string,
    eventId: string,
    quantity: number,
    now: Date
  ): Promise<BookingRecord> {
    return this.prisma.$transaction(async (transaction) => {
      const reserved = await transaction.event.updateMany({
        where: {
          id: eventId,
          startsAt: { gt: now },
          availableSeats: { gte: quantity }
        },
        data: { availableSeats: { decrement: quantity } }
      });

      if (reserved.count === 0) {
        const event = await transaction.event.findUnique({
          where: { id: eventId },
          select: { startsAt: true }
        });
        if (!event) {
          throw new BookingEventNotFoundError();
        }
        if (event.startsAt <= new Date()) {
          throw new BookingEventStartedError();
        }
        throw new BookingInsufficientSeatsError();
      }

      const event = await transaction.event.findUnique({
        where: { id: eventId },
        select: { ticketPrice: true, startsAt: true }
      });
      if (!event) {
        throw new BookingEventNotFoundError();
      }
      if (event.startsAt <= new Date()) {
        throw new BookingEventStartedError();
      }

      const totalPrice = event.ticketPrice.mul(quantity);
      if (totalPrice.greaterThan(maximumBookingTotal)) {
        throw new BookingValidationError();
      }

      const booking = await transaction.booking.create({
        data: {
          userId,
          eventId,
          quantity,
          totalPrice,
          status: "CONFIRMED"
        },
        include: bookingWithEvent
      });

      return toBookingRecord(booking);
    });
  }

  async getByUser(userId: string): Promise<BookingRecord[]> {
    const bookings = await this.prisma.booking.findMany({
      where: { userId },
      include: bookingWithEvent,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }]
    });

    return bookings.map(toBookingRecord);
  }

  cancelBooking(
    userId: string,
    bookingId: string,
    now: Date
  ): Promise<BookingRecord | null> {
    return this.prisma.$transaction(async (transaction) => {
      const booking = await transaction.booking.findUnique({
        where: { id: bookingId },
        include: bookingWithEvent
      });
      if (!booking || booking.userId !== userId) {
        return null;
      }
      if (booking.status === "CANCELLED") {
        throw new BookingAlreadyCancelledError();
      }
      const payment = await transaction.payment.findUnique({
        where: { bookingId },
        select: { status: true }
      });
      if (payment?.status === "SUCCESS") {
        throw new BookingRefundRequiredError();
      }
      if (booking.event.startsAt <= now || booking.event.startsAt <= new Date()) {
        throw new BookingEventStartedError();
      }

      if (payment && ["CREATED", "PENDING"].includes(payment.status)) {
        const markedFailed = await transaction.payment.updateMany({
          where: {
            bookingId,
            status: { in: ["CREATED", "PENDING"] }
          },
          data: { status: "FAILED" }
        });
        if (markedFailed.count === 0) {
          const currentPayment = await transaction.payment.findUnique({
            where: { bookingId },
            select: { status: true }
          });
          if (currentPayment?.status === "SUCCESS") {
            throw new BookingRefundRequiredError();
          }
        }
      }

      const cancelled = await transaction.booking.updateMany({
        where: {
          id: bookingId,
          userId,
          status: { in: ["CONFIRMED", "PENDING_PAYMENT"] }
        },
        data: { status: "CANCELLED" }
      });
      if (cancelled.count === 0) {
        const current = await transaction.booking.findUnique({
          where: { id: bookingId },
          select: { userId: true, status: true }
        });
        if (!current || current.userId !== userId) {
          return null;
        }
        if (current.status === "CANCELLED") {
          throw new BookingAlreadyCancelledError();
        }
        throw new BookingSeatInvariantError();
      }

      const restored = await transaction.event.updateMany({
        where: {
          id: booking.eventId,
          startsAt: { gt: now },
          availableSeats: { lte: MAX_SEAT_COUNT - booking.quantity }
        },
        data: { availableSeats: { increment: booking.quantity } }
      });
      if (restored.count === 0) {
        const event = await transaction.event.findUnique({
          where: { id: booking.eventId },
          select: { startsAt: true }
        });
        if (event && event.startsAt <= new Date()) {
          throw new BookingEventStartedError();
        }
        throw new BookingSeatInvariantError();
      }

      const updatedBooking = await transaction.booking.findUnique({
        where: { id: bookingId },
        include: bookingWithEvent
      });
      if (!updatedBooking) {
        throw new BookingSeatInvariantError();
      }
      if (updatedBooking.event.startsAt <= new Date()) {
        throw new BookingEventStartedError();
      }

      await enqueueEmailNotification(transaction, {
        bookingId: updatedBooking.id,
        eventKey: `event:BOOKING_CANCELLED:${updatedBooking.id}`,
        recipient: updatedBooking.user.email,
        type: "BOOKING_CANCELLED"
      });

      return toBookingRecord(updatedBooking);
    });
  }
}
