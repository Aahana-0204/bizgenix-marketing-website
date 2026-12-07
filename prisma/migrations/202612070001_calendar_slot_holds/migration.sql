ALTER TABLE "CalendarReservation"
  ALTER COLUMN "leadId" DROP NOT NULL,
  ADD COLUMN "holdExpiresAt" TIMESTAMP(3),
  ADD CONSTRAINT "CalendarReservation_hold_state_check" CHECK (
    ("status" = 'HELD' AND "leadId" IS NULL AND "holdExpiresAt" IS NOT NULL)
    OR ("status" <> 'HELD' AND "leadId" IS NOT NULL AND "holdExpiresAt" IS NULL)
  );

CREATE INDEX "CalendarReservation_status_holdExpiresAt_idx"
  ON "CalendarReservation"("status", "holdExpiresAt");
CREATE INDEX "CalendarReservation_leadId_endAt_idx"
  ON "CalendarReservation"("leadId", "endAt");
CREATE INDEX "Lead_phoneE164_idx" ON "Lead"("phoneE164");
