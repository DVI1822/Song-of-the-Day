"use client";

import type { ReactNode } from "react";
import { glass } from "./ui";

// The little drawings the Key and the Welcome guide share: the app's real
// buttons, tabs and covers, shrunk to sit beside a line of words.

const navy = "#0D2A3F";

// A round glass button, like the Globe's own.
export const Round = ({ children, accent }: { children: ReactNode; accent?: boolean }) => (
  <span
    className={`flex h-10 w-10 items-center justify-center rounded-full ${accent ? "bg-accent text-white" : ""}`}
    style={accent ? { boxShadow: "0 0 0 4px rgba(215,38,43,0.12)" } : glass(false)}
  >
    {children}
  </span>
);
// A left (or right) tab, cut short.
export const Tab = ({ children, right }: { children: ReactNode; right?: boolean }) => (
  <span
    className={`flex h-11 w-[26px] items-center justify-center ${right ? "rounded-l-[13px] !border-r-0" : "rounded-r-[13px] !border-l-0"}`}
    style={glass(false)}
  >
    {children}
  </span>
);
// The song buttons are big on the card; here they're shown at half size.
export const Half = ({ children }: { children: ReactNode }) => (
  <span className="flex h-10 w-10 items-center justify-center text-card-ink">
    <span className="flex scale-50">{children}</span>
  </span>
);
export const Plain = ({ children }: { children: ReactNode }) => (
  <span className="flex h-10 w-10 items-center justify-center text-card-ink">{children}</span>
);

export const PlusIcon = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
    <path d="M12 5v14M5 12h14" />
  </svg>
);
export const PlayIcon = () => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
    <path d="M7 4.5v15l13-7.5z" />
  </svg>
);
// A tiny cover, mid-flip.
export const Tile = ({ flip }: { flip?: boolean }) => (
  <span className="flex h-10 w-10 items-center justify-center" style={{ perspective: 120 }}>
    <span
      className="block h-8 w-8 rounded-[8px]"
      style={{
        background: "linear-gradient(135deg,#ff8a5c 0%,#ff5e57 35%,#6b4cff 100%)",
        boxShadow: "0 6px 14px -6px rgba(13,42,63,0.5)",
        transform: flip ? "rotateY(32deg)" : undefined,
      }}
    />
  </span>
);
// Words that sit on the Globe itself (the song count, the countdown), in its bubble type.
export const Words = ({ top, bottom, size }: { top: string; bottom: string; size: number }) => (
  <span className="flex h-10 w-11 flex-col items-center justify-center text-center font-bubble font-semibold leading-[1.05] tabular-nums" style={{ color: navy }}>
    <span style={{ fontSize: size }}>{top}</span>
    <span className="text-[8px] tracking-[0.12em] opacity-60">{bottom}</span>
  </span>
);
