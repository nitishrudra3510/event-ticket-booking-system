-- AlterTable
ALTER TABLE "Event" ADD COLUMN     "availableSeats" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'Uncategorized';

UPDATE "Event" SET "availableSeats" = "capacity";

ALTER TABLE "Event"
ADD CONSTRAINT "Event_capacity_positive_check" CHECK ("capacity" > 0),
ADD CONSTRAINT "Event_available_seats_bounds_check"
  CHECK ("availableSeats" >= 0 AND "availableSeats" <= "capacity");

-- CreateIndex
CREATE INDEX "Event_category_startsAt_idx" ON "Event"("category", "startsAt");
