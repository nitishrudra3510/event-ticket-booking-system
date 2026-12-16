CREATE TYPE "PaymentStatus" AS ENUM ('CREATED', 'PENDING', 'SUCCESS', 'FAILED', 'REFUNDED');
CREATE TYPE "TicketStatus" AS ENUM ('ACTIVE', 'CHECKED_IN', 'CANCELLED', 'REFUNDED', 'EXPIRED');
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');
CREATE TYPE "NotificationType" AS ENUM ('BOOKING_CONFIRMED', 'PAYMENT_CONFIRMED', 'BOOKING_CANCELLED', 'PAYMENT_FAILED');

ALTER TABLE "Booking"
  ADD COLUMN "bookingReference" TEXT;

UPDATE "Booking"
SET "bookingReference" = 'BK-' || upper(substr(replace("id"::text, '-', ''), 1, 12))
WHERE "bookingReference" IS NULL;

ALTER TABLE "Booking"
  ALTER COLUMN "bookingReference" SET NOT NULL;

CREATE UNIQUE INDEX "Booking_bookingReference_key"
  ON "Booking"("bookingReference");

CREATE TABLE "Payment" (
  "id" UUID NOT NULL,
  "bookingId" UUID NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'RAZORPAY',
  "providerOrderId" TEXT NOT NULL,
  "providerPaymentId" TEXT,
  "amount" DECIMAL(10,2) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'INR',
  "status" "PaymentStatus" NOT NULL DEFAULT 'CREATED',
  "failureCode" TEXT,
  "failureDescription" TEXT,
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Payment_bookingId_key" ON "Payment"("bookingId");
CREATE UNIQUE INDEX "Payment_providerOrderId_key" ON "Payment"("providerOrderId");
CREATE UNIQUE INDEX "Payment_providerPaymentId_key" ON "Payment"("providerPaymentId");
CREATE INDEX "Payment_status_createdAt_idx" ON "Payment"("status", "createdAt");
CREATE INDEX "Payment_providerPaymentId_idx" ON "Payment"("providerPaymentId");

ALTER TABLE "Payment"
  ADD CONSTRAINT "Payment_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "Ticket" (
  "id" UUID NOT NULL,
  "bookingId" UUID NOT NULL,
  "token" TEXT NOT NULL,
  "status" "TicketStatus" NOT NULL DEFAULT 'ACTIVE',
  "checkedInAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "Ticket_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Ticket_bookingId_key" ON "Ticket"("bookingId");
CREATE UNIQUE INDEX "Ticket_token_key" ON "Ticket"("token");
CREATE INDEX "Ticket_status_idx" ON "Ticket"("status");

ALTER TABLE "Ticket"
  ADD CONSTRAINT "Ticket_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "EmailNotification" (
  "id" UUID NOT NULL,
  "bookingId" UUID NOT NULL,
  "type" "NotificationType" NOT NULL,
  "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "recipient" TEXT NOT NULL,
  "providerMessageId" TEXT,
  "lastError" TEXT,
  "sentAt" TIMESTAMPTZ(3),
  "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "EmailNotification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EmailNotification_bookingId_type_idx"
  ON "EmailNotification"("bookingId", "type");
CREATE INDEX "EmailNotification_status_createdAt_idx"
  ON "EmailNotification"("status", "createdAt");

ALTER TABLE "EmailNotification"
  ADD CONSTRAINT "EmailNotification_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PaymentWebhookEvent" (
  "id" UUID NOT NULL,
  "provider" TEXT NOT NULL DEFAULT 'RAZORPAY',
  "eventId" TEXT NOT NULL,
  "providerPaymentId" TEXT,
  "providerOrderId" TEXT,
  "processedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PaymentWebhookEvent_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PaymentWebhookEvent_provider_eventId_key"
  ON "PaymentWebhookEvent"("provider", "eventId");
CREATE INDEX "PaymentWebhookEvent_providerOrderId_idx"
  ON "PaymentWebhookEvent"("providerOrderId");
CREATE INDEX "PaymentWebhookEvent_providerPaymentId_idx"
  ON "PaymentWebhookEvent"("providerPaymentId");
