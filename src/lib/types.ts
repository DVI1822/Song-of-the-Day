import type { PlatformLinks } from "./songs";

export type Profile = {
  id: string;
  username: string;
  display_name: string; // "First Last", shown around the app
  first_name?: string | null; // null for people who joined before names were required
  last_name?: string | null;
  timezone: string;
  created_at: string;
  avatar_url?: string | null; // their picture, if they've chosen one
};

export type Post = {
  id: string;
  user_id: string;
  day: string; // YYYY-MM-DD, in the poster's timezone
  song_url: string;
  page_url: string | null;
  title: string;
  artist: string;
  artwork_url: string | null;
  album: string | null;
  preview_url: string | null;
  photo_url: string | null;
  platform_links: PlatformLinks;
  caption: string;
  place?: string | null; // roughly where it was posted from: a city
  created_at: string;
  // a song they'd already posted on an earlier day: the dunce cap (Jester.tsx).
  // Missing until 20261209000000_repeat_dunce.sql is run.
  repeat?: boolean;
};

// Someone you follow, plus today's song if they've posted one. followed_back_at
// is when they added you back, if they did after you added them; follows_me is
// whether they have you on their globe too (only then can you chat); hidden means
// you've hidden their songs from your globe; streak is how many days in a row
// they've posted, counting today (missing until the streaks migration is run).
export type Friend = Profile & { post: Post | null; followed_at: string; followed_back_at: string | null;
  follows_me: boolean;
  hidden: boolean;
  streak?: number;
  // songs in the last 30 days and their latest day, for who's on My Globe
  // (onGlobe.ts); missing until the friend_activity SQL is run
  active?: number;
  last_day?: string | null;
};

// Someone who added you that you haven't added back.
export type AddedMe = Profile & { added_at: string };

// Someone not on your globe yet, and the people on your globe they know.
export type MayKnow = Profile & { mutuals: Profile[] };

// Everything shown when you fly into someone's core.
export type Core = {
  profile: Profile;
  posts: Post[]; // newest first
  followers: number;
  following: number;
};

// A note left on a song, with who left it.
export type Note = { id: string; post_id: string; body: string; created_at: string; user: Profile };

// Who liked a song ("feels"), the notes on it, and whether you saved it to
// your core.
export type Reactions = { feels: { user: Profile; created_at: string }[]; notes: Note[]; saved?: boolean };

// A song you saved to your core, with who posted it.
export type SavedSong = Post & { by: Profile; saved_at: string };

// One crown on one of your own songs, and who gave it.
export type CrownedBy = { post_id: string; day: string; by: Profile };

// Someone who crowned one of your songs, live (only the poster sees this).
export type CrownOn = { by: Profile; at: string };

// Something someone did on your song today: felt it, or left a note.
export type Activity = { kind: "feel" | "note"; id: string; at: string; user: Profile; body?: string };

// Something said in the globe chat (to_id null), or to one person.
export type Message = {
  id: string;
  user_id: string;
  to_id: string | null;
  body: string;
  created_at: string;
  read_at: string | null;
};

// People who joined before first and last names were required get asked once.
export function needsFullName(p: Pick<Profile, "first_name" | "last_name">) {
  return !p.first_name?.trim() || !p.last_name?.trim();
}

// Someone's points on the leaderboard: this month's finished days, what
// yesterday's song got, and every crown they've ever won (all; missing until
// 20261213000000_all_time_crowns.sql is run). Today's points arrive tomorrow.
export type Score = { who: string; month: number; last: number; all?: number };

// Your taste, built from the songs you've picked (lib/taste.ts), shown in the
// core. The overview is written by Claude; the rest is counted.
export type TasteOverview = {
  name: string; // a name for their sound, e.g. "The Golden Hour Drifter"
  blurb: string; // two or three sentences about it
  words: string[]; // a few short words for it
  month?: string | null; // how this month's picks compare with last month's
};
export type Taste = {
  picks: number; // how many songs it's built from
  overview: TasteOverview | null;
  genres: { name: string; n: number }[]; // most picked first
  decades: { decade: number; n: number }[]; // 1970, 1980... oldest first
  artists: { name: string; n: number; artwork: string | null }[]; // most picked first
  pending: boolean; // some songs are still being looked up: ask again in a bit
};

// The rest of someone's core: TopTrack picks and feels on each of their
// songs, and the people on either side of them.
export type CoreExtras = {
  picks: Record<string, number>; // post id -> TopTrack picks, once its day is over
  feels: Record<string, number>; // post id -> feels
  followers: Profile[]; // people who have them on their globe
  following: Profile[]; // people on their globe
  active?: Record<string, { n: number; last: string | null }>; // how active each of those is (onGlobe.ts)
};
