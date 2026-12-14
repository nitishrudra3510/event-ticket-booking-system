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
  put: vi.fn(),
  patch: vi.fn()
}));

vi.mock("../../services/api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../services/api")>();
  return { ...actual, api: apiMock };
});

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

  it("falls back to the legacy event list when search is not deployed yet", async () => {
    apiMock.get
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 404 }
      })
      .mockResolvedValueOnce({
        data: {
          data: {
            events: [
              { id: "inside", startsAt: "2032-06-19T10:00:00.000Z" },
              { id: "before", startsAt: "2032-06-17T10:00:00.000Z" },
              { id: "after", startsAt: "2032-06-21T10:00:00.000Z" }
            ]
          }
        }
      });

    const events = await listEvents({
      date: "2032-06-19",
      startDate: "2032-06-18",
      endDate: "2032-06-20"
    });

    expect(apiMock.get).toHaveBeenNthCalledWith(1, "/events/search", {
      params: {
        date: "2032-06-19",
        startDate: "2032-06-18",
        endDate: "2032-06-20"
      },
      signal: undefined
    });
    expect(apiMock.get).toHaveBeenNthCalledWith(2, "/events", {
      params: { date: "2032-06-19" },
      signal: undefined
    });
    expect(events.map((event) => event.id)).toEqual(["inside"]);
  });

  it("does not use legacy routes for non-404 API errors", async () => {
    apiMock.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 500 }
    });

    await expect(listEvents()).rejects.toMatchObject({
      response: { status: 500 }
    });
    expect(apiMock.get).toHaveBeenCalledTimes(1);
  });

  it("does not treat a structured resource 404 as a missing API route", async () => {
    apiMock.get.mockRejectedValueOnce({
      isAxiosError: true,
      response: {
        status: 404,
        data: {
          error: {
            code: "EVENT_NOT_FOUND",
            message: "Event was not found"
          }
        }
      }
    });

    await expect(listEvents()).rejects.toMatchObject({
      response: { status: 404 }
    });
    expect(apiMock.get).toHaveBeenCalledTimes(1);
  });

  it("updates events with PUT", async () => {
    apiMock.put.mockResolvedValueOnce({ data: { data: { event: {} } } });

    await updateEvent("event-id", { title: "Updated" });

    expect(apiMock.put).toHaveBeenCalledWith("/events/event-id", {
      title: "Updated"
    });
  });

  it("falls back to PATCH for an older event API", async () => {
    apiMock.put.mockRejectedValueOnce({
      isAxiosError: true,
      response: { status: 404 }
    });
    apiMock.patch.mockResolvedValueOnce({ data: { data: { event: {} } } });

    await updateEvent("event-id", { title: "Updated" });

    expect(apiMock.put).toHaveBeenCalledWith("/events/event-id", {
      title: "Updated"
    });
    expect(apiMock.patch).toHaveBeenCalledWith("/events/event-id", {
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

  it("falls back to the legacy booking contract when the assignment route is absent", async () => {
    apiMock.post
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 404 }
      })
      .mockResolvedValueOnce({ data: { data: { booking: {} } } });

    await createBooking("event-id", 2);

    expect(apiMock.post).toHaveBeenNthCalledWith(
      1,
      "/events/event-id/book",
      { tickets: 2 }
    );
    expect(apiMock.post).toHaveBeenNthCalledWith(2, "/bookings", {
      eventId: "event-id",
      quantity: 2
    });
  });

  it("lists the current user's bookings through /me", async () => {
    apiMock.get.mockResolvedValueOnce({ data: { data: { bookings: [] } } });

    await listMyBookings();

    expect(apiMock.get).toHaveBeenCalledWith("/bookings/me");
  });

  it("falls back to the legacy booking history route when needed", async () => {
    apiMock.get
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 404 }
      })
      .mockResolvedValueOnce({ data: { data: { bookings: [] } } });

    await listMyBookings();

    expect(apiMock.get).toHaveBeenNthCalledWith(1, "/bookings/me");
    expect(apiMock.get).toHaveBeenNthCalledWith(2, "/bookings");
  });

  it("adds seats using the assignment route and field", async () => {
    apiMock.post.mockResolvedValueOnce({ data: { data: { event: {} } } });

    await addEventSeats("event-id", 50);

    expect(apiMock.post).toHaveBeenCalledWith(
      "/events/event-id/add-seats",
      { seats: 50 }
    );
  });

  it("falls back to the legacy seat-add route and field", async () => {
    apiMock.post
      .mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 404 }
      })
      .mockResolvedValueOnce({ data: { data: { event: {} } } });

    await addEventSeats("event-id", 50);

    expect(apiMock.post).toHaveBeenNthCalledWith(
      1,
      "/events/event-id/add-seats",
      { seats: 50 }
    );
    expect(apiMock.post).toHaveBeenNthCalledWith(2, "/events/event-id/seats", {
      quantity: 50
    });
  });
});
