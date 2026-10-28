ALTER TABLE "SiteSettings" ADD COLUMN "refundPolicy" TEXT NOT NULL DEFAULT '';
ALTER TABLE "Order" ADD COLUMN "refundPolicySnapshot" TEXT NOT NULL DEFAULT '';

-- Existing settings have no recorded policy. Require an explicit operator
-- decision before accepting new orders; preserve all historical order terms.
UPDATE "SiteSettings" SET "checkoutEnabled" = false WHERE "refundPolicy" = '';
