-- Per-status order agent routing rules (team auto split / specific member)
ALTER TABLE "OrgRoutingConfig" ADD COLUMN "statusRules" JSONB NOT NULL DEFAULT '[]';
