-- The dunce cap: posting a song you've already posted on an earlier day.
--
-- posts.repeat is set when the song goes up: the same link, or the same
-- title and artist, as one of your own songs from an earlier day. Only your
-- own songs count, not your friends' (Derek, 2026-12-09). A repeat wears the
-- dunce cap and the REPEAT tape for the day, can't be crowned, and gets
-- "lol"s instead: one per person, never on your own song, only on today's
-- repeats.
--
-- Pushes: when someone laughs at your repeat you hear about it (first lol,
-- then every fifth), and the 7 PM crown reminder skips repeats. Needs
-- 20261208000000_crown_push_7pm.sql first.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

alter table public.posts add column if not exists repeat boolean not null default false;

create or replace function public.mark_repeat()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.repeat := exists (
    select 1 from public.posts p
    where p.user_id = new.user_id
      and p.day < new.day
      and (
        p.song_url = new.song_url
        or (lower(btrim(p.title)) = lower(btrim(new.title)) and lower(btrim(p.artist)) = lower(btrim(new.artist)))
      )
  );
  return new;
end;
$$;

drop trigger if exists posts_mark_repeat on public.posts;
create trigger posts_mark_repeat
  before insert or update of song_url, title, artist on public.posts
  for each row execute function public.mark_repeat();

-- today's songs that are already up
update public.posts p set repeat = exists (
  select 1 from public.posts q
  where q.user_id = p.user_id and q.day < p.day
    and (q.song_url = p.song_url
         or (lower(btrim(q.title)) = lower(btrim(p.title)) and lower(btrim(q.artist)) = lower(btrim(p.artist))))
)
where p.day >= current_date - 1;

-- A repeat can't be anyone's TopTrack: crowns already on one go.
delete from public.votes v using public.posts p where p.id = v.post_id and p.repeat;

-- lol: laughing at a repeat
create table if not exists public.lols (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);
create index if not exists lols_user_idx on public.lols (user_id);

alter table public.lols enable row level security;

drop policy if exists "Lols follow their song" on public.lols;
create policy "Lols follow their song" on public.lols
  for select using (
    public.can_view()
    and user_id not in (select public.hidden_people())
    and post_id in (select p.id from public.posts p)
  );
drop policy if exists "Lol at others' repeats today" on public.lols;
create policy "Lol at others' repeats today" on public.lols
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and post_id in (
      select p.id from public.posts p
      where p.repeat and p.user_id <> (select auth.uid()) and p.day = public.current_day(p.user_id)
    )
  );
drop policy if exists "Take back your lol" on public.lols;
create policy "Take back your lol" on public.lols
  for delete to authenticated using (user_id = (select auth.uid()));

grant select on public.lols to anon, authenticated;
grant insert, delete on public.lols to authenticated;

-- pick_song, as before (20261114000000_toptrack_pick.sql), plus: no repeats.
create or replace function public.pick_song(p_post uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  today date;
  poster uuid;
  rep boolean;
begin
  if me is null then
    raise exception 'Sign in to pick your TopTrack.' using errcode = 'P0001';
  end if;
  today := public.current_day(me);

  if p_post is null then
    delete from public.votes v where v.voter_id = me and v.day = today;
    return;
  end if;

  if not exists (select 1 from public.posts p where p.user_id = me and p.day = today) then
    raise exception 'Post your song first, then pick your TopTrack.' using errcode = 'P0001';
  end if;

  select p.user_id, p.repeat into poster, rep
  from public.posts p
  where p.id = p_post and p.day = public.current_day(p.user_id);
  if poster is null then
    raise exception 'That song isn''t up today.' using errcode = 'P0001';
  end if;
  if poster = me then
    raise exception 'You can''t pick your own song.' using errcode = 'P0001';
  end if;
  if rep then
    raise exception 'That''s a repeat. Repeats can''t be crowned.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from public.follows f where f.follower_id = me and f.following_id = poster)
     or poster in (select public.hidden_people()) then
    raise exception 'Only songs on your globe can be your TopTrack.' using errcode = 'P0001';
  end if;

  delete from public.votes v where v.voter_id = me and v.day = today;
  insert into public.votes (voter_id, day, rank, post_id, poster_id)
  values (me, today, 1, p_post, poster);
end;
$$;

revoke all on function public.pick_song(uuid) from public, anon;
grant execute on function public.pick_song(uuid) to authenticated;

-- A push when someone laughs at your repeat, without their name: on the
-- first lol, then every fifth person. Taking a lol back and doing it again
-- doesn't send it twice.
create table if not exists public.push_lolled (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (post_id, user_id)
);
alter table public.push_lolled enable row level security;
revoke all on public.push_lolled from anon, authenticated;

create or replace function public.push_lol() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.push_config;
  post public.posts;
  n int;
  batch jsonb;
begin
  select * into cfg from public.push_config limit 1;
  select * into post from public.posts p where p.id = new.post_id;
  if cfg is null or post is null or post.user_id = new.user_id then
    return null;
  end if;
  insert into public.push_lolled (post_id, user_id) values (new.post_id, new.user_id)
    on conflict do nothing;
  if not found then
    return null;
  end if;
  select count(*) into n from public.push_lolled l where l.post_id = new.post_id;
  if n <> 1 and n % 5 <> 0 then
    return null;
  end if;
  select jsonb_agg(jsonb_build_object(
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'kind', 'reaction',
      'title', case when n = 1 then 'Your repeat is getting laughed at 😂'
                    else n || ' people are laughing at your repeat 😂' end,
      'body', post.title || ' · ' || post.artist || '. You''ve posted this one before.',
      'tag', 'lol-' || post.id))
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

revoke all on function public.push_lol() from public, anon, authenticated;

drop trigger if exists lols_push on public.lols;
create trigger lols_push after insert on public.lols
  for each row execute function public.push_lol();

-- The 7 PM crown reminder, as in 20261208000000_crown_push_7pm.sql, but a
-- repeat doesn't count as a song you could crown.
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
               and not p.repeat -- repeats can't be crowned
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
