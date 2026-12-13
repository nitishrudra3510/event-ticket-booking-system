import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, Save } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ErrorState, LoadingState } from "../components/Feedback";
import { Button } from "../components/ui/Button";
import { LinkButton } from "../components/ui/LinkButton";
import { TextAreaField, TextField } from "../components/ui/FormField";
import { getApiErrorMessage } from "../services/api";
import {
  createEvent,
  getAdminEvent,
  updateEvent
} from "../services/events.service";
import type { CreateEventInput, Event } from "../types/api";

interface EventFormValues {
  code: string;
  title: string;
  category: string;
  description: string;
  venue: string;
  startsAt: string;
  endsAt: string;
  ticketPrice: string;
  totalSeats: string;
}

const emptyValues: EventFormValues = {
  code: "",
  title: "",
  category: "",
  description: "",
  venue: "",
  startsAt: "",
  endsAt: "",
  ticketPrice: "",
  totalSeats: ""
};

function toLocalDateTime(value: string): string {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
    .toISOString()
    .slice(0, 16);
}

function eventToForm(event: Event): EventFormValues {
  return {
    code: event.code,
    title: event.title,
    category: event.category,
    description: event.description ?? "",
    venue: event.venue,
    startsAt: toLocalDateTime(event.startsAt),
    endsAt: event.endsAt ? toLocalDateTime(event.endsAt) : "",
    ticketPrice: String(event.ticketPrice),
    totalSeats: String(event.totalSeats)
  };
}

export function EventFormPage() {
  const { eventId } = useParams();
  const navigate = useNavigate();
  const isEditing = Boolean(eventId);
  const [values, setValues] = useState(emptyValues);
  const [isLoading, setIsLoading] = useState(isEditing);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldError, setFieldError] = useState<string | null>(null);

  useEffect(() => {
    if (!eventId) return;
    const controller = new AbortController();
    let active = true;
    setIsLoading(true);
    void getAdminEvent(eventId, { signal: controller.signal })
      .then((event) => {
        if (active) setValues(eventToForm(event));
      })
      .catch((requestError: unknown) => {
        if (active && !controller.signal.aborted) {
          setError(
            getApiErrorMessage(
              requestError,
              "Event details could not be loaded."
            )
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [eventId]);

  function updateField<Key extends keyof EventFormValues>(
    key: Key,
    value: EventFormValues[Key]
  ) {
    setValues((current) => ({ ...current, [key]: value }));
  }

  function validate(): CreateEventInput | null {
    const price = Number(values.ticketPrice);
    const seats = Number(values.totalSeats);
    const start = new Date(values.startsAt);
    const end = values.endsAt ? new Date(values.endsAt) : null;
    if (
      !values.code.trim() ||
      !values.title.trim() ||
      !values.category.trim() ||
      !values.venue.trim() ||
      !values.startsAt ||
      !Number.isFinite(start.getTime()) ||
      (end && !Number.isFinite(end.getTime())) ||
      (end && end <= start) ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > 99_999_999.99 ||
      Math.abs(price * 100 - Math.round(price * 100)) > 0.000001 ||
      !Number.isSafeInteger(seats) ||
      seats < 1 ||
      seats > 2_147_483_647
    ) {
      setFieldError("Complete all required fields with a valid date, price, and positive whole seat count.");
      return null;
    }

    setFieldError(null);
    return {
      code: values.code.trim().toUpperCase(),
      title: values.title.trim(),
      category: values.category.trim(),
      description: values.description.trim() || null,
      venue: values.venue.trim(),
      startsAt: start.toISOString(),
      endsAt: end?.toISOString() ?? null,
      ticketPrice: price,
      totalSeats: seats
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = validate();
    if (!input) return;

    setIsSaving(true);
    setError(null);
    try {
      if (eventId) {
        await updateEvent(eventId, input);
      } else {
        await createEvent(input);
      }
      navigate("/admin", {
        replace: true,
        state: { notice: isEditing ? "Event updated." : "Event created." }
      });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "The event could not be saved."));
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) return <LoadingState label="Loading event..." />;

  return (
    <div className="mx-auto max-w-3xl">
      <Link to="/admin" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-slate-950">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        Event dashboard
      </Link>
      <section className="mt-5 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-bold uppercase tracking-wider text-orange-600">Event management</p>
        <h1 className="mt-1 text-3xl font-black">{isEditing ? "Edit event" : "Create an event"}</h1>
        <p className="mt-2 text-sm text-slate-600">Add clear details so guests know what to expect.</p>
        {error ? <div className="mt-5"><ErrorState message={error} /></div> : null}
        {fieldError ? <div className="mt-5"><ErrorState message={fieldError} /></div> : null}

        <form className="mt-7 space-y-5" onSubmit={submit}>
          <div className="grid gap-5 sm:grid-cols-2">
            <TextField
              id="event-code"
              label="Event code"
              required
              maxLength={60}
              value={values.code}
              onChange={(inputEvent) => updateField("code", inputEvent.target.value)}
            />
            <TextField
              id="event-title"
              label="Event name"
              required
              value={values.title}
              onChange={(inputEvent) => updateField("title", inputEvent.target.value)}
            />
            <TextField
              id="event-category"
              label="Category"
              required
              value={values.category}
              onChange={(inputEvent) => updateField("category", inputEvent.target.value)}
            />
            <TextField
              id="event-venue"
              label="Venue"
              required
              value={values.venue}
              onChange={(inputEvent) => updateField("venue", inputEvent.target.value)}
            />
            <TextField
              id="event-start"
              label="Starts at"
              type="datetime-local"
              required
              value={values.startsAt}
              onChange={(inputEvent) => updateField("startsAt", inputEvent.target.value)}
            />
            <TextField
              id="event-end"
              label="Ends at (optional)"
              type="datetime-local"
              value={values.endsAt}
              onChange={(inputEvent) => updateField("endsAt", inputEvent.target.value)}
            />
            <TextField
              id="event-price"
              label="Ticket price"
              type="number"
              min={0}
              max={99_999_999.99}
              step="0.01"
              required
              value={values.ticketPrice}
              onChange={(inputEvent) => updateField("ticketPrice", inputEvent.target.value)}
            />
            <TextField
              id="event-seats"
              label="Total seats"
              type="number"
              min={1}
              max={2_147_483_647}
              step={1}
              required
              value={values.totalSeats}
              onChange={(inputEvent) => updateField("totalSeats", inputEvent.target.value)}
            />
          </div>
          <TextAreaField
            id="event-description"
            label="Description (optional)"
            value={values.description}
            onChange={(inputEvent) => updateField("description", inputEvent.target.value)}
          />
          <div className="flex flex-wrap gap-3 border-t border-slate-100 pt-5">
            <Button type="submit" disabled={isSaving} icon={<Save aria-hidden="true" className="h-4 w-4" />}>
              {isSaving ? "Saving..." : isEditing ? "Save changes" : "Create event"}
            </Button>
            <LinkButton to="/admin" variant="secondary">Cancel</LinkButton>
          </div>
        </form>
      </section>
    </div>
  );
}
