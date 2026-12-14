import "server-only";
import { createClient as createAdmin, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseUrl } from "./supabase/env";
import { addDays, streakInfo, todayIn } from "./day";

// The numbers behind /admin. Everything is read with the secret key (so it
// sees every row, past the usual privacy rules) and only ever on the server,
// for the people listed in ADMIN_EMAILS. Nothing here writes.
//
// It reads whole tables and counts in JavaScript, which is simple and fine
// for thousands of rows. Past roughly 100k posts, move the counting into SQL.

export const ADMIN_TZ = process.env.ADMIN_TZ || "America/Denver";

export function adminEmails(): string[] {
  return (process.env.ADMIN_EMAILS ?? "")
    .split(/[,;\s]+/)
    .map((s) => s.replace(/^["'<]+|[">']+$/g, "").trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: unknown): boolean {
  return typeof email === "string" && adminEmails().includes(email.trim().toLowerCase());
}

function admin(): SupabaseClient | null {
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !key) return null;
  return createAdmin(supabaseUrl, key, { auth: { persistSession: false } });
}

// Every row of a table, 1000 at a time (the most PostgREST hands back at once).
// A table that doesn't exist yet (a migration not run) reads as empty.
async function all<T>(db: SupabaseClient, table: string, cols: string): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(table).select(cols).range(from, from + 999);
    if (error) {
      if (from === 0) console.warn(`admin: couldn't read ${table}: ${error.message}`);
      break;
    }
    out.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

// Profile photos too, when that column is there (it is since the avatars migration).
async function profilesWithAvatars(db: SupabaseClient): Promise<Profile[]> {
  const rows = await all<Profile>(db, "profiles", "id, username, display_name, timezone, created_at, avatar_url");
  return rows.length ? rows : all<Profile>(db, "profiles", "id, username, display_name, timezone, created_at");
}

async function authUsers(db: SupabaseClient) {
  const out: { id: string; email: string | null; created_at: string; last_sign_in_at: string | null }[] = [];
  for (let page = 1; page < 200; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) break;
    for (const u of data.users)
      out.push({ id: u.id, email: u.email ?? null, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at ?? null });
    if (data.users.length < 1000) break;
  }
  return out;
}

type Row = { user_id: string; created_at: string };
type Profile = { id: string; username: string; display_name: string; timezone: string; created_at: string; avatar_url?: string | null };
type PostRow = Row & { id: string; day: string; title: string; artist: string; artwork_url: string | null };
type Vote = { voter_id: string; poster_id: string; post_id: string; created_at: string };
type Msg = Row & { to_id: string | null };
type Follow = { follower_id: string; following_id: string; created_at: string };
type Push = { user_id: string; endpoint: string };

const dayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: ADMIN_TZ });
const hourFmt = new Intl.DateTimeFormat("en-US", { timeZone: ADMIN_TZ, hour: "numeric", hourCycle: "h23" });
const dayOf = (iso: string) => dayFmt.format(new Date(iso));
const hourOf = (iso: string) => Number(hourFmt.format(new Date(iso))) % 24;

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86_400_000);
}

// Monday of the week a day falls in.
function weekOf(day: string) {
  const d = new Date(day + "T12:00:00Z");
  return addDays(day, -((d.getUTCDay() + 6) % 7));
}

export type Point = { day: string; value: number };
export type Series = { key: string; label: string; points: Point[]; total: number };

export type Stats = Awaited<ReturnType<typeof loadStats>>;

export async function loadStats(rangeDays: number | null) {
  const db = admin();
  if (!db) return null;

  const [users, profiles, posts, feels, notes, messages, votes, saves, follows, redos, pushes] = await Promise.all([
    authUsers(db),
    profilesWithAvatars(db),
    all<PostRow>(db, "posts", "id, user_id, day, created_at, title, artist, artwork_url"),
    all<Row>(db, "feels", "user_id, created_at"),
    all<Row>(db, "notes", "user_id, created_at"),
    all<Msg>(db, "messages", "user_id, to_id, created_at"),
    all<Vote>(db, "votes", "voter_id, poster_id, post_id, created_at"),
    all<Row>(db, "saves", "user_id, created_at"),
    all<Follow>(db, "follows", "follower_id, following_id, created_at"),
    all<Row>(db, "post_redos", "user_id, created_at"),
    all<Push>(db, "push_subs", "user_id, endpoint"),
  ]);

  const today = todayIn(ADMIN_TZ);
  const profileOf = new Map(profiles.map((p) => [p.id, p]));
  const firstDay = profiles.reduce((m, p) => (dayOf(p.created_at) < m ? dayOf(p.created_at) : m), today);
  const start = rangeDays ? addDays(today, -(rangeDays - 1)) : firstDay;
  const days: string[] = [];
  for (let d = start; d <= today; d = addDays(d, 1)) days.push(d);

  // --- who did anything, on which day -----------------------------------------
  // "Active" = posted, liked, left a note, chatted, crowned, saved or followed.
  const active = new Map<string, Set<string>>(); // day -> user ids
  const touch = (user: string, iso: string) => {
    const d = dayOf(iso);
    let s = active.get(d);
    if (!s) active.set(d, (s = new Set()));
    s.add(user);
  };
  for (const r of posts) touch(r.user_id, r.created_at);
  for (const r of feels) touch(r.user_id, r.created_at);
  for (const r of notes) touch(r.user_id, r.created_at);
  for (const r of messages) touch(r.user_id, r.created_at);
  for (const r of votes) touch(r.voter_id, r.created_at);
  for (const r of saves) touch(r.user_id, r.created_at);
  for (const r of follows) touch(r.follower_id, r.created_at);

  const activeIn = (from: string, to: string) => {
    const s = new Set<string>();
    for (let d = from; d <= to; d = addDays(d, 1)) for (const u of active.get(d) ?? []) s.add(u);
    return s.size;
  };
  const dau = (d: string) => active.get(d)?.size ?? 0;
  const wau = (d: string) => activeIn(addDays(d, -6), d);
  const mau = (d: string) => activeIn(addDays(d, -29), d);

  // --- per day counts ------------------------------------------------------------
  const perDay = (rows: { created_at: string }[]) => {
    const m = new Map<string, number>();
    for (const r of rows) {
      const d = dayOf(r.created_at);
      m.set(d, (m.get(d) ?? 0) + 1);
    }
    return m;
  };
  const series = (key: string, label: string, rows: { created_at: string }[]): Series => {
    const m = perDay(rows);
    const points = days.map((day) => ({ day, value: m.get(day) ?? 0 }));
    return { key, label, points, total: points.reduce((a, p) => a + p.value, 0) };
  };

  const signups = series("signups", "New users", profiles);
  let running = profiles.filter((p) => dayOf(p.created_at) < start).length;
  const totalUsers = signups.points.map((p) => ({ day: p.day, value: (running += p.value) }));

  // New people per week (Monday weeks), the last 12, oldest first; this week so far last.
  const weekCount = new Map<string, number>();
  for (const p of profiles) {
    const w = weekOf(dayOf(p.created_at));
    weekCount.set(w, (weekCount.get(w) ?? 0) + 1);
  }
  const weeklySignups: Point[] = [];
  for (let i = 11; i >= 0; i--) {
    const w = addDays(weekOf(today), -7 * i);
    weeklySignups.push({ day: w, value: weekCount.get(w) ?? 0 });
  }

  const activity = {
    dau: days.map((day) => ({ day, value: dau(day) })),
    wau: days.map((day) => ({ day, value: wau(day) })),
    mau: days.map((day) => ({ day, value: mau(day) })),
  };

  const engagement: Series[] = [
    series("posts", "Songs posted", posts),
    series("votes", "Crowns given", votes),
    series("feels", "Likes", feels),
    series("notes", "Notes on songs", notes),
    series("messages", "Chat messages", messages),
    series("saves", "Songs saved", saves),
    series("follows", "Follows", follows),
    series("redos", "Redos", redos),
  ];

  // --- headline numbers, with the same span just before for comparison -------------
  const countIn = (rows: { created_at: string }[], from: string, to: string) =>
    rows.reduce((n, r) => {
      const d = dayOf(r.created_at);
      return d >= from && d <= to ? n + 1 : n;
    }, 0);
  const wkFrom = addDays(today, -6);
  const prevFrom = addDays(today, -13);
  const prevTo = addDays(today, -7);
  const mauNow = mau(today);
  const kpis = {
    totalUsers: profiles.length,
    authOnly: users.filter((u) => !profileOf.has(u.id)).length,
    newThisWeek: countIn(profiles, wkFrom, today),
    newLastWeek: countIn(profiles, prevFrom, prevTo),
    newToday: countIn(profiles, today, today),
    newYesterday: countIn(profiles, addDays(today, -1), addDays(today, -1)),
    new30: countIn(profiles, addDays(today, -29), today),
    newPrev30: countIn(profiles, addDays(today, -59), addDays(today, -30)),
    dau: dau(today),
    dauYesterday: dau(addDays(today, -1)),
    wau: wau(today),
    wauLastWeek: wau(prevTo),
    mau: mauNow,
    mauLastMonth: mau(addDays(today, -30)),
    stickiness: mauNow ? wau(today) / mauNow : 0,
    postsToday: posts.filter((p) => dayOf(p.created_at) === today).length,
    postsThisWeek: countIn(posts, wkFrom, today),
    postsLastWeek: countIn(posts, prevFrom, prevTo),
    crownsThisWeek: countIn(votes, wkFrom, today),
    crownsLastWeek: countIn(votes, prevFrom, prevTo),
    likesThisWeek: countIn(feels, wkFrom, today),
    likesLastWeek: countIn(feels, prevFrom, prevTo),
    totalPosts: posts.length,
    totalCrowns: votes.length,
    avgFollowing: profiles.length ? follows.length / profiles.length : 0,
  };

  // --- streaks (each person's own calendar) -------------------------------------------
  const postDays = new Map<string, string[]>();
  for (const p of posts) {
    const a = postDays.get(p.user_id);
    if (a) a.push(p.day);
    else postDays.set(p.user_id, [p.day]);
  }
  const streakRows = profiles.map((p) => {
    const ds = postDays.get(p.id) ?? [];
    const st = streakInfo(ds, todayIn(p.timezone)); // savers included, as in the app
    return { id: p.id, current: st.days, longest: st.best, daysPosted: new Set(ds).size };
  });
  const streakBuckets = [
    { label: "0", test: (n: number) => n === 0 },
    { label: "1", test: (n: number) => n === 1 },
    { label: "2–3", test: (n: number) => n >= 2 && n <= 3 },
    { label: "4–6", test: (n: number) => n >= 4 && n <= 6 },
    { label: "7–13", test: (n: number) => n >= 7 && n <= 13 },
    { label: "14–29", test: (n: number) => n >= 14 && n <= 29 },
    { label: "30+", test: (n: number) => n >= 30 },
  ].map((b) => ({ label: b.label, value: streakRows.filter((r) => b.test(r.current)).length }));

  // streak facts: who's on one, who'll lose one tonight, badges earned
  const postedToday = new Set(profiles.filter((p) => (postDays.get(p.id) ?? []).includes(todayIn(p.timezone))).map((p) => p.id));
  const streakFacts = {
    live: streakRows.filter((r) => r.current >= 2).length,
    atRisk: streakRows.filter((r) => r.current > 0 && !postedToday.has(r.id)).length,
    badges: [7, 30, 100, 365].map((n) => ({ n, people: streakRows.filter((r) => r.longest >= n).length })),
    longest: [...streakRows]
      .filter((r) => r.current >= 2)
      .sort((a, b) => b.current - a.current)
      .slice(0, 10)
      .map((r) => {
        const p = profiles.find((x) => x.id === r.id)!;
        return { name: p.display_name ?? p.username ?? "?", days: r.current, best: r.longest };
      }),
  };

  // --- funnel -----------------------------------------------------------------------
  const posters = new Set(posts.map((p) => p.user_id));
  const followers = new Set(follows.map((f) => f.follower_id));
  const crowners = new Set(votes.map((v) => v.voter_id));
  const funnel = [
    { label: "Signed up (email confirmed)", value: users.length },
    { label: "Finished their profile", value: profiles.length },
    { label: "Added a friend", value: profiles.filter((p) => followers.has(p.id)).length },
    { label: "Posted a song", value: profiles.filter((p) => posters.has(p.id)).length },
    { label: "Crowned a song", value: profiles.filter((p) => crowners.has(p.id)).length },
    { label: "Posted on 3+ days", value: streakRows.filter((r) => r.daysPosted >= 3).length },
    { label: "Posted on 7+ days", value: streakRows.filter((r) => r.daysPosted >= 7).length },
  ];

  // --- weekly retention: of the people who joined in a week, the share active N weeks later
  const activeWeeks = new Map<string, Set<string>>(); // user -> week starts
  for (const [d, us] of active)
    for (const u of us) {
      let s = activeWeeks.get(u);
      if (!s) activeWeeks.set(u, (s = new Set()));
      s.add(weekOf(d));
    }
  const thisWeek = weekOf(today);
  const cohortMap = new Map<string, string[]>();
  for (const p of profiles) {
    const w = weekOf(dayOf(p.created_at));
    const a = cohortMap.get(w);
    if (a) a.push(p.id);
    else cohortMap.set(w, [p.id]);
  }
  const WEEKS = 8;
  const cohorts = [...cohortMap.entries()]
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, 10)
    .map(([week, ids]) => {
      const cells: (number | null)[] = [];
      for (let n = 0; n < WEEKS; n++) {
        const w = addDays(week, 7 * n);
        if (w > thisWeek) cells.push(null);
        else cells.push(ids.filter((id) => activeWeeks.get(id)?.has(w)).length / ids.length);
      }
      return { week, size: ids.length, cells };
    });

  // --- when people post (Derek's clock) and which weekday ---------------------------------
  const hours = Array.from({ length: 24 }, (_, h) => ({ label: String(h), value: 0 }));
  for (const p of posts) hours[hourOf(p.created_at)].value++;
  const WD = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  const weekdays = WD.map((label) => ({ label, value: 0 }));
  for (const p of posts) weekdays[(new Date(p.day + "T12:00:00Z").getUTCDay() + 6) % 7].value++;

  // --- music ---------------------------------------------------------------------------
  const rangePosts = posts.filter((p) => p.day >= start);
  const tally = <K,>(items: K[], key: (k: K) => string) => {
    const m = new Map<string, { n: number; item: K }>();
    for (const it of items) {
      const k = key(it);
      const e = m.get(k);
      if (e) e.n++;
      else m.set(k, { n: 1, item: it });
    }
    return [...m.values()].sort((a, b) => b.n - a.n);
  };
  const norm = (s: string) => s.toLowerCase().trim();
  const topArtists = tally(rangePosts, (p) => norm(p.artist)).slice(0, 10).map((e) => ({ label: e.item.artist, value: e.n }));
  const topSongs = tally(rangePosts, (p) => norm(p.title) + "|" + norm(p.artist))
    .slice(0, 10)
    .map((e) => ({ title: e.item.title, artist: e.item.artist, artwork: e.item.artwork_url, value: e.n }));
  const crownsByPost = tally(votes.filter((v) => dayOf(v.created_at) >= start), (v) => v.post_id).slice(0, 10);
  const postById = new Map(posts.map((p) => [p.id, p]));
  const mostCrowned = crownsByPost
    .map((e) => ({ post: postById.get(e.item.post_id), value: e.n }))
    .filter((e) => e.post)
    .map((e) => ({ title: e.post!.title, artist: e.post!.artist, artwork: e.post!.artwork_url, by: profileOf.get(e.post!.user_id)?.username ?? "?", day: e.post!.day, value: e.value }));

  // --- people ----------------------------------------------------------------------------
  const lastActive = new Map<string, string>();
  for (const [d, us] of active) for (const u of us) if ((lastActive.get(u) ?? "") < d) lastActive.set(u, d);
  const crownsGot = new Map<string, number>();
  for (const v of votes) crownsGot.set(v.poster_id, (crownsGot.get(v.poster_id) ?? 0) + 1);
  const followerCount = new Map<string, number>();
  const followingCount = new Map<string, number>();
  // The first people someone added: for a newcomer that's usually whoever invited them.
  const firstFollows = new Map<string, Follow[]>();
  for (const f of follows) {
    followerCount.set(f.following_id, (followerCount.get(f.following_id) ?? 0) + 1);
    followingCount.set(f.follower_id, (followingCount.get(f.follower_id) ?? 0) + 1);
    const a = firstFollows.get(f.follower_id);
    if (a) a.push(f);
    else firstFollows.set(f.follower_id, [f]);
  }
  const postCount = new Map<string, number>();
  for (const p of posts) postCount.set(p.user_id, (postCount.get(p.user_id) ?? 0) + 1);
  const streakOf = new Map(streakRows.map((r) => [r.id, r]));
  const emailOf = new Map(users.map((u) => [u.id, u.email]));
  const lastSignIn = new Map(users.map((u) => [u.id, u.last_sign_in_at]));
  const pushOf = new Map<string, Set<string>>();
  for (const s of pushes) {
    let set = pushOf.get(s.user_id);
    if (!set) pushOf.set(s.user_id, (set = new Set()));
    set.add(s.endpoint.startsWith("apns:") ? "iPhone app" : "Web");
  }
  const people = profiles
    .map((p) => {
      const s = streakOf.get(p.id)!;
      return {
        id: p.id,
        username: p.username,
        name: p.display_name,
        avatar: p.avatar_url ?? null,
        joinedAt: p.created_at,
        following: followingCount.get(p.id) ?? 0,
        posts: postCount.get(p.id) ?? 0,
        firstFriends: (firstFollows.get(p.id) ?? [])
          .sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
          .slice(0, 3)
          .map((f) => profileOf.get(f.following_id)?.username)
          .filter((u): u is string => !!u),
        email: emailOf.get(p.id) ?? null,
        joined: dayOf(p.created_at),
        lastActive: lastActive.get(p.id) ?? null,
        lastSignIn: lastSignIn.get(p.id) ? dayOf(lastSignIn.get(p.id)!) : null,
        daysPosted: s.daysPosted,
        streak: s.current,
        longest: s.longest,
        crowns: crownsGot.get(p.id) ?? 0,
        followers: followerCount.get(p.id) ?? 0,
        push: [...(pushOf.get(p.id) ?? [])].join(", "),
        timezone: p.timezone,
      };
    })
    .sort((a, b) => (a.joinedAt < b.joinedAt ? 1 : -1));

  // Signed in with their email but never picked a name and username.
  const unfinished = users
    .filter((u) => !profileOf.has(u.id))
    .map((u) => ({ email: u.email, signedUpAt: u.created_at }))
    .sort((a, b) => (a.signedUpAt < b.signedUpAt ? 1 : -1));

  const pushUsers = {
    app: [...pushOf.values()].filter((s) => s.has("iPhone app")).length,
    web: [...pushOf.values()].filter((s) => s.has("Web")).length,
    none: profiles.length - pushOf.size,
  };

  // dormant: active before, nothing in the last 14 days
  const dormant = people.filter((p) => p.lastActive && daysBetween(p.lastActive, today) > 14).length;
  const neverActive = people.filter((p) => !p.lastActive).length;

  return {
    generatedAt: new Date().toISOString(),
    tz: ADMIN_TZ,
    today,
    start,
    kpis,
    totalUsers,
    signups,
    weeklySignups,
    unfinished,
    activity,
    engagement,
    streakBuckets,
    streakFacts,
    funnel,
    cohorts,
    hours,
    weekdays,
    topArtists,
    topSongs,
    mostCrowned,
    people,
    pushUsers,
    dormant,
    neverActive,
  };
}

// --- reports (Report on a song or a globe, Safety.tsx) ----------------------------
// "Open" = not handled yet. handled_at comes from
// supabase/migrations/20261211000000_report_handled.sql; before that's run,
// every report counts as open.

export type ReportRow = {
  id: string;
  reason: string;
  note: string;
  created_at: string;
  handled_at: string | null;
  reporter: { username: string; name: string } | null;
  reported: { id: string; username: string; name: string } | null;
  post: { id: string; title: string; artist: string; artwork: string | null; caption: string; photo: string | null; day: string } | null;
  reportsOnThem: number; // all reports ever against the same person
};

type RawReport = { id: string; reporter_id: string; reported_id: string; post_id: string | null; reason: string; note: string; created_at: string; handled_at?: string | null };

async function rawReports(db: SupabaseClient): Promise<RawReport[]> {
  const cols = "id, reporter_id, reported_id, post_id, reason, note, created_at";
  const withHandled = await db.from("reports").select(`${cols}, handled_at`).order("created_at", { ascending: false }).limit(300);
  if (!withHandled.error) return (withHandled.data ?? []) as RawReport[];
  const plain = await db.from("reports").select(cols).order("created_at", { ascending: false }).limit(300);
  return (plain.data ?? []) as RawReport[];
}

export async function countOpenReports(): Promise<number> {
  const db = admin();
  if (!db) return 0;
  const r = await db.from("reports").select("id", { count: "exact", head: true }).is("handled_at", null);
  if (!r.error) return r.count ?? 0;
  const all = await db.from("reports").select("id", { count: "exact", head: true });
  return all.count ?? 0;
}

export async function loadReports(): Promise<ReportRow[] | null> {
  const db = admin();
  if (!db) return null;
  const rows = await rawReports(db);
  const people = [...new Set(rows.flatMap((r) => [r.reporter_id, r.reported_id]))];
  const postIds = [...new Set(rows.flatMap((r) => (r.post_id ? [r.post_id] : [])))];
  const [{ data: profs }, { data: posts }] = await Promise.all([
    people.length ? db.from("profiles").select("id, username, display_name").in("id", people) : Promise.resolve({ data: [] }),
    postIds.length
      ? db.from("posts").select("id, title, artist, artwork_url, caption, photo_url, day").in("id", postIds)
      : Promise.resolve({ data: [] }),
  ]);
  const prof = new Map(((profs ?? []) as { id: string; username: string; display_name: string }[]).map((p) => [p.id, p]));
  type P = { id: string; title: string; artist: string; artwork_url: string | null; caption: string; photo_url: string | null; day: string };
  const post = new Map(((posts ?? []) as P[]).map((p) => [p.id, p]));
  const against = new Map<string, number>();
  for (const r of rows) against.set(r.reported_id, (against.get(r.reported_id) ?? 0) + 1);
  return rows.map((r) => {
    const a = prof.get(r.reporter_id);
    const b = prof.get(r.reported_id);
    const p = r.post_id ? post.get(r.post_id) : undefined;
    return {
      id: r.id,
      reason: r.reason,
      note: r.note,
      created_at: r.created_at,
      handled_at: r.handled_at ?? null,
      reporter: a ? { username: a.username, name: a.display_name } : null,
      reported: b ? { id: b.id, username: b.username, name: b.display_name } : null,
      post: p ? { id: p.id, title: p.title, artist: p.artist, artwork: p.artwork_url, caption: p.caption, photo: p.photo_url, day: p.day } : null,
      reportsOnThem: against.get(r.reported_id) ?? 0,
    };
  });
}

// What the Reports buttons do. Each one checks ADMIN_EMAILS again first.
export async function handleReport(id: string) {
  const db = admin();
  if (!db) return { error: "Not connected" };
  const { error } = await db.from("reports").update({ handled_at: new Date().toISOString() }).eq("id", id);
  return error ? { error: "Run the report_handled SQL first." } : {};
}

// Takes the reported song down (the post, its photo stays only by random link
// until the day ends) and marks every report about it handled.
export async function removeReportedPost(postId: string) {
  const db = admin();
  if (!db) return { error: "Not connected" };
  const { error } = await db.from("posts").delete().eq("id", postId);
  if (error) return { error: error.message };
  await db.from("reports").update({ handled_at: new Date().toISOString() }).eq("post_id", postId);
  return {};
}
