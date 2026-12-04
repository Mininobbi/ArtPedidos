-- Private single-user cloud snapshot for ArtPedidos.
-- Run in Supabase SQL Editor after creating your private account.
create table if not exists public.artpedidos_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.artpedidos_snapshots enable row level security;
revoke all on table public.artpedidos_snapshots from anon, authenticated;
grant select, insert, update on table public.artpedidos_snapshots to authenticated;

drop policy if exists "Only your account can read its ArtPedidos snapshot" on public.artpedidos_snapshots;
create policy "Only your account can read its ArtPedidos snapshot"
  on public.artpedidos_snapshots for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Only your account can create its ArtPedidos snapshot" on public.artpedidos_snapshots;
create policy "Only your account can create its ArtPedidos snapshot"
  on public.artpedidos_snapshots for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "Only your account can update its ArtPedidos snapshot" on public.artpedidos_snapshots;
create policy "Only your account can update its ArtPedidos snapshot"
  on public.artpedidos_snapshots for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
