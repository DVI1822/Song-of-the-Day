-- TopTrack: close the gaps a "hacker checklist" found (2026-12-18).
--
-- The app talks to the database straight from the phone, so the database's
-- own rules are the real lock, not the app's screens. Three gaps:
--
-- 1. Your own song from today could be changed column by column, not just
--    its photo: swap the song while keeping its crowns (no redo used), or
--    take the dunce cap off a repeat. Now only the photo can change.
-- 2. Your own profile could have any column changed, including when you
--    joined. Now only the things the app lets you edit can change.
-- 3. Links on a song (cover art, sample, photo, Open in Spotify) only had to
--    start with https://, so someone skipping the app could point them at
--    their own server: a fake "Open in Spotify" page, or an image that logs
--    the IP address of everyone who looks at the song. Now links must point
--    at the music services and the photos bucket the app itself uses.
--    Songs already posted are left as they are.
--
-- Run this once in the Supabase SQL Editor. It's safe to run again.

-- 1 + 2: only these columns can be changed by people, through the app or not.
-- (The secret key used by /admin and /api/sample isn't affected.)
revoke update on public.posts from anon, authenticated;
grant update (photo_url) on public.posts to authenticated;

revoke update on public.profiles from anon, authenticated;
-- (id is listed because Save profile sends it back unchanged; the "Edit your
-- own profile" rule already stops it being changed to anyone else's.)
grant update (id, username, display_name, first_name, last_name, timezone, bio, avatar_url)
  on public.profiles to authenticated;

-- 3: where links may point.

-- The host of an https link, or null for anything else (other schemes,
-- ports, user@host tricks).
create or replace function public.link_host(u text) returns text
language sql immutable set search_path = '' as $$
  select lower(substring(u from '^https://([A-Za-z0-9.-]+)(?:[/?#]|$)'));
$$;

-- Is host one of these, or under one of these?
create or replace function public.host_in(host text, allowed text[]) returns boolean
language sql immutable set search_path = '' as $$
  select host is not null and exists (
    select 1 from unnest(allowed) a where host = a or host like '%.' || a
  );
$$;

-- The same hosts as SONG_HOSTS in src/lib/songs.ts (keep the two in step).
create or replace function public.song_link_ok(u text) returns boolean
language sql immutable set search_path = '' as $$
  select public.link_host(u) = any (array[
    'open.spotify.com', 'spotify.link', 'music.apple.com', 'itunes.apple.com',
    'youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be',
    'soundcloud.com', 'on.soundcloud.com', 'tidal.com', 'listen.tidal.com',
    'deezer.com', 'www.deezer.com', 'music.amazon.com',
    'song.link', 'album.link', 'odesli.co'
  ]);
$$;

-- A photo in this person's own folder of the photos bucket.
create or replace function public.own_photo_ok(u text, owner uuid) returns boolean
language sql immutable set search_path = '' as $$
  select u ~ ('^https://[a-z0-9-]+\.supabase\.co/storage/v1/object/public/photos/' || owner::text || '/');
$$;

create or replace function public.guard_post_links() returns trigger
language plpgsql set search_path = '' as $$
declare
  k text;
  v text;
  clean jsonb := '{}'::jsonb;
  fresh boolean := tg_op = 'INSERT';
begin
  if (fresh or new.song_url is distinct from old.song_url) and not public.song_link_ok(new.song_url) then
    raise exception 'That link doesn''t look like a song.' using errcode = 'P0001';
  end if;

  if (fresh or new.page_url is distinct from old.page_url)
     and new.page_url is not null and not public.song_link_ok(new.page_url) then
    new.page_url := null;
  end if;

  if (fresh or new.platform_links is distinct from old.platform_links) then
    if jsonb_typeof(new.platform_links) = 'object' then
      for k, v in select e.key, e.value #>> '{}' from jsonb_each(new.platform_links) e loop
        if public.song_link_ok(v) then
          clean := clean || jsonb_build_object(k, v);
        end if;
      end loop;
    end if;
    new.platform_links := clean;
  end if;

  -- cover art: the music services' image servers
  if (fresh or new.artwork_url is distinct from old.artwork_url)
     and new.artwork_url is not null
     and not public.host_in(public.link_host(new.artwork_url), array[
       'mzstatic.com', 'scdn.co', 'spotifycdn.com', 'ytimg.com', 'ggpht.com',
       'googleusercontent.com', 'sndcdn.com', 'dzcdn.net', 'tidal.com',
       'media-amazon.com', 'ssl-images-amazon.com'
     ]) then
    new.artwork_url := null;
  end if;

  -- 30-second samples: the same hosts /api/preview-audio passes through
  if (fresh or new.preview_url is distinct from old.preview_url)
     and new.preview_url is not null
     and not (public.host_in(public.link_host(new.preview_url), array['itunes.apple.com', 'mzstatic.com', 'dzcdn.net'])
              or public.link_host(new.preview_url) = 'p.scdn.co') then
    new.preview_url := null;
  end if;

  -- your own photo, from your own folder
  if (fresh or new.photo_url is distinct from old.photo_url)
     and new.photo_url is not null and not public.own_photo_ok(new.photo_url, new.user_id) then
    raise exception 'That photo isn''t yours.' using errcode = 'P0001';
  end if;

  return new;
end;
$$;

-- named to run after posts_stamp (which sets user_id) on insert
drop trigger if exists posts_zz_guard_links on public.posts;
create trigger posts_zz_guard_links
  before insert or update on public.posts
  for each row execute function public.guard_post_links();

create or replace function public.guard_avatar() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.avatar_url is not null
     and (tg_op = 'INSERT' or new.avatar_url is distinct from old.avatar_url)
     and not public.own_photo_ok(new.avatar_url, new.id) then
    raise exception 'That picture isn''t yours.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_guard_avatar on public.profiles;
create trigger profiles_guard_avatar
  before insert or update of avatar_url on public.profiles
  for each row execute function public.guard_avatar();
