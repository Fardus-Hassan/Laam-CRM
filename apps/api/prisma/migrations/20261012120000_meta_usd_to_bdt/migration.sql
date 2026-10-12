-- Meta amounts stay in USD. This rate turns them into taka for the org.
ALTER TABLE "MetaAdsSettings" ADD COLUMN "usdToBdt" DECIMAL(10,2);
