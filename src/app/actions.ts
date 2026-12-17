"use server";

import { revalidatePath } from "next/cache";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { getCore, getNews, getReactions, getSaved, getSession, streaksFor, activityFor, type News } from "@/lib/data";
import { supabaseUrl } from "@/lib/supabase/env";
import { needsFullName } from "@/lib/types";
import type { Core, Friend, MayKnow, Note, Post, Profile, Reactions, SavedSong } from "@/lib/types";
import { cleanLinks, findSpotifyLink, parseSongUrl, resolveSong, type ResolvedSong } from "@/lib/songs";
import { itunesSearch, type SongHit } from "@/lib/songSearch";
import { INVITE_COOKIE, cleanInvite } from "@/lib/invite";
import { fingerprint, phoneKey } from "@/lib/contactKey";
import { countOpenReports, isAdminEmail } from "@/lib/admin";

export type FormState = { error?: string; ok?: boolean } | undefined;

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, userId, profile } = await getSession();
  if (!userId) redirect("/login");

  const username = String(form.get("username") ?? "").trim().toLowerCase();
  const firstName = String(form.get("first_name") ?? "").trim().replace(/\s+/g, " ");
  const lastName = String(form.get("last_name") ?? "").trim().replace(/\s+/g, " ");
  const timezone = String(form.get("timezone") ?? "") || "UTC";

  if (!firstName || !lastName) return { error: "Add both your first and last name." };
  if (firstName.length > 30 || lastName.length > 30)
    return { error: "Names can be up to 30 characters each." };
  if (!/^[a-z0-9_]{3,20}$/.test(username))
    return { error: "Usernames are 3 to 20 letters, numbers or underscores." };
  // optional, new accounts only: so friends find them from their contacts
  const phone = String(form.get("phone") ?? "").trim();
  const phoneK = phone ? phoneKey(phone) : null;
  if (phone && !phoneK) return { error: "That phone number doesn't look right. Fix it, or leave it empty." };

  const row = {
    id: userId,
    username,
    first_name: firstName,
    last_name: lastName,
    display_name: `${firstName} ${lastName}`,
    timezone,
  };
  const { error } = profile
    ? await supabase.from("profiles").update(row).eq("id", userId)
    : await supabase.from("profiles").insert(row);

  if (error) {
    if (error.code === "23505") return { error: "That username is taken. Try another." };
    if (error.code === "42501") return { error: "Your email isn't on the invite list yet." };
    return { error: error.message };
  }
  if (!profile && phoneK) {
    await supabase.from("contact_keys").upsert(
      { user_id: userId, phone_hash: await fingerprint(phoneK), phone_hint: phoneK.slice(-2), updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    );
  }
  // Came in through someone's invite link: you're on each other's globes.
  if (!profile) {
    const jar = await cookies();
    const inviter = cleanInvite(jar.get(INVITE_COOKIE)?.value);
    if (inviter) {
      await supabase.rpc("accept_invite", { inviter });
      jar.delete(INVITE_COOKIE);
    }
  }
  revalidatePath("/", "layout");
  // From the My profile panel: stay right where you are on the Globe.
  if (profile && form.get("stay")) return { ok: true };
  // Filling in a missing name goes straight back to the Globe.
  redirect(profile && !needsFullName(profile) ? `/u/${username}` : "/");
}

export async function signOut() {
  const { supabase } = await getSession();
  await supabase.auth.signOut();
  redirect("/");
}

// ---------------------------------------------------------------------------
// Safety: reports, blocks, deleting your account, copyright takedowns
// ---------------------------------------------------------------------------

export type ReportReason = "spam" | "offensive" | "harassment" | "copyright" | "other";
const REASONS: ReportReason[] = ["spam", "offensive", "harassment", "copyright", "other"];

export async function reportUser(input: {
  reportedId: string;
  postId?: string | null;
  reason: ReportReason;
  note?: string;
}): Promise<{ error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in to report." };
  if (!REASONS.includes(input.reason)) return { error: "Pick a reason." };
  const { error } = await supabase.from("reports").insert({
    reported_id: input.reportedId,
    post_id: input.postId ?? null,
    reason: input.reason,
    note: (input.note ?? "").trim().slice(0, 500),
  });
  return error ? { error: "Couldn't send that. Try again." } : {};
}

export async function blockUser(profileId: string): Promise<{ error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in to block." };
  const { error } = await supabase.rpc("block_user", { target: profileId });
  if (error) return { error: "Couldn't block them. Try again." };
  revalidatePath("/", "layout");
  return {};
}

// Everything the My profile panel shows, in one trip.
export type MySettings = {
  email: string | null;
  profile: { username: string; display_name: string; first_name: string | null; last_name: string | null };
  findMe: FindMe;
  pushOff: PushKind[];
  blocked: { id: string; username: string; display_name: string }[];
  admin: { reports: number } | null; // only for the people on ADMIN_EMAILS
};

export async function loadSettings(): Promise<MySettings | null> {
  const { supabase, userId, profile } = await getSession();
  if (!userId || !profile) return null;
  const [{ data: blocks }, { data: keys }, { data: prefs }, { data: claims }] = await Promise.all([
    supabase.rpc("my_blocks"),
    supabase.from("contact_keys").select("phone_hint, findable").eq("user_id", userId).maybeSingle(),
    // missing until the push_prefs SQL is run: everything on
    supabase.from("push_prefs").select("off").eq("user_id", userId).maybeSingle(),
    supabase.auth.getClaims(),
  ]);
  const email = typeof claims?.claims?.email === "string" ? claims.claims.email : null;
  const admin = isAdminEmail(email) ? { reports: await countOpenReports() } : null;
  return {
    email,
    profile: {
      username: profile.username,
      display_name: profile.display_name,
      first_name: profile.first_name ?? null,
      last_name: profile.last_name ?? null,
    },
    findMe: { phoneHint: keys?.phone_hint ?? null, findable: keys?.findable ?? true },
    pushOff: (prefs?.off as PushKind[] | undefined) ?? [],
    blocked: (blocks ?? []) as MySettings["blocked"],
    admin,
  };
}

export async function unblockUser(profileId: string) {
  const { supabase, userId } = await getSession();
  if (!userId) redirect("/login");
  await supabase.from("blocks").delete().eq("blocker_id", userId).eq("blocked_id", profileId);
  revalidatePath("/", "layout");
}

// Everyone you could block, for the Blocked people list in My profile: all
// signed-up people you can see (people you blocked, or who blocked you, are
// already hidden by the database), with who's on your globe marked. The
// people you've blocked come from my_blocks() in loadSettings.
export type BlockPick = { id: string; username: string; display_name: string; avatar_url: string | null; friend: boolean };

export async function peopleToBlock(): Promise<BlockPick[]> {
  const { supabase, userId } = await getSession();
  if (!userId) return [];
  const PAGE = 1000; // the most one read returns
  const rows: { id: string; username: string; display_name: string; avatar_url: string | null }[] = [];
  for (let from = 0; from < 10 * PAGE; from += PAGE) {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .neq("id", userId)
      .order("display_name", { ascending: true })
      .order("id", { ascending: true })
      .range(from, from + PAGE - 1);
    if (error || !data) break;
    rows.push(...data);
    if (data.length < PAGE) break;
  }
  const { data: follows } = await supabase.from("follows").select("following_id").eq("follower_id", userId);
  const mine = new Set((follows ?? []).map((f) => f.following_id as string));
  return rows.map((r) => ({ ...r, friend: mine.has(r.id) }));
}

// Everything goes: photos first (storage doesn't cascade), then the account,
// which takes the profile, songs, follows and Spotify link with it.
export async function deleteAccount(_: FormState, form: FormData): Promise<FormState> {
  const { supabase, userId, profile } = await getSession();
  if (!userId) redirect("/login");
  const typed = String(form.get("confirm") ?? "").trim().replace(/^@/, "").toLowerCase();
  if (profile && typed !== profile.username) return { error: `Type ${profile.username} to confirm.` };

  // song photos sit in <id>/, profile pictures in <id>/avatar/ (a folder
  // lists as an entry with no id, and removing it by name removes nothing)
  const files: string[] = [];
  for (const dir of [userId, `${userId}/avatar`]) {
    const { data } = await supabase.storage.from("photos").list(dir, { limit: 1000 });
    for (const f of data ?? []) if (f.id) files.push(`${dir}/${f.name}`);
  }
  if (files.length) await supabase.storage.from("photos").remove(files);
  const { error } = await supabase.rpc("delete_me");
  if (error) return { error: "Couldn't delete your account. Try again in a minute." };
  await supabase.auth.signOut();
  redirect("/?bye=1");
}

export async function fileTakedown(_: FormState, form: FormData): Promise<FormState> {
  const { supabase } = await getSession();
  const field = (k: string) => String(form.get(k) ?? "").trim();
  const row = {
    name: field("name"),
    email: field("email"),
    work: field("work"),
    song_link: field("song_link"),
    good_faith: form.get("good_faith") === "on",
    signature: field("signature"),
  };
  if (!row.name || !row.email.includes("@") || !row.work || !row.song_link || !row.signature)
    return { error: "Please fill in every field." };
  if (!row.good_faith) return { error: "Please confirm the statement above your signature." };
  const { error } = await supabase.from("takedowns").insert(row);
  return error ? { error: "Couldn't send it. Try again." } : { ok: true };
}

// ---------------------------------------------------------------------------
// Posting
// ---------------------------------------------------------------------------

export async function previewSong(url: string): Promise<{ song?: ResolvedSong; error?: string }> {
  const { userId } = await getSession();
  if (!userId) return { error: "Sign in first." };
  if (!parseSongUrl(url))
    return { error: "Paste a link from Spotify, Apple Music, YouTube, SoundCloud, Tidal or Deezer." };
  const song = await resolveSong(url);
  if (!song) return { error: "Couldn't find that song. Check the link and try again." };
  return { song };
}

// Typing a song's name instead of pasting a link: Apple's free catalog
// search. The phone asks Apple itself first (lib/songSearch.ts), so launch-day
// traffic doesn't all come from one server address; this is the fallback.
export async function searchSongs(q: string): Promise<SongHit[]> {
  const { userId } = await getSession();
  if (!userId) return [];
  return itunesSearch(q);
}

export type NewPost = {
  songUrl: string;
  pageUrl: string | null;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  previewUrl: string | null;
  links: unknown;
  caption: string;
  photoUrl: string | null;
};

export async function createPost(input: NewPost): Promise<{ post?: Post; error?: string }> {
  const { supabase, userId, profile } = await getSession();
  if (!userId) redirect("/login");
  if (!profile || needsFullName(profile)) redirect("/welcome");

  const title = input.title.trim();
  const caption = input.caption.trim();
  if (!parseSongUrl(input.songUrl)) return { error: "That link doesn't look like a song." };
  if (!title) return { error: "The song needs a title." };
  if (caption.length > 100) return { error: "Keep the comment to 100 characters." };

  // Photos must be ones this person uploaded to their own folder.
  const photoBase = `${supabaseUrl}/storage/v1/object/public/photos/${userId}/`;
  const photo = input.photoUrl && input.photoUrl.startsWith(photoBase) ? input.photoUrl : null;

  const https = (v: string | null) => (v && v.startsWith("https://") ? v : null);
  // almost everyone listens on Spotify: give every post its direct Spotify link
  const links = cleanLinks(input.links);
  links.spotify ??= (await findSpotifyLink(title, input.artist.trim())) ?? undefined;
  const song = {
    song_url: input.songUrl,
    page_url: https(input.pageUrl),
    title: title.slice(0, 200),
    artist: input.artist.trim().slice(0, 200),
    album: input.album.trim().slice(0, 200) || null,
    artwork_url: https(input.artworkUrl),
    preview_url: https(input.previewUrl),
    photo_url: photo,
    platform_links: links,
    caption,
  };
  const place = await postedFrom();
  const add = (row: typeof song & { place?: string }) => supabase.from("posts").insert(row).select().single<Post>();
  let { data, error } = await add(place ? { ...song, place } : song);
  // before the place column exists, songs still post without it
  if (error?.code === "PGRST204" && place) ({ data, error } = await add(song));

  if (error) {
    if (error.code === "23505") return { error: "You've already shared today's song." };
    return { error: error.message };
  }
  revalidatePath("/", "layout");
  return { post: data ?? undefined };
}

function safeDecode(v: string) {
  try {
    return decodeURIComponent(v);
  } catch {
    return v;
  }
}

// Roughly where a song was posted from: the city their connection is in, as
// Vercel sees it (the same guess the weather uses, so nobody is asked).
async function postedFrom() {
  const h = await headers();
  const city = safeDecode(h.get("x-vercel-ip-city") ?? "").trim();
  if (!city) return undefined;
  const country = h.get("x-vercel-ip-country") ?? "",
    region = h.get("x-vercel-ip-country-region") ?? "";
  let where = region;
  if (country && country !== "US") {
    try {
      where = new Intl.DisplayNames(["en"], { type: "region" }).of(country) ?? country;
    } catch {
      where = country;
    }
  }
  return (where ? `${city}, ${where}` : city).slice(0, 80);
}

// Add a photo to today's song after it's posted, swap it, or take it off.
// This isn't a redo: the song stays, only its photo changes. The database
// only lets you change the photo on your own song from today.
export async function setPostPhoto(postId: string, photoUrl: string | null): Promise<{ error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) redirect("/login");
  const photoBase = `${supabaseUrl}/storage/v1/object/public/photos/${userId}/`;
  if (photoUrl && !photoUrl.startsWith(photoBase)) return { error: "That photo isn't yours." };
  const { data: post } = await supabase
    .from("posts")
    .select("photo_url")
    .eq("id", postId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!post) return { error: "Couldn't find your song." };
  const { data: saved, error } = await supabase
    .from("posts")
    .update({ photo_url: photoUrl })
    .eq("id", postId)
    .select("id");
  if (error || !saved?.length) return { error: "You can only change the photo on today's song." };
  // the photo it had before goes now
  const old = post.photo_url?.split("/photos/").pop();
  if (old && old !== photoUrl?.split("/photos/").pop() && old.startsWith(`${userId}/`))
    await supabase.storage.from("photos").remove([old]);
  revalidatePath("/", "layout");
  return {};
}

// Take back today's song so you can post another. One redo per day; the
// database refuses a second one.
export async function deleteTodayPost(postId: string): Promise<FormState> {
  const { supabase, userId } = await getSession();
  if (!userId) redirect("/login");
  const { data: post } = await supabase.from("posts").select("photo_url").eq("id", postId).maybeSingle();
  const { error } = await supabase.from("posts").delete().eq("id", postId);
  if (error) return { error: error.code === "P0001" ? "You've already used today's redo." : error.message };
  // the old song's photo goes with it
  const file = post?.photo_url?.split("/photos/").pop();
  if (file?.startsWith(`${userId}/`)) await supabase.storage.from("photos").remove([file]);
  revalidatePath("/", "layout");
}

// ---------------------------------------------------------------------------
// Following
// ---------------------------------------------------------------------------

export async function searchPeople(q: string): Promise<(Profile & { following: boolean })[]> {
  const { supabase, userId } = await getSession();
  if (!userId) return [];
  // Strip characters that mean something to PostgREST filters.
  const term = q.trim().replace(/^@/, "").replace(/[%_,()*\\]/g, "").slice(0, 40);
  // People already on your globe don't show here, so the 30 slots go to new faces.
  const { data: follows } = await supabase.from("follows").select("following_id").eq("follower_id", userId);
  const followed = new Set((follows ?? []).map((f) => f.following_id as string));
  let query = supabase.from("profiles").select("*").neq("id", userId).limit(30);
  if (followed.size) query = query.not("id", "in", `(${[...followed].join(",")})`);
  query = term
    ? query.or(`username.ilike.%${term}%,display_name.ilike.%${term}%`)
    : query.order("created_at", { ascending: false });
  const { data } = await query;
  return ((data ?? []) as Profile[]).map((p) => ({ ...p, following: followed.has(p.id) }));
}

// People you may know: anyone not on your globe yet who knows at least one
// person on your globe (either of them added the other), most shared friends
// first. Each comes with those shared friends, so you can see who links you.
// People who added you come back too, so their row can say who you share.
export async function mayKnow(): Promise<MayKnow[]> {
  const { supabase, userId } = await getSession();
  if (!userId) return [];
  const { data: mine } = await supabase.from("follows").select("following_id").eq("follower_id", userId).limit(300);
  const globe = (mine ?? []).map((f) => f.following_id as string);
  if (!globe.length) return [];
  const onGlobe = new Set(globe);
  // the follows table only shows people you haven't blocked (or been blocked by)
  const [{ data: out }, { data: inn }] = await Promise.all([
    supabase.from("follows").select("follower_id, following_id").in("follower_id", globe).limit(1000),
    supabase.from("follows").select("follower_id, following_id").in("following_id", globe).limit(1000),
  ]);
  const shared = new Map<string, Set<string>>();
  const link = (friend: string, other: string) => {
    if (other === userId || onGlobe.has(other)) return;
    let s = shared.get(other);
    if (!s) shared.set(other, (s = new Set()));
    s.add(friend);
  };
  for (const f of out ?? []) link(f.follower_id as string, f.following_id as string);
  for (const f of inn ?? []) link(f.following_id as string, f.follower_id as string);
  const top = [...shared.entries()].sort((a, b) => b[1].size - a[1].size).slice(0, 60);
  if (!top.length) return [];
  const ids = new Set(top.flatMap(([id, s]) => [id, ...s]));
  const { data: people } = await supabase.from("profiles").select("*").in("id", [...ids]);
  const byId = new Map(((people ?? []) as Profile[]).map((p) => [p.id, p]));
  return top
    .filter(([id]) => byId.has(id))
    .map(([id, s]) => ({
      ...byId.get(id)!,
      mutuals: [...s].map((m) => byId.get(m)).filter((p): p is Profile => Boolean(p)),
    }))
    .filter((p) => p.mutuals.length > 0)
    .sort((a, b) => b.mutuals.length - a.mutuals.length || a.display_name.localeCompare(b.display_name));
}

// Take someone off your globe: you stop following them. Tapping the add
// button again on their globe follows them again (the "added you" push only
// ever goes out once per pair, so they aren't pinged twice).
export async function unfollow(profileId: string): Promise<{ error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) redirect("/login");
  const { error } = await supabase.from("follows").delete().eq("follower_id", userId).eq("following_id", profileId);
  if (error) return { error: "Couldn't take them off. Try again." };
  revalidatePath("/", "layout");
  return {};
}

// Follow someone and hand back their tile for the Globe.
export async function follow(profileId: string): Promise<{ friend?: Friend; error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) redirect("/login");
  const { error } = await supabase.from("follows").insert({ following_id: profileId });
  if (error && error.code !== "23505") return { error: error.message };
  const [{ data: profile }, { data: post }, { data: hidden }, { data: back }, streaks, active] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", profileId).single<Profile>(),
    supabase.from("today_posts").select("*").eq("user_id", profileId).maybeSingle<Post>(),
    supabase.from("hidden_songs").select("hidden_id").eq("hidden_id", profileId).maybeSingle(),
    supabase.from("follows").select("follower_id").eq("follower_id", profileId).eq("following_id", userId).maybeSingle(),
    streaksFor(supabase, [profileId]),
    activityFor(supabase, [profileId]),
  ]);
  if (!profile) return { error: "Couldn't find that person." };
  revalidatePath("/", "layout");
  return {
    friend: {
      ...profile,
      post: post ?? null,
      followed_at: new Date().toISOString(),
      followed_back_at: null,
      follows_me: Boolean(back),
      hidden: Boolean(hidden),
      streak: streaks ? (streaks.get(profileId) ?? 0) : undefined,
      ...(active ? { active: active.get(profileId)?.n ?? 0, last_day: active.get(profileId)?.last ?? null } : {}),
    },
  };
}

// Hide someone's songs from your globe, or show them again. You keep
// following them, and they're never told.
export async function hideSongs(profileId: string, hide: boolean): Promise<{ error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) redirect("/login");
  const { error } = hide
    ? await supabase.from("hidden_songs").insert({ hidden_id: profileId })
    : await supabase.from("hidden_songs").delete().eq("user_id", userId).eq("hidden_id", profileId);
  if (error && error.code !== "23505") return { error: "Couldn't change that. Try again." };
  revalidatePath("/", "layout");
  return {};
}

// ---------------------------------------------------------------------------
// Feels and notes on a song
// ---------------------------------------------------------------------------

export async function loadReactions(postId: string): Promise<Reactions | null> {
  const { supabase, userId } = await getSession();
  if (!userId) return null;
  return getReactions(supabase, postId);
}

export async function feelSong(postId: string, on: boolean): Promise<{ error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in to like songs." };
  const { error } = on
    ? await supabase.from("feels").insert({ post_id: postId })
    : await supabase.from("feels").delete().eq("post_id", postId).eq("user_id", userId);
  return error && error.code !== "23505" ? { error: "Couldn't do that. Try again." } : {};
}

// Save someone's song to your core, or take it back out.
export async function saveSong(postId: string, on: boolean): Promise<{ error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in to save songs." };
  const { error } = on
    ? await supabase.from("saves").insert({ post_id: postId })
    : await supabase.from("saves").delete().eq("post_id", postId).eq("user_id", userId);
  return error && error.code !== "23505" ? { error: "Couldn't do that. Try again." } : {};
}

export async function loadSaved(): Promise<SavedSong[]> {
  const { supabase, userId } = await getSession();
  if (!userId) return [];
  return getSaved(supabase);
}

export async function addNote(postId: string, body: string): Promise<{ note?: Note; error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in to leave a note." };
  const text = body.trim().slice(0, 200);
  if (!text) return { error: "Write something first." };
  const { data, error } = await supabase
    .from("notes")
    .insert({ post_id: postId, body: text })
    .select("id, post_id, body, created_at, user:profiles!notes_user_id_fkey(*)")
    .single();
  if (error || !data) return { error: "Couldn't post that note. Try again." };
  return { note: data as unknown as Note };
}

export async function deleteNote(noteId: string): Promise<{ error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in first." };
  const { error } = await supabase.from("notes").delete().eq("id", noteId);
  return error ? { error: "Couldn't delete that note. Try again." } : {};
}

export async function loadNews(): Promise<News | null> {
  const { userId } = await getSession();
  if (!userId) return null;
  return getNews(userId);
}

// Which of your contacts are already here. The phone sends only fingerprints
// of their emails and numbers (lib/contactKey.ts); each match comes back with
// the fingerprints it matched, so the phone can say which contact it is.
export type ContactMatch = Profile & { following: boolean; keys: string[] };

const HASH = /^[0-9a-f]{64}$/;

export async function matchContacts(emailHashes: string[], phoneHashes: string[]): Promise<{ matches?: ContactMatch[]; error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in first." };
  const clean = (l: string[]) => [...new Set(l.filter((h) => typeof h === "string" && HASH.test(h)))];
  const emails = clean(emailHashes);
  const phones = clean(phoneHashes);
  if (emails.length + phones.length > 2000) return { error: "Too many at once." };
  if (!emails.length && !phones.length) return { matches: [] };
  const [{ data, error }, { data: follows }] = await Promise.all([
    supabase.rpc("people_from_contacts", { email_hashes: emails, phone_hashes: phones }),
    supabase.from("follows").select("following_id").eq("follower_id", userId),
  ]);
  if (error) return { error: error.code === "P0001" ? error.message : "Couldn't check your contacts. Try again." };
  const followed = new Set((follows ?? []).map((f) => f.following_id as string));
  type Row = Pick<Profile, "id" | "username" | "display_name" | "first_name" | "last_name" | "avatar_url"> & { matched: string };
  const byId = new Map<string, ContactMatch>();
  for (const r of (data ?? []) as Row[]) {
    const had = byId.get(r.id);
    if (had) had.keys.push(r.matched);
    else {
      const { matched, ...p } = r;
      byId.set(r.id, { ...p, timezone: "UTC", created_at: "", following: followed.has(r.id), keys: [matched] });
    }
  }
  return { matches: [...byId.values()] };
}

// Your own side of it: a phone number friends can find you by (kept only as a
// fingerprint and its last two digits), and whether you can be found at all.
export type FindMe = { phoneHint: string | null; findable: boolean };

export async function loadFindMe(): Promise<FindMe | null> {
  const { supabase, userId } = await getSession();
  if (!userId) return null;
  const { data } = await supabase.from("contact_keys").select("phone_hint, findable").eq("user_id", userId).maybeSingle();
  return { phoneHint: data?.phone_hint ?? null, findable: data?.findable ?? true };
}

export async function saveFindMe(input: { phone?: string | null; findable?: boolean }): Promise<{ me?: FindMe; error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in first." };
  const row: { user_id: string; updated_at: string; phone_hash?: string | null; phone_hint?: string | null; findable?: boolean } = {
    user_id: userId,
    updated_at: new Date().toISOString(),
  };
  if (input.phone !== undefined) {
    if (input.phone === null || !input.phone.trim()) {
      row.phone_hash = null;
      row.phone_hint = null;
    } else {
      const key = phoneKey(input.phone);
      if (!key) return { error: "That doesn't look like a phone number." };
      row.phone_hash = await fingerprint(key);
      row.phone_hint = key.slice(-2);
    }
  }
  if (input.findable !== undefined) row.findable = Boolean(input.findable);
  const { data, error } = await supabase
    .from("contact_keys")
    .upsert(row, { onConflict: "user_id" })
    .select("phone_hint, findable")
    .single();
  if (error) return { error: "Couldn't save that. Try again." };
  return { me: { phoneHint: data.phone_hint, findable: data.findable } };
}

export async function loadCore(userId: string): Promise<Core | null> {
  const { userId: me } = await getSession();
  if (!me) return null;
  return getCore(userId);
}


// Settings > Notifications: the kinds of push someone turned off
// (supabase/migrations/20261210000000_push_prefs.sql).
const PUSH_KINDS = ["post", "friend", "reaction", "saved", "crowned", "lol", "nudge", "crownnudge"] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

export async function savePushOff(off: PushKind[]): Promise<{ off?: PushKind[]; error?: string }> {
  const { supabase, userId } = await getSession();
  if (!userId) return { error: "Sign in first." };
  const clean = PUSH_KINDS.filter((k) => off.includes(k));
  const { error } = await supabase
    .from("push_prefs")
    .upsert({ user_id: userId, off: clean, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return { error: "Couldn't save that. Try again." };
  return { off: clean };
}
