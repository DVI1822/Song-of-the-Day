"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatTime } from "@/lib/day";
import type { Note, Post, Reactions } from "@/lib/types";
import type { GlobeApi } from "./api";
import { CloseIcon, Face } from "./ui";

// Notes as little blurbs on the song itself: tap the note button and the
// notes shoot up out of it into the cover, one after another, and land there
// as speech bubbles. Tap the note button again (or the X, or an empty bit of
// the cover) and they drop back into the button. Leave a note from the pill
// at the bottom of the cover and yours shoots up to join them.
//
// They pile up from the bottom like a group chat over the darkened cover,
// friends on the left with their faces, yours on the right in red.
//
// Only the newest notes that fit on the cover are shown; "+N earlier" opens
// the full list (NotesSheet). Every move is the Web Animations API inside
// [data-motion], so it plays with Reduce Motion on, like the song's buttons.

const INK = "#1D2433";
const COMPOSER = 52; // the pill's height plus its gap from the cover's edge
const TOP = 52; // room for the X and the "+N earlier" chip

export function NoteBlurbs({
  api,
  post,
  r,
  setR,
  meId,
  mine,
  who,
  size,
  radius,
  from,
  closing,
  onClosed,
  onClose,
  onAll,
  onKeyboard,
}: {
  api: GlobeApi;
  post: Post;
  r: Reactions | null;
  setR(r: Reactions): void;
  meId: string;
  mine: boolean;
  who: string;
  size: number; // the cover's width (it's square)
  radius: number;
  // where the note button is, from the cover's top left: they shoot out of it
  from: { x: number; y: number };
  closing: boolean; // dropping back into the button
  onClosed(): void;
  onClose(): void;
  onAll(): void; // the full list
  // the keyboard's covering the pill by this much: lift the card
  onKeyboard(px: number): void;
}) {
  const notes = r?.notes ?? [];
  const first = who.split(" ")[0];
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null); // the blurb tapped: its name, time, Delete/Report
  const [reported, setReported] = useState<string | null>(null);
  const [fit, setFit] = useState<number | null>(null); // how many of the newest fit
  const box = useRef<HTMLDivElement>(null);
  const wash = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<string, HTMLDivElement>());
  const flown = useRef(new Set<string>()); // the ones already landed
  const pill = useRef<HTMLFormElement>(null);
  const fromPill = useRef(false);
  const clip = useRef<ReturnType<typeof setTimeout>>(undefined);

  // how many fit: everything's laid out piled up from the bottom, and the
  // oldest that spill off the top are hidden (shown under "+N earlier")
  const ids = notes.map((n) => n.id).join(",");
  useLayoutEffect(() => {
    let n = 0;
    for (const note of notes) {
      const it = items.current.get(note.id);
      if (it && it.offsetTop < 6) n++;
    }
    // measured from the DOM, so it can only be set once it's laid out
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFit(notes.length - n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, size]);

  const hidden = fit === null ? 0 : notes.length - fit;
  const shown = notes.slice(hidden);

  // the wash over the cover fades in, and out again on the way back
  useEffect(() => {
    wash.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out", fill: "both" });
  }, []);

  // in they shoot: from the note button, up in an arc, a little overshoot,
  // and they land in the chat. Each new one (yours) does it too.
  useLayoutEffect(() => {
    if (fit === null) return;
    const cover = box.current?.parentElement?.getBoundingClientRect();
    if (!cover) return;
    // your own new one comes up out of the pill; the rest out of the button
    const pr = fromPill.current ? pill.current?.getBoundingClientRect() : null;
    fromPill.current = false;
    const o = pr ? { x: pr.left + pr.width / 2 - cover.left, y: pr.top + pr.height / 2 - cover.top } : from;
    let k = 0;
    for (const n of shown) {
      if (flown.current.has(n.id)) continue;
      flown.current.add(n.id);
      const el = items.current.get(n.id);
      if (!el) continue;
      const b = el.getBoundingClientRect();
      const dx = o.x - (b.left + b.width / 2 - cover.left);
      const dy = o.y - (b.top + b.height / 2 - cover.top);
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(0.15)`, opacity: 0 },
          { transform: `translate(${dx * 0.6}px, ${dy * 0.55}px) scale(0.5)`, opacity: 1, offset: 0.25 },
          { transform: `translate(${dx * 0.08}px, -14px) scale(1.1)`, offset: 0.72 },
          { transform: "none" },
        ],
        { duration: 620, delay: k * 85, easing: "cubic-bezier(.25,.8,.3,1)", fill: "backwards" },
      );
      k++;
    }
    // while they fly in from the button below, nothing's clipped
    const el = box.current;
    if (k && el) {
      el.style.overflow = "visible";
      clearTimeout(clip.current);
      clip.current = setTimeout(() => (el.style.overflow = ""), 620 + k * 85);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fit, ids]);

  // out: they drop back into the note button, newest first, and the wash goes
  useEffect(() => {
    if (!closing) return;
    const cover = box.current?.parentElement?.getBoundingClientRect();
    const all = [...items.current.values()].reverse();
    let last: Animation | undefined;
    all.forEach((el, k) => {
      if (!cover) return;
      for (const a of el.getAnimations()) a.pause();
      const b = el.getBoundingClientRect();
      const dx = from.x - (b.left + b.width / 2 - cover.left);
      const dy = from.y - (b.top + b.height / 2 - cover.top);
      const now = getComputedStyle(el).transform;
      const base = now === "none" ? "" : now;
      last = el.animate(
        [
          { transform: base || "none", opacity: 1 },
          { transform: `translate(${dx}px, ${dy}px) ${base} scale(0.15)`, opacity: 0 },
        ],
        { duration: 300, delay: k * 35, easing: "cubic-bezier(.5,0,.75,.4)", fill: "forwards" },
      );
    });
    pill.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
    const w = wash.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: 140, fill: "forwards" });
    Promise.all([last?.finished, w?.finished].filter(Boolean))
      .catch(() => {})
      .then(onClosed);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const res = await api.addNote(post.id, text);
    setBusy(false);
    if (!res.note) return setError(res.error ?? "Couldn't post that note. Try again.");
    setText("");
    // yours shoots up out of the pill, not the note button
    fromPill.current = true;
    setR({ feels: r?.feels ?? [], notes: [...notes, res.note], saved: r?.saved });
  };
  const remove = async (n: Note) => {
    const res = await api.deleteNote(n.id);
    if (res.error) return setError(res.error);
    setOpen(null);
    setR({ feels: r?.feels ?? [], notes: notes.filter((x) => x.id !== n.id), saved: r?.saved });
  };
  const report = async (n: Note) => {
    const res = await api.report({ reportedId: n.user.id, postId: post.id, reason: "offensive", note: `Note: ${n.body}` });
    if (res.error) setError(res.error);
    else setReported(n.id);
  };

  // the keyboard: if it's come up over the pill, lift the card clear of it
  const focus = () => {
    const vv = window.visualViewport;
    const check = () => {
      const p = pill.current?.getBoundingClientRect();
      if (!p || !vv) return;
      const over = p.bottom + 12 - (vv.height + vv.offsetTop);
      if (over > 0) onKeyboard(over);
    };
    setTimeout(check, 350);
    vv?.addEventListener("resize", check, { once: true });
  };

  const bubble = (n: Note, off: boolean) => {
    const own = n.user.id === meId;
    const isOpen = open === n.id;
    const meta = (
      <div className={`mt-1 flex items-center gap-2 text-[10.5px] ${own ? "text-white/85" : "text-card-ink/60"}`}>
        <span className="truncate">
          {own ? "You" : n.user.display_name} · {formatTime(n.created_at, tz)}
        </span>
        {(own || mine) && (
          <button type="button" onClick={(e) => (e.stopPropagation(), remove(n))} className="font-semibold underline">
            Delete
          </button>
        )}
        {!own &&
          (reported === n.id ? (
            <span>Reported</span>
          ) : (
            <button type="button" onClick={(e) => (e.stopPropagation(), report(n))} className="font-semibold underline">
              Report
            </button>
          ))}
      </div>
    );
    const body = (
      <div className={`${isOpen ? "" : "line-clamp-3"} break-words text-[14px] leading-snug`}>{n.body}</div>
    );
    const set = (el: HTMLDivElement | null) => {
      if (el) items.current.set(n.id, el);
      else items.current.delete(n.id);
    };
    const tap = (e: React.MouseEvent) => {
      e.stopPropagation();
      setOpen(isOpen ? null : n.id);
    };

    return (
      <div key={n.id} ref={set} className={`flex max-w-[86%] flex-none items-end gap-1.5 ${own ? "self-end" : "self-start"} ${off ? "invisible" : ""}`}>
        {!own && <Face p={n.user} size={24} className="mb-0.5 ring-1 ring-white/70" />}
        <button
          type="button"
          onClick={tap}
          className={`rounded-[18px] px-3 py-[7px] text-left ${own ? "rounded-br-[6px] bg-accent text-white" : "rounded-bl-[6px] bg-white text-card-ink"}`}
        >
          {!own && <div className="mb-px text-[11px] font-semibold text-card-ink/55">{n.user.display_name.split(" ")[0]}</div>}
          {body}
          {isOpen && meta}
        </button>
      </div>
    );
  };

  return (
    <div
      data-motion
      className="absolute inset-0 z-[6]"
      style={{ borderRadius: radius }}
      onClick={(e) => {
        e.stopPropagation();
        if (open) setOpen(null);
        else onClose();
      }}
    >
      <div ref={wash} className="absolute inset-0" style={{ background: "rgba(11,31,61,0.74)", borderRadius: radius, opacity: 0 }} />
      {/* the notes: anchored to the bottom, so they pile up from the pill */}
      <div
        ref={box}
        className="absolute inset-x-3 flex flex-col justify-end gap-2.5 overflow-hidden"
        // a little room inside the clip so nothing's shaved off mid-bounce
        style={{ top: TOP - 8, bottom: COMPOSER - 8, paddingTop: 8, paddingBottom: 14 }}
      >
        {notes.map((n, i) => bubble(n, i < hidden))}
        {r === null && <div className="self-center text-sm text-white/80">Loading…</div>}
        {r && !notes.length && (
          <div
            className="self-start rounded-[16px] border-[1.5px] border-dashed border-white/80 px-3 py-2 text-[14px] text-white"
          >
            {mine ? "No notes yet." : `Tell ${first} what this one does for you.`}
          </div>
        )}
      </div>
      {/* top: earlier notes, and the X */}
      <div className="absolute inset-x-3 top-3 flex items-center justify-between">
        {hidden > 0 ? (
          <button
            type="button"
            onClick={(e) => (e.stopPropagation(), onAll())}
            className="rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-card-ink"
            style={{ boxShadow: `0 0 0 1.5px ${INK}` }}
          >
            +{hidden} earlier
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={(e) => (e.stopPropagation(), onClose())}
          aria-label="Close notes"
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-card-ink"
          style={{ boxShadow: `0 0 0 1.5px ${INK}` }}
        >
          <CloseIcon size={14} />
        </button>
      </div>
      {/* leave one */}
      <form
        ref={pill}
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="absolute inset-x-3 bottom-3 flex h-10 items-center gap-1.5 rounded-full bg-white pl-3.5 pr-1"
        style={{ boxShadow: `0 0 0 1.5px ${INK}` }}
      >
        <input
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 200))}
          onFocus={focus}
          onBlur={() => onKeyboard(0)}
          placeholder={mine ? "Reply to your notes" : `Leave ${first} a note`}
          aria-label="Write a note"
          className="h-full min-w-0 flex-1 bg-transparent text-base text-card-ink outline-none placeholder:text-card-ink/45"
        />
        <button
          type="submit"
          disabled={!text.trim() || busy}
          aria-label="Post note"
          className="flex h-8 w-8 flex-none items-center justify-center rounded-full bg-accent text-white disabled:opacity-40"
        >
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 19V5M5.5 11.5L12 5l6.5 6.5" />
          </svg>
        </button>
      </form>
      {error && (
        <div className="absolute inset-x-3 rounded-lg bg-white px-2 py-1 text-[12px] text-accent-deep" style={{ bottom: COMPOSER + 6 }}>
          {error}
        </div>
      )}
    </div>
  );
}
