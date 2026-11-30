"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { addDays, initials, streak, todayIn } from "@/lib/day";
import type { CoreExtras, Post, Profile, SavedSong, Taste } from "@/lib/types";
import type { GlobeApi } from "./api";
import { ChatIcon } from "./Chat";
import { PeoplePane, Shelf, TastePane, TracksPane } from "./CoreTabs";
import { PeopleGlobe, type Face } from "./PeopleGlobe";
import { Safety } from "./Safety";
import { PanelSwipe } from "./pull";
import { BackIcon, GearIcon, glass, TabIcon } from "./ui";

export type CoreTab = "taste" | "tracks" | "friends";
type Tab = CoreTab;
const TABS: [Tab, string][] = [
  ["taste", "Taste"],
  ["tracks", "TopTracks"],
  ["friends", "Friends"],
];

// Someone's core: a globe of the people on their globe, in the same spot
// and the same scenery as the daily Globe, which it swipes in to replace.
// Taste, Tracks and Friends pull out from tabs on the left, and the Globe
// button low on the left swipes the daily Globe back.
export function CoreView({
  profile,
  posts,
  saved,
  crowned,
  faces,
  mine,
  night,
  ink,
  muted,
  cy,
  R,
  tabTop,
  w,
  h,
  onClose,
  onOpenToday,
  onAdd,
  onMessage,
  onHome,
  api,
  onBlocked,
  rootRef,
  onAvatar,
  onPerson,
  globe,
  friendsPane,
  newPeople = 0,
  onTab,
}: {
  profile: Profile | null;
  posts: Post[] | null; // null while loading
  saved?: SavedSong[] | null; // your own core: the songs you saved
  crowned?: SavedSong[] | null; // your own core: the songs you crowned
  faces?: Face[]; // your own core: everyone on your globe right now
  mine: boolean;
  night: boolean;
  ink: string; // lettering that reads on the sky behind
  muted: string;
  cy: number; // the daily Globe's middle, where this globe sits too
  R: number;
  tabTop: number;
  w: number;
  h: number;
  onClose(): void;
  onOpenToday?: () => void; // their tile on the globe; without one, today opens here
  onAdd?: () => Promise<string | null>; // for someone not on your globe yet
  onMessage?: () => void; // for someone you can message
  onHome?: () => void; // someone else's core: back to your own
  api: GlobeApi;
  onBlocked(): void;
  rootRef: Ref<HTMLDivElement>;
  onAvatar?: (file: File) => Promise<string | { error: string }>; // your own core: change your picture
  onPerson?: (p: Profile) => void; // open someone else's core
  globe?: { people: number; posted: number }; // your own globe, as it is right now
  friendsPane?: ReactNode; // your own core: everyone on your globe, who added you, finding friends
  newPeople?: number; // your own core: who added you or liked your song, counted on Friends
  onTab?: (t: Tab) => void;
}) {
  const [flagging, setFlagging] = useState(false);
  const [tab, setTab] = useState<Tab | null>(null);
  const onTabRef = useRef(onTab);
  useEffect(() => void (onTabRef.current = onTab));
  // braces: an effect may only return a clean-up function
  useEffect(() => {
    if (tab) onTabRef.current?.(tab);
  }, [tab]);
  // the rest of the core, fetched as you arrive: picks, feels, people, taste
  const id = profile?.id ?? null;
  const [shown, setShown] = useState(id);
  const [extras, setExtras] = useState<CoreExtras | null>(null);
  const [taste, setTaste] = useState<Taste | null>(null);
  const [tasteFailed, setTasteFailed] = useState(false);
  const [rank, setRank] = useState<number | null>(null);
  if (shown !== id) {
    // a different core: start again with the panels put away
    setShown(id);
    setExtras(null);
    setTaste(null);
    setTasteFailed(false);
    setRank(null);
    setTab(null);
    setFlagging(false);
  }
  useEffect(() => {
    if (!id) return;
    let on = true;
    api.coreExtras?.(id).then((x) => on && setExtras(x));
    api.ranks?.board().then((b) => {
      if (!on) return;
      const sorted = [...b].sort((x, y) => y.month - x.month);
      const i = sorted.findIndex((x) => x.who === id);
      if (i >= 0 && sorted[i].month > 0) setRank(sorted.filter((x) => x.month > sorted[i].month).length + 1);
    });
    // the taste: songs are looked up a few at a time, so ask again while
    // some are still waiting
    let tries = 0,
      timer: ReturnType<typeof setTimeout> | undefined;
    const ask = () =>
      (api.taste ? api.taste(id) : Promise.resolve(null)).then((t) => {
        if (!on) return;
        if (!t) return setTasteFailed(true);
        setTaste(t);
        if ((t.pending || !t.overview) && t.picks >= 3 && ++tries < 8) timer = setTimeout(ask, 6000 + tries * 2000);
      });
    ask();
    return () => {
      on = false;
      clearTimeout(timer);
    };
  }, [id, api]);
  // a panel opened: start it at the top
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (body.current) body.current.scrollTop = 0;
  }, [tab, id]);

  const tz = profile?.timezone ?? "UTC";
  const today = todayIn(tz);
  const list = posts ?? [];
  const first = profile?.display_name.split(" ")[0] ?? "";

  const days = list.map((p) => p.day);
  const crowns = Object.values(extras?.picks ?? {}).reduce((a, n) => a + n, 0);
  const shelf: { n: string; label: string; icon?: "flame" | "crown" }[] = [
    { n: posts ? String(streak(days, today)) : "–", label: "day streak", icon: "flame" },
    { n: extras ? String(crowns) : "–", label: crowns === 1 ? "crown" : "crowns", icon: "crown" },
    ...(rank ? [{ n: `#${rank}`, label: "this month" }] : []),
    { n: posts ? String(list.length) : "–", label: list.length === 1 ? "song" : "songs" },
    { n: posts ? String(bestStreak(days)) : "–", label: "best streak" },
  ];

  // whose faces make up the globe: yours live, anyone else's once loaded
  const people: Face[] =
    faces ?? (extras?.following ?? []).map((p) => ({ id: p.id, name: p.display_name, url: p.avatar_url ?? null, profile: p }));
  const count = mine && globe ? globe.people : people.length;

  const panelTop = Math.max(96, tabTop - 50);
  const panelW = Math.max(240, w - 58);
  const panelH = Math.max(260, h - panelTop - 100);
  const pick = (t: Tab) => setTab((now) => (now === t ? null : t));

  return (
    <div ref={rootRef} className="pointer-events-none fixed inset-0 z-[500]" style={{ translate: "-115vw 0" }}>
      <PeopleGlobe
        faces={people}
        covers={list.map((p) => p.artwork_url)}
        cy={cy}
        R={R}
        night={night}
        onPick={(pid) => {
          const p = people.find((f) => f.id === pid)?.profile;
          if (p) onPerson?.(p);
        }}
      />

      <div className="pointer-events-auto absolute left-[18px] right-3 top-[max(26px,env(safe-area-inset-top))] flex items-center gap-2">
        {onHome && (
          <button
            type="button"
            onClick={onHome}
            aria-label="Back to your globe"
            className="flex h-9 w-9 flex-none items-center justify-center rounded-full"
            style={glass(night)}
          >
            <BackIcon />
          </button>
        )}
        <div className="min-w-0 flex-1 truncate text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: muted }}>
          {mine ? "My Globe" : `${first}'s globe`}
        </div>
        {onAdd && <AddPill name={first} onAdd={onAdd} />}
        {onMessage && <MessagePill name={first} onMessage={onMessage} />}
        {mine && (
          <Link
            href="/settings"
            aria-label="Settings: sign out, delete account"
            className="flex h-11 w-11 items-center justify-center rounded-full"
            style={glass(night)}
          >
            <GearIcon />
          </Link>
        )}
      </div>

      {/* who it is */}
      <div className="pointer-events-none absolute inset-x-6 top-[calc(max(26px,env(safe-area-inset-top))+46px)] flex flex-col items-center gap-0.5 text-center">
        <div className="display max-w-full truncate text-[28px] leading-tight" style={{ color: ink }}>
          {profile?.display_name}
        </div>
        <div className="text-[12.5px]" style={{ color: muted }}>
          @{profile?.username}
          {count > 0 && ` · ${count} ${count === 1 ? "person" : "people"} on ${mine ? "your" : "their"} globe`}
        </div>
      </div>

      {/* their picture, in the middle of the ball */}
      <div className="pointer-events-auto absolute left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center" style={{ top: cy }}>
        <Avatar url={profile?.avatar_url ?? null} name={profile?.display_name ?? ""} onPick={mine ? onAvatar : undefined} />
      </div>

      {/* the tabs, down the left like the daily Globe's */}
      <div className="pointer-events-auto absolute left-0 z-[3] flex flex-col gap-2" style={{ top: tabTop }}>
        {TABS.map(([t, label]) => (
          <button
            key={t}
            type="button"
            onClick={() => pick(t)}
            aria-expanded={tab === t}
            aria-controls="tt-core-panel"
            className="relative box-border flex h-[104px] w-[38px] flex-col items-center justify-center gap-2 rounded-r-[18px] !border-l-0"
            style={{
              ...glass(night),
              ...(tab === t ? { background: "#FFFFFF", boxShadow: "inset 3px 0 0 #D7262B, 0 8px 30px -14px rgba(13,42,63,0.3)" } : {}),
            }}
          >
            <CoreTabIcon name={t} />
            {t === "friends" && newPeople > 0 && (
              <span
                aria-label={`${newPeople} new`}
                className="absolute right-[3px] top-[6px] flex h-[16px] min-w-[16px] items-center justify-center rounded-full bg-accent px-1 text-[9px] font-bold leading-none text-white"
              >
                {newPeople}
              </span>
            )}
            <span className="rotate-180 whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] [writing-mode:vertical-rl]">{label}</span>
          </button>
        ))}
      </div>

      {tab && (
        <PanelSwipe
          side="left"
          onClose={() => setTab(null)}
          id="tt-core-panel"
          className="pointer-events-auto absolute left-[46px] z-[2] box-border flex flex-col overflow-hidden rounded-[26px]"
          style={{
            top: panelTop,
            width: panelW,
            height: panelH,
            ...glass(night),
            boxShadow: "18px 0 50px -28px rgba(0,0,0,0.7)",
            animation: "panel-in .26s ease-out",
          }}
        >
          <div className="flex flex-none items-center py-1.5 pl-[18px] pr-1.5 pt-3">
            <h2 className="display text-lg">{TABS.find(([t]) => t === tab)?.[1]}</h2>
            <button type="button" onClick={() => setTab(null)} aria-label="Close" className="ml-auto flex h-11 w-11 items-center justify-center">
              <BackIcon />
            </button>
          </div>
          <div ref={body} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-6 [&>*]:flex-none">
            {tab === "taste" && (
              <>
                <Shelf items={shelf} />
                <TastePane taste={taste} failed={tasteFailed} first={first} />
              </>
            )}
            {tab === "tracks" && (
              <TracksPane
                posts={posts}
                today={today}
                picks={extras?.picks ?? {}}
                feels={extras?.feels ?? {}}
                saved={saved}
                crowned={crowned}
                first={first}
                mine={mine}
                onToday={onOpenToday}
              />
            )}
            {tab === "friends" && mine && friendsPane}
            {tab === "friends" && (
              <PeoplePane
                extras={extras}
                mine={mine}
                first={first}
                globe={globe ?? { people: extras?.following.length ?? 0 }}
                onPerson={onPerson}
              />
            )}

            {!mine && profile && !flagging && (
              <button
                type="button"
                onClick={() => setFlagging(true)}
                className="self-start text-xs font-semibold text-muted underline-offset-4 hover:underline"
              >
                Report or block {first}
              </button>
            )}
            {!mine && profile && flagging && (
              <div className="min-h-[250px] rounded-[22px] bg-card-ink/[0.03] p-4">
                <Safety api={api} who={profile.display_name} userId={profile.id} onBlocked={onBlocked} onDone={() => setFlagging(false)} />
              </div>
            )}
          </div>
        </PanelSwipe>
      )}

      {/* back to the daily Globe, which swipes in from the right */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Back to the daily Globe"
        className="pointer-events-auto absolute bottom-[calc(26px+env(safe-area-inset-bottom))] right-3 z-[4] flex h-[46px] items-center gap-1.5 rounded-full border-[2.5px] border-[#1D2433] bg-accent pl-3 pr-4 text-[14.5px] font-semibold text-white shadow-[3px_4px_0_#1D2433] active:translate-x-[2px] active:translate-y-[3px] active:shadow-[1px_1px_0_#1D2433]"
      >
        <TabIcon name="globe" />
        Daily Globe
      </button>
    </div>
  );
}

function CoreTabIcon({ name }: { name: Tab }) {
  const p = { "aria-hidden": true, width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8 };
  if (name === "friends") return <TabIcon name="friends" />;
  if (name === "tracks")
    return (
      <svg {...p}>
        <path d="M9 18V5l11-2v13" />
        <circle cx="6.5" cy="18" r="2.5" />
        <circle cx="17.5" cy="16" r="2.5" />
      </svg>
    );
  // taste: a record
  return (
    <svg {...p}>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2.5" />
      <path d="M12 5.5a6.5 6.5 0 0 1 6.5 6.5" />
    </svg>
  );
}

// Add someone to your globe from their core.
function AddPill({ name, onAdd }: { name: string; onAdd(): Promise<string | null> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const add = async () => {
    setBusy(true);
    setError(null);
    const e = await onAdd();
    setBusy(false);
    if (e) setError(e);
  };
  return (
    <button
      type="button"
      onClick={add}
      disabled={busy}
      aria-label={`Add ${name} to your globe`}
      title={error ?? undefined}
      className="mr-1.5 flex h-[34px] flex-none items-center gap-1.5 self-center rounded-[17px] bg-accent px-3.5 text-xs font-semibold text-white disabled:opacity-60"
    >
      <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
        <path d="M12 5v14M5 12h14" />
      </svg>
      {error ? "Try again" : "Add"}
    </button>
  );
}

// Message someone from their core; the conversation opens in the globe chat.
function MessagePill({ name, onMessage }: { name: string; onMessage(): void }) {
  return (
    <button
      type="button"
      onClick={onMessage}
      aria-label={`Message ${name}`}
      className="mr-1.5 flex h-[34px] flex-none items-center gap-1.5 self-center rounded-[17px] bg-card-ink px-3.5 text-xs font-semibold text-white"
    >
      <ChatIcon size={13} />
      Message
    </button>
  );
}

// Their picture, or their initials. On your own core, tap it to choose one.
function Avatar({
  url,
  name,
  onPick,
}: {
  url: string | null;
  name: string;
  onPick?: (file: File) => Promise<string | { error: string }>;
}) {
  const [shown, setShown] = useState(url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  if (url && url !== shown && !busy) setShown(url);
  const face = (
    <span
      className="relative flex h-[88px] w-[88px] items-center justify-center overflow-hidden rounded-full text-[28px] font-semibold"
      style={{
        background: shown ? `center / cover no-repeat url("${shown}")` : "linear-gradient(135deg, #FFE1D6, #F6A9A0)",
        color: "#8A2A22",
        boxShadow: "0 0 0 3px rgba(255,255,255,0.85), 0 0 34px 6px rgba(255,255,255,0.28)",
      }}
    >
      {!shown && initials(name)}
      {busy && <span className="absolute inset-0 animate-pulse bg-white/40" />}
    </span>
  );
  if (!onPick) return face;
  return (
    <>
      <button
        type="button"
        onClick={() => input.current?.click()}
        aria-label={shown ? "Change your picture" : "Add a picture"}
        className="relative"
        disabled={busy}
      >
        {face}
        <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full bg-accent text-white shadow-[0_2px_6px_rgba(0,0,0,0.35)]">
          <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
            <circle cx="12" cy="13" r="3.5" />
          </svg>
        </span>
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (!file) return;
          setBusy(true);
          setError(null);
          const r = await onPick(file);
          setBusy(false);
          if (typeof r === "string") setShown(r);
          else setError(r.error);
        }}
      />
      {error && <p className="text-xs text-red-300">{error}</p>}
    </>
  );
}

// The longest run of days in a row with a song.
function bestStreak(days: string[]) {
  const set = new Set(days);
  let best = 0;
  for (const d of set) {
    if (set.has(addDays(d, -1))) continue; // not the start of a run
    let n = 0,
      c = d;
    while (set.has(c)) {
      n++;
      c = addDays(c, 1);
    }
    best = Math.max(best, n);
  }
  return best;
}
