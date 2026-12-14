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
  startDate?: string;
  endDate?: string;
  minPrice?: number;
  maxPrice?: number;
}

export type EventHistoryTimeframe = "all" | "upcoming" | "past";

export interface EventHistoryQuery {
  filters: EventSearchFilters;
  page: number;
  pageSize: number;
  timeframe: EventHistoryTimeframe;
}

export interface EventHistoryPagination {
  currentPage: number;
  pageSize: number;
  totalEvents: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface EventHistoryPage {
  events: EventRecord[];
  pagination: EventHistoryPagination;
}

export interface EventHistoryRepositoryResult {
  events: EventRecord[];
  totalEvents: number;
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
    event: UpdateEventInput
  ): Promise<EventRecord>;
  delete(id: string): Promise<boolean>;
  addSeats(id: string, quantity: number): Promise<EventRecord | null>;
  listAll(query: EventHistoryQuery): Promise<EventHistoryRepositoryResult>;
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

export interface EventHistoryServiceContract {
  findById(id: string): Promise<EventRecord | null>;
  listAll(query: EventHistoryQuery): Promise<EventHistoryPage>;
}
