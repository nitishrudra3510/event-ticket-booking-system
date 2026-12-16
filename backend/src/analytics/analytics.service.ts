import type { PrismaClient } from "../generated/prisma/client";

export class AnalyticsService {
  constructor(private readonly prisma: PrismaClient) {}

  async getSummary() {
    const [
      totalBookings,
      confirmedBookings,
      cancelledBookings,
      pendingPayments,
      refundsNeedingAttention,
      successfulPayments,
      eventRows
    ] = await Promise.all([
      this.prisma.booking.count(),
      this.prisma.booking.count({ where: { status: "CONFIRMED" } }),
      this.prisma.booking.count({ where: { status: "CANCELLED" } }),
      this.prisma.payment.count({
        where: { status: { in: ["CREATED", "PENDING"] } }
      }),
      this.prisma.payment.count({
        where: { status: { in: ["REFUND_REQUIRED", "REFUND_PENDING"] } }
      }),
      this.prisma.payment.aggregate({
        where: { status: "SUCCESS" },
        _sum: { amount: true }
      }),
      this.prisma.event.findMany({
        select: {
          id: true,
          title: true,
          _count: {
            select: { bookings: { where: { status: "CONFIRMED" } } }
          }
        },
        orderBy: { title: "asc" }
      })
    ]);

    return {
      totalBookings,
      confirmedBookings,
      cancelledBookings,
      pendingPayments,
      refundsNeedingAttention,
      totalSuccessfulPaymentRevenue: successfulPayments._sum.amount?.toNumber() ?? 0,
      eventPerformance: eventRows.map((event) => ({
        eventId: event.id,
        title: event.title,
        bookings: event._count.bookings
      }))
    };
  }
}
