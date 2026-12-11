import "server-only";
import { redirect } from "next/navigation";
import { isConfigured } from "./supabase/env";
import { createClient } from "./supabase/server";
import { todayIn } from "./day";
import { needsFullName } from "./types";
import type { Activity, AddedMe, Core, Friend, Note, Post, Profile, Reactions, SavedSong } from "./types";

export async function getSession() {
  // Until Supabase is connected, the home page explains what to do.
  if (!isConfigured) redirect("/");
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub ?? null;
  if (!userId) return { supabase, userId: null, profile: null };
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle<Profile>();
  return { supabase, userId, profile };
}

// For pages that need you signed in with a profile set up.
export async function requireProfile() {
  const s = await getSession();
  if (!s.userId) redirect("/login");
  if (!s.profile || needsFullName(s.profile)) redirect("/welcome");
  return { supabase: s.supabase, profile: s.profile };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

// Who added you: those you haven't added back yet (newest first), and when
// each of the rest added you, to tell when someone added you back.
async function addedYou(supabase: Supabase, userId: string, mine: Set<string>) {
  const { data } = await supabase
    .from("follows")
    .select("created_at, profile:profiles!follows_follower_id_fkey(*)")
    .eq("following_id", userId)
    .order("created_at", { ascending: false })
    .limit(200);
  const all = (data ?? [])
    .map((f) => ({ ...(f.profile as unknown as Profile), added_at: f.created_at as string }))
    .filter((p) => p.id);
  return {
    addedMe: all.filter((p) => !mine.has(p.id)) as AddedMe[],
    addedAt: new Map(all.map((p) => [p.id, p.added_at])),
  };
}

// Who felt a song and the notes on it, oldest notes first.
export async function getReactions(supabase: Supabase, postId: string): Promise<Reactions> {
  const [{ data: feels }, { data: notes }, { count: saved }] = await Promise.all([
    supabase
      .from("feels")
      .select("created_at, user:profiles!feels_user_id_fkey(*)")
      .eq("post_id", postId)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("notes")
      .select("id, post_id, body, created_at, user:profiles!notes_user_id_fkey(*)")
      .eq("post_id", postId)
      .order("created_at", { ascending: true })
      .limit(200),
    // only your own saves are visible to you
    supabase.from("saves").select("post_id", { count: "exact", head: true }).eq("post_id", postId),
  ]);
  return {
    feels: (feels ?? [])
      .map((f) => ({ created_at: f.created_at as string, user: f.user as unknown as Profile }))
      .filter((f) => f.user),
    notes: ((notes ?? []) as unknown as Note[]).filter((n) => n.user),
    saved: (saved ?? 0) > 0,
  };
}

// What others did on your song today, newest first.
async function activityOn(supabase: Supabase, post: Post | null, userId: string): Promise<Activity[]> {
  if (!post) return [];
  const { feels, notes } = await getReactions(supabase, post.id);
  return [
    ...feels.map((f) => ({ kind: "feel" as const, id: `f-${f.user.id}`, at: f.created_at, user: f.user })),
    ...notes.map((n) => ({ kind: "note" as const, id: n.id, at: n.created_at, user: n.user, body: n.body })),
  ]
    .filter((a) => a.user.id !== userId)
    .sort((a, b) => b.at.localeCompare(a.at));
}

const backAt = (addedAt: Map<string, string>, id: string, followedAt: string) => {
  const at = addedAt.get(id);
  return at && Date.parse(at) > Date.parse(followedAt) ? at : null;
};

// How active each of these people is: songs in the last 30 days and the day
// of their latest one. null if the friend_activity migration hasn't been run.
export async function activityFor(
  supabase: Supabase,
  ids: string[],
): Promise<Map<string, { n: number; last: string | null }> | null> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.rpc("friend_activity", { ids });
  if (error || !data) return null;
  return new Map((data as { who: string; posts: number; last_day: string | null }[]).map((r) => [r.who, { n: r.posts, last: r.last_day }]));
}

// Today's songs from these people, asked for a couple of hundred at a time
// so the request never gets too long.
async function todayPosts(supabase: Supabase, ids: string[]): Promise<{ data: Post[] | null; error: unknown }> {
  const out: Post[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await supabase.from("today_posts").select("*").in("user_id", ids.slice(i, i + 200));
    if (error) return { data: null, error };
    out.push(...((data ?? []) as Post[]));
  }
  return { data: out, error: null };
}

// Days in a row each of these people has posted, still alive today. Empty
// null (no streaks shown) if the streaks migration hasn't been run yet.
export async function streaksFor(supabase: Supabase, ids: string[]): Promise<Map<string, number> | null> {
  if (!ids.length) return new Map();
  const { data, error } = await supabase.rpc("streaks", { ids });
  if (error || !data) return null;
  return new Map((data as { who: string; days: number }[]).map((r) => [r.who, r.days]));
}

export async function getGlobe(profile: Profile) {
  const supabase = await createClient();
  const [{ data: follows }, { data: mySongs }, { data: redo }, { data: hidden }] = await Promise.all([
    supabase
      .from("follows")
      .select("created_at, profile:profiles!follows_following_id_fkey(*)")
      .eq("follower_id", profile.id)
      .order("created_at", { ascending: true })
      // everyone you've added: the globes pick who gets a tile (onGlobe.ts)
      .limit(1000),
    supabase.from("posts").select("*").eq("user_id", profile.id).order("day", { ascending: false }).limit(400),
    supabase
      .from("post_redos")
      .select("day")
      .eq("user_id", profile.id)
      .eq("day", todayIn(profile.timezone))
      .maybeSingle(),
    supabase.from("hidden_songs").select("hidden_id"),
  ]);
  const people = (follows ?? [])
    .map((f) => ({ followed_at: f.created_at as string, profile: f.profile as unknown as Profile }))
    .filter((f) => f.profile);
  const ids = people.map((p) => p.profile.id);
  const [{ data: posts }, { addedMe, addedAt }, streaks, active] = await Promise.all([
    todayPosts(supabase, ids),
    addedYou(supabase, profile.id, new Set(ids)),
    streaksFor(supabase, ids),
    activityFor(supabase, ids),
  ]);
  const byUser = new Map((posts ?? []).map((p) => [p.user_id, p]));
  const hiddenIds = new Set((hidden ?? []).map((h) => h.hidden_id as string));

  const friends: Friend[] = people.map(({ profile: p, followed_at }) => ({
    ...p,
    followed_at,
    followed_back_at: backAt(addedAt, p.id, followed_at),
    follows_me: addedAt.has(p.id),
    hidden: hiddenIds.has(p.id),
    post: byUser.get(p.id) ?? null,
    streak: streaks ? (streaks.get(p.id) ?? 0) : undefined,
    ...(active ? { active: active.get(p.id)?.n ?? 0, last_day: active.get(p.id)?.last ?? null } : {}),
  }));
  const songs = (mySongs ?? []) as Post[];
  const today = todayIn(profile.timezone);
  const myPost = songs.find((p) => p.day === today) ?? null;
  return {
    friends,
    myPost,
    mySongs: songs,
    redoUsed: Boolean(redo),
    addedMe,
    activity: await activityOn(supabase, myPost, profile.id),
  };
}

// What's new since the Globe opened: today's songs from the people you
// follow, who added you, who added you back, and feels and notes on your song.
export type News = { posts: Post[] | null; addedMe: AddedMe[]; backAt: Record<string, string>; activity: Activity[] };

export async function getNews(userId: string): Promise<News> {
  const supabase = await createClient();
  const [{ data: follows }, { data: mine }] = await Promise.all([
    supabase.from("follows").select("following_id, created_at").eq("follower_id", userId),
    supabase.from("today_posts").select("*").eq("user_id", userId).maybeSingle<Post>(),
  ]);
  const ids = (follows ?? []).map((f) => f.following_id as string);
  const [{ data: posts, error }, { addedMe, addedAt }, activity] = await Promise.all([
    todayPosts(supabase, ids),
    addedYou(supabase, userId, new Set(ids)),
    activityOn(supabase, mine ?? null, userId),
  ]);
  const back: Record<string, string> = {};
  for (const f of follows ?? []) {
    const at = backAt(addedAt, f.following_id as string, f.created_at as string);
    if (at) back[f.following_id as string] = at;
  }
  // null when the lookup failed, so nobody's song vanishes over a hiccup
  return { posts: error ? null : ((posts ?? []) as Post[]), addedMe, backAt: back, activity };
}

export async function getCore(userId: string): Promise<Core | null> {
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle<Profile>();
  if (!profile) return null;
  const [{ data: posts }, followers, following] = await Promise.all([
    supabase.from("posts").select("*").eq("user_id", profile.id).order("day", { ascending: false }).limit(400),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("following_id", profile.id),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", profile.id),
  ]);
  return {
    profile,
    posts: (posts ?? []) as Post[],
    followers: followers.count ?? 0,
    following: following.count ?? 0,
  };
}

// The songs you saved to your core, newest saved first.
export async function getSaved(supabase: Supabase): Promise<SavedSong[]> {
  const { data } = await supabase
    .from("saves")
    .select("created_at, post:posts(*, by:profiles!posts_user_id_fkey(*))")
    .order("created_at", { ascending: false })
    .limit(300);
  type Row = { created_at: string; post: (Post & { by: Profile | null }) | null };
  return ((data ?? []) as unknown as Row[])
    .filter((r) => r.post?.by)
    .map((r) => ({ ...(r.post as Post & { by: Profile }), saved_at: r.created_at }));
}

export async function getProfilePage(username: string, viewerId: string | null) {
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("username", username.toLowerCase())
    .maybeSingle<Profile>();
  if (!profile) return null;

  const [{ data: posts }, followers, following, viewerFollows] = await Promise.all([
    supabase
      .from("posts")
      .select("*")
      .eq("user_id", profile.id)
      .order("day", { ascending: false })
      .limit(1000),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("following_id", profile.id),
    supabase.from("follows").select("*", { count: "exact", head: true }).eq("follower_id", profile.id),
    viewerId && viewerId !== profile.id
      ? supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", viewerId)
          .eq("following_id", profile.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  return {
    profile,
    posts: (posts ?? []) as Post[],
    followers: followers.count ?? 0,
    following: following.count ?? 0,
    isFollowing: Boolean(viewerFollows.data),
  };
}

// Photos last one day. Unlink yesterday's (and older) from your songs, then
// delete every file in your folder that today's song isn't using. Files
// under an hour old are left alone: they may be mid-post in another tab.
export async function sweepPhotos(supabase: Awaited<ReturnType<typeof createClient>>, profile: Profile) {
  await supabase.rpc("clear_old_photos");
  const [{ data: today }, { data: files }] = await Promise.all([
    supabase.from("posts").select("photo_url").eq("user_id", profile.id).eq("day", todayIn(profile.timezone)).maybeSingle(),
    supabase.storage.from("photos").list(profile.id, { limit: 1000 }),
  ]);
  const keep = today?.photo_url?.split("/").pop();
  const hourAgo = Date.now() - 3600e3;
  const old = (files ?? []).filter((f) => f.name !== keep && Date.parse(f.created_at ?? "") < hourAgo);
  if (old.length) await supabase.storage.from("photos").remove(old.map((f) => `${profile.id}/${f.name}`));
}
