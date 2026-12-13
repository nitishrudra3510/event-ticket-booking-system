import {
  EventConflictError,
  EventNotFoundError,
  EventValidationError
} from "./event.errors";
import {
  MAX_SEAT_COUNT,
  type CreateEventInput,
  type EventRepository,
  type EventSearchFilters,
  type EventRecord,
  type EventHistoryQuery,
  type EventHistoryPage,
  type EventHistoryServiceContract,
  type EventServiceContract,
  type UpdateEventInput
} from "./event.types";

function hasPrismaCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

export class EventService
  implements EventServiceContract, EventHistoryServiceContract
{
  constructor(private readonly events: EventRepository) {}

  async create(input: CreateEventInput): Promise<EventRecord> {
    if (await this.events.findByCode(input.code)) {
      throw new EventConflictError();
    }

    try {
      return await this.events.create({
        ...input,
        availableSeats: input.totalSeats
      });
    } catch (error) {
      if (hasPrismaCode(error, "P2002")) {
        throw new EventConflictError();
      }
      throw error;
    }
  }

  async update(id: string, input: UpdateEventInput): Promise<EventRecord> {
    const current = await this.events.findById(id);
    if (!current) {
      throw new EventNotFoundError();
    }

    if (input.code && input.code !== current.code) {
      if (await this.events.findByCode(input.code)) {
        throw new EventConflictError();
      }
    }

    const startsAt = input.startsAt ?? current.startsAt;
    const endsAt = Object.hasOwn(input, "endsAt")
      ? input.endsAt ?? null
      : current.endsAt;
    if (endsAt && endsAt <= startsAt) {
      throw new EventValidationError();
    }

    const update: UpdateEventInput = { ...input };
    if (input.totalSeats !== undefined) {
      const bookedSeats = current.totalSeats - current.availableSeats;
      if (input.totalSeats < bookedSeats) {
        throw new EventConflictError();
      }
    }

    try {
      return await this.events.update(id, update);
    } catch (error) {
      if (hasPrismaCode(error, "P2002")) {
        throw new EventConflictError();
      }
      if (hasPrismaCode(error, "P2025")) {
        throw new EventNotFoundError();
      }
      throw error;
    }
  }

  async delete(id: string): Promise<boolean> {
    try {
      return await this.events.delete(id);
    } catch (error) {
      if (hasPrismaCode(error, "P2003")) {
        throw new EventConflictError();
      }
      if (hasPrismaCode(error, "P2025")) {
        return false;
      }
      throw error;
    }
  }

  async addSeats(
    id: string,
    quantity: number
  ): Promise<EventRecord | null> {
    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      quantity > MAX_SEAT_COUNT
    ) {
      throw new EventValidationError();
    }

    const current = await this.events.findById(id);
    if (!current) {
      return null;
    }
    if (current.totalSeats + quantity > MAX_SEAT_COUNT) {
      throw new EventValidationError();
    }

    const updated = await this.events.addSeats(id, quantity);
    if (updated) {
      return updated;
    }

    if (await this.events.findById(id)) {
      throw new EventValidationError();
    }
    return null;
  }

  listUpcoming(filters: EventSearchFilters): Promise<EventRecord[]> {
    return this.events.listUpcoming(filters, new Date());
  }

  async listAll(query: EventHistoryQuery): Promise<EventHistoryPage> {
    const result = await this.events.listAll(query);
    const totalPages = Math.ceil(result.totalEvents / query.pageSize);

    return {
      events: result.events,
      pagination: {
        currentPage: query.page,
        pageSize: query.pageSize,
        totalEvents: result.totalEvents,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPreviousPage: query.page > 1
      }
    };
  }

  findById(id: string): Promise<EventRecord | null> {
    return this.events.findById(id);
  }
}
