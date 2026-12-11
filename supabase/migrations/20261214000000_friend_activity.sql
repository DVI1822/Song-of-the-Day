-- TopTrack: who's most active, so My Globe can show the 75 most active
-- friends (and the daily Globe its 90) when someone has more than that.
--
-- friend_activity(ids) returns, for each of these people who has ever
-- posted, how many songs they posted in the last 30 days and the day of
-- their latest one. Posts you can't see (hidden or blocked people) don't
-- count, because this runs with your own permissions.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create or replace function public.friend_activity(ids uuid[])
returns table (who uuid, posts int, last_day date)
language sql stable security invoker set search_path = '' as $$
  select p.user_id,
         (count(*) filter (where p.day > current_date - 30))::int,
         max(p.day)
  from public.posts p
  where p.user_id = any(ids)
  group by p.user_id;
$$;

grant execute on function public.friend_activity(uuid[]) to anon, authenticated;
