import { EventConflictError, EventNotFoundError } from "../src/events/event.errors";
import { EventService } from "../src/events/event.service";
import type { EventRecord, EventRepository } from "../src/events/event.types";

const eventInput = {
  code: "EVT-2030-001",
  title: "Technology Summit",
  category: "Technology",
  venue: "Main Hall",
  description: "Annual technology conference",
  startsAt: new Date("2030-04-15T18:00:00.000Z"),
  endsAt: new Date("2030-04-15T20:00:00.000Z"),
  ticketPrice: 99.5,
  totalSeats: 120
};

const existingEvent: EventRecord = {
  ...eventInput,
  id: "event-1",
  totalSeats: 100,
  availableSeats: 70,
  createdAt: new Date("2029-01-01T00:00:00.000Z"),
  updatedAt: new Date("2029-01-01T00:00:00.000Z")
};

function createRepository(): jest.Mocked<EventRepository> {
  return {
    findByCode: jest.fn(
      async (_code: string): Promise<EventRecord | null> => null
    ),
    findById: jest.fn(
      async (_id: string): Promise<EventRecord | null> => existingEvent
    ),
    create: jest.fn(
      async (
        data: Parameters<EventRepository["create"]>[0]
      ): Promise<EventRecord> => ({ ...existingEvent, ...data })
    ),
    update: jest.fn(
      async (
        _id: string,
        data: Parameters<EventRepository["update"]>[1]
      ): Promise<EventRecord> => ({ ...existingEvent, ...data })
    ),
    delete: jest.fn(async (_id: string): Promise<boolean> => true),
    addSeats: jest.fn(async (_id: string, quantity: number) => ({
      ...existingEvent,
      totalSeats: existingEvent.totalSeats + quantity,
      availableSeats: existingEvent.availableSeats + quantity
    })),
    listUpcoming: jest.fn(
      async (
        _filters: Parameters<EventRepository["listUpcoming"]>[0],
        _now: Date
      ): Promise<EventRecord[]> => [existingEvent]
    )
  };
}

describe("EventService", () => {
  it("creates events with all seats initially available", async () => {
    const repository = createRepository();
    const service = new EventService(repository);

    await service.create(eventInput);

    expect(repository.create).toHaveBeenCalledWith(
      expect.objectContaining({
        ...eventInput,
        availableSeats: eventInput.totalSeats
      })
    );
  });

  it("rejects duplicate event codes", async () => {
    const repository = createRepository();
    repository.findByCode.mockResolvedValue(existingEvent);
    const service = new EventService(repository);

    await expect(service.create(eventInput)).rejects.toBeInstanceOf(
      EventConflictError
    );
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("preserves already-booked seats when changing total seats", async () => {
    const repository = createRepository();
    const service = new EventService(repository);

    await service.update(existingEvent.id, { totalSeats: 90 });

    expect(repository.update).toHaveBeenCalledWith(
      existingEvent.id,
      expect.objectContaining({ totalSeats: 90, availableSeats: 60 })
    );
  });

  it("prevents reducing total seats below the number already booked", async () => {
    const repository = createRepository();
    const service = new EventService(repository);

    await expect(
      service.update(existingEvent.id, { totalSeats: 29 })
    ).rejects.toBeInstanceOf(EventConflictError);
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("adds seats atomically to total and available counts", async () => {
    const repository = createRepository();
    const service = new EventService(repository);

    const result = await service.addSeats(existingEvent.id, 12);

    expect(repository.addSeats).toHaveBeenCalledWith(existingEvent.id, 12);
    expect(result).toMatchObject({ totalSeats: 112, availableSeats: 82 });
  });

  it.each([0, -1, 1.5])("rejects invalid seat additions: %s", async (count) => {
    const repository = createRepository();
    const service = new EventService(repository);

    await expect(service.addSeats(existingEvent.id, count)).rejects.toThrow();
    expect(repository.addSeats).not.toHaveBeenCalled();
  });

  it("rejects seat additions that exceed the database seat-count limit", async () => {
    const repository = createRepository();
    const service = new EventService(repository);

    await expect(
      service.addSeats(existingEvent.id, 2_147_483_647)
    ).rejects.toThrow();
    expect(repository.addSeats).not.toHaveBeenCalled();
  });

  it("returns not-found for missing events", async () => {
    const repository = createRepository();
    repository.findById.mockResolvedValue(null);
    const service = new EventService(repository);

    await expect(
      service.update("missing", { title: "Missing Event" })
    ).rejects.toBeInstanceOf(EventNotFoundError);
  });

  it("rejects deletion when bookings reference the event", async () => {
    const repository = createRepository();
    repository.delete.mockRejectedValue({ code: "P2003" });
    const service = new EventService(repository);

    await expect(service.delete(existingEvent.id)).rejects.toBeInstanceOf(
      EventConflictError
    );
  });
});
