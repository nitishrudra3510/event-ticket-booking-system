import { useState } from "react";
import { CalendarPlus, Pencil, Plus, Trash2 } from "lucide-react";
import { useLocation } from "react-router-dom";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "../components/Feedback";
import { formatAmount, formatDate } from "../components/EventCard";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/FormField";
import { LinkButton } from "../components/ui/LinkButton";
import { useEvents } from "../hooks/useEvents";
import { getApiErrorMessage } from "../services/api";
import { addEventSeats, deleteEvent } from "../services/events.service";
import type { Event } from "../types/api";

const noFilters = {};

export function AdminDashboardPage() {
  const { events, isLoading, error, reload } = useEvents(noFilters);
  const location = useLocation();
  const routeNotice = (location.state as { notice?: string } | null)?.notice;
  const [deleteTarget, setDeleteTarget] = useState<Event | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(routeNotice ?? null);

  async function confirmDelete() {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteEvent(deleteTarget.id);
      setNotice(`${deleteTarget.title} was deleted.`);
      setDeleteTarget(null);
      reload();
    } catch (requestError) {
      setDeleteError(getApiErrorMessage(requestError, "The event could not be deleted."));
    } finally {
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-8">
      <header className="flex flex-col justify-between gap-5 rounded-[2rem] bg-slate-950 p-6 text-white sm:flex-row sm:items-end sm:p-9">
        <div>
          <p className="text-sm font-bold uppercase tracking-widest text-orange-300">Organizer tools</p>
          <h1 className="mt-2 text-3xl font-black sm:text-4xl">Event dashboard</h1>
          <p className="mt-2 max-w-xl text-sm leading-6 text-slate-300">
            Keep your listings up to date, manage inventory, and make room for more guests.
          </p>
        </div>
        <LinkButton to="/admin/events/new" icon={<CalendarPlus aria-hidden="true" className="h-4 w-4" />}>
          Create event
        </LinkButton>
      </header>

      <section>
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black">Upcoming events</h2>
            <p className="mt-1 text-sm text-slate-600">Manage events that are currently open to attendees.</p>
          </div>
          {!isLoading && !error ? (
            <span className="rounded-full bg-white px-3 py-1.5 text-sm font-bold text-slate-700 shadow-sm">
              {events.length} {events.length === 1 ? "event" : "events"}
            </span>
          ) : null}
        </div>
        {notice ? (
          <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            {notice}
          </p>
        ) : null}
        {deleteError ? <div className="mb-4"><ErrorState message={deleteError} /></div> : null}
        {isLoading ? <LoadingState label="Loading events..." /> : null}
        {error ? <ErrorState message={error} /> : null}
        {!isLoading && !error && events.length === 0 ? (
          <EmptyState
            title="No upcoming events yet"
            description="Create your first event to start welcoming attendees."
            action={<LinkButton to="/admin/events/new">Create an event</LinkButton>}
          />
        ) : null}
        {!isLoading && !error && events.length > 0 ? (
          <div className="space-y-4">
            {events.map((event) => (
              <AdminEventRow
                key={event.id}
                event={event}
                onDeleted={() => setDeleteTarget(event)}
                onSeatsAdded={() => {
                  setNotice(`Seats added to ${event.title}.`);
                  reload();
                }}
              />
            ))}
          </div>
        ) : null}
      </section>

      {deleteTarget ? (
        <ConfirmDialog
          title="Delete this event?"
          description={`Delete ${deleteTarget.title}? Existing bookings prevent deletion. This action cannot be undone.`}
          confirmLabel="Delete event"
          isDestructive
          isPending={isDeleting}
          error={deleteError}
          onCancel={() => {
            setDeleteTarget(null);
            setDeleteError(null);
          }}
          onConfirm={() => void confirmDelete()}
        />
      ) : null}
    </div>
  );
}

function AdminEventRow({
  event,
  onDeleted,
  onSeatsAdded
}: {
  event: Event;
  onDeleted: () => void;
  onSeatsAdded: () => void;
}) {
  const [quantity, setQuantity] = useState("");
  const [isAdding, setIsAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addSeats() {
    const parsed = Number(quantity);
    if (!Number.isSafeInteger(parsed) || parsed < 1) {
      setError("Enter a positive whole number of seats.");
      return;
    }
    setIsAdding(true);
    setError(null);
    try {
      await addEventSeats(event.id, parsed);
      setQuantity("");
      onSeatsAdded();
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "Seats could not be added."));
    } finally {
      setIsAdding(false);
    }
  }

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-bold uppercase tracking-wide text-orange-800">
              {event.category}
            </span>
            <span className="text-xs text-slate-500">{event.code}</span>
          </div>
          <h3 className="mt-2 text-xl font-bold">{event.title}</h3>
          <p className="mt-1 text-sm text-slate-600">{event.venue} · {formatDate(event.startsAt)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton to={`/admin/events/${event.id}/edit`} variant="secondary" icon={<Pencil aria-hidden="true" className="h-4 w-4" />}>
            Edit
          </LinkButton>
          <Button
            type="button"
            variant="ghost"
            aria-label={`Delete ${event.title}`}
            onClick={onDeleted}
            icon={<Trash2 aria-hidden="true" className="h-4 w-4 text-rose-600" />}
          />
        </div>
      </div>

      <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-[1fr_auto] sm:items-end">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
          <span><strong className="text-slate-950">{event.availableSeats}</strong> available of {event.totalSeats} seats</span>
          <span><strong className="text-slate-950">{formatAmount(event.ticketPrice)}</strong> per ticket</span>
        </div>
        <div className="flex items-end gap-2">
          <TextField
            id={`seats-${event.id}`}
            label="Add seats"
            type="number"
            min={1}
            step={1}
            value={quantity}
            onChange={(inputEvent) => setQuantity(inputEvent.target.value)}
            className="w-28"
          />
          <Button
            type="button"
            variant="secondary"
            disabled={isAdding}
            onClick={() => void addSeats()}
            icon={<Plus aria-hidden="true" className="h-4 w-4" />}
          >
            Add
          </Button>
        </div>
      </div>
      {error ? <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p> : null}
    </article>
  );
}
