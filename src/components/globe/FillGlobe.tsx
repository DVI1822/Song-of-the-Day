"use client";

import { useState, useSyncExternalStore } from "react";

// Right after the Welcome, someone new has an empty globe: nothing spins
// by but their own spot. This asks them, once, to add their friends, and
// takes them straight to My Globe > Friends > Add (search, contacts,
// invite). Shown again only if they're still under three people a few days
// later, then never.

const key = (userId: string) => `tt-fill-asked:${userId}`;
const AGAIN = 3 * 86_400_000;

const subs = new Set<() => void>();
const sub = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
function due(userId: string) {
  try {
    const v = localStorage.getItem(key(userId));
    if (v === "done") return false;
    return !v || Date.now() - Number(v) > AGAIN;
  } catch {
    return false;
  }
}
function mark(userId: string) {
  try {
    const v = localStorage.getItem(key(userId));
    // the first time: come back once in a few days; the second: never again
    localStorage.setItem(key(userId), v ? "done" : String(Date.now()));
  } catch {}
  subs.forEach((f) => f());
}

export const useFillGlobeDue = (userId: string, people: number) =>
  useSyncExternalStore(
    sub,
    () => people < 3 && due(userId),
    () => false,
  );

export function FillGlobeCard({ userId, empty, onFind }: { userId: string; empty: boolean; onFind(): void }) {
  const [gone, setGone] = useState(false);
  if (gone) return null;
  const close = () => {
    mark(userId);
    setGone(true);
  };
  return (
    <div className="fixed inset-0 z-[600] flex items-center justify-center px-5">
      <button type="button" aria-label="Close" onClick={close} className="absolute inset-0 cursor-default bg-[#0D2A3F]/30" />
      <div
        role="dialog"
        aria-label="Add your friends"
        className="rise-in relative flex w-full max-w-[380px] flex-col gap-3.5 rounded-[28px] border border-white/60 bg-white/[0.94] p-6 text-center text-card-ink"
        style={{ boxShadow: "0 30px 80px -30px rgba(13,42,63,0.55)" }}
      >
        <GlobeIcon />
        <h2 className="display text-[24px] leading-tight">{empty ? "Your globe is empty" : "Fill up your globe"}</h2>
        <p className="text-[15px] leading-relaxed">
          TopTrack is better with friends. Add the people whose songs you want to hear every day, and they&apos;ll spin
          by on your globe.
        </p>
        <button
          type="button"
          onClick={() => {
            close();
            onFind();
          }}
          className="mt-1 h-12 rounded-full bg-accent text-[15px] font-semibold text-white"
        >
          Find my friends
        </button>
        <button type="button" onClick={close} className="-mt-1 h-9 text-sm font-semibold text-muted">
          Later
        </button>
      </div>
    </div>
  );
}

const GlobeIcon = () => (
  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-accent/10 text-accent">
    <svg aria-hidden width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
      <circle cx="11" cy="12" r="8" />
      <path d="M3 12h16M11 4c2.5 2.5 2.5 13.5 0 16M11 4c-2.5 2.5-2.5 13.5 0 16" />
      <path d="M20 3v5M17.5 5.5h5" strokeWidth="2.2" />
    </svg>
  </span>
);
