import { useState, type FormEvent } from "react";
import { Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { EmptyState, ErrorState, LoadingState } from "../components/Feedback";
import { EventCard } from "../components/EventCard";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/FormField";
import { useEvents } from "../hooks/useEvents";
import type { EventFilters } from "../types/api";

const emptyFilters: EventFilters = {};

export function EventsPage() {
  const [filters, setFilters] = useState<EventFilters>(emptyFilters);
  const [draft, setDraft] = useState({
    name: "",
    venue: "",
    category: "",
    startDate: "",
    endDate: "",
    minPrice: "",
    maxPrice: ""
  });
  const { events, isLoading, error } = useEvents(filters);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const next: EventFilters = {};
    if (draft.name.trim()) next.name = draft.name.trim();
    if (draft.venue.trim()) next.venue = draft.venue.trim();
    if (draft.category.trim()) next.category = draft.category.trim();
    if (draft.startDate) next.startDate = draft.startDate;
    if (draft.endDate) next.endDate = draft.endDate;
    if (draft.minPrice !== "") next.minPrice = Number(draft.minPrice);
    if (draft.maxPrice !== "") next.maxPrice = Number(draft.maxPrice);
    setFilters(next);
  }

  function clearSearch() {
    setDraft({
      name: "",
      venue: "",
      category: "",
      startDate: "",
      endDate: "",
      minPrice: "",
      maxPrice: ""
    });
    setFilters(emptyFilters);
  }

  return (
    <div className="space-y-9">
      <section className="relative overflow-hidden rounded-[2rem] bg-slate-950 px-6 py-10 text-white sm:px-10 sm:py-14">
        <div className="absolute -right-20 -top-32 h-96 w-96 rounded-full border-[52px] border-orange-400/10" />
        <div className="relative max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-widest text-orange-200">
            <Sparkles aria-hidden="true" className="h-4 w-4" />
            Find your next favorite
          </p>
          <h1 className="mt-5 text-4xl font-black leading-tight tracking-tight sm:text-6xl">
            Good things are
            <span className="block text-orange-400">happening.</span>
          </h1>
          <p className="mt-4 max-w-xl text-base leading-7 text-slate-300 sm:text-lg">
            Find live music, local gatherings, and nights worth remembering.
            Pick a date and make a plan.
          </p>
        </div>
        <div className="absolute bottom-8 right-10 hidden rotate-6 rounded-2xl border border-white/15 bg-white/5 p-4 text-center sm:block">
          <p className="text-xs font-bold uppercase tracking-widest text-slate-300">Your seat</p>
          <p className="mt-1 text-2xl font-black text-orange-300">awaits</p>
        </div>
      </section>

      <section aria-labelledby="event-search-title" className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="mb-5 flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-50 text-orange-700">
            <SlidersHorizontal aria-hidden="true" className="h-5 w-5" />
          </span>
          <div>
            <h2 id="event-search-title" className="font-bold text-slate-950">Find the right event</h2>
            <p className="text-xs text-slate-500">Search by name, venue, category, date range, or price</p>
          </div>
        </div>
        <form onSubmit={search} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <TextField
            id="search-name"
            label="Event name"
            placeholder="Try live music"
            value={draft.name}
            onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          />
          <TextField
            id="search-venue"
            label="Venue"
            placeholder="Neighborhood or venue"
            value={draft.venue}
            onChange={(event) => setDraft({ ...draft, venue: event.target.value })}
          />
          <TextField
            id="search-category"
            label="Category"
            placeholder="Music, food, arts..."
            value={draft.category}
            onChange={(event) => setDraft({ ...draft, category: event.target.value })}
          />
          <TextField
            id="search-start-date"
            label="From date"
            type="date"
            value={draft.startDate}
            onChange={(event) => setDraft({ ...draft, startDate: event.target.value })}
          />
          <TextField
            id="search-end-date"
            label="To date"
            type="date"
            value={draft.endDate}
            onChange={(event) => setDraft({ ...draft, endDate: event.target.value })}
          />
          <TextField
            id="min-price"
            label="Minimum price"
            type="number"
            min="0"
            step="0.01"
            placeholder="0.00"
            value={draft.minPrice}
            onChange={(event) => setDraft({ ...draft, minPrice: event.target.value })}
          />
          <TextField
            id="max-price"
            label="Maximum price"
            type="number"
            min="0"
            step="0.01"
            placeholder="Any"
            value={draft.maxPrice}
            onChange={(event) => setDraft({ ...draft, maxPrice: event.target.value })}
          />
          <div className="flex flex-wrap gap-3 sm:col-span-2 lg:col-span-3">
            <Button type="submit" icon={<Search aria-hidden="true" className="h-4 w-4" />}>
              Search events
            </Button>
            <Button type="button" variant="secondary" onClick={clearSearch}>
              Clear filters
            </Button>
          </div>
        </form>
      </section>

      <section aria-labelledby="upcoming-title">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-sm font-bold uppercase tracking-wider text-orange-600">The calendar</p>
            <h2 id="upcoming-title" className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">
              Upcoming events
            </h2>
          </div>
          {!isLoading && !error ? (
            <p className="text-sm text-slate-500">{events.length} {events.length === 1 ? "event" : "events"}</p>
          ) : null}
        </div>

        {isLoading ? <LoadingState label="Finding events..." /> : null}
        {error ? <ErrorState message={error} /> : null}
        {!isLoading && !error && events.length === 0 ? (
          <EmptyState
            title="No events found"
            description="Try widening your search or clearing the filters to see all upcoming events."
            action={
              <Button variant="secondary" type="button" onClick={clearSearch}>
                Clear filters
              </Button>
            }
          />
        ) : null}
        {!isLoading && !error && events.length > 0 ? (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {events.map((event) => <EventCard key={event.id} event={event} />)}
          </div>
        ) : null}
      </section>
    </div>
  );
}
