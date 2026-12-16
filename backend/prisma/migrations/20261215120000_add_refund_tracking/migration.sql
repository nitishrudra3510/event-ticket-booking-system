ALTER TYPE "PaymentStatus" ADD VALUE 'REFUND_PENDING';

ALTER TABLE "Payment"
  ADD COLUMN "providerRefundId" TEXT,
  ADD COLUMN "refundedAt" TIMESTAMPTZ(3);

CREATE UNIQUE INDEX "Payment_providerRefundId_key"
  ON "Payment"("providerRefundId");
