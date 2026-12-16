import { randomBytes } from "node:crypto";
import type { Prisma } from "../generated/prisma/client";

export class TicketAllocationError extends Error {}

export async function ensureBookingTickets(
  transaction: Prisma.TransactionClient,
  bookingId: string,
  quantity: number
) {
  const existing = await transaction.ticket.findMany({
    where: { bookingId },
    select: { ticketNumber: true }
  });
  if (existing.length > quantity) throw new TicketAllocationError();
  const existingNumbers = new Set(
    existing.map((ticket) => ticket.ticketNumber)
  );
  const missingNumbers = Array.from({ length: quantity }, (_, index) => index + 1)
    .filter((ticketNumber) => !existingNumbers.has(ticketNumber));

  if (missingNumbers.length > 0) {
    await transaction.ticket.createMany({
      data: missingNumbers.map((ticketNumber) => ({
        bookingId,
        ticketNumber,
        token: randomBytes(32).toString("base64url"),
        status: "ACTIVE" as const
      })),
      skipDuplicates: true
    });
  }

  const tickets = await transaction.ticket.findMany({
    where: { bookingId },
    orderBy: { ticketNumber: "asc" }
  });
  if (
    tickets.length !== quantity ||
    tickets.some((ticket, index) => ticket.ticketNumber !== index + 1)
  ) {
    throw new TicketAllocationError();
  }
  return tickets;
}
