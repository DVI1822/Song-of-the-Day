-- TopTrack: streak savers, best streaks, the Leaderboard's Streaks view and
-- a streak-aware 9 PM nudge.
--
-- A streak is days in a row with a song, in your own timezone, ending today
-- (or yesterday, while today's song isn't in yet). Every 7 days posted in a
-- streak earns a streak saver, and you hold at most 2. A day you miss uses one
-- up instead of ending the streak (the saved day doesn't add to it). best is
-- the longest streak ever. The app counts the same way (streakInfo() in
-- src/lib/day.ts): keep the two in step.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

-- One person's streak, from the days they posted.
create or replace function public.streak_run(ds date[], today date, out days int, out best int, out savers int)
language plpgsql immutable set search_path = '' as $$
declare
  d date;
  posted date[];
  run int := 0;
  earn int := 0;
  s int := 0;
begin
  days := 0; best := 0; savers := 0;
  select array_agg(distinct x order by x) into posted from unnest(ds) x where x <= today;
  if posted is null then
    return;
  end if;
  d := posted[1];
  while d <= today loop
    if d = any (posted) then
      run := run + 1;
      earn := earn + 1;
      if earn = 7 then
        s := least(2, s + 1);
        earn := 0;
      end if;
      best := greatest(best, run);
    elsif d < today then
      if run > 0 and s > 0 then
        s := s - 1; -- a saver covers the missed day
      else
        run := 0; earn := 0; s := 0;
      end if;
    end if;
    d := d + 1;
  end loop;
  days := run;
  savers := s;
end;
$$;

grant execute on function public.streak_run(date[], date) to anon, authenticated;

-- Streaks for these people: now, best ever and savers left. Runs with your
-- own permissions, so posts you can't see (hidden or blocked people) don't
-- count. People who never posted are left out.
create or replace function public.streak_stats(ids uuid[])
returns table (who uuid, days int, best int, savers int)
language sql stable security invoker set search_path = '' as $$
  select u.id, st.days, st.best, st.savers
  from unnest(ids) as u(id)
  cross join lateral public.streak_run(
    array(select distinct p.day from public.posts p where p.user_id = u.id),
    public.current_day(u.id)
  ) st
  where st.best > 0;
$$;

grant execute on function public.streak_stats(uuid[]) to anon, authenticated;

-- The friends list's streaks (20261111000000_friend_streaks.sql), now counted
-- with savers so every streak in the app agrees.
create or replace function public.streaks(ids uuid[])
returns table (who uuid, days int)
language sql stable security invoker set search_path = '' as $$
  select s.who, s.days from public.streak_stats(ids) s where s.days > 0;
$$;

grant execute on function public.streaks(uuid[]) to anon, authenticated;

-- The hourly nudges, as in 20261209000000_repeat_dunce.sql, plus your streak
-- on the 9 PM one (only 7+ days; /api/push/send words it).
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
  ), streaky as (
    -- the 9 PM nudge says how long your streak is, once it's a week or more
    select d.*, st.days as streak, st.savers
    from due d
    left join lateral public.streak_run(
      array(select distinct p.day from public.posts p where p.user_id = d.user_id and p.day < d.today),
      d.today
    ) st on d.hr = 21
  )
  select jsonb_agg(jsonb_build_object(
      'endpoint', d.endpoint, 'p256dh', d.p256dh, 'auth', d.auth,
      'kind', case
        when d.hr = 12 then 'noon'
        when d.hr = 21 then 'night'
        when d.posted then 'crown'
        else 'crownpost' end,
      'streak', case when d.hr = 21 and coalesce(d.streak, 0) >= 7 then d.streak else 0 end,
      'savers', coalesce(d.savers, 0)))
    into batch
    from streaky d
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
