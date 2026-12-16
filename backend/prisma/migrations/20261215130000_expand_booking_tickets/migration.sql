ALTER TABLE "Ticket"
  ADD COLUMN "ticketNumber" INTEGER NOT NULL DEFAULT 1;

DROP INDEX "Ticket_bookingId_key";

CREATE INDEX "Ticket_bookingId_idx" ON "Ticket"("bookingId");
CREATE UNIQUE INDEX "Ticket_bookingId_ticketNumber_key"
  ON "Ticket"("bookingId", "ticketNumber");

INSERT INTO "Ticket" (
  "id",
  "bookingId",
  "ticketNumber",
  "token",
  "status",
  "checkedInAt",
  "createdAt",
  "updatedAt"
)
SELECT
  gen_random_uuid(),
  existing."bookingId",
  ticket_number,
  gen_random_uuid()::text,
  existing."status",
  existing."checkedInAt",
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
FROM "Ticket" AS existing
JOIN "Booking" AS booking ON booking."id" = existing."bookingId"
CROSS JOIN LATERAL generate_series(2, booking."quantity") AS ticket_number;
