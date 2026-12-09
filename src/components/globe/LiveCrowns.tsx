"use client";

import { useEffect, useState } from "react";
import { formatTime } from "@/lib/day";
import type { CrownOn } from "@/lib/types";
import type { GlobeApi } from "./api";
import { GoldCrown } from "./Ranks";
import { CloseIcon, Face } from "./ui";

const INK = "#0d2a3f";

// Live crowns on your own song. The moment a friend crowns your track you see
// it: a gold crown with the count in your card's button row, on your
// "Your TopTrack today" row and on the tile under your globe. Tap it for who
// crowned it and when. Only the poster can ask (post_crowns()), so nobody else
// sees today's crowns; the Leaderboard and your globe's crown count still
// take the day in the next morning.

// One shared answer per song, so the card, the row and the tile agree and
// don't each ask the server.
type Entry = { at: number; list: CrownOn[] | null; p?: Promise<CrownOn[]>; subs: Set<(l: CrownOn[]) => void> };
const cache = new Map<string, Entry>();
const EVERY = 20_000; // ask again this often while it's on screen

function ask(api: GlobeApi, postId: string, force = false) {
  let e = cache.get(postId);
  if (!e) cache.set(postId, (e = { at: 0, list: null, subs: new Set() }));
  const entry = e;
  if (entry.p || (!force && Date.now() - entry.at < EVERY - 1000)) return;
  entry.p = api
    .postCrowns!(postId)
    .catch(() => entry.list ?? [])
    .then((l) => {
      entry.list = l;
      entry.at = Date.now();
      entry.p = undefined;
      entry.subs.forEach((f) => f(l));
      return l;
    });
}

export function useLiveCrowns(api: GlobeApi, postId: string | null | undefined) {
  const [got, setGot] = useState<{ id: string; list: CrownOn[] } | null>(null);
  useEffect(() => {
    if (!postId || !api.postCrowns) return;
    ask(api, postId);
    const e = cache.get(postId)!;
    const sub = (list: CrownOn[]) => setGot({ id: postId, list });
    e.subs.add(sub);
    const tick = setInterval(() => document.visibilityState === "visible" && ask(api, postId), EVERY);
    const back = () => document.visibilityState === "visible" && ask(api, postId, true);
    document.addEventListener("visibilitychange", back);
    return () => {
      e.subs.delete(sub);
      clearInterval(tick);
      document.removeEventListener("visibilitychange", back);
    };
  }, [api, postId]);
  if (!postId || !api.postCrowns) return null;
  return got?.id === postId ? got.list : (cache.get(postId)?.list ?? null);
}

// In your own card's button row, where the crown button sits on a friend's
// song: the gold crown with how many have crowned it so far. Before anyone
// has, a plain outline crown with 0.
export function OwnCrownButton({ list, onOpen }: { list: CrownOn[] | null; onOpen(): void }) {
  const n = list?.length ?? 0;
  const [seen, setSeen] = useState(n);
  // a new crown came in while you were looking: the crown pops
  const pop = n > seen;
  useEffect(() => {
    if (!pop) return;
    const t = setTimeout(() => setSeen(n), 700);
    return () => clearTimeout(t);
  }, [pop, n]);
  return (
    <div className="relative">
      <button
        type="button"
        onClick={onOpen}
        aria-label={n ? `${n} ${n === 1 ? "person has" : "people have"} crowned your song. See who` : "Nobody has crowned your song yet"}
        className="relative flex h-14 w-14 items-center justify-center rounded-full text-card-ink"
      >
        <span className="flex" style={{ animation: pop ? "crown-pop .55s cubic-bezier(.2,.9,.3,1.3)" : undefined, opacity: n ? 1 : 0.45 }}>
          <GoldCrown width={36} />
        </span>
      </button>
      <button
        type="button"
        onClick={onOpen}
        tabIndex={-1}
        aria-hidden
        className="absolute left-[48px] top-1/2 flex h-10 min-w-[1ch] -translate-y-1/2 items-center px-1 text-[15px] font-semibold tabular-nums leading-none text-card-ink"
      >
        {list ? n : ""}
      </button>
    </div>
  );
}

// A little paper tag: gold crown and the count, for the TopTracks row and the
// tile under your globe. Hidden until someone has crowned it.
export function CrownTally({ list, onOpen, className = "" }: { list: CrownOn[] | null; onOpen?(): void; className?: string }) {
  const n = list?.length ?? 0;
  if (!n) return null;
  const label = `${n} ${n === 1 ? "crown" : "crowns"} on your song today`;
  const cls = `flex flex-none rotate-[7deg] items-center gap-1 rounded-[10px] pb-[2px] pl-[5px] pr-[8px] pt-[3px] ${className}`;
  const style = { background: "#fffdf6", border: `2px solid ${INK}`, boxShadow: `2px 2.5px 0 ${INK}` };
  const inner = (
    <>
      <GoldCrown width={18} />
      <span className="display text-[15px] font-bold leading-none" style={{ color: INK }}>
        {n}
      </span>
    </>
  );
  // on the tile under your globe the whole tile opens your card, so it's a tag
  if (!onOpen)
    return (
      <span aria-label={label} className={cls} style={style}>
        {inner}
      </span>
    );
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      aria-label={`${label}. See who`}
      className={`pointer-events-auto ${cls}`}
      style={style}
    >
      {inner}
    </button>
  );
}

// Who crowned your song and when, newest first. Like the likes sheet.
export function CrownsSheet({ list, title, onClose }: { list: CrownOn[] | null; title: string; onClose(): void }) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const n = list?.length ?? 0;
  return (
    <div className="fixed inset-0 z-[490] flex flex-col justify-end">
      <button type="button" aria-label="Close crowns" onClick={onClose} className="absolute inset-0 cursor-default bg-[#0D2A3F]/20" />
      <div
        role="dialog"
        aria-label="Crowns"
        className="rise-in relative mx-auto flex max-h-[72vh] w-full max-w-[520px] flex-col rounded-t-[28px] border border-white/60 bg-white/[0.92] text-card-ink"
        style={{ boxShadow: "0 -20px 60px -30px rgba(13,42,63,0.45)", paddingBottom: "env(safe-area-inset-bottom)" }}
      >
        <div className="flex items-center gap-2.5 px-5 pb-2 pt-4">
          <span className="flex-none">
            <GoldCrown width={26} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col">
            <div className="display text-xl">
              {n} {n === 1 ? "crown" : "crowns"}
            </div>
            <div className="truncate text-xs text-muted">on {title}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 flex h-11 w-11 items-center justify-center">
            <CloseIcon />
          </button>
        </div>
        <div className="flex flex-col overflow-y-auto border-t border-card-ink/[0.07] px-5 py-2">
          {list === null && <div className="py-3 text-sm text-muted">Loading…</div>}
          {list?.length === 0 && (
            <div className="py-3 text-sm text-muted">No crowns yet. When a friend crowns your song, they show up here right away.</div>
          )}
          {list?.map((c) => (
            <div key={c.by.id} className="flex items-center gap-3 py-2">
              <Face p={c.by} size={36} />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm font-semibold">{c.by.display_name}</span>
                <span className="truncate text-xs text-muted">@{c.by.username}</span>
              </div>
              <span className="flex-none text-[11px] text-muted">{formatTime(c.at, tz)}</span>
            </div>
          ))}
        </div>
        {n > 0 && (
          <div className="px-5 pb-4 pt-1 text-[11px] leading-snug text-muted">
            Only you see who crowned your song. Your points land on the Leaderboard tomorrow morning.
          </div>
        )}
      </div>
    </div>
  );
}
