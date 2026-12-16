import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  Ticket
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { ErrorState, LoadingState } from "../components/Feedback";
import { Button } from "../components/ui/Button";
import { TextField } from "../components/ui/FormField";
import { useAuth } from "../context/AuthContext";
import { formatAmount, formatDate } from "../components/EventCard";
import { getApiErrorCode, getApiErrorMessage } from "../services/api";
import { cancelBooking, createBooking } from "../services/bookings.service";
import { listEvents } from "../services/events.service";
import {
  createPaymentOrder,
  loadRazorpayCheckout,
  verifyPayment
} from "../services/payments.service";
import type { Event } from "../types/api";

export function EventDetailsPage() {
  const { eventId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [event, setEvent] = useState<Event | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [isBooking, setIsBooking] = useState(false);
  const [bookingError, setBookingError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    setIsLoading(true);
    setEvent(null);
    setError(null);
    setBookingError(null);
    setQuantity(1);
    void listEvents({}, { signal: controller.signal })
      .then((events) => {
        if (active) setEvent(events.find((item) => item.id === eventId) ?? null);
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

  if (isLoading) return <LoadingState label="Loading event details..." />;
  if (error) return <ErrorState message={error} />;
  if (!event) {
    return (
      <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="text-2xl font-black">Event not found</h1>
        <p className="mt-2 text-sm text-slate-600">This event may have passed or been removed.</p>
        <Link className="mt-5 inline-flex font-bold text-orange-700" to="/">
          <ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />
          Back to events
        </Link>
      </section>
    );
  }

  const hasStarted = new Date(event.startsAt).getTime() <= Date.now();
  const isSoldOut = event.availableSeats < 1;
  const canBook = !hasStarted && !isSoldOut;

  async function submitBooking(formEvent: FormEvent<HTMLFormElement>) {
    formEvent.preventDefault();
    if (!user) {
      navigate("/login", {
        state: { from: { pathname: location.pathname } }
      });
      return;
    }
    if (!event || !Number.isInteger(quantity) || quantity < 1 || quantity > event.availableSeats) {
      setBookingError(`Choose between 1 and ${event?.availableSeats ?? 0} tickets.`);
      return;
    }

    setBookingError(null);
    setIsBooking(true);
    try {
      const booking = await createBooking(event.id, quantity);
      try {
        const order = await createPaymentOrder(booking.id);
        if (!order.keyId) {
          await cancelBooking(booking.id);
          setBookingError("Payment is unavailable. The unpaid booking was cancelled; no ticket was issued.");
          return;
        }
        if (!(await loadRazorpayCheckout()) || !window.Razorpay) {
          await cancelBooking(booking.id);
          setBookingError("Checkout could not be loaded. The unpaid booking was cancelled; no ticket was issued.");
          return;
        }
        const checkout = new window.Razorpay({
          key: order.keyId,
          amount: order.amount,
          currency: order.currency,
          name: "Event Ticket Booking",
          description: `${event.title} (${booking.quantity} ticket${booking.quantity === 1 ? "" : "s"})`,
          order_id: order.orderId,
          handler: async (response) => {
            try {
              await verifyPayment({
                orderId: response.razorpay_order_id,
                paymentId: response.razorpay_payment_id,
                signature: response.razorpay_signature
              });
              navigate("/booking/confirmation", {
                state: { booking, paymentStatus: "SUCCESS" }
              });
            } catch (requestError) {
              setBookingError(
                getApiErrorMessage(
                  requestError,
                  "Payment verification failed. Do not retry until the payment status is confirmed."
                )
              );
            }
          },
          modal: {
            ondismiss: () =>
              navigate("/booking/confirmation", {
                state: { booking, paymentStatus: "PENDING" }
              })
          }
        });
        checkout.open();
      } catch (requestError) {
        if (getApiErrorCode(requestError) === "PAYMENT_ORDER_FAILED") {
          setBookingError(
            getApiErrorMessage(
              requestError,
              "Payment order creation failed; the unpaid booking was cancelled."
            )
          );
          return;
        }
        try {
          await cancelBooking(booking.id);
          setBookingError(
            `${getApiErrorMessage(requestError, "Payment could not be started.")} The unpaid booking was cancelled.`
          );
        } catch (cancelError) {
          setBookingError(
            `${getApiErrorMessage(requestError, "Payment could not be started.")} The booking could not be cancelled automatically; check My Bookings before retrying. ${getApiErrorMessage(cancelError, "")}`
          );
        }
      }
    } catch (requestError) {
      setBookingError(getApiErrorMessage(requestError, "Your booking could not be completed."));
    } finally {
      setIsBooking(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <Link to="/" className="inline-flex items-center gap-2 text-sm font-bold text-slate-600 hover:text-slate-950">
        <ArrowLeft aria-hidden="true" className="h-4 w-4" />
        All events
      </Link>
      <div className="mt-5 grid gap-6 lg:grid-cols-[1fr_21rem]">
        <article className="overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
          <div className="relative min-h-64 overflow-hidden bg-slate-950 px-6 py-10 text-white sm:px-10">
            <div className="absolute -right-10 -top-20 h-80 w-80 rounded-full border-[44px] border-orange-400/15" />
            <span className="relative rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-orange-200">
              {event.category}
            </span>
            <h1 className="relative mt-8 max-w-2xl text-4xl font-black leading-tight sm:text-5xl">
              {event.title}
            </h1>
            <p className="relative mt-4 text-sm text-slate-300">Event code · {event.code}</p>
          </div>
          <div className="space-y-7 p-6 sm:p-10">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4">
                <CalendarDays aria-hidden="true" className="mt-0.5 h-5 w-5 text-orange-600" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Date and time</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{formatDate(event.startsAt)}</p>
                </div>
              </div>
              <div className="flex items-start gap-3 rounded-2xl bg-slate-50 p-4">
                <MapPin aria-hidden="true" className="mt-0.5 h-5 w-5 text-orange-600" />
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Venue</p>
                  <p className="mt-1 text-sm font-semibold text-slate-900">{event.venue}</p>
                </div>
              </div>
            </div>
            {event.description ? (
              <div>
                <h2 className="text-lg font-bold">About this event</h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-600">{event.description}</p>
              </div>
            ) : null}
          </div>
        </article>

        <aside className="h-fit rounded-[2rem] border border-slate-200 bg-white p-6 shadow-sm lg:sticky lg:top-28">
          <p className="text-sm font-bold uppercase tracking-wider text-orange-600">Your ticket</p>
          <p className="mt-2 text-3xl font-black">{formatAmount(event.ticketPrice)}</p>
          <p className="text-sm text-slate-500">per ticket</p>
          <div className="my-5 border-t border-slate-100" />

          {isSoldOut ? (
            <div className="space-y-3">
              <p role="status" className="rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-800">
                This event is sold out.
              </p>
              <Button className="w-full" type="button" disabled>
                Sold out
              </Button>
            </div>
          ) : hasStarted ? (
            <div className="space-y-3">
              <p role="status" className="rounded-xl bg-slate-100 p-3 text-sm font-semibold text-slate-700">
                Booking is closed because this event has started.
              </p>
              <Button className="w-full" type="button" disabled>
                Booking closed
              </Button>
            </div>
          ) : (
            <form onSubmit={submitBooking} className="space-y-4">
              <TextField
                id="ticket-quantity"
                label="Tickets"
                type="number"
                min={1}
                max={event.availableSeats}
                step={1}
                required
                value={quantity}
                onChange={(inputEvent) => setQuantity(Number(inputEvent.target.value))}
              />
              <p className="flex items-center gap-2 text-xs text-slate-500">
                <Ticket aria-hidden="true" className="h-4 w-4" />
                {event.availableSeats} {event.availableSeats === 1 ? "seat" : "seats"} remaining
              </p>
              {bookingError ? <ErrorState message={bookingError} /> : null}
              <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                <span className="text-sm font-medium text-slate-600">Estimated total</span>
                <span className="font-bold">{formatAmount(event.ticketPrice * quantity)}</span>
              </div>
              <Button className="w-full" type="submit" disabled={!canBook || isBooking}>
                {isBooking ? "Booking..." : user ? "Book tickets" : "Sign in to book"}
              </Button>
            </form>
          )}
          <div className="mt-5 flex items-center justify-between text-xs text-slate-500">
            <span>Secure booking · Instant confirmation</span>
          </div>
        </aside>
      </div>
    </div>
  );
}
