import {
  TicketAccessError,
  TicketInvalidError,
  TicketNotEligibleError,
  TicketService
} from "../src/tickets/ticket.service";

describe("TicketService", () => {
  it("generates one QR for each ticket in a paid multi-ticket booking", async () => {
    const records: Array<{
      ticketNumber: number;
      token: string;
      status: string;
      bookingId: string;
    }> = [];
    const transaction = {
      ticket: {
        findMany: jest.fn(async () => records),
        createMany: jest.fn(
          async ({
            data
          }: {
            data: typeof records;
          }) => {
            records.push(...data);
            return { count: data.length };
          }
        )
      }
    };
    const prisma = {
      booking: {
        findUnique: jest.fn().mockResolvedValue({
          id: "booking-id",
          userId: "user-id",
          quantity: 2,
          status: "CONFIRMED",
          payment: { status: "SUCCESS" },
          event: {},
          user: {}
        })
      },
      $transaction: jest.fn((callback: (tx: typeof transaction) => unknown) =>
        callback(transaction)
      )
    };
    const service = new TicketService(prisma as never);

    const result = await service.getQrDataUrl(
      "user-id",
      "USER",
      "booking-id"
    );

    expect(result.tickets).toHaveLength(2);
    expect(result.tickets.map((ticket) => ticket.ticketNumber)).toEqual([1, 2]);
    expect(new Set(result.tickets.map((ticket) => ticket.dataUrl)).size).toBe(2);
  });

  it("allows only one concurrent check-in for an active ticket", async () => {
    let status = "ACTIVE";
    const prisma = {
      ticket: {
        findUnique: jest.fn(async () => ({
          id: "ticket-id",
          bookingId: "booking-id",
          ticketNumber: 1,
          status,
          booking: {
            status: "CONFIRMED",
            eventId: "event-id",
            payment: { status: "SUCCESS" },
            event: {
              startsAt: new Date(Date.now() - 60_000),
              endsAt: new Date(Date.now() + 60_000)
            }
          }
        })),
        updateMany: jest.fn(async () => {
          if (status !== "ACTIVE") return { count: 0 };
          status = "CHECKED_IN";
          return { count: 1 };
        })
      }
    };
    const service = new TicketService(prisma as never);

    const results = await Promise.allSettled([
      service.checkIn("opaque-token"),
      service.checkIn("opaque-token")
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const rejection = results.find((result) => result.status === "rejected");
    expect(rejection).toMatchObject({
      status: "rejected",
      reason: expect.any(TicketInvalidError)
    });
    expect(status).toBe("CHECKED_IN");
  });

  it("does not generate QR codes or PDFs for another user's booking", async () => {
    const prisma = {
      booking: {
        findUnique: jest.fn().mockResolvedValue({
          id: "booking-id",
          userId: "booking-owner"
        })
      },
      $transaction: jest.fn()
    };
    const service = new TicketService(prisma as never);

    await expect(
      service.getQrDataUrl("other-user", "USER", "booking-id")
    ).rejects.toBeInstanceOf(TicketAccessError);
    await expect(
      service.createPdf("other-user", "USER", "booking-id")
    ).rejects.toBeInstanceOf(TicketAccessError);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it("rejects QR verification and PDF generation for refunded tickets", async () => {
    const refundedTicket = {
      id: "ticket-id",
      bookingId: "booking-id",
      ticketNumber: 1,
      token: "opaque-token",
      status: "REFUNDED",
      booking: {
        status: "CANCELLED",
        eventId: "event-id",
        payment: { status: "REFUNDED" },
        event: { endsAt: null }
      }
    };
    const prisma = {
      ticket: {
        findUnique: jest.fn().mockResolvedValue(refundedTicket)
      },
      booking: {
        findUnique: jest.fn().mockResolvedValue({
          id: "booking-id",
          userId: "user-id",
          quantity: 1,
          status: "CONFIRMED",
          payment: { status: "SUCCESS" },
          event: {},
          user: {}
        })
      },
      $transaction: jest.fn((callback: (tx: unknown) => unknown) =>
        callback({
          ticket: {
            findMany: jest.fn().mockResolvedValue([refundedTicket]),
            createMany: jest.fn()
          }
        })
      )
    };
    const service = new TicketService(prisma as never);

    await expect(service.verifyToken("opaque-token")).rejects.toBeInstanceOf(
      TicketInvalidError
    );
    await expect(
      service.createPdf("user-id", "USER", "booking-id")
    ).rejects.toBeInstanceOf(TicketNotEligibleError);
  });
});
