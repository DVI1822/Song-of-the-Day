"use client";

import { useMemo, useState } from "react";

// Who joined recently, newest first, grouped by day, with the three things
// that say whether they're settling in: did they post, did they add friends,
// do they get notifications.

export type Newcomer = {
  username: string;
  name: string;
  email: string | null;
  avatar: string | null;
  joinedAt: string;
  lastActive: string | null;
  posts: number;
  following: number;
  followers: number;
  firstFriends: string[];
  push: string;
};

export type Unfinished = { email: string | null; signedUpAt: string };

const SPANS = [
  { key: 1, label: "Today" },
  { key: 7, label: "7 days" },
  { key: 30, label: "30 days" },
  { key: 0, label: "Everyone" },
] as const;

const dayKey = (iso: string, tz: string) => new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(new Date(iso));
const timeOf = (iso: string, tz: string) =>
  new Date(iso).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });

export function ago(iso: string, now = Date.now()) {
  const m = (now - Date.parse(iso)) / 60_000;
  if (m < 1) return "just now";
  if (m < 60) return `${Math.round(m)} min ago`;
  const h = m / 60;
  if (h < 24) return `${Math.round(h)} h ago`;
  const d = h / 24;
  return `${Math.round(d)} day${Math.round(d) === 1 ? "" : "s"} ago`;
}

function dayHeading(day: string, today: string, yesterday: string) {
  if (day === today) return "Today";
  if (day === yesterday) return "Yesterday";
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}

function Face({ p }: { p: Newcomer }) {
  if (p.avatar) return <img className="face" src={p.avatar} alt="" loading="lazy" />;
  const ini = p.name
    .split(/\s+/)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return <span className="face">{ini || "?"}</span>;
}

export function NewcomerRow({ p, tz, today, compact = false }: { p: Newcomer; tz: string; today: string; compact?: boolean }) {
  return (
    <li className="newcomer">
      <Face p={p} />
      <div className="nc-main">
        <a href={`/u/${p.username}`} className="nc-name">
          <b>{p.name}</b> <span className="muted">@{p.username}</span>
        </a>
        {!compact && p.email && <div className="muted small-line">{p.email}</div>}
        <div className="chips">
          {p.posts ? (
            <span className="chip good">
              ♪ {p.posts} song{p.posts === 1 ? "" : "s"}
            </span>
          ) : (
            <span className="chip warn">No song yet</span>
          )}
          {p.following ? (
            <span className="chip" title={p.firstFriends.length ? `First added ${p.firstFriends.map((u) => "@" + u).join(", ")}` : undefined}>
              {p.following} friend{p.following === 1 ? "" : "s"}
              {!compact && p.firstFriends.length ? <span className="muted"> · first @{p.firstFriends[0]}</span> : null}
            </span>
          ) : (
            <span className="chip warn">No friends yet</span>
          )}
          {!compact && (p.push ? <span className="chip">🔔 {p.push}</span> : <span className="chip muted">Notifications off</span>)}
          {!compact && p.lastActive && p.lastActive !== dayKey(p.joinedAt, tz) && (
            <span className="chip muted">Back {p.lastActive === today ? "today" : `on ${new Date(p.lastActive + "T12:00:00Z").toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" })}`}</span>
          )}
        </div>
      </div>
      <div className="nc-when">
        <b>{timeOf(p.joinedAt, tz)}</b>
        <span className="muted">{ago(p.joinedAt)}</span>
      </div>
    </li>
  );
}

export function NewPeople({ people, unfinished, tz, today, yesterday }: { people: Newcomer[]; unfinished: Unfinished[]; tz: string; today: string; yesterday: string }) {
  const [span, setSpan] = useState<number>(7);
  const [showUnfinished, setShowUnfinished] = useState(false);

  const since = useMemo(() => {
    if (!span) return "";
    const d = new Date(today + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - (span - 1));
    return d.toISOString().slice(0, 10);
  }, [span, today]);

  const list = people.filter((p) => !since || dayKey(p.joinedAt, tz) >= since);
  const groups: { day: string; rows: Newcomer[] }[] = [];
  for (const p of list) {
    const d = dayKey(p.joinedAt, tz);
    const last = groups[groups.length - 1];
    if (last && last.day === d) last.rows.push(p);
    else groups.push({ day: d, rows: [p] });
  }
  const posted = list.filter((p) => p.posts > 0).length;
  const friended = list.filter((p) => p.following > 0).length;
  const stuck = unfinished.filter((u) => !since || dayKey(u.signedUpAt, tz) >= since);
  const pctOf = (v: number) => (list.length ? `${Math.round((v / list.length) * 100)}%` : "–");

  return (
    <>
      <div className="np-head">
        <nav className="seg" aria-label="Joined in">
          {SPANS.map((s) => (
            <button key={s.key} aria-current={span === s.key ? "page" : undefined} onClick={() => setSpan(s.key)}>
              {s.label}
            </button>
          ))}
        </nav>
      </div>
      <section className="kpis">
        <div className="kpi">
          <div className="kpi-label">Joined</div>
          <div className="kpi-value">{list.length.toLocaleString("en-US")}</div>
          <span className="sub">finished a profile</span>
        </div>
        <div className="kpi">
          <div className="kpi-label">Posted a song</div>
          <div className="kpi-value">{pctOf(posted)}</div>
          <span className="sub">{posted} of them</span>
        </div>
        <div className="kpi">
          <div className="kpi-label">Added a friend</div>
          <div className="kpi-value">{pctOf(friended)}</div>
          <span className="sub">{friended} of them</span>
        </div>
        <div className="kpi">
          <div className="kpi-label">Stuck at sign-up</div>
          <div className="kpi-value">{stuck.length}</div>
          <span className="sub">got the email code, no profile</span>
        </div>
      </section>

      {groups.length === 0 && <p className="card muted" style={{ marginTop: 12 }}>Nobody new in this window yet.</p>}
      {groups.map((g) => (
        <section key={g.day} className="card np-day">
          <h3>
            {dayHeading(g.day, today, yesterday)} <span className="muted">· {g.rows.length} new</span>
          </h3>
          <ul className="newcomers">
            {g.rows.map((p) => (
              <NewcomerRow key={p.username} p={p} tz={tz} today={today} />
            ))}
          </ul>
        </section>
      ))}

      {stuck.length > 0 && (
        <section className="card np-day">
          <div className="report-head">
            <h3 style={{ margin: 0 }}>
              Signed in but never finished a profile <span className="muted">· {stuck.length}</span>
            </h3>
            <button className="linkish" onClick={() => setShowUnfinished((v) => !v)}>
              {showUnfinished ? "Hide" : "Show"}
            </button>
          </div>
          {showUnfinished && (
            <ul className="plain-list">
              {stuck.map((u, i) => (
                <li key={i}>
                  <span>{u.email ?? "no email"}</span>
                  <span className="muted">
                    {timeOf(u.signedUpAt, tz)} · {ago(u.signedUpAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </>
  );
}
