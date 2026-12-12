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
// Three looks, picked by `look`:
//   stickers: paper stickers slapped on the cover, tilted, left and right
//   chat:     a group chat rising up the cover, yours on the right in red
//   float:    the bubbles keep drifting up through the cover like bubbles in
//             a drink; tap one to stop them all and read it
//
// Only the newest notes that fit on the cover are shown; "+N earlier" opens
// the full list (NotesSheet). Every move is the Web Animations API inside
// [data-motion], so it plays with Reduce Motion on, like the song's buttons.

export type BlurbLook = "stickers" | "chat" | "float";
export const BLURB_LOOKS: BlurbLook[] = ["stickers", "chat", "float"];

const INK = "#1D2433";
const CORAL = "#ff5e57";
const TILTS = [-4, 3.5, -2.5, 4.5, -3.5, 2];
const COMPOSER = 52; // the pill's height plus its gap from the cover's edge
const TOP = 52; // room for the X and the "+N earlier" chip
const FLOAT_MAX = 5; // the newest this many float; the rest are under "+N earlier"
const LANES = [0.03, 0.33, 0.12, 0.3, 0.06];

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
  look,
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
  look: BlurbLook;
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
    if (look === "float") return;
    let n = 0;
    for (const note of notes) {
      const it = items.current.get(note.id);
      if (it && it.offsetTop < 6) n++;
    }
    // measured from the DOM, so it can only be set once it's laid out
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFit(notes.length - n);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids, look, size]);

  const hidden = look === "float" ? Math.max(0, notes.length - FLOAT_MAX) : fit === null ? 0 : notes.length - fit;
  const shown = notes.slice(hidden);

  // the wash over the cover fades in, and out again on the way back
  useEffect(() => {
    wash.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out", fill: "both" });
  }, []);

  // in they shoot: from the note button, up in an arc, a little overshoot,
  // and they land tilted where they belong. Each new one (yours) does it too.
  useLayoutEffect(() => {
    if (fit === null || look === "float") return;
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
      const tilt = look === "stickers" ? tiltOf(n.id) : 0;
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(0.15) rotate(0deg)`, opacity: 0 },
          { transform: `translate(${dx * 0.6}px, ${dy * 0.55}px) scale(0.5) rotate(${-tilt}deg)`, opacity: 1, offset: 0.25 },
          { transform: `translate(${dx * 0.08}px, -14px) scale(1.12) rotate(${tilt * 1.6}deg)`, offset: 0.72 },
          { transform: `translate(0, 0) scale(1) rotate(${tilt}deg)` },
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

  // float: each bubble rises from the bottom of the cover to the top,
  // swaying, round and round, spread out so they take turns. The first time
  // they come up out of the note button (yours out of the pill), on an inner
  // layer, so the rising never stops under it.
  const floated = useRef(new Set<string>());
  useLayoutEffect(() => {
    if (look !== "float") return;
    const cover = box.current?.getBoundingClientRect();
    const list = notes.slice(-FLOAT_MAX);
    const n = list.length;
    const H = size - COMPOSER;
    const dur = Math.max(9000, n * 2200);
    const anims: Animation[] = [];
    const pr = fromPill.current ? pill.current?.getBoundingClientRect() : null;
    fromPill.current = false;
    let k = 0;
    list.forEach((note, i) => {
      const el = items.current.get(note.id);
      if (!el || !cover) return;
      const x = Math.round(LANES[i % LANES.length] * size);
      const sway = (i % 2 ? 1 : -1) * 9;
      const h = el.offsetHeight;
      const loop = el.animate(
        [
          { transform: `translate(${x}px, ${H - h}px)`, opacity: 0 },
          { transform: `translate(${x}px, ${H - h - 8}px)`, opacity: 1, offset: 0.04 },
          { transform: `translate(${x + sway}px, ${(H - h + TOP) / 2}px)`, opacity: 1, offset: 0.42 },
          { transform: `translate(${x - sway}px, ${TOP + 4}px)`, opacity: 1, offset: 0.8 },
          // and gone before they reach the X and "+N earlier"
          { transform: `translate(${x}px, ${TOP - h * 0.6}px)`, opacity: 0 },
        ],
        { duration: dur, iterations: Infinity, easing: "linear" },
      );
      // newest lowest: each one a step further up its way than the next
      loop.currentTime = ((n - 1 - i) / n) * dur * 0.8 + dur * 0.05;
      anims.push(loop);
      if (floated.current.has(note.id)) return;
      floated.current.add(note.id);
      const inner = el.firstElementChild as HTMLElement | null;
      if (!inner) return;
      const b = inner.getBoundingClientRect();
      const o = pr ? { x: pr.left + pr.width / 2, y: pr.top + pr.height / 2 } : { x: cover.left + from.x, y: cover.top + from.y };
      const dx = o.x - (b.left + b.width / 2);
      const dy = o.y - (b.top + b.height / 2);
      anims.push(
        inner.animate(
          [
            { transform: `translate(${dx}px, ${dy}px) scale(0.15)`, opacity: 0 },
            { transform: `translate(${dx * 0.5}px, ${dy * 0.5}px) scale(0.6)`, opacity: 1, offset: 0.3 },
            { transform: "translate(0, -10px) scale(1.1)", offset: 0.75 },
            { transform: "none" },
          ],
          { duration: 640, delay: k++ * 110, easing: "cubic-bezier(.25,.8,.3,1)", fill: "backwards" },
        ),
      );
    });
    const el = box.current;
    if (k && el) {
      el.style.overflow = "visible";
      clearTimeout(clip.current);
      clip.current = setTimeout(() => (el.style.overflow = ""), 640 + k * 110);
    }
    return () => anims.forEach((x) => x.cancel());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, ids, size]);
  // tap a floating one: they all hold still while you read it
  useEffect(() => {
    if (look !== "float") return;
    for (const el of items.current.values()) for (const a of el.getAnimations()) {
        if (open) a.pause();
        else a.play();
      }
  }, [open, look]);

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

  const washTone = look === "chat" ? "rgba(11,31,61,0.74)" : look === "float" ? "rgba(11,31,61,0.5)" : "rgba(11,31,61,0.38)";

  const bubble = (n: Note, i: number, off: boolean) => {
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

    if (look === "chat") {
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
    }

    // stickers and float: a paper speech bubble with an ink outline and a
    // tail, the friend's little tile tucked in it
    const tilt = look === "stickers" ? tiltOf(n.id) : 0;
    const left = look === "stickers" ? i % 2 === 0 : true;
    return (
      <div
        key={n.id}
        ref={set}
        className={
          look === "float"
            ? `absolute left-0 top-0 w-[62%] ${off ? "hidden" : ""}`
            : `max-w-[80%] flex-none ${left ? "self-start" : "self-end"} ${off ? "invisible" : ""}`
        }
        style={look === "stickers" ? { transform: `rotate(${tilt}deg)` } : undefined}
      >
        <button
          type="button"
          onClick={tap}
          className={`relative flex w-full items-start gap-2 rounded-[16px] px-2.5 py-2 text-left ${own ? "text-white" : "text-card-ink"}`}
          style={{
            background: own ? CORAL : "#FFFDF6",
            boxShadow: `0 0 0 1.5px ${INK}, 0 8px 18px -10px rgba(13,42,63,0.6)`,
          }}
        >
          <Face p={n.user} size={24} className="mt-px" />
          <span className="min-w-0 flex-1">
            {body}
            {isOpen && meta}
          </span>
          <Tail side={look === "float" ? "left" : left ? "left" : "right"} fill={own ? CORAL : "#FFFDF6"} />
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
      <div ref={wash} className="absolute inset-0" style={{ background: washTone, borderRadius: radius, opacity: 0 }} />
      {/* the notes: anchored to the bottom, so they pile up from the pill */}
      <div
        ref={box}
        className="absolute inset-x-3 flex flex-col justify-end gap-2.5 overflow-hidden"
        style={{
          top: look === "float" ? 0 : TOP - 8,
          bottom: COMPOSER - 8,
          // room inside the clip for the tails, tilts and shadows
          paddingTop: look === "float" ? 0 : 8,
          paddingBottom: 14,
          ...(look === "float" ? { left: 0, right: 0 } : {}),
        }}
      >
        {notes.map((n, i) => bubble(n, i, i < hidden))}
        {r === null && <div className="self-center text-sm text-white/80">Loading…</div>}
        {r && !notes.length && (
          <div
            className="self-start rounded-[16px] border-[1.5px] border-dashed border-white/80 px-3 py-2 text-[14px] text-white"
            style={{ transform: look === "stickers" ? "rotate(-2deg)" : undefined }}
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

// a little tail off the bubble's bottom corner, outlined in ink
function Tail({ side, fill }: { side: "left" | "right"; fill: string }) {
  return (
    <svg
      aria-hidden
      width="14"
      height="10"
      viewBox="0 0 14 10"
      className="absolute -bottom-[8.5px]"
      style={{ [side]: 16, transform: side === "right" ? "scaleX(-1)" : undefined }}
    >
      <path d="M0.5 0.5 L3 9 L12 0.5" fill={fill} stroke={INK} strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M1.4 -1 H11.5" stroke={fill} strokeWidth="2.6" />
    </svg>
  );
}

const tiltOf = (id: string) => TILTS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % TILTS.length];

// Which look, while we're trying them: ?blurbs=chat (or stickers, float) in
// the address sets it, and it sticks on this device.
export function blurbLook(): BlurbLook {
  if (typeof window === "undefined") return "stickers";
  const q = new URLSearchParams(location.search).get("blurbs") as BlurbLook | null;
  if (q && BLURB_LOOKS.includes(q)) localStorage.setItem("tt-blurbs", q);
  const v = localStorage.getItem("tt-blurbs") as BlurbLook | null;
  return v && BLURB_LOOKS.includes(v) ? v : "stickers";
}
