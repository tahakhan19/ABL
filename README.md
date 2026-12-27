# ARMMS â€” Al-Razzaq Manufacturing Management System

Manufacturing and outsourced fitment tracking for plugs, bullets, workers and finished goods.

## Current build

Product names are user-created (for example, `650`) with a color, logo and quality variation. Inventory plug receipts capture the selected product, pieces per bag, number of bags and vendor; total pieces are calculated and displayed. Bullet batches are entered on the same screen with their actual count and vendor. The dashboard intentionally displays no stock quantities until Supabase is configured; product specifications in the migration are configuration, not inventory.

## Setup

1. Create or select the Supabase project for ARMMS.
2. Apply migrations in order: `202612270001_armms_foundation.sql`, `202612270002_custom_products_and_vendors.sql`, and `202612270003_refresh_product_rpc.sql`. If the first two have already been applied, apply only `003` to refresh the product RPC.
3. Connect the existing Supabase project to the `abl1` Vercel project through the Supabase Vercel integration. Confirm `NEXT_PUBLIC_SUPABASE_URL` and either `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` or `NEXT_PUBLIC_SUPABASE_ANON_KEY` are synced.
4. In Supabase Authentication, create the initial staff login. Add its user ID to `public.user_profiles` as the owner, for example: `insert into public.user_profiles (id, full_name, role) values ('AUTH_USER_UUID', 'Owner', 'owner');`.
5. Redeploy `abl1` after the environment variables have synced.
6. Install dependencies with `npm install`; run `npm run dev` locally or `npm run build` for a production build.

Inventory forms use authenticated database functions. Plug receipts create a challan, receipt, receipt line and stock movement in one transaction. Bullet receipts record the actual batch count in the same way. Staff can read catalog and inventory records; the database functions validate roles before catalog changes or stock posting.

