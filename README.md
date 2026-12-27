# ARMMS â€” Al-Razzaq Manufacturing Management System

Manufacturing and outsourced fitment tracking for plugs, bullets, workers and finished goods.

## Current build

The first slice includes the responsive dashboard shell and the initial PostgreSQL schema. The dashboard intentionally displays no stock quantities until Supabase is configured; product specifications in the migration are configuration, not inventory.

## Setup

1. Create or select the Supabase project for ARMMS.
2. Apply `supabase/migrations/202612270001_armms_foundation.sql` using the Supabase SQL editor or CLI.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to the Vercel project environment.
4. Install dependencies with `npm install`; run `npm run dev` locally or `npm run build` for a production build.

The next implementation phase adds authenticated server-side posting operations. Do not grant client write access to inventory tables: posted stock and worker balances must be written atomically by those operations.

