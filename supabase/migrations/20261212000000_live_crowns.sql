-- Live crowns on your own song: the moment someone crowns one of your songs,
-- you see it on your card with a count, and can tap it to see who. Only you,
-- the poster, can ask for this; for everyone else crowns stay hidden until the
-- day is over (core_picks(), leaderboard() and my_crowns() are unchanged, so
-- points still land the next morning).
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create or replace function public.post_crowns(p_post uuid)
returns table (voter_id uuid, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.voter_id, v.created_at
  from public.votes v
  where v.post_id = p_post
    and v.poster_id = auth.uid()
    and v.voter_id not in (select public.hidden_people())
  order by v.created_at desc;
$$;

revoke all on function public.post_crowns(uuid) from public, anon;
grant execute on function public.post_crowns(uuid) to authenticated;
