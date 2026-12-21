-- Remember when Review & merge was emptied so old missing ids stay hidden.
ALTER TABLE "BizmationImportConfig"
ADD COLUMN IF NOT EXISTS "reviewClearedAt" TIMESTAMP(3);
