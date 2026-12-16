import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Link, MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import App from "../App";
import { AuthProvider } from "../context/AuthContext";
import type { CreateEventInput, Event as TicketEvent } from "../types/api";
import type { AdminEventHistoryPage } from "../services/events.service";
import { adminUser, bookingFixture, eventFixture, regularUser } from "./fixtures";

const mocks = vi.hoisted(() => ({
  login: vi.fn(),
  register: vi.fn(),
  listEvents: vi.fn(),
  listAdminEvents: vi.fn(),
  getAdminEvent: vi.fn(),
  createEvent: vi.fn(),
  updateEvent: vi.fn(),
  deleteEvent: vi.fn(),
  addEventSeats: vi.fn(),
  createBooking: vi.fn(),
  createPaymentOrder: vi.fn(),
  loadRazorpayCheckout: vi.fn(),
  verifyPayment: vi.fn(),
  getAdminRefunds: vi.fn(),
  refundPayment: vi.fn(),
  reconcileRefund: vi.fn(),
  getAdminAnalytics: vi.fn(),
  getTicketQr: vi.fn(),
  downloadTicket: vi.fn(),
  listMyBookings: vi.fn(),
  cancelBooking: vi.fn()
}));

vi.mock("../services/auth.service", () => ({
  login: mocks.login,
  register: mocks.register
}));

vi.mock("../services/events.service", () => ({
  listEvents: mocks.listEvents,
  listAdminEvents: mocks.listAdminEvents,
  getAdminEvent: mocks.getAdminEvent,
  createEvent: mocks.createEvent,
  updateEvent: mocks.updateEvent,
  deleteEvent: mocks.deleteEvent,
  addEventSeats: mocks.addEventSeats
}));

vi.mock("../services/bookings.service", () => ({
  createBooking: mocks.createBooking,
  listMyBookings: mocks.listMyBookings,
  cancelBooking: mocks.cancelBooking
}));

vi.mock("../services/payments.service", () => ({
  createPaymentOrder: mocks.createPaymentOrder,
  loadRazorpayCheckout: mocks.loadRazorpayCheckout,
  verifyPayment: mocks.verifyPayment,
  getAdminRefunds: mocks.getAdminRefunds,
  refundPayment: mocks.refundPayment,
  reconcileRefund: mocks.reconcileRefund
}));

vi.mock("../services/analytics.service", () => ({
  getAdminAnalytics: mocks.getAdminAnalytics
}));

vi.mock("../services/tickets.service", () => ({
  getTicketQr: mocks.getTicketQr,
  downloadTicket: mocks.downloadTicket
}));

const accessTokenKey = "event-ticket-booking.access-token";
const userKey = "event-ticket-booking.user";

function installSession(user: typeof regularUser | typeof adminUser) {
  localStorage.setItem(accessTokenKey, "test-access-token");
  localStorage.setItem(userKey, JSON.stringify(user));
}

function renderApp(path = "/", user?: typeof regularUser | typeof adminUser) {
  localStorage.clear();
  if (user) installSession(user);
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>
  );
}

function apiError(message: string, code?: string) {
  return Object.assign(new Error("Request failed"), {
    isAxiosError: true,
    response: { status: 400, data: { error: { message, code } } }
  });
}

function historyPage(
  events: TicketEvent[],
  currentPage = 1,
  totalEvents = events.length,
  pageSize = 10
): AdminEventHistoryPage {
  const totalPages = Math.ceil(totalEvents / pageSize);
  return {
    events,
    pagination: {
      currentPage,
      pageSize,
      totalEvents,
      totalPages,
      hasNextPage: currentPage < totalPages,
      hasPreviousPage: currentPage > 1
    }
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  mocks.login.mockResolvedValue({ user: regularUser, accessToken: "test-access-token" });
  mocks.register.mockResolvedValue(regularUser);
  mocks.listEvents.mockResolvedValue([eventFixture]);
  mocks.listAdminEvents.mockResolvedValue(historyPage([eventFixture]));
  mocks.getAdminEvent.mockResolvedValue(eventFixture);
  mocks.createEvent.mockResolvedValue(eventFixture);
  mocks.updateEvent.mockResolvedValue(eventFixture);
  mocks.deleteEvent.mockResolvedValue(undefined);
  mocks.addEventSeats.mockResolvedValue(eventFixture);
  mocks.createBooking.mockResolvedValue(bookingFixture);
  mocks.createPaymentOrder.mockResolvedValue({
    orderId: "order_test",
    amount: 4900,
    currency: "INR",
    bookingReference: "BK-TEST",
    keyId: "rzp_test_key"
  });
  mocks.loadRazorpayCheckout.mockResolvedValue(true);
  mocks.getAdminRefunds.mockResolvedValue([]);
  mocks.refundPayment.mockResolvedValue({ paymentId: "payment-1", status: "REFUNDED" });
  mocks.reconcileRefund.mockResolvedValue({
    paymentId: "payment-1",
    status: "REFUND_PENDING",
    providerRefundId: "rfnd_test"
  });
  mocks.getAdminAnalytics.mockResolvedValue({
    totalBookings: 0,
    confirmedBookings: 0,
    cancelledBookings: 0,
    pendingPayments: 0,
    refundsNeedingAttention: 0,
    totalSuccessfulPaymentRevenue: 0,
    eventPerformance: []
  });
  mocks.verifyPayment.mockResolvedValue({
    bookingId: bookingFixture.id,
    ticketToken: "opaque-token"
  });
  mocks.getTicketQr.mockResolvedValue({
    tickets: [
      { ticketNumber: 1, dataUrl: "data:image/png;base64,one", status: "ACTIVE" },
      { ticketNumber: 2, dataUrl: "data:image/png;base64,two", status: "ACTIVE" }
    ]
  });
  mocks.downloadTicket.mockResolvedValue(undefined);
  mocks.listMyBookings.mockResolvedValue([bookingFixture]);
  mocks.cancelBooking.mockResolvedValue({ ...bookingFixture, status: "CANCELLED" });
});

describe("authentication", () => {
  it("submits login credentials and shows backend validation errors", async () => {
    mocks.login.mockRejectedValueOnce(apiError("Invalid email or password"));
    renderApp("/login");

    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "riley@example.test" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "sample-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid email or password");
    expect(mocks.login).toHaveBeenCalledWith({
      email: "riley@example.test",
      password: "sample-password"
    });
  });

  it("registers an account and directs the user to sign in", async () => {
    renderApp("/register");
    fireEvent.change(screen.getByLabelText("Full name"), {
      target: { value: "Riley Guest" }
    });
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "riley@example.test" }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "sample-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Create account" }));

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Your account is ready");
    expect(mocks.register).toHaveBeenCalledWith({
      name: "Riley Guest",
      email: "riley@example.test",
      password: "sample-password"
    });
  });

  it("logs in and persists the returned safe user and access token", async () => {
    renderApp("/login");
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: regularUser.email }
    });
    fireEvent.change(screen.getByLabelText("Password"), {
      target: { value: "sample-password" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await screen.findByRole("heading", { name: "Upcoming events" })).toBeInTheDocument();
    expect(localStorage.getItem(accessTokenKey)).toBe("test-access-token");
    expect(JSON.parse(localStorage.getItem(userKey) ?? "{}")).toMatchObject({
      id: regularUser.id,
      role: "USER"
    });
  });
});

describe("route access", () => {
  it("redirects unauthenticated users from protected pages to login", async () => {
    renderApp("/my-bookings");

    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(mocks.listMyBookings).not.toHaveBeenCalled();
  });

  it("denies regular users access to admin pages", async () => {
    renderApp("/admin", regularUser);

    expect(await screen.findByRole("heading", { name: "This area is for organizers" })).toBeInTheDocument();
    expect(mocks.listAdminEvents).not.toHaveBeenCalled();
  });

  it("allows admins to open event management", async () => {
    renderApp("/admin", adminUser);

    expect(await screen.findByRole("heading", { name: "Event dashboard" })).toBeInTheDocument();
    expect(await screen.findByText("Rooftop Sessions")).toBeInTheDocument();
  });

  it("allows admins to reconcile provider refund status without creating another refund", async () => {
    mocks.getAdminRefunds.mockResolvedValueOnce([
      {
        paymentId: "payment-1",
        status: "REFUND_PENDING",
        amount: 98,
        currency: "INR",
        bookingReference: "BK-TEST",
        eventTitle: "Rooftop Sessions",
        quantity: 2,
        updatedAt: new Date().toISOString()
      }
    ]);
    renderApp("/admin", adminUser);

    fireEvent.click(
      await screen.findByRole("button", { name: "Reconcile provider status" })
    );

    expect(await screen.findByText("Refund status reconciled for BK-TEST.")).toBeInTheDocument();
    expect(mocks.reconcileRefund).toHaveBeenCalledWith("payment-1");
  });

  it("lets admins submit an explicit full refund for a required refund", async () => {
    mocks.getAdminRefunds.mockResolvedValueOnce([
      {
        paymentId: "payment-1",
        status: "REFUND_REQUIRED",
        amount: 98,
        currency: "INR",
        bookingReference: "BK-TEST",
        eventTitle: "Rooftop Sessions",
        quantity: 2,
        updatedAt: new Date().toISOString()
      }
    ]);
    mocks.refundPayment.mockResolvedValueOnce({
      paymentId: "payment-1",
      status: "REFUND_PENDING"
    });
    renderApp("/admin", adminUser);

    expect(await screen.findByText("Refund required")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Issue full refund" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(
      "This returns the full payment through the provider and cannot be undone."
    );
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Issue full refund"
      })
    );

    expect(
      await screen.findByText(
        "Refund submitted for BK-TEST; provider confirmation is pending."
      )
    ).toBeInTheDocument();
    expect(mocks.refundPayment).toHaveBeenCalledWith("payment-1");
  });

  it("logs out and clears the stored session", async () => {
    renderApp("/", regularUser);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await screen.findByRole("link", { name: "Sign in" })).toBeInTheDocument();
    expect(localStorage.getItem(accessTokenKey)).toBeNull();
    expect(localStorage.getItem(userKey)).toBeNull();
  });
});

describe("event discovery", () => {
  it("shows loading state before rendering upcoming events", async () => {
    let resolveEvents!: (events: TicketEvent[]) => void;
    mocks.listEvents.mockReturnValueOnce(
      new Promise<TicketEvent[]>((resolve) => {
        resolveEvents = resolve;
      })
    );
    renderApp("/");

    expect(screen.getByRole("status")).toHaveTextContent("Finding events");
    resolveEvents([eventFixture]);
    expect(await screen.findByText("Rooftop Sessions")).toBeInTheDocument();
  });

  it("passes search and filter parameters using backend query names", async () => {
    renderApp("/");
    await screen.findByText("Rooftop Sessions");

    fireEvent.change(screen.getByLabelText("Event name"), { target: { value: "Rooftop" } });
    fireEvent.change(screen.getByLabelText("Venue"), { target: { value: "Skylight" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Music" } });
    fireEvent.change(screen.getByLabelText("From date"), { target: { value: "2032-06-18" } });
    fireEvent.change(screen.getByLabelText("To date"), { target: { value: "2032-06-20" } });
    fireEvent.change(screen.getByLabelText("Minimum price"), { target: { value: "10" } });
    fireEvent.change(screen.getByLabelText("Maximum price"), { target: { value: "30" } });
    fireEvent.click(screen.getByRole("button", { name: "Search events" }));

    await waitFor(() => {
      expect(mocks.listEvents).toHaveBeenLastCalledWith({
        name: "Rooftop",
        venue: "Skylight",
        category: "Music",
        startDate: "2032-06-18",
        endDate: "2032-06-20",
        minPrice: 10,
        maxPrice: 30
      });
    });
  });

  it("shows the backend error and an empty state", async () => {
    mocks.listEvents.mockRejectedValueOnce(apiError("Invalid event filters"));
    renderApp("/");
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid event filters");

    mocks.listEvents.mockResolvedValueOnce([]);
    fireEvent.change(screen.getByLabelText("Event name"), { target: { value: "No matches" } });
    fireEvent.click(screen.getByRole("button", { name: "Search events" }));
    expect(await screen.findByText("No events found")).toBeInTheDocument();
  });

  it("clears a stale event detail error when navigating to another event", async () => {
    const nextEvent = {
      ...eventFixture,
      id: "event-detail-next",
      title: "Next Event"
    };
    mocks.listEvents
      .mockRejectedValueOnce(apiError("First event could not be loaded"))
      .mockResolvedValueOnce([nextEvent]);

    render(
      <MemoryRouter initialEntries={[`/events/${eventFixture.id}`]}>
        <AuthProvider>
          <App />
          <Link to={`/events/${nextEvent.id}`}>Open next event</Link>
        </AuthProvider>
      </MemoryRouter>
    );

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "First event could not be loaded"
    );
    fireEvent.click(screen.getByRole("link", { name: "Open next event" }));

    expect(
      await screen.findByRole("heading", { name: "Next Event" })
    ).toBeInTheDocument();
    expect(
      screen.queryByText("First event could not be loaded")
    ).not.toBeInTheDocument();
  });
});

describe("ticket booking", () => {
  it("validates quantity, verifies payment, and shows confirmation", async () => {
    Object.defineProperty(window, "Razorpay", {
      configurable: true,
      value: class {
        private readonly options: {
          handler: (response: {
            razorpay_order_id: string;
            razorpay_payment_id: string;
            razorpay_signature: string;
          }) => void;
        };

        constructor(
          options: {
            handler: (response: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => void;
          }
        ) {
          this.options = options;
        }

        open() {
          void this.options.handler({
            razorpay_order_id: "order_test",
            razorpay_payment_id: "payment_test",
            razorpay_signature: "signature_test"
          });
        }
      }
    });
    renderApp(`/events/${eventFixture.id}`, regularUser);
    await screen.findByRole("heading", { name: "Rooftop Sessions" });

    fireEvent.change(screen.getByLabelText("Tickets"), { target: { value: "0" } });
    fireEvent.submit(screen.getByRole("button", { name: "Book tickets" }).closest("form")!);
    expect(await screen.findByRole("alert")).toHaveTextContent("Choose between 1 and 12 tickets");
    expect(mocks.createBooking).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Tickets"), { target: { value: "3" } });
    fireEvent.click(screen.getByRole("button", { name: "Book tickets" }));
    expect(await screen.findByRole("heading", { name: "Booking confirmed" })).toBeInTheDocument();
    expect(mocks.createBooking).toHaveBeenCalledWith(eventFixture.id, 3);
    expect(mocks.createPaymentOrder).toHaveBeenCalledWith(bookingFixture.id);
    expect(mocks.verifyPayment).toHaveBeenCalledWith({
      orderId: "order_test",
      paymentId: "payment_test",
      signature: "signature_test"
    });
    expect(screen.getByText("49.00")).toBeInTheDocument();
  });

  it("shows booking failures returned by the backend", async () => {
    mocks.createBooking.mockRejectedValueOnce(apiError("Not enough seats are available"));
    renderApp(`/events/${eventFixture.id}`, regularUser);
    await screen.findByRole("heading", { name: "Rooftop Sessions" });
    fireEvent.click(screen.getByRole("button", { name: "Book tickets" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Not enough seats are available");
  });

  it("cancels the unpaid reservation when payment setup is unavailable", async () => {
    mocks.createPaymentOrder.mockRejectedValueOnce(
      apiError("Payment gateway is not configured")
    );
    renderApp(`/events/${eventFixture.id}`, regularUser);
    await screen.findByRole("heading", { name: "Rooftop Sessions" });
    fireEvent.click(screen.getByRole("button", { name: "Book tickets" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The unpaid booking was cancelled"
    );
    expect(mocks.cancelBooking).toHaveBeenCalledWith(bookingFixture.id);
    expect(
      screen.queryByRole("heading", { name: "Booking confirmed" })
    ).not.toBeInTheDocument();
  });

  it("does not retry cancellation when the backend already released a failed order", async () => {
    mocks.createPaymentOrder.mockRejectedValueOnce(
      apiError(
        "Payment order creation failed; the unpaid booking was cancelled",
        "PAYMENT_ORDER_FAILED"
      )
    );
    renderApp(`/events/${eventFixture.id}`, regularUser);
    await screen.findByRole("heading", { name: "Rooftop Sessions" });
    fireEvent.click(screen.getByRole("button", { name: "Book tickets" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "the unpaid booking was cancelled"
    );
    expect(mocks.cancelBooking).not.toHaveBeenCalled();
  });

  it("shows a separate QR for each ticket in a multi-ticket booking", async () => {
    mocks.listMyBookings.mockResolvedValueOnce([
      { ...bookingFixture, paymentStatus: "SUCCESS", quantity: 2 }
    ]);
    renderApp("/my-bookings", regularUser);

    fireEvent.click(await screen.findByRole("button", { name: "QR ticket" }));

    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByAltText(/QR ticket 1 for booking/)).toBeInTheDocument();
    expect(screen.getByAltText(/QR ticket 2 for booking/)).toBeInTheDocument();
  });

  it("disables booking for sold-out events", async () => {
    mocks.listEvents.mockResolvedValueOnce([{ ...eventFixture, availableSeats: 0 }]);
    renderApp(`/events/${eventFixture.id}`, regularUser);

    expect(await screen.findByText("This event is sold out.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Sold out" })).toBeDisabled();
  });

  it("disables booking after an event has started", async () => {
    mocks.listEvents.mockResolvedValueOnce([
      { ...eventFixture, startsAt: new Date(Date.now() - 60_000).toISOString() }
    ]);
    renderApp(`/events/${eventFixture.id}`, regularUser);

    expect(await screen.findByText("Booking is closed because this event has started.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Booking closed" })).toBeDisabled();
    expect(mocks.createBooking).not.toHaveBeenCalled();
  });
});

describe("my bookings", () => {
  it("does not offer cancellation for a successfully paid booking", async () => {
    mocks.listMyBookings.mockResolvedValueOnce([
      { ...bookingFixture, paymentStatus: "SUCCESS" }
    ]);
    renderApp("/my-bookings", regularUser);

    expect(await screen.findByText("Rooftop Sessions")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Cancel booking" })
    ).not.toBeInTheDocument();
  });

  it("lists the user's booking and requires confirmation before cancelling", async () => {
    renderApp("/my-bookings", regularUser);
    expect(await screen.findByRole("heading", { name: "My bookings" })).toBeInTheDocument();
    expect(await screen.findByText("Rooftop Sessions")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Cancel booking" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Cancel this booking?");
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel booking" }));

    expect(await screen.findByRole("status")).toHaveTextContent("Booking cancelled");
    expect(mocks.cancelBooking).toHaveBeenCalledWith(bookingFixture.id);
    expect(screen.getByText("CANCELLED")).toBeInTheDocument();
  });

  it("shows an empty state when there are no bookings", async () => {
    mocks.listMyBookings.mockResolvedValueOnce([]);
    renderApp("/my-bookings", regularUser);
    expect(await screen.findByText("Nothing booked yet")).toBeInTheDocument();
  });
});

describe("admin event management", () => {
  it("separates past and upcoming events in event history", async () => {
    const pastEvent = {
      ...eventFixture,
      id: "past-event-001",
      title: "Past Rooftop Sessions",
      startsAt: "2020-06-18T19:00:00.000Z"
    };
    mocks.listAdminEvents
      .mockResolvedValueOnce(historyPage([eventFixture]))
      .mockResolvedValueOnce(historyPage([pastEvent]));
    renderApp("/admin", adminUser);

    expect(await screen.findByText("Rooftop Sessions")).toBeInTheDocument();
    expect(screen.queryByText("Past Rooftop Sessions")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: /Past/ }));

    expect(await screen.findByText("Past Rooftop Sessions")).toBeInTheDocument();
    expect(screen.queryByText("Rooftop Sessions")).not.toBeInTheDocument();
    expect(screen.getByText("Past", { selector: "span" })).toBeInTheDocument();
  });

  it("shows details and keeps past events editable", async () => {
    const pastEvent = {
      ...eventFixture,
      id: "past-event-002",
      title: "Archived Sessions",
      startsAt: "2020-06-18T19:00:00.000Z",
      description: "An archived event description."
    };
    mocks.listAdminEvents.mockResolvedValue(historyPage([pastEvent]));
    mocks.getAdminEvent.mockResolvedValueOnce(pastEvent);
    renderApp("/admin", adminUser);

    await screen.findByRole("heading", { name: "Event dashboard" });
    fireEvent.click(screen.getByRole("tab", { name: /Past/ }));
    await screen.findByText("Archived Sessions");
    fireEvent.click(screen.getByText("More event details"));
    expect(screen.getByText("An archived event description.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("link", { name: "Edit" }));
    expect(await screen.findByLabelText("Event name")).toHaveValue(
      "Archived Sessions"
    );
  });

  it("shows loading and empty states for event history", async () => {
    mocks.listAdminEvents.mockReturnValueOnce(new Promise(() => {}));
    renderApp("/admin", adminUser);
    expect(screen.getByRole("status")).toHaveTextContent("Loading events");
  });

  it("shows empty states for upcoming and past history tabs", async () => {
    mocks.listAdminEvents
      .mockResolvedValueOnce(historyPage([]))
      .mockResolvedValueOnce(historyPage([]));
    renderApp("/admin", adminUser);

    expect(await screen.findByText("No upcoming events yet")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("tab", { name: /Past/ }));
    expect(await screen.findByText("No past events")).toBeInTheDocument();
  });

  it("shows event-history errors", async () => {
    mocks.listAdminEvents.mockRejectedValueOnce(apiError("History unavailable"));
    renderApp("/admin", adminUser);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "History unavailable"
    );
  });

  it("navigates between pages and resets pagination when switching categories", async () => {
    const secondPageEvent = {
      ...eventFixture,
      id: "event-page-two",
      title: "Second page event"
    };
    const pastEvent = {
      ...eventFixture,
      id: "past-page-one",
      title: "Past page one",
      startsAt: "2020-06-18T19:00:00.000Z"
    };
    mocks.listAdminEvents
      .mockResolvedValueOnce(historyPage([eventFixture], 1, 11))
      .mockResolvedValueOnce(historyPage([secondPageEvent], 2, 11))
      .mockResolvedValueOnce(historyPage([eventFixture], 1, 11))
      .mockResolvedValueOnce(historyPage([pastEvent], 1, 1));
    renderApp("/admin", adminUser);

    expect(await screen.findByText("Rooftop Sessions")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(await screen.findByText("Second page event")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    expect(await screen.findByText("Rooftop Sessions")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Past" }));
    expect(await screen.findByText("Past page one")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
    expect(mocks.listAdminEvents).toHaveBeenLastCalledWith(
      { page: 1, limit: 10, timeframe: "past" },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("applies history filters and resets pagination to the first page", async () => {
    const secondPageEvent = {
      ...eventFixture,
      id: "filtered-event-page-two",
      title: "Unfiltered second page"
    };
    const filteredEvent = {
      ...eventFixture,
      id: "filtered-event",
      title: "Filtered history event"
    };
    mocks.listAdminEvents
      .mockResolvedValueOnce(historyPage([eventFixture], 1, 11))
      .mockResolvedValueOnce(historyPage([secondPageEvent], 2, 11))
      .mockResolvedValueOnce(historyPage([filteredEvent]));
    renderApp("/admin", adminUser);

    await screen.findByText("Rooftop Sessions");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Unfiltered second page");
    fireEvent.change(screen.getByLabelText("Event name"), {
      target: { value: "Filtered" }
    });
    fireEvent.change(screen.getByLabelText("From date"), {
      target: { value: "2032-06-18" }
    });
    fireEvent.change(screen.getByLabelText("To date"), {
      target: { value: "2032-06-20" }
    });
    fireEvent.click(screen.getByRole("button", { name: "Search history" }));

    expect(
      await screen.findByText("Filtered history event")
    ).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 1")).toBeInTheDocument();
    expect(mocks.listAdminEvents).toHaveBeenLastCalledWith(
      {
        name: "Filtered",
        startDate: "2032-06-18",
        endDate: "2032-06-20",
        page: 1,
        limit: 10,
        timeframe: "upcoming"
      },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("resets a category to page one when returning to it", async () => {
    const secondPageEvent = {
      ...eventFixture,
      id: "return-page-two",
      title: "Upcoming page two"
    };
    const pastEvent = {
      ...eventFixture,
      id: "return-past-one",
      title: "Past page one",
      startsAt: "2020-06-18T19:00:00.000Z"
    };
    mocks.listAdminEvents
      .mockResolvedValueOnce(historyPage([eventFixture], 1, 11))
      .mockResolvedValueOnce(historyPage([secondPageEvent], 2, 11))
      .mockResolvedValueOnce(historyPage([pastEvent]))
      .mockResolvedValueOnce(historyPage([eventFixture], 1, 11));
    renderApp("/admin", adminUser);

    await screen.findByText("Rooftop Sessions");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Upcoming page two");
    fireEvent.click(screen.getByRole("tab", { name: "Past" }));
    await screen.findByText("Past page one");
    fireEvent.click(screen.getByRole("tab", { name: "Upcoming" }));

    expect(await screen.findByText("Rooftop Sessions")).toBeInTheDocument();
    expect(screen.getByText("Page 1 of 2")).toBeInTheDocument();
    expect(mocks.listAdminEvents).toHaveBeenLastCalledWith(
      { page: 1, limit: 10, timeframe: "upcoming" },
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it("shows an empty state when a requested page has no remaining results", async () => {
    mocks.listAdminEvents
      .mockResolvedValueOnce(historyPage([eventFixture], 1, 11))
      .mockResolvedValueOnce(historyPage([], 2, 11));
    renderApp("/admin", adminUser);

    await screen.findByText("Rooftop Sessions");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    expect(await screen.findByText("No events on this page")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 2")).toBeInTheDocument();
  });

  it("ignores stale history results after switching categories", async () => {
    const staleEvent = { ...eventFixture, title: "Stale upcoming event" };
    const pastEvent = {
      ...eventFixture,
      title: "Fresh past event",
      startsAt: "2020-06-18T19:00:00.000Z"
    };
    let resolveUpcoming!: (page: AdminEventHistoryPage) => void;
    mocks.listAdminEvents
      .mockReturnValueOnce(
        new Promise<AdminEventHistoryPage>((resolve) => {
          resolveUpcoming = resolve;
        })
      )
      .mockResolvedValueOnce(historyPage([pastEvent]));
    renderApp("/admin", adminUser);

    fireEvent.click(screen.getByRole("tab", { name: "Past" }));
    expect(await screen.findByText("Fresh past event")).toBeInTheDocument();
    resolveUpcoming(historyPage([staleEvent]));

    await waitFor(() => {
      expect(screen.queryByText("Stale upcoming event")).not.toBeInTheDocument();
    });
  });

  it("creates an event with the backend's expected fields", async () => {
    renderApp("/admin/events/new", adminUser);
    fireEvent.change(screen.getByLabelText("Event code"), { target: { value: "NEW-2032" } });
    fireEvent.change(screen.getByLabelText("Event name"), { target: { value: "New Event" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Arts" } });
    fireEvent.change(screen.getByLabelText("Venue"), { target: { value: "Main Hall" } });
    fireEvent.change(screen.getByLabelText("Starts at"), { target: { value: "2032-07-01T18:30" } });
    fireEvent.change(screen.getByLabelText("Ticket price"), { target: { value: "12.50" } });
    fireEvent.change(screen.getByLabelText("Total seats"), { target: { value: "45" } });
    fireEvent.click(screen.getByRole("button", { name: "Create event" }));

    await waitFor(() => expect(mocks.createEvent).toHaveBeenCalledTimes(1));
    const submitted = mocks.createEvent.mock.calls[0][0] as Partial<CreateEventInput>;
    expect(submitted).toMatchObject({
      code: "NEW-2032",
      title: "New Event",
      category: "Arts",
      venue: "Main Hall",
      ticketPrice: 12.5,
      totalSeats: 45,
      endsAt: null
    });
    expect(submitted.startsAt).toMatch(/^2032-07-01T/);
  });

  it("edits an existing event", async () => {
    mocks.getAdminEvent.mockResolvedValueOnce(eventFixture);
    renderApp(`/admin/events/${eventFixture.id}/edit`, adminUser);
    const title = await screen.findByLabelText("Event name");
    expect(title).toHaveValue("Rooftop Sessions");
    fireEvent.change(title, { target: { value: "Rooftop Sessions Updated" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(mocks.updateEvent).toHaveBeenCalledWith(
      eventFixture.id,
      expect.objectContaining({ title: "Rooftop Sessions Updated" })
    ));
  });

  it("adds seats and deletes an event with confirmation", async () => {
    renderApp("/admin", adminUser);
    await screen.findByText("Rooftop Sessions");

    fireEvent.change(screen.getByLabelText("Add seats"), { target: { value: "8" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    await waitFor(() => expect(mocks.addEventSeats).toHaveBeenCalledWith(eventFixture.id, 8));

    fireEvent.click(screen.getByRole("button", { name: "Delete Rooftop Sessions" }));
    const dialog = screen.getByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete event" }));
    await waitFor(() => expect(mocks.deleteEvent).toHaveBeenCalledWith(eventFixture.id));
  });

  it("prevents invalid event input from reaching the API", async () => {
    renderApp("/admin/events/new", adminUser);
    fireEvent.change(screen.getByLabelText("Event code"), { target: { value: "NEW-2032" } });
    fireEvent.change(screen.getByLabelText("Event name"), { target: { value: "New Event" } });
    fireEvent.change(screen.getByLabelText("Category"), { target: { value: "Arts" } });
    fireEvent.change(screen.getByLabelText("Venue"), { target: { value: "Main Hall" } });
    fireEvent.change(screen.getByLabelText("Starts at"), { target: { value: "2032-07-01T18:30" } });
    fireEvent.change(screen.getByLabelText("Ticket price"), { target: { value: "-1" } });
    fireEvent.change(screen.getByLabelText("Total seats"), { target: { value: "0" } });
    fireEvent.submit(screen.getByRole("button", { name: "Create event" }).closest("form")!);

    expect(await screen.findByRole("alert")).toHaveTextContent("Complete all required fields");
    expect(mocks.createEvent).not.toHaveBeenCalled();
  });
});
