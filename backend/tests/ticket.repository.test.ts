import {
  ensureBookingTickets,
  TicketAllocationError
} from "../src/tickets/ticket.repository";

describe("ensureBookingTickets", () => {
  it("creates one distinct ticket for each seat without replacing existing tickets", async () => {
    const records = [
      { ticketNumber: 1, token: "existing-token", status: "ACTIVE" }
    ];
    const transaction = {
      ticket: {
        findMany: jest.fn(async () => records),
        createMany: jest.fn(
          async ({
            data
          }: {
            data: Array<{
              ticketNumber: number;
              token: string;
              status: "ACTIVE";
            }>;
          }) => {
            records.push(...data);
            return { count: data.length };
          }
        )
      }
    };

    const tickets = await ensureBookingTickets(
      transaction as never,
      "booking-id",
      3
    );

    expect(tickets.map((ticket) => ticket.ticketNumber)).toEqual([1, 2, 3]);
    expect(new Set(tickets.map((ticket) => ticket.token)).size).toBe(3);
    expect(transaction.ticket.createMany).toHaveBeenCalledWith(
      expect.objectContaining({ skipDuplicates: true })
    );
    expect(records[0]?.token).toBe("existing-token");
  });

  it("rejects allocation when a concurrent duplicate insert leaves a missing number", async () => {
    const transaction = {
      ticket: {
        findMany: jest
          .fn()
          .mockResolvedValueOnce([])
          .mockResolvedValueOnce([
            { ticketNumber: 1, token: "token-one", status: "ACTIVE" }
          ]),
        createMany: jest.fn().mockResolvedValue({ count: 0 })
      }
    };

    await expect(
      ensureBookingTickets(transaction as never, "booking-id", 2)
    ).rejects.toBeInstanceOf(TicketAllocationError);
  });
});
