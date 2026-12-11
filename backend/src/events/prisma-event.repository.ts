import type {
  Event as PrismaEvent,
  PrismaClient
} from "../generated/prisma/client";
import {
  MAX_SEAT_COUNT,
  type CreateEventInput,
  type EventRecord,
  type EventRepository,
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

export class PrismaEventRepository implements EventRepository {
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
    event: UpdateEventInput & { availableSeats?: number }
  ): Promise<EventRecord> {
    const updated = await this.prisma.event.update({
      where: { id },
      data: event
    });
    return toEventRecord(updated);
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

  async listUpcoming(
    filters: EventSearchFilters,
    now: Date
  ): Promise<EventRecord[]> {
    const startsAt: { gte: Date; lt?: Date } = { gte: now };
    if (filters.date) {
      const [year, month, day] = filters.date.split("-").map(Number);
      const dateStart = new Date(Date.UTC(year, month - 1, day));
      const dateEnd = new Date(dateStart.getTime() + 24 * 60 * 60 * 1000);
      startsAt.gte = dateStart > now ? dateStart : now;
      startsAt.lt = dateEnd;
    }

    const events = await this.prisma.event.findMany({
      where: {
        startsAt,
        ...(filters.name
          ? { title: { contains: filters.name, mode: "insensitive" as const } }
          : {}),
        ...(filters.venue
          ? { venue: { contains: filters.venue, mode: "insensitive" as const } }
          : {}),
        ...(filters.category
          ? {
              category: {
                equals: filters.category,
                mode: "insensitive" as const
              }
            }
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
      },
      orderBy: { startsAt: "asc" }
    });

    return events.map(toEventRecord);
  }
}
