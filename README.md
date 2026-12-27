# ARMMS â€” Al-Razzaq Manufacturing Management System

Manufacturing and outsourced fitment tracking for plugs, bullets, workers and finished goods.

## Current build

Product names are user-created (for example, `650`) with a color, logo and quality variation. Inventory plug receipts capture the selected product, pieces per bag, number of bags and vendor; total pieces are calculated and displayed. Bullet batches are entered on the same screen with their actual count and vendor. The dashboard intentionally displays no stock quantities until Supabase is configured; product specifications in the migration are configuration, not inventory.

## Setup

1. Create or select the Supabase project for ARMMS.
2. Apply both migrations in order: `supabase/migrations/202612270001_armms_foundation.sql`, then `supabase/migrations/202612270002_custom_products_and_vendors.sql`. If a project already applied the first migration, apply only the second one.
3. In Supabase Authentication, create the initial staff login. Add its user ID to `public.user_profiles` as the owner, for example: `insert into public.user_profiles (id, full_name, role) values ('AUTH_USER_UUID', 'Owner', 'owner');`.
4. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to Vercel for Production, Preview and Development, then redeploy.
5. Install dependencies with `npm install`; run `npm run dev` locally or `npm run build` for a production build.

Inventory forms use authenticated database functions. Plug receipts create a challan, receipt, receipt line and stock movement in one transaction. Bullet receipts record the actual batch count in the same way. Staff can read catalog and inventory records; the database functions validate roles before catalog changes or stock posting.

