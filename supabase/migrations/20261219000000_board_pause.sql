-- TopTrack: take someone off the leaderboards for a while (a board pause).
--
-- One row per person in board_pauses. While it lasts:
--   * crowns on their songs from `since` through `until` never count: not on
--     the Leaderboard (month or all time), not in their crown total, not for
--     the gold border or the all-time crown on their tile;
--   * their streak counts only from `streak_from`, so it starts again at 0
--     (their best ever streak and its badges stay).
-- Songs, crowns given, live crowns and "who crowned you" work as normal.
--
-- Rows are only written here in the SQL Editor (no one can write them from
-- the app). Keep a row once it's made: deleting it would bring the old streak
-- back. To end a pause early, set `until` to yesterday; to extend it, move
-- `until` later.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create table if not exists public.board_pauses (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  since date not null,       -- crowns on songs from this day...
  until date not null,       -- ...through this day don't count
  streak_from date not null  -- the streak counts days from here on
);

alter table public.board_pauses enable row level security;
drop policy if exists "Anyone signed in can read board pauses" on public.board_pauses;
create policy "Anyone signed in can read board pauses"
  on public.board_pauses for select to anon, authenticated using (true);
grant select on public.board_pauses to anon, authenticated;

-- crowns that count: not on a paused day of the poster's
create or replace function public.crown_counts(p_poster uuid, p_day date)
returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (
    select 1 from public.board_pauses bp
    where bp.user_id = p_poster and p_day between bp.since and bp.until
  );
$$;

grant execute on function public.crown_counts(uuid, date) to authenticated;

-- The Leaderboard, as in 20261213000000_all_time_crowns.sql, minus paused crowns.
drop function if exists public.leaderboard();
create or replace function public.leaderboard()
returns table (who uuid, month_points int, last_points int, all_points int)
language sql stable security definer set search_path = '' as $$
  with people as (
    select auth.uid() as id
    union
    select f.following_id from public.follows f where f.follower_id = auth.uid()
  ), shown as (
    select id from people where id not in (select public.hidden_people())
  ), since as (
    select date_trunc('month', public.current_day(auth.uid()) - 1)::date as d
  )
  select v.poster_id,
         (count(*) filter (where p.day >= (select d from since)))::int,
         (count(*) filter (where p.day = public.current_day(v.poster_id) - 1))::int,
         count(*)::int
  from public.votes v
  join public.posts p on p.id = v.post_id
  where v.poster_id in (select id from shown)
    and p.day < public.current_day(v.poster_id)
    and public.crown_counts(v.poster_id, p.day)
  group by v.poster_id;
$$;

revoke all on function public.leaderboard() from public, anon;
grant execute on function public.leaderboard() to authenticated;

-- Crowns per song on someone's globe, as in 20261116000000_core_taste.sql,
-- minus paused crowns.
create or replace function public.core_picks(p_user uuid)
returns table (post_id uuid, picks int)
language sql stable security definer set search_path = '' as $$
  select v.post_id, count(*)::int
  from public.votes v
  join public.posts p on p.id = v.post_id
  where v.poster_id = p_user
    and p.day < public.current_day(p_user)
    and public.can_view()
    and p_user not in (select public.hidden_people())
    and public.crown_counts(p_user, p.day)
  group by v.post_id;
$$;

revoke all on function public.core_picks(uuid) from public, anon;
grant execute on function public.core_picks(uuid) to authenticated;

-- Streaks, as in 20261217000000_streak_savers.sql, counted from streak_from
-- when there is one; best stays the longest ever, before or after.
create or replace function public.streak_stats(ids uuid[])
returns table (who uuid, days int, best int, savers int)
language sql stable security invoker set search_path = '' as $$
  select u.id, st.days, greatest(st.best, ever.best), st.savers
  from unnest(ids) as u(id)
  cross join lateral public.streak_run(
    array(
      select distinct p.day from public.posts p
      where p.user_id = u.id
        and p.day >= coalesce((select bp.streak_from from public.board_pauses bp where bp.user_id = u.id), '-infinity'::date)
    ),
    public.current_day(u.id)
  ) st
  cross join lateral public.streak_run(
    -- the days before the reset, for the best ever streak
    array(
      select distinct p.day from public.posts p
      where p.user_id = u.id
        and p.day < coalesce((select bp.streak_from from public.board_pauses bp where bp.user_id = u.id), 'infinity'::date)
    ),
    public.current_day(u.id)
  ) ever
  where greatest(st.best, ever.best) > 0;
$$;

grant execute on function public.streak_stats(uuid[]) to anon, authenticated;
