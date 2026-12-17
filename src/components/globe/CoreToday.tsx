"use client";

import { useEffect, useRef, useState, type Ref, type RefObject } from "react";
import type { Post } from "@/lib/types";
import { Cover, GlobePlusIcon, glass } from "./ui";
import { CautionTape, DunceCap } from "./Dunce";
import type { CrownOn } from "@/lib/types";
import type { PostStats } from "./api";
import { StatRow } from "./OwnStats";

// The cover on the tile under someone's globe, in px. The open card shrinks
// back to exactly this.
export const TODAY_TILE = 60;

// Under anyone's globe: the song they picked today. Tap it and its card grows
// out of the cover; swipe the card away and it shrinks back into it
// (GlobeApp: openToday, pushToday). Before they've picked, a line saying so.
// Your own tile also sits at the bottom of the daily Globe (`inline`), and
// carries a line of counts: saves, likes, notes and crowns (OwnStats.tsx).
export function TodayTile({
  post,
  first,
  dark,
  muted,
  top,
  open,
  onOpen,
  coverRef,
  rootRef,
  crowns,
  stats,
  inline,
}: {
  post: Post | null;
  first: string | null; // null: your own globe
  dark: boolean;
  muted: string;
  top?: number; // left out with inline
  open: boolean; // its card is up: the cover's there instead
  onOpen(): void;
  coverRef: RefObject<HTMLDivElement | null>;
  rootRef: Ref<HTMLDivElement>;
  crowns?: CrownOn[] | null; // your own song: crowns on it so far (LiveCrowns.tsx)
  stats?: PostStats | null; // your own song: saves, likes, notes (OwnStats.tsx)
  inline?: boolean; // in the daily Globe's bottom column, not placed under a globe
}) {
  const own = crowns !== undefined || stats !== undefined;
  const label = first ? `${first}'s TopTrack today` : "Your TopTrack today";
  return (
    <div
      ref={rootRef}
      className={inline ? "flex max-w-full flex-col items-center gap-1.5" : "absolute inset-x-0 z-[6] flex flex-col items-center gap-1.5 px-14"}
      style={inline ? undefined : { top, opacity: 0, pointerEvents: "none" }}
    >
      {/* on the daily Globe the crown circle sits just above it, so no heading */}
      {!inline && (
        <div className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: muted }}>
          {label}
        </div>
      )}
      {post ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`${label}: ${post.title} by ${post.artist}. Open`}
          className="flex max-w-full items-center gap-3 rounded-[22px] p-2 pr-4 text-left active:scale-[0.97]"
          style={glass(dark)}
        >
          <div
            ref={coverRef}
            className="relative flex-none"
            style={{
              width: TODAY_TILE,
              height: TODAY_TILE,
              borderRadius: "26%",
              boxShadow: "0 0 0 2px #1D2433",
              visibility: open ? "hidden" : "visible",
            }}
          >
            <Cover src={post.artwork_url} seed={post.title} size={TODAY_TILE} />
            {post.repeat && (
              <>
                {/* a repeat: the dunce cap and the REPEAT tape (Dunce.tsx) */}
                <span aria-hidden className="pointer-events-none absolute inset-0 block">
                  <CautionTape size={TODAY_TILE} />
                </span>
                <span aria-hidden className="pointer-events-none absolute -top-[40px] left-[14px] block -rotate-6">
                  <DunceCap width={30} stroke={1.4} />
                </span>
              </>
            )}
          </div>
          {/* never narrower than the counts (the title truncates instead) */}
          <div className="flex min-w-0 flex-col" style={own ? { minWidth: post.repeat ? 98 : 136 } : undefined}>
            <span className="display truncate text-[17px] leading-tight text-card-ink">{post.title}</span>
            <span className="truncate text-[13px] text-card-muted">{post.artist}</span>
            {own && <StatRow stats={stats ?? null} crowns={post.repeat ? false : (crowns ?? null)} />}
          </div>
        </button>
      ) : (
        <div className="rounded-full px-4 py-2 text-[13px] font-medium" style={glass(dark)}>
          {first ? `${first} hasn't picked one yet` : "You haven't picked one yet"}
        </div>
      )}
    </div>
  );
}

// On someone else's globe, top right across from recenter: put them on your
// globe. Once they're on it, the plus turns into a tick; tap the tick and
// they come back off (tap the plus again to put them back).
export function AddToGlobe({
  name,
  added,
  canRemove,
  onAdd,
  dark,
  left,
  top,
  buttonRef,
}: {
  name: string;
  added: boolean;
  canRemove: boolean;
  onAdd(): Promise<string | null>; // adds them, or takes them off if added
  dark: boolean;
  left: number;
  top: number;
  buttonRef: Ref<HTMLDivElement>;
}) {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ text: string; error: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = (text: string, error: boolean) => {
    if (timer.current) clearTimeout(timer.current);
    setNote({ text, error });
    timer.current = setTimeout(() => setNote(null), error ? 3200 : 2600);
  };
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  const toggle = async () => {
    if (busy || (added && !canRemove)) return;
    const removing = added;
    setBusy(true);
    const e = await onAdd();
    setBusy(false);
    if (e) say(e, true);
    else if (removing) say(`Took ${name} off your globe`, false);
  };
  return (
    <div ref={buttonRef} className="absolute z-[6] flex flex-col items-end" style={{ left, top, width: 44, opacity: 0, pointerEvents: "none" }}>
      <button
        type="button"
        onClick={toggle}
        disabled={busy}
        aria-label={added ? (canRemove ? `Take ${name} off your globe` : `${name} is on your globe`) : `Add ${name} to your globe`}
        aria-pressed={added}
        title={added ? (canRemove ? "On your globe. Tap to take them off" : "On your globe") : `Add ${name} to your globe`}
        className="flex h-11 w-11 flex-none items-center justify-center rounded-full active:scale-95 disabled:opacity-60"
        style={glass(dark)}
      >
        <GlobePlusIcon added={added} />
      </button>
      {note && (
        <div
          role="status"
          className={`mt-1.5 w-[170px] rounded-xl bg-white px-2.5 py-1.5 text-right text-[12px] leading-snug shadow ${note.error ? "text-accent-deep" : "text-card-ink"}`}
        >
          {note.text}
        </div>
      )}
    </div>
  );
}
