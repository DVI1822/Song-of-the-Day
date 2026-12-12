"use client";

import { useEffect, useState } from "react";
import type { CrownOn } from "@/lib/types";
import type { GlobeApi, PostStats } from "./api";
import { GoldCrown } from "./Ranks";
import { LevelsIcon } from "./Reactions";
import { SignalCore } from "./SignalCore";

// The counts on your own song today, for the tile under the globe: how many
// saved it to their core, liked it, left a note and crowned it, each beside a
// tiny copy of its button on the card. Asked again every half minute while
// it's on screen and whenever you come back to the app; one shared answer per
// song so the tile on My Globe and on the daily Globe agree.

type Entry = { at: number; v: PostStats | null; p?: Promise<void>; subs: Set<(v: PostStats) => void> };
const cache = new Map<string, Entry>();
const EVERY = 30_000;

function ask(api: GlobeApi, postId: string, force = false) {
  let e = cache.get(postId);
  if (!e) cache.set(postId, (e = { at: 0, v: null, subs: new Set() }));
  const entry = e;
  if (entry.p || (!force && Date.now() - entry.at < EVERY - 1000)) return;
  entry.p = api
    .postStats!(postId)
    .then(
      (v) => {
        entry.v = v;
        entry.subs.forEach((f) => f(v));
      },
      () => {},
    )
    .finally(() => {
      entry.at = Date.now();
      entry.p = undefined;
    });
}

export function useOwnStats(api: GlobeApi, postId: string | null | undefined) {
  const [got, setGot] = useState<{ id: string; v: PostStats } | null>(null);
  useEffect(() => {
    if (!postId || !api.postStats) return;
    ask(api, postId);
    const e = cache.get(postId)!;
    const sub = (v: PostStats) => setGot({ id: postId, v });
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
  if (!postId || !api.postStats) return null;
  return got?.id === postId ? got.v : (cache.get(postId)?.v ?? null);
}

// Ask again now (the card was just closed: a note may have been deleted).
export function refreshOwnStats(api: GlobeApi, postId: string) {
  if (api.postStats) ask(api, postId, true);
}

export const NoteMini = ({ size = 15 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 3.5c4.9 0 8.5 3.3 8.5 7.6s-3.6 7.6-8.5 7.6c-1 0-2-.1-2.9-.4L4.5 20.5l1.3-3.8C4.3 15.3 3.5 13.3 3.5 11.1c0-4.3 3.6-7.6 8.5-7.6z" />
    <path d="M11 13.5V8.2l3.2-.8" />
    <circle cx="9.9" cy="13.6" r="1.4" fill="currentColor" stroke="none" />
  </svg>
);

// One line under the song's title and artist: core (saves), bars (likes),
// bubble (notes), crown (crowns). A count of 0 stays, just fainter, so the
// line never jumps about as they come in.
export function StatRow({ stats, crowns }: { stats: PostStats | null; crowns: CrownOn[] | null | false }) {
  const items: { key: string; n: number | null; icon: React.ReactNode; one: string; many: string }[] = [
    {
      key: "saves",
      n: stats ? stats.saves : 0,
      icon: <SignalCore mono still className="h-[15px] w-[15px]" />,
      one: "save",
      many: "saves",
    },
    { key: "likes", n: stats?.feels ?? 0, icon: <LevelsIcon size={15} stroke={1.5} />, one: "like", many: "likes" },
    { key: "notes", n: stats?.notes ?? 0, icon: <NoteMini />, one: "note", many: "notes" },
    ...(crowns === false
      ? []
      : [{ key: "crowns", n: crowns?.length ?? 0, icon: <GoldCrown width={17} />, one: "crown", many: "crowns" }]),
  ];
  const shown = items.filter((i) => i.n !== null) as (typeof items[number] & { n: number })[];
  return (
    <span
      className="mt-[3px] flex items-center gap-[9px] whitespace-nowrap text-card-ink"
      aria-label={shown.map((i) => `${i.n} ${i.n === 1 ? i.one : i.many}`).join(", ")}
    >
      {shown.map((i) => (
        <span key={i.key} aria-hidden className="flex items-center gap-[3px]" style={{ opacity: i.n ? 1 : 0.42 }}>
          <span className="flex h-[15px] items-center">{i.icon}</span>
          <span className="text-[12px] font-semibold tabular-nums leading-none">{i.n}</span>
        </span>
      ))}
    </span>
  );
}
