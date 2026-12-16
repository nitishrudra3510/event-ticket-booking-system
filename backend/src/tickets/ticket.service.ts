import QRCode from "qrcode";
import type { PrismaClient } from "../generated/prisma/client";
import { ensureBookingTickets } from "./ticket.repository";

export class TicketAccessError extends Error {}
export class TicketNotEligibleError extends Error {}
export class TicketInvalidError extends Error {}

export class TicketService {
  constructor(private readonly prisma: PrismaClient) {}

  async getOwnedBooking(
    userId: string,
    role: "USER" | "ADMIN",
    bookingId: string
  ) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        event: true,
        payment: true,
        tickets: { orderBy: { ticketNumber: "asc" } },
        user: { select: { id: true, name: true, email: true } }
      }
    });
    if (!booking || (role !== "ADMIN" && booking.userId !== userId)) {
      throw new TicketAccessError();
    }
    if (
      booking.status !== "CONFIRMED" ||
      !booking.payment ||
      booking.payment.status !== "SUCCESS"
    ) {
      throw new TicketNotEligibleError();
    }
    return booking;
  }

  async getQrDataUrl(
    userId: string,
    role: "USER" | "ADMIN",
    bookingId: string
  ): Promise<{
    tickets: Array<{
      ticketNumber: number;
      token: string;
      dataUrl: string;
      status: string;
    }>;
  }> {
    const booking = await this.getOwnedBooking(userId, role, bookingId);
    const tickets = await this.prisma.$transaction((transaction) =>
      ensureBookingTickets(transaction, bookingId, booking.quantity)
    );
    if (
      tickets.some((ticket) =>
        ["CANCELLED", "REFUNDED", "EXPIRED"].includes(ticket.status)
      )
    ) {
      throw new TicketNotEligibleError();
    }
    return {
      tickets: await Promise.all(
        tickets.map(async (ticket) => ({
          ticketNumber: ticket.ticketNumber,
          token: ticket.token,
          dataUrl: await QRCode.toDataURL(ticket.token, {
            width: 320,
            margin: 2
          }),
          status: ticket.status
        }))
      )
    };
  }

  async createPdf(
    userId: string,
    role: "USER" | "ADMIN",
    bookingId: string
  ): Promise<Buffer> {
    const booking = await this.getOwnedBooking(userId, role, bookingId);
    const tickets = await this.prisma.$transaction((transaction) =>
      ensureBookingTickets(transaction, bookingId, booking.quantity)
    );
    const eligibleTickets = tickets.filter(
      (ticket) => !["CANCELLED", "REFUNDED", "EXPIRED"].includes(ticket.status)
    );
    if (eligibleTickets.length !== booking.quantity) {
      throw new TicketNotEligibleError();
    }
    const { default: PDFDocument } = await import("pdfkit");
    const document = new PDFDocument({ margin: 48 });
    const chunks: Buffer[] = [];
    document.on("data", (chunk: Buffer) => chunks.push(chunk));
    const completed = new Promise<Buffer>((resolve, reject) => {
      document.on("end", () => resolve(Buffer.concat(chunks)));
      document.on("error", reject);
    });
    for (const [index, ticket] of eligibleTickets.entries()) {
      if (index > 0) document.addPage();
      const qr = await QRCode.toDataURL(ticket.token, {
        width: 260,
        margin: 2
      });
      document.fontSize(20).text("Event Ticket Booking", { align: "center" });
      document.moveDown();
      document.fontSize(16).text(booking.event.title);
      document.fontSize(11).text(`Venue: ${booking.event.venue}`);
      document.text(`Starts: ${booking.event.startsAt.toISOString()}`);
      document.text(`Booking reference: ${booking.bookingReference}`);
      document.text(`Ticket: ${ticket.ticketNumber} of ${booking.quantity}`);
      document.text(`Holder: ${booking.user.name}`);
      document.text(`Ticket identifier: ${ticket.token}`);
      document.moveDown();
      document.image(qr, { fit: [260, 260], align: "center" });
    }
    document.end();
    return completed;
  }

  async verifyToken(
    token: string
  ): Promise<{
    valid: boolean;
    status: string;
    bookingId: string;
    eventId: string;
    ticketNumber: number;
  }> {
    const ticket = await this.prisma.ticket.findUnique({
      where: { token },
      include: { booking: { include: { event: true, payment: true } } }
    });
    if (!ticket) throw new TicketInvalidError();
    if (
      ticket.status === "CANCELLED" ||
      ticket.status === "REFUNDED" ||
      ticket.status === "EXPIRED" ||
      ticket.booking.status !== "CONFIRMED" ||
      ticket.booking.payment?.status !== "SUCCESS" ||
      (ticket.booking.event.endsAt !== null &&
        ticket.booking.event.endsAt <= new Date())
    ) {
      throw new TicketInvalidError();
    }
    return {
      valid: true,
      status: ticket.status,
      bookingId: ticket.bookingId,
      eventId: ticket.booking.eventId,
      ticketNumber: ticket.ticketNumber
    };
  }

  async checkIn(
    token: string
  ): Promise<{ bookingId: string; eventId: string; ticketNumber: number }> {
    const now = new Date();
    const ticket = await this.prisma.ticket.findUnique({
      where: { token },
      select: {
        id: true,
        bookingId: true,
        ticketNumber: true,
        status: true,
        booking: {
          select: {
            status: true,
            eventId: true,
            payment: { select: { status: true } },
            event: { select: { startsAt: true, endsAt: true } }
          }
        }
      }
    });
    if (
      !ticket ||
      ticket.status !== "ACTIVE" ||
      ticket.booking.status !== "CONFIRMED" ||
      ticket.booking.payment?.status !== "SUCCESS" ||
      ticket.booking.event.startsAt > now ||
      (ticket.booking.event.endsAt !== null &&
        ticket.booking.event.endsAt <= now)
    ) {
      throw new TicketInvalidError();
    }
    const checkedIn = await this.prisma.ticket.updateMany({
      where: { id: ticket.id, status: "ACTIVE" },
      data: { status: "CHECKED_IN", checkedInAt: now }
    });
    if (checkedIn.count !== 1) throw new TicketInvalidError();
    return {
      bookingId: ticket.bookingId,
      eventId: ticket.booking.eventId,
      ticketNumber: ticket.ticketNumber
    };
  }
}
