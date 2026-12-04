// TopTrack on the App Store, and how a page tells who's looking at it.

export const APP_STORE_ID = "6838588678";
export const APP_STORE_URL = `https://apps.apple.com/app/toptrack-music/id${APP_STORE_ID}`;
export const SITE_URL = "https://www.mytoptrack.io";

// From a request's User-Agent: an iPhone or iPad in a browser (not already
// inside the TopTrack app, which adds "TopTrackApp" to its own).
export const inApp = (ua: string | null) => /TopTrackApp/.test(ua ?? "");
export const onIos = (ua: string | null) => /iPhone|iPad|iPod/.test(ua ?? "") && !inApp(ua);
export const onAndroid = (ua: string | null) => /Android/.test(ua ?? "");
