"use client";

import { CrownCount } from "./CrownCount";
import { StreakCard } from "./Streaks";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { initials, streakInfo, todayIn } from "@/lib/day";
import type { CoreExtras, CrownedBy, Post, Profile, SavedSong, Taste } from "@/lib/types";
import { BIO_MAX, type GlobeApi } from "./api";
import { ChatIcon } from "./Chat";
import { CrownedByCard, PeoplePane, Shelf, TastePane, TracksPane, type ShelfItem } from "./CoreTabs";
import { Safety } from "./Safety";
import { Person } from "./Person";
import { ProfilePane } from "./ProfilePane";
import { PanelSwipe } from "./pull";
import { BackIcon, glass, TabIcon } from "./ui";

export type CoreTab = "taste" | "tracks" | "friends";
type Tab = CoreTab;
// TopTracks on top, like the daily Globe's TopTracks tab
const TABS: [Tab, string][] = [
  ["tracks", "TopTracks"],
  ["taste", "Taste"],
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
  mine,
  night,
  ink,
  muted,
  tabTop,
  w,
  h,
  onClose,
  onOpenToday,
  onMessage,
  onHome,
  onHeader,
  api,
  onBlocked,
  rootRef,
  onAvatar,
  onPerson,
  globe,
  friendsPane,
  newPeople = 0,
  onTab,
  startTab,
  under = false,
}: {
  profile: Profile | null;
  posts: Post[] | null; // null while loading
  saved?: SavedSong[] | null; // your own core: the songs you saved
  crowned?: SavedSong[] | null; // your own core: the songs you crowned
  mine: boolean;
  night: boolean;
  ink: string; // lettering that reads on the sky behind
  muted: string;
  tabTop: number;
  w: number;
  h: number;
  onClose(): void;
  onOpenToday?: () => void; // their tile on the globe; without one, today opens here
  onMessage?: () => void; // for someone you can message
  onHome?: () => void; // someone else's core: back to your own
  onHeader?: (bottom: number) => void; // where the name, picture and bio end, so the globe sits clear below
  api: GlobeApi;
  onBlocked(): void;
  rootRef: Ref<HTMLDivElement>;
  onAvatar?: (file: File) => Promise<string | { error: string }>; // your own core: change your picture
  onPerson?: (p: Profile) => void; // open someone else's core
  globe?: { people: number; posted: number }; // your own globe, as it is right now
  friendsPane?: ReactNode; // your own core: everyone on your globe, who added you, finding friends
  newPeople?: number; // your own core: who added you or liked your song, counted on Friends
  onTab?: (t: Tab) => void;
  startTab?: Tab; // open on this tab (the "Find my friends" card opens Friends)
  under?: boolean; // their song's card is open over the globe: step out of its way
}) {
  const [flagging, setFlagging] = useState(false);
  const [tab, setTab] = useState<Tab | null>(startTab ?? null);
  // asked again while already open (the "… added you" push): go there
  const [askedTab, setAskedTab] = useState(startTab);
  if (startTab !== askedTab) {
    setAskedTab(startTab);
    if (startTab) setTab(startTab);
  }
  // your own globe: My profile, slid out from the right
  const [meOpen, setMeOpen] = useState(false);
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
  // their place on your Leaderboard, all time (this month until the
  // all-time totals are in the database); undefined while it loads, null
  // when they aren't on your board
  const [rank, setRank] = useState<{ n: number; all: boolean; total: number } | null | undefined>(undefined);
  // the day their streak counts from, if it was reset (a board pause); undefined while it loads
  const [streakFrom, setStreakFrom] = useState<string | null | undefined>(undefined);
  // your own globe: who crowned your songs, behind the crowns chip
  const [crownsOpen, setCrownsOpen] = useState(false);
  const [crownedBy, setCrownedBy] = useState<CrownedBy[] | null>(null);
  // goes up when the crown sticker is tapped, so TopTracks opens fresh on Crowned
  const [tracksJump, setTracksJump] = useState(0);
  if (shown !== id) {
    // a different core: start again with the panels put away
    setShown(id);
    setExtras(null);
    setTaste(null);
    setTasteFailed(false);
    setRank(undefined);
    setStreakFrom(undefined);
    setCrownsOpen(false);
    setCrownedBy(null);
    setTab(startTab ?? null);
    setMeOpen(false);
    setFlagging(false);
  }
  useEffect(() => {
    if (!id) return;
    let on = true;
    api.coreExtras?.(id).then((x) => on && setExtras(x));
    (api.ranks?.streakFrom?.(id) ?? Promise.resolve(null))
      .then((d) => on && setStreakFrom(d))
      .catch(() => on && setStreakFrom(null));
    api.ranks
      ?.board()
      .then((b) => {
        if (!on) return;
        const all = b.some((x) => x.all != null);
        const pts = (x: (typeof b)[number]) => (all ? (x.all ?? 0) : x.month);
        const them = b.find((x) => x.who === id);
        // shared places for equal points, like the board: 1, 2, 2, 4
        setRank(them && pts(them) > 0 ? { n: b.filter((x) => pts(x) > pts(them)).length + 1, all, total: pts(them) } : null);
      })
      .catch(() => on && setRank(null));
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
  useEffect(() => {
    if (!crownsOpen || !mine || crownedBy || !api.crownedBy) return;
    let on = true;
    api.crownedBy().then((l) => on && setCrownedBy(l));
    return () => {
      on = false;
    };
  }, [crownsOpen, mine, crownedBy, api]);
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
  // every crown they've won: the Leaderboard's all-time count when they're on
  // it (so the sticker and the board always agree), else from their songs
  const crowns = rank?.all ? rank.total : Object.values(extras?.picks ?? {}).reduce((a, n) => a + n, 0);
  // their streak, savers included (lib/day.ts): on the sticker and the Streak card in Taste
  // (a reset streak counts only from its new start, but keeps its best)
  const st =
    posts && streakFrom !== undefined
      ? streakFrom
        ? (() => {
            const now = streakInfo(days.filter((d) => d >= streakFrom), today);
            return { ...now, best: Math.max(now.best, streakInfo(days.filter((d) => d < streakFrom), today).best) };
          })()
        : streakInfo(days, today)
      : null;
  const shelf: ShelfItem[] = [
    {
      n: extras ? String(crowns) : "–",
      label: crowns === 1 ? "crown" : "crowns",
      icon: "crown",
      ...(mine && api.crownedBy ? { onTap: () => setCrownsOpen((o) => !o), on: crownsOpen } : {}),
    },
    ...(rank ? [{ n: `#${rank.n}`, label: rank.all ? "all time" : "this month" }] : []),
    { n: posts ? String(list.length) : "–", label: list.length === 1 ? "song" : "songs" },
  ];

  const count = mine && globe ? globe.people : (extras?.following.length ?? 0);

  const panelTop = Math.max(96, tabTop - 50);
  const panelW = Math.max(240, w - 58);
  const panelH = Math.max(260, h - panelTop - 100);
  const pick = (t: Tab) => {
    setMeOpen(false);
    setTab((now) => (now === t ? null : t));
  };
  // tell the Globe where the header ends (it grows with a bio), so it sits below
  const headRef = useRef<HTMLDivElement>(null);
  // their picture, enlarged: where the small one was when it was tapped
  const [big, setBig] = useState<DOMRect | null>(null);
  const onHeaderRef = useRef(onHeader);
  useEffect(() => void (onHeaderRef.current = onHeader));
  useEffect(() => {
    const el = headRef.current;
    if (!el) return;
    const tell = () => onHeaderRef.current?.(el.getBoundingClientRect().bottom);
    tell();
    const ro = new ResizeObserver(tell);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // waits for the rank too, so the sticker doesn't grow after it lands
  const sticker =
    extras && (crowns > 0 || (st?.days ?? 0) > 0) && (rank !== undefined || !api.ranks) && posts && st ? (
      <CrownCount
        n={crowns}
        rank={rank?.all ? rank.n : undefined}
        streak={st?.days ?? 0}
        best={st?.best ?? 0}
        mine={mine}
        first={first}
        onOpen={() => {
          // yours: who crowned you; theirs: their songs that were crowned
          if (mine && api.crownedBy) {
            setTab("taste");
            setCrownsOpen(true);
          } else {
            setTab("tracks");
            setTracksJump((j) => j + 1);
          }
        }}
      />
    ) : null;

  return (
    <div ref={rootRef} className={`pointer-events-none fixed inset-0 z-[500] [&>*]:transition-opacity [&>*]:duration-300 ${under ? "[&>*]:!opacity-0" : ""}`} style={{ opacity: 0 }}>
      {big && profile && <Person key={profile.id} person={profile} from={big} api={api} onClose={() => setBig(null)} />}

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
        {onMessage && <MessagePill name={first} onMessage={onMessage} />}
      </div>

      {/* who it is */}
      <div ref={headRef} className="pointer-events-none absolute inset-x-6 top-[calc(max(26px,env(safe-area-inset-top))+46px)] flex flex-col items-center gap-0.5 text-center">
        {/* the picture alone on the left; name, then @username and globe count, on its right.
            Centred, but never under the side tabs (38px wide, at the left edge): the two
            spacers share the spare room evenly, and the left one never drops below 22px, so
            with a long name the row slides right and the name shrinks instead. Your own globe
            has the My profile tab on the right too, so there the right one keeps 22px as well. */}
        <div className="flex w-full">
          <span aria-hidden className="min-w-[22px] flex-1 basis-0" />
          <div className="flex min-w-0 flex-[0_1_auto] items-center gap-3 text-left">
            <div className="pointer-events-auto flex-none">
              <Avatar
                url={profile?.avatar_url ?? null}
                name={profile?.display_name ?? ""}
                onPick={mine ? onAvatar : undefined}
                onOpen={profile ? (r) => setBig(r) : undefined}
              />
            </div>
            <div className="flex min-w-0 flex-col">
              {/* the name gets the whole width (Derek, 2026-12-15: never squeezed by the
                  sticker); the sticker lies flat on its own line right under it */}
              <FitName text={profile?.display_name ?? ""} color={ink} beside={false} />
              {sticker && <div className="-ml-2.5 flex">{sticker}</div>}
              <div className="flex min-w-0 flex-wrap items-baseline gap-x-1.5 text-[12.5px] leading-snug" style={{ color: muted }}>
                <span className="min-w-0 truncate">@{profile?.username}</span>
                {count > 0 && (
                  <span className="whitespace-nowrap">
                    · {count} {count === 1 ? "person" : "people"} on {mine ? "your" : "their"} globe
                  </span>
                )}
              </div>
            </div>
          </div>
          <span aria-hidden className={`flex-1 basis-0 ${mine ? "min-w-[22px]" : "min-w-0"}`} />
        </div>
        {/* the bio is kept clear of the side tabs too */}
        {profile && (
          <div className="mt-1.5 flex w-full flex-col items-center px-[22px]">
            <Bio key={profile.id} api={api} userId={profile.id} mine={mine} muted={muted} night={night} />
          </div>
        )}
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
          className="pointer-events-auto absolute left-[46px] z-[6] box-border flex flex-col overflow-hidden rounded-[26px]"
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
            <h2 className="display min-w-0 truncate text-lg">
              {tab === "tracks" && !mine && first ? `${first}'s TopTracks` : TABS.find(([t]) => t === tab)?.[1]}
            </h2>
            <button type="button" onClick={() => setTab(null)} aria-label="Close" className="ml-auto flex h-11 w-11 items-center justify-center">
              <BackIcon />
            </button>
          </div>
          <div ref={body} className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-4 pb-6 [&>*]:flex-none">
            {tab === "taste" && (
              <>
                <Shelf items={shelf} />
                <StreakCard info={st} mine={mine} first={first} />
                {mine && crownsOpen && <CrownedByCard list={crownedBy} posts={list} onPerson={onPerson} />}
                <TastePane taste={taste} failed={tasteFailed} first={first} />
              </>
            )}
            {tab === "tracks" && (
              <TracksPane
                key={tracksJump}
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

      {/* your profile and settings: a tab on the right, straight across from TopTracks; it slides out like the others */}
      {mine && (
        <button
          type="button"
          onClick={() => {
            setTab(null);
            setMeOpen((o) => !o);
          }}
          aria-expanded={meOpen}
          aria-controls="tt-me-panel"
          aria-label="My profile: name, phone, notifications, log out"
          className="pointer-events-auto absolute right-0 z-[4] box-border flex h-[104px] w-[38px] flex-col items-center justify-center gap-2 rounded-l-[18px] !border-r-0"
          style={{
            ...glass(night),
            top: tabTop,
            ...(meOpen ? { background: "#FFFFFF", boxShadow: "inset -3px 0 0 #D7262B, 0 8px 30px -14px rgba(13,42,63,0.3)" } : {}),
          }}
        >
          <ProfileIcon />
          <span className="whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] [writing-mode:vertical-rl]">My profile</span>
        </button>
      )}
      {mine && meOpen && (
        <PanelSwipe
          side="right"
          onClose={() => setMeOpen(false)}
          id="tt-me-panel"
          className="pointer-events-auto absolute right-[46px] z-[5] box-border flex flex-col overflow-hidden rounded-[26px]"
          style={{
            top: panelTop,
            width: panelW,
            height: panelH,
            ...glass(night),
            background: "#F7F5EF",
            boxShadow: "-18px 0 50px -28px rgba(0,0,0,0.7)",
            animation: "panel-in-right .26s ease-out",
          }}
        >
          <div className="flex flex-none items-center py-1.5 pl-[18px] pr-1.5 pt-3">
            <h2 className="display min-w-0 truncate text-lg">My profile</h2>
            <button type="button" onClick={() => setMeOpen(false)} aria-label="Close" className="ml-auto flex h-11 w-11 items-center justify-center">
              <span className="rotate-180">
                <BackIcon />
              </span>
            </button>
          </div>
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pb-6">
            <ProfilePane />
          </div>
        </PanelSwipe>
      )}

      {/* back to the daily Globe: a red tab on the right, straight across from where My Globe was */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Back to the daily Globe"
        className="pointer-events-auto absolute right-0 z-[4] box-border flex w-[38px] flex-col items-center gap-2 rounded-l-[18px] py-3 border-[2.5px] border-r-0 border-[#1D2433] bg-accent text-white active:translate-x-[2px]"
        style={{ top: tabTop + 224 }}
      >
        <TabIcon name="globe" />
        <span className="whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] [writing-mode:vertical-rl]">
          Daily Globe
        </span>
        {/* as tall as the icon and its gap, so the words sit in the middle */}
        <span aria-hidden className="h-[17px] flex-none" />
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

// Message someone from their core; the conversation opens in the globe chat.
const ProfileIcon = () => (
  <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6" />
  </svg>
);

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
  onOpen,
}: {
  url: string | null;
  name: string;
  onPick?: (file: File) => Promise<string | { error: string }>;
  // tap the picture to see it big
  onOpen?: (at: DOMRect) => void;
}) {
  const [shown, setShown] = useState(url);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  // follow the picture we're given, including none: moving from your globe to
  // someone with no picture must not leave yours showing
  const [was, setWas] = useState(url);
  if (url !== was && !busy) {
    setWas(url);
    setShown(url);
  }
  const face = (
    <span
      // a little smaller on narrow phones, where it now sits clear of the side tabs
      className="relative flex h-[64px] w-[64px] items-center justify-center overflow-hidden text-[23px] font-semibold min-[390px]:h-[72px] min-[390px]:w-[72px] min-[390px]:text-[26px]"
      style={{
        borderRadius: "26%", // the same rounded square as the tiles on the globe
        background: shown ? `center / cover no-repeat url("${shown}")` : "linear-gradient(135deg, #FFE1D6, #F6A9A0)",
        color: "#8A2A22",
        boxShadow: "0 0 0 2px #1D2433",
      }}
    >
      {!shown && initials(name)}
      {busy && <span className="absolute inset-0 animate-pulse bg-white/40" />}
    </span>
  );
  if (!onPick)
    return onOpen ? (
      <button type="button" aria-label={`See ${name}'s picture`} onClick={(e) => onOpen(e.currentTarget.getBoundingClientRect())} className="block active:scale-95">
        {face}
      </button>
    ) : (
      face
    );
  return (
    <>
      <div className="relative">
        {/* your picture: tap it to see it big (or to add one); the camera changes it */}
        <button
          type="button"
          onClick={(e) => (shown && onOpen ? onOpen(e.currentTarget.getBoundingClientRect()) : input.current?.click())}
          aria-label={shown && onOpen ? "See your picture" : shown ? "Change your picture" : "Add a picture"}
          className="relative block active:scale-95"
          disabled={busy}
        >
          {face}
          {!shown && (
            // no picture yet: a pencil, so you know to add one
            <span className="absolute -bottom-1.5 -left-1.5 flex h-[24px] w-[24px] items-center justify-center rounded-full border-2 border-[#1D2433] bg-white text-[#1D2433]">
              <PencilIcon size={10} />
            </span>
          )}
        </button>
        {shown && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            aria-label="Change your picture"
            disabled={busy}
            className="absolute -bottom-2.5 -right-2.5 flex h-[32px] w-[32px] items-center justify-center"
          >
            <span className="flex h-[24px] w-[24px] items-center justify-center rounded-full bg-accent text-white shadow-[0_2px_6px_rgba(0,0,0,0.35)]">
              <svg aria-hidden width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
            </span>
          </button>
        )}
      </div>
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

function PencilIcon({ size }: { size: number }) {
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 20l4-1L19 8l-3-3L5 16z" />
      <path d="M14 7l3 3" />
    </svg>
  );
}

// A short line about them under their name, up to 50 characters. On your own
// globe it says Add bio until you write one, and you tap it to change it.
function Bio({ api, userId, mine, muted, night }: { api: GlobeApi; userId: string; mine: boolean; muted: string; night: boolean }) {
  const [bio, setBio] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    (api.bio?.(userId) ?? Promise.resolve(null)).then((b) => {
      if (!on) return;
      setBio(b);
      setLoaded(true);
    });
    return () => {
      on = false;
    };
  }, [api, userId]);
  if (!loaded || (!mine && !bio)) return null;

  const save = async () => {
    if (draft === null) return;
    const text = draft.trim().slice(0, BIO_MAX);
    setDraft(null);
    if (text === (bio ?? "")) return;
    const was = bio;
    setBio(text || null);
    const r = await api.setBio?.(userId, text);
    if (r?.error) {
      setBio(was);
      setError(r.error);
    } else setError(null);
  };

  if (draft !== null)
    return (
      <form
        className="pointer-events-auto mt-1 flex w-full max-w-[300px] items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <input
          autoFocus
          value={draft}
          maxLength={BIO_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void save()}
          onKeyDown={(e) => e.key === "Escape" && setDraft(null)}
          placeholder="A line about you"
          aria-label="Your bio"
          className="h-9 min-w-0 flex-1 rounded-full border-2 border-[#1D2433] bg-white px-3.5 text-[13.5px] text-[#1D2433] outline-none"
        />
        <span className="w-[34px] flex-none text-right text-[11px] tabular-nums" style={{ color: muted }}>
          {BIO_MAX - draft.length}
        </span>
      </form>
    );

  // plain lettering, black by day and white at night, so it stands out
  const color = night ? "#FFFFFF" : "#000000";
  if (!mine)
    return (
      <div className="mt-1 max-w-[300px] text-[14px] font-medium leading-snug" style={{ color }}>
        {bio}
      </div>
    );
  return (
    <>
      <button
        type="button"
        onClick={() => setDraft(bio ?? "")}
        className="pointer-events-auto mt-1 flex max-w-[300px] items-center leading-snug"
        aria-label={bio ? `Your bio: ${bio}. Edit` : "Add bio"}
      >
        <span className={`flex items-center gap-1.5 text-[14px] ${bio ? "font-medium" : "font-semibold"}`} style={{ color }}>
          {!bio && <PencilIcon size={12} />}
          {bio ?? "Add bio"}
        </span>
      </button>
      {error && <p className="text-xs text-red-400">{error}</p>}
    </>
  );
}


// The name, big, over up to two lines beside the crown sticker. A name too
// long for that shrinks (to 18px at the least) until it fits; past that the
// second line ends in "...".
const NAME_MAX = 28;
const NAME_MIN = 18;
const NAME_LEAD = 1.08;
// Keep everything after the first name together ("Derek / Van Itallie", never
// "Derek Van / Itallie"): the words after the first are joined with no-break
// spaces, so the only line break is after the first name. If that rest can't
// fit on one line even at the smallest size, it wraps between words as before.
function keepLastName(text: string) {
  const words = text.trim().split(/\s+/);
  if (words.length < 3) return text;
  return `${words[0]} ${words.slice(1).join("\u00a0")}`;
}

// beside: the crown sticker is there (it turns up later, once the crowns load)
function FitName({ text, color, beside }: { text: string; color: string; beside: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState(NAME_MAX);
  const [shown, setShown] = useState(() => keepLastName(text));
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const node = el.firstChild;
      // measure unclamped and unbroken: too tall (3+ lines), or one word too wide
      el.style.webkitLineClamp = "unset";
      el.style.overflowWrap = "normal";
      let s = NAME_MAX;
      const over = () => {
        if (el.scrollHeight > s * NAME_LEAD * 2 + 2 || el.scrollWidth > el.clientWidth + 0.5) return true;
        // scrollWidth is rounded, so a word a fraction of a pixel too wide slips past the
        // check above, then breaks onto a third line once it may wrap anywhere; try that too
        el.style.overflowWrap = "anywhere";
        const tall = el.scrollHeight > s * NAME_LEAD * 2 + 2;
        el.style.overflowWrap = "normal";
        return tall;
      };
      const shrink = (t: string) => {
        if (node) node.nodeValue = t;
        s = NAME_MAX;
        el.style.fontSize = `${s}px`;
        while (s > NAME_MIN && over()) {
          s -= 1;
          el.style.fontSize = `${s}px`;
        }
        return !over();
      };
      // last name kept together if it fits at all, else plain wrapping
      let t = keepLastName(text);
      if (!shrink(t) && t !== text) shrink((t = text));
      el.style.webkitLineClamp = "2";
      el.style.overflowWrap = "anywhere";
      setShown(t);
      setSize(s);
    };
    fit();
    // again once the hand-drawn font has loaded (it's wider), and on resize
    let live = true;
    document.fonts?.ready.then(() => live && fit());
    window.addEventListener("resize", fit);
    return () => {
      live = false;
      window.removeEventListener("resize", fit);
    };
  }, [text, beside]);
  return (
    <div
      ref={ref}
      className="display min-w-0 overflow-hidden [-webkit-box-orient:vertical] [display:-webkit-box] [overflow-wrap:anywhere]"
      style={{ color, fontSize: size, lineHeight: NAME_LEAD, WebkitLineClamp: 2 }}
    >
      {shown}
    </div>
  );
}
