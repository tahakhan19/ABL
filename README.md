# ARMMS â€” Al-Razzaq Manufacturing Management System

Manufacturing and outsourced fitment tracking for plugs, bullets, workers and finished goods.

## Current build

The first slice includes the responsive dashboard shell and the initial PostgreSQL schema. Product variations are created from the 6FT, N50 and ZL catalog with configurable colors, logo status and quality. Plug receipts and actual bullet batches are entered from the single Inventory screen. The dashboard intentionally displays no stock quantities until Supabase is configured; product specifications in the migration are configuration, not inventory.

## Setup

1. Create or select the Supabase project for ARMMS.
2. Apply `supabase/migrations/202612270001_armms_foundation.sql` using the Supabase SQL editor or CLI.
3. In Supabase Authentication, create the initial staff login. Add its user ID to `public.user_profiles` as the owner, for example: `insert into public.user_profiles (id, full_name, role) values ('AUTH_USER_UUID', 'Owner', 'owner');`.
4. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to Vercel for Production, Preview and Development, then redeploy.
5. Install dependencies with `npm install`; run `npm run dev` locally or `npm run build` for a production build.

Inventory forms use authenticated database functions. Plug receipts create a challan, receipt, receipt line and stock movement in one transaction. Bullet receipts record the actual batch count in the same way. Staff can read catalog and inventory records; the database functions validate roles before catalog changes or stock posting.

