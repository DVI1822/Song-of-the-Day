-- TopTrack: a notification when someone adds you to their globe, the same
-- way likes, notes and crowns arrive (push on the iPhone app and the web).
-- "Dana added you to their globe", or "Dana added you back" when you had
-- added them first. Tapping it opens My Globe > Friends > Add, where they
-- wait with Add back. Once per pair: taking someone off and adding them
-- again doesn't send it twice. Nothing from someone you've blocked.
-- It has its own switch in Settings > Notifications ("Friend adds").
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create table if not exists public.push_added (
  follower_id uuid not null references public.profiles (id) on delete cascade,
  following_id uuid not null references public.profiles (id) on delete cascade,
  primary key (follower_id, following_id)
);
alter table public.push_added enable row level security;
revoke all on public.push_added from anon, authenticated;

create or replace function public.push_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.push_config;
  who text;
  back boolean;
  batch jsonb;
begin
  select * into cfg from public.push_config limit 1;
  if cfg is null or new.follower_id = new.following_id
    or exists (select 1 from public.blocks b where b.blocker_id = new.following_id and b.blocked_id = new.follower_id) then
    return null;
  end if;
  insert into public.push_added (follower_id, following_id) values (new.follower_id, new.following_id)
    on conflict do nothing;
  if not found then
    return null;
  end if;
  select pr.display_name into who from public.profiles pr where pr.id = new.follower_id;
  back := exists (select 1 from public.follows f where f.follower_id = new.following_id and f.following_id = new.follower_id);
  select jsonb_agg(jsonb_build_object(
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'kind', 'reaction',
      'title', case when back then coalesce(who, 'Someone') || ' added you back'
                    else coalesce(who, 'Someone') || ' added you to their globe' end,
      'body', case when back then 'You''re friends on TopTrack now. You''ll see each other''s songs.'
                   else 'Add them back to see their song of the day.' end,
      'tag', 'added-' || new.follower_id))
    into batch
    from public.push_subs s
    where s.user_id = new.following_id;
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

revoke all on function public.push_follow() from public, anon, authenticated;

drop trigger if exists follows_push on public.follows;
create trigger follows_push after insert on public.follows
  for each row execute function public.push_follow();

-- the new switch in Settings > Notifications
alter table public.push_prefs drop constraint if exists push_prefs_off_check;
alter table public.push_prefs add constraint push_prefs_off_check
  check (off <@ array['post', 'friend', 'reaction', 'crowned', 'lol', 'nudge', 'crownnudge']::text[]);
