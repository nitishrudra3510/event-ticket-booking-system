import { api } from "./api";

declare global {
  interface Window {
    Razorpay?: new (options: {
      key: string;
      amount: number;
      currency: string;
      name: string;
      description: string;
      order_id: string;
      handler: (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => void | Promise<void>;
      modal?: { ondismiss?: () => void };
    }) => { open: () => void };
  }
}

interface PaymentOrderResponse {
  data: {
    order: {
      orderId: string;
      amount: number;
      currency: string;
      bookingReference: string;
      keyId: string | null;
    };
  };
}

interface PaymentVerificationResponse {
  data: {
    bookingId: string;
    ticketToken: string;
  };
}

export interface AdminRefundRequest {
  paymentId: string;
  status: "REFUND_REQUIRED" | "REFUND_PENDING";
  amount: number;
  currency: string;
  bookingReference: string;
  eventTitle: string;
  quantity: number;
  updatedAt: string;
}

interface AdminRefundsResponse {
  data: { refunds: AdminRefundRequest[] };
}

interface RefundResponse {
  data: { paymentId: string; status: "REFUND_PENDING" | "REFUNDED" };
}

export async function createPaymentOrder(
  bookingId: string
): Promise<PaymentOrderResponse["data"]["order"]> {
  const response = await api.post<PaymentOrderResponse>(
    `/payments/orders/${bookingId}`
  );
  return response.data.data.order;
}

export async function verifyPayment(input: {
  orderId: string;
  paymentId: string;
  signature: string;
}): Promise<PaymentVerificationResponse["data"]> {
  const response = await api.post<PaymentVerificationResponse>(
    "/payments/verify",
    input
  );
  return response.data.data;
}

export async function getAdminRefunds(): Promise<AdminRefundRequest[]> {
  const response = await api.get<AdminRefundsResponse>("/payments/refunds/required");
  return response.data.data.refunds;
}

export async function refundPayment(
  paymentId: string
): Promise<RefundResponse["data"]> {
  const response = await api.post<RefundResponse>(
    `/payments/${encodeURIComponent(paymentId)}/refund`
  );
  return response.data.data;
}

export async function reconcileRefund(
  paymentId: string
): Promise<{
  paymentId: string;
  status: "REFUND_PENDING" | "REFUNDED";
  providerRefundId: string | null;
}> {
  const response = await api.post<{
    data: {
      paymentId: string;
      status: "REFUND_PENDING" | "REFUNDED";
      providerRefundId: string | null;
    };
  }>(`/payments/${encodeURIComponent(paymentId)}/refund/reconcile`);
  return response.data.data;
}

export async function loadRazorpayCheckout(): Promise<boolean> {
  if (window.Razorpay) return true;
  return new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}
