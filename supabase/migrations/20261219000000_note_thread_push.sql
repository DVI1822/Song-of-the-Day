-- TopTrack: when someone leaves a note on a song, everyone else who's already
-- left a note on it hears about it too, like a reply in a group chat.
--
-- "Dana also left a note on Sam's song", with the note underneath. The
-- poster still gets their own "Dana left a note on <song>" (push_reaction),
-- so they aren't sent this one as well, and nobody hears about their own
-- note. Nothing goes between two people when either has blocked the other.
-- It's under the "Likes and notes" switch in Settings > Notifications.
--
-- Both note pushes now use the tag notes-<song>: tapping one opens that song
-- with its notes up, and a phone shows only the newest note per song instead
-- of a pile of them.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

create or replace function public.push_reaction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.push_config;
  post public.posts;
  who text;
  msg_title text;
  msg_body text;
  msg_tag text;
  batch jsonb;
begin
  select * into cfg from public.push_config limit 1;
  select * into post from public.posts p where p.id = new.post_id;
  if cfg is null or post is null or post.user_id = new.user_id
    or exists (select 1 from public.blocks b where b.blocker_id = post.user_id and b.blocked_id = new.user_id) then
    return null;
  end if;
  select pr.display_name into who from public.profiles pr where pr.id = new.user_id;
  if tg_table_name = 'feels' then
    insert into public.push_liked (post_id, user_id) values (new.post_id, new.user_id) on conflict do nothing;
    if not found then
      return null;
    end if;
    msg_title := who || ' liked your song';
    msg_body := post.title || ' · ' || post.artist;
    msg_tag := 'song-' || post.id;
  else
    msg_title := who || ' left a note on ' || post.title;
    msg_body := new.body;
    msg_tag := 'notes-' || post.id;
  end if;
  select jsonb_agg(jsonb_build_object(
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'kind', 'reaction', 'title', msg_title, 'body', msg_body, 'tag', msg_tag))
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

create or replace function public.push_note_thread() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.push_config;
  post public.posts;
  who text;
  poster text;
  batch jsonb;
begin
  select * into cfg from public.push_config limit 1;
  select * into post from public.posts p where p.id = new.post_id;
  if cfg is null or post is null then
    return null;
  end if;
  select pr.display_name into who from public.profiles pr where pr.id = new.user_id;
  select split_part(btrim(pr.display_name), ' ', 1) into poster from public.profiles pr where pr.id = post.user_id;
  select jsonb_agg(jsonb_build_object(
      'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'kind', 'reaction',
      'title', coalesce(who, 'Someone') || ' also left a note on '
        || case when post.user_id = new.user_id then 'their song' else coalesce(poster, 'a') || '''s song' end,
      'body', new.body,
      'tag', 'notes-' || post.id))
    into batch
    from public.push_subs s
    where s.user_id in (
      select distinct n.user_id from public.notes n
      where n.post_id = new.post_id
        and n.user_id <> new.user_id
        and n.user_id <> post.user_id
        and not exists (
          select 1 from public.blocks b
          where (b.blocker_id = n.user_id and b.blocked_id = new.user_id)
             or (b.blocker_id = new.user_id and b.blocked_id = n.user_id)
             or (b.blocker_id = post.user_id and b.blocked_id = n.user_id)
             or (b.blocker_id = n.user_id and b.blocked_id = post.user_id)
        )
    );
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

revoke all on function public.push_note_thread() from public, anon, authenticated;

drop trigger if exists notes_thread_push on public.notes;
create trigger notes_thread_push after insert on public.notes
  for each row execute function public.push_note_thread();
