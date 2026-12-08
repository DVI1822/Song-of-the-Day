-- TopTrack: a push when someone crowns your song, and the crown reminder at
-- 7 PM instead of 6 PM.
--
-- Crowned: the moment someone on your globe crowns your song you hear about
-- it, without their name (who crowned you still shows only once the day is
-- over, like the points). Moving a crown away and back doesn't send it twice.
--
-- 7 PM: if you've posted but not crowned, "Who gets your crown today?". If
-- you haven't posted yet and someone on your globe has, it tells you to post
-- your own TopTrack first so you can crown theirs. Noon and 9 PM stay as they
-- are.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create table if not exists public.push_crowned (
  voter_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  post_id uuid not null references public.posts (id) on delete cascade,
  primary key (voter_id, day, post_id)
);
alter table public.push_crowned enable row level security;
revoke all on public.push_crowned from anon, authenticated;

create or replace function public.push_crown() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.push_config;
  post public.posts;
  batch jsonb;
begin
  select * into cfg from public.push_config limit 1;
  select * into post from public.posts p where p.id = new.post_id;
  if cfg is null or post is null or post.user_id = new.voter_id then
    return null;
  end if;
  insert into public.push_crowned (voter_id, day, post_id) values (new.voter_id, new.day, new.post_id)
    on conflict do nothing;
  if not found then
    return null;
  end if;
  select jsonb_agg(jsonb_build_object(
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'kind', 'reaction', 'title', 'Someone crowned your song 👑',
      'body', post.title || ' · ' || post.artist || '. You''ll see who in the morning.',
      'tag', 'crowned-' || post.id))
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

revoke all on function public.push_crown() from public, anon, authenticated;

drop trigger if exists votes_push on public.votes;
create trigger votes_push after insert on public.votes
  for each row execute function public.push_crown();

create or replace function public.push_tick() returns void
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.push_config;
  batch jsonb;
begin
  select * into cfg from public.push_config limit 1;
  if cfg is null then
    return;
  end if;
  with subs as (
    select s.endpoint, s.p256dh, s.auth, s.user_id,
           extract(hour from now() at time zone pr.timezone)::int as hr,
           (now() at time zone pr.timezone)::date as today
    from public.push_subs s
    join public.profiles pr on pr.id = s.user_id
    where extract(hour from now() at time zone pr.timezone) in (12, 19, 21)
  ), due as (
    select u.*,
           exists (
             select 1 from public.posts p
             where p.user_id = u.user_id and p.day = u.today
           ) as posted,
           exists (
             select 1 from public.votes v where v.voter_id = u.user_id and v.day = u.today
           ) as crowned,
           -- a song on your globe that's up for crowning today
           exists (
             select 1
             from public.follows f
             join public.posts p on p.user_id = f.following_id
             join public.profiles fp on fp.id = f.following_id
             where f.follower_id = u.user_id
               and f.following_id <> u.user_id
               and p.day = (now() at time zone coalesce(fp.timezone, 'UTC'))::date
               and not exists (
                 select 1 from public.hidden_songs h
                 where h.user_id = u.user_id and h.hidden_id = f.following_id
               )
               and not exists (
                 select 1 from public.blocks b
                 where (b.blocker_id = u.user_id and b.blocked_id = f.following_id)
                    or (b.blocker_id = f.following_id and b.blocked_id = u.user_id)
               )
           ) as crownable
    from subs u
  )
  select jsonb_agg(jsonb_build_object(
      'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth,
      'kind', case
        when d.hr = 12 then 'noon'
        when d.hr = 21 then 'night'
        when d.posted then 'crown'
        else 'crownpost' end))
    into batch
    from due d
    where (d.hr in (12, 21) and not d.posted)
       or (d.hr = 19 and not d.crowned and d.crownable);
  if batch is null then
    return;
  end if;
  perform net.http_post(
    url := cfg.url,
    headers := jsonb_build_object('content-type', 'application/json', 'x-push-secret', cfg.secret),
    body := jsonb_build_object('subs', batch)
  );
end;
$$;

revoke all on function public.push_tick() from public, anon, authenticated;
