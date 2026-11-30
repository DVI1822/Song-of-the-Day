"use client";

import { useEffect, useState, type Ref } from "react";
import type { Profile } from "@/lib/types";
import type { GlobeApi } from "./api";
import { CloseIcon, coverRadius } from "./ui";

// A person, big, after the camera flies to their picture on a globe of
// people: the same card a song opens into, with their picture where the cover
// goes and their name and bio where the song's title goes. From here, open
// their globe.
export function Person({
  person,
  art,
  you,
  here,
  cover,
  left,
  top,
  api,
  onClose,
  onGlobe,
  rootRef,
  backdropRef,
  cardRef,
}: {
  person: Profile;
  // the tile's own picture (their photo, or their initials on their colour)
  art: string;
  you: boolean;
  // this is already their globe
  here: boolean;
  cover: number;
  left: number;
  top: number;
  api: GlobeApi;
  onClose(): void;
  onGlobe(): void;
  rootRef: Ref<HTMLDivElement>;
  backdropRef: Ref<HTMLDivElement>;
  cardRef: Ref<HTMLDivElement>;
}) {
  const [bio, setBio] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    api.bio?.(person.id).then((b) => on && setBio(b?.trim() || null)).catch(() => {});
    return () => {
      on = false;
    };
  }, [api, person.id]);

  // the card never runs off the bottom of a short screen
  const lift = Math.max(0, Math.min(top - 12, top + 42 + cover + 14 + 150 + 24 - (typeof window === "undefined" ? 9999 : window.innerHeight)));

  return (
    <div ref={rootRef} className="fixed inset-0 z-[480]">
      <div ref={backdropRef} className="absolute inset-0" style={{ opacity: 0 }} />
      <button type="button" onClick={onClose} aria-label="Back to the globe" className="absolute inset-0 cursor-default touch-none" />
      <div
        ref={cardRef}
        className="absolute flex flex-col gap-3.5"
        style={{ left, top: top - lift, width: cover, opacity: 0, transformOrigin: `${cover / 2}px ${42 + cover / 2}px` }}
      >
        <div
          aria-hidden
          className="absolute -inset-x-3.5 -bottom-4 -top-2 rounded-[30px] border border-white/50 bg-white/95"
          style={{ boxShadow: "0 30px 80px -30px rgba(13,42,63,0.45)" }}
        />
        <div className="relative flex h-7 items-center justify-between">
          <div className="min-w-0 truncate text-xs text-muted">@{person.username}</div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2.5 flex h-11 w-11 items-center justify-center text-card-ink">
            <CloseIcon size={20} />
          </button>
        </div>
        {/* their picture, the same rounded square as their tile on the globe */}
        <div
          role="img"
          aria-label={person.display_name}
          className="relative"
          style={{
            width: cover,
            height: cover,
            borderRadius: coverRadius(cover),
            background: `center / cover no-repeat ${art}`,
            boxShadow: "0 40px 90px -30px rgba(13,42,63,0.55), inset 0 0 0 2.5px #1D2433",
          }}
        />
        <div className="relative flex flex-col gap-1">
          <div className="display line-clamp-2 break-words text-[26px] leading-tight text-card-ink">
            {you ? `${person.display_name} (you)` : person.display_name}
          </div>
          {bio && <div className="text-[15px] leading-snug text-card-ink">{bio}</div>}
        </div>
        {!here && (
          <button
            type="button"
            onClick={onGlobe}
            className="relative flex h-11 items-center justify-center gap-2 self-start rounded-full border-[2.5px] border-[#1D2433] bg-accent px-5 text-[15px] font-semibold text-white active:translate-y-[1px]"
          >
            <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18" />
            </svg>
            {you ? "My Globe" : `${person.display_name.split(/\s+/)[0]}'s globe`}
          </button>
        )}
      </div>
    </div>
  );
}
