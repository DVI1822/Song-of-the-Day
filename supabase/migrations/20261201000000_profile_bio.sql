-- A short bio on your globe, under your name: up to 50 characters.
alter table public.profiles
  add column if not exists bio text check (char_length(bio) <= 50);
