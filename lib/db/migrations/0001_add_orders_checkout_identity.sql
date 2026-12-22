-- Checkout identity snapshot used to bind a pre-order to the provider offer
-- that was shown before the customer was redirected.
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "checkout_identity" varchar(255);