import { useEffect, useState } from "react";
import { CalendarDays, MapPin, QrCode, Ticket } from "lucide-react";
import { ConfirmDialog } from "../components/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "../components/Feedback";
import { formatAmount, formatDate } from "../components/EventCard";
import { Button } from "../components/ui/Button";
import { LinkButton } from "../components/ui/LinkButton";
import { getApiErrorMessage } from "../services/api";
import { cancelBooking, listMyBookings } from "../services/bookings.service";
import { downloadTicket, getTicketQr } from "../services/tickets.service";
import type { Booking } from "../types/api";

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [isCancelling, setIsCancelling] = useState(false);
  const [qrTicket, setQrTicket] = useState<{
    bookingId: string;
    tickets: Array<{ ticketNumber: number; dataUrl: string; status: string }>;
  } | null>(null);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void listMyBookings()
      .then((result) => {
        if (active) setBookings(result);
      })
      .catch((requestError: unknown) => {
        if (active) setError(getApiErrorMessage(requestError, "Your bookings could not be loaded."));
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function confirmCancellation() {
    if (!selected) return;
    setIsCancelling(true);
    setError(null);
    try {
      const cancelled = await cancelBooking(selected.id);
      setBookings((items) => items.map((item) => item.id === cancelled.id ? cancelled : item));
      setNotice("Booking cancelled. The seats have been returned to the event.");
      setSelected(null);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError, "This booking could not be cancelled."));
      setSelected(null);
    } finally {
      setIsCancelling(false);
    }
  }

  async function showTicket(booking: Booking) {
    setTicketError(null);
    try {
      const qr = await getTicketQr(booking.id);
      setQrTicket({ bookingId: booking.id, tickets: qr.tickets });
    } catch (requestError) {
      setTicketError(getApiErrorMessage(requestError, "The ticket could not be loaded."));
    }
  }

  async function downloadPdf(bookingId: string) {
    setDownloadError(null);
    try {
      await downloadTicket(bookingId);
    } catch (requestError) {
      setDownloadError(
        getApiErrorMessage(requestError, "The ticket PDF could not be downloaded.")
      );
    }
  }

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-bold uppercase tracking-wider text-orange-600">Your plans</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight">My bookings</h1>
        <p className="mt-2 text-sm text-slate-600">Your upcoming plans and booking history, all in one place.</p>
      </header>

      {notice ? (
        <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-900">
          {notice}
        </p>
      ) : null}
      {ticketError ? <ErrorState message={ticketError} /> : null}
      {downloadError ? <ErrorState message={downloadError} /> : null}
      {qrTicket ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl">
            <h2 className="text-xl font-black">Ticket QR code</h2>
            <div className="mt-5 grid max-h-[65vh] gap-4 overflow-y-auto sm:grid-cols-2">
              {qrTicket.tickets.map((ticket) => (
                <figure
                  key={ticket.ticketNumber}
                  className="rounded-2xl border border-slate-200 p-3"
                >
                  <figcaption className="font-semibold">
                    Ticket {ticket.ticketNumber} of {qrTicket.tickets.length}
                    <span className="ml-2 text-xs font-normal text-slate-500">
                      {ticket.status}
                    </span>
                  </figcaption>
                  <img
                    className="mx-auto mt-2 h-56 w-56 max-w-full"
                    src={ticket.dataUrl}
                    alt={`QR ticket ${ticket.ticketNumber} for booking ${qrTicket.bookingId}`}
                  />
                </figure>
              ))}
            </div>
            <Button type="button" className="mt-5 w-full" onClick={() => setQrTicket(null)}>
              Close
            </Button>
          </div>
        </div>
      ) : null}
      {error ? <ErrorState message={error} /> : null}
      {isLoading ? <LoadingState label="Loading your bookings..." /> : null}
      {!isLoading && !error && bookings.length === 0 ? (
        <EmptyState
          title="Nothing booked yet"
          description="Find an event that sounds like you and your first booking will show up here."
          action={<LinkButton to="/">Explore events</LinkButton>}
        />
      ) : null}
      {!isLoading && bookings.length > 0 ? (
        <div className="space-y-4">
          {bookings.map((booking) => {
            const eventHasStarted = new Date(booking.event.startsAt).getTime() <= Date.now();
            const canCancel =
              booking.paymentStatus !== "SUCCESS" &&
              (booking.status === "CONFIRMED" ||
                booking.status === "PENDING_PAYMENT") &&
              !eventHasStarted;
            return (
              <article key={booking.id} className="grid gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`rounded-full px-3 py-1 text-xs font-bold ${booking.status === "CONFIRMED" ? "bg-emerald-50 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>
                      {booking.status === "PENDING_PAYMENT"
                        ? "PAYMENT PENDING"
                        : booking.status}
                    </span>
                    <span className="text-xs text-slate-500">Booked {formatDate(booking.createdAt)}</span>
                  </div>
                  <h2 className="mt-3 text-xl font-bold">{booking.event.title}</h2>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-600">
                    <span className="inline-flex items-center gap-2"><CalendarDays aria-hidden="true" className="h-4 w-4 text-orange-600" />{formatDate(booking.event.startsAt)}</span>
                    <span className="inline-flex items-center gap-2"><MapPin aria-hidden="true" className="h-4 w-4 text-orange-600" />{booking.event.venue}</span>
                    <span className="inline-flex items-center gap-2"><Ticket aria-hidden="true" className="h-4 w-4 text-orange-600" />{booking.quantity} {booking.quantity === 1 ? "ticket" : "tickets"}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-4 sm:flex-col sm:items-end sm:border-0 sm:pt-0">
                  <div className="text-left sm:text-right">
                    <p className="text-xs text-slate-500">Total</p>
                    <p className="text-lg font-black">{formatAmount(booking.totalPrice)}</p>
                  </div>
                  {canCancel ? (
                    <Button type="button" variant="secondary" onClick={() => setSelected(booking)}>
                      Cancel booking
                    </Button>
                  ) : null}
                  {booking.status === "CONFIRMED" &&
                  booking.paymentStatus === "SUCCESS" ? (
                    <div className="flex flex-wrap justify-end gap-2">
                      <Button type="button" variant="secondary" onClick={() => void showTicket(booking)}>
                        <QrCode aria-hidden="true" className="mr-2 h-4 w-4" />
                        QR ticket
                      </Button>
                      <Button type="button" variant="secondary" onClick={() => void downloadPdf(booking.id)}>
                        Download PDF
                      </Button>
                    </div>
                  ) : null}
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      {selected ? (
        <ConfirmDialog
          title="Cancel this booking?"
          description={`Cancel ${selected.quantity} ticket${selected.quantity === 1 ? "" : "s"} for ${selected.event.title}? This action cannot be undone.`}
          confirmLabel="Cancel booking"
          isDestructive
          isPending={isCancelling}
          onCancel={() => setSelected(null)}
          onConfirm={() => void confirmCancellation()}
        />
      ) : null}
    </div>
  );
}
