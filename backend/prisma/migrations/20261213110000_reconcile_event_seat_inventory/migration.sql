BEGIN;

LOCK TABLE "Event" IN SHARE ROW EXCLUSIVE MODE;

UPDATE "Event" AS event
SET "availableSeats" = GREATEST(
  0,
  event."capacity" - COALESCE(
    (
      SELECT SUM(booking."quantity")
      FROM "Booking" AS booking
      WHERE booking."eventId" = event."id"
        AND booking."status" = 'CONFIRMED'
    ),
    0
  )
)::INTEGER;

COMMIT;
