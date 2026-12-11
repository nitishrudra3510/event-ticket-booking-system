import { api } from "./api";
import type { CreateEventInput, Event, EventFilters } from "../types/api";

interface EventsResponse {
  data: { events: Event[] };
}

interface EventResponse {
  data: { event: Event };
}

export async function listEvents(filters: EventFilters = {}): Promise<Event[]> {
  const response = await api.get<EventsResponse>("/events", {
    params: filters
  });
  return response.data.data.events;
}

export async function createEvent(input: CreateEventInput): Promise<Event> {
  const response = await api.post<EventResponse>("/events", input);
  return response.data.data.event;
}

export async function updateEvent(
  id: string,
  input: Partial<CreateEventInput>
): Promise<Event> {
  const response = await api.patch<EventResponse>(`/events/${id}`, input);
  return response.data.data.event;
}

export async function deleteEvent(id: string): Promise<void> {
  await api.delete(`/events/${id}`);
}

export async function addEventSeats(
  id: string,
  quantity: number
): Promise<Event> {
  const response = await api.post<EventResponse>(`/events/${id}/seats`, {
    quantity
  });
  return response.data.data.event;
}
