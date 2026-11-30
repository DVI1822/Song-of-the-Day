"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { initials } from "@/lib/day";
import type { Profile } from "@/lib/types";
import type { GlobeApi } from "./api";
import { CloseIcon } from "./ui";

// Someone's picture, big: tap the small one next to their name on their globe
// and it grows out of that spot into a card with their name and bio. Tap
// anywhere (or the X) and it shrinks back into place.
export function Person({
  person,
  from,
  api,
  go,
  onClose,
}: {
  person: Profile;
  // where the small picture sits on screen, so the big one grows out of it
  from: DOMRect | null;
  api: GlobeApi;
  // held open by a finger: true once it lets go, and the picture goes back
  go?: boolean;
  onClose(): void;
}) {
  const [bio, setBio] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    api
      .bio?.(person.id)
      .then((b) => on && setBio(b?.trim() || null))
      .catch(() => {});
    return () => {
      on = false;
    };
  }, [api, person.id]);

  const pic = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  const wash = useRef<HTMLDivElement>(null);
  const closing = useRef(false);

  // from the small picture to the big one, and the rest of the card fading up
  const grow = (back: boolean) => {
    const el = pic.current;
    const anims: Animation[] = [];
    if (el?.animate && from) {
      const to = el.getBoundingClientRect();
      const dx = from.left + from.width / 2 - (to.left + to.width / 2),
        dy = from.top + from.height / 2 - (to.top + to.height / 2),
        k = from.width / to.width;
      const small = { transform: `translate(${dx}px, ${dy}px) scale(${k})` },
        big = { transform: "none" };
      anims.push(
        el.animate(back ? [big, small] : [small, big], {
          duration: back ? 260 : 420,
          easing: back ? "cubic-bezier(.5,0,.75,.4)" : "cubic-bezier(.2,.8,.25,1)",
          fill: "forwards",
        }),
      );
    }
    for (const [r, o] of [
      [card, 1],
      [wash, 1],
    ] as const) {
      const e = r.current;
      if (e?.animate)
        anims.push(
          e.animate(back ? [{ opacity: o }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: o }], {
            duration: back ? 200 : 300,
            easing: "ease-out",
            fill: "forwards",
          }),
        );
    }
    return anims;
  };
  useLayoutEffect(() => {
    grow(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    const a = grow(true);
    if (a.length) Promise.all(a.map((x) => x.finished)).then(onClose, onClose);
    else onClose();
  };
  useEffect(() => {
    if (go) close();
  });
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  });

  const size = "min(calc(100vw - 64px), 340px)";
  return (
    <div className="pointer-events-auto fixed inset-0 z-[540] flex items-center justify-center px-8" role="dialog" aria-label={person.display_name}>
      <div ref={wash} className="absolute inset-0 bg-[rgba(8,14,26,0.45)]" onClick={close} />
      <div className="relative flex flex-col items-center gap-4" style={{ width: size }} onClick={close}>
        <div
          ref={pic}
          className="relative flex items-center justify-center overflow-hidden font-semibold"
          style={{
            width: size,
            height: size,
            // the same rounded square as their tile on the globe
            borderRadius: "26%",
            background: person.avatar_url ? `center / cover no-repeat url("${person.avatar_url}")` : "linear-gradient(135deg, #FFE1D6, #F6A9A0)",
            color: "#8A2A22",
            fontSize: 110,
            boxShadow: "0 0 0 3px #1D2433, 0 40px 90px -30px rgba(0,0,0,0.6)",
          }}
        >
          {!person.avatar_url && initials(person.display_name)}
        </div>
        <div ref={card} className="relative w-full rounded-[26px] bg-white px-5 py-4 text-left" style={{ boxShadow: "0 0 0 2.5px #1D2433" }}>
          <button type="button" onClick={close} aria-label="Close" className="absolute right-2 top-2 flex h-10 w-10 items-center justify-center text-card-ink">
            <CloseIcon size={18} />
          </button>
          <div className="display pr-10 text-[26px] leading-tight text-card-ink">{person.display_name}</div>
          <div className="text-[13px] text-card-muted">@{person.username}</div>
          {bio && <div className="mt-2 text-[16px] leading-snug text-card-ink">{bio}</div>}
        </div>
      </div>
    </div>
  );
}
