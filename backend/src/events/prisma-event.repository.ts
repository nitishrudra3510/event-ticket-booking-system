import type {
  Event as PrismaEvent,
  Prisma,
  PrismaClient
} from "../generated/prisma/client";
import { EventConflictError, EventNotFoundError } from "./event.errors";
import {
  MAX_SEAT_COUNT,
  type CreateEventInput,
  type EventRecord,
  type EventRepository,
  type EventHistoryQuery,
  type EventSearchFilters,
  type UpdateEventInput
} from "./event.types";

function toEventRecord(event: PrismaEvent): EventRecord {
  return {
    ...event,
    ticketPrice: event.ticketPrice.toNumber(),
    totalSeats: event.totalSeats
  };
}

function buildEventWhere(
  filters: EventSearchFilters,
  startsAfter?: Date,
  startsBefore?: Date
): Prisma.EventWhereInput {
  const startsAt: Prisma.DateTimeFilter = {};

  const dateStart = (value: string, dayOffset = 0) => {
    const [year, month, day] = value.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day + dayOffset));
  };

  if (filters.date) {
    startsAt.gte = dateStart(filters.date);
    startsAt.lt = dateStart(filters.date, 1);
  }
  if (filters.startDate) {
    const rangeStart = dateStart(filters.startDate);
    if (!startsAt.gte || rangeStart > startsAt.gte) {
      startsAt.gte = rangeStart;
    }
  }
  if (filters.endDate) {
    const rangeEnd = dateStart(filters.endDate, 1);
    if (!startsAt.lt || rangeEnd < startsAt.lt) {
      startsAt.lt = rangeEnd;
    }
  }

  if (startsAfter && (!startsAt.gte || startsAfter > startsAt.gte)) {
    startsAt.gte = startsAfter;
  }
  if (startsBefore && (!startsAt.lt || startsBefore < startsAt.lt)) {
    startsAt.lt = startsBefore;
  }

  return {
    ...(Object.keys(startsAt).length > 0 ? { startsAt } : {}),
    ...(filters.name
      ? { title: { contains: filters.name, mode: "insensitive" } }
      : {}),
    ...(filters.venue
      ? { venue: { contains: filters.venue, mode: "insensitive" } }
      : {}),
    ...(filters.category
      ? { category: { equals: filters.category, mode: "insensitive" } }
      : {}),
    ...(filters.minPrice !== undefined || filters.maxPrice !== undefined
      ? {
          ticketPrice: {
            ...(filters.minPrice !== undefined
              ? { gte: filters.minPrice }
              : {}),
            ...(filters.maxPrice !== undefined
              ? { lte: filters.maxPrice }
              : {})
          }
        }
      : {})
  };
}

export class PrismaEventRepository implements EventRepository {
  private static readonly capacityUpdateAttempts = 5;

  constructor(private readonly prisma: PrismaClient) {}

  async findByCode(code: string): Promise<EventRecord | null> {
    const event = await this.prisma.event.findUnique({ where: { code } });
    return event ? toEventRecord(event) : null;
  }

  async findById(id: string): Promise<EventRecord | null> {
    const event = await this.prisma.event.findUnique({ where: { id } });
    return event ? toEventRecord(event) : null;
  }

  async create(
    event: CreateEventInput & { availableSeats: number }
  ): Promise<EventRecord> {
    const created = await this.prisma.event.create({ data: event });
    return toEventRecord(created);
  }

  async update(
    id: string,
    event: UpdateEventInput
  ): Promise<EventRecord> {
    if (event.totalSeats === undefined) {
      const updated = await this.prisma.event.update({
        where: { id },
        data: event
      });
      return toEventRecord(updated);
    }

    for (
      let attempt = 0;
      attempt < PrismaEventRepository.capacityUpdateAttempts;
      attempt += 1
    ) {
      const current = await this.prisma.event.findUnique({ where: { id } });
      if (!current) {
        throw new EventNotFoundError();
      }

      const bookedSeats = current.totalSeats - current.availableSeats;
      if (event.totalSeats < bookedSeats) {
        throw new EventConflictError();
      }

      const capacityChange = event.totalSeats - current.totalSeats;
      const result = await this.prisma.event.updateMany({
        where: {
          id,
          totalSeats: current.totalSeats,
          availableSeats: current.availableSeats
        },
        data: {
          ...event,
          ...(capacityChange > 0
            ? { availableSeats: { increment: capacityChange } }
            : capacityChange < 0
              ? { availableSeats: { decrement: -capacityChange } }
              : {})
        }
      });

      if (result.count === 0) {
        continue;
      }

      const updated = await this.prisma.event.findUnique({ where: { id } });
      if (!updated) {
        throw new EventNotFoundError();
      }
      return toEventRecord(updated);
    }

    throw new EventConflictError();
  }

  async delete(id: string): Promise<boolean> {
    const result = await this.prisma.event.deleteMany({ where: { id } });
    return result.count > 0;
  }

  async addSeats(id: string, quantity: number): Promise<EventRecord | null> {
    const result = await this.prisma.event.updateMany({
      where: { id, totalSeats: { lte: MAX_SEAT_COUNT - quantity } },
      data: {
        totalSeats: { increment: quantity },
        availableSeats: { increment: quantity }
      }
    });
    if (result.count === 0) {
      return null;
    }

    return this.findById(id);
  }

  async listAll(query: EventHistoryQuery) {
    const now = new Date();
    const where = buildEventWhere(
      query.filters,
      query.timeframe === "upcoming" ? now : undefined,
      query.timeframe === "past" ? now : undefined
    );
    const orderBy =
      query.timeframe === "past"
        ? [{ startsAt: "desc" as const }, { id: "asc" as const }]
        : [{ startsAt: "asc" as const }, { id: "asc" as const }];
    const [events, totalEvents] = await Promise.all([
      this.prisma.event.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy
      }),
      this.prisma.event.count({ where })
    ]);

    return { events: events.map(toEventRecord), totalEvents };
  }

  async listUpcoming(
    filters: EventSearchFilters,
    now: Date
  ): Promise<EventRecord[]> {
    const events = await this.prisma.event.findMany({
      where: buildEventWhere(filters, now),
      orderBy: { startsAt: "asc" }
    });

    return events.map(toEventRecord);
  }
}
