"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { formatDay, formatTime, todayIn } from "@/lib/day";
import type { Activity, AddedMe, CrownOn, Friend, MayKnow, Post, Profile } from "@/lib/types";
import type { GlobeApi } from "./api";
import { ChatIcon } from "./Chat";
import { ConnectContacts, FindMeNudge, InviteContacts, fromContacts, useContacts, type ContactsState } from "./Contacts";
import { Tabs } from "./CoreTabs";
import { InviteButton } from "./Invite";
import { SignalCore } from "./SignalCore";
import { SongPlayer, usePreview } from "./Preview";
import { LevelsIcon } from "./Reactions";
import { CrownsSheet, SavesSheet, useLiveCrowns, useLiveSaves } from "./LiveCrowns";
import { NoteMini } from "./OwnStats";
import { GoldCrown } from "./Ranks";
import { Cover, Face, FindBox, FoldHead, SearchIcon, coverRadius, matches, useFold } from "./ui";

type Found = Profile & { following: boolean };

const Kicker = ({ children }: { children: React.ReactNode }) => (
  <div className="px-2 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">{children}</div>
);

// ---------------------------------------------------------------------------
// On your globe: everyone you've added, whoever posted most recently on top,
// then the people who haven't posted yet, by name. When a new song comes in,
// its poster rises to the top and everyone else slides down. Beside each
// one, their streak, their song today (tap to fly to it, or an empty ring if
// they haven't posted) and their core. Anything new since you last looked
// gets marked: a new song gets "new" stamped beside it. It folds up under its header, like a drop-down.
// ---------------------------------------------------------------------------

function GlobeList({
  friends,
  seenBefore,
  onOpen,
  onCore,
  only,
}: {
  friends: Friend[];
  seenBefore: number; // when you last looked, in ms
  onOpen(k: number): void;
  onCore(p: Profile): void;
  only?: (f: Friend) => boolean; // searching: just the friends that match
}) {
  const [unfolded, toggle] = useFold("friends-posted");
  const open = unfolded || Boolean(only);
  const isNew = (at: string | null | undefined) => Boolean(at) && Date.parse(at!) > seenBefore;
  const byName = (a: { f: Friend }, b: { f: Friend }) => a.f.display_name.localeCompare(b.f.display_name);
  const all = friends.map((f, k) => ({ f, k }));
  const byLatest = (a: { f: Friend }, b: { f: Friend }) =>
    a.f.post && b.f.post ? b.f.post.created_at.localeCompare(a.f.post.created_at) : a.f.post ? -1 : b.f.post ? 1 : byName(a, b);
  const shown = all.filter((x) => !x.f.hidden && (!only || only(x.f))).sort(byLatest);
  const rows = useSlide(open ? shown.map((x) => x.f.id).join(" ") : "");
  const posted = shown.filter((x) => x.f.post).length;
  if (!shown.length) return null;

  return (
    <div className="pb-2.5">
      <FoldHead open={open} onToggle={only ? undefined : toggle}>
        {only ? `${shown.length} ${shown.length === 1 ? "friend" : "friends"}` : `Posted today · ${posted} of ${shown.length}`}
      </FoldHead>
      {open &&
        shown.map(({ f, k }) => {
          const p = f.post;
          const back = isNew(f.followed_back_at);
          return (
            <div key={f.id} ref={rows(f.id)} data-motion className="relative flex h-[54px] items-center gap-1 pl-2">
              <PersonButton p={f} onCore={onCore}>
                <Avatar p={f} />
                <div className="flex min-w-0 flex-1 flex-col gap-px">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-semibold">{f.display_name}</span>
                    {Boolean(f.streak) && <Streak days={f.streak!} />}
                    {isNew(p?.created_at) ? <NewStamp /> : back && <NewDot />}
                  </div>
                  <div className="truncate text-[11px] text-muted">
                    {back
                      ? `added you back · ${formatTime(f.followed_back_at!, localZone())}`
                      : p
                        ? `${p.title}${p.artist ? ` · ${p.artist}` : ""}`
                        : "hasn't posted today"}
                  </div>
                </div>
              </PersonButton>
              {p ? (
                <button
                  type="button"
                  onClick={() => onOpen(k)}
                  aria-label={`Open ${f.display_name}'s song, ${p.title}`}
                  className="flex h-11 w-11 flex-none items-center justify-center"
                >
                  <Cover src={p.artwork_url} seed={p.title} size={30} style={{ boxShadow: "0 3px 8px -3px rgba(13,42,63,0.5)" }} />
                </button>
              ) : (
                <span
                  role="img"
                  aria-label={`${f.display_name} hasn't posted today`}
                  className="flex h-11 w-11 flex-none items-center justify-center"
                >
                  <span className="box-border h-[30px] w-[30px] border border-dashed border-muted/70" style={{ borderRadius: coverRadius(30) }} />
                </span>
              )}
              <CoreButton name={f.display_name} onClick={() => onCore(f)} />
            </div>
          );
        })}
    </div>
  );
}

// ---------------------------------------------------------------------------
// The TopTracks tab (on the daily Globe): today's songs as a list, the list view of the Globe. Only
// people who have posted today show up, newest song on top (it rises in and
// the rest slide down). Each row leads with the cover and the song, then who
// picked it, their streak and when. Tap anywhere on the row to fly to the
// song on the Globe; the play button on the right plays its clip right here
// (tap again to pause). Their core is a tap away on the song's card. Below,
// "Add to my globe" looks people up to add. Everyone you follow, who added you
// and finding friends live in My Core, under People.
// Your own song of the day sits above them all, in the same row look: tap it
// to fly to your card. Before you've posted, that spot asks for today's song.
// ---------------------------------------------------------------------------

export function GlobeTab({
  api,
  me,
  friends,
  addedMe,
  seenBefore,
  onOpen,
  onAddBack,
  onFollowed,
  onCore,
  onMessage,
  onHide,
  mine,
  onOpenMine,
  onPost,
  activity = [],
}: {
  api: GlobeApi;
  me: Profile;
  friends: Friend[];
  activity?: Activity[]; // likes and notes on your song today
  mine: Post | null; // your song today, once it's on the Globe
  onOpenMine(): void; // fly to your own card
  onPost(): void; // pick today's song
  addedMe: AddedMe[];
  seenBefore: number;
  onOpen(k: number): void;
  onAddBack(p: AddedMe): Promise<string | null>;
  onFollowed(f: Friend): void;
  onCore(p: Profile): void;
  onMessage(p: Profile): void; // open a conversation with them in the chat
  onHide(f: Friend, hide: boolean): Promise<string | null>; // take them off your globe, or put them back
}) {
  const shown = friends
    .map((f, k) => ({ f, k }))
    .filter((x) => !x.f.hidden && x.f.post)
    .sort((a, b) => b.f.post!.created_at.localeCompare(a.f.post!.created_at));
  const rows = useSlide(shown.map((x) => x.f.id).join(" "));
  const zone = localZone();
  const pv = usePreview();
  const addRef = useRef<HTMLDivElement>(null);
  const [addOpen, setAddOpen] = useState(true);
  const [songsOpen, setSongsOpen] = useState(true);
  const playing = pv.shuffle ? null : pv.track;
  const play = (p: Post, k: number) => {
    if (playing?.post.id === p.id) return pv.toggle();
    if (p.preview_url) pv.play(`song-${p.id}`, p.preview_url, undefined, p);
    else onOpen(k); // no clip: the song's card has the Spotify player
  };
  return (
    <div className="flex-1 overflow-y-auto px-2.5 pb-4">
      <MyTrack api={api} mine={mine} me={me} zone={zone} playing={playing} activity={activity} seenBefore={seenBefore} onOpen={onOpenMine} onPost={onPost} onPlay={(p) => {
        if (playing?.post.id === p.id) return pv.toggle();
        if (p.preview_url) pv.play(`song-${p.id}`, p.preview_url, undefined, p);
        else onOpenMine();
      }} />
      {shown.length ? (
        <>
          <div className="flex items-center justify-between pr-1">
            <button
              type="button"
              onClick={() => setSongsOpen(!songsOpen)}
              aria-expanded={songsOpen}
              className="flex min-w-0 items-center whitespace-nowrap gap-1.5 px-2 pb-1.5 pt-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-muted"
            >
              Today&apos;s songs · {shown.length} of {friends.filter((f) => !f.hidden).length}
              <Chevron open={songsOpen} />
            </button>
            {/* jumps down to "Add to my globe" and opens the keyboard */}
            <button
              type="button"
              onClick={() => {
                const el = addRef.current;
                if (!addOpen) flushSync(() => setAddOpen(true));
                el?.scrollIntoView({ behavior: "smooth", block: "start" });
                el?.querySelector("input")?.focus({ preventScroll: true });
              }}
              className="flex h-8 flex-none items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[11px] font-semibold text-accent"
            >
              <PlusIcon />
              Add people
            </button>
          </div>
          {songsOpen && shown.map(({ f, k }) => {
            const p = f.post!;
            return (
              <div
                key={f.id}
                ref={rows(f.id)}
                data-motion
                className="relative flex items-center gap-1 rounded-[18px] py-1 pl-1.5"
              >
                <button
                  type="button"
                  onClick={() => onOpen(k)}
                  aria-label={`Open ${f.display_name}'s song, ${p.title}${p.artist ? ` by ${p.artist}` : ""}`}
                  className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
                >
                  <Cover
                    src={p.artwork_url}
                    seed={p.title}
                    size={56}
                    style={{ boxShadow: "0 6px 14px -6px rgba(13,42,63,0.55)" }}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[15px] font-semibold leading-tight">{p.title}</span>
                      {Date.parse(p.created_at) > seenBefore && <NewStamp />}
                    </div>
                    {p.artist && <div className="truncate text-xs text-muted">{p.artist}</div>}
                    <div className="flex min-w-0 items-center gap-1.5 pt-0.5">
                      <Face p={f} size={18} />
                      <span className="truncate text-[11px] font-semibold">{f.display_name}</span>
                      {Boolean(f.streak) && <Streak days={f.streak!} />}
                      <span className="flex-none text-[11px] text-muted">· {formatTime(p.created_at, zone)}</span>
                    </div>
                  </div>
                </button>
                {(() => {
                  const on = playing?.post.id === p.id && !playing.paused;
                  return (
                    <button
                      type="button"
                      onClick={() => play(p, k)}
                      aria-label={`${on ? "Pause" : "Play"} ${p.title}`}
                      aria-pressed={on}
                      className="flex h-11 w-11 flex-none items-center justify-center"
                    >
                      <span
                        className={`flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-card-ink/70 text-card-ink ${on ? "bg-card-ink/[0.08]" : ""}`}
                      >
                        {on ? <RowPause /> : <RowPlay />}
                      </span>
                    </button>
                  );
                })()}
              </div>
            );
          })}
        </>
      ) : (
        <div className="px-2 pb-2 pt-2 text-[13px] leading-snug text-muted">
          {friends.length
            ? "No one has posted yet today. Their songs show up here as they come in."
            : "No one on your globe yet. Look people up below, or tap Invite to send your link."}
        </div>
      )}
      <AddToGlobe
        globers={
          friends.length > 0 && (
            <MyGlobers friends={friends} onOpen={onOpen} onCore={onCore} onMessage={onMessage} onHide={onHide} />
          )
        }
        open={addOpen}
        onToggle={() => setAddOpen(!addOpen)}
        boxRef={addRef}
        api={api}
        me={me}
        friends={friends}
        addedMe={addedMe}
        onAddBack={onAddBack}
        onFollowed={onFollowed}
        onCore={onCore}
      />
    </div>
  );
}

// Your track of the day, at the top of the TopTracks tab. Posted: your song in
// the same row look as everyone else's (tap to fly to your card, play on the
// right). Not yet: an empty dashed cover and a red + to pick today's song.
function MyTrack({
  api,
  mine,
  me,
  zone,
  playing,
  activity,
  seenBefore,
  onOpen,
  onPost,
  onPlay,
}: {
  api: GlobeApi;
  mine: Post | null;
  activity: Activity[]; // likes and notes on it today
  seenBefore: number; // when you last opened this tab, in ms
  me: Profile;
  zone: string;
  playing: { post: Post; paused: boolean } | null;
  onOpen(): void;
  onPost(): void;
  onPlay(p: Post): void;
}) {
  const on = !!mine && playing?.post.id === mine.id && !playing.paused;
  // who's crowned it so far, live (LiveCrowns.tsx)
  const crowns = useLiveCrowns(api, mine && !mine.repeat ? mine.id : null);
  const [crownsOpen, setCrownsOpen] = useState(false);
  // and who saved it to their Globe
  const saves = useLiveSaves(api, mine ? mine.id : null);
  const [savesOpen, setSavesOpen] = useState(false);
  return (
    <div className="mb-1 border-b border-card-ink/10 pb-2">
      <div className="px-2 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
        Your TopTrack today
      </div>
      {mine ? (
        <div className="relative flex items-center gap-1 rounded-[18px] py-1 pl-1.5">
          <button
            type="button"
            onClick={onOpen}
            aria-label={`Open your song, ${mine.title}${mine.artist ? ` by ${mine.artist}` : ""}`}
            className="flex min-w-0 flex-1 items-center gap-3 py-1 text-left"
          >
            <Cover
              src={mine.artwork_url}
              seed={mine.title}
              size={56}
              style={{ boxShadow: "0 6px 14px -6px rgba(13,42,63,0.55)" }}
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-[15px] font-semibold leading-tight">{mine.title}</span>
              {mine.artist && <div className="truncate text-xs text-muted">{mine.artist}</div>}
              <div className="flex min-w-0 items-center gap-1.5 pt-0.5">
                <Face p={me} size={18} />
                <span className="truncate text-[11px] font-semibold">You</span>
                <span className="flex-none text-[11px] text-muted">· {formatTime(mine.created_at, zone)}</span>
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={() => onPlay(mine)}
            aria-label={`${on ? "Pause" : "Play"} ${mine.title}`}
            aria-pressed={on}
            className="flex h-11 w-11 flex-none items-center justify-center"
          >
            <span
              className={`flex h-9 w-9 items-center justify-center rounded-full border-[1.5px] border-card-ink/70 text-card-ink ${on ? "bg-card-ink/[0.08]" : ""}`}
            >
              {on ? <RowPause /> : <RowPlay />}
            </span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onPost}
          aria-label="Pick today's song"
          className="flex w-full items-center gap-3 rounded-[18px] py-2 pl-1.5 pr-1 text-left"
        >
          <span
            className="box-border flex h-14 w-14 flex-none items-center justify-center border-[1.5px] border-dashed border-muted/70"
            style={{ borderRadius: coverRadius(56) }}
          />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-[15px] font-semibold leading-tight">Pick today&apos;s song</span>
            <span className="text-xs leading-snug text-muted">The one that set your vibe today.</span>
          </span>
          <span className="flex h-11 w-11 flex-none items-center justify-center">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-white shadow-[0_6px_14px_-6px_rgba(13,42,63,0.55)]">
              <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </span>
          </span>
        </button>
      )}
      {mine && (
        <OnYourSong
          activity={activity}
          crowns={mine.repeat ? null : crowns}
          saves={saves}
          seenBefore={seenBefore}
          onMine={onOpen}
          onCrowns={() => setCrownsOpen(true)}
          onSaves={() => setSavesOpen(true)}
        />
      )}
      {crownsOpen && mine && <CrownsSheet list={crowns} title={mine.title} onClose={() => setCrownsOpen(false)} />}
      {savesOpen && mine && <SavesSheet list={saves} title={mine.title} onClose={() => setSavesOpen(false)} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// On your song: right under your TopTrack today, everything people did with
// it, newest first: who liked it, who left a note (and what it says), who
// saved it to their Globe, who crowned it. Anything since you last opened
// this tab gets the red dot. The first five show; the rest are a tap away. Folds up under its header like the rest.
// ---------------------------------------------------------------------------

type Happened = { id: string; kind: "feel" | "note" | "crown" | "save"; at: string; user: Profile; body?: string };
const FIRST = 5;

function OnYourSong({
  activity,
  crowns,
  saves,
  seenBefore,
  onMine,
  onCrowns,
  onSaves,
}: {
  activity: Activity[];
  crowns: CrownOn[] | null;
  saves: CrownOn[] | null;
  seenBefore: number;
  onMine(): void;
  onCrowns(): void;
  onSaves(): void;
}) {
  const [open, toggle] = useFold("toptracks-onsong");
  const [all, setAll] = useState(false);
  const list: Happened[] = [
    ...activity.map((a) => ({ id: a.id, kind: a.kind, at: a.at, user: a.user, body: a.body })),
    ...(crowns ?? []).map((c) => ({ id: `c-${c.by.id}`, kind: "crown" as const, at: c.at, user: c.by })),
    ...(saves ?? []).map((c) => ({ id: `s-${c.by.id}`, kind: "save" as const, at: c.at, user: c.by })),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const fresh = list.filter((a) => Date.parse(a.at) > seenBefore).length;
  const shown = all ? list : list.slice(0, FIRST);
  const zone = localZone();
  return (
    <div className="pt-1">
      <FoldHead open={open} onToggle={toggle}>
        On your song{list.length ? ` · ${list.length}` : ""}
        {fresh > 0 && <span className="ml-1.5 text-accent">{fresh} new</span>}
      </FoldHead>
      {open &&
        (list.length ? (
          <>
            {shown.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={a.kind === "crown" ? onCrowns : a.kind === "save" ? onSaves : onMine}
                className="flex min-h-[48px] w-full items-center gap-3 rounded-[14px] px-2 py-1.5 text-left"
              >
                <span className="relative flex-none">
                  <Avatar p={a.user} />
                  <span className="absolute -bottom-1 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white text-accent shadow-[0_1px_3px_rgba(13,42,63,0.25)]">
                    {a.kind === "feel" ? (
                      <LevelsIcon on size={11} />
                    ) : a.kind === "crown" ? (
                      <GoldCrown width={13} />
                    ) : a.kind === "save" ? (
                      <SignalCore still className="h-[13px] w-[13px]" />
                    ) : (
                      <NoteMini size={11} />
                    )}
                  </span>
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-px">
                  <div className="truncate text-sm">
                    <span className="font-semibold">{a.user.display_name}</span>
                    {a.kind === "feel"
                      ? " liked it"
                      : a.kind === "crown"
                        ? " crowned it"
                        : a.kind === "save"
                          ? " saved it"
                          : " left a note"}
                  </div>
                  {a.body && <div className="line-clamp-2 text-[12px] leading-snug text-muted">“{a.body}”</div>}
                </div>
                <div className="flex-none text-[10px] text-muted">{formatTime(a.at, zone)}</div>
                {Date.parse(a.at) > seenBefore ? <NewDot /> : <span aria-hidden className="w-2 flex-none" />}
              </button>
            ))}
            {list.length > FIRST && (
              <button type="button" onClick={() => setAll(!all)} className="mx-2 mt-0.5 h-8 text-xs font-semibold text-accent-deep">
                {all ? "Show less" : `Show all ${list.length}`}
              </button>
            )}
          </>
        ) : (
          <div className="px-2 pb-1 text-[12px] leading-snug text-muted">
            Likes, notes, saves and crowns on your song show up here as they come in.
          </div>
        ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// My Globers: everyone on your globe, by name, between the search ("Add to my
// globe") and people you may know. Starts folded up.
// Beside each one, four little line icons: message them (only once they've
// added you back, since chat is for mutual friends), go to their core, go to
// their song (only if they've posted today) and hide them from your globe.
// Someone you've hidden stays in the list, faded, with an eye to bring them
// back, so a mis-tap is one tap to undo. Folds up under its header.
// ---------------------------------------------------------------------------

function MyGlobers({
  friends,
  onOpen,
  onCore,
  onMessage,
  onHide,
}: {
  friends: Friend[];
  onOpen(k: number): void;
  onCore(p: Profile): void;
  onMessage(p: Profile): void;
  onHide(f: Friend, hide: boolean): Promise<string | null>;
}) {
  const [open, setOpen] = useState(false); // folded until you want it
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const all = friends.map((f, k) => ({ f, k })).sort((a, b) => a.f.display_name.localeCompare(b.f.display_name));
  const hiddenN = friends.filter((f) => f.hidden).length;
  const toggle = async (f: Friend) => {
    setBusy(f.id);
    setError(null);
    const e = await onHide(f, !f.hidden);
    setBusy(null);
    if (e) setError(e);
  };
  return (
    <div className="mt-2 border-t border-card-ink/10 pt-3">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="flex w-full items-center gap-2 px-2 pb-1 text-left"
      >
        <span className="display text-[17px] leading-tight">My Globers</span>
        <span className="text-[11px] font-semibold text-muted">
          {friends.length}
          {hiddenN > 0 && ` · ${hiddenN} hidden`}
        </span>
        <span className="ml-auto pr-1 text-muted">
          <Chevron open={open} />
        </span>
      </button>
      {error && <p className="px-2 pt-1 text-xs text-accent-deep">{error}</p>}
      {open && (
        <div className="pt-1">
          {all.map(({ f, k }) => {
            const first = f.display_name.split(" ")[0];
            const off = f.hidden;
            return (
              <div key={f.id} className="flex h-[52px] items-center gap-0.5 pl-2">
                <button
                  type="button"
                  onClick={() => onCore(f)}
                  aria-label={`Open ${f.display_name}'s globe`}
                  className={`flex min-w-0 flex-1 items-center gap-2.5 self-stretch text-left ${off ? "opacity-45" : ""}`}
                >
                  <Face p={f} size={30} />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-[13px] font-semibold leading-tight">{f.display_name}</span>
                    <span className="truncate text-[11px] text-muted">{off ? "hidden" : `@${f.username}`}</span>
                  </span>
                </button>
                <RowIcon
                  label={f.follows_me ? `Message ${first}` : `You can message ${first} once they add you back`}
                  disabled={!f.follows_me || off}
                  onClick={() => onMessage(f)}
                >
                  <ChatIcon size={15} />
                </RowIcon>
                <RowIcon label={`Go to ${first}'s globe`} disabled={false} onClick={() => onCore(f)}>
                  <SignalCore className="h-[15px] w-[15px]" />
                </RowIcon>
                {f.post && !off ? (
                  <RowIcon label={`Go to ${first}'s song, ${f.post.title}`} disabled={false} onClick={() => onOpen(k)}>
                    <NoteIcon />
                  </RowIcon>
                ) : (
                  // keeps the columns lined up; nothing to go to yet
                  <span aria-hidden className="h-10 w-9 flex-none" />
                )}
                <RowIcon
                  label={off ? `Show ${first} on your globe again` : `Hide ${first} from your globe`}
                  disabled={busy === f.id}
                  pressed={off}
                  onClick={() => toggle(f)}
                >
                  {off ? <EyeIcon /> : <EyeOffIcon />}
                </RowIcon>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// a small round navy line button, like the song card's
function RowIcon({
  label,
  disabled,
  pressed,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  pressed?: boolean;
  onClick(): void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className="flex h-10 w-9 flex-none items-center justify-center text-card-ink disabled:opacity-25"
    >
      <span
        className={`flex h-[30px] w-[30px] items-center justify-center rounded-full border-[1.4px] border-card-ink/60 ${pressed ? "bg-card-ink/[0.08]" : ""}`}
      >
        {children}
      </span>
    </button>
  );
}

const line = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};
const NoteIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" {...line}>
    <path d="M9 18V5.5l10-2v12.5" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="16.5" cy="16" r="2.5" />
  </svg>
);
const EyeOffIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" {...line}>
    <path d="M10.6 5.1A9.7 9.7 0 0 1 12 5c5.5 0 9 5.5 9.5 7-.3.8-1.2 2.3-2.6 3.7M6.6 6.6C4.4 8 3 10.4 2.5 12c.5 1.5 4 7 9.5 7 1.8 0 3.4-.6 4.7-1.4" />
    <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    <path d="M3.5 3.5l17 17" />
  </svg>
);
const EyeIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" {...line}>
    <path d="M2.5 12c.5-1.5 4-7 9.5-7s9 5.5 9.5 7c-.5 1.5-4 7-9.5 7s-9-5.5-9.5-7z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

// The TopTracks tab's second half: look people up by name or username and add
// them. Before you type, it offers whoever added you (Add back) and a few
// people you may know.
function AddToGlobe({
  globers,
  open,
  onToggle,
  boxRef,
  api,
  me,
  friends,
  addedMe,
  onAddBack,
  onFollowed,
  onCore,
}: {
  globers: React.ReactNode; // My Globers, which sits between the search and who you may know
  open: boolean;
  onToggle(): void;
  boxRef: React.Ref<HTMLDivElement>;
  api: GlobeApi;
  me: Profile;
  friends: Friend[];
  addedMe: AddedMe[];
  onAddBack(p: AddedMe): Promise<string | null>;
  onFollowed(f: Friend): void;
  onCore(p: Profile): void;
}) {
  const [q, setQ] = useState("");
  const [knowOpen, setKnowOpen] = useState(true);
  const [found, setFound] = useState<Found[] | null>(null);
  const [known, setKnown] = useState<MayKnow[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searching = Boolean(q.trim());

  useEffect(() => {
    let live = true;
    api.mayKnow?.().then((r) => live && setKnown(r)).catch(() => {});
    return () => {
      live = false;
    };
  }, [api]);

  useEffect(() => {
    if (!searching) return;
    let live = true;
    const t = setTimeout(() => {
      api.searchPeople(q).then((r) => live && setFound(r));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, searching, api]);

  const onGlobe = new Set(friends.map((f) => f.id));
  const asked = new Map(addedMe.map((p) => [p.id, p]));
  const shared = new Map(known.map((p) => [p.id, p.mutuals]));
  const contacts = useContacts(api);
  // everyone from your contacts, then a few friends of friends
  const suggestions = peopleYouMayKnow(known, contacts, onGlobe, asked);
  const fromC = suggestions.filter((x) => contacts.matches.has(x.p.id)).length;
  const mayKnow = suggestions.slice(0, Math.max(5, fromC + 3));
  const results = found?.filter((p) => !p.following && !onGlobe.has(p.id));

  const add = async (p: Profile) => {
    setBusy(p.id);
    setError(null);
    const them = asked.get(p.id);
    const e = them ? await onAddBack(them) : await api.follow(p.id).then((r) => (r.friend ? (onFollowed(r.friend), null) : (r.error ?? "Couldn't add them. Try again.")));
    setBusy(null);
    if (e) setError(e);
  };
  const row = (p: Profile, sub: string) => (
    <PersonRow
      key={p.id}
      p={p}
      sub={sub}
      mutuals={shared.get(p.id)}
      addLabel={asked.has(p.id) ? "Add back" : "Add"}
      busy={busy === p.id}
      onAdd={() => add(p)}
      onCore={onCore}
    />
  );

  const suggest = !searching && (addedMe.length > 0 || mayKnow.length > 0 || contacts.connected);

  return (
    <>
      <div ref={boxRef} className="mt-3 scroll-mt-2 border-t border-card-ink/10 pt-3">
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={open}
          className="flex w-full items-center gap-2 px-2 pb-2 text-left"
        >
          <span className="display text-[17px] leading-tight">Add to my globe</span>
          <span className="ml-auto pr-1 text-muted">
            <Chevron open={open} />
          </span>
        </button>
        {open && (
          <>
            <label className="mx-1 flex h-[46px] items-center gap-2 rounded-[23px] border border-card-ink/12 bg-card-ink/[0.04] px-3.5">
              <SearchIcon />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name or @username"
                aria-label="Look people up by name or username"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70"
              />
            </label>
            {error && <p className="px-3 pt-2 text-xs text-accent-deep">{error}</p>}
            {searching && (
              <div className="pt-1.5">
                {results?.map((p) => {
                  const c = contacts.matches.get(p.id);
                  return row(p, c ? fromContacts(c.savedAs) : asked.has(p.id) ? `@${p.username} · added you` : `@${p.username}`);
                })}
                {results && !results.length && (
                  <div className="px-2.5 py-[18px] text-[13px] text-muted">
                    {found?.length ? "They're already on your globe" : "No one by that name yet"}
                  </div>
                )}
              </div>
            )}
            {!searching && <ConnectContacts c={contacts} className="mt-2.5" />}
          </>
        )}
      </div>
      {globers}
      {suggest && (
        <div className="mt-2 border-t border-card-ink/10 pt-3">
          <button
            type="button"
            onClick={() => setKnowOpen(!knowOpen)}
            aria-expanded={knowOpen}
            className="flex w-full items-center gap-2 px-2 pb-1 text-left"
          >
            <span className="display text-[17px] leading-tight">People you may know</span>
            <span className="text-[11px] font-semibold text-muted">{addedMe.length + mayKnow.length}</span>
            <span className="ml-auto pr-1 text-muted">
              <Chevron open={knowOpen} />
            </span>
          </button>
          {knowOpen && (
            <div className="pt-1">
              {addedMe.length > 0 && (
                <>
                  <Kicker>Added you · {addedMe.length}</Kicker>
                  {addedMe.map((p) => {
                    const c = contacts.matches.get(p.id);
                    return row(p, c ? fromContacts(c.savedAs) : `@${p.username}`);
                  })}
                </>
              )}
              {mayKnow.length > 0 && (
                <>
                  {addedMe.length > 0 && <Kicker>You may know</Kicker>}
                  {mayKnow.map(({ p, line }) => row(p, line))}
                </>
              )}
              <FindMeNudge api={api} c={contacts} />
              <InviteContacts c={contacts} username={me.username} firstName={me.display_name.split(" ")[0]} />
            </div>
          )}
        </div>
      )}
    </>
  );
}

// navy line icons, like the song card's buttons
const RowPlay = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" style={{ marginLeft: 2 }}>
    <path d="M7 4.8v14.4a.6.6 0 0 0 .9.5l11.6-7.2a.6.6 0 0 0 0-1L7.9 4.3a.6.6 0 0 0-.9.5z" />
  </svg>
);
const RowPause = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <path d="M8.5 5v14M15.5 5v14" />
  </svg>
);

// Slides rows to their new places when the order changes: whoever just posted
// rises to the top (over the others) and everyone above them slides down one.
// Keeps moving with Reduce Motion on, like the song's buttons (data-motion).
function useSlide(order: string) {
  const els = useRef(new Map<string, HTMLElement>());
  const tops = useRef(new Map<string, number>());
  const refs = useRef(new Map<string, (el: HTMLElement | null) => void>());
  useLayoutEffect(() => {
    const before = tops.current;
    const after = new Map<string, number>();
    for (const [id, el] of els.current) after.set(id, el.offsetTop);
    tops.current = after;
    if (!before.size) return; // first open: no slide
    for (const [id, el] of els.current) {
      const from = before.get(id);
      const to = after.get(id)!;
      if (from === undefined || from === to) continue;
      const rising = from > to;
      el.style.zIndex = rising ? "2" : "";
      el.animate(
        rising
          ? [
              { transform: `translateY(${from - to}px)`, offset: 0 },
              { transform: `translateY(${(from - to) * 0.35}px) scale(1.03)`, offset: 0.55 },
              { transform: "translateY(0) scale(1)", offset: 1 },
            ]
          : [{ transform: `translateY(${from - to}px)` }, { transform: "translateY(0)" }],
        { duration: rising ? 720 : 560, delay: rising ? 0 : 60, easing: "cubic-bezier(.2,.8,.2,1)" },
      ).onfinish = () => (el.style.zIndex = "");
    }
  }, [order]);
  return (id: string) => {
    let ref = refs.current.get(id);
    if (!ref) {
      ref = (el) => (el ? els.current.set(id, el) : els.current.delete(id));
      refs.current.set(id, ref);
    }
    return ref;
  };
}

// Days in a row someone has posted, counting today.
function Streak({ days }: { days: number }) {
  return (
    <span
      title={`${days}-day streak`}
      aria-label={`${days}-day streak`}
      className="flex flex-none items-center gap-0.5 text-[11px] font-semibold tabular-nums text-accent"
    >
      <svg width="10" height="12" viewBox="0 0 10 12" fill="none" aria-hidden>
        <path
          d="M5 11.2c2.2 0 3.8-1.5 3.8-3.6 0-2.4-2-3.6-2.4-6.1C5 2.6 4.4 4 4.6 5.3 3.8 4.9 3.4 4.1 3.3 3.3 1.9 4.5 1.2 6 1.2 7.6c0 2.1 1.6 3.6 3.8 3.6Z"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
      {days}
    </span>
  );
}

// People whose songs you've hidden: still friends, just off your globe.
function Hidden({
  people,
  onShow,
  onCore,
}: {
  people: Friend[];
  onShow(f: Friend): Promise<string | null>;
  onCore(p: Profile): void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, toggle] = useFold("friends-hidden");
  const show = async (f: Friend) => {
    setBusy(f.id);
    setError(null);
    const e = await onShow(f);
    setBusy(null);
    if (e) setError(e);
  };
  return (
    <div className="pt-2.5">
      <FoldHead open={open} onToggle={toggle}>
        Hidden from your globe · {people.length}
      </FoldHead>
      {open && people.map((f) => (
        <div key={f.id} className="flex h-[50px] items-center gap-3 px-2">
          <PersonButton p={f} onCore={onCore}>
            <Avatar p={f} muted />
            <div className="min-w-0 flex-1 truncate text-sm text-muted">{f.display_name}</div>
          </PersonButton>
          <button
            type="button"
            onClick={() => show(f)}
            disabled={busy === f.id}
            aria-label={`Show ${f.display_name}'s songs again`}
            className="h-[30px] flex-none rounded-[15px] bg-card-ink/[0.06] px-3 text-xs font-semibold disabled:opacity-60"
          >
            Show
          </button>
        </div>
      ))}
      {error && <p className="px-2 pt-1 text-xs text-accent-deep">{error}</p>}
    </div>
  );
}

const Avatar = ({ p, muted = false }: { p: Profile; muted?: boolean }) => (
  <Face p={p} className={muted ? "opacity-50" : ""} />
);

// Tapping a person opens their core: every song they've shared, by month.
const PersonButton = ({ p, onCore, children }: { p: Profile; onCore(p: Profile): void; children: React.ReactNode }) => (
  <button
    type="button"
    onClick={() => onCore(p)}
    aria-label={`Open ${p.display_name}'s globe`}
    className="flex min-w-0 flex-1 items-center gap-3 self-stretch text-left"
  >
    {children}
  </button>
);

const CoreButton = ({ name, onClick }: { name: string; onClick(): void }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={`Open ${name}'s globe`}
    className="flex h-11 w-11 flex-none items-center justify-center rounded-full"
  >
    <SignalCore className="h-[20px] w-[20px]" />
  </button>
);

// times of things done to you read in your own clock
const localZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

const NewDot = () => <span aria-hidden className="h-2 w-2 flex-none rounded-full bg-accent" />;

// A song that came in since you last looked: "new" in small red letters, in
// the TopTrack wordmark's font, turned 45° clockwise like it was stamped on.
const NewStamp = () => (
  <span
    className="mx-0.5 flex-none select-none text-[11px] lowercase leading-none text-accent"
    style={{ fontFamily: "var(--font-londrina), 'Londrina Solid', sans-serif", transform: "rotate(45deg)", letterSpacing: "0.02em" }}
  >
    new
  </span>
);

const PlusIcon = () => (
  <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
    <path d="M12 5v14M5 12h14" />
  </svg>
);

const Chevron = ({ open }: { open: boolean }) => (
  <svg
    aria-hidden
    width="10"
    height="10"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    className={`flex-none transition-transform duration-200 ${open ? "rotate-180" : ""}`}
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);

const mutualText = (n: number) => `${n} mutual friend${n === 1 ? "" : "s"}`;

// One person you could add. Their picture and the core beside them open their
// core (anyone's core can be opened, friend or not). If you share friends,
// tapping their name shows who.
function PersonRow({
  p,
  sub,
  mutuals = [],
  dot = false,
  addLabel,
  busy,
  onAdd,
  onCore,
}: {
  p: Profile;
  sub: string;
  mutuals?: Profile[];
  dot?: boolean;
  addLabel: string;
  busy: boolean;
  onAdd(): void;
  onCore(p: Profile): void;
}) {
  const [open, setOpen] = useState(false);
  const has = mutuals.length > 0;
  return (
    <div className={`rounded-[18px] transition-colors ${open ? "bg-card-ink/[0.045]" : ""}`}>
      <div className="flex h-[54px] items-center gap-2.5 px-2">
        <button
          type="button"
          onClick={() => onCore(p)}
          aria-label={`Open ${p.display_name}'s globe`}
          className="relative flex-none"
        >
          <Avatar p={p} />
          {/* the little core says: tap for their core */}
          <span className="absolute -bottom-0.5 -right-1 flex h-[18px] w-[18px] items-center justify-center rounded-full bg-card shadow-[0_1px_4px_rgba(13,42,63,0.25)]">
            <SignalCore className="h-3 w-3" />
          </span>
        </button>
        <button
          type="button"
          onClick={() => (has ? setOpen(!open) : onCore(p))}
          aria-expanded={has ? open : undefined}
          aria-label={has ? `${p.display_name}, ${mutualText(mutuals.length)}. Show who` : `Open ${p.display_name}'s globe`}
          className="flex min-w-0 flex-1 flex-col gap-px self-stretch justify-center pl-1 text-left"
        >
          <span className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold">{p.display_name}</span>
            {dot && <NewDot />}
          </span>
          <span className="flex min-w-0 items-center gap-1 text-[11px] text-muted">
            <span className="truncate">{sub}</span>
            {has && <Chevron open={open} />}
          </span>
        </button>
        <button
          type="button"
          onClick={onAdd}
          disabled={busy}
          aria-label={`${addLabel} ${p.display_name}`}
          className="flex h-[34px] flex-none items-center gap-1.5 rounded-[17px] bg-accent px-3.5 text-xs font-semibold text-white disabled:opacity-60"
        >
          <PlusIcon />
          {addLabel}
        </button>
      </div>
      {open && (
        <div className="rise-in px-3 pb-3 pt-0.5">
          <div className="pb-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
            Friends with you both
          </div>
          <div className="flex flex-wrap gap-1.5">
            {mutuals.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onCore(m)}
                aria-label={`Open ${m.display_name}'s globe`}
                className="flex h-8 items-center gap-1.5 rounded-full border border-card-ink/10 bg-card-ink/[0.03] pl-1 pr-3 text-xs font-medium"
              >
                <Face p={m} size={24} />
                {m.display_name}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => onCore(p)}
            className="mt-2.5 flex h-9 items-center gap-2 rounded-full pr-2 text-xs font-semibold text-accent"
          >
            <SignalCore className="h-4 w-4" />
            See {p.display_name.split(" ")[0]}&apos;s globe
          </button>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Friends: in My Globe's Friends tab (your own globe), two sub-tabs.
//   Friends: everyone on your globe (who has posted today and who hasn't),
//     and anyone whose songs you've hidden. (Likes and notes on your song
//     moved under your song in the daily Globe's TopTracks tab.)
//   Add: a search by name or username, Connect contacts, then People you may
//     know: who added you, people from your contacts (marked as such, with the
//     name you saved them under), and friends of friends. Below that, the
//     contacts who aren't here yet, to invite.
// Every section folds up under its header, and stays how you left it.
// ---------------------------------------------------------------------------

export function FriendsTab({
  api,
  me,
  friends,
  addedMe,
  seenBefore,
  onShow,
  onOpen,
  onAddBack,
  onFollowed,
  onCore,
  onInviteStory,
  inline = false,
  startAdd = false,
}: {
  api: GlobeApi;
  me: Profile;
  friends: Friend[];
  addedMe: AddedMe[];
  seenBefore: number;
  onShow(f: Friend): Promise<string | null>;
  onOpen(k: number): void; // fly to a friend's song
  onAddBack(p: AddedMe): Promise<string | null>;
  onFollowed(f: Friend): void;
  onCore(p: Profile): void;
  onInviteStory?(): void; // make an invite Story
  inline?: boolean; // inside My Globe's tab, which scrolls itself
  startAdd?: boolean; // open on Add (from the "Find my friends" card)
}) {
  const [sub, setSub] = useState<"friends" | "add">(startAdd ? "add" : "friends");
  const [askedAdd, setAskedAdd] = useState(startAdd);
  if (startAdd !== askedAdd) {
    setAskedAdd(startAdd);
    if (startAdd) setSub("add");
  }
  const [q, setQ] = useState("");
  const [mineQ, setMineQ] = useState(""); // looking through your own friends
  const [found, setFound] = useState<Found[] | null>(null);
  const [known, setKnown] = useState<MayKnow[] | null>(api.mayKnow ? null : []);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const contacts = useContacts(api);
  const [addedOpen, toggleAdded] = useFold("add-added");
  const [knownOpen, toggleKnown] = useFold("add-known");
  const isNew = (at: string) => Date.parse(at) > seenBefore;
  const searching = Boolean(q.trim());

  useEffect(() => {
    let live = true;
    api.mayKnow?.().then((r) => live && setKnown(r)).catch(() => live && setKnown([]));
    return () => {
      live = false;
    };
  }, [api]);

  useEffect(() => {
    if (!searching) return;
    let live = true;
    const t = setTimeout(() => {
      api.searchPeople(q).then((r) => live && setFound(r));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q, searching, api]);

  const onGlobe = new Set(friends.map((f) => f.id));
  const hidden = friends.filter((f) => f.hidden).sort((a, b) => a.display_name.localeCompare(b.display_name));
  // your own friends, narrowed by the search: name, @username, or the song they picked today
  const looking = Boolean(mineQ.trim());
  const isHit = (f: Friend) => matches(mineQ, f.display_name, f.username, f.post?.title, f.post?.artist);
  const shownHidden = looking ? hidden.filter(isHit) : hidden;
  const asked = new Map(addedMe.map((p) => [p.id, p]));
  const shared = new Map((known ?? []).map((p) => [p.id, p.mutuals]));
  const suggestions = peopleYouMayKnow(known ?? [], contacts, onGlobe, asked);
  const results = found?.filter((p) => !p.following && !onGlobe.has(p.id));

  const add = async (p: Profile) => {
    setBusy(p.id);
    setError(null);
    const them = asked.get(p.id);
    if (them) {
      const e = await onAddBack(them);
      setBusy(null);
      if (e) setError(e);
      return;
    }
    const r = await api.follow(p.id);
    setBusy(null);
    if (r.friend) onFollowed(r.friend);
    else setError(r.error ?? "Couldn't add them. Try again.");
  };

  const row = (p: Profile, line: string) => (
    <PersonRow
      key={p.id}
      p={p}
      sub={line}
      mutuals={shared.get(p.id)}
      dot={asked.has(p.id) && isNew(asked.get(p.id)!.added_at)}
      addLabel={asked.has(p.id) ? "Add back" : "Add"}
      busy={busy === p.id}
      onAdd={() => add(p)}
      onCore={onCore}
    />
  );
  const withMutuals = (first: string, id: string) => {
    const n = shared.get(id)?.length ?? 0;
    return n ? `${first} · ${mutualText(n)}` : first;
  };
  const addedLine = (p: AddedMe) => {
    const c = contacts.matches.get(p.id);
    if (c) return fromContacts(c.savedAs);
    // the header already says they added you, so the line says who you share
    const n = shared.get(p.id)?.length ?? 0;
    return n ? mutualText(n) : `added you ${formatDay(p.added_at.slice(0, 10))}`;
  };
  const freshAdds = addedMe.filter((p) => isNew(p.added_at)).length;

  return (
    <>
      <div className={inline ? "pb-2.5" : "px-3.5 pb-2.5 pt-1"}>
        <Tabs<"friends" | "add">
          tabs={[
            ["friends", `Friends · ${friends.length}`],
            ["add", freshAdds ? `Add · ${freshAdds} new` : "Add"],
          ]}
          on={sub}
          set={setSub}
        />
      </div>

      {sub === "friends" ? (
        <div className={inline ? "-mx-2" : "flex-1 overflow-y-auto px-2.5 pb-4"}>
          {friends.length > 0 && (
            <div className="px-2 pb-1">
              <FindBox value={mineQ} onChange={setMineQ} placeholder="Search your friends" label="Search your friends by name, username or song" />
            </div>
          )}
          {looking && !friends.some(isHit) ? (
            <div className="px-2 pb-2 pt-2 text-[13px] leading-snug text-muted">
              No friend by that name.{" "}
              <button
                type="button"
                onClick={() => {
                  setQ(mineQ.trim());
                  setMineQ("");
                  setSub("add");
                }}
                className="font-semibold text-accent-deep"
              >
                Look them up in Add
              </button>
            </div>
          ) : friends.length ? (
            <GlobeList friends={friends} only={looking ? isHit : undefined} seenBefore={seenBefore} onOpen={onOpen} onCore={onCore} />
          ) : (
            <div className="px-2 pb-2 pt-1 text-[13px] leading-snug text-muted">
              No one on your globe yet.{" "}
              <button type="button" onClick={() => setSub("add")} className="font-semibold text-accent-deep">
                Add friends
              </button>
            </div>
          )}
          {shownHidden.length > 0 && <Hidden people={shownHidden} onShow={onShow} onCore={onCore} />}
        </div>
      ) : (
        <>
          <div className={inline ? "pb-2.5" : "px-3.5 pb-2.5"}>
            <div className="flex items-center justify-between pb-2.5">
              <span className="text-xs text-muted">Find friends, or send your link</span>
              <InviteButton username={me.username} onStory={onInviteStory} />
            </div>
            <label className="flex h-[46px] items-center gap-2 rounded-[23px] border border-card-ink/12 bg-card-ink/[0.04] px-3.5">
              <SearchIcon />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Name or @username"
                aria-label="Look people up by name or username"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                className="h-11 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70"
              />
            </label>
            {error && <p className="px-2 pt-2 text-xs text-accent-deep">{error}</p>}
          </div>
          <div className={inline ? "-mx-2" : "flex-1 overflow-y-auto px-2.5 pb-4"}>
            {searching ? (
              <>
                {results?.map((p) => {
                  const c = contacts.matches.get(p.id);
                  return row(p, c ? fromContacts(c.savedAs) : withMutuals(asked.has(p.id) ? `@${p.username} · added you` : `@${p.username}`, p.id));
                })}
                {results && !results.length && (
                  <div className="px-2.5 py-[18px] text-[13px] text-muted">
                    {found?.length ? "They're already on your globe" : "No one by that name yet"}
                  </div>
                )}
              </>
            ) : (
              <>
                <ConnectContacts c={contacts} className="mb-1" />
                {addedMe.length > 0 && (
                  <div className="pb-1">
                    <FoldHead open={addedOpen} onToggle={toggleAdded}>
                      Added you · {addedMe.length}
                    </FoldHead>
                    {addedOpen && addedMe.map((p) => row(p, addedLine(p)))}
                  </div>
                )}
                <div className="pb-2.5">
                  <FoldHead open={knownOpen} onToggle={toggleKnown}>
                    People you may know{suggestions.length ? ` · ${suggestions.length}` : ""}
                  </FoldHead>
                  {!knownOpen ? null : known === null ? (
                    <div className="px-2 py-3 text-[13px] text-muted">Looking…</div>
                  ) : suggestions.length ? (
                    suggestions.map(({ p, line }) => row(p, line))
                  ) : (
                    <div className="px-2 pb-2 pt-1 text-[13px] leading-snug text-muted">
                      {contacts.connected
                        ? "No one new yet. Invite a few friends below."
                        : friends.length
                          ? "No one yet. When your friends add people, they'll show up here."
                          : "Add a friend, and the people they know show up here."}
                    </div>
                  )}
                </div>
                <FindMeNudge api={api} c={contacts} />
                <InviteContacts c={contacts} username={me.username} firstName={me.display_name.split(" ")[0]} />
              </>
            )}
          </div>
        </>
      )}
    </>
  );
}

// People you may know: first anyone from your contacts (marked so, with the
// name you saved them under), then friends of friends, most shared first.
// Nobody already on your globe, and nobody who added you (they're listed
// above with Add back).
function peopleYouMayKnow(known: MayKnow[], c: ContactsState, onGlobe: Set<string>, asked: Map<string, AddedMe>) {
  const out: { p: Profile; line: string }[] = [];
  const seen = new Set<string>();
  const skip = (id: string) => onGlobe.has(id) || asked.has(id) || seen.has(id);
  const fromC = [...c.matches.values()].sort((a, b) => a.p.display_name.localeCompare(b.p.display_name));
  for (const { p, savedAs } of fromC) {
    if (skip(p.id)) continue;
    seen.add(p.id);
    out.push({ p, line: fromContacts(savedAs) });
  }
  for (const p of known) {
    if (skip(p.id)) continue;
    seen.add(p.id);
    out.push({ p, line: mutualText(p.mutuals.length) });
  }
  return out;
}

// ---------------------------------------------------------------------------
// My songs: everything you've shared, newest first.
// ---------------------------------------------------------------------------

export function SongsPanel({
  me,
  songs,
  width,
}: {
  me: Profile;
  songs: Post[];
  width: number;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const today = todayIn(me.timezone);
  const big = Math.min(248, width - 48);

  if (!songs.length) return <div className="px-[18px] pt-2 text-sm text-muted">Your songs land here, one a day.</div>;

  return (
    <div className="flex-1 overflow-y-auto px-2.5 pb-4">
      {songs.map((p) => {
        const isOpen = open === p.id;
        const isToday = p.day === today;
        const date = isToday ? "Today" : formatDay(p.day);
        return (
          <div key={p.id} className={`rounded-[18px] ${isOpen ? "bg-card-ink/[0.04]" : ""}`}>
            <button
              type="button"
              onClick={() => setOpen(isOpen ? null : p.id)}
              aria-expanded={isOpen}
              aria-label={`${p.title} by ${p.artist}, ${date}`}
              className="flex h-[58px] w-full items-center gap-3 px-2 text-left"
            >
              <Cover src={p.artwork_url} seed={p.title} size={42} />
              <div className="flex min-w-0 flex-1 flex-col gap-px">
                <div className="truncate text-sm font-semibold">{p.title}</div>
                <div className="truncate text-xs text-muted">{p.artist}</div>
              </div>
              <div className={`text-[11px] font-semibold ${isToday ? "text-accent" : "text-muted"}`}>{date}</div>
            </button>
            {isOpen && (
              <div className="rise-in flex flex-col gap-3 px-3 pb-3.5 pt-1">
                <Cover
                  src={p.artwork_url}
                  seed={p.title}
                  size={big}
                  style={{ boxShadow: "0 20px 40px -20px rgba(13,42,63,0.55)" }}
                />
                <div className="flex flex-col gap-0.5">
                  <div className="display text-[19px] leading-tight">{p.title}</div>
                  <div className="text-[13px] text-muted">
                    {[p.artist, p.album].filter(Boolean).join(" · ")}
                  </div>
                  <div className="pt-0.5 text-[11px] text-muted">
                    {date} at {formatTime(p.created_at, me.timezone)}
                  </div>
                </div>
                {/* photos last one day */}
                {isToday && p.photo_url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={p.photo_url} alt="" className="h-[150px] w-full rounded-2xl object-cover" loading="lazy" />
                )}
                {p.caption && <div className="text-sm leading-relaxed">“{p.caption}”</div>}
                <SongPlayer post={p} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
