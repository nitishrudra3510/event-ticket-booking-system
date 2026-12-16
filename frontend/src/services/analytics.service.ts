import { api } from "./api";

export interface AnalyticsSummary {
  totalBookings: number;
  confirmedBookings: number;
  cancelledBookings: number;
  pendingPayments: number;
  refundsNeedingAttention: number;
  totalSuccessfulPaymentRevenue: number;
  eventPerformance: Array<{
    eventId: string;
    title: string;
    bookings: number;
  }>;
}

export async function getAdminAnalytics(): Promise<AnalyticsSummary> {
  const response = await api.get<{ data: AnalyticsSummary }>(
    "/admin/analytics"
  );
  return response.data.data;
}
