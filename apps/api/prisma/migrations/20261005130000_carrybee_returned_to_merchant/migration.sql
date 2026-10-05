-- Parcel back with the merchant = order Returned (restocks). Only rows still on
-- the old default are changed; mappings an org customised are left alone.
UPDATE "CourierStatusMap"
SET "crmStatus" = 'returned'
WHERE "provider" = 'carrybee'
  AND "slug" = 'returned_to_merchant'
  AND "crmStatus" = 'rts_carrybee';
