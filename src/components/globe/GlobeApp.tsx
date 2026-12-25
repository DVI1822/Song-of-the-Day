"use client";

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { todayIn } from "@/lib/day";
import type { Activity, AddedMe, Friend, Post, Profile, SavedSong } from "@/lib/types";
import { serverApi, shrinkPhoto, type GlobeApi } from "./api";
import { Ambient } from "./Ambient";
import { WeatherSky, clockNow, seasonOverride, tempOverride, override as weatherOverride, useWeather } from "./Weather";
import { skyAt, weatherSky, type SkyLook } from "./sky";
import { Shuffle } from "./Shuffle";
import { PlayDock } from "./PlayDock";
import { Scene, seasonAt, type Look, type Season } from "./scene";
import { Compose } from "./Compose";
import { Chat } from "./Chat";
import { FillGlobeCard, useFillGlobeDue } from "./FillGlobe";
import { HelpButton, enablePush, firstWelcomeClose, markWelcomeSeen, useWelcomeSeen } from "./Welcome";
import { Key, KeyButton, type KeyTab } from "./Key";
import { AppTour, InstallCard } from "./Install";
import { NotifyCard } from "./Notify";
import { LocateCard } from "./Locate";
import { SceneWheel, SCENE_EVENT } from "./SceneWheel";
import { CoreView } from "./CoreView";
import { AddToGlobe, TODAY_TILE, TodayTile } from "./CoreToday";
import { useLiveCrowns } from "./LiveCrowns";
import { refreshOwnStats, useOwnStats } from "./OwnStats";
import { FEATURE_HEAD, Feature, HANDOFF_MS } from "./Feature";
import { type CoreLook, drift, useCoreLook } from "./coreLook";
import { HalloweenScene } from "./HalloweenScene";
import { SettingScene, lastSetting, settingFor } from "./setting";
import { Doodle } from "./doodle";
import { settingOverride, type SettingKind } from "@/lib/setting";
import { Wordmark } from "./Wordmark";
import { halloween } from "./halloween";
import { drawTurkey, thanksgiving } from "./thanksgiving";
import { coreLight, drawSignalCore, drawSignalStream } from "./signal";
import { CHALK, CORAL, INK, boil, css, drawInkGlobe, inkMode, wobbly } from "./ink";
import { FriendsTab, GlobeTab } from "./Panels";
import { InviteButton } from "./Invite";
import { ShareSheet, type StoryOf } from "./ShareStory";
import { BoardTab, GoldCrown, Leaderboard } from "./Ranks";
import { LeaderCrown, STREAK_LEAD_MIN, StreakEmblem } from "./Streaks";
import { CautionTape, DunceCap, TileLaughs } from "./Dunce";
import type { LolCount, StreakRow } from "./api";
import { CROWN_EVENT, CrownCard, takeCrownAsk, useLocalHour } from "./CrownCall";
import { NewsCard } from "./News";
import { ChristmasCard, christmasDue } from "./Christmas";
import { PanelSwipe, PullTab } from "./pull";
import { usePreview } from "./Preview";
import { beatOf, type Beat } from "./beat";
import { Person } from "./Person";
import { BackIcon, coverRadius, glass, RecenterIcon, TabIcon } from "./ui";
import { prefetchReactions } from "./Reactions";
import { coverAt } from "@/lib/cover";
import {
  PERSPECTIVE,
  RIPPLE_LIFE,
  RIPPLE_SPEED,
  TILT,
  TileSim,
  ME,
  aim,
  camInv,
  camV,
  coverBackground,
  guessGeo,
  latLon,
  starField,
  sunLight,
  type Camera,
  type Sun,
  type V3,
  stayBlank,
} from "./math";
import { dailyKeys, myGlobeKeys, theirGlobe } from "./onGlobe";

// Halloween's look never changes while the page is open
const noSub = () => () => {};
const noLook = () => null;
const noTurkey = () => false;

type Props = {
  me: Profile;
  myPost: Post | null;
  friends: Friend[];
  mySongs: Post[];
  redoUsed: boolean;
  addedMe?: AddedMe[];
  activity?: Activity[]; // feels and notes on your song today
  api?: GlobeApi;
};

export function GlobeApp(props: Props) {
  return <Globe {...props} />;
}

// the streak leader's flaming border needs a streak of at least this many days
// whoever's on the longest streak (all of them on a tie), if it's STREAK_LEAD_MIN days or more
function streakLeaders(rows: StreakRow[] | null): string[] {
  const top = Math.max(0, ...(rows ?? []).map((r) => r.days));
  return top >= STREAK_LEAD_MIN ? (rows ?? []).filter((r) => r.days === top).map((r) => r.who) : [];
}

// someone who hasn't posted yet: their spot is a third the size of a song
const WAIT_SIZE = 1 / 3;
// longest the opening paper waits on the backdrop being built, ms
const LAUNCH_WAIT = 1200;
type PanelName = "friends";
// gold: the leaderboard's #1 this month (TileLayer draws the gold border);
// allGold: the All time #1 (the gold crown on top). Both can be true
// dunce: a repeat song today (Dunce.tsx), with its lols; burst pops the newest
// flame: the longest streak on this globe, at least STREAK_LEAD_MIN days: the flame pin (Streaks.tsx)
type TileInfo = { k: number; wait: boolean; art: string; label: string; gold?: boolean; allGold?: boolean; flame?: boolean; dunce?: boolean; lols?: number; burst?: number };
type TileEls = {
  box: HTMLDivElement | null;
  face: HTMLButtonElement | null; // the cover's facets, hidden round the far side
  facets: (HTMLDivElement | null)[];
  shades: (HTMLDivElement | null)[];
};

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
// an angle brought into -π..π
const wrapPi = (a: number) => a - 2 * Math.PI * Math.round(a / (2 * Math.PI));

// When you last looked, so a tab can show a badge for anything new. One for
// the people side (who added you, added you back, likes and notes on your
// song: My Core's People tab) and one for new songs (the Globe tab). Kept on
// this device only.
function makeSeen(key: string) {
  const listeners = new Set<() => void>();
  return {
    subscribe(f: () => void) {
      listeners.add(f);
      return () => void listeners.delete(f);
    },
    get() {
      try {
        return localStorage.getItem(key) ?? "";
      } catch {
        return "";
      }
    },
    server: () => "~", // sorts after every date: no badge until we're in the browser
    set(at: string) {
      try {
        localStorage.setItem(key, at);
      } catch {}
      listeners.forEach((f) => f());
    },
  };
}
// a tapped "… added you" push while the app is open (lib/native.ts)
const FRIENDS_EVENT = "tt-friends";
const seenStore = makeSeen("sotd-added-seen");
const songsSeenStore = makeSeen("sotd-songs-seen");

// the red number on a side tab
const Badge = ({ n, white }: { n: number; white?: boolean }) => (
  <span
    aria-label={`${n} new`}
    className={`absolute right-[3px] top-[6px] flex h-[16px] min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none ${white ? "bg-white text-accent" : "bg-accent text-white"}`}
  >
    {n}
  </span>
);

// how long a new song takes to fall in, and when you last had the Globe open
const FALL = 0.85,
  DROP_HEIGHT = 520;
const OPEN_KEY = "sotd-last-open";

// Per-frame easing written for 60fps, made frame-rate independent.
const ease = (k: number, dt: number) => 1 - Math.pow(1 - k, dt * 60);

function layoutFor(w: number, h: number) {
  const R = Math.round(Math.min(w * 0.41, h * 0.24, 300));
  const s = R / 160;
  const cx = w / 2,
    cy = Math.round(h * 0.462);
  const cover = Math.round(Math.min(350, w - 40, h * 0.42));
  return { w, h, R, s, cx, cy, cover };
}

export type Live = {
  keys: number[];
  half: number;
  Rb: number;
  L: ReturnType<typeof layoutFor>;
  zFeat: number;
  friends: Friend[];
  beam: Beam;
  look: CoreLook | null;
  composing: boolean; // the add-a-song sheet is up
};
// what's playing, for the energy streak: its tile, and how to find its beat
export type Beam = { k: number; paused: boolean; beat: Beat | null; clipTime: () => number | null } | null;
export type Motion = ReturnType<typeof newMotion>;

// looking down on the globe's north pole, where the core's rings are circles
const CORE_PITCH = Math.PI / 2;
// the swipe between the daily Globe and a core, in seconds
const SWIPE = 0.8, // one globe out and the next in
  BG_PAN = 0.32; // how far the backdrop pans per screen the globe travels
// a person's tile: their picture, or their initials on a colour of their own
const FACE_HUES = ["#FF5E57", "#5FAF6B", "#5B8DEF", "#F2B632", "#B77DE8", "#2FB5A8", "#EF7FB0", "#E8894A"];
// what a screen reader hears for a leader's tile
const STREAK_SAY = ". Longest streak on this globe";
const leadSay = (month?: boolean, all?: boolean) =>
  month && all ? ". Number one on the leaderboard this month and all time" : month ? ". Number one on the leaderboard this month" : all ? ". Number one on the leaderboard all time" : "";

function faceArt(url: string | null, name: string, id: string) {
  if (url) return `url("${url.replace(/"/g, "%22")}")`;
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const bg = FACE_HUES[Math.abs(h) % FACE_HUES.length];
  const ini = name.split(/\s+/).map((w) => w[0] ?? "").join("").slice(0, 2).toUpperCase();
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='${bg}'/><text x='50' y='64' font-family='system-ui,sans-serif' font-size='42' font-weight='700' fill='white' text-anchor='middle'>${ini.replace(/[<>&'"]/g, "")}</text></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
// Swap the globe for another, as if the camera cut sideways: the one on
// screen swipes off one side (1: off to the right, -1: off to the left), mid
// turns it into the next globe while it's out of sight, and that one swipes in
// from the other side, already full. The backdrop pans along behind, slower.
// inCore: which tabs and buttons go with it.
function swap(
  s: { slide: number; slideFrom: number; slideTo: number; slideP: number; swapMid: null | (() => void); inCore: boolean },
  dir: 1 | -1,
  inCore: boolean,
  mid: () => void,
) {
  s.swapMid = mid;
  s.slideFrom = s.slide;
  s.slideTo = dir;
  s.slideP = 0;
  s.inCore = inCore;
}
type Els = ReturnType<typeof newEls>;

function newMotion(posted: boolean) {
  return {
    yaw: 0.5,
    pitch: -0.3,
    zoom: 1,
    vel: 0.0008,
    pvel: 0, // the tumble a flick leaves, up or down
    t: 0,
    mt: 0,
    last: 0,
    wxShow: 0,
    setShow: 0,
    look: { overcast: 0, wet: 0, frost: 0 } as Look,
    cam: { yaw: 0, pitch: 0, roll: 0 } as Camera,
    target: null as null | { yaw: number; pitch: number },
    zoomTarget: null as null | number,
    dive: null as null | { from: number; to: number; t: number; dur: number }, // into or out of a core
    featFly: null as null | number,
    featOn: false,
    featOpen: false,
    swing: false, // turning under an open card to the next song (a swipe)
    // the Play circle's whirl: the globe spins round fast and lands its song front and centre
    spin: null as null | { t0: number; dur: number; y0: number; y1: number; p0: number; p1: number; kind: SpinKind; done: () => void },
    fp: 0,
    // letting go of a card: when the real tile takes over from its cover
    handoff: null as null | { at: number; el: HTMLElement | null },
    pullOut: false,
    // ...and then the Globe is shifted and scaled so that tile sits exactly
    // where the cover was, easing back to normal as the camera pulls out
    off: null as null | {
      x: number;
      y: number;
      p0: number;
      z1: number; // the zoom it started from
      ax: number; // where the cover (and so the tile) was, on screen
      ay: number;
      ox: number; // the middle of the view, that the tile shrinks towards
      oy: number;
      sc: number; // how much the card itself was shrunk by the drag
      el: HTMLElement; // the cover, which rides along on top a moment, fading
    },
    lens: null as null | number,
    rollHold: 0,
    pendingCore: false,
    coreOn: false,
    // a globe of people: the same globe, swiped in with its tiles turned into faces
    faces: false, // the tiles show the people, not their songs
    globeOf: null as string | null, // whose globe that is (null: yours)
    inCore: false, // headed for (or on) a globe of people: its tabs, not the daily ones
    slide: 0, // where the globe is: 0 in place, 1 a screen off to the right, -1 off left
    slideFrom: 0,
    slideTo: 0,
    slideP: 1, // how far through this half of the swipe, 0 to 1
    swapMid: null as null | (() => void), // what happens once the old globe is out of sight
    bgPan: 0, // backdrop pan to apply this frame, in px
    uiDaily: 1, // the daily Globe's tabs and buttons, faded in
    uiCore: 0, // a people globe's, faded in
    mineTo: true, // your own today tile stays put: on the daily Globe and on yours
    uiMine: 1, // ...so it only fades going to someone else's globe
    headBottom: 0, // where a people globe's header ends, px from the top
    gy: 0, // the globe nudged down, px, to clear that header
    dk: 0,
    darkOn: false,
    haunt: false, // a Halloween look is on
    launch: null as null | number,
    myLanded: posted,
    myLock: null as null | number,
    born: new Map<number, number>(),
    // each tile's drawn size: a third while waiting for a song, then full
    size: new Map<number, number>(),
    // songs posted since your last visit fall in from above, one by one:
    // when each starts falling, and the posts already seen this visit
    drops: new Map<number, number>(),
    dropNext: 0,
    dropSeen: new Set<string>(),
    // the ones already moved to the front of the globe to land where you can see them
    dropPlaced: new Set<number>(),
    // a drag: where it began, the last point, and which way sideways turns
    // the globe (reversed once it's been tipped upside down)
    drag: null as null | { x: number; y: number; lx: number; ly: number; yaw: number; pitch: number; side: number },
    // when the last drag let go: the playing song eases back after it
    freed: 0,
    pointers: new Map<number, { x: number; y: number }>(),
    // two fingers down: no spinning, and no zooming either
    pinch: false,
    moved: false,
    // recenter: posted songs gather at the front until this time
    gather: 0,
    // the Globe opens with today's songs grouped in the middle, facing you
    opened: false,
    // new songs whose landing spot was saved for them in that group
    dropSlot: new Set<number>(),
    sun: null as null | Sun,
    sunAt: 0,
    sky: null as null | SkyLook,
    skyBg: "",
    geo: { lat: 40, lon: -90 },
    beamA: 0,
    beamLvl: 0,
    beamSwells: [] as { u: number; a: number }[],
    beamK: -1,
  };
}

function newEls() {
  return {
    root: null as HTMLDivElement | null,
    stage: null as HTMLDivElement | null,
    world: null as HTMLDivElement | null,
    core: null as HTMLButtonElement | null,
    space: null as HTMLDivElement | null,
    stars: null as HTMLDivElement | null,
    starsB: null as HTMLDivElement | null,
    day: null as HTMLDivElement | null,
    sunShadow: null as HTMLDivElement | null,
    wxSky: null as HTMLCanvasElement | null,
    setStill: null as HTMLCanvasElement | null,
    setLive: null as HTMLCanvasElement | null,
    doodle: null as HTMLDivElement | null,
    wxBack: null as HTMLCanvasElement | null,
    wxFront: null as HTMLCanvasElement | null,
    wxFlash: null as HTMLDivElement | null,
    floor: null as HTMLDivElement | null,
    sphere: null as HTMLDivElement | null,
    beam: null as HTMLCanvasElement | null,
    ripples: null as HTMLCanvasElement | null,
    inkGlobe: null as HTMLCanvasElement | null,
    turkey: null as HTMLCanvasElement | null,
    sigCore: null as HTMLCanvasElement | null,
    chrome: [] as (HTMLElement | null)[],
    mine: null as HTMLElement | null, // your own today tile, the same on the daily Globe and yours
    feat: null as HTMLDivElement | null,
    featBack: null as HTMLDivElement | null,
    featCard: null as HTMLDivElement | null,
    prof: null as HTMLDivElement | null,
    globeLayer: null as HTMLDivElement | null,
    // a people globe's own buttons and today's song under it, faded in with it
    coreUi: [] as (HTMLElement | null)[],
    launch: null as HTMLDivElement | null,
  };
}

function Globe({
  me,
  myPost: initialPost,
  friends: initialFriends,
  mySongs: initialSongs,
  redoUsed: initialRedo,
  addedMe: initialAddedMe = [],
  activity: initialActivity = [],
  api = serverApi,
}: Props) {
  // Songs keep playing as you move around; only pausing or starting another stops them.
  const pv = usePreview();
  // whatever is playing: the globe turns to it (the player's next song too)
  const shuffleNow = pv.shuffle?.now ?? pv.track?.post ?? null;
  const [friends, setFriends] = useState(initialFriends);
  const [addedMe, setAddedMe] = useState(initialAddedMe);
  const [activity, setActivity] = useState(initialActivity);
  const seen = useSyncExternalStore(seenStore.subscribe, seenStore.get, seenStore.server);
  // what's new since you last opened My friends: people who added you, and
  // people who added you back. (New songs, and likes and notes on yours, are
  // counted on the TopTracks tab instead.)
  const seenAt = seen === "~" ? Infinity : Date.parse(seen) || 0;
  const [seenBefore, setSeenBefore] = useState(seenAt);
  const afterFeat = useRef<(() => void) | null>(null); // runs once the song view has closed
  const fresh = (at: string | null | undefined) => Boolean(at) && Date.parse(at!) > seenAt;
  // the Globe tab counts new songs; My Core counts the people side
  const songsSeen = useSyncExternalStore(songsSeenStore.subscribe, songsSeenStore.get, songsSeenStore.server);
  const songsSeenAt = songsSeen === "~" ? Infinity : Date.parse(songsSeen) || 0;
  const [songsSeenBefore, setSongsSeenBefore] = useState(songsSeenAt);
  // the TopTracks tab counts new songs, and likes and notes on yours (they
  // show under your song there); My Globe counts the people side
  const newSongs =
    friends.filter((f) => !f.hidden && Boolean(f.post) && Date.parse(f.post!.created_at) > songsSeenAt).length +
    activity.filter((a) => Date.parse(a.at) > songsSeenAt).length;
  const newPeople = addedMe.length + friends.filter((f) => fresh(f.followed_back_at)).length;
  const seePeople = () => {
    setSeenBefore(seenAt);
    seenStore.set(new Date().toISOString());
  };
  const [myPost, setMyPost] = useState(initialPost);
  const [mySongs, setMySongs] = useState(initialSongs);
  const [redoUsed, setRedoUsed] = useState(initialRedo);
  const [landed, setLanded] = useState(Boolean(initialPost)); // your tile shows your song
  const [launching, setLaunching] = useState(false);
  const [panel, setPanel] = useState<PanelName | null>(null);
  const [panelOn, setPanelOn] = useState(false);
  // a left tab being dragged out right now (pull.tsx), which keeps its panel mounted
  const [pulling, setPulling] = useState<PanelName | null>(null);
  const [chatOn, setChatOn] = useState(false);
  const [boardOn, setBoardOn] = useState(false);
  // the song you crowned your TopTrack today (Ranks.tsx); rankTick fetches the board again
  const [myPick, setMyPick] = useState<string | null>(null);
  const [rankTick, setRankTick] = useState(0);
  const [crownOn, setCrownOn] = useState(false); // the crown reminder's square is opened
  // a crown tapped before you've posted: the "post first" square, and where it grows from
  const [crownLocked, setCrownLocked] = useState<{ from: () => DOMRect | null } | null>(null);
  // lols on today's repeats (Dunce.tsx), fetched when the repeats change and
  // every minute; lolBurst goes up on a song when you lol it, so a face pops in
  const [lolMap, setLolMap] = useState<Record<string, LolCount>>({});
  const [lolBurst, setLolBurst] = useState<Record<string, number>>({});
  const repeatIds = [myPost, ...friends.map((f) => f.post)]
    .filter((p): p is Post => !!p?.repeat)
    .map((p) => p.id)
    .sort()
    .join(",");
  useEffect(() => {
    if (!api.lols || !repeatIds) return;
    let on = true;
    const get = () => api.lols!.load(repeatIds.split(","), me.id).then((m) => on && setLolMap(m)).catch(() => {});
    get();
    const t = setInterval(get, 60_000);
    return () => {
      on = false;
      clearInterval(t);
    };
  }, [api, repeatIds, me.id]);
  const lolSet = async (postId: string, on: boolean) => {
    const was = lolMap[postId] ?? { n: 0, mine: false };
    if (was.mine === on) return null;
    setLolMap((m) => ({ ...m, [postId]: { n: Math.max(0, was.n + (on ? 1 : -1)), mine: on } }));
    if (on) setLolBurst((b) => ({ ...b, [postId]: (b[postId] ?? 0) + 1 }));
    const e = await api.lols!.set(postId, on);
    if (e) setLolMap((m) => ({ ...m, [postId]: was }));
    return e;
  };
  // whoever is #1 on the leaderboard this month (more than one on a tie):
  // their song wears the gold border on the Globe
  const [leaderIds, setLeaderIds] = useState<string[]>([]);
  // and whoever is #1 All time: they wear the gold crown
  const [allLeaderIds, setAllLeaderIds] = useState<string[]>([]);
  useEffect(() => {
    if (!api.ranks) return;
    let on = true;
    api.ranks
      .board()
      .then((b) => {
        if (!on) return;
        const top = Math.max(0, ...b.map((x) => x.month));
        setLeaderIds(top > 0 ? b.filter((x) => x.month === top).map((x) => x.who) : []);
        const allTop = Math.max(0, ...b.map((x) => x.all ?? 0));
        setAllLeaderIds(allTop > 0 ? b.filter((x) => x.all === allTop).map((x) => x.who) : []);
      })
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [api, rankTick]);
  // streaks for you and everyone on your globe (Leaderboard > Streaks), and
  // whoever's on the longest one: their tile wears the flaming border
  const [streakRows, setStreakRows] = useState<StreakRow[] | null>(null);
  const streakIds = useMemo(() => [me.id, ...friends.filter((f) => !f.hidden).map((f) => f.id)], [me.id, friends]);
  const streakKey = `${streakIds.join(",")}|${myPost?.id ?? ""}`;
  useEffect(() => {
    if (!api.ranks?.streaks) return;
    let on = true;
    api.ranks
      .streaks(streakIds)
      .then((r) => on && setStreakRows(r))
      .catch(() => {});
    return () => {
      on = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, rankTick, streakKey]);
  const flameIds = useMemo(() => streakLeaders(streakRows), [streakRows]);
  const welcomeSeen = useWelcomeSeen(me.id);
  // on Christmas Day the greeting goes first; the other one-time cards wait
  const xmasDue = useSyncExternalStore(noSub, () => christmasDue(me.id), () => false);
  const [xmasDone, setXmasDone] = useState(false);
  const xmasUp = xmasDue && !xmasDone;
  // the Key sheet, open on its Welcome or Key tab; it opens on Welcome by
  // itself the first time someone signs in here
  const [keyOn, setKeyOn] = useState<KeyTab | null>(null);
  const sheet: KeyTab | null = keyOn ?? (welcomeSeen ? null : "welcome");
  const closeSheet = () => {
    if (!welcomeSeen) firstWelcomeClose(api, me.id);
    setKeyOn(null);
  };
  const [tour, setTour] = useState(false); // the Get the app slideshow, from the ? card
  // fewer than three people on your globe: ask once to add friends (FillGlobe.tsx)
  const fillDue = useFillGlobeDue(me.id, friends.length);
  // My Globe opened from that card: straight to Friends > Add
  const [friendsFirst, setFriendsFirst] = useState(false);
  // a browser that already allowed nudges keeps its subscription fresh
  useEffect(() => void enablePush(api, false), [api]);
  const [dmWith, setDmWith] = useState<{ p: Profile; n: number } | null>(null);
  const [feat, setFeat] = useState<number | null>(null);
  // the side the open card slid in from, after a swipe (0: it was flown to)
  const [featEnter, setFeatEnter] = useState<1 | -1 | 0>(0);
  const [flipped, setFlipped] = useState(false);
  const [compose, setCompose] = useState(false);
  // whose core we're in (null: yours), and their tile if they're on the globe
  const [coreFor, setCoreFor] = useState<{ who: Profile | null; k: number | null } | null>(null);
  const [coreOpen, setCoreOpen] = useState(false);
  const [friendCore, setFriendCore] = useState<{ id: string; profile: Profile; posts: Post[] } | null>(null);
  const [darkOn, setDarkOn] = useState(false);
  const [skyLight, setSkyLight] = useState(false);
  // Halloween's look, on the day (halloween.ts); read once we're in the browser
  const hw = useSyncExternalStore(noSub, halloween, noLook);
  // Thanksgiving's turkey, on the day (thanksgiving.ts)
  const tg = useSyncExternalStore(noSub, thanksgiving, noTurkey);
  const [warm, setWarm] = useState(0);
  const [focus, setFocus] = useState<number | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  const L = layoutFor(size?.w ?? 390, size?.h ?? 844);
  // who's on someone else's globe, while it's the one on screen
  const [theirPeople, setTheirPeople] = useState<{ id: string; list: Profile[] } | null>(null);
  // on someone else's globe the golden flame goes to the longest streak among
  // the people on that globe (its owner included), not on yours
  const [theirFlame, setTheirFlame] = useState<{ id: string; ids: string[] } | null>(null);
  useEffect(() => {
    if (!theirPeople || !api.ranks?.streaks) return;
    let on = true;
    api.ranks
      .streaks([theirPeople.id, ...theirPeople.list.map((p) => p.id)])
      .then((r) => on && setTheirFlame({ id: theirPeople.id, ids: streakLeaders(r) }))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [theirPeople, api]);
  // who has a tile (onGlobe.ts): on someone's globe the people on it, on My
  // Globe your 75 most active friends, on the daily Globe up to 90, today's
  // songs first. Everyone else is still your friend, in your Friends lists.
  const daily = useMemo(() => dailyKeys(friends), [friends]);
  const onDaily = useMemo(() => new Set(daily), [daily]);
  const keys = useMemo(
    () => (theirPeople ? [...theirPeople.list.map((_, i) => i), ME] : [...(coreOpen ? myGlobeKeys(friends) : daily), ME]),
    [friends, theirPeople, coreOpen, daily],
  );
  // Tiles share the globe: a few songs get big tiles (up to 140px on a phone)
  // so it never feels empty, shrinking as more arrive, down to 80px, and only
  // past ~30 songs smaller still, packed close so the gaps stay small.
  const sizeFor = (n: number) =>
    Math.max(
      Math.min(140 * L.s, (80 * L.s * 16) / n),
      Math.max(46 * L.s, Math.min(80 * L.s, L.R * Math.sqrt((4 * Math.PI) / Math.max(n, 12)) * 0.76)),
    );
  // On the daily Globe, adding friends doesn't shrink the tiles: they stay at
  // the standard 80px until today's songs need the room. A spot still waiting
  // for its song is a third the size, so it counts as a ninth of a tile.
  // Never bigger than they'd be for your whole list, so a globe with a few
  // friends looks just as it did.
  const crowd = useMemo(() => {
    if (theirPeople || coreOpen) return keys.length; // people globes: everyone's a full tile
    const songs = daily.filter((i) => friends[i].post).length + (myPost ? 1 : 0);
    return Math.max(1, songs + (keys.length - songs) * WAIT_SIZE * WAIT_SIZE);
  }, [keys, theirPeople, coreOpen, daily, friends, myPost]);
  const half = Math.round(Math.min(sizeFor(crowd), Math.max(80 * L.s, sizeFor(keys.length)))) / 2;
  const Rb = L.R + 6;
  const zFeat = (() => {
    const zf = L.cover / (2 * half);
    return (zf * PERSPECTIVE) / (PERSPECTIVE + zf * Rb);
  })();

  // Motion lives in a ref and is written straight to the DOM every frame, so
  // React only re-renders when the UI itself changes.
  const m = useRef(newMotion(Boolean(initialPost)));
  const sim = useRef(new TileSim());
  const els = useRef(new Map<number, TileEls>());
  const R = useRef(newEls());
  // the kind of place you're in, shown behind the globe (setting.ts)
  // auto: what the lookup says for where you are, kept for when the wheel goes back to "Where I am"
  // known: whether we know yet which it is (a backdrop picked, or the lookup back)
  const setting = useRef({ scene: null as SettingScene | null, doodle: null as Doodle | null, noDoodle: false, kind: null as SettingKind | null, auto: null as SettingKind | null, at: "", known: false });
  // the drawn look (ink.ts) also restyles the buttons and panels (globals.css)
  useEffect(() => {
    if (inkMode()) document.documentElement.dataset.ink = "";
  }, []);
  useEffect(() => {
    // last visit's place, so the backdrop starts building at once (setting.ts)
    const last = lastSetting();
    if (last && !setting.current.auto) {
      setting.current.auto = last;
      setting.current.known = true;
    }
    const apply = () => {
      const o = settingOverride();
      setting.current.kind = o ? (o === "off" ? null : o) : setting.current.auto;
      if (o) setting.current.known = true;
    };
    apply();
    // the backdrop wheel (SceneWheel.tsx) turned
    window.addEventListener(SCENE_EVENT, apply);
    return () => window.removeEventListener(SCENE_EVENT, apply);
  }, []);
  const weather = useWeather((lat, lon) => {
    m.current.geo = { lat, lon };
    m.current.sunAt = 0;
    const at = `${lat.toFixed(1)},${lon.toFixed(1)}`;
    if (setting.current.at === at) return;
    setting.current.at = at;
    // only the newest place counts: an older, slower lookup (the network's
    // guess) mustn't land on top of the phone's own location. Looked up even
    // when a backdrop is picked, ready for a turn back to "Where I am".
    settingFor(lat, lon).then((k) => {
      if (setting.current.at !== at) return;
      setting.current.known = true;
      setting.current.auto = k;
      if (!settingOverride()) setting.current.kind = k;
    });
  });
  // what a TopTrack Story is made from (ShareStory.tsx): today's songs on
  // your globe and your own, and your world as the Globe shows it now
  const storyOf: StoryOf = {
    songs: [...friends.flatMap((f) => (!f.hidden && f.post ? [f.post] : [])), ...mySongs],
    world: () => ({ kind: setting.current.kind, weather, geo: m.current.geo }),
    // your numbers, for a Story whose song has no photo or caption: people on
    // your globe, every crown you've won and your place on the All time board
    stats: async () => {
      const board = api.ranks ? await api.ranks.board().catch(() => []) : [];
      const pts = (x: (typeof board)[number]) => x.all ?? 0;
      const mine = board.find((x) => x.who === me.id);
      const crowns = mine ? pts(mine) : 0;
      const all = board.some((x) => x.all != null);
      return {
        friends: friends.filter((f) => !f.hidden).length,
        crowns,
        rank: all && crowns > 0 ? board.filter((x) => pts(x) > crowns).length + 1 : null,
      };
    },
  };
  const [inviteStory, setInviteStory] = useState(false);
  // Invite's Story is your song Story: today's song, or your latest
  const storyPost = myPost ?? mySongs[0] ?? null;
  const onInviteStory = storyPost ? () => setInviteStory(true) : undefined;
  const wx = useRef({ weather, dark: false, scene: null as Scene | null, failed: false, season: "autumn" as Season, seasonAt: -Infinity });
  useLayoutEffect(() => {
    wx.current.weather = weather;
    wx.current.dark = darkOn;
  });

  // The song that's playing gets a stream from the core (signal.ts). It
  // bursts on the song's hits only while the site can hear it (its preview;
  // see beat.ts).
  const playingPost = pv.shuffle?.now ?? pv.track?.post ?? null;
  const playingPaused = pv.shuffle ? pv.shuffle.paused : Boolean(pv.track?.paused);
  const [beat, setBeat] = useState<{ url: string; b: Beat | null } | null>(null);
  const beatUrl = playingPost?.preview_url ?? null;
  useEffect(() => {
    if (!beatUrl) return;
    let live = true;
    beatOf(beatUrl).then((b) => live && setBeat({ url: beatUrl, b }));
    return () => {
      live = false;
    };
  }, [beatUrl]);
  const beamK = !playingPost
    ? -1
    : playingPost.id === myPost?.id
      ? ME
      : friends.findIndex((f, i) => onDaily.has(i) && f.post?.id === playingPost.id);
  const beam: Beam =
    beamK === -1
      ? null
      : { k: beamK, paused: playingPaused, beat: beat?.url === beatUrl ? beat.b : null, clipTime: pv.clipTime };

  // your core's colours, from your songs: the little core icon and the ripples
  const look = useCoreLook(mySongs, me.timezone);

  // Songs posted since you last had the Globe open fall in from above, one
  // after another, and splash into the water. The first visit drops none.
  const lastOpen = useRef<number | null>(null);
  useEffect(() => {
    if (lastOpen.current === null) {
      let at = NaN;
      try {
        at = Date.parse(localStorage.getItem(OPEN_KEY) ?? "");
      } catch {}
      lastOpen.current = Number.isFinite(at) ? at : Date.now();
    }
    const s = m.current,
      since = lastOpen.current;
    const fresh = friends.flatMap((f, k) => {
      if (!f.post || !onDaily.has(k) || s.dropSeen.has(f.post.id)) return [];
      s.dropSeen.add(f.post.id);
      return Date.parse(f.post.created_at) > since ? [k] : [];
    });
    // a long list falls in faster
    const gap = Math.min(0.45, 5 / Math.max(1, fresh.length));
    for (const k of fresh) {
      s.dropNext = Math.max(s.dropNext + gap, s.t + 1.2);
      s.drops.set(k, s.dropNext);
    }
    try {
      localStorage.setItem(OPEN_KEY, new Date().toISOString());
    } catch {}
  }, [friends, onDaily]);

  // Everything the frame loop needs from the latest render.
  const live = useRef<Live>({ keys, half, Rb, L, zFeat, friends, beam, look, composing: compose });
  useLayoutEffect(() => {
    live.current = { keys, half, Rb, L, zFeat, friends, beam, look, composing: compose };
  });

  // -------------------------------------------------------------------------
  // Setup: size, location, clock
  // -------------------------------------------------------------------------

  useEffect(() => {
    const measure = () => setSize({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener("resize", measure);
    // a guess from the timezone until the weather says where you are
    m.current.geo = guessGeo();
    return () => window.removeEventListener("resize", measure);
  }, []);

  // -------------------------------------------------------------------------
  // Camera moves
  // -------------------------------------------------------------------------

  const closePanel = useCallback(() => setPanelOn(false), []);

  // -------------------------------------------------------------------------
  // Your TopTrack today
  // -------------------------------------------------------------------------

  useEffect(() => {
    let on = true;
    api.ranks?.mine(todayIn(me.timezone)).then((p) => on && setMyPick(p)).catch(() => {});
    return () => {
      on = false;
    };
  }, [api, me.timezone]);

  // Make a song your TopTrack (null takes it back). Shows at once; goes back
  // if the server says no.
  const choose = useCallback(
    async (postId: string | null) => {
      if (!api.ranks) return null;
      const before = myPick;
      setMyPick(postId);
      const res = await api.ranks.set(postId);
      if (res.error) {
        setMyPick(before);
        return res.error;
      }
      setRankTick((t) => t + 1);
      return null;
    },
    [api, myPick],
  );

  const spinTo = useCallback(
    (k: number) => {
      const s = m.current;
      if (s.moved) return;
      s.vel = 0;
      s.target = aim(sim.current.pos(k), s.yaw);
      setFocus(k);
      closePanel();
    },
    [closePanel],
  );

  // Turn the song to face you, then fly in until it's as big as the card.
  const fly = useCallback(
    (k: number) => {
      const s = m.current;
      s.vel = 0;
      s.target = aim(sim.current.pos(k), s.yaw, true);
      s.zoomTarget = live.current.zFeat;
      s.featFly = k;
      s.lens = k;
      s.handoff = null; // a card let go a moment ago: done with it
      s.off = null;
      s.coreOn = false;
      s.pendingCore = false;
      s.faces = false;
      s.inCore = false;
      s.mineTo = true;
      s.swapMid = null;
      s.slide = 0;
      s.slideP = 1;
      setCoreOpen(false);
      setCoreFor(null);
      setFocus(null);
      setFlipped(false);
      setFeatEnter(0);
      closePanel();
    },
    [closePanel],
  );

  // People taken off your globe while you're on theirs: they stay in the list
  // (so every tile keeps its place) until the globe swipes away, then go.
  const [dropping, setDropping] = useState<ReadonlySet<string>>(() => new Set());
  const dropNow = useRef<ReadonlySet<string>>(dropping);
  const setDrop = (id: string, on: boolean) => {
    const next = new Set(dropNow.current);
    if (on) next.add(id);
    else next.delete(id);
    dropNow.current = next;
    setDropping(next);
  };
  // Once the globe they were taken off is out of sight, they leave the list.
  // Everyone after them moves down one place, and so does all the motion kept
  // by place, so each tile comes back in the same spot.
  const flushDrops = useCallback(() => {
    const ids = dropNow.current;
    if (!ids.size) return;
    const list = live.current.friends;
    const gone = list.flatMap((f, i) => (ids.has(f.id) ? [i] : []));
    dropNow.current = new Set();
    setDropping(new Set());
    if (!gone.length) return;
    const to = (k: number) => (k === ME ? ME : gone.includes(k) ? null : k - gone.filter((g) => g < k).length);
    const remap = <V,>(map: Map<number, V>) => {
      const next = new Map<number, V>();
      for (const [k, v] of map) {
        const j = to(k);
        if (j !== null) next.set(j, v);
      }
      return next;
    };
    const reset = (set: Set<number>) => new Set([...set].flatMap((k) => (to(k) === null ? [] : [to(k)!])));
    const s = m.current,
      ts = sim.current;
    ts.bodies = remap(ts.bodies);
    ts.ripples = ts.ripples.flatMap((r) => (to(r.k) === null ? [] : [{ ...r, k: to(r.k)! }]));
    s.born = remap(s.born);
    s.size = remap(s.size);
    s.drops = remap(s.drops);
    s.dropPlaced = reset(s.dropPlaced);
    s.dropSlot = reset(s.dropSlot);
    if (s.lens !== null) s.lens = to(s.lens);
    setFocus((k) => (k === null ? k : to(k)));
    setFeat((k) => (k === null ? k : to(k)));
    setFriends((fs) => fs.filter((f) => !ids.has(f.id)));
  }, []);

  // Swap the daily Globe for someone's globe: the same globe, its tiles
  // turned into the pictures of the people on it. Anyone's: yours (null), a
  // friend's tile, or anyone else's.
  const openCore = useCallback(
    async (k: number | null, person?: Profile) => {
      let who = person ?? (k === null || k === ME ? null : friends[k] ?? null);
      if (who?.id === me.id) who = null;
      if (person) {
        const i = friends.findIndex((f) => f.id === person.id);
        k = i >= 0 ? i : null;
      }
      // their today tile flies to their song on the daily Globe, if it's there
      if (k !== null && k !== ME && !onDaily.has(k)) k = null;
      const s = m.current;
      if (s.swapMid) return; // one swap at a time
      if (s.faces && s.globeOf === (who?.id ?? null)) return; // already here
      if (s.featOpen) {
        s.featOpen = false;
        s.zoomTarget = 1;
        setFlipped(false);
      }
      s.lens = null;
      s.featFly = null;
      setFocus(null);
      closePanel();
      // someone else's globe: who's on it, before the tiles go
      const ex = who ? await api.coreExtras?.(who.id) : null;
      const people = who ? theirGlobe((ex?.following ?? []).filter((p) => p.id !== who.id), ex?.active) : null;
      if (s.swapMid) return;
      s.mineTo = who === null;
      swap(s, 1, true, () => {
        flushDrops();
        s.coreOn = true;
        s.faces = true;
        s.globeOf = who?.id ?? null;
        setTheirPeople(who && people ? { id: who.id, list: people } : null);
        setCoreOpen(true);
        setCoreFor({ who, k: k === ME ? null : k });
      });
    },
    [closePanel, friends, me.id, api, onDaily, flushDrops],
  );

  // and back: your globe swipes off to the left, the daily Globe in from the right
  const closeCore = useCallback(() => {
    const s = m.current;
    if (!s.faces || s.swapMid) return;
    s.mineTo = true;
    swap(s, -1, false, () => {
      flushDrops();
      s.coreOn = false;
      s.pendingCore = false;
      s.faces = false;
      s.globeOf = null;
      setCoreOpen(false);
      setCoreFor(null);
      setTheirPeople(null);
      setFriendsFirst(false);
    });
  }, [flushDrops]);

  const closeFeat = useCallback(() => {
    m.current.featOpen = false;
    m.current.zoomTarget = 1;
    setFlipped(false);
  }, []);

  const openCompose = useCallback(() => {
    if (m.current.launch !== null) return;
    setCompose(true);
    closePanel();
  }, [closePanel]);

  // get a card's full-size cover and its likes coming now, while the camera
  // moves, so the card opens complete
  const warmCard = useCallback(
    (post: Post | null | undefined) => {
      if (!post) return;
      prefetchReactions(api, post.id);
      const big = coverAt(post.artwork_url, live.current.L.cover);
      if (big) {
        const im = new Image();
        im.src = big;
        im.decode?.().catch(() => {});
        held.cover = im; // held, so the browser keeps it ready for the card
      }
    },
    [api],
  );

  const peeked = useRef(false); // a press and hold just ended: not a tap
  const pick = useCallback(
    (k: number, wait: boolean) => {
      if (m.current.moved) return;
      if (peeked.current) return; // that was a press and hold: it only peeked
      // on someone's globe, a picture opens that person's globe
      if (m.current.faces) {
        const who = k === ME ? null : theirPeople ? theirPeople.list[k] : live.current.friends[k];
        if (!who) return;
        sim.current.dip(k);
        setTimeout(() => openCore(null, who), 180);
        return;
      }
      if (k === ME && wait) openCompose();
      else if (wait) spinTo(k);
      else {
        warmCard(k === ME ? myPost : live.current.friends[k]?.post);
        // it dips into the water first, then the camera flies in
        sim.current.dip(k);
        setTimeout(() => fly(k), 220);
      }
    },
    [fly, openCompose, spinTo, warmCard, myPost, theirPeople, openCore],
  );

  // Swiping an open song sideways: the next song someone posted (or the one
  // before), round and round. Its sample starts straight away, while the
  // finger's still on the glass (phones only let sound start from a touch),
  // and the Globe turns under the card to it while the old card slides off.
  const swapping = useRef(false);
  const swipeFeat = useCallback(
    (dir: 1 | -1) => {
      const s = m.current;
      if (feat === null || !s.featOpen || swapping.current) return false;
      const order = [...daily.filter((i) => friends[i].post), ...(myPost && landed ? [ME] : [])];
      const i = order.indexOf(feat);
      if (i < 0 || order.length < 2) return false;
      const k = order[(i + dir + order.length) % order.length];
      const post = k === ME ? myPost : friends[k]?.post;
      if (!post) return false;
      if (post.preview_url) pv.play(`song-${post.id}`, post.preview_url, undefined, post);
      else pv.stop();
      warmCard(post);
      swapping.current = true;
      s.vel = 0;
      s.target = aim(sim.current.pos(k), s.yaw, true);
      s.lens = k;
      s.swing = true;
      setTimeout(() => {
        swapping.current = false;
        if (!m.current.featOpen) return;
        setFlipped(false);
        setFeatEnter(dir);
        setFeat(k);
      }, 200);
      return true;
    },
    [feat, friends, daily, myPost, landed, pv, warmCard],
  );
  // Let go (a swipe up or down, the X, a tap outside): back into the Globe,
  // with a splash. The card's cover turns into the song's tile first
  // (Feature: push); then, in the frame loop, the real tile takes its place.
  const pushFeat = useCallback(
    (cover: HTMLElement | null) => {
      const s = m.current;
      if (s.lens === null || !cover) return closeFeat();
      s.handoff = { at: s.t + HANDOFF_MS / 1000, el: cover };
    },
    [closeFeat],
  );

  // Load the archive of whoever's core we're flying into.
  const coreWho = coreFor?.who ?? null;
  useEffect(() => {
    if (!coreWho) return;
    let on = true;
    api.loadCore(coreWho.id).then((c) => on && c && setFriendCore({ id: coreWho.id, profile: c.profile, posts: c.posts }));
    return () => {
      on = false;
    };
  }, [coreWho, api]);
  // your picture, changed from your core
  const [myAvatar, setMyAvatar] = useState(me.avatar_url ?? null);
  const meNow = useMemo(() => ({ ...me, avatar_url: myAvatar }), [me, myAvatar]);
  const onAvatar = useCallback(
    async (file: File) => {
      if (!api.setAvatar) return { error: "Pictures can't be changed here." };
      const r = await api.setAvatar(me.id, await shrinkPhoto(file));
      if (!r.url) return { error: r.error ?? "Couldn't upload your picture. Try again." };
      setMyAvatar(r.url);
      return r.url;
    },
    [api, me.id],
  );
  const coreData = !coreFor
    ? null
    : coreWho
      ? friendCore?.id === coreWho.id
        ? friendCore
        : { profile: coreWho, posts: null }
      : { profile: meNow, posts: mySongs };
  const coreAdded = !coreWho || (friends.some((f) => f.id === coreWho.id) && !dropping.has(coreWho.id));

  // Today's song on whoever's globe is open, on a tile under the globe (null
  // while we don't know yet). Tapped, its card grows out of the tile; swiped
  // away, it shrinks straight back into it.
  const coreToday: Post | null | undefined = !coreFor
    ? null
    : !coreWho
      ? myPost && landed
        ? myPost
        : null
      : (friends.find((f) => f.id === coreWho.id)?.post ??
        (friendCore?.id === coreWho.id ? (friendCore.posts.find((p) => p.day === todayIn(friendCore.profile.timezone ?? "UTC")) ?? null) : undefined));
  // your own song today, on the tile under your globe and at the bottom of
  // the daily Globe: the crowns on it so far (LiveCrowns.tsx) and its saves,
  // likes and notes (OwnStats.tsx). Not asked for while you're on a friend's globe.
  const myTileOn = Boolean(myPost && landed) && !(coreOpen && coreWho);
  const ownTileCrowns = useLiveCrowns(api, myTileOn && myPost && !myPost.repeat ? myPost.id : null);
  const ownTileStats = useOwnStats(api, myTileOn && myPost ? myPost.id : null);
  // daily: it grew out of your tile at the bottom of the daily Globe
  const [loose, setLoose] = useState<{ post: Post; from: DOMRect; daily?: boolean } | null>(null);
  const todayTile = useRef<HTMLDivElement>(null); // that tile's cover
  const myTile = useRef<HTMLDivElement>(null); // your tile's cover on the daily Globe
  const looseRoot = useRef<HTMLDivElement | null>(null);
  const looseOn = useRef(false);
  useEffect(() => void (looseOn.current = loose !== null), [loose]);
  const openToday = () => {
    const el = todayTile.current;
    if (!coreToday || !el || m.current.swapMid || m.current.uiCore < 0.5) return;
    warmCard(coreToday);
    setFlipped(false);
    setLoose({ post: coreToday, from: el.getBoundingClientRect() });
  };
  const openMine = () => {
    const el = myTile.current;
    if (!myPost || !landed || !el || coreOpen || feat !== null) return;
    warmCard(myPost);
    setFlipped(false);
    setLoose({ post: myPost, from: el.getBoundingClientRect(), daily: true });
  };
  // let go: the card's cover has turned into the tile's shape (Feature: push);
  // now the whole card shrinks so the cover lands exactly on the tile
  const pushToday = (cover: HTMLElement | null) => {
    setTimeout(() => {
      const root = looseRoot.current,
        tile = (loose?.daily ? myTile : todayTile).current;
      if (!cover || !root || !tile || !root.animate) return setLoose(null);
      const a = cover.getBoundingClientRect(),
        b = tile.getBoundingClientRect();
      const k = b.width / Math.max(1, a.width);
      root.style.transformOrigin = "0 0";
      const go = root.animate(
        [{ transform: "none" }, { transform: `translate(${b.left - a.left * k}px, ${b.top - a.top * k}px) scale(${k})` }],
        { duration: 320, easing: "cubic-bezier(.3,.7,.3,1)", fill: "forwards" },
      );
      go.onfinish = () => setLoose(null);
    }, HANDOFF_MS);
  };
  // the globe went away under it (it never should): no card left floating
  if (loose && (loose.daily ? coreOpen : !coreOpen)) setLoose(null);
  // your own core: the songs you saved, fresh each time it opens
  const [saved, setSaved] = useState<SavedSong[] | null>(null);
  const ownCore = Boolean(coreFor) && !coreWho;
  useEffect(() => {
    if (!ownCore) return;
    let on = true;
    api.saved().then((list) => on && setSaved(list));
    return () => {
      on = false;
    };
  }, [ownCore, api]);
  // and the songs you crowned
  const [crowned, setCrowned] = useState<SavedSong[] | null>(null);
  useEffect(() => {
    if (!ownCore) return;
    let on = true;
    (api.crowned ? api.crowned() : Promise.resolve([])).then((list) => on && setCrowned(list));
    return () => {
      on = false;
    };
  }, [ownCore, api]);

  // Add someone from inside their core; their tile joins the globe behind.
  // Tapped again, it takes them back off.
  const addFromCore = async () => {
    if (!coreWho) return null;
    const who = coreWho;
    if (coreAdded && api.unfollow) {
      const r = await api.unfollow(who.id);
      if (r.error) return r.error;
      setDrop(who.id, true);
      return null;
    }
    const r = await api.follow(who.id);
    if (!r.friend) return r.error ?? "Couldn't add them. Try again.";
    // taken off a moment ago and still here: they just stay, same spot
    if (dropNow.current.has(who.id)) {
      setDrop(who.id, false);
      setFriends((list) => list.map((f) => (f.id === who.id ? r.friend! : f)));
      return null;
    }
    m.current.born.set(friends.length, m.current.t);
    setFriends((list) => [...list, r.friend!]);
    setAddedMe((list) => list.filter((x) => x.id !== who.id));
    // their today tile flies to their song on the daily Globe, if it's there
    const onIt = dailyKeys([...friends, r.friend]).includes(friends.length);
    setCoreFor((c) => c && { ...c, k: onIt ? friends.length : null });
    return null;
  };

  // Panels slide away before they unmount.
  useEffect(() => {
    if (panelOn || pulling) return;
    const t = setTimeout(() => setPanel(null), 260);
    return () => clearTimeout(t);
  }, [panelOn, pulling]);

  // Phones: a pinch zooms nothing, neither the Globe nor the page (iOS
  // ignores the viewport's no-zoom, so its gestures are stopped here).
  useEffect(() => {
    // Touch events, not pointer events: iOS Safari is only reliable with these.
    const stop = (e: Event) => e.preventDefault();
    const start = (e: TouchEvent) => {
      const s = m.current;
      if (e.touches.length !== 2) return;
      s.pinch = true;
      s.drag = null;
      s.moved = true;
    };
    const move = (e: TouchEvent) => {
      if (e.touches.length >= 2) e.preventDefault();
    };
    const end = (e: TouchEvent) => {
      if (e.touches.length < 2) m.current.pinch = false;
    };
    const opts = { passive: false } as const;
    for (const g of ["gesturestart", "gesturechange", "gestureend"]) document.addEventListener(g, stop, opts);
    document.addEventListener("touchstart", start, opts);
    document.addEventListener("touchmove", move, opts);
    document.addEventListener("touchend", end);
    document.addEventListener("touchcancel", end);
    return () => {
      for (const g of ["gesturestart", "gesturechange", "gestureend"]) document.removeEventListener(g, stop);
      document.removeEventListener("touchstart", start);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", end);
      document.removeEventListener("touchcancel", end);
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (looseOn.current) setLoose(null);
      else if (compose) setCompose(false);
      else if (m.current.featOpen) closeFeat();
      else if (m.current.coreOn) closeCore();
      else {
        closePanel();
        setChatOn(false);
        setBoardOn(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [compose, closeFeat, closeCore, closePanel]);

  // -------------------------------------------------------------------------
  // The frame loop
  // -------------------------------------------------------------------------

  useEffect(() => {
    let raf = 0;
    const born = performance.now();
    // the opening animation's paper (Launch.tsx) over everything: "wait"
    // while it waits on this page, "play" while its songs fly in, "fade" as
    // it goes, null once it's gone (or never played this visit)
    let paperGone = false;
    const cover = () => {
      if (paperGone) return null;
      const paper = document.getElementById("tt-launch");
      if (!paper || document.documentElement.hasAttribute("data-launched")) {
        paperGone = true;
        return null;
      }
      return paper.hasAttribute("data-fading") ? "fade" : paper.hasAttribute("data-playing") ? "play" : "wait";
    };
    const tick = (now: number) => {
      const s = m.current;
      const covered = cover();
      const { keys, half, Rb } = live.current;
      const dt = s.last ? Math.min(0.05, (now - s.last) / 1000) : 0;
      s.last = now;
      s.t += dt;
      s.mt += dt;
      // today's songs start grouped in the middle, facing you; behind the
      // opening animation (Launch.tsx) that's redone every frame until its
      // paper starts to fade, so the group is dead centre when it shows
      if (!s.opened && !s.faces) {
        s.opened = covered === null || covered === "fade";
        openGathered(s, sim.current, keys, live.current.friends, half, Rb);
      }

      // the sun moves slowly; work it out once a second
      if (!s.sun || now - s.sunAt > 1000) {
        s.sun = sunLight(clockNow(), s.geo);
        s.sky = skyAt((s.sun.el * 180) / Math.PI, s.sun.az);
        const hwNow = halloween();
        if (hwNow) s.sky = { bg: hwNow.sky, space: 1, light: true, warm: 0, warmC: [1, 1, 1] };
        s.haunt = !!hwNow;
        setSkyLight(s.sky.light);
        setWarm(Math.round(s.sky.warm * 20) / 20);
        s.sunAt = now;
      }
      // the sky follows the real time of day (sky.ts): twilight, sunrise,
      // golden hour, bright day, sunset, then space.
      // (on Halloween it's night all day)
      const dGoal = s.haunt ? 1 : 1 - s.sun.day;
      s.dk = s.t === 0 || Math.abs(dGoal - s.dk) < 0.01 ? dGoal : s.dk + (dGoal - s.dk) * Math.min(1, dt * 5);
      if (s.dk > 0.5 !== s.darkOn) {
        s.darkOn = s.dk > 0.5;
        setDarkOn(s.darkOn);
      }
      s.bgPan = 0;
      if (s.slideP < 1) {
        // out speeding up, in slowing down: one long swipe across
        s.slideP = Math.min(1, s.slideP + dt / (SWIPE / 2));
        const u = s.slideP;
        const e = s.swapMid ? u * u * u : 1 - Math.pow(1 - u, 3);
        const was = s.slide;
        s.slide = s.slideFrom + (s.slideTo - s.slideFrom) * e;
        // the backdrop pans the same way the globe goes, slower: it's further off
        s.bgPan = (s.slide - was) * live.current.L.w * 1.15 * BG_PAN;
        if (u >= 1 && s.swapMid) {
          const mid = s.swapMid;
          s.swapMid = null;
          mid();
          s.slideFrom = -s.slideTo;
          s.slide = s.slideFrom;
          s.slideTo = 0;
          s.slideP = 0;
        }
      }
      // the tabs and buttons: the old ones fade straight away, the new ones
      // come back quickly as the next globe swipes in
      const uiK = Math.min(1, dt * 12);
      s.uiDaily += ((!s.inCore && !s.faces ? 1 : 0) - s.uiDaily) * uiK;
      s.uiCore += ((s.inCore && s.faces ? 1 : 0) - s.uiCore) * uiK;
      s.uiMine += ((s.mineTo ? 1 : 0) - s.uiMine) * uiK;

      if (s.pullOut) {
        s.pullOut = false;
        s.zoomTarget = 1;
      }
      // the cover has turned into the tile: swap in the real one, right where
      // the cover is (same middle, same size), and let the camera pull out
      if (s.handoff && s.t >= s.handoff.at) {
        const h = s.handoff;
        s.handoff = null;
        const k = s.lens;
        const r = R.current;
        const te = k !== null ? els.current.get(k) : undefined;
        const a = h.el?.getBoundingClientRect();
        const lay = r.globeLayer?.getBoundingClientRect();
        let u: null | { l: number; t: number; r: number; b: number } = null;
        for (const f of te?.facets ?? []) {
          if (!f) continue;
          const q = f.getBoundingClientRect();
          u = u ? { l: Math.min(u.l, q.left), t: Math.min(u.t, q.top), r: Math.max(u.r, q.right), b: Math.max(u.b, q.bottom) } : { l: q.left, t: q.top, r: q.right, b: q.bottom };
        }
        const { zFeat, L: Lh, Rb } = live.current;
        if (a && u && lay && a.width > 0 && u.r > u.l && s.zoom > 1.05) {
          // the tile's size on screen goes as z·P/(P − z·Rb) with the camera's
          // zoom z: zoom so it's exactly the cover's size (scaling the layer
          // instead made the phone draw the tile coarse)
          const k = a.width / (u.r - u.l);
          const q = (k * s.zoom) / (PERSPECTIVE - s.zoom * Rb);
          const z1 = Math.max(1.05, (q * PERSPECTIVE) / (1 + q * Rb));
          const kk = (z1 / (PERSPECTIVE - z1 * Rb)) / (s.zoom / (PERSPECTIVE - s.zoom * Rb));
          s.zoom = z1;
          // ...which moves it towards the middle by the same amount
          const ox = lay.left + Lh.cx,
            oy = lay.top + Lh.cy;
          const cx = ox + ((u.l + u.r) / 2 - ox) * kk,
            cy = oy + ((u.t + u.b) / 2 - oy) * kk;
          s.off = {
            x: a.left + a.width / 2 - cx,
            y: a.top + a.height / 2 - cy,
            p0: clamp01((z1 - 1) / (zFeat - 1)),
            z1,
            ax: a.left + a.width / 2,
            ay: a.top + a.height / 2,
            ox,
            oy,
            sc: a.width / Math.max(1, h.el!.offsetWidth),
            el: h.el!,
          };
        } else if (r.featCard) put(r.featCard, "visibility", "hidden");
        s.featOpen = false;
        // the camera starts pulling out next frame: this one shows the tile
        // exactly where it was measured, right where the cover was
        s.pullOut = true;
        setFlipped(false);
        if (k !== null) setTimeout(() => sim.current.dip(k), 200);
      }
      if (s.featOn) {
        const goal = s.featOpen ? 1 : 0;
        const nf = s.fp + (goal - s.fp) * ease(0.12, dt);
        s.fp = Math.abs(goal - nf) < 0.01 ? goal : nf;
        if (!s.featOpen && s.fp === 0) {
          s.featOn = false;
          setFeat(null);
          afterFeat.current?.();
          afterFeat.current = null;
        }
      }
      // A friend's new song lands in the middle of the globe, so hold the
      // queue while that isn't on screen (a song or a core open, zoomed in,
      // adding your own song, or yours still dropping in) and let them fall
      // once you're back.
      if (s.drops.size && (s.lens !== null || s.featOn || s.coreOn || s.pendingCore || s.launch !== null || live.current.composing || s.zoom > 1.15)) {
        for (const [k, d] of s.drops) if (!s.dropPlaced.has(k)) s.drops.set(k, d + dt);
        s.dropNext += dt;
      }
      if (s.launch !== null) {
        s.launch += dt / 1.25;
        if (s.launch >= 1) {
          s.launch = null;
          s.myLanded = true;
          s.myLock = s.t;
          sim.current.splash(ME, live.current.keys);
          setLanded(true);
          setLaunching(false);
        }
      }

      // the Play circle's whirl (playRandom): round and round, landing on its song
      if (s.spin) {
        const sp = s.spin,
          p = Math.min(1, (performance.now() - sp.t0) / sp.dur),
          e = SPINS[sp.kind].ease(p);
        s.yaw = sp.y0 + (sp.y1 - sp.y0) * e;
        s.pitch = sp.p0 + (sp.p1 - sp.p0) * Math.min(1, e) + (SPINS[sp.kind].tumble ? -0.35 * Math.sin(Math.PI * p) : 0);
        s.vel = 0;
        if (p >= 1) {
          s.spin = null;
          sp.done();
        }
      }
      // a song open: the camera stays on it while the Globe turns, so when the
      // card's let go its tile is right there under the cover, upright
      if (s.featOn && s.featOpen && s.lens !== null && !s.swing && !s.drag) s.target = aim(sim.current.pos(s.lens), s.yaw, true);
      const t = s.target;
      if (!s.drag && t) {
        const dy = t.yaw - s.yaw,
          dp = wrapPi(t.pitch - s.pitch);
        if (Math.abs(dy) + Math.abs(dp) > 0.001) {
          const f = ease(s.pendingCore ? 0.04 : 0.1, dt); // rising over a core: unhurried
          s.yaw += dy * f;
          s.pitch += dp * f;
        } else if (s.featFly === null && s.launch === null) {
          s.target = null; // arrived: let the spin carry on
          s.swing = false;
        }
      } else if (!s.drag && !s.pinch) {
        s.vel += ((0.14 * dt) / Math.sqrt(Math.max(1, s.zoom)) - s.vel) * ease(0.05, dt);
        s.yaw += s.vel * (Math.cos(s.pitch) < 0 ? -1 : 1);
        s.pitch += s.pvel;
        s.pvel *= Math.exp(-dt * 2.5);
      }
      // the globe turns freely all the way over; keep the angle in one lap
      if (!s.drag) s.pitch = wrapPi(s.pitch);
      if (s.zoomTarget !== null) {
        const dz = s.zoomTarget - s.zoom;
        // the core's sheet starts rising while the camera settles, not after
        if (s.pendingCore && Math.abs(dz) < 0.9) {
          s.pendingCore = false;
          s.coreOn = true;
          setCoreOpen(true);
        }
        // into a core: rise over the top first, then drop down into it
        const rising = s.pendingCore && Math.abs(wrapPi(CORE_PITCH - s.pitch)) > 0.3;
        if (s.dive && s.dive.to !== s.zoomTarget) s.dive = null;
        if (!rising && !s.dive && s.pendingCore) s.dive = { from: s.zoom, to: s.zoomTarget, t: 0, dur: 1.9 };
        if (rising) s.zoom += (1.25 - s.zoom) * ease(0.07, dt);
        else if (s.dive && s.dive.t < s.dive.dur) {
          // one smooth dive, even in feel all the way: the core grows into the view
          const d = s.dive;
          d.t += dt;
          const u = clamp01(d.t / d.dur),
            k = u * u * (3 - 2 * u);
          s.zoom = Math.exp(Math.log(d.from) + (Math.log(d.to) - Math.log(d.from)) * k);
        } else if (!s.dive && Math.abs(dz) > 0.01) s.zoom += dz * ease(0.07, dt);
        else {
          s.dive = null;
          s.zoom = s.zoomTarget;
          s.zoomTarget = null;
          if (s.featFly !== null) {
            s.featOn = true;
            s.featOpen = true;
            setFeat(s.featFly);
            s.featFly = null;
          }
        }
      }
      if (s.lens !== null && !s.featOn && s.featFly === null && s.zoomTarget === null && s.zoom < 1.03) s.lens = null;
      if (s.gather > s.t && s.featFly === null) {
        // the spot on the globe facing you, in the globe's own frame
        const f = camInv([0, 0, 1], { yaw: s.yaw, pitch: s.pitch, roll: 0 });
        const fr = live.current.friends;
        const posted = keys.filter((k) => (k === ME ? s.myLanded : !!fr[k]?.post));
        sim.current.pull(posted, [f[0], -f[1], f[2]], dt);
      } else if (s.featFly === null && s.lens === null && !s.coreOn) {
        // the stream holds the playing song at the front while the rest spin,
        // a little below the core so you can see it reach out
        // a drag carries it along with everything else; let go and it's
        // slowly drawn back
        const b = live.current.beam;
        if (b && !b.paused && !s.drag) {
          const f = camInv([0, 0.42, 0.91], { yaw: s.yaw, pitch: s.pitch, roll: 0 });
          const back = clamp01((s.t - s.freed - 0.3) / 1.5);
          sim.current.pull([b.k], [f[0], -f[1], f[2]], dt, 0.15 + 0.75 * back * back);
        }
      }
      // a spot still waiting for a song shrinks to a third, and grows to
      // full size once the song arrives
      const fr = live.current.friends;
      const grown = 1 - Math.exp(-dt * 6);
      for (const k of keys) {
        const goal = !s.faces && (k === ME ? !s.myLanded : !fr[k]?.post) ? WAIT_SIZE : 1;
        const now = s.size.get(k) ?? goal;
        s.size.set(k, now + (goal - now) * grown);
      }
      sim.current.step(keys, half, Rb, s.featFly !== null ? 0 : dt, (k) => s.size.get(k) ?? 1);
      sim.current.water(keys, Math.min(dt, 0.1));
      draw(s, R.current, els.current, sim.current, live.current);
      drawSignalStream(s, R.current.beam, sim.current, live.current, wx.current.weather, dt);
      drawSignalCore(s, R.current.sigCore, live.current, wx.current.weather);
      drawRipples(s, R.current.ripples, sim.current, live.current);
      const w = wx.current,
        el = R.current;
      if (!w.scene && !w.failed && el.wxSky && el.wxBack && el.wxFront)
        try {
          w.scene = new Scene(el.wxSky, el.wxBack, el.wxFront, el.wxFlash, weatherOverride() !== null || seasonOverride() !== null, inkMode());
        } catch {
          w.failed = true; // no WebGL here: the globe just goes without
        }
      if (w.scene) {
        const { L: Lw } = live.current;
        const hide = s.lens !== null || s.featOn;
        s.wxShow += ((hide ? 0 : clamp01(1 - (s.zoom - 1) * 2.5)) - s.wxShow) * ease(0.1, dt);
        if (now - w.seasonAt > 60_000) {
          w.season = seasonOverride() ?? seasonAt(new Date(), s.geo.lat);
          w.seasonAt = now;
        }
        const d = clockNow();
        const show = s.wxShow < 0.02 ? 0 : s.wxShow;
        w.scene.step(dt, w.weather, {
          zoom: s.zoom,
          show,
          off: !!setting.current.doodle?.on,
          w: Lw.w,
          h: Lw.h,
          cx: Lw.cx,
          cy: Lw.cy,
          R: Rb + 2,
          floorY: 216 * Lw.s,
          dk: s.dk,
          day: s.sun.day,
          warm: s.sky?.warm ?? 0,
          warmC: s.sky?.warmC ?? [1, 1, 1],
          L: s.sun.L,
          yaw: s.yaw,
          cam: s.cam,
          season: w.season,
          hour: d.getHours() + d.getMinutes() / 60,
          temp: tempOverride() ?? w.weather?.temp ?? null,
        });
        // the doodle world draws its own sky and weather
        const dood = setting.current.doodle?.on ? "0" : show.toFixed(3);
        if (el.wxSky) put(el.wxSky, "opacity", setting.current.doodle?.on ? "0" : "");
        if (el.wxBack) el.wxBack.style.opacity = dood;
        if (el.wxFront) el.wxFront.style.opacity = dood;
        s.look = w.scene.look;
      }
      // the place you're in, behind it all
      const st = setting.current;
      // the doodle world (doodle.ts), drawn over the plain sky; the older
      // drawn panoramas only where WebGL2 is missing
      if (!st.doodle && !st.noDoodle && el.doodle)
        try {
          st.doodle = new Doodle(el.doodle);
        } catch {
          st.noDoodle = true;
        }
      if (st.doodle) {
        st.doodle.set(s.haunt ? null : st.kind);
        const { L: Lw } = live.current;
        // the scene stays behind a song you fly to and its card (fading it
        // there only uncovered the old plain sky, a dark mess at night), and
        // behind the core, which swipes in over the same place
        const song = s.lens !== null || s.featOn || s.coreOn;
        s.setShow += ((song ? 1 : clamp01(1 - (s.zoom - 1) * 2.5)) - s.setShow) * ease(0.1, dt);
        st.doodle.step(dt, w.weather, {
          // under the opening paper it isn't drawn (the paper hides it, but
          // the phone would still paint it every frame), and while the songs
          // fly in it doesn't start building a scene (a long stall)
          cover: covered === "wait" || covered === "play",
          hold: covered === "play",
          pan: s.bgPan,
          show: s.setShow,
          w: Lw.w,
          h: Lw.h,
          el: s.sun.el,
          az: s.sun.az,
          lat: s.geo.lat,
          lon: s.geo.lon,
          date: clockNow(),
        });
      }
      // the opening paper waits until the backdrop is built (Launch.tsx), or
      // until it's clear there's none yet to wait for
      if (el.root?.hasAttribute("data-launch-wait")) {
        const ready = st.noDoodle || (st.known && (!st.doodle || st.doodle.settled));
        if (ready || now - born > LAUNCH_WAIT) el.root.removeAttribute("data-launch-wait");
      }
      if (!st.scene && st.noDoodle && el.setStill && el.setLive)
        try {
          st.scene = new SettingScene(el.setStill, el.setLive);
        } catch {}
      if (st.scene) {
        st.scene.set(s.haunt ? null : st.kind);
        const { L: Lw } = live.current;
        const hide = s.lens !== null || s.featOn;
        s.setShow += ((hide ? 0 : clamp01(1 - (s.zoom - 1) * 2.5)) - s.setShow) * ease(0.1, dt);
        const d = clockNow();
        st.scene.step(dt, w.weather, {
          show: s.setShow,
          w: Lw.w,
          h: Lw.h,
          cx: Lw.cx,
          cy: Lw.cy,
          R: Lw.R,
          dk: s.dk,
          day: s.sun.day,
          warm: s.sky?.warm ?? 0,
          warmC: s.sky?.warmC ?? [1, 1, 1],
          el: s.sun.el,
          az: s.sun.az,
          season: w.scene ? w.season : (seasonOverride() ?? seasonAt(d, s.geo.lat)),
          hour: d.getHours() + d.getMinutes() / 60,
          temp: tempOverride() ?? w.weather?.temp ?? null,
          yaw: s.yaw,
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const w = wx.current;
    const st = setting.current;
    return () => {
      cancelAnimationFrame(raf);
      w.scene = null;
      st.scene = null;
    };
  }, []);

  // -------------------------------------------------------------------------
  // Dragging the globe
  // -------------------------------------------------------------------------

  // Press and hold a picture on a globe of people: it comes up big with their
  // name and bio, and goes back when you let go, without going anywhere.
  const pressAt = useRef<number | null>(null);
  const [peek, setPeek] = useState<{ p: Profile; from: DOMRect } | null>(null);
  const [peekGo, setPeekGo] = useState(false);
  const whoAt = useRef<(k: number) => Profile | undefined>(() => undefined);
  useEffect(() => {
    whoAt.current = (k) => (k === ME ? (coreWho ?? meNow) : coreWho ? theirPeople?.list[k] : friends[k]);
  });
  const press = useCallback((k: number, el: HTMLElement) => {
    if (!m.current.faces) return;
    if (pressAt.current !== null) clearTimeout(pressAt.current);
    peeked.current = false;
    pressAt.current = window.setTimeout(() => {
      pressAt.current = null;
      const s = m.current;
      if (s.moved || !s.faces || s.pointers.size !== 1) return;
      const p = whoAt.current(k);
      if (!p) return;
      peeked.current = true;
      s.drag = null; // the globe stays put while you look
      s.vel = 0;
      setPeekGo(false);
      setPeek({ p, from: el.getBoundingClientRect() });
      navigator.vibrate?.(8);
      const letGo = () => {
        window.removeEventListener("pointerup", letGo);
        window.removeEventListener("pointercancel", letGo);
        setPeekGo(true);
        // the click that ends the hold comes after this; then taps work again
        setTimeout(() => (peeked.current = false), 350);
      };
      window.addEventListener("pointerup", letGo);
      window.addEventListener("pointercancel", letGo);
    }, 380);
  }, []);
  const unpress = () => {
    if (pressAt.current !== null) clearTimeout(pressAt.current);
    pressAt.current = null;
  };

  const onDown = (e: React.PointerEvent) => {
    const s = m.current;
    s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (s.pinch || s.pointers.size > 1) {
      s.drag = null;
      return;
    }
    s.drag = {
      x: e.clientX,
      y: e.clientY,
      lx: e.clientX,
      ly: e.clientY,
      yaw: s.yaw,
      pitch: s.pitch,
      side: Math.cos(s.pitch) < 0 ? -1 : 1,
    };
    s.pvel = 0;
    s.moved = false;
    s.gather = 0;
    if (s.featFly !== null) {
      s.featFly = null;
      s.zoomTarget = 1;
    }
    if (s.target) {
      s.vel = 0;
      s.target = null;
      setFocus(null);
    }
  };
  const onMove = (e: React.PointerEvent) => {
    const s = m.current;
    if (!s.pointers.has(e.pointerId)) return;
    s.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (s.pinch) return;
    const d = s.drag;
    if (!d) return;
    const dx = e.clientX - d.x,
      dy = e.clientY - d.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      s.moved = true;
      unpress();
    }
    // sideways spins it on its axis, up and down tumbles it, all the way over
    s.vel = Math.max(-0.08, Math.min(0.08, (e.clientX - d.lx) * 0.01));
    s.pvel = Math.max(-0.08, Math.min(0.08, -(e.clientY - d.ly) * 0.01));
    d.lx = e.clientX;
    d.ly = e.clientY;
    s.yaw = d.yaw + dx * 0.01 * d.side;
    s.pitch = d.pitch - dy * 0.01;
  };
  const onUp = (e: React.PointerEvent) => {
    const s = m.current;
    unpress();
    s.pointers.delete(e.pointerId);
    if (!s.pointers.size) {
      if (s.drag) s.freed = s.t;
      s.drag = null;
    }
  };


  // -------------------------------------------------------------------------
  // Posting, redo, following
  // -------------------------------------------------------------------------

  const onPosted = (post: Post) => {
    const s = m.current;
    setCompose(false);
    setMyPost(post);
    setMySongs((list) => [post, ...list.filter((p) => p.id !== post.id)]);
    s.vel = 0;
    s.launch = 0;
    s.target = aim(sim.current.pos(ME), s.yaw);
    setFocus(null);
    setLaunching(true);
  };

  // Your one redo a day, from your song's card: the song's taken back while
  // the cover is sucked away, then the card goes and the paste sheet
  // comes up for another song.
  const canRedo = !redoUsed && !launching && !!myPost && myPost.day === todayIn(me.timezone);
  const onRedo = async (post: Post) => {
    const r = await api.deleteTodayPost(post.id);
    return r?.error;
  };
  // A photo on today's song after it's posted (or a new one, or none): the
  // song stays, so it doesn't use the redo.
  const canPhoto = !!api.setPostPhoto && !launching && !!myPost && myPost.day === todayIn(me.timezone);
  const onPhoto = async (post: Post, file: File | null) => {
    let url: string | null = null;
    if (file) {
      const up = await api.uploadPhoto(me.id, await shrinkPhoto(file));
      if (!up.url) return "Couldn't upload the photo. Try again.";
      url = up.url;
    }
    const r = await api.setPostPhoto!(post.id, url);
    if (r.error) return r.error;
    const next = { ...post, photo_url: url };
    setMyPost((p) => (p?.id === post.id ? next : p));
    setMySongs((list) => list.map((p) => (p.id === post.id ? next : p)));
  };
  const redoneThen = (post: Post) => () => {
    m.current.myLanded = false;
    m.current.myLock = null;
    setLanded(false);
    setMyPost(null);
    setMySongs((list) => list.filter((p) => p.id !== post.id));
    closePanel();
    setCompose(true);
  };
  const onRedone = (post: Post) => {
    setRedoUsed(true);
    afterFeat.current = redoneThen(post);
    closeFeat();
  };
  // the same from the card that grew out of your tile under a globe
  const onRedoneLoose = (post: Post) => {
    setRedoUsed(true);
    setLoose(null);
    redoneThen(post)();
  };

  const onFollowed = (f: Friend) => {
    const s = m.current;
    const k = friends.length;
    const list = [...friends, f];
    s.born.set(k, s.t);
    setFriends(list);
    // the Globe turns to their tile, if they get one (onGlobe.ts)
    if (dailyKeys(list).includes(k)) {
      s.vel = 0;
      s.target = aim(sim.current.pos(k), s.yaw);
      setFocus(k);
    }
    closePanel();
  };

  const onAddBack = async (p: AddedMe) => {
    const r = await api.follow(p.id);
    if (!r.friend) return r.error ?? "Couldn't add them back. Try again.";
    setAddedMe((list) => list.filter((x) => x.id !== p.id));
    onFollowed(r.friend);
    return null;
  };

  // Every couple of minutes, and whenever you come back to the app, check for
  // new songs and people, so the My friends count stays current.
  useEffect(() => {
    const news = api.news;
    if (!news) return;
    let last = Date.now();
    const check = () => {
      if (document.hidden) return;
      last = Date.now();
      news().then((n) => {
        if (!n) return;
        const byUser = new Map((n.posts ?? []).map((p) => [p.user_id, p]));
        setFriends((list) =>
          list.map((f) => {
            // a song from their today that's gone from the list was taken back
            // with a redo; yesterday's stays until the app reloads, as before
            const post = byUser.get(f.id) ?? (n.posts !== null && f.post?.day === todayIn(f.timezone) ? null : f.post);
            // a first song today adds today to their streak, and taking it back takes today off again
            const streak =
              f.streak === undefined ? f.streak : post && !f.post ? f.streak + 1 : !post && f.post ? Math.max(0, f.streak - 1) : f.streak;
            return { ...f, post, streak, followed_back_at: n.backAt[f.id] ?? f.followed_back_at, follows_me: f.follows_me || Boolean(n.backAt[f.id]) };
          }),
        );
        setAddedMe(n.addedMe);
        setActivity(n.activity);
      }).catch(() => {}); // offline for a moment: try again next time
    };
    const t = setInterval(check, 120_000);
    const back = () => !document.hidden && Date.now() - last > 30_000 && check();
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(t);
      document.removeEventListener("visibilitychange", back);
    };
  }, [api]);

  // Hide someone's songs from your globe (their tile leaves once the song
  // view has closed), or bring them back.
  const setHidden = async (f: Friend, hide: boolean) => {
    const r = await api.hideSongs(f.id, hide);
    if (r.error) return r.error;
    const k = friends.findIndex((x) => x.id === f.id);
    const apply = () => setFriends((list) => list.map((x) => (x.id === f.id ? { ...x, hidden: hide } : x)));
    if (hide && m.current.featOn) {
      afterFeat.current = apply;
      closeFeat();
    } else {
      if (!hide) m.current.born.set(k, m.current.t);
      apply();
    }
    return null;
  };

  // My Globe: it and its Friends tab count who added you or liked your song
  const openMyCore = () => openCore(null);

  const openTab = (name: PanelName) => {
    if (panel === name && panelOn) return closePanel();
    showTab(name);
  };
  const showTab = (name: PanelName) => {
    setChatOn(false);
    setBoardOn(false);
    if (name === "friends") {
      setSongsSeenBefore(songsSeenAt);
      songsSeenStore.set(new Date().toISOString());
    }
    setPanel(name);
    setPanelOn(true);
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  const tiles = useMemo<TileInfo[]>(
    () =>
      keys.map((k) => {
        if (coreOpen) {
          // someone's globe: the people on it, its owner as your own spot
          const p = k === ME ? (coreWho ?? meNow) : coreWho ? theirPeople?.list[k] : friends[k];
          if (!p) return { k, wait: true, art: "", label: "" };
          const gold = leaderIds.includes(p.id),
            allGold = allLeaderIds.includes(p.id),
            flame = (coreWho ? (theirFlame?.id === coreWho.id ? theirFlame.ids : []) : flameIds).includes(p.id);
          return { k, wait: false, gold, allGold, flame, art: faceArt(p.avatar_url ?? null, p.display_name, p.id), label: `${p.display_name}${leadSay(gold, allGold)}${flame ? STREAK_SAY : ""}. Open their globe` };
        }
        if (k === ME) {
          const wait = !landed || !myPost;
          const gold = !wait && !myPost?.repeat && leaderIds.includes(me.id);
          const allGold = !wait && !myPost?.repeat && allLeaderIds.includes(me.id);
          const flame = !wait && !myPost?.repeat && flameIds.includes(me.id);
          return {
            k,
            wait,
            gold,
            allGold,
            flame,
            dunce: !wait && !!myPost?.repeat,
            lols: myPost ? (lolMap[myPost.id]?.n ?? 0) : 0,
            art: myPost ? coverBackground(myPost.artwork_url, myPost.title) : "",
            label: wait ? "Your spot. Add today's song" : `Your song, ${myPost!.title}${myPost!.repeat ? ", a repeat" : ""}. Open${leadSay(gold, allGold)}${flame ? STREAK_SAY : ""}`,
          };
        }
        const f = friends[k];
        const gold = !!f.post && !f.post.repeat && leaderIds.includes(f.id);
        const allGold = !!f.post && !f.post.repeat && allLeaderIds.includes(f.id);
        const flame = !!f.post && !f.post.repeat && flameIds.includes(f.id);
        return {
          k,
          wait: !f.post,
          gold,
          allGold,
          flame,
          dunce: !!f.post?.repeat,
          lols: f.post ? (lolMap[f.post.id]?.n ?? 0) : 0,
          burst: f.post ? (lolBurst[f.post.id] ?? 0) : 0,
          art: f.post ? coverBackground(f.post.artwork_url, f.post.title) : "",
          label: f.post ? `${f.display_name}, ${f.post.title}${f.post.repeat ? ", a repeat" : ""}. Open${leadSay(gold, allGold)}${flame ? STREAK_SAY : ""}` : `${f.display_name} hasn't posted yet`,
        };
      }),
    [keys, friends, myPost, landed, coreOpen, coreWho, theirPeople, meNow, leaderIds, allLeaderIds, flameIds, theirFlame, me.id, lolMap, lolBurst],
  );

  const featPost = feat === null ? null : feat === ME ? myPost : friends[feat]?.post ?? null;
  const featWho = feat === ME ? "You" : feat !== null ? friends[feat]?.display_name ?? "" : "";
  const featTz = feat === ME ? me.timezone : feat !== null ? friends[feat]?.timezone ?? "UTC" : "UTC";
  const posted = landed && !!myPost;
  // The crown reminder (CrownCall.tsx): today's songs on your globe you could
  // crown, the pill under the clock while you haven't, and the picker it and
  // the 7 PM push open.
  const crownable = friends.some((f) => f.post && !f.post.repeat && !f.hidden && f.id !== me.id);
  const hourNow = useLocalHour(me.timezone);
  const crownDue = posted && !myPick && !!api.ranks && crownable;
  // the crown circle beside recenter, with its "!", until you've crowned a song;
  // tapped, it opens the crown reminder's big square (CrownCall.tsx)
  const nudgeOn = crownDue && !launching && !coreOpen && feat === null;
  // Before you've posted the crown still shows (Derek, 2026-12-15: people
  // kept asking why they couldn't crown), with no "!", and a tap says to post
  // your TopTrack first.
  const crownLock = !myPost && !myPick && !!api.ranks;
  const lockOn = crownLock && !launching && !coreOpen && feat === null;
  const lockedCrown = (el: HTMLElement) => setCrownLocked({ from: () => (el.isConnected ? el.getBoundingClientRect() : null) });
  const [crownAsk, setCrownAsk] = useState(false); // the push asked for the picker
  useEffect(() => {
    const on = () => setCrownAsk(true);
    if (takeCrownAsk()) queueMicrotask(on);
    // a tapped push: the iPhone app sends the event (lib/native.ts), the
    // browser's service worker a message (public/sw.js)
    const fromSw = (e: MessageEvent) => {
      const d = e.data as { type?: string; url?: string } | null;
      if (d?.type === "tt-open" && d.url?.includes("crown=1")) on();
    };
    window.addEventListener(CROWN_EVENT, on);
    navigator.serviceWorker?.addEventListener("message", fromSw);
    return () => {
      window.removeEventListener(CROWN_EVENT, on);
      navigator.serviceWorker?.removeEventListener("message", fromSw);
    };
  }, []);
  // "… added you" push: opens My Globe on Friends > Add, where they wait
  // with Add back. Opened from the push the app loads /?friends=add; tapped
  // while the app is open it comes in as an event (lib/native.ts, sw.js).
  const [friendsAsk, setFriendsAsk] = useState(false);
  useEffect(() => {
    const on = () => setFriendsAsk(true);
    const q = new URLSearchParams(window.location.search);
    if (q.get("friends") === "add") {
      q.delete("friends");
      const rest = q.toString();
      window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
      queueMicrotask(on);
    }
    const fromSw = (e: MessageEvent) => {
      const d = e.data as { type?: string; url?: string } | null;
      if (d?.type === "tt-open" && d.url?.includes("friends=add")) on();
    };
    window.addEventListener(FRIENDS_EVENT, on);
    navigator.serviceWorker?.addEventListener("message", fromSw);
    return () => {
      window.removeEventListener(FRIENDS_EVENT, on);
      navigator.serviceWorker?.removeEventListener("message", fromSw);
    };
  }, []);
  useEffect(() => {
    if (!friendsAsk || launching) return;
    queueMicrotask(() => {
      setFriendsAsk(false);
      setFriendsFirst(true);
      void openCore(null);
    });
  }, [friendsAsk, launching, openCore]);
  // a note push ("… left a note on …"): opens that song with its notes up
  // on the cover. Opened from the push the app loads /?song=<id>&notes=1; a
  // browser tab that's already open gets the service worker's message. Only
  // today's songs on the daily Globe can open; anything else just shows it.
  const [songAsk, setSongAsk] = useState<string | null>(null);
  const [notesFor, setNotesFor] = useState<string | null>(null);
  useEffect(() => {
    const idOf = (url: string) => {
      const q = new URLSearchParams(url.split("?")[1] ?? "");
      return q.get("notes") === "1" ? q.get("song") : null;
    };
    const q = new URLSearchParams(window.location.search);
    const first = idOf(window.location.search);
    if (q.has("song")) {
      q.delete("song");
      q.delete("notes");
      const rest = q.toString();
      window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
    }
    if (first) queueMicrotask(() => setSongAsk(first));
    const fromSw = (e: MessageEvent) => {
      const d = e.data as { type?: string; url?: string } | null;
      const id = d?.type === "tt-open" && d.url ? idOf(d.url) : null;
      if (id) setSongAsk(id);
    };
    navigator.serviceWorker?.addEventListener("message", fromSw);
    return () => navigator.serviceWorker?.removeEventListener("message", fromSw);
  }, []);
  const openSong = useRef<(id: string) => boolean>(() => false);
  useEffect(() => {
    openSong.current = (id) => {
      const s = m.current;
      if (s.featOn || s.coreOn || loose) return false;
      if (myPost?.id === id) {
        if (!landed) return false;
        openMine();
        return true;
      }
      const k = friends.findIndex((f, i) => f.post?.id === id && !f.hidden && onDaily.has(i));
      if (k < 0) return false;
      pick(k, false);
      return true;
    };
  });
  useEffect(() => {
    if (!songAsk || launching) return;
    // a moment for the Globe to settle after opening
    const t = setTimeout(() => {
      setSongAsk(null);
      if (openSong.current(songAsk)) setNotesFor(songAsk);
    }, 600);
    return () => clearTimeout(t);
  }, [songAsk, launching]);
  if (crownAsk && !launching && hourNow !== null) {
    setCrownAsk(false);
    if (crownDue) setCrownOn(true);
    else if (crownLock) setCrownLocked({ from: () => null });
  }
  if (crownOn && !crownDue) setCrownOn(false);
  const shuffleSongs = useMemo(
    () => [...friends.flatMap((f) => (f.post && !f.hidden ? [f.post] : [])), ...(myPost && landed ? [myPost] : [])],
    [friends, myPost, landed],
  );
  // the Globe turns to whichever song shuffle is playing
  const shuffleK = !shuffleNow
    ? null
    : shuffleNow.id === myPost?.id
      ? ME
      : friends.findIndex((f, i) => onDaily.has(i) && f.post?.id === shuffleNow.id);
  useEffect(() => {
    const s = m.current;
    if (shuffleK === null || shuffleK < 0 || s.featOn || s.coreOn || s.lens !== null) return;
    s.vel = 0;
    s.target = aim(sim.current.pos(shuffleK), s.yaw);
    setFocus(shuffleK);
  }, [shuffleK]);
  // the now-playing pill names whoever put the song on your globe, and tapped,
  // flies you to its tile
  const shuffleWho = useMemo(() => {
    const kOf = (p: Post) => (p.id === myPost?.id ? ME : friends.findIndex((f) => !f.hidden && f.post?.id === p.id));
    return {
      name: (p: Post) => {
        const k = kOf(p);
        return k === ME ? "You" : k >= 0 ? friends[k].display_name : null;
      },
      photo: (p: Post) => {
        const k = kOf(p);
        return k === ME ? (myAvatar ?? me.avatar_url ?? null) : k >= 0 ? (friends[k].avatar_url ?? null) : null;
      },
      open: (p: Post) => {
        const k = kOf(p);
        if (k === -1 || (k !== ME && !onDaily.has(k)) || m.current.featOn || m.current.coreOn) return;
        pick(k, false);
      },
    };
  }, [friends, myPost, pick, onDaily, myAvatar, me.avatar_url]);
  // which player grows out of Play (trying looks: ?player=pill|card|tap)
  // Play: the globe spins fast for a moment, then flies in to a random song
  // and opens its card, already playing. The sound starts on the tap itself
  // (phones only let sound start from a touch).
  const playing = useRef(false);
  // play one song's sample; when it ends, carry on with another from the globe
  // (the globe turns to each), unless its card is open
  const listen = (post: Post) =>
    pv.play(`song-${post.id}`, post.preview_url ?? `/api/sample?post=${post.id}&audio=1`, () => {
      const n = m.current;
      if (n.featOn || n.coreOn) return pv.stop();
      listenNext(post.id);
    }, post);
  const listenNext = (not: string) => {
    const pool = shuffleSongs.filter((p) => p.id !== not);
    const post = anyOf(pool);
    if (post) listen(post);
    else pv.stop();
  };
  const playRandom = () => {
    const s = m.current;
    if (playing.current || s.featOn || s.coreOn || s.lens !== null || launching) return;
    const theirs = daily.filter((i) => friends[i].post && !friends[i].hidden);
    const order = theirs.length ? theirs : myPost && landed ? [ME] : [];
    if (!order.length) return;
    const k = order[Math.floor(Math.random() * order.length)];
    const post = k === ME ? myPost : friends[k]?.post;
    if (!post) return;
    listen(post);
    warmCard(post);
    setFocus(null);
    s.target = null;
    s.pvel = 0;
    s.vel = 0;
    playing.current = true;
    // whirl round a full turn or more, ending with its song front and centre
    const kind: SpinKind = (process.env.NODE_ENV !== "production" && (new URLSearchParams(location.search).get("spin") as SpinKind)) || SPIN;
    const sp = SPINS[kind] ?? SPINS[SPIN];
    const to = aim(sim.current.pos(k), s.yaw);
    let d = to.yaw - s.yaw;
    d -= (2 * Math.PI) * Math.floor(d / (2 * Math.PI)); // 0..2π ahead, the way it already turns
    s.spin = {
      t0: performance.now(),
      dur: sp.dur,
      y0: s.yaw,
      y1: s.yaw + d + (2 * Math.PI) * sp.turns,
      p0: s.pitch,
      p1: s.pitch + wrapPi(to.pitch - s.pitch),
      kind,
      done: () => {
        playing.current = false;
        const n = m.current;
        if (n.featOn || n.coreOn) return;
        n.moved = false;
        pick(k, false);
      },
    };
  };
  // the title follows how dark the top of the sky is (sky.ts): the weather's
  // sky when there's one, and dark lettering once a fair day clouds over
  const wxSky = weatherSky(weather, darkOn ? 1 : 0, warm);
  const inkLight =
    wxSky && wxSky.opacity > 0.5 ? wxSky.light : skyLight && (darkOn || !weather || weather.kind === "clear" || weather.cloud < 0.6);
  const ink = inkLight ? "#EEF3F8" : "#0D2A3F";
  const muted = inkLight ? "#C2D0DE" : "#3E5566";
  const tabTop = Math.max(100, L.cy - 240);
  const panelW = Math.min(296, L.w - 58);
  // The star field turns with the globe, so it covers the screen's diagonal.
  const starBox = Math.ceil(Math.hypot(L.w, L.h) / 100) * 100 + 100;
  const stars = useMemo(() => {
    const k = (starBox / 1000) ** 2;
    return {
      a: starField(Math.round(320 * k), 7, 0.4, 0.9, starBox),
      b: starField(Math.round(60 * k), 99, 0.3, 1, starBox),
    };
  }, [starBox]);
  const activeTab = (name: PanelName) =>
    panel === name && panelOn
      ? { background: "#FFFFFF", boxShadow: "inset 3px 0 0 #D7262B, 0 8px 30px -14px rgba(13,42,63,0.3)" }
      : {};

  return (
    <div
      ref={(el) => void (R.current.root = el)}
      data-launch-wait=""
      className="fixed inset-0 select-none overflow-hidden bg-white text-card-ink"
      style={{ opacity: size ? 1 : 0, transition: "opacity .4s" }}
    >
      {/* on Halloween the buttons and badges take the look's colour */}
      {hw && <style>{`.bg-accent{background-color:${hw.accent}!important}.text-accent{color:${hw.accent}!important}`}</style>}

      <div
        ref={(el) => void (R.current.chrome[0] = el)}
        className="pointer-events-none absolute inset-x-0 top-[max(26px,env(safe-area-inset-top))] z-[5] flex flex-col items-center gap-[3px]"
      >
        <h1
          className="display text-[26px] leading-[1.1] transition-colors duration-500"
          style={hw ? { color: hw.title, fontFamily: hw.titleFont, textShadow: hw.titleGlow, fontWeight: 400, letterSpacing: "0.02em", fontSize: hw.titleSize } : { color: ink }}
        >
          {hw ? (
            "TopTrack"
          ) : (
            <>
              <Wordmark size={31} />
            </>
          )}
        </h1>
        <Clock color={muted} />
        {shuffleSongs.length > 0 && <SongCount n={shuffleSongs.length} color={muted} />}
      </div>

      {/* the stage */}
      <div
        ref={(el) => void (R.current.stage = el)}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onPointerLeave={onUp}
        className="absolute inset-0 cursor-grab touch-none overflow-hidden"
      >
        {/* everything in 3D shares one perspective */}
        <div
          className="absolute inset-0 origin-top-left"
          style={{ perspective: PERSPECTIVE, perspectiveOrigin: `${L.cx}px ${L.cy}px` }}
        >
        <div
          ref={(el) => void (R.current.day = el)}
          className="pointer-events-none absolute inset-0"
          style={{ background: "linear-gradient(180deg, #CCE3F6 0%, #E4F0FA 40%, #F6FAFD 75%, #FFFFFF 100%)" }}
        />
        <div
          ref={(el) => void (R.current.space = el)}
          className="pointer-events-none absolute inset-0"
          style={{ opacity: 0, background: hw ? "transparent" : "radial-gradient(ellipse 120% 90% at 50% 46%, #121A3A 0%, #070B1E 45%, #020309 100%)" }}
        >
          <div
            className={`absolute inset-0 ${hw ? "hidden" : ""}`}
            style={{
              background:
                "radial-gradient(ellipse 60% 40% at 18% 22%, rgba(120,90,200,0.16), rgba(120,90,200,0) 70%), radial-gradient(ellipse 55% 35% at 85% 78%, rgba(60,160,190,0.13), rgba(60,160,190,0) 70%)",
            }}
          />
          <div
            ref={(el) => void (R.current.stars = el)}
            className="absolute"
            style={{ left: L.cx - starBox / 2, top: L.cy - starBox / 2, width: starBox, height: starBox }}
          >
            <div className="absolute left-0 top-0 h-px w-px rounded-full" style={{ boxShadow: stars.a }} />
            <div
              ref={(el) => void (R.current.starsB = el)}
              className="absolute left-0 top-0 h-0.5 w-0.5 rounded-full"
              style={{ boxShadow: stars.b }}
            />
          </div>
        </div>
        <WeatherSky weather={weather} dark={darkOn} warm={warm} />
        {/* the little sky moments only on clear-ish days */}
        {size && !hw && (!weather || weather.kind === "clear" || weather.kind === "partly") && <Ambient dark={darkOn} w={L.w} h={L.h} />}
        {size && hw && <HalloweenScene name={hw.name} layer="back" w={L.w} h={L.h} cx={L.cx} cy={L.cy} R={L.R} />}
        {/* clouds, then the weather and seasons further away than the globe's middle */}
        <canvas ref={(el) => void (R.current.wxSky = el)} className="pointer-events-none absolute inset-0 h-full w-full" />
        {/* where you are: a skyline, a mountain village (setting.ts) */}
        <canvas ref={(el) => void (R.current.setStill = el)} className="pointer-events-none absolute inset-0 h-full w-full" />
        <canvas ref={(el) => void (R.current.setLive = el)} className="pointer-events-none absolute inset-0 h-full w-full" />
        {/* the doodle world: a watercolor scene turning on a little planet, with its own sky and weather (doodle.ts) */}
        <div ref={(el) => void (R.current.doodle = el)} className="pointer-events-none absolute inset-0 h-full w-full overflow-hidden" />
        <canvas ref={(el) => void (R.current.wxBack = el)} className="pointer-events-none absolute inset-0 h-full w-full" />
        {/* the Globe and everything that goes with it */}
        <div
          ref={(el) => void (R.current.globeLayer = el)}
          className="absolute inset-0"
          style={{ perspective: PERSPECTIVE, perspectiveOrigin: `${L.cx}px ${L.cy}px` }}
        >
        <div ref={(el) => void (R.current.sunShadow = el)} className="pointer-events-none absolute rounded-full" />
        <div
          ref={(el) => void (R.current.sphere = el)}
          className="pointer-events-none absolute rounded-full"
          style={{ left: L.cx - L.R - 8, top: L.cy - L.R - 8, width: 2 * (L.R + 8), height: 2 * (L.R + 8) }}
        />
        <div
          ref={(el) => void (R.current.floor = el)}
          className="pointer-events-none absolute rounded-full"
          style={{
            left: L.cx - 80 * L.s,
            top: L.cy + 202 * L.s,
            width: 160 * L.s,
            height: 28 * L.s,
            background: "radial-gradient(closest-side, rgba(13,42,63,0.16), rgba(13,42,63,0))",
            filter: "blur(3px)",
          }}
        />
        <canvas ref={(el) => void (R.current.beam = el)} className="pointer-events-none absolute inset-0 h-full w-full" />
        <canvas ref={(el) => void (R.current.ripples = el)} className="pointer-events-none absolute inset-0 h-full w-full" />
        {/* Thanksgiving's turkey: the ball is its body (thanksgiving.ts) */}
        {tg && <canvas ref={(el) => void (R.current.turkey = el)} className="pointer-events-none absolute inset-0 h-full w-full" />}
        {/* the drawn look's ink ball (ink.ts) */}
        <canvas ref={(el) => void (R.current.inkGlobe = el)} className="pointer-events-none absolute inset-0 h-full w-full" />
        <div
          ref={(el) => void (R.current.world = el)}
          className="preserve-3d absolute z-[1] h-0 w-0"
          style={{ left: L.cx, top: L.cy }}
        >
          <TileLayer tiles={tiles} half={half} Rb={Rb} focus={focus} els={els} onPick={pick} onPress={press} />
          <canvas ref={(el) => void (R.current.sigCore = el)} className="pointer-events-none absolute" />
          <button
            ref={(el) => void (R.current.core = el)}
            type="button"
            onClick={() => !m.current.moved && openCore(null)}
            aria-label="My Globe. Open profile"
            className="absolute -left-[60px] -top-[60px] h-[120px] w-[120px]"
          >
          </button>
        </div>
        {/* on a globe of people: recenter just stands the globe back upright (nothing to gather) */}
        {coreOpen && (
          <button
            ref={(el) => void (R.current.coreUi[0] = el)}
            type="button"
            onClick={() => {
              const s = m.current;
              s.pvel = 0;
              s.target = { yaw: s.yaw, pitch: -0.3 };
            }}
            aria-label="Recenter the globe"
            title="Recenter the globe"
            className="absolute z-[6] flex h-10 w-10 items-center justify-center rounded-full"
            style={{ left: L.cx + L.R * 0.8 - 20, top: L.cy + L.R * 0.8 - 20, ...glass(darkOn), opacity: 0 }}
          >
            <RecenterIcon />
          </button>
        )}
        {/* on someone else's globe: add them to yours, top right, across from recenter */}
        {coreOpen && coreWho && (
          <AddToGlobe
            key={coreWho.id}
            name={coreWho.display_name.split(" ")[0]}
            added={coreAdded}
            canRemove={Boolean(api.unfollow)}
            onAdd={addFromCore}
            dark={darkOn}
            left={L.cx + L.R * 0.8 - 22}
            top={L.cy - L.R * 0.8 - 22}
            buttonRef={(el) => void (R.current.coreUi[1] = el)}
          />
        )}
        {/* their song today, under the globe */}
        {coreOpen && coreData && coreToday !== undefined && (coreWho || !posted) && (
          <TodayTile
            post={coreToday}
            first={coreWho ? coreWho.display_name.split(" ")[0] : null}
            dark={darkOn}
            muted={muted}
            top={Math.min(L.cy + L.R * 1.12 + 16, L.h - 150)}
            open={loose !== null}
            onOpen={openToday}
            coverRef={todayTile}
            rootRef={(el) => void (R.current.coreUi[2] = el)}
            {...(coreWho ? {} : { crowns: ownTileCrowns, stats: ownTileStats })}
          />
        )}
        </div>
        {/* the weather and seasons nearer than the globe's middle */}
        <canvas ref={(el) => void (R.current.wxFront = el)} className="pointer-events-none absolute inset-0 z-[2] h-full w-full" />
        {size && hw && <HalloweenScene name={hw.name} layer="front" w={L.w} h={L.h} cx={L.cx} cy={L.cy} R={L.R} />}
        </div>
      </div>

      {/* lightning lights up everything */}
      <div ref={(el) => void (R.current.wxFlash = el)} className="pointer-events-none absolute inset-0 z-[5] bg-white opacity-0" />

      {/* the songs on your globe and the Play button (or the player), with + below until you've posted */}
      <div
        ref={(el) => void (R.current.chrome[1] = el)}
        className="absolute inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-[6] flex flex-col items-center justify-end gap-2"
        style={{ minHeight: posted ? 0 : 90 }}
      >
        {/* Play is the little circle above recenter; this only keeps the mini player away */}
        <Shuffle songs={shuffleSongs} who={shuffleWho} dockOnly />
        {!posted && !launching && (
          <button
            type="button"
            onClick={openCompose}
            aria-label="Add today's song"
            className="mt-3 flex h-16 w-16 flex-none items-center justify-center rounded-full bg-accent text-white"
            style={{
              boxShadow: `0 0 0 6px rgba(${hw?.accentRgb ?? "215,38,43"},0.12), 0 12px 28px -8px rgba(${hw?.accentRgb ?? "215,38,43"},0.55)`,
            }}
          >
            <svg aria-hidden width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
        )}
      </div>

      {/* your own song today with its counts: one tile, in the same spot on the
          daily Globe and on your globe, staying put as the globes swipe past */}
      {posted && myPost && !launching && (
        <div
          ref={(el) => void (R.current.mine = el)}
          className="absolute inset-x-0 bottom-[calc(62px+env(safe-area-inset-bottom))] z-[6] flex justify-center"
        >
          <TodayTile
            inline
            post={myPost}
            first={null}
            dark={darkOn}
            muted={muted}
            open={coreOpen ? loose !== null : loose?.daily === true}
            onOpen={coreOpen ? openToday : openMine}
            coverRef={coreOpen ? todayTile : myTile}
            rootRef={null}
            crowns={ownTileCrowns}
            stats={ownTileStats}
          />
        </div>
      )}

      {/* the crown reminder's big square, from the crown circle or the 7 PM push */}
      {nudgeOn && crownOn && (
        <CrownCard
          from={() => R.current.chrome[12]?.getBoundingClientRect() ?? null}
          size={Math.round(Math.min(L.w - 140, 212))}
          onClose={() => setCrownOn(false)}
        />
      )}
      {/* the same square before you've posted: post your TopTrack first */}
      {crownLocked && crownLock && (
        <CrownCard
          from={crownLocked.from}
          size={Math.round(Math.min(L.w - 120, 226))}
          onClose={() => setCrownLocked(null)}
          onPost={() => {
            if (feat !== null) closeFeat();
            setLoose(null);
            openCompose();
          }}
        />
      )}

      {/* two more little circles along the globe's curve beside recenter: Play
          below it (spins the globe, opens a random song playing; while songs
          play, the player grows out of it, PlayDock.tsx), and the crown above
          it with its "!" until you've crowned */}
      {shuffleSongs.length > 0 &&
        (() => {
          const [x, y] = rim(L, ARC[2]);
          return (
            <PlayDock
              x={x}
              y={y}
              maxW={x + 20 - 12}
              dark={darkOn}
              room={() => (R.current.mine?.getBoundingClientRect().top ?? L.h - 160) - (y - 20)}
              who={shuffleWho}
              onPlay={playRandom}
              onNext={listenNext}
              playIcon={<PlayDrawn />}
              circleRef={(el) => void (R.current.chrome[11] = el)}
            />
          );
        })()}
      {(nudgeOn || lockOn) &&
        (() => {
          const [x, y] = rim(L, ARC[0]);
          return (
            <button
              ref={(el) => void (R.current.chrome[12] = el)}
              type="button"
              onClick={(e) => (nudgeOn ? setCrownOn(true) : lockedCrown(e.currentTarget))}
              aria-label={nudgeOn ? "Crown a track before the day is over" : "Crown a track. Post your song first"}
              title="Crown your TopTrack"
              className="absolute z-[6] flex h-10 w-10 items-center justify-center rounded-full"
              style={{ left: x - 20, top: y - 20, ...glass(darkOn) }}
            >
              <span className="flex" style={{ marginTop: 2 }}>
                <GoldCrown width={24} />
              </span>
              {nudgeOn && <CrownBang />}
            </button>
          );
        })()}

      {/* recenter: bring every posted song round to the front for a while */}
      <button
        ref={(el) => void (R.current.chrome[4] = el)}
        type="button"
        onClick={() => {
          const s = m.current;
          s.gather = s.t + 10;
          // and stand the globe back upright, so every cover faces you
          s.pvel = 0;
          s.target = { yaw: s.yaw, pitch: -0.3 };
          setFocus(null);
        }}
        aria-label="Bring the songs to the front"
        title="Bring the songs to the front"
        className="absolute z-[6] flex h-10 w-10 items-center justify-center rounded-full"
        style={{ left: rim(L, ARC[1])[0] - 20, top: rim(L, ARC[1])[1] - 20, ...glass(darkOn) }}
      >
        <RecenterIcon />
      </button>

      {/* the backdrop: a dial low on the right-hand side, spun to pick the scene behind the Globe */}
      <SceneWheel dark={darkOn} top={Math.min(tabTop + 424, L.h - 120) - 77} wheelRef={(el) => void (R.current.chrome[8] = el)} />

      {/* what this is, any time */}
      <HelpButton dark={darkOn} onClick={() => setKeyOn("welcome")} buttonRef={(el) => void (R.current.chrome[5] = el)} />
      {/* and what every button does, from the key opposite */}
      <KeyButton dark={darkOn} onClick={() => setKeyOn("key")} buttonRef={(el) => void (R.current.chrome[7] = el)} />
      {sheet && !tour && (
        <Key
          key={sheet}
          start={sheet}
          onClose={closeSheet}
          onApp={() => {
            if (!welcomeSeen) markWelcomeSeen(me.id);
            setKeyOn(null);
            setTour(true);
          }}
        />
      )}
      {tour && <AppTour onClose={() => setTour(false)} />}
      {/* someone new: fill the globe first, the other cards after */}
      {welcomeSeen && !sheet && !tour && fillDue && (
        <FillGlobeCard
          userId={me.id}
          empty={!friends.length}
          onFind={() => {
            setFriendsFirst(true);
            void openCore(null);
          }}
        />
      )}
      {welcomeSeen && !sheet && !tour && !fillDue && !xmasUp && <InstallCard />}
      {welcomeSeen && !sheet && !tour && !fillDue && !xmasUp && <LocateCard />}
      {welcomeSeen && !sheet && !tour && !fillDue && !xmasUp && <NotifyCard api={api} />}
      {welcomeSeen && !sheet && !tour && !fillDue && !xmasUp && <NewsCard userId={me.id} />}
      {/* Christmas Day greeting, once per person on Dec 25 (Christmas.tsx) */}
      {welcomeSeen && !sheet && !tour && <ChristmasCard userId={me.id} posted={!!myPost} onPost={openCompose} onDone={() => setXmasDone(true)} />}

      {/* the drawn look's wobbly ink edge (globals.css, [data-ink]) */}
      <svg aria-hidden width="0" height="0" className="absolute">
        <filter id="ink-wobble">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="3.2" />
        </filter>
      </svg>
      {/* left tabs */}
      <div ref={(el) => void (R.current.chrome[2] = el)} className="absolute left-0 z-[430] flex flex-col gap-2" style={{ top: tabTop }}>
        {(
          [
            ["friends", "TopTracks", 104],
          ] as const
        ).map(([name, label, height]) => (
          <PullTab
            key={name}
            pull={{
              side: "left",
              open: panel === name && panelOn,
              travel: panelW + 46,
              panel: "tt-panel",
              onStart: () => {
                setChatOn(false);
                setBoardOn(false);
                setPulling(name);
                if (panel !== name) {
                  setPanelOn(false);
                  setPanel(name);
                }
              },
              onOpen: () => showTab(name),
              onClose: closePanel,
              onEnd: () => setPulling(null),
            }}
            onClick={() => openTab(name)}
            aria-label={label}
            aria-expanded={panel === name && panelOn}
            className="relative box-border flex w-[38px] flex-col items-center justify-center gap-2 rounded-r-[18px] !border-l-0 transition-shadow"
            style={{ height, ...glass(darkOn), ...activeTab(name) }}
          >
            <TabIcon name="globe" />
            {newSongs > 0 && <Badge n={newSongs} />}
            <span className="rotate-180 whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] [writing-mode:vertical-rl]">
              {label}
            </span>
          </PullTab>
        ))}
      </div>

      {/* My Globe: a red tab under Chat; your own globe swipes in from the left */}
      <button
        ref={(el) => void (R.current.chrome[10] = el)}
        type="button"
        onClick={openMyCore}
        aria-label={newPeople > 0 ? `My Globe: ${newPeople} new` : "My Globe: your people, taste and TopTracks"}
        className="absolute left-0 z-[430] box-border flex h-[104px] w-[38px] flex-col items-center justify-center gap-2 rounded-r-[18px] border-[2.5px] border-l-0 border-[#1D2433] bg-accent text-white active:translate-x-[-2px]"
        style={{ top: tabTop + 224 }}
      >
        <TabIcon name="globe" />
        <span className="rotate-180 whitespace-nowrap text-[11px] font-semibold tracking-[0.06em] [writing-mode:vertical-rl]">My Globe</span>
        {newPeople > 0 && <Badge n={newPeople} white />}
      </button>

      {panel && (
        <PanelSwipe
          side="left"
          onClose={closePanel}
          id="tt-panel"
          className="absolute left-[46px] z-[425] box-border flex flex-col overflow-hidden rounded-[26px] transition-[opacity,transform] duration-[260ms] ease-out"
          style={{
            top: Math.max(90, tabTop - 50),
            width: panelW,
            height: Math.min(600, L.h - Math.max(90, tabTop - 50) - 144),
            ...glass(darkOn),
            boxShadow: "18px 0 50px -28px rgba(0,0,0,0.7)",
            opacity: panelOn ? 1 : 0,
            transform: `translateX(${panelOn ? 0 : -60}px)`,
            pointerEvents: panelOn ? undefined : "none",
            animation: "panel-in .26s ease-out",
          }}
        >
          <div className="flex items-center py-1.5 pl-[18px] pr-1.5 pt-3">
            <h2 className="display text-lg">
              TopTracks
            </h2>
            <span className="ml-3">
              <InviteButton username={me.username} onStory={onInviteStory} />
            </span>
            <button type="button" onClick={closePanel} aria-label="Close" className="ml-auto flex h-11 w-11 items-center justify-center">
              <BackIcon />
            </button>
          </div>
          {panel === "friends" && (
            <GlobeTab
              api={api}
              me={me}
              friends={friends}
              addedMe={addedMe}
              activity={activity}
              seenBefore={songsSeenBefore}
              onOpen={fly}
              onAddBack={onAddBack}
              onFollowed={onFollowed}
              onCore={(p) => openCore(null, p)}
              onMessage={(p) => {
                closePanel();
                setBoardOn(false);
                setDmWith({ p, n: Date.now() });
                setChatOn(true);
              }}
              onHide={setHidden}
              mine={posted && myPost!.day === todayIn(me.timezone) ? myPost : null}
              onOpenMine={() => fly(ME)}
              onPost={openCompose}
            />
          )}
        </PanelSwipe>
      )}

      {/* the chat, pulled out from the left under TopTracks */}
      <Chat
        api={api}
        me={me}
        friends={friends}
        addedMe={addedMe}
        dark={darkOn}
        open={chatOn}
        onOpen={() => {
          closePanel();
          setBoardOn(false);
          setChatOn(true);
        }}
        onClose={() => setChatOn(false)}
        onPull={() => {
          closePanel();
          setBoardOn(false);
        }}
        dmWith={dmWith}
        onCore={(p) => {
          setChatOn(false);
          openCore(null, p);
        }}
        tabTop={tabTop + 112}
        top={Math.max(90, tabTop - 50)}
        width={Math.min(320, L.w - 96)}
        height={Math.min(600, L.h - Math.max(90, tabTop - 50) - 144)}
        tabRef={(el) => void (R.current.chrome[3] = el)}
      />

      {/* the leaderboard, alone on the right */}
      <BoardTab
        open={boardOn}
        dark={darkOn}
        onOpen={() => {
          closePanel();
          setChatOn(false);
          setBoardOn(true);
        }}
        onClose={() => setBoardOn(false)}
        onPull={() => {
          closePanel();
          setChatOn(false);
        }}
        tabTop={tabTop}
        top={Math.max(90, tabTop - 50)}
        width={Math.min(320, L.w - 96)}
        height={Math.min(600, L.h - Math.max(90, tabTop - 50) - 144)}
        tabRef={(el) => void (R.current.chrome[9] = el)}
      >
        <Leaderboard
          api={api}
          me={me}
          friends={friends}
          mySongs={mySongs}
          open={boardOn}
          tick={rankTick}
          streaks={streakRows}
          onCore={(p) => {
            setBoardOn(false);
            openCore(null, p);
          }}
          crown={!api.ranks || myPick ? null : !posted ? "post" : crownable ? "left" : null}
          onCrown={() => {
            setBoardOn(false);
            if (crownDue) setCrownOn(true);
            else setCrownLocked({ from: () => null });
          }}
        />
      </BoardTab>

      {inviteStory && storyPost && (
        <ShareSheet
          post={storyPost}
          today={storyPost.day === todayIn(me.timezone)}
          me={{ name: me.display_name, username: me.username, avatar: me.avatar_url ?? null }}
          of={storyOf}
          onClose={() => setInviteStory(false)}
          z={530}
        />
      )}
      {feat !== null && featPost && (
        <Feature
          key={featPost.id}
          post={featPost}
          openNotes={notesFor === featPost.id}
          onNotesOpened={() => setNotesFor(null)}
          me={me}
          who={featWho}
          avatar={(feat === ME ? me.avatar_url : feat !== null ? friends[feat]?.avatar_url : null) ?? null}
          timeZone={featTz}
          cover={L.cover}
          dark={darkOn}
          left={L.cx - L.cover / 2}
          top={L.cy - L.cover / 2 - FEATURE_HEAD}
          flipped={flipped}
          onFlip={() => setFlipped((f) => !f)}
          onClose={closeFeat}
          onPush={pushFeat}
          onSwipe={swipeFeat}
          enter={featEnter}
          onCore={() => openCore(feat === ME ? null : feat)}
          api={api}
          onBlocked={() => window.location.reload()}
          onHide={feat !== ME && friends[feat] ? () => setHidden(friends[feat], true) : undefined}
          onRedo={feat === ME && canRedo ? () => onRedo(featPost) : undefined}
          onRedone={() => onRedone(featPost)}
          onPhoto={feat === ME && canPhoto ? (file) => onPhoto(featPost, file) : undefined}
          crown={
            feat !== ME && myPost && landed && api.ranks
              ? { on: myPick === featPost.id, set: (on: boolean) => choose(on ? featPost.id : null) }
              : feat !== ME && crownLock
                ? { on: false, set: async () => null, locked: lockedCrown }
                : undefined
          }
          lol={
            feat !== ME && featPost.repeat && api.lols
              ? { on: !!lolMap[featPost.id]?.mine, n: lolMap[featPost.id]?.n ?? 0, set: (on: boolean) => lolSet(featPost.id, on) }
              : undefined
          }
          story={storyOf}
          rootRef={(el) => void (R.current.feat = el)}
          backdropRef={(el) => void (R.current.featBack = el)}
          cardRef={(el) => void (R.current.featCard = el)}
          tileW={half * 2}
          inked={inkMode()}
        />
      )}

      {/* today's song from under someone's globe, over their globe */}
      {loose && (loose.daily || coreData) && (
        <div className="fixed inset-0 z-[505]">
          <Feature
            key={loose.post.id}
            post={loose.post.id === myPost?.id ? myPost : loose.post}
            openNotes={notesFor === loose.post.id}
            onNotesOpened={() => setNotesFor(null)}
            me={me}
            who={!loose.daily && coreWho ? coreWho.display_name : "You"}
            avatar={(loose.daily ? (myAvatar ?? me.avatar_url) : coreData?.profile.avatar_url) ?? null}
            timeZone={(loose.daily ? me.timezone : coreData?.profile.timezone) ?? "UTC"}
            cover={L.cover}
            dark={darkOn}
            left={L.cx - L.cover / 2}
            top={L.cy - L.cover / 2 - FEATURE_HEAD}
            flipped={flipped}
            onFlip={() => setFlipped((f) => !f)}
            onClose={() => {
              if (loose.post.user_id === me.id) refreshOwnStats(api, loose.post.id);
              setLoose(null);
            }}
            onPush={(cover) => {
              if (loose.post.user_id === me.id) refreshOwnStats(api, loose.post.id);
              pushToday(cover);
            }}
            onCore={() => {
              setLoose(null);
              if (loose.daily) void openCore(null);
            }}
            api={api}
            onBlocked={() => window.location.reload()}
            {...(loose.post.user_id === me.id && loose.post.id === myPost?.id
              ? {
                  onRedo: canRedo ? () => onRedo(loose.post) : undefined,
                  onRedone: () => onRedoneLoose(loose.post),
                  onPhoto: canPhoto ? (file: File | null) => onPhoto(myPost, file) : undefined,
                }
              : {})}
            crown={
              !loose.daily && coreWho && coreAdded && myPost && landed && api.ranks
                ? { on: myPick === loose.post.id, set: (on: boolean) => choose(on ? loose.post.id : null) }
                : !loose.daily && coreWho && coreAdded && crownLock
                  ? { on: false, set: async () => null, locked: lockedCrown }
                  : undefined
            }
            lol={
              !loose.daily && coreWho && loose.post.repeat && api.lols
                ? { on: !!lolMap[loose.post.id]?.mine, n: lolMap[loose.post.id]?.n ?? 0, set: (on: boolean) => lolSet(loose.post.id, on) }
                : undefined
            }
            story={storyOf}
            rootRef={looseRoot}
            backdropRef={null}
            cardRef={null}
            tileW={TODAY_TILE}
            inked
            from={loose.from}
          />
        </div>
      )}

      <div
        ref={(el) => void (R.current.launch = el)}
        className="pointer-events-none absolute z-[515] overflow-hidden"
        style={{
          width: 220 * L.s,
          height: 220 * L.s,
          opacity: 0,
          borderRadius: coverRadius(220 * L.s),
          backgroundImage: myPost ? coverBackground(myPost.artwork_url, myPost.title) : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
        }}
      />

      {compose && <Compose api={api} userId={me.id} onClose={() => setCompose(false)} onPosted={onPosted} />}

      {peek && <Person key={peek.p.id} person={peek.p} from={peek.from} api={api} go={peekGo} onClose={() => setPeek(null)} />}

      {coreOpen && coreData && (
        <CoreView
          profile={coreData.profile}
          posts={coreData.posts}
          saved={saved}
          crowned={crowned}
          mine={coreData.profile.id === me.id}
          night={darkOn}
          ink={ink}
          muted={muted}
          tabTop={tabTop}
          w={L.w}
          h={L.h}
          onClose={closeCore}
          onOpenToday={!coreWho ? () => fly(ME) : coreFor?.k != null ? () => fly(coreFor.k!) : undefined}
          onMessage={
            coreWho && !dropping.has(coreWho.id) && friends.some((f) => f.id === coreWho.id && f.follows_me)
              ? () => {
                  closeCore();
                  closePanel();
                  setDmWith({ p: coreWho, n: Date.now() });
                  setChatOn(true);
                }
              : undefined
          }
          onHome={coreWho ? () => openCore(null) : undefined}
          api={api}
          onBlocked={() => window.location.reload()}
          onAvatar={coreData.profile.id === me.id ? onAvatar : undefined}
          onPerson={(p) => openCore(null, p)}
          globe={coreWho ? undefined : { people: friends.length, posted: friends.filter((f) => f.post).length }}
          newPeople={coreWho ? 0 : newPeople}
          onTab={(t) => {
            if (t === "friends" && !coreWho) seePeople();
          }}
          startTab={friendsFirst && !coreWho ? "friends" : undefined}
          friendsPane={
            coreWho ? undefined : (
              <FriendsTab
                inline
                api={api}
                me={me}
                friends={friends}
                addedMe={addedMe}
                seenBefore={seenBefore}
                onShow={(f) => setHidden(f, false)}
                onOpen={fly}
                onAddBack={onAddBack}
                onFollowed={onFollowed}
                onCore={(p) => openCore(null, p)}
                onInviteStory={onInviteStory}
                startAdd={friendsFirst}
              />
            )
          }
          rootRef={(el) => void (R.current.prof = el)}
          under={loose !== null}
          onHeader={(b) => void (m.current.headBottom = b)}
        />
      )}
    </div>
  );
}

// Writes one frame of motion and light straight to the DOM.
// the full-size cover of the song being flown to, fetched as it was tapped
const held = { cover: null as HTMLImageElement | null };

// The frame loop's style writes, skipped when the value hasn't changed. A
// still tile, a faded-out layer or a resting card then costs the phone
// nothing, where rewriting the same lighting on hundreds of facets every frame
// had it restyle and repaint them all, sixty times a second.
const wrote = new WeakMap<HTMLElement, Record<string, string>>();
function put(el: HTMLElement, k: string, v: string) {
  let m = wrote.get(el);
  if (!m) wrote.set(el, (m = {}));
  if (m[k] === v) return;
  m[k] = v;
  (el.style as unknown as Record<string, string>)[k] = v;
}
// React rewrote this element's style: forget what was written to it
const forget = (el: HTMLElement | null) => void (el && wrote.delete(el));

function draw(
s: Motion,
r: Els,
tileEls: Map<number, TileEls>,
sim: TileSim,
{ keys, half, Rb, L, zFeat, friends }: Live,
) {
  const sun = s.sun!;
  const dk = s.dk;
  const W = half * 2,
    fs = W / 3,
    r0 = 0.26 * W;

  const reveal = s.lens !== null ? 0 : clamp01((s.zoom - 1.4) / 1.2);
  const lensP = s.lens !== null ? clamp01((s.zoom - 1) / (zFeat - 1)) : 0;
  // how far into the hand-off from a card we still are (1: just swapped in)
  const offF = s.off ? (s.lens === null ? 0 : clamp01(lensP / s.off.p0)) : 0;
  const cam: Camera = { yaw: s.yaw, pitch: s.pitch, roll: 0 };
  s.cam = cam;
  // the tilt leaves a centred tile leaning; roll the camera so the song lands upright
  // (kept up to date while a card is open too, so its tile stays upright under it)
  if (s.lens !== null) {
    const { lat, lon } = latLon(sim.pos(s.lens));
    const e = camV([Math.sin(lat) * Math.sin(lon), Math.cos(lat), Math.sin(lat) * Math.cos(lon)], cam, true);
    const goal = Math.atan2(e[0], e[1]);
    // turning to the next song under an open card: ease round, no snap
    s.rollHold = s.swing ? s.rollHold + wrapPi(goal - s.rollHold) * 0.12 : goal;
    // (just handed over from a card: upright like the card was until its
    // cover has faded into it, then easing)
    const hold = clamp01((offF - 0.25) / 0.45);
    cam.roll = s.rollHold * Math.max(lensP, hold * hold * (3 - 2 * hold));
  }

  if (r.world) {
    put(r.world, "transform", `scale3d(${s.zoom},${s.zoom},${s.zoom}) rotateZ(${cam.roll.toFixed(4)}rad) rotateX(${s.pitch}rad) rotateZ(${TILT}rad) rotateY(${s.yaw}rad)`);
    put(r.world, "pointerEvents", reveal > 0.5 ? "none" : "");
  }
  if (r.core)
    put(r.core, "transform", `rotateY(${(-s.yaw).toFixed(4)}rad) rotateZ(${(-TILT).toFixed(4)}rad) rotateX(${(-s.pitch).toFixed(4)}rad) rotateZ(${(-cam.roll).toFixed(4)}rad) scale(${(0.3333 * L.s * Math.min(1, 3.9 / s.zoom)).toFixed(4)})`);

  // tiles
  const Lc = sun.L,
    day = sun.day;
  const lk = s.look;
  const direct = 1 - 0.7 * lk.overcast;
  const grey = 0.1 * lk.overcast * day;
  const hv = [Lc[0], Lc[1], Lc[2] + 1],
    hl = Math.hypot(hv[0], hv[1], hv[2]) || 1;
  const visibleZ = (s.zoom * Rb) / PERSPECTIVE - 0.05;
  for (const k of keys) {
    const te = tileEls.get(k);
    if (!te?.box) continue;
    const v = sim.pos(k);
    const { lat, lon } = latLon(v);
    const wait = !s.faces && (k === ME ? !s.myLanded : !friends[k]?.post);
    const b = s.born.get(k);
    const lockAt = k === ME ? s.myLock : null;
    const lockAge = wait || lockAt === null ? 99 : s.t - lockAt;
    const grow = 1 - Math.pow(1 - Math.min(1, (b === undefined ? 99 : s.t - b) / 0.9), 3);
    // A friend's new song: just before it falls it moves to an open spot in
    // the middle of the globe, facing you, so you always see it land. Then it
    // slams straight down onto it, quicker and quicker, and splashes.
    let lift = 0,
      unborn = false;
    const d0 = s.drops.get(k);
    if (d0 !== undefined) {
      const u = (s.t - d0) / FALL;
      if (u >= 0 && !s.dropPlaced.has(k)) {
        s.dropPlaced.add(k);
        // saved a spot in the opening group, and it's still facing you: land there
        const kept = s.dropSlot.delete(k) && facing(sim.pos(k), cam) > Math.cos(0.6);
        if (!kept) landFront(sim, k, keys, cam, half, Rb);
      }
      if (u >= 1) {
        s.drops.delete(k);
        s.dropPlaced.delete(k);
        sim.splash(k, keys);
      } else if (u < 0) unborn = true;
      // dropped from in front of the globe, so keep it from flying past the camera
      else lift = (1 - u * u) * Math.min(DROP_HEIGHT, PERSPECTIVE * 0.58 - Rb);
    }
    const lockE = 1 - Math.pow(1 - Math.min(1, lockAge / 0.7), 3);
    const sla = Math.sin(lat),
      cla = Math.cos(lat),
      slo = Math.sin(lon),
      clo = Math.cos(lon);
    const ez = camV([cla * slo, -sla, cla * clo], cam);
    const camZ = s.zoom * Rb * ez[2];
    const nearFade = clamp01((880 - camZ) / 220);
    put(te.box, "visibility", nearFade <= 0 || unborn ? "hidden" : "");
    // Flying to a song: each tile is drawn flat, as one picture. Bent into
    // nine facets it tore along their seams once blown up, and the fading
    // ones showed a bright grid where their see-through facets overlapped.
    // So the fade goes on the whole tile, not on each facet.
    const flat = s.lens !== null;
    put(te.box, "transformStyle", flat ? "flat" : "");
    put(te.box, "backfaceVisibility", flat ? "hidden" : "");
    put(te.box, "webkitBackfaceVisibility", flat ? "hidden" : "");
    // The song itself hides under its card while the card comes in. Once the
    // card is let go (swiped or closed) it's solid straight away, so the card
    // shrinks and fades onto a whole cover, not a see-through one showing the
    // scenery and its own seams.
    const lensOp = s.featOpen ? 1 - s.fp : 1;
    // the other songs: gone while the camera's in close (blown up that big
    // they swept across the screen as huge see-through shapes), back as it
    // pulls out
    put(te.box, "opacity", flat ? (k !== s.lens ? Math.pow(1 - lensP, 3) : lensOp).toFixed(3) : "");
    // riding the water: up and down, and rocked a little
    const fl = sim.float(k);
    put(te.box, "transform", `rotateY(${lon.toFixed(4)}rad) rotateX(${lat.toFixed(4)}rad) translateZ(${(Rb + fl.h + lift).toFixed(2)}px) ` +
      `rotateX(${fl.a.toFixed(4)}rad) rotateY(${fl.b.toFixed(4)}rad) scale(${(grow * (s.size.get(k) ?? 1)).toFixed(3)})`);
    // well round the far side, the cover's facets are all turned away (only
    // its faint back shows): hide them outright, so the phone stops moving
    // and compositing nine layers it was never going to show
    if (te.face) put(te.face, "visibility", ez[2] < visibleZ - 0.3 ? "hidden" : "");
    if (nearFade <= 0 || ez[2] < visibleZ) continue; // facing away: nothing to light

    const ex = camV([clo, 0, -slo], cam),
      ey = camV([sla * slo, cla, sla * clo], cam);
    const fadeOp = nearFade * (1 - reveal * 0.6); // a song's fade is on its whole tile, above
    const morph = lockE < 1 || wait;
    const line = wait
      ? dk > 0.5
        ? `rgba(220,235,255,${(0.1 + 0.16 * dk).toFixed(3)})`
        : `rgba(13,42,63,${(0.16 * (1 - dk * 2)).toFixed(3)})`
      : "";
    for (let i = 0; i < 9; i++) {
      const f = te.facets[i];
      if (!f) continue;
      const row = Math.floor(i / 3),
        col = i % 3;
      const ox = col * fs + fs / 2 - half,
        oy = row * fs + fs / 2 - half;
      if (i === 0 || i === 2 || i === 6 || i === 8) {
        const ci = i === 0 ? 0 : i === 2 ? 1 : i === 8 ? 2 : 3;
        const base = morph ? (0.31 + 0.05 * Math.sin(s.mt * (0.8 + ci * 0.2) + ci + k)) * W : r0;
        const rad = (Math.round(Math.min(fs, base) * 2) / 2).toFixed(1) + "px"; // half-pixel steps
        if (i === 0) put(f, "borderTopLeftRadius", rad);
        else if (i === 2) put(f, "borderTopRightRadius", rad);
        else if (i === 8) put(f, "borderBottomRightRadius", rad);
        else put(f, "borderBottomLeftRadius", rad);
      }
      if (wait) {
        const sx = Math.sin(ox / Rb),
          sy = Math.sin(oy / Rb);
        const wn = [0, 1, 2].map((j) => ex[j] * sx + ey[j] * sy + ez[j]);
        const wl = (wn[0] * Lc[0] + wn[1] * Lc[1] + wn[2] * Lc[2]) / Math.hypot(wn[0], wn[1], wn[2]);
        put(f, "backgroundColor", `rgba(13,42,63,${(0.02 + 0.16 * Math.max(0, -wl) * day).toFixed(2)})`);
        put(f, "borderColor", line);
        put(f, "opacity", fadeOp.toFixed(3));
      } else {
        const fa = ox / Rb,
          fb = -oy / Rb;
        const nn = [0, 1, 2].map(
          (j) => ex[j] * Math.sin(fa) - ey[j] * Math.sin(fb) + ez[j] * Math.cos(fa) * Math.cos(fb),
        );
        const lit = nn[0] * Lc[0] + nn[1] * Lc[1] + nn[2] * Lc[2];
        // cloud cover takes the edge off the sun: softer light, softer shadows
        const shade =
          lit > 0
            ? `rgba(255,247,226,${(0.32 * lit * day * direct).toFixed(2)})`
            : `rgba(13,42,63,${(Math.min(0.62, 0.75 * -lit + 0.12) * day * (0.4 + 0.6 * direct)).toFixed(2)})`;
        const amb = `rgba(13,42,63,${(0.1 * (1 - day) + 0.05 * lk.wet).toFixed(2)})`;
        let layers = `linear-gradient(${shade},${shade}), `;
        if (grey > 0.005) layers += `linear-gradient(rgba(120,130,140,${grey.toFixed(3)}),rgba(120,130,140,${grey.toFixed(3)})), `;
        if (lk.wet > 0.01) {
          // wet covers catch the light: a glint where the sun reflects, and the sky's sheen
          const nh = (nn[0] * hv[0] + nn[1] * hv[1] + nn[2] * hv[2]) / hl;
          const ry = 2 * nn[2] * nn[1];
          const glint = lk.wet * (0.4 * Math.pow(Math.max(0, nh), 60) * day * direct + 0.1 * Math.pow(clamp01(-ry), 2) * (0.3 + 0.7 * day));
          if (glint > 0.004) layers += `linear-gradient(rgba(255,255,255,${glint.toFixed(3)}),rgba(255,255,255,${glint.toFixed(3)})), `;
        }
        // the core's light on the tiles, strongest on the song it's playing
        const flash = coreLight.wave;
        if (coreLight.a + coreLight.play + flash > 0.003) {
          const wv = coreLight.a * (0.35 + 0.65 * (1 - Math.max(0, nn[2]))) + (k === s.beamK ? coreLight.play : 0) + flash;
          const c = `rgba(${coreLight.rgb.map(Math.round).join(",")},${clamp01(wv).toFixed(3)})`;
          layers += `linear-gradient(${c},${c}), `;
        }
        const sh = te.shades[i];
        if (sh) {
          put(sh, "background", layers + amb);
          // the song just handed over from its card: unlit, like the card's
          // cover was, the Globe's light coming onto it as it goes home
          put(sh, "opacity", s.off && k === s.lens ? ((inkMode() ? 0.45 : 1) * (1 - offF)).toFixed(3) : "");
        }
        put(f, "opacity", (fadeOp * lockE).toFixed(3));
      }
    }
  }

  // the room: sun glow, the globe's shadow on the floor, faint body of the sphere
  const sElv = Math.sin(sun.el),
    cElv = Math.cos(sun.el);
  const roomOp = (1 - reveal) * (1 - lensP) * (1 - dk);
  if (r.sunShadow) {
    const cot = Math.min(2.2, cElv / Math.max(0.05, sElv));
    const lx = Math.sin(sun.az),
      lz = -Math.cos(sun.az);
    const len = Math.min(170, 0.45 * 216 * cot) * L.s;
    const w = 290 * L.s * (1 + 0.45 * cot * Math.abs(lx)),
      h = 60 * L.s * (1 + 0.5 * cot * Math.abs(lz));
    const cx = L.cx - lx * len,
      cy = L.cy + 216 * L.s - lz * len * 0.3;
    const a = (0.12 * (1 - day) + (day * 0.72) / (1 + 0.3 * cot)) * (0.35 + 0.65 * direct);
    put(r.sunShadow, "left", (cx - w / 2).toFixed(1) + "px");
    put(r.sunShadow, "top", (cy - h / 2).toFixed(1) + "px");
    put(r.sunShadow, "width", w.toFixed(1) + "px");
    put(r.sunShadow, "height", h.toFixed(1) + "px");
    put(r.sunShadow, "opacity", roomOp.toFixed(3));
    put(r.sunShadow, "background", `radial-gradient(closest-side, rgba(13,42,63,${a.toFixed(3)}), rgba(13,42,63,${(a * 0.7).toFixed(3)}) 50%, rgba(13,42,63,0))`);
    put(r.sunShadow, "filter", `blur(${(1.5 + 1.5 * cot * day + 5 * (1 - day) + 7 * lk.overcast).toFixed(1)}px)`);
  }
  if (r.floor) put(r.floor, "opacity", roomOp.toFixed(3));
  const warm = s.sky?.warm ?? 0,
    wc = s.sky?.warmC ?? [1, 1, 1];
  const glass = [0, 1, 2].map((j) => Math.round([255, 250, 236][j] * (1 - 0.6 * warm) + 255 * wc[j] * 0.6 * warm)).join(",");
  if (r.sphere) {
    const hx = 50 + 42 * Lc[0],
      hy = 50 + 42 * Lc[1],
      lit = 18 + (30 * (1 + Lc[2])) / 2;
    put(r.sphere, "opacity", ((1 - reveal) * (1 - lensP) * Math.max(0, 1 - (s.zoom - 1) * 3)).toFixed(3));
    put(r.sphere, "background", `radial-gradient(circle at ${hx.toFixed(1)}% ${hy.toFixed(1)}%, rgba(${glass},${((0.35 + 0.2 * dk) * day * direct + 0.05 * dk + 0.12 * warm * direct).toFixed(3)}) 0%, rgba(${glass},0) ${lit.toFixed(1)}%, rgba(${dk > 0.5 ? "0,0,0" : "13,42,63"},${((0.04 + 0.11 * day) * (dk > 0.5 ? 2.2 : 1)).toFixed(3)}) 100%)`);
    put(r.sphere, "boxShadow", dk > 0 ? `0 0 ${(40 * dk).toFixed(0)}px rgba(180,210,255,${(0.08 * dk).toFixed(3)})` : "");
  }
  if (inkMode()) {
    // the drawn look: an ink ball instead of the glass one
    const op = (1 - reveal) * (1 - lensP) * Math.max(0, 1 - (s.zoom - 1) * 3);
    if (r.sphere) put(r.sphere, "opacity", "0");
    if (r.sunShadow) put(r.sunShadow, "opacity", "0");
    if (r.floor) put(r.floor, "opacity", "0");
    drawInkGlobe(r.inkGlobe, {
      w: L.w,
      h: L.h,
      cx: L.cx,
      cy: L.cy,
      R: L.R + 8,
      Rb,
      zoom: s.zoom,
      cam,
      op,
      dk,
      day,
      sun: Lc,
      t: s.t,
    });
  }
  if (r.turkey)
    drawTurkey(r.turkey, {
      w: L.w,
      h: L.h,
      cx: L.cx,
      cy: L.cy,
      R: L.R + 8,
      zoom: s.zoom,
      op: (1 - reveal) * (1 - lensP) * Math.max(0, 1 - (s.zoom - 1) * 3),
      t: s.t,
    });
  if (s.sky && r.day && s.sky.bg !== s.skyBg) {
    s.skyBg = s.sky.bg;
    put(r.day, "background", s.skyBg);
  }
  if (r.space) put(r.space, "opacity", (s.sky ? s.sky.space : dk).toFixed(3));
  if (r.stars) put(r.stars, "transform", `rotate(${(s.yaw * 0.08).toFixed(4)}rad)`);
  if (r.starsB) put(r.starsB, "opacity", (0.65 + 0.35 * Math.sin(s.mt * 1.7)).toFixed(3));

  // chrome fades away while flying to a song, and for a globe of people,
  // whose own tabs and buttons fade in in its place
  // (squared: they wait until the song is nearly home, never showing through the card)
  const chrome = Math.min(s.uiDaily, 1 - s.fp, 1 - reveal, (1 - lensP) * (1 - lensP));
  const off = s.inCore || s.faces || s.fp > 0.3 || reveal > 0.3 || lensP > 0.3;
  for (const el of r.chrome)
    if (el) {
      put(el, "opacity", chrome.toFixed(3));
      put(el, "pointerEvents", off ? "none" : "");
    }
  // your own today tile doesn't move between the daily Globe and your globe
  if (r.mine) {
    // a smidge lower on your globe, which sits lower than the daily Globe
    put(r.mine, "translate", s.uiDaily > 0.999 ? "" : `0 ${(MINE_DROP * (1 - s.uiDaily)).toFixed(1)}px`);
    put(r.mine, "opacity", Math.min(s.uiMine, 1 - s.fp, 1 - reveal, (1 - lensP) * (1 - lensP)).toFixed(3));
    put(r.mine, "pointerEvents", s.uiMine < 0.5 || s.fp > 0.3 || reveal > 0.3 || lensP > 0.3 ? "none" : "");
  }
  // swapping globes, the globe swipes across like the camera cut sideways
  // on a globe of people the globe sits a little lower, clear of the name,
  // picture and bio above it (tiles ride a bit above the sphere's edge)
  const gyGoal = s.faces ? Math.max(0, Math.min(L.h * 0.12, s.headBottom + 14 - (L.cy - L.R * 1.12))) : 0;
  s.gy = Math.abs(gyGoal - s.gy) < 0.5 ? gyGoal : s.gy + (gyGoal - s.gy) * 0.2;
  const gx = Math.abs(s.slide) > 0.001 ? s.slide * L.w * 1.15 : 0;
  // just let go of a card: the Globe sits shifted so its song is
  // where the cover was, and comes back to normal as the camera pulls out
  let ox = 0,
    oy = 0;
  if (s.off) {
    const o = s.off;
    if (offF <= 0.001) s.off = null;
    else {
      ox = o.x * offF;
      oy = o.y * offF;
      // The card's cover rides on top of its tile a moment longer, shrinking
      // and moving with it exactly, and fades into it: the tile drawn on the
      // Globe is softer up close than the cover, so the cover hands over
      // gradually instead of the picture going soft in one frame.
      const sz = (z: number) => z / (PERSPECTIVE - z * Rb);
      const rr = sz(s.zoom) / sz(o.z1);
      const tx = o.ox + (o.ax - o.x - o.ox) * rr + ox,
        ty = o.oy + (o.ay - o.y - o.oy) * rr + oy;
      const fade = clamp01((offF - 0.72) / 0.25);
      put(o.el, "transform", `translate(${((tx - o.ax) / o.sc).toFixed(2)}px, ${((ty - o.ay) / o.sc).toFixed(2)}px) scale(${rr.toFixed(4)})`);
      // faded face by face: fading the cover as a whole flattens its 3D flip,
      // and its back (the caption side) showed through
      for (const f of Array.from(o.el.querySelector(".preserve-3d")?.children ?? [])) put(f as HTMLElement, "opacity", fade.toFixed(3));
      if (fade <= 0 && r.featCard) put(r.featCard, "visibility", "hidden");
    }
  }
  if (r.globeLayer) {
    const tx = gx + ox,
      ty = s.gy + oy;
    put(r.globeLayer, "translate", tx || ty ? `${tx.toFixed(1)}px ${ty.toFixed(1)}px` : "");
  }

  // the song card and the core fade with the camera
  // the world stays there behind a song, softly blurred
  // (the blur is set once and faded in: changing its size every frame made
  // the phone rebuild the whole blurred screen each frame of the fly-in)
  if (r.featBack) {
    put(r.featBack, "background", `rgba(${dk > 0.5 ? "8,14,26" : "248,250,252"},0.18)`);
    put(r.featBack, "opacity", s.fp.toFixed(3));
  }
  if (r.featCard) put(r.featCard, "opacity", s.off || s.handoff ? "1" : (1 - Math.pow(1 - s.fp, 3)).toFixed(3));
  for (const el of r.coreUi)
    if (el) {
      put(el, "opacity", s.uiCore.toFixed(3));
      put(el, "pointerEvents", s.uiCore > 0.5 ? "" : "none");
    }
  if (r.prof) {
    put(r.prof, "opacity", s.uiCore.toFixed(3));
    put(r.prof, "pointerEvents", s.uiCore > 0.5 ? "" : "none");
  }

  // your song dropping into the globe
  if (r.launch) {
    if (s.launch === null) put(r.launch, "opacity", "0");
    else {
      const p = s.launch;
      let y: number,
        sc: number,
        op = 1;
      if (p < 0.3) {
        const e = 1 - Math.pow(1 - p / 0.3, 2);
        y = 170 - 220 * e;
        sc = 0.45 + 0.6 * e;
      } else {
        const u = (p - 0.3) / 0.7;
        const e = u * u * u;
        y = -50 + 135 * e;
        sc = 1.05 - 0.8 * e;
        op = p > 0.92 ? (1 - p) / 0.08 : 1;
      }
      const box = 220 * L.s;
      put(r.launch, "left", (L.cx - box / 2).toFixed(1) + "px");
      put(r.launch, "top", (L.cy + y * L.s - box / 2).toFixed(1) + "px");
      put(r.launch, "opacity", op.toFixed(3));
      put(r.launch, "transform", `scale(${sc.toFixed(3)})`);
      if (inkMode()) {
        // the drawn look: a fat ink edge and a hard drawn shadow, like the songs
        put(r.launch, "outline", `${(2.5 / sc).toFixed(2)}px solid #1d2433`);
        put(r.launch, "boxShadow", `${(4 + 6 * (1 - p)).toFixed(1)}px ${(6 + 10 * (1 - p)).toFixed(1)}px 0 rgba(29,36,51,0.22)`);
      } else put(r.launch, "boxShadow", `0 30px 70px -20px rgba(13,42,63,0.5), 0 0 ${Math.round(30 + 50 * p)}px ${Math.round(6 + 10 * p)}px rgba(13,42,63,${(0.06 + 0.1 * p).toFixed(2)})`);
    }
  }
}

// Where a friend's new song lands: the open spot nearest the middle of what
// you're looking at, a little above centre so it reads as coming down.
function landFront(sim: TileSim, k: number, keys: number[], cam: Camera, half: number, Rb: number) {
  const w = camInv([0, -Math.sin(0.18), Math.cos(0.18)], cam);
  const front: V3 = [w[0], -w[1], w[2]]; // the sim's y runs the other way
  const others = keys.filter((j) => j !== k).map((j) => sim.pos(j));
  // room for a whole tile, corners and all
  const need = (2 * half * 1.45) / Rb;
  const clear = (p: V3) => Math.abs(p[1]) < 0.85 && others.every((o) => Math.acos(Math.max(-1, Math.min(1, o[0] * p[0] + o[1] * p[1] + o[2] * p[2]))) >= need);
  const a = norm3(Math.abs(front[1]) < 0.9 ? cross([0, 1, 0], front) : cross([1, 0, 0], front)),
    b = cross(front, a);
  let spot: V3 = front;
  if (!clear(front)) {
    // spiral out from the middle, staying well on the near side
    search: for (let ring = 1; ring <= 6; ring++) {
      const th = ring * need * 0.5;
      if (th > 0.75) break;
      const n = 6 * ring;
      for (let i = 0; i < n; i++) {
        const f = (i / n) * Math.PI * 2 + ring;
        const q = norm3([0, 1, 2].map((j) => front[j] * Math.cos(th) + (a[j] * Math.cos(f) + b[j] * Math.sin(f)) * Math.sin(th)) as V3);
        if (clear(q)) {
          spot = q;
          break search;
        }
      }
    }
  }
  sim.moveTo(k, spot);
}

// How squarely a spot on the globe (the sim's frame) faces the camera: 1 dead
// centre, 0 on the rim, below 0 round the back.
function facing(p: V3, cam: Camera) {
  const w = camInv([0, 0, 1], cam);
  return p[0] * w[0] - p[1] * w[1] + p[2] * w[2];
}

// The Globe opens with every song posted today grouped in the middle, facing
// you: yours in the centre, then the newest, spiralling outward edge to edge.
// Spots still waiting for a song that sat in the way go round the back. From
// there everything drifts and spins on as usual.
function openGathered(s: Motion, sim: TileSim, keys: number[], friends: Friend[], half: number, Rb: number) {
  const at = (k: number) => {
    const p = friends[k]?.post;
    return p ? Date.parse(p.created_at) || 0 : 0;
  };
  const posted = keys.filter((k) => (k === ME ? s.myLanded : !!friends[k]?.post));
  if (!posted.length) return;
  posted.sort((a, b) => (a === ME ? -1 : b === ME ? 1 : at(b) - at(a)));
  const w = camInv([0, 0, 1], { yaw: s.yaw, pitch: s.pitch, roll: 0 });
  const front: V3 = [w[0], -w[1], w[2]]; // the sim's y runs the other way
  const a = norm3(Math.abs(front[1]) < 0.9 ? cross([0, 1, 0], front) : cross([1, 0, 0], front)),
    b = cross(front, a);
  // a sunflower spiral round the front, one tile's room (and a hair) per spot,
  // so the group is round and even with no tile on top of another
  const room = (2 * half * 1.12) / Rb;
  const M = Math.max(keys.length, Math.ceil((4 * Math.PI) / (room * room)));
  const spot = (i: number): V3 => {
    const z = 1 - ((i + 0.5) * 2) / M,
      r = Math.sqrt(Math.max(0, 1 - z * z)),
      f = i * 2.39996;
    return norm3([0, 1, 2].map((j) => front[j] * z + (a[j] * Math.cos(f) + b[j] * Math.sin(f)) * r) as V3);
  };
  posted.forEach((k, i) => {
    sim.moveTo(k, spot(i));
    if (s.drops.has(k)) s.dropSlot.add(k);
  });
  // the group's edge, plus a tile's room; a waiting spot inside it takes one
  // of the spiral's spots from the far end instead, round the back
  const edge = Math.cos(Math.min(Math.PI, Math.acos(1 - (posted.length * 2) / M) + room));
  let back = M - 1;
  for (const k of keys) {
    if (posted.includes(k)) continue;
    const p = sim.pos(k);
    if (p[0] * front[0] + p[1] * front[1] + p[2] * front[2] > edge) sim.moveTo(k, spot(Math.max(posted.length, back--)));
  }
}

const cross = (u: V3, v: V3): V3 => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
const norm3 = (v: V3): V3 => {
  const n = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / n, v[1] / n, v[2] / n];
};

// The ripples of energy from songs landing: a quick, thin woosh of light
// sweeping out over the globe in the core's colours, gone in under a second.
function drawRipples(s: Motion, cv: HTMLCanvasElement | null, sim: TileSim, { Rb, L, look }: Live) {
  if (!cv) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const W = Math.round(L.w * dpr),
    H = Math.round(L.h * dpr);
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
  const ctx = cv.getContext("2d");
  const empty = !sim.ripples.length || !s.cam || s.lens !== null || s.coreOn;
  if (!ctx || stayBlank(cv, empty)) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, W, H);
  if (empty) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.lineCap = "butt";
  const night = s.dk > 0.5;
  for (const r of sim.ripples) {
    const age = sim.t - r.t,
      th = age * RIPPLE_SPEED,
      u = age / RIPPLE_LIFE,
      fade = (1 - u) * (1 - u);
    if (th < 0.02) continue;
    // a frame round the landing spot
    const p = r.p,
      a = norm3(Math.abs(p[1]) < 0.9 ? cross([0, 1, 0], p) : cross([1, 0, 0], p)),
      b = cross(p, a);
    // a point on the globe, t radians out from where it landed, toward f
    const at = (t: number, f: number): [number, number, number] => {
      const q: V3 = [0, 1, 2].map((j) => p[j] * Math.cos(t) + (a[j] * Math.cos(f) + b[j] * Math.sin(f)) * Math.sin(t)) as V3;
      const { lat, lon } = latLon(q);
      const v = camV([Math.cos(lat) * Math.sin(lon), -Math.sin(lat), Math.cos(lat) * Math.cos(lon)], s.cam!);
      const z = v[2] * Rb * s.zoom,
        kz = (s.zoom * PERSPECTIVE) / Math.max(1, PERSPECTIVE - z);
      return [L.cx + v[0] * Rb * kz, L.cy + v[1] * Rb * kz, v[2]];
    };
    const ring = (back: number) => {
      const t = Math.max(0.01, th - back),
        pts: [number, number, number][] = [];
      for (let i = 0; i <= 72; i++) pts.push(at(t, (i / 72) * Math.PI * 2));
      return pts;
    };
    if (inkMode()) {
      // the drawn look: a pencilled ring rolling out with a coral one behind
      // it, and a burst of little slam lines round the song as it hits
      const ink = night ? CHALK : INK,
        seed = boil(s.t) * 7 + r.k;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      const near = (pts: [number, number, number][]) => {
        // only the side facing you, split where it turns away
        const runs: [number, number][][] = [];
        let cur: [number, number][] = [];
        for (const q of pts) {
          if (q[2] < 0.02) {
            if (cur.length > 1) runs.push(cur);
            cur = [];
          } else cur.push([q[0], q[1]]);
        }
        if (cur.length > 1) runs.push(cur);
        return runs;
      };
      ctx.globalAlpha = fade;
      ctx.strokeStyle = css(ink);
      ctx.lineWidth = 2 * L.s;
      for (const run of near(ring(0))) wobbly(ctx, run, seed, 1.4 * L.s);
      ctx.strokeStyle = css(CORAL);
      ctx.lineWidth = 1.6 * L.s;
      for (const run of near(ring(0.16))) wobbly(ctx, run, seed + 3, 1.4 * L.s);
      if (age < 0.3) {
        ctx.globalAlpha = 1 - age / 0.3;
        ctx.strokeStyle = css(ink);
        ctx.lineWidth = 2.2 * L.s;
        const r0 = 0.24 + age * 0.5;
        for (let i = 0; i < 8; i++) {
          const f = (i / 8) * Math.PI * 2 + r.k,
            q0 = at(r0, f),
            q1 = at(r0 + 0.1, f);
          if (q0[2] < 0.05) continue;
          ctx.beginPath();
          ctx.moveTo(q0[0], q0[1]);
          ctx.lineTo(q1[0], q1[1]);
          ctx.stroke();
        }
      }
      continue;
    }
    const color = look ? drift(look.colors, s.t * 0.3 + r.t, night ? 0.35 : 0.15) : night ? "rgb(190,225,255)" : "rgb(255,255,255)";
    ctx.strokeStyle = color;
    // a faint wake trailing behind a thin bright edge, near side only
    const passes: [number, number, number][] = [
      [0.12, 7, 0.07],
      [0.05, 3.5, 0.12],
      [0, 1.1, 0.45],
    ];
    for (const [back, width, alpha] of passes) {
      const pts = ring(back);
      ctx.lineWidth = width * L.s;
      for (let i = 1; i < pts.length; i++) {
        const z = (pts[i - 1][2] + pts[i][2]) / 2;
        if (z < -0.05) continue;
        ctx.globalAlpha = alpha * fade * Math.min(1, th * 4) * clamp01(z * 2 + 0.1);
        ctx.beginPath();
        ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
        ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
    }
  }
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------------------
// The tiles. Memoised: their motion and light are written by the frame loop.
// Each one is a 3×3 grid of facets bent to the sphere's curve.
// ---------------------------------------------------------------------------

const GOLD_RIM = "#F2B632";

const TileLayer = memo(function TileLayer({
  tiles,
  half,
  Rb,
  focus,
  els,
  onPick,
  onPress,
}: {
  tiles: TileInfo[];
  half: number;
  Rb: number;
  focus: number | null;
  els: React.RefObject<Map<number, TileEls>>;
  onPick(k: number, wait: boolean): void;
  // a finger going down on a tile (press and hold, on a globe of people)
  onPress?: (k: number, el: HTMLElement) => void;
}) {
  const W = half * 2,
    fs = W / 3,
    r0 = Math.round(0.26 * W);
  // the leader's gold rim: a band along the tile's outer edge with a thin ink
  // line inside it, drawn on the edge facets so it bends with the tile
  const rim = Math.max(2, W * 0.042);
  const rimShadow = (row: number, col: number) => {
    const out: string[] = [];
    const add = (x: number, y: number) => out.push(`inset ${x * rim}px ${y * rim}px 0 ${GOLD_RIM}`, `inset ${x * (rim + 1)}px ${y * (rim + 1)}px 0 rgba(29,36,51,0.6)`);
    if (row === 0) add(0, 1);
    if (row === 2) add(0, -1);
    if (col === 0) add(1, 0);
    if (col === 2) add(-1, 0);
    return out.join(", ") || undefined;
  };
  return tiles.map(({ k, wait, art, label, gold, allGold, flame, dunce, lols, burst }) => {
    if (!els.current.has(k)) els.current.set(k, { box: null, face: null, facets: [], shades: [] });
    const te = els.current.get(k)!;
    const facets = [];
    for (let i = 0; i < 9; i++) {
      const row = Math.floor(i / 3),
        col = i % 3;
      const ov = wait ? 0 : 0.6; // overlap hides hairline seams between facets
      const l0 = col * fs - (col > 0 ? ov : 0),
        t0 = row * fs - (row > 0 ? ov : 0);
      const fw = fs + (col > 0 ? ov : 0) + (col < 2 ? ov : 0),
        fh = fs + (row > 0 ? ov : 0) + (row < 2 ? ov : 0);
      const ox = l0 + fw / 2 - half,
        oy = t0 + fh / 2 - half;
      const edge = "1px solid";
      facets.push(
        <div
          key={i}
          ref={(el) => {
            te.facets[i] = el;
            forget(el);
          }}
          data-facet=""
          data-wait={wait ? "" : undefined}
          data-t={row === 0 ? "" : undefined}
          data-b={row === 2 ? "" : undefined}
          data-l={col === 0 ? "" : undefined}
          data-r={col === 2 ? "" : undefined}
          className="backface-hidden absolute box-border overflow-hidden"
          style={{
            left: l0,
            top: t0,
            width: fw,
            height: fh,
            transform: `translate(${-ox}px,${-oy}px) translateZ(${-Rb}px) rotateY(${(ox / Rb).toFixed(4)}rad) rotateX(${(-oy / Rb).toFixed(4)}rad) translateZ(${Rb}px)`,
            boxShadow: gold && !wait ? rimShadow(row, col) : undefined,
            ...(wait
              ? {
                  borderTop: row === 0 ? edge : undefined,
                  borderBottom: row === 2 ? edge : undefined,
                  borderLeft: col === 0 ? edge : undefined,
                  borderRight: col === 2 ? edge : undefined,
                  borderColor: "transparent",
                }
              : {
                  backgroundImage: art,
                  backgroundSize: `${W}px ${W}px`,
                  backgroundPosition: `${-l0}px ${-t0}px`,
                }),
          }}
        >
          {!wait && (
            <div
              ref={(el) => {
                te.shades[i] = el;
                forget(el);
              }}
              className="absolute inset-0"
            />
          )}
        </div>,
      );
    }
    return (
      <div
        key={k}
        ref={(el) => void (te.box = el)}
        data-flame={flame && !wait ? "" : undefined}
        data-gold={gold && !wait ? "" : undefined}
        className="preserve-3d absolute"
        style={{ left: -half, top: -half, width: W, height: W, transformOrigin: `${half}px ${half}px` }}
      >
        <div
          className="backface-hidden absolute inset-0 opacity-60"
          style={{ transform: "rotateY(180deg)", background: "rgba(13,42,63,0.05)", borderRadius: "26%" }}
        />
        {/* the leaders: the month's #1 wears the gold border (rim above, a warm
            glow behind), the All time #1 the logo's gold crown on its top edge;
            one person can wear both */}
        {/* the longest streak on this globe: the golden flame in the bottom-left corner */}
        {flame && !wait && <StreakEmblem W={W} />}
        {gold && !wait && (
          <div
            aria-hidden
            className="backface-hidden pointer-events-none absolute"
            style={{
              inset: -W * 0.28,
              borderRadius: "40%",
              transform: `translateZ(${(-W * 0.15).toFixed(1)}px)`,
              background: "radial-gradient(closest-side, rgba(255,214,100,0.95), rgba(255,201,74,0.55) 55%, rgba(255,201,74,0) 100%)",
            }}
          />
        )}
        {allGold && !wait && (
          <LeaderCrown
            width={W * 0.5}
            className="backface-hidden pointer-events-none absolute"
            style={{ left: W * 0.25, top: -W * 0.34, transform: "translateZ(4px) rotate(-8deg)" }}
          />
        )}
        {dunce && !wait && (
          <>
            {/* a repeat: the dunce cap on its top edge, the REPEAT tape crossed over it, and the laughs */}
            <span
              aria-hidden
              data-dunce=""
              className="backface-hidden pointer-events-none absolute block"
              style={{ left: W * 0.2, top: -W * 0.72, transform: "translateZ(5px) rotate(-6deg)" }}
            >
              <DunceCap width={W * 0.56} stroke={1.5} />
            </span>
            <span aria-hidden className="backface-hidden pointer-events-none absolute inset-0 block" style={{ transform: "translateZ(3px)" }}>
              <CautionTape size={W} />
            </span>
            <TileLaughs W={W} n={lols ?? 0} burst={burst} />
          </>
        )}
        {focus === k && (
          <div
            className="pointer-events-none absolute inset-0"
            style={{ transform: "translateZ(1.5px)", borderRadius: r0, boxShadow: "inset 0 0 0 3px #D7262B" }}
          />
        )}
        <button
          ref={(el) => {
            te.face = el;
            forget(el);
          }}
          type="button"
          onClick={() => onPick(k, wait)}
          onPointerDown={onPress ? (e) => onPress(k, e.currentTarget) : undefined}
          onContextMenu={onPress ? (e) => e.preventDefault() : undefined}
          aria-label={label}
          className="preserve-3d absolute inset-0 cursor-pointer select-none [-webkit-touch-callout:none]"
        >
          {facets}
        </button>
      </div>
    );
  });
});

// ---------------------------------------------------------------------------
// Small pieces that tick every second on their own, so the Globe doesn't.
// ---------------------------------------------------------------------------

const subscribeSeconds = (cb: () => void) => {
  const id = setInterval(cb, 1000);
  return () => clearInterval(id);
};

function useNow() {
  const sec = useSyncExternalStore(
    subscribeSeconds,
    () => Math.floor(Date.now() / 1000),
    () => null,
  );
  return sec === null ? null : new Date(sec * 1000);
}

function Clock({ color }: { color: string }) {
  const now = useNow();
  return (
    <div className="h-5 text-sm tracking-[0.02em] transition-colors duration-500" style={{ color }}>
      {now &&
        `${now.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" })} · ${now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`}
    </div>
  );
}

// A spot on the globe's curve, as far out as recenter has always sat (0.8R
// across and down), `deg` round from the right-hand side towards the bottom.
// The crown, recenter and Play sit close together along it on the daily Globe.
const ARC = [30, 45, 60] as const;
const anyOf = <T,>(list: T[]): T | undefined => list[Math.floor(Math.random() * list.length)];
// The Play circle's whirl: how many full turns, how long, and how it eases.
type SpinKind = "a" | "b" | "c" | "d";
const SPIN: SpinKind = "a";
const outCubic = (p: number) => 1 - Math.pow(1 - p, 3);
const SPINS: Record<SpinKind, { turns: number; dur: number; ease: (p: number) => number; tumble?: boolean }> = {
  // one quick turn, slowing into its song
  a: { turns: 1, dur: 1100, ease: outCubic },
  // two turns, faster start, longer glide
  b: { turns: 2, dur: 1600, ease: (p) => 1 - Math.pow(1 - p, 4) },
  // wind-up: leans back a touch, then whips round one and a half turns
  c: { turns: 1.5, dur: 1500, ease: (p) => (p < 0.18 ? -0.025 * Math.sin((Math.PI * p) / 0.18) : outCubic((p - 0.18) / 0.82)) },
  // big whirl: three turns with a little tumble, like a spun globe
  d: { turns: 3, dur: 1900, ease: (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)), tumble: true },
};

const MINE_DROP = 16; // px your today tile sits lower on your globe than on the daily Globe

function rim(L: { cx: number; cy: number; R: number; w: number }, deg: number): [number, number] {
  const rr = Math.hypot(0.8 * L.R, 0.8 * L.R),
    a = (deg * Math.PI) / 180;
  return [Math.min(L.cx + rr * Math.cos(a), L.w - 26), L.cy + rr * Math.sin(a)];
}

// the Play circle's button: a hand-drawn red play triangle, soft round corners, thick ink edge,
// a touch right of centre so it looks centred
const PlayDrawn = () => (
  <svg aria-hidden width="25" height="25" viewBox="0 0 24 24" style={{ marginLeft: 1 }}>
    <path d="M6.1 7.4 Q5.7 12 6.1 16.6 Q6.3 20.7 9.9 18.8 Q14.6 16.2 18.9 13.7 Q21.6 12 18.9 10.3 Q14.5 7.7 9.9 5.2 Q6.3 3.3 6.1 7.4Z" fill="#D7262B" stroke="#1D2433" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" />
  </svg>
);

// the crown reminder's red "!": its own little white circle sitting right on
// top of the crown circle, bouncing, so it stands out
function CrownBang() {
  return (
    <span
      data-motion
      aria-hidden
      className="pointer-events-none absolute left-1/2 top-[-27px] -ml-[13px] flex h-[26px] w-[26px] items-center justify-center rounded-full"
      style={{ ...glass(false), animation: "bang-bounce 1s cubic-bezier(.3,0,.5,1) infinite" }}
    >
      <svg width="8" height="17" viewBox="0 0 18 36" className="block overflow-visible">
        <path d="M3.5 3.2Q9 0.6 14.5 3.2L12 22.5Q9 24 6 22.5Z" fill="#ff5e57" stroke="#0D2A3F" strokeWidth="2.8" strokeLinejoin="round" />
        <circle cx="9" cy="30.5" r="3.8" fill="#ff5e57" stroke="#0D2A3F" strokeWidth="2.8" />
      </svg>
    </span>
  );
}

// How many songs are on the Globe today, yours included: a small line under
// the clock.
function SongCount({ n, color }: { n: number; color: string }) {
  return (
    <div className="h-5 text-[13px] tracking-[0.04em] tabular-nums opacity-75 transition-colors duration-500" style={{ color }}>
      {n} {n === 1 ? "song" : "songs"} today
    </div>
  );
}
