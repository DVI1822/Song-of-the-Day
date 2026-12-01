-- Who crowned your songs: on your own My Globe, the crown count opens a list
-- of your songs with the people who crowned each one. Only you see who
-- crowned your songs; everyone else still sees totals only (core_picks()).
-- Like the points, a day's crowns show once that day is over for you.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create or replace function public.my_crowns()
returns table (post_id uuid, voter_id uuid, day date)
language sql stable security definer set search_path = '' as $$
  select v.post_id, v.voter_id, p.day
  from public.votes v
  join public.posts p on p.id = v.post_id
  where v.poster_id = auth.uid()
    and p.day < public.current_day(auth.uid())
  order by p.day desc, v.created_at;
$$;

revoke all on function public.my_crowns() from public, anon;
grant execute on function public.my_crowns() to authenticated;
