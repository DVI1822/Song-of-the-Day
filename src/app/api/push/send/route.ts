import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { supabaseKey, supabaseUrl } from "@/lib/supabase/env";
import { apnsReady, sendApns, type ApnsMessage } from "@/lib/apns";

// The database calls this every hour with the people to nudge (post at noon
// and 9 PM, crown a song at 7 PM: that one opens "Who gets your crown?",
// CrownCall.tsx), and whenever
// someone likes a song or leaves a note on it (or on one you've left a note
// on; opens that song with its notes up), adds you to their globe
// (opens My Globe > Friends > Add), and when someone posts their
// song for the friends who have them on their globe (see the push migrations). It's
// signed with PUSH_SECRET, so nobody else can send anything. Browsers get web
// push; the iPhone app saves its Apple device token as "apns:<token>" and
// goes through Apple instead (lib/apns.ts).
//
// The reply lists every send that failed and why. The database keeps it for
// a few hours (net._http_response), and it's in the Vercel logs too.

type Sub = { endpoint: string; p256dh: string; auth: string } & (
  | { kind: "noon" | "crown" | "crownpost" | "night"; streak?: number; savers?: number }
  | { kind: "reaction" | "post"; title: string; body: string; tag: string }
);

const NUDGE = {
  noon: { title: "What's your top track today?", body: "Pick the song that ran your day and put it on your globe." },
  crown: { title: "Who gets your crown today?", body: "Tap the crown on the song that hit hardest. Picks close at midnight." },
  crownpost: {
    title: "Who gets your crown today?",
    body: "Post your own TopTrack first, then you can crown someone else's. Picks close at midnight.",
  },
  night: { title: "Still time for your top track", body: "Your globe closes at midnight." },
};

// The 9 PM nudge, for someone on a streak of a week or more (push_tick sends
// streak only then): how long it is, and whether a saver would cover today.
function nightNudge(streak: number, savers: number) {
  return savers > 0
    ? { title: `Keep your ${streak}-day streak going 🔥`, body: "Post your TopTrack before midnight. If you don't, a streak saver covers today." }
    : { title: `Your ${streak}-day streak ends at midnight 🔥`, body: "Post your TopTrack to keep it going." };
}

export async function POST(req: Request) {
  const secret = process.env.PUSH_SECRET;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!secret || !pub || !priv) return new Response("Push isn't set up", { status: 503 });
  if (req.headers.get("x-push-secret") !== secret) return new Response("Not allowed", { status: 401 });

  let { subs } = (await req.json().catch(() => ({}))) as { subs?: Sub[] };
  if (!Array.isArray(subs)) return new Response("Bad request", { status: 400 });

  // Settings > Notifications: leave out anyone who turned this kind off
  subs = await withoutMuted(subs, secret);

  webpush.setVapidDetails("https://mysong.day", pub, priv);
  const message = (s: Sub): ApnsMessage =>
    s.kind === "reaction" || s.kind === "post"
      ? { title: s.title, body: s.body, tag: s.tag, url: reactionUrl(s.tag) }
      : { ...(s.kind === "night" && (s.streak ?? 0) >= 7 ? nightNudge(s.streak!, s.savers ?? 0) : (NUDGE[s.kind] ?? NUDGE.noon)), tag: s.kind === "crown" || s.kind === "crownpost" ? "crown-nudge" : "song-nudge", url: s.kind === "crown" ? "/?crown=1" : "/" };

  const apple = subs.filter((s) => s.endpoint.startsWith("apns:"));
  const appleGone = sendApns(apple.map((s) => ({ token: s.endpoint.slice(5), msg: message(s) })));

  const gone: string[] = [];
  const failed: { to: string; status: number; reason: string }[] = [];
  await Promise.all(
    subs.filter((s) => !s.endpoint.startsWith("apns:")).map((s) =>
      webpush
        .sendNotification(
          { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
          JSON.stringify(message(s)),
          { TTL: 60 * 60 * 3, urgency: "normal" },
        )
        .catch((e: { statusCode?: number; body?: string; message?: string }) => {
          if (e.statusCode === 404 || e.statusCode === 410) gone.push(s.endpoint);
          else failed.push({ to: s.endpoint.slice(0, 40), status: e.statusCode ?? 0, reason: String(e.body || e.message || "").slice(0, 120) });
        }),
    ),
  );
  const apns = await appleGone;
  for (const t of apns.gone) gone.push(`apns:${t}`);
  for (const f of apns.failed) failed.push({ to: `apns:${f.token.slice(0, 8)}`, status: f.status, reason: f.reason });
  if (failed.length) console.error("push failures", JSON.stringify(failed));
  if (gone.length) {
    await createClient(supabaseUrl, supabaseKey).rpc("push_gone", { key: secret, endpoints: gone });
  }
  return Response.json({
    sent: subs.length - gone.length - failed.length,
    gone: gone.length,
    failed,
    apple: apple.length,
    apnsReady: apnsReady(),
  });
}

// Where tapping a like, note, save… push takes you: someone added you opens
// My Globe > Friends > Add; a note opens that song with its notes up
// (GlobeApp: ?song=…&notes=1).
function reactionUrl(tag: string) {
  if (tag.startsWith("added-")) return "/?friends=add";
  if (tag.startsWith("notes-")) return `/?song=${encodeURIComponent(tag.slice(6))}&notes=1`;
  return "/";
}

// Which switch in Settings > Notifications a push belongs to
// (supabase/migrations/20261210000000_push_prefs.sql).
function pushKind(s: Sub): string {
  if (s.kind === "noon" || s.kind === "night") return "nudge";
  if (s.kind === "crown" || s.kind === "crownpost") return "crownnudge";
  if (s.kind === "post") return "post";
  const tag = "tag" in s ? s.tag : "";
  if (tag.startsWith("crowned-")) return "crowned";
  if (tag.startsWith("lol-")) return "lol";
  if (tag.startsWith("added-")) return "friend";
  if (tag.startsWith("saved-")) return "saved";
  if (tag.startsWith("posted-")) return "post";
  return "reaction";
}

async function withoutMuted(subs: Sub[], secret: string): Promise<Sub[]> {
  const byKind = new Map<string, string[]>();
  for (const s of subs) byKind.set(pushKind(s), [...(byKind.get(pushKind(s)) ?? []), s.endpoint]);
  const db = createClient(supabaseUrl, supabaseKey);
  const muted = new Set<string>();
  await Promise.all(
    [...byKind].map(async ([kind, endpoints]) => {
      // before the SQL is run (or if it fails), everything still sends
      const { data, error } = await db.rpc("push_muted", { key: secret, endpoints, kind });
      if (!error) for (const e of (data as string[] | null) ?? []) muted.add(e);
    }),
  );
  return muted.size ? subs.filter((s) => !muted.has(s.endpoint)) : subs;
}
