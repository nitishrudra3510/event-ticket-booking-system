import { Prisma } from "../src/generated/prisma/client";
import type { PrismaClient } from "../src/generated/prisma/client";
import { EventConflictError } from "../src/events/event.errors";
import { PrismaEventRepository } from "../src/events/prisma-event.repository";

const eventId = "event-001";

function storedEvent(totalSeats: number, availableSeats: number) {
  return {
    id: eventId,
    code: "EVT-2030-001",
    title: "Technology Summit",
    category: "Technology",
    description: null,
    venue: "Main Hall",
    startsAt: new Date("2030-04-15T18:00:00.000Z"),
    endsAt: null,
    ticketPrice: new Prisma.Decimal("25.00"),
    totalSeats,
    availableSeats,
    createdAt: new Date("2029-01-01T00:00:00.000Z"),
    updatedAt: new Date("2029-01-01T00:00:00.000Z")
  };
}

function createRepository() {
  const findUnique = jest.fn();
  const findMany = jest.fn();
  const count = jest.fn();
  const updateMany = jest.fn();
  const update = jest.fn();
  const prisma = {
    event: { findUnique, findMany, count, updateMany, update }
  } as unknown as PrismaClient;

  return {
    repository: new PrismaEventRepository(prisma),
    findUnique,
    findMany,
    count,
    updateMany,
    update
  };
}

describe("PrismaEventRepository", () => {
  it("paginates using the same filtered query for events and total count", async () => {
    const { repository, findMany, count } = createRepository();
    findMany.mockResolvedValueOnce([storedEvent(10, 10)]);
    count.mockResolvedValueOnce(27);

    const result = await repository.listAll({
      filters: {
        category: "Music",
        date: "2030-04-15",
        minPrice: 10
      },
      page: 2,
      pageSize: 25,
      timeframe: "all"
    });

    const expectedWhere = {
      startsAt: {
        gte: new Date("2030-04-15T00:00:00.000Z"),
        lt: new Date("2030-04-16T00:00:00.000Z")
      },
      category: { equals: "Music", mode: "insensitive" },
      ticketPrice: { gte: 10 }
    };
    expect(findMany).toHaveBeenCalledWith({
      where: expectedWhere,
      skip: 25,
      take: 25,
      orderBy: [
        { startsAt: "asc" },
        { id: "asc" }
      ]
    });
    expect(count).toHaveBeenCalledWith({ where: expectedWhere });
    expect(result).toMatchObject({ totalEvents: 27 });
    expect(result.events).toHaveLength(1);
  });

  it("returns an empty page beyond the filtered result set", async () => {
    const { repository, findMany, count } = createRepository();
    findMany.mockResolvedValueOnce([]);
    count.mockResolvedValueOnce(12);

    const result = await repository.listAll({
      filters: { name: "missing" },
      page: 4,
      pageSize: 5,
      timeframe: "all"
    });

    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ skip: 15, take: 5 })
    );
    expect(result).toEqual({ events: [], totalEvents: 12 });
    expect(count).toHaveBeenCalledWith({
      where: { title: { contains: "missing", mode: "insensitive" } }
    });
  });

  it("applies inclusive date ranges as UTC day boundaries", async () => {
    const { repository, findMany } = createRepository();
    findMany.mockResolvedValueOnce([storedEvent(10, 10)]);

    await repository.listUpcoming(
      { startDate: "2030-04-01", endDate: "2030-04-30" },
      new Date("2030-03-01T00:00:00.000Z")
    );

    expect(findMany).toHaveBeenCalledWith({
      where: {
        startsAt: {
          gte: new Date("2030-04-01T00:00:00.000Z"),
          lt: new Date("2030-05-01T00:00:00.000Z")
        }
      },
      orderBy: { startsAt: "asc" }
    });
  });

  it("intersects an exact date with an inclusive date range", async () => {
    const { repository, findMany } = createRepository();
    findMany.mockResolvedValueOnce([storedEvent(10, 10)]);

    await repository.listUpcoming(
      {
        date: "2030-04-15",
        startDate: "2030-04-16",
        endDate: "2030-04-30"
      },
      new Date("2030-03-01T00:00:00.000Z")
    );

    expect(findMany).toHaveBeenCalledWith({
      where: {
        startsAt: {
          gte: new Date("2030-04-16T00:00:00.000Z"),
          lt: new Date("2030-04-16T00:00:00.000Z")
        }
      },
      orderBy: { startsAt: "asc" }
    });
  });

  it("applies upcoming and past timeframes in the database filters", async () => {
    const { repository, findMany, count } = createRepository();
    const now = new Date("2030-04-15T18:00:00.000Z");
    jest.useFakeTimers().setSystemTime(now);
    findMany.mockResolvedValue([]);
    count.mockResolvedValue(0);

    try {
      await repository.listAll({
        filters: {},
        page: 1,
        pageSize: 10,
        timeframe: "past"
      });
      await repository.listAll({
        filters: {},
        page: 1,
        pageSize: 10,
        timeframe: "upcoming"
      });
    } finally {
      jest.useRealTimers();
    }

    expect(findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ where: { startsAt: { lt: now } } })
    );
    expect(findMany).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: { startsAt: { gte: now } } })
    );
  });

  it("retries a capacity update when a concurrent booking changes inventory", async () => {
    const { repository, findUnique, updateMany } = createRepository();
    findUnique
      .mockResolvedValueOnce(storedEvent(10, 5))
      .mockResolvedValueOnce(storedEvent(10, 4))
      .mockResolvedValueOnce(storedEvent(12, 6));
    updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    const result = await repository.update(eventId, { totalSeats: 12 });

    expect(result).toMatchObject({ totalSeats: 12, availableSeats: 6 });
    expect(updateMany).toHaveBeenNthCalledWith(2, {
      where: { id: eventId, totalSeats: 10, availableSeats: 4 },
      data: {
        totalSeats: 12,
        availableSeats: { increment: 2 }
      }
    });
  });

  it("rejects a capacity reduction that became invalid after a concurrent booking", async () => {
    const { repository, findUnique, updateMany } = createRepository();
    findUnique.mockResolvedValueOnce(storedEvent(10, 1));

    await expect(
      repository.update(eventId, { totalSeats: 8 })
    ).rejects.toBeInstanceOf(EventConflictError);
    expect(updateMany).not.toHaveBeenCalled();
  });
});
