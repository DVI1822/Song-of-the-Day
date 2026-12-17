"use client";

import {
  blockUser,
  createPost,
  deleteTodayPost,
  setPostPhoto,
  follow,
  unfollow,
  hideSongs,
  loadCore,
  loadNews,
  mayKnow,
  loadReactions,
  feelSong,
  saveSong,
  loadSaved,
  addNote,
  deleteNote,
  matchContacts,
  loadFindMe,
  saveFindMe,
  previewSong,
  reportUser,
  searchSongs,
  searchPeople,
  type ContactMatch,
  type FindMe,
  type NewPost,
  type ReportReason,
} from "@/app/actions";
import { BOARD_PAUSE } from "@/lib/boardPause";
import { createClient } from "@/lib/supabase/client";
import type { ResolvedSong } from "@/lib/songs";
import { itunesSearch, type SongHit } from "@/lib/songSearch";
import type { News } from "@/lib/data";
import type { Core, CoreExtras, CrownedBy, CrownOn, Friend, MayKnow, Message, Note, Post, Profile, Reactions, SavedSong, Score, Taste } from "@/lib/types";

export const BIO_MAX = 50;

// The counts on the tile under the globe for your own song today (OwnStats.tsx).
export type PostStats = { saves: number | null; feels: number; notes: number };

// Everything the Globe asks the server for. The demo swaps in fakes.
export type GlobeApi = {
  previewSong(url: string): Promise<{ song?: ResolvedSong; error?: string }>;
  // find a song by typing its name (lib/songSearch.ts)
  searchSongs?(q: string, signal?: AbortSignal): Promise<SongHit[]>;
  setAvatar?(userId: string, photo: Blob): Promise<{ url?: string; error?: string }>;
  // the short bio under someone's name on their globe, and setting your own
  bio?(userId: string): Promise<string | null>;
  setBio?(userId: string, bio: string): Promise<{ error?: string }>;
  uploadPhoto(userId: string, photo: Blob): Promise<{ url?: string; error?: string }>;
  createPost(input: NewPost): Promise<{ post?: Post; error?: string }>;
  deleteTodayPost(postId: string): Promise<{ error?: string } | undefined>;
  // add, swap or take off the photo on today's song, after it's posted
  setPostPhoto?(postId: string, photoUrl: string | null): Promise<{ error?: string }>;
  searchPeople(q: string): Promise<(Profile & { following: boolean })[]>;
  follow(profileId: string): Promise<{ friend?: Friend; error?: string }>;
  // take them off your globe again (stop following)
  unfollow?(profileId: string): Promise<{ error?: string }>;
  // which of your contacts are here, from fingerprints only (lib/contactKey.ts)
  matchContacts(emailHashes: string[], phoneHashes: string[]): Promise<{ matches?: ContactMatch[]; error?: string }>;
  // the number friends can find you by, and whether you can be found
  findMe?(): Promise<FindMe | null>;
  saveFindMe?(input: { phone?: string | null; findable?: boolean }): Promise<{ me?: FindMe; error?: string }>;
  // people not on your globe who know someone on it, most shared friends first
  mayKnow?(): Promise<MayKnow[]>;
  loadCore(userId: string): Promise<Core | null>;
  // the rest of a core: picks and feels on each song, and both sides of their globe
  coreExtras?(userId: string): Promise<CoreExtras | null>;
  // their taste, built from their picks (lib/taste.ts)
  taste?(userId: string): Promise<Taste | null>;
  report(input: { reportedId: string; postId?: string | null; reason: ReportReason; note?: string }): Promise<{ error?: string }>;
  block(profileId: string): Promise<{ error?: string }>;
  hideSongs(profileId: string, hide: boolean): Promise<{ error?: string }>;
  reactions(postId: string): Promise<Reactions | null>;
  feel(postId: string, on: boolean): Promise<{ error?: string }>;
  // save someone's song to your Globe, and the ones you've saved
  save(postId: string, on: boolean): Promise<{ error?: string }>;
  saved(): Promise<SavedSong[]>;
  // the songs you've crowned, newest day first (your own picks are only yours to see)
  crowned?(): Promise<SavedSong[]>;
  // who crowned your own songs, once each day is over (only you see this)
  crownedBy?(): Promise<CrownedBy[]>;
  // who has crowned one of your own songs so far, live, today included
  // (only the poster gets an answer; points still land the next morning)
  postCrowns?(postId: string): Promise<CrownOn[]>;
  // who saved one of your own songs to their Globe, newest first (only the
  // poster gets an answer: post_saves())
  postSaves?(postId: string): Promise<CrownOn[]>;
  // on your own song: how many saved, liked and left a note on it (saves are
  // only countable by the poster: own_post_stats(); null until that SQL is run)
  postStats?(postId: string): Promise<PostStats>;
  addNote(postId: string, body: string): Promise<{ note?: Note; error?: string }>;
  deleteNote(noteId: string): Promise<{ error?: string }>;
  chat: ChatApi;
  // your TopTrack pick today, and the month's leaderboard
  ranks?: RankApi;
  // laughing at today's repeats (the dunce cap, Jester.tsx)
  lols?: LolApi;
  // keep this browser's push subscription for the noon and 9 PM nudges
  savePush?(sub: { endpoint: string; p256dh: string; auth: string }): Promise<void>;
  // what's new since the Globe opened; the demo has nothing new
  news?(): Promise<News | null>;
};

// lols on today's repeats: how many each has, and whether you're one of them.
// Straight to the database from the browser; its rules only take a lol on
// someone else's repeat from today (20261209000000_repeat_dunce.sql).
export type LolCount = { n: number; mine: boolean };
export type LolApi = {
  load(postIds: string[], meId: string): Promise<Record<string, LolCount>>;
  set(postId: string, on: boolean): Promise<string | null>;
};

const supabaseLols: LolApi = {
  async load(postIds, meId) {
    if (!postIds.length) return {};
    const { data } = await createClient().from("lols").select("post_id, user_id").in("post_id", postIds).limit(5000);
    const out: Record<string, LolCount> = {};
    for (const r of (data ?? []) as { post_id: string; user_id: string }[]) {
      const c = (out[r.post_id] ??= { n: 0, mine: false });
      c.n++;
      if (r.user_id === meId) c.mine = true;
    }
    return out;
  },
  async set(postId, on) {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return "Sign in to laugh at repeats.";
    const { error } = on
      ? await supabase.from("lols").insert({ post_id: postId })
      : await supabase.from("lols").delete().eq("post_id", postId).eq("user_id", data.user.id);
    return error && error.code !== "23505" ? "Couldn't do that. Try again." : null;
  },
};

// The globe chat and messages to one person. These go straight to the
// database from the browser (its rules decide who sees what), and new ones
// arrive live.
export type ChatApi = {
  load(): Promise<Message[]>;
  send(body: string, toId: string | null): Promise<{ message?: Message; error?: string }>;
  remove(id: string): Promise<{ error?: string }>;
  markRead(fromId: string): Promise<void>;
  people(ids: string[]): Promise<Profile[]>;
  listen(on: { add(m: Message): void; gone(id: string): void }): () => void;
};

// Your TopTrack pick today and the leaderboard. Picks go through
// pick_song(), which checks you've posted and the song is on your globe; you
// can read only your own, and the board is totals only
// (20261113000000_rankings.sql, 20261114000000_toptrack_pick.sql).
export type RankApi = {
  mine(day: string): Promise<string | null>;
  set(postId: string | null): Promise<{ error?: string }>;
  board(): Promise<Score[]>;
  // streaks now, best ever and savers left, for these people (null until
  // 20261217000000_streak_savers.sql is run: no Streaks view or flames then)
  streaks?(ids: string[]): Promise<StreakRow[] | null>;
};

export type StreakRow = { who: string; days: number; best: number; savers: number };

// the ids of people on a board pause (lib/boardPause.ts), looked up once
let pausedIds: Promise<Set<string>> | null = null;
function boardPaused(): Promise<Set<string>> {
  const names = Object.keys(BOARD_PAUSE);
  if (!names.length) return Promise.resolve(new Set());
  pausedIds ??= Promise.resolve(
    createClient()
      .from("profiles")
      .select("id")
      .in("username", names)
      .then(({ data }) => new Set((data ?? []).map((r) => r.id as string))),
  ).catch(() => new Set<string>());
  return pausedIds;
}

const supabaseRanks: RankApi = {
  async mine(day) {
    const { data } = await createClient().from("votes").select("post_id").eq("day", day).limit(1);
    return data?.[0]?.post_id ?? null;
  },
  async set(postId) {
    const { error } = await createClient().rpc("pick_song", { p_post: postId });
    if (!error) return {};
    // the database's own words are written for people (pick_song)
    return { error: error.code === "P0001" ? error.message : "Couldn't save that. Try again." };
  },
  async board() {
    const [{ data }, paused] = await Promise.all([createClient().rpc("leaderboard"), boardPaused()]);
    return ((data ?? []) as { who: string; month_points: number; last_points: number; all_points?: number }[])
      .filter((r) => !paused.has(r.who))
      .map((r) => ({
      who: r.who,
      month: r.month_points,
      last: r.last_points,
      ...(r.all_points != null ? { all: r.all_points } : {}),
    }));
  },
  async streaks(ids) {
    const [{ data, error }, paused] = await Promise.all([createClient().rpc("streak_stats", { ids }), boardPaused()]);
    if (error) return null;
    return ((data ?? []) as StreakRow[]).filter((r) => !paused.has(r.who));
  },
};

const PERSON = "id, username, display_name, timezone, created_at, avatar_url";

// Straight from the database: follows, feels and profiles are readable by
// anyone signed in, and core_picks() gives totals only
// (20261116000000_core_taste.sql).
async function supabaseCoreExtras(userId: string): Promise<CoreExtras | null> {
  const supabase = createClient();
  const [ers, ing, feels, picks] = await Promise.all([
    supabase.from("follows").select("follower_id").eq("following_id", userId).limit(1000),
    supabase.from("follows").select("following_id").eq("follower_id", userId).limit(1000),
    supabase.from("feels").select("post_id, posts!inner(user_id)").eq("posts.user_id", userId).limit(5000),
    supabase.rpc("core_picks", { p_user: userId }),
  ]);
  const ids = [
    ...new Set([...(ers.data ?? []).map((r) => r.follower_id as string), ...(ing.data ?? []).map((r) => r.following_id as string)]),
  ];
  const people = new Map<string, Profile>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabase.from("profiles").select(PERSON).in("id", ids.slice(i, i + 200));
    for (const p of (data ?? []) as Profile[]) people.set(p.id, p);
  }
  const who = (list: string[]) => list.flatMap((id) => (people.has(id) ? [people.get(id)!] : []));
  const count = (rows: { post_id: string }[]) => {
    const out: Record<string, number> = {};
    for (const r of rows) out[r.post_id] = (out[r.post_id] ?? 0) + 1;
    return out;
  };
  // how active the people on their globe are, to pick who gets a tile when
  // there are more than fit (onGlobe.ts); left out before the migration is run
  const ingIds = (ing.data ?? []).map((r) => r.following_id as string);
  const act = ingIds.length > 75 ? await supabase.rpc("friend_activity", { ids: ingIds }) : null;
  const active = act?.data
    ? Object.fromEntries((act.data as { who: string; posts: number; last_day: string | null }[]).map((r) => [r.who, { n: r.posts, last: r.last_day }]))
    : undefined;
  return {
    active,
    // before the migration is run, core_picks isn't there: no crowns yet
    picks: Object.fromEntries(((picks.data ?? []) as { post_id: string; picks: number }[]).map((r) => [r.post_id, r.picks])),
    feels: count((feels.data ?? []) as { post_id: string }[]),
    followers: who((ers.data ?? []).map((r) => r.follower_id as string)),
    following: who((ing.data ?? []).map((r) => r.following_id as string)),
  };
}

const MSG = "id, user_id, to_id, body, created_at, read_at";

const supabaseChat: ChatApi = {
  async load() {
    const supabase = createClient();
    const [globe, direct] = await Promise.all([
      supabase.from("messages").select(MSG).is("to_id", null).order("created_at", { ascending: false }).limit(150),
      supabase.from("messages").select(MSG).not("to_id", "is", null).order("created_at", { ascending: false }).limit(400),
    ]);
    return [...(globe.data ?? []), ...(direct.data ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
  },
  async send(body, toId) {
    const text = body.trim().slice(0, 500);
    if (!text) return { error: "Say something first." };
    const { data, error } = await createClient().from("messages").insert({ body: text, to_id: toId }).select(MSG).single();
    if (error || !data) return { error: toId ? "Couldn't send that. Try again." : "Couldn't post that. Try again." };
    return { message: data };
  },
  async remove(id) {
    const { error } = await createClient().from("messages").delete().eq("id", id);
    return error ? { error: "Couldn't delete that. Try again." } : {};
  },
  async markRead(fromId) {
    const supabase = createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) return;
    await supabase
      .from("messages")
      .update({ read_at: new Date().toISOString() })
      .eq("user_id", fromId)
      .eq("to_id", data.user.id)
      .is("read_at", null);
  },
  async people(ids) {
    if (!ids.length) return [];
    const { data } = await createClient().from("profiles").select("id, username, display_name, timezone, created_at, avatar_url").in("id", ids);
    return data ?? [];
  },
  listen(on) {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let live = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!live) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      channel = supabase
        .channel(`chat-${crypto.randomUUID()}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, (p) => on.add(p.new as Message))
        .on("postgres_changes", { event: "DELETE", schema: "public", table: "messages" }, (p) => {
          const id = (p.old as { id?: string }).id;
          if (id) on.gone(id);
        })
        .subscribe();
    });
    return () => {
      live = false;
      if (channel) supabase.removeChannel(channel);
    };
  },
};

export const serverApi: GlobeApi = {
  previewSong,
  // the phone asks Apple itself; if that's refused, the server asks instead
  async searchSongs(q, signal) {
    try {
      return await itunesSearch(q, signal);
    } catch (e) {
      if (signal?.aborted) throw e;
      return searchSongs(q);
    }
  },
  createPost,
  deleteTodayPost,
  setPostPhoto,
  searchPeople,
  follow,
  unfollow,
  matchContacts,
  findMe: loadFindMe,
  saveFindMe,
  mayKnow,
  loadCore,
  coreExtras: supabaseCoreExtras,
  // a route: looking songs up and writing the overview takes a moment
  async taste(userId) {
    const res = await fetch(`/api/taste?user=${encodeURIComponent(userId)}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return null;
    return res.json();
  },
  report: reportUser,
  block: blockUser,
  hideSongs,
  news: loadNews,
  reactions: loadReactions,
  feel: feelSong,
  save: saveSong,
  saved: loadSaved,
  async crownedBy() {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("my_crowns");
    if (error) return [];
    const rows = (data ?? []) as { post_id: string; voter_id: string; day: string }[];
    const ids = [...new Set(rows.map((r) => r.voter_id))];
    const people = new Map<string, Profile>();
    for (let i = 0; i < ids.length; i += 200) {
      const { data: ps } = await supabase.from("profiles").select(PERSON).in("id", ids.slice(i, i + 200));
      for (const p of (ps ?? []) as Profile[]) people.set(p.id, p);
    }
    return rows.flatMap((r) => (people.has(r.voter_id) ? [{ post_id: r.post_id, day: r.day, by: people.get(r.voter_id)! }] : []));
  },
  async postCrowns(postId) {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("post_crowns", { p_post: postId });
    if (error) return [];
    const rows = (data ?? []) as { voter_id: string; created_at: string }[];
    if (!rows.length) return [];
    const { data: ps } = await supabase.from("profiles").select(PERSON).in("id", rows.map((r) => r.voter_id));
    const people = new Map(((ps ?? []) as Profile[]).map((p) => [p.id, p]));
    return rows.flatMap((r) => (people.has(r.voter_id) ? [{ by: people.get(r.voter_id)!, at: r.created_at }] : []));
  },
  async postSaves(postId) {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("post_saves", { p_post: postId });
    if (error) return [];
    const rows = (data ?? []) as { saver_id: string; created_at: string }[];
    if (!rows.length) return [];
    const { data: ps } = await supabase.from("profiles").select(PERSON).in("id", rows.map((r) => r.saver_id));
    const people = new Map(((ps ?? []) as Profile[]).map((p) => [p.id, p]));
    return rows.flatMap((r) => (people.has(r.saver_id) ? [{ by: people.get(r.saver_id)!, at: r.created_at }] : []));
  },
  async postStats(postId) {
    const { data, error } = await createClient().rpc("own_post_stats", { p_post: postId });
    const row = !error && Array.isArray(data) ? (data[0] as PostStats | undefined) : undefined;
    if (row) return { saves: row.saves ?? 0, feels: row.feels ?? 0, notes: row.notes ?? 0 };
    // before the SQL is run: likes and notes the old way, saves unknown
    const r = await loadReactions(postId);
    return { saves: null, feels: r?.feels.length ?? 0, notes: r?.notes.length ?? 0 };
  },
  async crowned() {
    const { data } = await createClient()
      .from("votes")
      .select("day, created_at, post:posts!votes_post_id_fkey(*, by:profiles!posts_user_id_fkey(*))")
      .order("day", { ascending: false })
      .limit(300);
    type Row = { created_at: string; post: (Post & { by: Profile | null }) | null };
    const seen = new Set<string>();
    return ((data ?? []) as unknown as Row[]).flatMap((r) => {
      if (!r.post?.by || seen.has(r.post.id)) return [];
      seen.add(r.post.id);
      return [{ ...(r.post as Post & { by: Profile }), saved_at: r.created_at }];
    });
  },
  addNote,
  deleteNote,
  chat: supabaseChat,
  ranks: supabaseRanks,
  lols: supabaseLols,
  async savePush(sub) {
    const { error } = await createClient().rpc("save_push", { sub_endpoint: sub.endpoint, sub_p256dh: sub.p256dh, sub_auth: sub.auth });
    if (error) throw new Error(error.message);
  },
  async bio(userId) {
    const { data, error } = await createClient().from("profiles").select("bio").eq("id", userId).maybeSingle<{ bio: string | null }>();
    return error ? null : (data?.bio ?? null);
  },
  async setBio(userId, bio) {
    const text = bio.trim().slice(0, BIO_MAX);
    const { error } = await createClient().from("profiles").update({ bio: text || null }).eq("id", userId);
    return error ? { error: "Couldn't save your bio. Try again." } : {};
  },
  // Your picture lives in its own folder beside your one-day photos, so the
  // daily sweep (data.ts) leaves it be; the one before it is removed.
  async setAvatar(userId, photo) {
    const supabase = createClient();
    const path = `${userId}/avatar/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage
      .from("photos")
      .upload(path, photo, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) return { error: "Couldn't upload your picture. Try again." };
    const url = supabase.storage.from("photos").getPublicUrl(path).data.publicUrl;
    const { error: saveError } = await supabase.from("profiles").update({ avatar_url: url }).eq("id", userId);
    if (saveError) {
      await supabase.storage.from("photos").remove([path]);
      return { error: "Couldn't save your picture. Try again." };
    }
    const { data: old } = await supabase.storage.from("photos").list(`${userId}/avatar`, { limit: 100 });
    const stale = (old ?? []).map((f) => `${userId}/avatar/${f.name}`).filter((f) => f !== path);
    if (stale.length) await supabase.storage.from("photos").remove(stale);
    return { url };
  },
  async uploadPhoto(userId, photo) {
    const supabase = createClient();
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage
      .from("photos")
      .upload(path, photo, { contentType: "image/jpeg", cacheControl: "31536000" });
    if (error) return { error: "Couldn't upload the photo. Try again, or post without it." };
    return { url: supabase.storage.from("photos").getPublicUrl(path).data.publicUrl };
  },
};

// Shrink a photo on the phone before it's uploaded: long side 1600px, JPEG.
export async function shrinkPhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) return file;
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve) => canvas.toBlob((b) => resolve(b ?? file), "image/jpeg", 0.85));
}
