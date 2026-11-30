"use client";

import { useState, useSyncExternalStore } from "react";
import { inviteUrl } from "@/lib/invite";

// Invites. InviteButton sits beside the Globe header (and in My Core, People): one tap opens the
// share sheet with your link (or copies it where there's no share sheet).
// Finding friends from your contacts is in Contacts.tsx.

const noop = () => () => {};
const useOrigin = () =>
  useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
const inviteMessage = (link: string) => `Come put your top track on my globe: ${link}`;

export function InviteButton({ username }: { username: string }) {
  const origin = useOrigin();
  const [copied, setCopied] = useState(false);
  const link = inviteUrl(origin, username);

  const share = async () => {
    if (navigator.share) {
      await navigator.share({ title: "TopTrack", text: inviteMessage(link) }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(link).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      onClick={share}
      className="flex h-9 flex-none items-center gap-1.5 rounded-full bg-accent px-3.5 text-xs font-semibold text-white active:scale-95"
    >
      <ShareIcon />
      {copied ? "Link copied" : "Invite"}
    </button>
  );
}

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
