import { useEffect, useState, type FormEvent } from "react";
import {
  CalendarPlus,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2
} from "lucide-react";
import { useLocation } from "react-router-dom";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "../components/Feedback";
import { formatAmount, formatDate } from "../components/EventCard";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/FormField";
import { LinkButton } from "../components/ui/LinkButton";
import { useAdminEventHistory } from "../hooks/useEvents";
import { getApiErrorMessage } from "../services/api";
import { addEventSeats, deleteEvent } from "../services/events.service";
import type { Event, EventFilters } from "../types/api";
import { getAdminAnalytics, type AnalyticsSummary } from "../services/analytics.service";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import {
  getAdminRefunds,
  reconcileRefund,
  refundPayment,
  type AdminRefundRequest
} from "../services/payments.service";

const emptyFilters: EventFilters = {};
const emptyDraft = {
  name: "",
  venue: "",
  category: "",
  startDate: "",
  endDate: "",
  minPrice: "",
  maxPrice: ""
};

export function AdminDashboardPage() {
  const location = useLocation();
  const routeNotice = (location.state as { notice?: string } | null)?.notice;
  const [selectedTab, setSelectedTab] = useState<"upcoming" | "past">("upcoming");
  const [filters, setFilters] = useState<EventFilters>(emptyFilters);
  const [draft, setDraft] = useState(emptyDraft);
  const { events, setPage, pagination, isLoading, error, reload } =
    useAdminEventHistory(filters, selectedTab);
  const [deleteTarget, setDeleteTarget] = useState<Event | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(routeNotice ?? null);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [refunds, setRefunds] = useState<AdminRefundRequest[]>([]);
  const [refundsError, setRefundsError] = useState<string | null>(null);
  const [refundTarget, setRefundTarget] = useState<AdminRefundRequest | null>(null);
  const [isRefunding, setIsRefunding] = useState(false);
  const [refundError, setRefundError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getAdminAnalytics()
      .then((summary) => {
        if (active) setAnalytics(summary);
      })
      .catch((requestError: unknown) => {
        if (active) {
          setAnalyticsError(
            getApiErrorMessage(requestError, "Analytics could not be loaded.")
          );
        }
      });
    void getAdminRefunds()
      .then((items) => {
        if (active) {
          setRefunds(items);
          setRefundsError(null);
        }
      })
      .catch((requestError: unknown) => {
        if (active) {
          setRefundsError(
            getApiErrorMessage(requestError, "Refund requests could not be loaded.")
          );
        }
      });
    return () => {
      active = false;
    };
  }, []);

  function selectTimeframe(timeframe: "upcoming" | "past") {
    setSelectedTab(timeframe);
  }

  function searchHistory(event: FormEvent<HTMLFormElement>) {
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

  function clearHistoryFilters() {
    setDraft(emptyDraft);
    setFilters(emptyFilters);
  }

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

  async function confirmRefund() {
    if (!refundTarget) return;
    setIsRefunding(true);
    setRefundError(null);
    try {
      const result = await refundPayment(refundTarget.paymentId);
      setNotice(
        result.status === "REFUNDED"
          ? `Refund completed for ${refundTarget.bookingReference}.`
          : `Refund submitted for ${refundTarget.bookingReference}; provider confirmation is pending.`
      );
      setRefundTarget(null);
      void getAdminRefunds()
        .then((items) => {
          setRefunds(items);
          setRefundsError(null);
        })
        .catch((requestError: unknown) => {
          setRefundsError(
            getApiErrorMessage(requestError, "Refund requests could not be refreshed.")
          );
        });
    } catch (requestError) {
      setRefundError(getApiErrorMessage(requestError, "The refund could not be processed."));
    } finally {
      setIsRefunding(false);
    }
  }

  async function reconcilePendingRefund(refund: AdminRefundRequest) {
    setRefundError(null);
    try {
      await reconcileRefund(refund.paymentId);
      setNotice(`Refund status reconciled for ${refund.bookingReference}.`);
      const items = await getAdminRefunds();
      setRefunds(items);
      setRefundsError(null);
    } catch (requestError) {
      setRefundError(
        getApiErrorMessage(requestError, "The refund status could not be reconciled.")
      );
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

      <section aria-labelledby="analytics-title" className="space-y-4">
        <div>
          <h2 id="analytics-title" className="text-2xl font-black">Analytics</h2>
          <p className="mt-1 text-sm text-slate-600">Verified database metrics and successful payment revenue.</p>
        </div>
        {analyticsError ? <ErrorState message={analyticsError} /> : null}
        {analytics ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
              {[
                ["Total bookings", analytics.totalBookings],
                ["Confirmed", analytics.confirmedBookings],
                ["Cancelled", analytics.cancelledBookings],
                ["Pending payments", analytics.pendingPayments],
                ["Refunds needing attention", analytics.refundsNeedingAttention],
                ["Revenue", formatAmount(analytics.totalSuccessfulPaymentRevenue)]
              ].map(([label, value]) => (
                <article key={String(label)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p>
                  <p className="mt-2 text-2xl font-black">{value}</p>
                </article>
              ))}
            </div>
            {analytics.eventPerformance.length > 0 ? (
              <div className="h-72 rounded-3xl border border-slate-200 bg-white p-5">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.eventPerformance}>
                    <XAxis dataKey="title" hide />
                    <YAxis allowDecimals={false} />
                    <Tooltip />
                    <Bar dataKey="bookings" fill="#ea580c" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <EmptyState title="No event performance data" description="Bookings will appear here once real events are booked." />
            )}
          </>
        ) : null}
      </section>

      {refundsError || refunds.length > 0 ? (
        <section aria-labelledby="refund-queue-title" className="space-y-4">
          <div>
            <h2 id="refund-queue-title" className="text-2xl font-black">Refund queue</h2>
            <p className="mt-1 text-sm text-slate-600">
              Review late payment captures and refunds awaiting provider confirmation.
            </p>
          </div>
          {refundsError ? <ErrorState message={refundsError} /> : null}
          <div className="space-y-3">
            {refunds.map((refund) => (
              <article
                key={refund.paymentId}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center"
              >
                <div>
                  <p className="font-bold text-slate-950">{refund.eventTitle}</p>
                  <p className="mt-1 text-sm text-slate-600">
                    Booking {refund.bookingReference} · {refund.quantity}{" "}
                    {refund.quantity === 1 ? "ticket" : "tickets"} ·{" "}
                    {formatAmount(refund.amount)}
                  </p>
                  <p className="mt-1 text-xs font-semibold text-amber-800">
                    {refund.status === "REFUND_REQUIRED"
                      ? "Refund required"
                      : "Refund awaiting provider confirmation"}
                  </p>
                </div>
                {refund.status === "REFUND_REQUIRED" ? (
                  <Button
                    type="button"
                    variant="danger"
                    onClick={() => {
                      setRefundError(null);
                      setRefundTarget(refund);
                    }}
                  >
                    Issue full refund
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={() => void reconcilePendingRefund(refund)}
                  >
                    Reconcile provider status
                  </Button>
                )}
              </article>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <div className="mb-5 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black">Event history</h2>
            <p className="mt-1 text-sm text-slate-600">Review and manage past and upcoming events.</p>
          </div>
          {!isLoading && !error && pagination ? (
            <span className="rounded-full bg-white px-3 py-1.5 text-sm font-bold text-slate-700 shadow-sm">
              {pagination.totalEvents} {selectedTab}{" "}
              {pagination.totalEvents === 1 ? "event" : "events"}
            </span>
          ) : null}
        </div>
        {notice ? (
          <p role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            {notice}
          </p>
        ) : null}
        {deleteError ? <div className="mb-4"><ErrorState message={deleteError} /></div> : null}
        <section
          aria-labelledby="history-search-title"
          className="mb-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="mb-5 flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-orange-50 text-orange-700">
              <SlidersHorizontal aria-hidden="true" className="h-5 w-5" />
            </span>
            <div>
              <h3 id="history-search-title" className="font-bold text-slate-950">
                Filter event history
              </h3>
              <p className="text-xs text-slate-500">
                Search by name, venue, category, date range, or ticket price
              </p>
            </div>
          </div>
          <form onSubmit={searchHistory} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <TextField
              id="history-name"
              label="Event name"
              value={draft.name}
              onChange={(event) => setDraft({ ...draft, name: event.target.value })}
            />
            <TextField
              id="history-venue"
              label="Venue"
              value={draft.venue}
              onChange={(event) => setDraft({ ...draft, venue: event.target.value })}
            />
            <TextField
              id="history-category"
              label="Category"
              value={draft.category}
              onChange={(event) => setDraft({ ...draft, category: event.target.value })}
            />
            <TextField
              id="history-start-date"
              label="From date"
              type="date"
              value={draft.startDate}
              onChange={(event) => setDraft({ ...draft, startDate: event.target.value })}
            />
            <TextField
              id="history-end-date"
              label="To date"
              type="date"
              value={draft.endDate}
              onChange={(event) => setDraft({ ...draft, endDate: event.target.value })}
            />
            <TextField
              id="history-min-price"
              label="Minimum price"
              type="number"
              min="0"
              step="0.01"
              value={draft.minPrice}
              onChange={(event) => setDraft({ ...draft, minPrice: event.target.value })}
            />
            <TextField
              id="history-max-price"
              label="Maximum price"
              type="number"
              min="0"
              step="0.01"
              value={draft.maxPrice}
              onChange={(event) => setDraft({ ...draft, maxPrice: event.target.value })}
            />
            <div className="flex flex-wrap gap-3 sm:col-span-2 lg:col-span-3">
              <Button type="submit" icon={<Search aria-hidden="true" className="h-4 w-4" />}>
                Search history
              </Button>
              <Button type="button" variant="secondary" onClick={clearHistoryFilters}>
                Clear filters
              </Button>
            </div>
          </form>
        </section>
        {isLoading ? <LoadingState label="Loading events..." /> : null}
        {error ? <ErrorState message={error} /> : null}
        <div
          role="tablist"
          aria-label="Event history"
          className="mb-5 flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedTab === "upcoming"}
            onClick={() => selectTimeframe("upcoming")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              selectedTab === "upcoming"
                ? "bg-slate-950 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            Upcoming
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={selectedTab === "past"}
            onClick={() => selectTimeframe("past")}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              selectedTab === "past"
                ? "bg-slate-950 text-white"
                : "bg-white text-slate-600 hover:bg-slate-100"
            }`}
          >
            Past
          </button>
        </div>
        <section
          role="tabpanel"
          aria-label={selectedTab === "upcoming" ? "Upcoming events" : "Past events"}
        >
          {!isLoading && !error && events.length === 0 ? (
            <EmptyState
              title={
                pagination && pagination.totalEvents > 0
                  ? "No events on this page"
                  : Object.keys(filters).length > 0
                    ? "No events found"
                    : selectedTab === "upcoming"
                    ? "No upcoming events yet"
                    : "No past events"
              }
              description={
                pagination && pagination.totalEvents > 0
                  ? "Try the previous page to find more events."
                  : Object.keys(filters).length > 0
                    ? "Try changing the filters or clear them to see more events."
                    : selectedTab === "upcoming"
                    ? "Create your first event to start welcoming attendees."
                    : "Completed events will appear here."
              }
              action={
                Object.keys(filters).length > 0 ? (
                  <Button variant="secondary" type="button" onClick={clearHistoryFilters}>
                    Clear filters
                  </Button>
                ) : selectedTab === "upcoming" &&
                  (!pagination || pagination.totalEvents === 0) ? (
                  <LinkButton to="/admin/events/new">Create an event</LinkButton>
                ) : undefined
              }
            />
          ) : null}
          {!isLoading && !error && events.length > 0 ? (
            <div className="space-y-4">
              {events.map((event) => (
                <AdminEventRow
                  key={event.id}
                  event={event}
                  isPast={selectedTab === "past"}
                  onDeleted={() => setDeleteTarget(event)}
                  onSeatsAdded={() => {
                    setNotice(`Seats added to ${event.title}.`);
                    reload();
                  }}
                />
              ))}
            </div>
          ) : null}
          {!isLoading && !error && pagination && pagination.totalEvents > 0 ? (
            <nav
              aria-label="Event history pagination"
              className="mt-6 flex flex-col items-center justify-between gap-3 sm:flex-row"
            >
              <Button
                type="button"
                variant="secondary"
                disabled={!pagination.hasPreviousPage}
                onClick={() => setPage((current) => Math.max(1, current - 1))}
              >
                Previous
              </Button>
              <p className="text-sm font-medium text-slate-600" role="status" aria-live="polite">
                Page {pagination.currentPage} of {pagination.totalPages}
              </p>
              <Button
                type="button"
                variant="secondary"
                disabled={!pagination.hasNextPage}
                onClick={() => setPage((current) => current + 1)}
              >
                Next
              </Button>
            </nav>
          ) : null}
        </section>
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
      {refundTarget ? (
        <ConfirmDialog
          title="Issue a full refund?"
          description={`Refund ${formatAmount(refundTarget.amount)} for booking ${refundTarget.bookingReference}? This returns the full payment through the provider and cannot be undone.`}
          confirmLabel="Issue full refund"
          isDestructive
          isPending={isRefunding}
          error={refundError}
          onCancel={() => {
            setRefundTarget(null);
            setRefundError(null);
          }}
          onConfirm={() => void confirmRefund()}
        />
      ) : null}
    </div>
  );
}

function AdminEventRow({
  event,
  isPast,
  onDeleted,
  onSeatsAdded
}: {
  event: Event;
  isPast: boolean;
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
            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
              isPast ? "bg-slate-100 text-slate-600" : "bg-emerald-50 text-emerald-800"
            }`}>
              {isPast ? "Past" : "Upcoming"}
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
        {!isPast ? (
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
        ) : null}
      </div>
      {error ? <p role="alert" className="mt-3 text-sm text-rose-700">{error}</p> : null}
      <details className="mt-4 rounded-xl bg-slate-50 px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">
          More event details
        </summary>
        <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="font-semibold text-slate-700">Description</dt>
            <dd className="mt-1 whitespace-pre-wrap text-slate-600">
              {event.description || "No description provided."}
            </dd>
          </div>
          <div>
            <dt className="font-semibold text-slate-700">Ends</dt>
            <dd className="mt-1 text-slate-600">
              {event.endsAt ? formatDate(event.endsAt) : "Not specified"}
            </dd>
          </div>
        </dl>
      </details>
    </article>
  );
}
