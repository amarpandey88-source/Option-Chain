-- Run once in the Supabase SQL Editor for the free-tier mobile sync store.
-- This table stores only explicitly published signals and journal snapshots.
-- Never store FYERS credentials, OAuth tokens, broker settings, or secrets here.

create table if not exists public.ocp_mobile_sync (
  kind text not null check (kind in ('signal', 'journal')),
  id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (kind, id)
);

create index if not exists ocp_mobile_sync_kind_updated_idx
  on public.ocp_mobile_sync (kind, updated_at desc);

alter table public.ocp_mobile_sync enable row level security;

-- No anon/authenticated policies are intentionally created. Access is only
-- through the Next.js server using the service-role key, which must remain
-- server-side and must never be included in the Android APK.
