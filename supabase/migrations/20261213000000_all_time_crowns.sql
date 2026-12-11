-- TopTrack: all-time crowns on the Leaderboard and on profiles.
--
-- leaderboard() now also gives all_points: every crown someone on your globe
-- has ever won, finished days only (today's crowns still land tomorrow
-- morning). month_points and last_points are the same as before. The
-- Leaderboard's All time view and the rank on the profile crown sticker come
-- from it.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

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
    -- the month of your yesterday, so on the 1st the board still shows how
    -- last month ended until the first new day is in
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
  group by v.poster_id;
$$;

revoke all on function public.leaderboard() from public, anon;
grant execute on function public.leaderboard() to authenticated;
