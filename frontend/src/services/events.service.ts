import { api, isMissingApiRoute } from "./api";
import type { CreateEventInput, Event, EventFilters } from "../types/api";

interface EventsResponse {
  data: { events: Event[] };
}

export interface AdminEventHistoryQuery extends EventFilters {
  page: number;
  limit: number;
  timeframe: "all" | "upcoming" | "past";
}

export interface EventHistoryPagination {
  currentPage: number;
  pageSize: number;
  totalEvents: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface AdminEventHistoryPage {
  events: Event[];
  pagination: EventHistoryPagination;
}

interface AdminEventsResponse {
  data: AdminEventHistoryPage;
}

interface EventResponse {
  data: { event: Event };
}

export async function listEvents(
  filters: EventFilters = {},
  options?: { signal?: AbortSignal }
): Promise<Event[]> {
  try {
    const response = await api.get<EventsResponse>("/events/search", {
      params: filters,
      signal: options?.signal
    });
    return response.data.data.events;
  } catch (error) {
    if (!isMissingApiRoute(error)) throw error;

    const { startDate, endDate, ...legacyFilters } = filters;
    const response = await api.get<EventsResponse>("/events", {
      params: legacyFilters,
      signal: options?.signal
    });
    return response.data.data.events.filter((event) => {
      const eventDate = new Date(event.startsAt).toISOString().slice(0, 10);
      return (
        (!filters.date || eventDate === filters.date) &&
        (!startDate || eventDate >= startDate) &&
        (!endDate || eventDate <= endDate)
      );
    });
  }
}

export async function listAdminEvents(
  query: AdminEventHistoryQuery,
  options?: { signal?: AbortSignal }
): Promise<AdminEventHistoryPage> {
  const response = await api.get<AdminEventsResponse>("/events/admin/history", {
    params: query,
    signal: options?.signal
  });
  return response.data.data;
}

export async function getAdminEvent(
  id: string,
  options?: { signal?: AbortSignal }
): Promise<Event> {
  const response = await api.get<EventResponse>(`/events/admin/${id}`, {
    signal: options?.signal
  });
  return response.data.data.event;
}

export async function createEvent(input: CreateEventInput): Promise<Event> {
  const response = await api.post<EventResponse>("/events", input);
  return response.data.data.event;
}

export async function updateEvent(
  id: string,
  input: Partial<CreateEventInput>
): Promise<Event> {
  try {
    const response = await api.put<EventResponse>(`/events/${id}`, input);
    return response.data.data.event;
  } catch (error) {
    if (!isMissingApiRoute(error)) throw error;
    const response = await api.patch<EventResponse>(`/events/${id}`, input);
    return response.data.data.event;
  }
}

export async function deleteEvent(id: string): Promise<void> {
  await api.delete(`/events/${id}`);
}

export async function addEventSeats(
  id: string,
  quantity: number
): Promise<Event> {
  try {
    const response = await api.post<EventResponse>(`/events/${id}/add-seats`, {
      seats: quantity
    });
    return response.data.data.event;
  } catch (error) {
    if (!isMissingApiRoute(error)) throw error;
    const response = await api.post<EventResponse>(`/events/${id}/seats`, {
      quantity
    });
    return response.data.data.event;
  }
}
