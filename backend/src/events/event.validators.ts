import type { ValidationResult } from "../auth/auth.validators";
import {
  MAX_SEAT_COUNT,
  type CreateEventInput,
  type EventHistoryQuery,
  type EventSearchFilters,
  type UpdateEventInput
} from "./event.types";

export const DEFAULT_EVENT_HISTORY_PAGE_SIZE = 10;
export const MAX_EVENT_HISTORY_PAGE_SIZE = 50;

const allowedEventFields = new Set([
  "code",
  "title",
  "category",
  "description",
  "venue",
  "startsAt",
  "endsAt",
  "ticketPrice",
  "totalSeats"
]);
const allowedQueryFields = new Set([
  "name",
  "venue",
  "category",
  "date",
  "startDate",
  "endDate",
  "minPrice",
  "maxPrice"
]);
const allowedHistoryQueryFields = new Set([
  ...allowedQueryFields,
  "page",
  "limit",
  "timeframe"
]);
const maxTicketPrice = 99_999_999.99;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnlyFields(
  input: Record<string, unknown>,
  allowedFields: Set<string>
): boolean {
  return Object.keys(input).every((key) => allowedFields.has(key));
}

function normalizeRequiredString(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const normalized = value.trim();
  return normalized.length > 0 ? normalized : null;
}

function isValidDateTime(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const match =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(?:Z|[+-](?:0\d|1\d|2[0-3]):[0-5]\d)$/.exec(
      value
    );
  if (!match) {
    return false;
  }

  const [, yearText, monthText, dayText, hourText, minuteText, secondText] =
    match;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText ?? "0");
  const daysInMonth =
    month >= 1 && month <= 12
      ? new Date(Date.UTC(year, month, 0)).getUTCDate()
      : 0;

  return (
    day >= 1 &&
    day <= daysInMonth &&
    hour <= 23 &&
    minute <= 59 &&
    second <= 59 &&
    Number.isFinite(Date.parse(value))
  );
}

function isValidPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= maxTicketPrice &&
    Math.abs(value * 100 - Math.round(value * 100)) < 0.000001
  );
}

function parseQueryPrice(value: unknown): number | null {
  if (typeof value === "number") {
    return isValidPrice(value) ? value : null;
  }
  if (
    typeof value !== "string" ||
    !/^\d+(?:\.\d{1,2})?$/.test(value.trim())
  ) {
    return null;
  }

  const parsed = Number(value);
  return isValidPrice(parsed) ? parsed : null;
}

function parsePositiveIntegerQuery(
  value: unknown,
  defaultValue: number
): number | null {
  if (value === undefined) {
    return defaultValue;
  }
  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    return null;
  }

  const parsed = Number(value);
  return Number.isSafeInteger(parsed) ? parsed : null;
}

function isValidCalendarDate(value: unknown): value is string {
  if (typeof value !== "string") {
    return false;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) {
    return false;
  }

  const [, year, month, day] = match;
  const parsed = new Date(
    Date.UTC(Number(year), Number(month) - 1, Number(day))
  );

  return (
    parsed.getUTCFullYear() === Number(year) &&
    parsed.getUTCMonth() === Number(month) - 1 &&
    parsed.getUTCDate() === Number(day)
  );
}

function isValidSeatCount(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= MAX_SEAT_COUNT
  );
}

function parseOptionalDescription(
  input: Record<string, unknown>
): string | null | undefined {
  if (!Object.hasOwn(input, "description")) {
    return undefined;
  }

  return typeof input.description === "string" || input.description === null
    ? input.description
    : undefined;
}

export function validateCreateEventInput(
  input: unknown
): ValidationResult<CreateEventInput> {
  if (!isRecord(input) || !hasOnlyFields(input, allowedEventFields)) {
    return { valid: false };
  }

  const code = normalizeRequiredString(input.code);
  const title = normalizeRequiredString(input.title);
  const category = normalizeRequiredString(input.category);
  const venue = normalizeRequiredString(input.venue);
  const description = Object.hasOwn(input, "description")
    ? parseOptionalDescription(input)
    : null;
  const ticketPrice = input.ticketPrice;
  const totalSeats = input.totalSeats;

  if (
    !code ||
    !title ||
    !category ||
    !venue ||
    !isValidDateTime(input.startsAt) ||
    (input.endsAt !== undefined &&
      input.endsAt !== null &&
      !isValidDateTime(input.endsAt)) ||
    !isValidPrice(ticketPrice) ||
    !isValidSeatCount(totalSeats) ||
    description === undefined
  ) {
    return { valid: false };
  }

  const startsAt = new Date(input.startsAt);
  const endsAt =
    input.endsAt === undefined || input.endsAt === null
      ? null
      : new Date(input.endsAt);
  if (endsAt && endsAt <= startsAt) {
    return { valid: false };
  }

  return {
    valid: true,
    value: {
      code: code.toUpperCase(),
      title,
      category,
      description,
      venue,
      startsAt,
      endsAt,
      ticketPrice,
      totalSeats
    }
  };
}

export function validateUpdateEventInput(
  input: unknown
): ValidationResult<UpdateEventInput> {
  if (
    !isRecord(input) ||
    !hasOnlyFields(input, allowedEventFields) ||
    Object.keys(input).length === 0
  ) {
    return { valid: false };
  }

  const value: UpdateEventInput = {};

  if (Object.hasOwn(input, "code")) {
    const code = normalizeRequiredString(input.code);
    if (!code) return { valid: false };
    value.code = code.toUpperCase();
  }
  if (Object.hasOwn(input, "title")) {
    const title = normalizeRequiredString(input.title);
    if (!title) return { valid: false };
    value.title = title;
  }
  if (Object.hasOwn(input, "category")) {
    const category = normalizeRequiredString(input.category);
    if (!category) return { valid: false };
    value.category = category;
  }
  if (Object.hasOwn(input, "venue")) {
    const venue = normalizeRequiredString(input.venue);
    if (!venue) return { valid: false };
    value.venue = venue;
  }
  if (Object.hasOwn(input, "description")) {
    const description = parseOptionalDescription(input);
    if (description === undefined) return { valid: false };
    value.description = description;
  }
  if (Object.hasOwn(input, "startsAt")) {
    if (!isValidDateTime(input.startsAt)) return { valid: false };
    value.startsAt = new Date(input.startsAt);
  }
  if (Object.hasOwn(input, "endsAt")) {
    if (input.endsAt === null) {
      value.endsAt = null;
    } else {
      if (!isValidDateTime(input.endsAt)) return { valid: false };
      value.endsAt = new Date(input.endsAt);
    }
  }
  if (Object.hasOwn(input, "ticketPrice")) {
    if (!isValidPrice(input.ticketPrice)) return { valid: false };
    value.ticketPrice = input.ticketPrice;
  }
  if (Object.hasOwn(input, "totalSeats")) {
    if (!isValidSeatCount(input.totalSeats)) return { valid: false };
    value.totalSeats = input.totalSeats;
  }

  if (value.startsAt && value.endsAt && value.endsAt <= value.startsAt) {
    return { valid: false };
  }

  return { valid: true, value };
}

export function validateSeatAddition(
  input: unknown
): ValidationResult<{ quantity: number }> {
  if (
    !isRecord(input) ||
    Object.keys(input).length !== 1 ||
    !Object.hasOwn(input, "quantity") ||
    !isValidSeatCount(input.quantity)
  ) {
    return { valid: false };
  }

  return { valid: true, value: { quantity: input.quantity } };
}

export function validateEventQuery(
  input: unknown
): ValidationResult<EventSearchFilters> {
  if (!isRecord(input) || !hasOnlyFields(input, allowedQueryFields)) {
    return { valid: false };
  }

  const filters: EventSearchFilters = {};

  for (const key of ["name", "venue", "category"] as const) {
    if (!Object.hasOwn(input, key)) continue;
    const value = normalizeRequiredString(input[key]);
    if (!value) return { valid: false };
    filters[key] = value;
  }

  if (Object.hasOwn(input, "date")) {
    if (!isValidCalendarDate(input.date)) return { valid: false };
    if (Object.hasOwn(input, "startDate") || Object.hasOwn(input, "endDate")) {
      return { valid: false };
    }
    filters.date = input.date;
  }

  for (const key of ["startDate", "endDate"] as const) {
    if (!Object.hasOwn(input, key)) continue;
    if (!isValidCalendarDate(input[key])) return { valid: false };
    filters[key] = input[key];
  }

  if (
    filters.startDate !== undefined &&
    filters.endDate !== undefined &&
    filters.startDate > filters.endDate
  ) {
    return { valid: false };
  }

  for (const key of ["minPrice", "maxPrice"] as const) {
    if (!Object.hasOwn(input, key)) continue;
    const value = parseQueryPrice(input[key]);
    if (value === null) return { valid: false };
    filters[key] = value;
  }

  if (
    filters.minPrice !== undefined &&
    filters.maxPrice !== undefined &&
    filters.minPrice > filters.maxPrice
  ) {
    return { valid: false };
  }

  return { valid: true, value: filters };
}

export function validateEventHistoryQuery(
  input: unknown
): ValidationResult<EventHistoryQuery> {
  if (!isRecord(input) || !hasOnlyFields(input, allowedHistoryQueryFields)) {
    return { valid: false };
  }

  const { page: rawPage, limit: rawLimit, timeframe: rawTimeframe, ...rawFilters } =
    input;
  const filters = validateEventQuery(rawFilters);
  const page = parsePositiveIntegerQuery(rawPage, 1);
  const pageSize = parsePositiveIntegerQuery(
    rawLimit,
    DEFAULT_EVENT_HISTORY_PAGE_SIZE
  );
  const timeframe =
    rawTimeframe === undefined ? "all" : rawTimeframe;

  if (
    !filters.valid ||
    page === null ||
    pageSize === null ||
    pageSize > MAX_EVENT_HISTORY_PAGE_SIZE ||
    !Number.isSafeInteger((page - 1) * pageSize) ||
    (timeframe !== "all" &&
      timeframe !== "upcoming" &&
      timeframe !== "past")
  ) {
    return { valid: false };
  }

  return {
    valid: true,
    value: {
      filters: filters.value,
      page,
      pageSize,
      timeframe
    }
  };
}
