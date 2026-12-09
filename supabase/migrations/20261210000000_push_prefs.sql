-- Notification switches (Settings > Notifications). Each person can turn
-- off kinds of push. /api/push/send asks push_muted() which of the phones
-- it's about to send to have turned that kind off, and skips them, so none
-- of the existing push functions change.
--
-- Kinds: post (a friend posted), reaction (likes and notes on your song),
-- crowned (someone crowned your song), lol (laughs at your repeat),
-- nudge (noon and 9 PM "post your song"), crownnudge (7 PM "crown a song").

create table if not exists public.push_prefs (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  off text[] not null default '{}'
    check (off <@ array['post', 'reaction', 'crowned', 'lol', 'nudge', 'crownnudge']::text[]),
  updated_at timestamptz not null default now()
);

alter table public.push_prefs enable row level security;

drop policy if exists "own push prefs" on public.push_prefs;
create policy "own push prefs" on public.push_prefs
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- For the send route, signed with the push secret like push_gone: of these
-- phones, which belong to someone who turned this kind off.
create or replace function public.push_muted(key text, endpoints text[], kind text) returns text[]
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.push_config c where c.secret = key) then
    raise exception 'Not allowed' using errcode = 'P0001';
  end if;
  return coalesce((
    select array_agg(s.endpoint)
    from public.push_subs s
    join public.push_prefs p on p.user_id = s.user_id
    where s.endpoint = any (endpoints) and kind = any (p.off)
  ), '{}');
end;
$$;

revoke all on function public.push_muted(text, text[], text) from public;
grant execute on function public.push_muted(text, text[], text) to anon, authenticated;
