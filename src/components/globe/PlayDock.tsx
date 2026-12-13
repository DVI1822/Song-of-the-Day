"use client";

import { useState, type ReactNode } from "react";
import type { Post } from "@/lib/types";
import { usePreview } from "./Preview";
import { Cover, glass } from "./ui";

// The Play circle on the daily Globe, and the little player that grows out of
// it while a song plays: who put the song there, the song, its artist and
// album, how far in it is, and next / pause / stop. The circle stays where it
// is (on the globe's curve, above recenter); the player opens out to its left
// ("pill"), or up and to its left ("card"). "tap" is the pill that unfolds
// into the card when you tap it.
export type DockLook = "pill" | "card" | "tap";
export type DockWho = {
  name: (p: Post) => string | null;
  photo: (p: Post) => string | null;
  open: (p: Post) => void;
};

const C = 40; // the circle
const PILL_H = 60;
const CARD_H = 214;
const CARD_DOWN_H = 176;

export function PlayDock({
  x,
  y,
  maxW,
  dark,
  look,
  who,
  onPlay,
  onNext,
  down = false,
  playIcon,
  circleRef,
}: {
  x: number; // the circle's centre
  y: number;
  maxW: number; // how wide the player may grow, circle included
  dark: boolean;
  look: DockLook;
  who: DockWho;
  onPlay: () => void;
  onNext: (not: string) => void; // another song from the globe
  down?: boolean; // the player hangs down from the circle instead of rising from it
  playIcon: ReactNode;
  circleRef: (el: HTMLElement | null) => void;
}) {
  const pv = usePreview();
  const sh = pv.shuffle;
  const live = sh?.now ?? pv.track?.post ?? null;
  // keep the last song in the player while it folds back into the circle
  const [last, setLast] = useState<Post | null>(null);
  if (live && live !== last) setLast(live);
  const now = live ?? last;
  const paused = sh ? sh.paused : Boolean(pv.track?.paused);
  const open = Boolean(live);
  const big = useBig(look, live?.id ?? null);
  const tall = open && (look === "card" || (look === "tap" && big.on));
  const w = open ? Math.min(maxW, tall ? (down ? 300 : 264) : 330) : C;
  const h = !open ? C : tall ? (down ? CARD_DOWN_H : CARD_H) : PILL_H;
  const p = Math.min(1, pv.at / 30);

  const next = () => {
    if (sh) {
      const i = sh.list.findIndex((s) => s.id === sh.now.id);
      if (i < sh.list.length - 1) return pv.shuffleNext();
    }
    if (now) onNext(now.id);
  };
  const toggle = () => {
    if (!open) return onPlay();
    if (sh) pv.shuffleToggle();
    else pv.toggle();
  };
  const by = now ? who.name(now) : null;
  const photo = now ? who.photo(now) : null;
  const tapInfo = () => {
    if (!now) return;
    if (look === "tap" && !big.on) return big.set(true);
    who.open(now);
  };

  return (
    <div
      ref={circleRef}
      data-motion
      className="absolute z-[6] overflow-hidden"
      style={{
        ...glass(dark),
        right: `calc(100% - ${x + C / 2}px)`,
        top: down ? y - C / 2 : y + C / 2 - h,
        width: w,
        height: h,
        borderRadius: open ? (tall ? 24 : PILL_H / 2) : C / 2,
        transition:
          "width 420ms cubic-bezier(.2,.9,.25,1.1), height 420ms cubic-bezier(.2,.9,.25,1.1), top 420ms cubic-bezier(.2,.9,.25,1.1), border-radius 420ms ease",
      }}
    >
      {/* what's playing: drawn at full size, anchored bottom-right, so the
          growing box uncovers it from the circle outwards */}
      {now && (
        <div
          className="absolute inset-0 overflow-hidden"
          style={{ borderRadius: "inherit" }}
        >
          <div
            className={`absolute right-0 ${down ? "top-0" : "bottom-0"}`}
            style={{
              width: w,
              height: h,
              opacity: open ? 1 : 0,
              transition: `opacity ${open ? 380 : 160}ms ease ${open ? 120 : 0}ms`,
            }}
          >
            {tall ? (
              <CardBody
                now={now}
                by={by}
                photo={photo}
                p={p}
                onInfo={tapInfo}
                onFold={look === "tap" ? () => big.set(false) : undefined}
                down={down}
              />
            ) : (
              <PillBody
                now={now}
                by={by}
                photo={photo}
                p={p}
                onInfo={tapInfo}
              />
            )}
            {/* the bottom row's other buttons, left of the circle */}
            <div
              className="absolute flex items-center"
              style={{
                right: C + 6,
                [down ? "top" : "bottom"]: tall ? 7 : (PILL_H - 36) / 2,
              }}
            >
              {tall && (
                <button
                  type="button"
                  onClick={pv.shufflePrev}
                  aria-label="Back to the start"
                  className={btn}
                >
                  <PrevIcon />
                </button>
              )}
              <button
                type="button"
                onClick={next}
                aria-label="Another song from your globe"
                className={btn}
              >
                <NextIcon />
              </button>
              <button
                type="button"
                onClick={pv.stop}
                aria-label="Stop and close the player"
                className={`${btn} opacity-60`}
              >
                <CloseIcon />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* the circle itself, always in the same spot: Play, then pause/play with
          how far into the sample it is drawn round it */}
      <button
        type="button"
        onClick={toggle}
        aria-label={
          !open
            ? "Play a random song from your globe"
            : paused
              ? "Play"
              : "Pause"
        }
        title={!open ? "Play a random song" : paused ? "Play" : "Pause"}
        className="absolute flex items-center justify-center rounded-full"
        style={{
          width: C,
          height: C,
          right: open ? (tall ? 4 : (PILL_H - C) / 2) : -1,
          [down ? "top" : "bottom"]: open ? (tall ? 4 : (PILL_H - C) / 2) : -1,
          transition: "right 420ms ease, bottom 420ms ease, top 420ms ease",
        }}
      >
        {open && <Ring p={p} />}
        {!open ? playIcon : paused ? <PlayLine /> : <PauseLine />}
      </button>
    </div>
  );
}

// "tap": the pill opens out into the card when its song is tapped, and folds
// back when another song starts
function useBig(look: DockLook, id: string | null) {
  const [s, setS] = useState<{ id: string | null; on: boolean }>({
    id: null,
    on: false,
  });
  if (s.id !== id) setS({ id, on: false });
  return {
    on: look === "tap" && s.id === id && s.on,
    set: (on: boolean) => setS({ id, on }),
  };
}

const btn = "flex h-9 w-9 flex-none items-center justify-center rounded-full";

function PillBody({
  now,
  by,
  photo,
  p,
  onInfo,
}: {
  now: Post;
  by: string | null;
  photo: string | null;
  p: number;
  onInfo: () => void;
}) {
  return (
    <>
      <button
        type="button"
        onClick={onInfo}
        aria-label={`${now.title}${by ? `, picked by ${by}` : ""}. Open the song`}
        className="absolute inset-y-0 left-0 flex items-center pl-2 text-left"
        style={{ right: C + 6 + 36 * 2 + 4 }}
      >
        <span className="relative flex-none">
          <Cover
            src={now.artwork_url}
            seed={now.title}
            size={44}
            style={{ borderRadius: 10 }}
          />
          {photo && (
            <Face
              src={photo}
              size={20}
              className="absolute -bottom-1 -right-1"
            />
          )}
        </span>
        <span className="flex min-w-0 flex-1 flex-col pl-2.5 leading-[1.18]">
          <span className="display truncate text-[15px] leading-tight">
            {now.title}
          </span>
          <span className="truncate text-[11.5px] opacity-75">
            {now.artist}
            {now.album ? ` · ${now.album}` : ""}
          </span>
          {by && (
            <span className="truncate text-[11.5px] font-semibold text-accent">
              {by === "You" ? "Your TopTrack" : `${by}’s TopTrack`}
            </span>
          )}
        </span>
      </button>
      {/* how far in, along the bottom */}
      <span
        className="absolute bottom-0 left-0 h-[2.5px] bg-accent"
        style={{ width: `${p * 100}%`, transition: "width 260ms linear" }}
      />
    </>
  );
}

function CardBody({
  now,
  by,
  photo,
  p,
  onInfo,
  onFold,
  down,
}: {
  down?: boolean;
  now: Post;
  by: string | null;
  photo: string | null;
  p: number;
  onInfo: () => void;
  onFold?: () => void;
}) {
  const at = Math.round(p * 30);
  return (
    <div className="absolute inset-0 flex flex-col px-3.5 pt-3">
      {/* who put it there */}
      <div
        className="flex items-center gap-2"
        style={down ? { paddingRight: 150 } : undefined}
      >
        {photo ? (
          <Face src={photo} size={24} />
        ) : (
          <span className="h-6 w-6 flex-none rounded-full bg-accent/15" />
        )}
        <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-accent">
          {down
            ? by === "You"
              ? "You"
              : (by ?? "")
            : by === "You"
              ? "Your TopTrack today"
              : by
                ? `${by}’s TopTrack`
                : "Today’s TopTrack"}
        </span>
        {onFold && (
          <button
            type="button"
            onClick={onFold}
            aria-label="Fold the player"
            className="-mr-1.5 flex h-7 w-7 items-center justify-center opacity-60"
          >
            <FoldIcon />
          </button>
        )}
      </div>
      {/* the song */}
      <button
        type="button"
        onClick={onInfo}
        aria-label={`${now.title}. Open the song`}
        className="mt-2.5 flex items-center text-left"
      >
        <Cover
          src={now.artwork_url}
          seed={now.title}
          size={68}
          style={{ borderRadius: 12 }}
        />
        <span className="flex min-w-0 flex-1 flex-col gap-[3px] pl-3 leading-[1.15]">
          <span className="display line-clamp-2 text-[17px] leading-tight">
            {now.title}
          </span>
          <span className="truncate text-[12.5px] opacity-80">
            {now.artist}
          </span>
          {now.album && (
            <span className="truncate text-[11.5px] italic opacity-60">
              {now.album}
            </span>
          )}
        </span>
      </button>
      {/* their note on it, if they left one */}
      <p className="mt-2 h-[16px] truncate text-[11.5px] opacity-70">
        {now.caption ? `“${now.caption}”` : (now.place ?? "")}
      </p>
      {/* how far in */}
      <div className="mt-1.5 flex items-center gap-2 text-[10.5px] tabular-nums opacity-70">
        <span>0:{String(at).padStart(2, "0")}</span>
        <span className="relative h-[3px] flex-1 overflow-hidden rounded-full bg-[rgba(13,42,63,0.12)]">
          <span
            className="absolute inset-y-0 left-0 rounded-full bg-accent"
            style={{ width: `${p * 100}%`, transition: "width 260ms linear" }}
          />
        </span>
        <span>−0:{String(30 - at).padStart(2, "0")}</span>
      </div>
    </div>
  );
}

function Face({
  src,
  size,
  className = "",
}: {
  src: string;
  size: number;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      width={size}
      height={size}
      className={`flex-none rounded-full object-cover ${className}`}
      style={{ width: size, height: size, boxShadow: "0 0 0 2px #fff" }}
    />
  );
}

// how far into the 30-second sample, drawn round the circle
function Ring({ p }: { p: number }) {
  const r = 18.2;
  const len = 2 * Math.PI * r;
  return (
    <svg
      aria-hidden
      width={C}
      height={C}
      viewBox={`0 0 ${C} ${C}`}
      className="pointer-events-none absolute inset-0 -rotate-90"
    >
      <circle
        cx={C / 2}
        cy={C / 2}
        r={r}
        fill="none"
        stroke="rgba(13,42,63,0.12)"
        strokeWidth="2.4"
      />
      <circle
        cx={C / 2}
        cy={C / 2}
        r={r}
        fill="none"
        stroke="#D7262B"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeDasharray={`${len * p} ${len}`}
        style={{ transition: "stroke-dasharray 260ms linear" }}
      />
    </svg>
  );
}

// navy line icons, like the song card's buttons
const line = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.9,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;
const PlayLine = () => (
  <svg
    aria-hidden
    width="15"
    height="15"
    viewBox="0 0 24 24"
    {...line}
    style={{ marginLeft: 2 }}
  >
    <path d="M7 4.8v14.4a.6.6 0 0 0 .9.5l11.6-7.2a.6.6 0 0 0 0-1L7.9 4.3a.6.6 0 0 0-.9.5z" />
  </svg>
);
const PauseLine = () => (
  <svg
    aria-hidden
    width="15"
    height="15"
    viewBox="0 0 24 24"
    {...line}
    strokeWidth={2.4}
  >
    <path d="M8.5 5v14M15.5 5v14" />
  </svg>
);
const NextIcon = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" {...line}>
    <path d="M5 6.2v11.6a.5.5 0 0 0 .8.4l8.4-5.8a.5.5 0 0 0 0-.8L5.8 5.8a.5.5 0 0 0-.8.4zM18.5 5.5v13" />
  </svg>
);
const PrevIcon = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" {...line}>
    <path d="M19 6.2v11.6a.5.5 0 0 1-.8.4l-8.4-5.8a.5.5 0 0 1 0-.8l8.4-5.8a.5.5 0 0 1 .8.4zM5.5 5.5v13" />
  </svg>
);
const CloseIcon = () => (
  <svg
    aria-hidden
    width="12"
    height="12"
    viewBox="0 0 24 24"
    {...line}
    strokeWidth={2.4}
  >
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);
const FoldIcon = () => (
  <svg
    aria-hidden
    width="14"
    height="14"
    viewBox="0 0 24 24"
    {...line}
    strokeWidth={2.2}
  >
    <path d="M6 9l6 6 6-6" />
  </svg>
);
