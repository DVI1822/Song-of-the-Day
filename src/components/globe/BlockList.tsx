"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { blockUser, peopleToBlock, unblockUser, type BlockPick, type MySettings } from "@/app/actions";

type Blocked = MySettings["blocked"][number];

// The Blocked people row of My profile, opened: everyone on TopTrack in one
// list you can scroll or search, each with Block (or Unblock). Blocking hides
// your profile, globe and songs from them (and theirs from you), takes you off
// each other's globes, and they aren't told. The people you've blocked sit at
// the top so they're easy to find again.
export function BlockList({ blocked, onChange }: { blocked: Blocked[]; onChange(next: Blocked[]): void }) {
  const [people, setPeople] = useState<BlockPick[] | null | undefined>(undefined);
  const [q, setQ] = useState("");
  const [asking, setAsking] = useState<string | null>(null); // whose Block is waiting for a second tap
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(PAGE);

  useEffect(() => {
    let on = true;
    peopleToBlock()
      .then((p) => on && setPeople(p))
      .catch(() => on && setPeople(null));
    return () => {
      on = false;
    };
  }, []);

  const term = q.trim().replace(/^@/, "").toLowerCase();
  const hit = (p: { username: string; display_name: string }) =>
    !term || p.display_name.toLowerCase().includes(term) || p.username.toLowerCase().includes(term);
  const blockedIds = useMemo(() => new Set(blocked.map((b) => b.id)), [blocked]);
  const rest = useMemo(() => (people ?? []).filter((p) => !blockedIds.has(p.id) && hit(p)), [people, blockedIds, term]); // eslint-disable-line react-hooks/exhaustive-deps
  const mine = blocked.filter(hit);

  // more names come in as you scroll to the bottom
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = end.current;
    if (!el) return;
    const io = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && setShown((n) => n + PAGE), { rootMargin: "300px" });
    io.observe(el);
    return () => io.disconnect();
  }, [people, rest.length > shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const block = async (p: BlockPick) => {
    setBusy(p.id);
    setError(null);
    const r = await blockUser(p.id);
    setBusy(null);
    setAsking(null);
    if (r.error) return setError(r.error);
    onChange([{ id: p.id, username: p.username, display_name: p.display_name }, ...blocked]);
    // blocking also takes them off your globe
    setPeople((list) => list?.map((x) => (x.id === p.id ? { ...x, friend: false } : x)) ?? list);
  };
  const unblock = async (b: Blocked) => {
    setBusy(b.id);
    setError(null);
    await unblockUser(b.id);
    setBusy(null);
    onChange(blocked.filter((x) => x.id !== b.id));
    // back in the list below, where they belong alphabetically
    setPeople((list) =>
      list && !list.some((x) => x.id === b.id)
        ? [...list, { ...b, avatar_url: null, friend: false }].sort((a, z) => a.display_name.localeCompare(z.display_name))
        : list,
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs leading-relaxed text-card-muted">
        People you block can&apos;t see your profile, your globe or your songs, and you won&apos;t see theirs. It takes you off each
        other&apos;s globes. They aren&apos;t told.
      </p>

      <label className="flex h-11 items-center gap-2 rounded-full border border-line bg-white px-4 focus-within:border-card-ink">
        <SearchIcon />
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setShown(PAGE); // a new search starts back at the top of the list
          }}
          placeholder="Search everyone"
          autoCapitalize="none"
          autoCorrect="off"
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-card-muted"
        />
      </label>

      {error && <p className="text-xs font-semibold text-accent-deep">{error}</p>}

      {mine.length > 0 && (
        <div className="flex flex-col">
          <Heading>Blocked · {blocked.length}</Heading>
          {mine.map((b) => (
            <Person key={b.id} name={b.display_name} username={b.username} url={null} dim>
              <button
                type="button"
                disabled={busy === b.id}
                onClick={() => unblock(b)}
                className="h-8 rounded-full border border-line px-3.5 text-xs font-semibold text-card-ink active:bg-card-ink/5 disabled:opacity-50"
              >
                {busy === b.id ? "…" : "Unblock"}
              </button>
            </Person>
          ))}
        </div>
      )}

      <div className="flex flex-col">
        <Heading>Everyone{people ? ` · ${rest.length}` : ""}</Heading>
        {people === undefined && <p className="py-3 text-sm text-card-muted">Loading everyone…</p>}
        {people === null && <p className="py-3 text-sm">Couldn&apos;t load people. Check your connection and try again.</p>}
        {people && rest.length === 0 && (
          <p className="py-3 text-sm text-card-muted">{term ? `Nobody matches “${q.trim()}”.` : "Nobody else here yet."}</p>
        )}
        {rest.slice(0, shown).map((p) => (
          <Person key={p.id} name={p.display_name} username={p.username} url={p.avatar_url} tag={p.friend ? "On your globe" : null}>
            {asking === p.id ? (
              <span className="flex items-center gap-1.5">
                <button type="button" onClick={() => setAsking(null)} className="h-8 px-2 text-xs font-semibold text-card-muted">
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy === p.id}
                  onClick={() => block(p)}
                  className="h-8 rounded-full bg-accent-deep px-3.5 text-xs font-semibold text-white active:opacity-80 disabled:opacity-50"
                >
                  {busy === p.id ? "Blocking…" : "Block"}
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setAsking(p.id)}
                className="h-8 rounded-full border border-card-ink px-3.5 text-xs font-semibold text-card-ink active:bg-card-ink/5"
              >
                Block
              </button>
            )}
          </Person>
        ))}
        {rest.length > shown && <div ref={end} className="py-3 text-center text-xs text-card-muted">More…</div>}
      </div>
    </div>
  );
}

const PAGE = 40;

function Heading({ children }: { children: React.ReactNode }) {
  return <div className="pb-1 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-card-muted">{children}</div>;
}

function Person({
  name,
  username,
  url,
  tag = null,
  dim = false,
  children,
}: {
  name: string;
  username: string;
  url: string | null;
  tag?: string | null;
  dim?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-[52px] items-center gap-3 border-b border-line py-1.5 last:border-b-0">
      <span
        aria-hidden
        className={`flex h-9 w-9 flex-none items-center justify-center overflow-hidden text-[13px] font-semibold ${dim ? "opacity-50 grayscale" : ""}`}
        style={{
          borderRadius: "26%",
          background: url ? `center / cover no-repeat url("${url}")` : "linear-gradient(135deg, #FFE1D6, #F6A9A0)",
          color: "#8A2A22",
          boxShadow: "0 0 0 1.5px #1D2433",
        }}
      >
        {!url && initials(name)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={`truncate text-sm font-semibold ${dim ? "text-card-muted" : ""}`}>{name}</span>
        <span className="truncate text-xs text-card-muted">
          @{username}
          {tag && <span className="text-card-ink"> · {tag}</span>}
        </span>
      </span>
      {children}
    </div>
  );
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

const SearchIcon = () => (
  <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="flex-none text-card-muted">
    <circle cx="11" cy="11" r="6.5" />
    <path d="M16 16l4.5 4.5" />
  </svg>
);
