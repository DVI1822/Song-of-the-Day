"use client";

import { useSyncExternalStore, type CSSProperties } from "react";
import { paintedCover } from "./math";
import { initials } from "@/lib/day";
import { coverAt } from "@/lib/cover";

// Album covers everywhere share the tiles' rounded-square shape.
export const coverRadius = (px: number) => Math.max(2, Math.round(0.26 * px));

export function Cover({
  src,
  seed,
  size,
  className = "",
  style,
}: {
  src: string | null | undefined;
  seed: string;
  size: number;
  className?: string;
  style?: CSSProperties;
}) {
  // Big covers (an opened song) sit on the copy the Globe's tile already
  // loaded, so the real artwork is there from the first frame and only
  // sharpens when the full-size one arrives, instead of a blank painted
  // square for as long as the download takes.
  const under = src && size > 200 ? `url("${coverAt(src, 200).replace(/"/g, "%22")}") center / cover, ` : "";
  return (
    <div
      className={`relative flex-none overflow-hidden ${className}`}
      style={{ width: size, height: size, borderRadius: coverRadius(size), background: under + paintedCover(seed), ...style }}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={coverAt(src, size)}
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          loading={size > 200 ? "eager" : "lazy"}
          decoding="async"
          draggable={false}
        />
      )}
    </div>
  );
}

export const glass = (dark: boolean): CSSProperties => ({
  background: `rgba(255,255,255,${dark ? 0.95 : 0.94})`,
  backdropFilter: "none",
  WebkitBackdropFilter: "none",
  border: "1px solid rgba(13,42,63,0.10)",
  boxShadow: "0 8px 30px -14px rgba(13,42,63,0.25)",
  color: "#0D2A3F",
});

export const glassThin = (dark: boolean): CSSProperties => ({
  background: `rgba(255,255,255,${dark ? 0.94 : 0.92})`,
  backdropFilter: "none",
  WebkitBackdropFilter: "none",
  border: "1px solid rgba(13,42,63,0.08)",
  boxShadow: "0 -10px 40px -24px rgba(13,42,63,0.3)",
  color: "#0D2A3F",
});

export const CloseIcon = ({ size = 18 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const GearIcon = ({ size = 20 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7" />
  </svg>
);

export const BackIcon = () => (
  <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

export const SearchIcon = () => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="flex-none opacity-70">
    <circle cx="10.5" cy="10.5" r="6" />
    <path d="M15 15l5.5 5.5" />
  </svg>
);

// A search box for your own things (friends, songs): a paper pill with the
// magnifier, and an x to clear it once there's something typed.
export function FindBox({ value, onChange, placeholder, label }: { value: string; onChange(v: string): void; placeholder: string; label: string }) {
  return (
    <label className="flex h-[42px] items-center gap-2 rounded-[21px] border border-card-ink/12 bg-card-ink/[0.04] pl-3.5 pr-1">
      <SearchIcon />
      <input
        type="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        placeholder={placeholder}
        aria-label={label}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        className="h-10 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted/70 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="flex h-9 w-9 flex-none items-center justify-center text-muted">
          <CloseIcon size={14} />
        </button>
      )}
    </label>
  );
}

// Does every word typed show up somewhere in these bits of text? Case and
// accents don't matter, so "beyonce" finds Beyoncé.
export function matches(q: string, ...bits: (string | null | undefined)[]) {
  const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const hay = fold(bits.filter(Boolean).join(" "));
  return fold(q)
    .replace(/^@/, "")
    .split(/\s+/)
    .filter(Boolean)
    .every((w) => hay.includes(w));
}

// Someone's little circle in a list: their picture if they've chosen one,
// otherwise their initials.
export function Face({
  p,
  size = 34,
  tone = "coral",
  className = "",
}: {
  p: { display_name: string; avatar_url?: string | null } | null | undefined;
  size?: number;
  tone?: "coral" | "sea";
  className?: string;
}) {
  const name = p?.display_name ?? "?";
  const url = p?.avatar_url;
  const bg = tone === "sea" ? "linear-gradient(135deg, #DDE3F5, #A9DCD6)" : "linear-gradient(135deg, #FFE1D6, #F6A9A0)";
  return (
    <span
      className={`flex flex-none items-center justify-center overflow-hidden rounded-full font-semibold ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(8, Math.round(size * 0.32)),
        background: url ? `center / cover no-repeat url("${url}"), ${bg}` : bg,
        color: tone === "sea" ? "#245866" : "#8A2A22",
      }}
      role={url ? "img" : undefined}
      aria-label={url ? name : undefined}
    >
      {!url && initials(name)}
    </span>
  );
}

// The left tabs' icons (GlobeApp), also drawn in the key.
export function TabIcon({ name }: { name: "friends" | "find" | "songs" | "globe" }) {
  const p = { "aria-hidden": true, width: 17, height: 17, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8 };
  if (name === "globe")
    return (
      <svg {...p}>
        <circle cx="12" cy="12" r="8.5" />
        <ellipse cx="12" cy="12" rx="3.8" ry="8.5" />
        <path d="M3.8 9.5h16.4M3.8 14.5h16.4" />
      </svg>
    );
  if (name === "friends")
    return (
      <svg {...p}>
        <circle cx="9" cy="8" r="3.5" />
        <path d="M2.5 20c1-3.5 3.5-5.5 6.5-5.5s5.5 2 6.5 5.5" />
        <circle cx="17" cy="9" r="2.5" />
        <path d="M16 14.5c2.6 0 4.6 1.6 5.5 4.5" />
      </svg>
    );
  if (name === "find")
    return (
      <svg {...p}>
        <circle cx="10.5" cy="10.5" r="6" />
        <path d="M15 15l5.5 5.5" />
      </svg>
    );
  return (
    <svg {...p}>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </svg>
  );
}

// Bring the songs to the front: the button at the globe's bottom right.
// Add someone to your globe: a little globe with a plus on its shoulder.
// Once they're on it, the plus turns into a tick.
export const GlobePlusIcon = ({ added = false, size = 22 }: { added?: boolean; size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="10" cy="14" r="7.2" />
    <ellipse cx="10" cy="14" rx="3" ry="7.2" />
    <path d="M2.8 14h14.4" />
    {added ? <path d="M15.6 5.2l2.2 2.2 4.4-4.6" /> : <path d="M19 2v6.4M15.8 5.2h6.4" />}
  </svg>
);

export const RecenterIcon = () => (
  <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <circle cx="12" cy="12" r="6.5" />
    <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
  </svg>
);

// ---------------------------------------------------------------------------
// A section that folds up under its header, like a drop-down: the small
// uppercase header with a chevron, tap to fold or unfold. Each one remembers
// how you left it on this phone (tt-fold:<key>).
// ---------------------------------------------------------------------------

const foldKey = (key: string) => `tt-fold:${key}`;
const foldSubs = new Set<() => void>();
const foldRead = (key: string) => {
  try {
    return localStorage.getItem(foldKey(key));
  } catch {
    return null;
  }
};

export function useFold(key: string, startOpen = true): [boolean, () => void] {
  const v = useSyncExternalStore(
    (f) => {
      foldSubs.add(f);
      return () => void foldSubs.delete(f);
    },
    () => foldRead(key),
    () => null,
  );
  const open = v === null ? startOpen : v === "1";
  const toggle = () => {
    try {
      localStorage.setItem(foldKey(key), open ? "0" : "1");
    } catch {}
    foldSubs.forEach((f) => f());
  };
  return [open, toggle];
}

export const FoldChevron = ({ open }: { open: boolean }) => (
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

export function FoldHead({
  open,
  onToggle,
  children,
  className = "",
}: {
  open: boolean;
  onToggle?: () => void; // none: a plain header that can't fold (e.g. while searching)
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={onToggle ? open : undefined}
      className={`flex w-full items-center gap-1.5 px-2 pb-1.5 pt-2 text-left text-[10px] font-semibold uppercase tracking-[0.12em] text-muted ${className}`}
    >
      <span className="min-w-0 truncate">{children}</span>
      {onToggle && <FoldChevron open={open} />}
    </button>
  );
}
