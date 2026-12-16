import { Check, Ticket } from "lucide-react";
import { useLocation } from "react-router-dom";
import { formatAmount, formatDate } from "../components/EventCard";
import { LinkButton } from "../components/ui/LinkButton";
import type { Booking } from "../types/api";

export function BookingConfirmationPage() {
  const location = useLocation();
  const state = location.state as {
    booking?: Booking;
    paymentStatus?: "SUCCESS" | "PENDING";
  } | null;
  const booking = state?.booking;
  const isPaymentVerified = state?.paymentStatus === "SUCCESS";

  if (!booking) {
    return (
      <section className="mx-auto max-w-xl rounded-3xl border border-slate-200 bg-white p-8 text-center">
        <h1 className="text-2xl font-black">Booking details unavailable</h1>
        <p className="mt-2 text-sm text-slate-600">Your booking is still available in your account.</p>
        <LinkButton to="/my-bookings" className="mt-5">
          View my bookings
        </LinkButton>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-2xl overflow-hidden rounded-[2rem] border border-slate-200 bg-white shadow-sm">
      <div className={`${isPaymentVerified ? "bg-emerald-700" : "bg-amber-700"} px-6 py-10 text-center text-white sm:px-10`}>
        <span className={`mx-auto grid h-14 w-14 place-items-center rounded-full bg-white ${isPaymentVerified ? "text-emerald-700" : "text-amber-700"}`}>
          {isPaymentVerified ? <Check aria-hidden="true" className="h-7 w-7" /> : <Ticket aria-hidden="true" className="h-7 w-7" />}
        </span>
        <p className="mt-5 text-sm font-bold uppercase tracking-widest text-white/80">
          {isPaymentVerified ? "Payment verified" : "Payment status not confirmed"}
        </p>
        <h1 className="mt-2 text-3xl font-black">
          {isPaymentVerified ? "Booking confirmed" : "Check your booking status"}
        </h1>
        <p className="mt-2 text-sm text-white/80">
          {isPaymentVerified
            ? "Your payment was verified and your ticket is ready."
            : "Do not retry yet. Check My Bookings or contact support to confirm the payment outcome."}
        </p>
      </div>
      <div className="space-y-5 p-6 sm:p-10">
        <div className="flex items-start gap-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-orange-50 text-orange-600">
            <Ticket aria-hidden="true" className="h-6 w-6" />
          </span>
          <div>
            <h2 className="text-xl font-bold">{booking.event.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{booking.event.venue} · {formatDate(booking.event.startsAt)}</p>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-4 rounded-2xl bg-slate-50 p-5 text-sm">
          <div>
            <dt className="text-slate-500">Booking reference</dt>
            <dd className="mt-1 break-all font-semibold text-slate-900">{booking.id}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Tickets</dt>
            <dd className="mt-1 font-semibold text-slate-900">{booking.quantity}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Status</dt>
            <dd className={`mt-1 font-semibold ${isPaymentVerified ? "text-emerald-700" : "text-amber-700"}`}>
              {isPaymentVerified ? "Payment verified" : "Payment not verified"}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Total</dt>
            <dd className="mt-1 font-semibold text-slate-900">{formatAmount(booking.totalPrice)}</dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-3">
          <LinkButton to="/my-bookings">View my bookings</LinkButton>
          <LinkButton to="/" variant="secondary">Discover more events</LinkButton>
        </div>
      </div>
    </section>
  );
}
