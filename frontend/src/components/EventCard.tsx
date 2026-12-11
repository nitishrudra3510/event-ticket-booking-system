import { ArrowUpRight, MapPin, Ticket } from "lucide-react";
import { Link } from "react-router-dom";
import type { Event } from "../types/api";

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(value));
}

export function formatAmount(value: number): string {
  return new Intl.NumberFormat(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

export function EventCard({ event }: { event: Event }) {
  const soldOut = event.availableSeats === 0;

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-lg">
      <div className="relative flex min-h-40 flex-col justify-between overflow-hidden bg-slate-950 p-5 text-white">
        <div className="absolute -right-8 -top-14 h-44 w-44 rounded-full border-[24px] border-orange-400/20" />
        <div className="relative flex items-center justify-between">
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-orange-200">
            {event.category}
          </span>
          <span className="text-xs font-medium text-slate-300">{event.code}</span>
        </div>
        <div className="relative">
          <p className="text-xs font-medium text-slate-300">{formatDate(event.startsAt)}</p>
          <h2 className="mt-2 line-clamp-2 text-2xl font-bold leading-tight">
            {event.title}
          </h2>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <p className="flex items-center gap-2 text-sm text-slate-600">
          <MapPin aria-hidden="true" className="h-4 w-4 shrink-0 text-orange-500" />
          <span className="truncate">{event.venue}</span>
        </p>
        {event.description ? (
          <p className="mt-3 line-clamp-2 text-sm leading-6 text-slate-500">
            {event.description}
          </p>
        ) : null}

        <div className="mt-auto flex items-end justify-between gap-3 pt-6">
          <div>
            <p className="text-xs text-slate-500">From</p>
            <p className="mt-0.5 text-lg font-bold text-slate-950">
              {formatAmount(event.ticketPrice)}
              <span className="ml-1 text-xs font-medium text-slate-500">/ ticket</span>
            </p>
          </div>
          <div className="text-right">
            <p className={`flex items-center justify-end gap-1 text-xs font-semibold ${soldOut ? "text-rose-700" : "text-slate-500"}`}>
              <Ticket aria-hidden="true" className="h-3.5 w-3.5" />
              {soldOut ? "Sold out" : `${event.availableSeats} left`}
            </p>
            <Link
              to={`/events/${event.id}`}
              className="mt-2 inline-flex items-center gap-1 text-sm font-bold text-orange-600 hover:text-orange-700"
            >
              Event details
              <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </article>
  );
}
