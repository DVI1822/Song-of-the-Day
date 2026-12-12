-- At a glance on your own song: how many saved it, liked it and left a note.
-- Saves are private (only the saver can read them), so this is the one way to
-- count the saves on a song, and only its poster can ask. Likes and notes are
-- counted here too so the tile under the globe needs one call. People you've
-- blocked or hidden aren't counted, the same as everywhere else.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create or replace function public.own_post_stats(p_post uuid)
returns table (saves int, feels int, notes int)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::int from public.saves s
      where s.post_id = p.id and s.user_id not in (select public.hidden_people())),
    (select count(*)::int from public.feels f
      where f.post_id = p.id and f.user_id not in (select public.hidden_people())),
    (select count(*)::int from public.notes n
      where n.post_id = p.id and n.user_id not in (select public.hidden_people()))
  from public.posts p
  where p.id = p_post and p.user_id = auth.uid();
$$;

revoke all on function public.own_post_stats(uuid) from public, anon;
grant execute on function public.own_post_stats(uuid) to authenticated;
