"use client";

import { useEffect, useState, type Ref } from "react";
import { addDays, monthKey, monthName, todayIn } from "@/lib/day";
import { boardPause } from "@/lib/boardPause";
import type { CrownedBy, Friend, Post, Profile, Score } from "@/lib/types";
import type { GlobeApi, StreakRow } from "./api";
import { FlamePin, LeaderCrown, STREAK_LEAD_MIN, StreakFlame } from "./Streaks";
import { CrownedByCard } from "./CoreTabs";
import { PullTab, useSwipeAway } from "./pull";
import { CloseIcon, Face, glass } from "./ui";
import { DunceCap } from "./Dunce";

// Your TopTrack: once you've posted, you crown the one song on your globe
// that hit hardest today (never your own) with the crown button in the row
// under a friend's song. A gold crown then lands above the card, off it,
// shakes, and confetti rains down over the song. Each crown is a point for
// that friend. The Leaderboard tab on the right adds them up for the month,
// taking in each day's crowns the next morning. Only you see who crowned your
// own songs (My Globe, Taste, the crowns chip); everyone else sees totals.

const INK = "#0d2a3f";
const CORAL = "#ff5e57";
const GOLD = "#ffc94a";

// The crown, drawn in a 24 box: three points with a ball on each tip.
// the month #1's gold ring round their picture: the tile's gold rim, an ink
// edge and a warm glow
const RING = { boxShadow: "0 0 0 2.5px #F2B632, 0 0 0 4px rgba(29,36,51,0.75), 0 0 12px 4px rgba(255,201,74,0.75)" };
const CROWN = "M4.6 18.6 3.4 8.3l5 4.1L12 5.6l3.6 6.8 5-4.1-1.2 10.3Z";
const TIPS: [number, number][] = [
  [3.4, 7.2],
  [12, 4.4],
  [20.6, 7.2],
];

// The crown as a line icon in the song's button row, like save, like and
// notes: navy lines, coloured in coral once it's your pick.
export function CrownIcon({ on, size = 46, stroke = 1.4 }: { on: boolean; size?: number; stroke?: number }) {
  const w = (stroke * 24) / size;
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinejoin="round">
      <path d={CROWN} fill={on ? GOLD : "none"} className="transition-[fill] duration-300" />
      <path d="M5.2 16h13.6" strokeLinecap="round" />
      {TIPS.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={1.05} fill={on ? CORAL : "none"} />
      ))}
    </svg>
  );
}

// The fourth button in the row. A tap crowns the song, or takes it back.
// `el` is the button, for whatever grows out of it.
export function CrownButton({ on, onTap }: { on: boolean; onTap(el: HTMLElement): void }) {
  const [pop, setPop] = useState(0);
  return (
    <button
      type="button"
      onClick={(e) => {
        if (!on) setPop((n) => n + 1);
        onTap(e.currentTarget);
      }}
      aria-pressed={on}
      aria-label={on ? "Your TopTrack today. Tap to take it back" : "Crown this as your TopTrack today"}
      className="relative flex h-14 w-14 items-center justify-center rounded-full text-card-ink"
    >
      <span key={pop} className="flex" style={{ animation: pop ? "crown-pop .55s cubic-bezier(.2,.9,.3,1.3)" : undefined }}>
        <CrownIcon on={on} />
      </span>
    </button>
  );
}

// The big coloured crown on top of a crowned cover, in the drawn style. It
// lands with a shake and a burst of ink lines, and confetti rains down the
// card. `burst` goes up on each new crowning, so it plays again.
export function CoverCrown({ burst, fall, top }: { burst: number; fall: number; top: number }) {
  return (
    <div
      aria-hidden
      data-motion
      className="pointer-events-none absolute left-1/2 z-[4] -translate-x-1/2"
      style={{ width: 0, height: 0, top }}
    >
      <span key={`c${burst}`} className="absolute -left-[32px] -top-[46px] block" style={{ animation: burst ? "crown-land .9s cubic-bezier(.36,.07,.19,.97) both" : undefined }}>
        <GoldCrown width={64} />
        {burst > 0 && (
          <svg width="90" height="70" viewBox="0 0 90 70" className="absolute -left-[13px] -top-[16px] overflow-visible" style={{ animation: "crown-lines .6s .12s ease-out both" }}>
            <g stroke={INK} strokeWidth="2.2" strokeLinecap="round" fill="none">
              <path d="M45 2v8M12 14l7 5M78 14l-7 5M3 38h8M79 38h8" />
            </g>
          </svg>
        )}
      </span>
      {burst > 0 && <Confetti key={`f${burst}`} seed={burst} fall={fall} />}
    </div>
  );
}

// The drawn gold crown itself, the one that lands on a crowned cover (also
// the crown reminder, CrownCall.tsx). 4:3.
export function GoldCrown({ width }: { width: number }) {
  return (
    <svg width={width} height={(width * 3) / 4} viewBox="2 3.4 20 16" className="block overflow-visible drop-shadow-[2px_3px_0_rgba(13,42,63,0.3)]">
      <path d={CROWN} fill={GOLD} stroke={INK} strokeWidth={1} strokeLinejoin="round" />
      <path d="M6.4 9.6 7 15M12 8.2v6.6M17.6 9.6 17 15" stroke="#fff3c4" strokeWidth={0.7} strokeLinecap="round" />
      <path d="M5.2 16h13.6" stroke={INK} strokeWidth={0.85} strokeLinecap="round" />
      {TIPS.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={1.25} fill={CORAL} stroke={INK} strokeWidth={0.8} />
      ))}
      <circle cx="12" cy="13" r="1.1" fill={CORAL} stroke={INK} strokeWidth={0.75} />
    </svg>
  );
}

// Ink-outlined bits in the app's colours: strips, triangles, dots, squiggles.
const BITS = [CORAL, INK, "#b9e4c9", GOLD, "#fffdf6"];
function Confetti({ seed, fall }: { seed: number; fall: number }) {
  // the same scatter every render for one crowning, a new one next time
  const rnd = (i: number, k: number) => {
    const x = Math.sin(seed * 97.1 + i * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  };
  return (
    <>
      {Array.from({ length: 90 }, (_, i) => {
        const c = BITS[i % BITS.length];
        const shape = i % 4;
        const dx = (rnd(i, 1) - 0.5) * 380;
        const style = {
          "--dx": `${dx}px`,
          "--up": `${-20 - rnd(i, 2) * 50}px`,
          "--dy": `${fall * (0.45 + rnd(i, 3) * 0.75)}px`,
          "--r": `${(rnd(i, 4) - 0.5) * 900}deg`,
          animation: `confetti-fall ${1.6 + rnd(i, 5) * 1.4}s cubic-bezier(.25,.6,.4,1) ${0.2 + rnd(i, 6) * 0.6}s both`,
        } as React.CSSProperties;
        return (
          <svg key={i} width="14" height="12" viewBox="0 0 14 12" className="absolute -left-[7px] -top-[6px] overflow-visible" style={style}>
            {shape === 0 && <rect x="1" y="2" width="10" height="5" rx="1" fill={c} stroke={INK} strokeWidth="1.3" />}
            {shape === 1 && <path d="M1 10 6.5 1 12 10Z" fill={c} stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />}
            {shape === 2 && <circle cx="6" cy="6" r="3.6" fill={c} stroke={INK} strokeWidth="1.3" />}
            {shape === 3 && <path d="M1 7q3-6 6 0t6 0" fill="none" stroke={c === "#fffdf6" ? INK : c} strokeWidth="2.4" strokeLinecap="round" />}
          </svg>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// The Leaderboard tab, alone on the right edge. Its crown gives a shake every
// few seconds to get you to open it.
// ---------------------------------------------------------------------------

export function BoardTab({
  open,
  dark,
  onOpen,
  onClose,
  onPull,
  tabTop,
  top,
  width,
  height,
  tabRef,
  children,
}: {
  open: boolean;
  dark: boolean;
  onOpen(): void;
  onClose(): void;
  onPull(): void; // the tab started being dragged out
  tabTop: number;
  top: number;
  width: number;
  height: number;
  tabRef?: Ref<HTMLButtonElement>;
  children: React.ReactNode;
}) {
  const swipe = useSwipeAway({ side: "right", onClose });
  // the ? next to the title: how the Leaderboard and its emblems work
  const [help, setHelp] = useState(false);
  // shut again whenever the board closes
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (!open) setHelp(false);
  }
  return (
    <>
      <PullTab
        buttonRef={tabRef}
        pull={{ side: "right", open, travel: width + 46, panel: "tt-board", onStart: onPull, onOpen, onClose }}
        onClick={open ? onClose : onOpen}
        aria-label="Leaderboard"
        aria-expanded={open}
        className="absolute right-0 z-[430] box-border flex h-[132px] w-[38px] flex-col items-center justify-center gap-2 rounded-l-[18px] !border-r-0 transition-shadow"
        style={{
          top: tabTop,
          ...glass(dark),
          ...(open ? { background: "#FFFFFF", boxShadow: "inset -3px 0 0 #D7262B, 0 8px 30px -14px rgba(13,42,63,0.3)" } : {}),
        }}
      >
        {/* the tab's own crown gives a little shake now and then, to get you to open it */}
        <span data-motion className="flex" style={open ? undefined : { transformOrigin: "50% 85%", animation: "crown-nudge 5.5s ease-in-out 1.5s infinite" }}>
          <CrownIcon on={false} size={18} stroke={1.8} />
        </span>
        <span className="whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] [writing-mode:vertical-rl]">Leaderboard</span>
      </PullTab>
      <div
        id="tt-board"
        ref={swipe}
        role="dialog"
        aria-label="Leaderboard"
        inert={!open}
        className="absolute right-[46px] z-[425] box-border flex flex-col overflow-hidden rounded-[26px] transition-[opacity,transform] duration-[260ms] ease-out"
        style={{
          top,
          width,
          height,
          ...glass(dark),
          boxShadow: "-18px 0 50px -28px rgba(0,0,0,0.7)",
          opacity: open ? 1 : 0,
          transform: `translateX(${open ? 0 : 60}px)`,
          pointerEvents: open ? undefined : "none",
        }}
      >
        <div className="flex items-center gap-2 pb-1 pl-[18px] pr-1.5 pt-3">
          <h2 className="display text-lg">Leaderboard</h2>
          <button
            type="button"
            onClick={() => setHelp((h) => !h)}
            aria-expanded={help}
            aria-label="How the Leaderboard works"
            className="-ml-1.5 flex h-11 w-9 items-center justify-center"
          >
            <span
              className="flex h-[22px] w-[22px] items-center justify-center rounded-full font-bubble text-[13px] font-bold leading-none transition-colors duration-200"
              style={help ? { background: INK, color: "#fffdf6", border: `1.8px solid ${INK}` } : { border: `1.8px solid ${INK}`, color: INK }}
            >
              ?
            </span>
          </button>
          <button type="button" onClick={onClose} aria-label="Close" className="ml-auto flex h-11 w-11 items-center justify-center">
            <CloseIcon />
          </button>
        </div>
        {children}
        {help && <BoardHelp onClose={() => setHelp(false)} />}
      </div>
    </>
  );
}

// What the ? next to the Leaderboard's title opens: how crowns, points and
// streaks work, and the three leader emblems and where each one shows up.
function BoardHelp({ onClose }: { onClose(): void }) {
  const emblem = (icon: React.ReactNode, name: string, text: string) => (
    <div className="flex gap-3 py-2">
      <span className="flex h-11 w-11 flex-none items-center justify-center">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold leading-tight">{name}</span>
        <span className="block pt-0.5 text-[12.5px] leading-snug text-muted">{text}</span>
      </span>
    </div>
  );
  return (
    <div role="region" aria-label="How the Leaderboard works" className="absolute inset-x-0 bottom-0 top-[56px] flex flex-col bg-white">
      <div className="flex-1 overflow-y-auto px-[18px] pb-4 pt-1">
        <p className="text-[13px] leading-snug">
          Once you&apos;ve posted, you get <b>one crown a day</b> to give the best song on your globe (not your own). Every crown is a point
          for that person, and points land the next morning.
        </p>
        <ul className="list-disc space-y-1 pl-4 pt-2 text-[12.5px] leading-snug text-muted">
          <li><b className="text-card-ink">This month</b>: points so far this month.</li>
          <li><b className="text-card-ink">All time</b>: every crown ever won.</li>
          <li><b className="text-card-ink">Streaks</b>: days in a row with a song. Every 7 days earns a saver (hold 2) that covers a missed day.</li>
        </ul>
        <div className="display pb-1 pt-4 text-[17px]">The emblems</div>
        {emblem(
          <span className="block rounded-full" style={RING}>
            <span className="block h-8 w-8 rounded-full" style={{ background: "#e9b48f" }} />
          </span>,
          "Gold ring: #1 this month",
          "A gold ring round their picture here, and a glowing gold border on their tile on the Globe.",
        )}
        {emblem(
          <LeaderCrown width={34} className="-rotate-[8deg]" />,
          "Gold crown: #1 all time",
          "Over their picture here, and on top of their tile on the Globe.",
        )}
        {emblem(
          <span className="flex -rotate-[8deg]"><FlamePin size={27} /></span>,
          `Flame pin: longest streak`,
          `For the longest streak on a globe, ${STREAK_LEAD_MIN} days or more. Beside their days in Streaks, and on the bottom-left corner of their tile.`,
        )}
        <p className="pt-2 text-[12px] leading-snug text-muted">
          A tie means everyone tied wears it, and one person can wear all three. A repeat song (the dunce cap) wears none of them that day.
          The sticker under a name on someone&apos;s globe shows their all-time rank, crowns and streak.
        </p>
        <button type="button" onClick={onClose} className="mt-4 h-10 w-full rounded-full text-[13px] font-semibold text-white" style={{ background: INK }}>
          Got it
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The Leaderboard itself: the month up top, then Rank, Name and Points
// columns, most points first. A switch under the crown line flips it to All
// time: every crown ever won, through yesterday. Only the one at the very top wears the little
// crown. Your own row opens to show who crowned you this month, and on which
// songs; anyone else's row takes you to their globe.
// ---------------------------------------------------------------------------

type Row = { p: Profile; month: number; last: number; all: number };
type View = "month" | "all" | "streak";

export function Leaderboard({
  api,
  me,
  friends,
  mySongs,
  open,
  tick,
  streaks,
  onCore,
  crown,
  onCrown,
}: {
  api: GlobeApi;
  me: Profile;
  friends: Friend[];
  mySongs: Post[];
  open: boolean;
  tick: number; // goes up when your crown moves, to fetch again
  // streaks on your globe (null before the streaks migration: no Streaks view)
  streaks?: StreakRow[] | null;
  onCore(p: Profile): void;
  // today's crown, up top: still yours to give, or not yet (you haven't
  // posted); nothing once it's given (Derek); onCrown opens "Crown a track" (CrownCall.tsx)
  crown?: "left" | "post" | null;
  onCrown?(): void;
}) {
  const [scores, setScores] = useState<Score[] | null>(api.ranks ? null : []);
  // the board covers finished days, so on the 1st it still shows last month
  const [month] = useState(() => monthKey(addDays(todayIn(me.timezone), -1)));
  // your own row, opened: who crowned you this month
  const [mineOpen, setMineOpen] = useState(false);
  const [crownedBy, setCrownedBy] = useState<CrownedBy[] | null>(null);
  // this month, or every crown ever (only once the database gives all-time totals)
  const [view, setView] = useState<View>("month");

  // fetched on open, after your own crowning, and every 20s while open
  useEffect(() => {
    if (!open || !api.ranks) return;
    let on = true;
    const get = () => api.ranks!.board().then((s) => on && setScores(s)).catch(() => {});
    get();
    const t = setInterval(get, 20_000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [open, tick, api]);

  // who crowned you: fetched when your row opens, and again each time the board does
  useEffect(() => {
    if (!open || !mineOpen || !api.crownedBy) return;
    let on = true;
    api.crownedBy().then((l) => on && setCrownedBy(l)).catch(() => on && setCrownedBy([]));
    return () => {
      on = false;
    };
  }, [open, mineOpen, tick, api]);

  const byId = new Map((scores ?? []).map((s) => [s.who, s]));
  const people: Row[] = [
    { p: me, hidden: false },
    ...friends.map((f) => ({ p: f as Profile, hidden: f.hidden })),
  ]
    .filter((r) => !r.hidden && !boardPause(r.p.username))
    .map((r) => {
      const s = byId.get(r.p.id);
      return { p: r.p, month: s?.month ?? 0, last: s?.last ?? 0, all: s?.all ?? 0 };
    });
  const hasAll = (scores ?? []).some((s) => s.all != null);
  const all = view === "all" && hasAll;
  const pts = (r: Row) => (all ? r.all : r.month);
  const rows = people.sort((a, b) => pts(b) - pts(a) || b.last - a.last || a.p.display_name.localeCompare(b.p.display_name));
  // shared places for equal points: 1, 2, 2, 4
  const place = (i: number) => {
    let j = i;
    while (j > 0 && pts(rows[j - 1]) === pts(rows[i])) j--;
    return j + 1;
  };
  const top = rows[0] ? pts(rows[0]) : 0;
  const lead = (i: number) => top > 0 && pts(rows[i]) === top;
  // who reposted one of their old songs today: they wear the dunce cap here all day (Dunce.tsx)
  const today = todayIn(me.timezone);
  const dunces = new Set([
    ...friends.filter((f) => f.post?.repeat).map((f) => f.id),
    ...(mySongs.some((p) => p.day === today && p.repeat) ? [me.id] : []),
  ]);
  const col = "text-[10px] font-semibold uppercase tracking-[0.12em] text-muted";

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {crown && <CrownLeft state={crown} onCrown={onCrown} />}
      {(hasAll || streaks) && <ViewSwitch view={view} month={monthName(month, false)} onView={setView} all={hasAll} streak={!!streaks} />}
      {view === "streak" && streaks ? (
        <StreakBoard me={me} friends={friends} streaks={streaks} onCore={onCore} />
      ) : (
      <>
      <div className="flex-none px-[18px] pb-2">
        <div className="display text-[26px] leading-none">{all ? "All time" : monthName(month, false)}</div>
        <div className="pt-1 text-[11px] text-muted">
          {all
            ? "every crown ever, through yesterday"
            : `${month.slice(0, 4)} · ${month === monthKey(todayIn(me.timezone)) ? "points through yesterday" : "final points"}`}
        </div>
      </div>
      <div className="flex flex-none items-center gap-2.5 border-b border-current/10 px-[18px] pb-1.5" aria-hidden>
        <span className={`${col} w-6 text-center`}>Rank</span>
        <span className={`${col} flex-1 pl-[42px]`}>Name</span>
        <span className={`${col} text-right`}>{all ? "Crowns" : "Points"}</span>
      </div>
      <div className="flex-1 overflow-y-auto px-2.5 pb-4 pt-1">
        {scores === null ? (
          <div className="px-2 py-3 text-[13px] text-muted">Counting…</div>
        ) : (
          <>
            {top === 0 && (
              <div className="px-2 pb-2 pt-1 text-[13px] leading-snug text-muted">
                {all ? "No crowns yet." : "No points yet this month."} Today&apos;s crowns count tomorrow morning.
              </div>
            )}
            {rows.map((r, i) => {
              const mine = r.p.id === me.id;
              return (
                <div key={r.p.id} className={mine ? "rounded-[14px] bg-coral/10" : ""}>
                  {/* a hairline between rows, left out next to your own highlighted row */}
                  {i > 0 && !mine && rows[i - 1].p.id !== me.id && <div aria-hidden className="mx-2 h-px bg-current opacity-[0.07]" />}
                  <button
                    type="button"
                    onClick={() => (mine ? setMineOpen((o) => !o) : onCore(r.p))}
                    aria-expanded={mine ? mineOpen : undefined}
                    aria-label={
                      (mine
                        ? `You, ${pts(r)} ${all ? "crowns all time" : "points this month"}. ${mineOpen ? "Hide" : "See"} who crowned you`
                        : `${r.p.display_name}, ${pts(r)} ${all ? "crowns all time" : "points this month"}`) +
                      (lead(i) ? (all ? ". The All time leader" : ". This month's leader") : "")
                    }
                    className="flex h-[54px] w-full items-center gap-2.5 rounded-[14px] px-2 text-left"
                  >
                    <span className="w-6 flex-none text-center font-bubble text-[15px] font-semibold tabular-nums text-muted">
                      {pts(r) > 0 ? place(i) : "–"}
                    </span>
                    <span className="relative flex-none">
                      {/* the leaders wear their tile emblems here too: the month's #1 the
                          gold ring, the All time #1 the gold crown (ties all of them) */}
                      <span className="block rounded-full" style={lead(i) && !all ? RING : undefined}>
                        <Face p={r.p} size={32} />
                      </span>
                      {dunces.has(r.p.id) ? (
                        <span aria-hidden className="absolute -top-[30px] left-1/2 block -translate-x-1/2 -rotate-[8deg]">
                          <DunceCap width={27} stroke={1.6} />
                        </span>
                      ) : (
                        lead(i) && all && <LeaderCrown width={24} className="absolute -top-[15px] left-1/2 -ml-3 -rotate-[8deg]" />
                      )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold">
                        {mine ? "You" : r.p.display_name}
                        {mine && (
                          <span
                            aria-hidden
                            className="h-[6px] w-[6px] flex-none border-b-2 border-r-2 border-current opacity-60 transition-transform duration-300"
                            style={{ transform: mineOpen ? "translateY(1px) rotate(-135deg)" : "translateY(-2px) rotate(45deg)" }}
                          />
                        )}
                      </span>
                      {r.last > 0 && <span className="text-[11px] font-semibold leading-tight tabular-nums text-accent">+{r.last} yesterday</span>}
                    </span>
                    <span className="w-9 flex-none text-right font-bubble text-[17px] font-semibold tabular-nums">{pts(r)}</span>
                  </button>
                  {mine && mineOpen && (
                    <div className="px-1.5 pb-2 text-card-ink">
                      <CrownedByCard
                        list={crownedBy}
                        posts={mySongs}
                        month={all ? undefined : month}
                        onPerson={onCore}
                      />
                    </div>
                  )}
                </div>
              );
            })}
            <p className="px-2 pt-2 text-[11px] leading-snug text-muted">
              Each time someone crowns your song their TopTrack, you get a point. Points land each morning for the day before. Only you see who crowned your songs: tap your own row.
            </p>
          </>
        )}
      </div>
      </>
      )}
    </div>
  );
}

// The Streaks view: everyone on your globe by days in a row, best ever below
// the name.
function StreakBoard({ me, friends, streaks, onCore }: { me: Profile; friends: Friend[]; streaks: StreakRow[]; onCore(p: Profile): void }) {
  const byId = new Map(streaks.map((s) => [s.who, s]));
  const rows = [{ p: me, hidden: false }, ...friends.map((f) => ({ p: f as Profile, hidden: f.hidden }))]
    .filter((r) => !r.hidden && !boardPause(r.p.username))
    .map((r) => ({ p: r.p, days: byId.get(r.p.id)?.days ?? 0, best: byId.get(r.p.id)?.best ?? 0 }))
    .filter((r) => r.days > 0 || r.p.id === me.id)
    .sort((a, b) => b.days - a.days || b.best - a.best || a.p.display_name.localeCompare(b.p.display_name));
  const place = (i: number) => {
    let j = i;
    while (j > 0 && rows[j - 1].days === rows[i].days) j--;
    return j + 1;
  };
  const col = "text-[10px] font-semibold uppercase tracking-[0.12em] text-muted";
  // the longest streak, if it's long enough, wears the flame pin, as on their tile
  const topDays = rows[0]?.days ?? 0;
  const lead = (d: number) => topDays >= STREAK_LEAD_MIN && d === topDays;
  return (
    <>
      <div className="flex-none px-[18px] pb-2">
        <div className="display text-[26px] leading-none">Streaks</div>
        <div className="pt-1 text-[11px] text-muted">days in a row on your globe · best ever below the name</div>
      </div>
      <div className="flex flex-none items-center gap-2.5 border-b border-current/10 px-[18px] pb-1.5" aria-hidden>
        <span className={`${col} w-6 text-center`}>Rank</span>
        <span className={`${col} flex-1 pl-[42px]`}>Name</span>
        <span className={`${col} text-right`}>Days</span>
      </div>
      <div className="flex-1 overflow-y-auto px-2.5 pb-4 pt-1">
        {rows.map((r, i) => {
          const mine = r.p.id === me.id;
          return (
            <div key={r.p.id} className={mine ? "rounded-[14px] bg-coral/10" : ""}>
              {i > 0 && !mine && rows[i - 1].p.id !== me.id && <div aria-hidden className="mx-2 h-px bg-current opacity-[0.07]" />}
              <button
                type="button"
                onClick={() => onCore(r.p)}
                aria-label={`${mine ? "You" : r.p.display_name}, ${r.days}-day streak, best ${r.best}${lead(r.days) ? ". The longest streak" : ""}`}
                className="flex h-[54px] w-full items-center gap-2.5 rounded-[14px] px-2 text-left"
              >
                <span className="w-6 flex-none text-center font-bubble text-[15px] font-semibold tabular-nums text-muted">{r.days > 0 ? place(i) : "–"}</span>
                <Face p={r.p} size={32} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{mine ? "You" : r.p.display_name}</span>
                  {r.best > 0 && <span className="text-[11px] leading-tight tabular-nums text-muted">best {r.best}</span>}
                </span>
                <span className="flex flex-none items-center justify-end gap-1 font-bubble text-[17px] font-semibold tabular-nums">
                  {lead(r.days) ? (
                    <span className="-my-1 flex -rotate-[8deg]">
                      <FlamePin size={20} />
                    </span>
                  ) : (
                    r.days > 0 && <StreakFlame size={13} />
                  )}
                  {r.days}
                </span>
              </button>
            </div>
          );
        })}
        <p className="px-2 pt-2 text-[11px] leading-snug text-muted">
          Post a song every day to keep your streak. Every 7 days in a row earns a streak saver (hold up to 2), and a day you miss uses one instead of ending your streak.
        </p>
      </div>
    </>
  );
}

// This month, All time or Streaks: ink-edged paper segments, the chosen one filled
// in navy.
function ViewSwitch({ view, month, onView, all, streak }: { view: View; month: string; onView(v: View): void; all: boolean; streak: boolean }) {
  const half = (v: View, label: string) => {
    const on = view === v;
    return (
      <button
        type="button"
        role="tab"
        aria-selected={on}
        onClick={() => onView(v)}
        className="h-8 flex-1 rounded-full text-[12.5px] font-semibold transition-colors duration-200"
        style={on ? { background: INK, color: "#fffdf6" } : { color: INK }}
      >
        {label}
      </button>
    );
  };
  return (
    <div
      role="tablist"
      aria-label="Leaderboard period"
      className="mx-[18px] mb-3 flex flex-none gap-1 rounded-full p-[3px]"
      style={{ background: "#fffdf6", border: `1.8px solid ${INK}` }}
    >
      {half("month", month)}
      {all && half("all", "All time")}
      {streak && half("streak", "Streaks")}
    </div>
  );
}

// The line at the top of the Leaderboard: whether today's crown is still
// yours to give.
function CrownLeft({ state, onCrown }: { state: "left" | "post"; onCrown?(): void }) {
  // Before you've posted it looks just the same (Derek, 2026-12-15): Give it
  // then says you need to post your TopTrack first.
  const body = (
    <>
      <span className="flex flex-none">
        <CrownIcon on size={26} stroke={1.6} />
      </span>
      <span className="min-w-0 flex-1 text-left text-[13px] font-semibold leading-snug">You have 1 crown left to give today</span>
      {onCrown && <span className="flex-none rounded-full bg-card-ink px-2.5 py-1 text-[12px] font-semibold text-white">Give it</span>}
    </>
  );
  const cls = "mx-2.5 mb-3 flex flex-none items-center gap-2.5 rounded-[16px] px-3 py-2.5";
  const style = { background: "rgba(255,201,74,0.35)", border: `1.5px solid ${GOLD}` };
  return onCrown ? (
    <button
      type="button"
      onClick={onCrown}
      aria-label={state === "post" ? "You have 1 crown left to give today. Post your song first" : undefined}
      className={cls}
      style={style}
    >
      {body}
    </button>
  ) : (
    <div role="status" className={cls} style={style}>
      {body}
    </div>
  );
}
