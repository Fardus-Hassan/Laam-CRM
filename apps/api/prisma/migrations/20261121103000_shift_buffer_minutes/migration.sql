-- Per-shift late buffer (grace) minutes. Existing rows get 10 (matches default org policy).
ALTER TABLE "ShiftTemplates"
ADD COLUMN IF NOT EXISTS "bufferMinutes" INTEGER NOT NULL DEFAULT 10;
