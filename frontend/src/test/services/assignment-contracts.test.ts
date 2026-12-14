import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addEventSeats,
  listEvents,
  updateEvent
} from "../../services/events.service";
import {
  createBooking,
  listMyBookings
} from "../../services/bookings.service";

const apiMock = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  put: vi.fn()
}));

vi.mock("../../services/api", () => ({
  api: apiMock
}));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("Incubyte assignment API contracts", () => {
  it("searches events through the search endpoint with a date range", async () => {
    apiMock.get.mockResolvedValueOnce({ data: { data: { events: [] } } });

    await listEvents({
      startDate: "2032-06-18",
      endDate: "2032-06-20"
    });

    expect(apiMock.get).toHaveBeenCalledWith("/events/search", {
      params: {
        startDate: "2032-06-18",
        endDate: "2032-06-20"
      },
      signal: undefined
    });
  });

  it("updates events with PUT", async () => {
    apiMock.put.mockResolvedValueOnce({ data: { data: { event: {} } } });

    await updateEvent("event-id", { title: "Updated" });

    expect(apiMock.put).toHaveBeenCalledWith("/events/event-id", {
      title: "Updated"
    });
  });

  it("books tickets through the event route using the assignment field", async () => {
    apiMock.post.mockResolvedValueOnce({ data: { data: { booking: {} } } });

    await createBooking("event-id", 2);

    expect(apiMock.post).toHaveBeenCalledWith("/events/event-id/book", {
      tickets: 2
    });
  });

  it("lists the current user's bookings through /me", async () => {
    apiMock.get.mockResolvedValueOnce({ data: { data: { bookings: [] } } });

    await listMyBookings();

    expect(apiMock.get).toHaveBeenCalledWith("/bookings/me");
  });

  it("adds seats using the assignment route and field", async () => {
    apiMock.post.mockResolvedValueOnce({ data: { data: { event: {} } } });

    await addEventSeats("event-id", 50);

    expect(apiMock.post).toHaveBeenCalledWith(
      "/events/event-id/add-seats",
      { seats: 50 }
    );
  });
});
