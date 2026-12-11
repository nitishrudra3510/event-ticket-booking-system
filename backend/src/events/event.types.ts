export const MAX_SEAT_COUNT = 2_147_483_647;

export interface CreateEventInput {
  code: string;
  title: string;
  category: string;
  description: string | null;
  venue: string;
  startsAt: Date;
  endsAt: Date | null;
  ticketPrice: number;
  totalSeats: number;
}

export type UpdateEventInput = Partial<CreateEventInput>;

export interface EventSearchFilters {
  name?: string;
  venue?: string;
  category?: string;
  date?: string;
  minPrice?: number;
  maxPrice?: number;
}

export interface EventRecord extends CreateEventInput {
  id: string;
  availableSeats: number;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventRepository {
  findByCode(code: string): Promise<EventRecord | null>;
  findById(id: string): Promise<EventRecord | null>;
  create(
    event: CreateEventInput & { availableSeats: number }
  ): Promise<EventRecord>;
  update(
    id: string,
    event: UpdateEventInput & { availableSeats?: number }
  ): Promise<EventRecord>;
  delete(id: string): Promise<boolean>;
  addSeats(id: string, quantity: number): Promise<EventRecord | null>;
  listUpcoming(
    filters: EventSearchFilters,
    now: Date
  ): Promise<EventRecord[]>;
}

export interface EventServiceContract {
  create(input: CreateEventInput): Promise<EventRecord>;
  update(
    id: string,
    input: UpdateEventInput
  ): Promise<EventRecord | null>;
  delete(id: string): Promise<boolean>;
  addSeats(id: string, quantity: number): Promise<EventRecord | null>;
  listUpcoming(filters: EventSearchFilters): Promise<EventRecord[]>;
}
