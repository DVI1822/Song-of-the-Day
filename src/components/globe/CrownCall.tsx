"use client";

import { useEffect, useState } from "react";
import { coverAt } from "@/lib/cover";
import type { Post } from "@/lib/types";
import { CrownIcon } from "./Ranks";
import { CloseIcon, coverRadius, Face, glass } from "./ui";

// The crown reminder (Derek's design). The Leaderboard says up top whether
// you still have today's crown to give (Ranks.tsx). From 6 PM where you live,
// when the push goes out too (the crown_nudge migration), a gold crown sits
// in the space under the Globe where the + button was before you posted, and
// shakes about. Tapping it, or the 6 PM push, pops up "Crown a track before
// the day is over" with today's songs on your globe. Tap one and the camera
// flies to it, where the crown button in its row glows. Once you've crowned
// a song the crown goes away.

const GOLD = "#ffc94a";
export const LATE_HOUR = 18;

// the hour where you live, checked once a minute
export function useLocalHour(timeZone: string) {
  const read = () => {
    try {
      return Number(new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(new Date()));
    } catch {
      return new Date().getHours();
    }
  };
  const [hr, setHr] = useState<number | null>(null);
  useEffect(() => {
    queueMicrotask(() => setHr(read()));
    const id = setInterval(() => setHr(read()), 60_000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeZone]);
  return hr;
}

// the shaking crown under the Globe; shakes even with Reduce Motion on, since
// that's the whole point of it ([data-motion], globals.css)
export function CrownNudge({ onOpen }: { onOpen(): void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label="Crown a track before the day is over"
      className="mt-3 flex h-16 w-16 flex-none items-center justify-center rounded-full border-2 border-card-ink text-card-ink"
      style={{ background: GOLD, boxShadow: "0 0 0 6px rgba(255,201,74,0.25), 3px 4px 0 rgba(13,42,63,0.3)" }}
    >
      <span data-motion className="flex" style={{ transformOrigin: "50% 80%", animation: "crown-shake 2.6s ease-in-out .6s infinite" }}>
        <CrownIcon on size={40} stroke={1.7} />
      </span>
    </button>
  );
}

export type CrownChoice = { k: number; post: Post; name: string; avatar: string | null };

export function CrownPicker({
  open,
  songs,
  onPick,
  onClose,
}: {
  open: boolean;
  songs: CrownChoice[];
  onPick(k: number): void;
  onClose(): void;
}) {
  const size = 92;
  return (
    <div
      className="fixed inset-0 z-[540] transition-opacity duration-200"
      style={{ opacity: open ? 1 : 0, pointerEvents: open ? undefined : "none" }}
      inert={!open}
    >
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 bg-[rgba(13,42,63,0.28)]" />
      <div
        role="dialog"
        aria-label="Crown a track before the day is over"
        className="absolute left-1/2 top-1/2 flex max-h-[78vh] w-[calc(100%-32px)] max-w-[400px] flex-col rounded-[28px] pb-4 transition-transform duration-300 ease-out"
        style={{ ...glass(false), background: "#FFFDF6", transform: `translate(-50%, -50%) scale(${open ? 1 : 0.92})` }}
      >
        <div className="flex items-start gap-3 px-5 pb-2 pt-4">
          <span className="mt-0.5 flex h-11 w-11 flex-none items-center justify-center rounded-full border-[1.5px] border-card-ink" style={{ background: GOLD }}>
            <CrownIcon on size={28} stroke={1.6} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="display text-[21px] leading-tight">Crown a track before the day is over</h2>
            <p className="mt-0.5 text-[13px] leading-snug text-muted">
              Picks close at midnight. Your crown is a point for them on the leaderboard.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 -mt-1 flex h-11 w-11 flex-none items-center justify-center">
            <CloseIcon />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-x-3 gap-y-4 overflow-y-auto px-5 pb-2 pt-2">
          {songs.map((s) => (
            <button key={s.post.id} type="button" onClick={() => onPick(s.k)} className="flex min-w-0 flex-col items-center text-left">
              <span className="relative block" style={{ width: size, height: size }}>
                <span
                  className="block h-full w-full bg-cover bg-center"
                  style={{
                    borderRadius: coverRadius(size),
                    backgroundImage: s.post.artwork_url ? `url("${coverAt(s.post.artwork_url, 200)}")` : undefined,
                    backgroundColor: "#DDE3F5",
                    boxShadow: "0 6px 16px -10px rgba(13,42,63,0.6)",
                  }}
                />
                <Face p={{ display_name: s.name, avatar_url: s.avatar }} size={30} className="absolute -bottom-1.5 -right-1.5 border-2 border-white" />
              </span>
              <span className="mt-2.5 w-full truncate text-center text-[13px] font-semibold">{s.name}</span>
              <span className="w-full truncate text-center text-[12px] text-muted">{s.post.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// The 6 PM push points at /?crown=1. Opening the app from it lands here: the
// query is read once and taken off the address. A tap while the app is
// already open comes in as this event instead (lib/native.ts).
export const CROWN_EVENT = "tt-crown";
export function takeCrownAsk() {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search);
  if (q.get("crown") !== "1") return false;
  q.delete("crown");
  const rest = q.toString();
  window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
  return true;
}
