"use client";

import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { PushNotifications } from "@capacitor/push-notifications";

// The TopTrack iPhone app (capacitor.config.ts) opens this same site in a
// web view. These are the few things it does differently there: push
// notifications go through Apple (a web view can't do web push), and the
// sign-in is also kept in the phone's own storage, so nobody has to sign in
// again even if the web view drops its cookies.

export const isApp = () => typeof window !== "undefined" && Capacitor.isNativePlatform();

// ---- push ------------------------------------------------------------------

export type AppPush = "granted" | "denied" | "ask";

export async function appPushState(): Promise<AppPush> {
  const { receive } = await PushNotifications.checkPermissions();
  return receive === "granted" ? "granted" : receive === "denied" ? "denied" : "ask";
}

let listening = false;

// With `ask`, shows the phone's own question if it hasn't been asked yet.
// Saves the phone's push address the same way a browser's is saved, as
// "apns:<token>" (see /api/push/send). The phone hands its token over in
// capital letters and the database only takes small ones (Apple takes
// either), so it's lowercased first.
export async function enableAppPush(save: (endpoint: string) => Promise<void>, ask: boolean) {
  if (!isApp() || Capacitor.getPlatform() !== "ios") return;
  try {
    let state = await appPushState();
    if (state === "ask" && ask) state = (await PushNotifications.requestPermissions()).receive === "granted" ? "granted" : "denied";
    if (state !== "granted") return;
    if (!listening) {
      listening = true;
      await PushNotifications.addListener("registration", ({ value }) => void saveToken(save, `apns:${value.toLowerCase()}`));
      // tapping a notification opens the page it points at
      await PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
        const url = (notification.data as { url?: string } | undefined)?.url;
        if (!url || !url.startsWith("/")) return;
        // the crown reminder opens its picker right where you are
        if (url.includes("crown=1") && window.location.pathname === "/") window.dispatchEvent(new Event("tt-crown"));
        // someone added you: My Globe > Friends > Add, right where you are
        else if (url.includes("friends=add") && window.location.pathname === "/") window.dispatchEvent(new Event("tt-friends"));
        else if (url !== window.location.pathname) window.location.assign(url);
      });
    }
    await PushNotifications.register();
  } catch {
    // no notifications on this phone; everything else carries on
  }
}

// Saving can lose a race with the sign-in coming back when the app opens,
// so a failed save tries again a few times instead of giving up quietly.
async function saveToken(save: (endpoint: string) => Promise<void>, endpoint: string) {
  for (const wait of [0, 3_000, 10_000, 30_000, 90_000]) {
    if (wait) await new Promise((r) => setTimeout(r, wait));
    try {
      await save(endpoint);
      return;
    } catch {}
  }
}

// ---- staying signed in ------------------------------------------------------

const KEY = "tt-refresh";

export async function rememberSignIn(refreshToken: string | null) {
  if (!isApp()) return;
  try {
    if (refreshToken) await Preferences.set({ key: KEY, value: refreshToken });
    else await Preferences.remove({ key: KEY });
  } catch {}
}

export async function savedSignIn() {
  if (!isApp()) return null;
  try {
    return (await Preferences.get({ key: KEY })).value;
  } catch {
    return null;
  }
}
