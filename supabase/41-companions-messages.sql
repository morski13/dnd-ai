-- =====================================================================
-- D&D AI — 41: companions on the character sheet, and private messages (2026-12-13). Safe to run again.
-- Paste into Supabase → SQL Editor → Run.
-- =====================================================================

-- 1. Companions: a pet, familiar, beast companion, steed, sidekick or summon that belongs to a character
--    (lib/companions.ts). Same rule as the rest of the character: the owner or the DM changes it.
alter table public.characters add column if not exists companions jsonb not null default '[]'::jsonb;

-- 2. Private messages between two people in the same campaign (DM ↔ player, or player ↔ player).
--    Only the sender and the receiver can read a message; nobody else, not even the DM.
create table if not exists public.messages (
  id          uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns(id) on delete cascade,
  from_user   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  to_user     uuid not null references public.profiles(id) on delete cascade,
  body        text not null check (length(body) between 1 and 2000),
  read_at     timestamptz,
  created_at  timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists messages_to_idx on public.messages (to_user, campaign_id, created_at desc);
create index if not exists messages_from_idx on public.messages (from_user, campaign_id, created_at desc);

alter table public.messages enable row level security;

drop policy if exists "messages: read own" on public.messages;
create policy "messages: read own" on public.messages for select to authenticated
  using (from_user = (select auth.uid()) or to_user = (select auth.uid()));

-- you send as yourself, to someone who is in the same campaign as you
drop policy if exists "messages: send" on public.messages;
create policy "messages: send" on public.messages for insert to authenticated
  with check (
    from_user = (select auth.uid())
    and public.is_member(campaign_id)
    and exists (select 1 from public.campaign_members m where m.campaign_id = messages.campaign_id and m.user_id = messages.to_user)
  );

-- the receiver marks it read (nothing else can change)
drop policy if exists "messages: mark read" on public.messages;
create policy "messages: mark read" on public.messages for update to authenticated
  using (to_user = (select auth.uid())) with check (to_user = (select auth.uid()));

-- the sender can take back a message
drop policy if exists "messages: delete own" on public.messages;
create policy "messages: delete own" on public.messages for delete to authenticated
  using (from_user = (select auth.uid()));

-- Supabase gives new tables full rights by default: take them back, then allow only reading, sending,
-- deleting your own, and changing read_at (so a receiver can't edit what was said)
revoke all on public.messages from anon, authenticated;
grant select, insert, delete on public.messages to authenticated;
grant update (read_at) on public.messages to authenticated;

-- live: a new message shows up without reloading (Realtime still applies the read policy above)
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'messages') then
    alter publication supabase_realtime add table public.messages;
  end if;
end $$;

select 'Companions and messages ready' as result;
