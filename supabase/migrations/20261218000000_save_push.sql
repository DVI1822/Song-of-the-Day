-- TopTrack: saves on your own song, and a notification when someone saves it.
--
-- Who saved: on your own song you see who saved it to their Globe and when
-- (post_saves). Only you, the poster, can ask; nobody else can see who saved
-- a song, and you still only see your own saves list.
--
-- Push: "Dana saved your song to their Globe", the moment it happens, with
-- the song underneath. Once per person per song: taking it out and saving it
-- again doesn't send it twice. Nothing from someone you've blocked. It has
-- its own switch in Settings > Notifications ("Saves").
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create or replace function public.post_saves(p_post uuid)
returns table (saver_id uuid, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select s.user_id, s.created_at
  from public.saves s
  join public.posts p on p.id = s.post_id
  where s.post_id = p_post
    and p.user_id = auth.uid()
    and s.user_id not in (select public.hidden_people())
  order by s.created_at desc;
$$;

revoke all on function public.post_saves(uuid) from public, anon;
grant execute on function public.post_saves(uuid) to authenticated;

create table if not exists public.push_saved (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id uuid not null references public.posts (id) on delete cascade,
  primary key (user_id, post_id)
);
alter table public.push_saved enable row level security;
revoke all on public.push_saved from anon, authenticated;

create or replace function public.push_save() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.push_config;
  post public.posts;
  who text;
  batch jsonb;
begin
  select * into cfg from public.push_config limit 1;
  select * into post from public.posts p where p.id = new.post_id;
  if cfg is null or post is null or post.user_id = new.user_id
    or exists (select 1 from public.blocks b where b.blocker_id = post.user_id and b.blocked_id = new.user_id) then
    return null;
  end if;
  insert into public.push_saved (user_id, post_id) values (new.user_id, new.post_id)
    on conflict do nothing;
  if not found then
    return null;
  end if;
  select pr.display_name into who from public.profiles pr where pr.id = new.user_id;
  select jsonb_agg(jsonb_build_object(
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'kind', 'reaction',
      'title', coalesce(who, 'Someone') || ' saved your song to their Globe',
      'body', post.title || ' · ' || post.artist,
      'tag', 'saved-' || post.id || '-' || new.user_id))
    into batch
    from public.push_subs s
    where s.user_id = post.user_id;
  if batch is not null then
    perform net.http_post(
      url := cfg.url,
      headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', cfg.secret),
      body := jsonb_build_object('subs', batch)
    );
  end if;
  return null;
end;
$$;

revoke all on function public.push_save() from public, anon, authenticated;

drop trigger if exists saves_push on public.saves;
create trigger saves_push after insert on public.saves
  for each row execute function public.push_save();

-- the new switch in Settings > Notifications
alter table public.push_prefs drop constraint if exists push_prefs_off_check;
alter table public.push_prefs add constraint push_prefs_off_check
  check (off <@ array['post', 'friend', 'reaction', 'saved', 'crowned', 'lol', 'nudge', 'crownnudge']::text[]);
