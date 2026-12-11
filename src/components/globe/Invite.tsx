"use client";

import { useState, useSyncExternalStore } from "react";
import { inviteUrl } from "@/lib/invite";

// Invites. InviteButton sits beside the TopTracks header (and in My Globe, Friends > Add). Where
// the app can make a Story it asks first: "Send link" opens the share sheet with your link (or
// copies it where there's no share sheet), "Share to Story" makes an invite Story (ShareStory.tsx).
// Finding friends from your contacts is in Contacts.tsx.

const noop = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
const MENU_W = 200;
const inviteMessage = (link: string) => `Come put your top track on my globe: ${link}`;

// The menu opens under the button, lined up with whichever edge of it keeps the menu on screen:
// beside the TopTracks header the button sits on the left, so the menu runs right; in My Globe,
// Friends > Add, it sits at the right edge of the panel, so the menu has to run left (it used to
// run right there and was cut off by the panel's edge, with Share to Story hidden under the
// Daily Globe tab).
export function InviteButton({ username, onStory }: { username: string; onStory?(): void }) {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const [asking, setAsking] = useState(false);
  const [toLeft, setToLeft] = useState(false);
  const link = inviteUrl(origin, username);

  const share = async () => {
    setAsking(false);
    if (navigator.share) {
      await navigator.share({ title: "TopTrack", text: inviteMessage(link) }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const choice = "flex h-11 w-full items-center gap-2.5 rounded-full px-4 text-left text-[14px] font-semibold active:scale-[0.98]";
  return (
    <span className="relative inline-flex">
    <button
      type="button"
      onClick={
        onStory
          ? (e) => {
              const r = e.currentTarget.getBoundingClientRect();
              setToLeft(r.left + MENU_W > window.innerWidth - 12);
              setAsking((a) => !a);
            }
          : share
      }
      aria-expanded={onStory ? asking : undefined}
      className="flex h-9 flex-none items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-white active:scale-95"
    >
      <ShareIcon />
      {copied ? "Link copied" : "Invite"}
    </button>
    {asking && onStory && (
      <>
        <button type="button" aria-label="Close" onClick={() => setAsking(false)} className="fixed inset-0 z-[60] cursor-default" />
        <span
          role="menu"
          className={`absolute ${toLeft ? "right-0" : "left-0"} top-11 z-[61] flex flex-col gap-1 rounded-[22px] border-[2.5px] border-[#0d2a3f] bg-[#fffdf6] p-1.5 text-[#0d2a3f]`}
          style={{ width: MENU_W, boxShadow: "4px 5px 0 #0d2a3f" }}
        >
          <button type="button" role="menuitem" onClick={share} className={choice}>
            <ShareIcon />
            Send link
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setAsking(false);
              onStory();
            }}
            className={`${choice} bg-accent text-white`}
          >
            <StoryIcon />
            Share to Story
          </button>
        </span>
      </>
    )}
    </span>
  );
}

const StoryIcon = () => (
  <svg aria-hidden width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="18" height="18" rx="5" />
    <circle cx="12" cy="12" r="4" />
  </svg>
);

const ShareIcon = () => (
  <svg
    aria-hidden
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2.4"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6" />
  </svg>
);
