"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Capacitor } from "@capacitor/core";
import { GoldCrown } from "./Ranks";
import { DunceCap } from "./Dunce";
import { GlobePlusIcon } from "./ui";
import { isApp } from "@/lib/native";

// A one-time "what's new" card, shown once per person per device the next
// time they open TopTrack. For now: everything in TopTrack 1.1. To announce
// something else, change VERSION (so it shows again), UNTIL and ITEMS.
//
// - Brand-new people skip it: closing the Welcome the first time marks it
//   seen (Welcome.tsx), since the Welcome already shows them all of this.
// - In the iPhone app it waits for the 1.1 build itself (approved 2026-12-09) (the one with the
//   Contacts plugin), so nobody reads "new in 1.1" on the old app, and
//   contacts and in-app links are there when they read about them.
// - In a browser it shows now, without the app-only items.

const VERSION = "1.1";
const UNTIL = 20270131; // yyyymmdd, the phone's own date: after that it's not news
const key = (userId: string) => `tt-news-${VERSION}:${userId}`;

const INK = "#0D2A3F";
const PAPER = "#fffdf6";

export function markNewsSeen(userId: string) {
  try {
    localStorage.setItem(key(userId), String(Date.now()));
  } catch {}
}

// the 1.1 iPhone build is the first with the Contacts plugin
const newBuild = () => Capacitor.isPluginAvailable("Contacts");

function due(userId: string) {
  try {
    if (localStorage.getItem(key(userId)) !== null) return false;
  } catch {
    return false;
  }
  const d = new Date();
  const n = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
  if (n > UNTIL) return false;
  return !isApp() || newBuild();
}

type Item = { icon: ReactNode; title: string; body: string; app?: boolean };

const Line = ({ children }: { children: ReactNode }) => (
  <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);

const ITEMS: Item[] = [
  {
    icon: (
      <Line>
        <circle cx="10.5" cy="10.5" r="6" />
        <path d="M15 15l5.5 5.5" />
      </Line>
    ),
    title: "Search songs by name",
    body: "Type a song or artist when you post. No link needed.",
  },
  {
    icon: (
      <span className="flex h-[24px] w-[24px] items-center justify-center rounded-full bg-accent">
        <svg aria-hidden width="10" height="11" viewBox="0 0 10 11">
          <path d="M1 1l8 4.5L1 10z" fill="#fff" />
        </svg>
      </span>
    ),
    title: "Every song plays with one tap",
    body: "Tap the red play button on any card. Open in Spotify is right there.",
  },
  {
    icon: <GlobePlusIcon size={22} />,
    title: "Find friends from your contacts",
    body: "My Globe, then Friends, then Add.",
    app: true,
  },
  {
    icon: (
      <Line>
        <circle cx="12" cy="8.5" r="3.6" />
        <path d="M4.8 20c.8-3.8 3.6-5.8 7.2-5.8s6.4 2 7.2 5.8" />
      </Line>
    ),
    title: "My profile tab",
    body: "Top right of My Globe: your photo, name and bio.",
  },
  {
    icon: <GoldCrown width={24} />,
    title: "Crowns on profiles",
    body: "The sticker by a name counts their crowns. Tap it to see the songs.",
  },
  {
    icon: (
      <span className="-mt-1.5">
        <DunceCap width={15} />
      </span>
    ),
    title: "Repeat a song, wear the cap",
    body: "Post your own old song again and wear the dunce cap for the day.",
  },
  {
    icon: (
      <Line>
        <path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 2H5z" />
        <path d="M10 21h4" />
      </Line>
    ),
    title: "Choose your notifications",
    body: "Turn each kind on or off in Settings.",
  },
  {
    icon: (
      <Line>
        <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" />
        <path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
      </Line>
    ),
    title: "Links open in the app",
    body: "A TopTrack link from a friend opens right here.",
    app: true,
  },
  {
    icon: (
      <Line>
        <path d="M13 3 5 13.5h6L10 21l8-10.5h-6z" />
      </Line>
    ),
    title: "A faster launch",
    body: "A cleaner opening screen and lots of polish.",
  },
];

export function NewsCard({ userId }: { userId: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!due(userId)) return;
    const t = setTimeout(() => setShow(true), 1200);
    return () => clearTimeout(t);
  }, [userId]);
  if (!show) return null;
  const inApp = isApp();
  const items = ITEMS.filter((it) => inApp || !it.app);
  const close = () => {
    markNewsSeen(userId);
    setShow(false);
  };
  return (
    <div className="fixed inset-0 z-[610] flex items-center justify-center px-5 py-[max(20px,env(safe-area-inset-top))]">
      <button type="button" aria-label="Close" onClick={close} className="absolute inset-0 cursor-default bg-[#0D2A3F]/40" />
      <div
        role="dialog"
        aria-label={`What's new in TopTrack ${VERSION}`}
        className="rise-in relative flex max-h-full w-full max-w-[390px] flex-col rounded-[28px] text-card-ink"
        style={{ background: PAPER, border: `2.6px solid ${INK}`, boxShadow: `5px 6px 0 ${INK}` }}
      >
        <div className="flex-none px-6 pb-2 pt-5 text-center">
          <span
            className="display inline-block -rotate-[4deg] rounded-[10px] px-2.5 pb-[2px] pt-[3px] text-[13px] font-bold tracking-[0.06em] text-white"
            style={{ background: "#d7262b", border: `2px solid ${INK}`, boxShadow: `2px 2.5px 0 ${INK}` }}
          >
            TopTrack {VERSION}
          </span>
          <h2 className="display mt-2 text-[28px] leading-tight">What&apos;s new</h2>
        </div>
        <ul className="flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-5 pb-2 pt-2">
          {items.map((it) => (
            <li key={it.title} className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex h-[38px] w-[38px] flex-none items-center justify-center rounded-[12px] text-card-ink"
                style={{ background: "#fff", border: `2px solid ${INK}`, boxShadow: `2px 2.5px 0 ${INK}` }}
              >
                {it.icon}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-snug">{it.title}</span>
                <span className="block text-[13.5px] leading-snug text-card-muted">{it.body}</span>
              </span>
            </li>
          ))}
          {!inApp && (
            <li className="mt-0.5 rounded-[14px] px-3.5 py-2.5 text-[13px] leading-snug text-card-muted" style={{ border: `1.5px dashed rgba(13,42,63,0.35)` }}>
              Also in the iPhone app (update to 1.1): find friends from your contacts, and TopTrack links that open right in the app.
            </li>
          )}
        </ul>
        <div className="flex-none px-6 pb-6 pt-3">
          <button type="button" onClick={close} className="h-12 w-full rounded-full bg-accent text-[15px] font-semibold text-white">
            Let&apos;s go
          </button>
        </div>
      </div>
    </div>
  );
}
