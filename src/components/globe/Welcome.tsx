"use client";

import { useSyncExternalStore } from "react";
import type { GlobeApi } from "./api";
import { glass } from "./ui";
import { enableAppPush, isApp } from "@/lib/native";
import { markNewsSeen } from "./News";

// The first-run Welcome: the Welcome tab of the Key sheet (Guide.tsx) opens
// by itself the first time each person signs in on a device, and the ? at
// the top right opens it again. Closing it the first time is also when we ask
// to send nudges, since browsers only ask after a tap.

// Seen, per person: a friend signing in on the same phone still gets it.
// The old one-per-device Welcome card's flag counts too, so people who
// already had that aren't stopped again.
const OLD_KEY = "sotd-welcome-seen";
const seenKey = (userId: string) => `tt-guide-seen:${userId}`;
const subs = new Set<() => void>();
function read(userId: string) {
  try {
    return localStorage.getItem(seenKey(userId)) === "1" || localStorage.getItem(OLD_KEY) === "1";
  } catch {
    return true;
  }
}
export function markWelcomeSeen(userId: string) {
  try {
    localStorage.setItem(seenKey(userId), "1");
  } catch {}
  // someone new just saw everything in the Welcome: no "what's new" for them
  markNewsSeen(userId);
  subs.forEach((f) => f());
}
const sub = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const useWelcomeSeen = (userId: string) =>
  useSyncExternalStore(
    sub,
    () => read(userId),
    () => true,
  );

// The first close: remember it, and ask about nudges while there's a tap to ask in.
export function firstWelcomeClose(api: GlobeApi, userId: string) {
  markWelcomeSeen(userId);
  notifyLater(3); // it's asking right now, so the notifications card holds off
  enablePush(api, true);
}

// The little ? that brings it back.
type HelpProps = { dark: boolean; onClick(): void; buttonRef: (el: HTMLButtonElement | null) => void };
export function HelpButton({ dark, onClick, buttonRef }: HelpProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label="Welcome to TopTrack: how it works"
      className="absolute right-3 top-[max(14px,env(safe-area-inset-top))] z-[430] flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold"
      style={glass(dark)}
    >
      ?
    </button>
  );
}

// When the notifications card (Notify.tsx) may next ask.
export const LATER_KEY = "sotd-notify-later";
export function notifyLater(days: number) {
  try {
    localStorage.setItem(LATER_KEY, String(Date.now() + days * 24 * 60 * 60 * 1000));
  } catch {}
}

// Nudges at noon and 9 PM, and the 7 PM crown reminder. With `ask`, a browser that hasn't been asked yet
// gets asked (this has to start right inside a tap); otherwise this only
// refreshes a subscription the person already allowed.
export async function enablePush(api: GlobeApi, ask: boolean) {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!api.savePush || typeof window === "undefined") return;
  // the iPhone app: Apple's own notifications instead (lib/native)
  if (isApp()) {
    const save = api.savePush;
    return enableAppPush((endpoint) => save({ endpoint, p256dh: "", auth: "" }), ask);
  }
  if (!key) return;
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
  try {
    if (Notification.permission === "default" && ask && (await Notification.requestPermission()) !== "granted") return;
    if (Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.register("/sw.js");
    await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ??
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromBase64Url(key) }));
    const json = sub.toJSON();
    if (json.keys?.p256dh && json.keys.auth) await api.savePush({ endpoint: sub.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth });
  } catch {
    // no nudges on this browser; everything else carries on
  }
}

function fromBase64Url(s: string) {
  const b = atob((s + "=".repeat((4 - (s.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}
