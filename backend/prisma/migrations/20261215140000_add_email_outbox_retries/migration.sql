ALTER TYPE "NotificationStatus" ADD VALUE 'PROCESSING';
ALTER TYPE "NotificationType" ADD VALUE 'PAYMENT_REFUNDED';
ALTER TYPE "NotificationType" ADD VALUE 'REFUND_PENDING';
ALTER TYPE "NotificationType" ADD VALUE 'REFUND_REQUIRED';
ALTER TYPE "NotificationType" ADD VALUE 'REFUND_FAILED';

ALTER TABLE "EmailNotification"
  ADD COLUMN "eventKey" TEXT,
  ADD COLUMN "nextAttemptAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN "processingAt" TIMESTAMPTZ(3);

WITH ranked AS (
  SELECT
    "id",
    "bookingId",
    "type",
    row_number() OVER (
      PARTITION BY "bookingId", "type"
      ORDER BY
        CASE "status"
          WHEN 'SENT' THEN 0
          WHEN 'PENDING' THEN 1
          ELSE 2
        END,
        "createdAt",
        "id"
    ) AS position
  FROM "EmailNotification"
)
UPDATE "EmailNotification" AS notification
SET
  "eventKey" = CASE
    WHEN ranked.position = 1
      THEN 'event:' || ranked."type"::text || ':' || ranked."bookingId"::text
    ELSE 'legacy:' || ranked."id"::text
  END,
  "status" = CASE
    WHEN ranked.position > 1 AND notification."status" = 'PENDING'
      THEN 'FAILED'::"NotificationStatus"
    ELSE notification."status"
  END,
  "lastError" = CASE
    WHEN ranked.position > 1 AND notification."status" = 'PENDING'
      THEN 'Superseded duplicate legacy notification'
    ELSE notification."lastError"
  END
FROM ranked
WHERE notification."id" = ranked."id";

ALTER TABLE "EmailNotification"
  ALTER COLUMN "eventKey" SET NOT NULL;

CREATE UNIQUE INDEX "EmailNotification_eventKey_key"
  ON "EmailNotification"("eventKey");
CREATE INDEX "EmailNotification_status_nextAttemptAt_createdAt_idx"
  ON "EmailNotification"("status", "nextAttemptAt", "createdAt");
