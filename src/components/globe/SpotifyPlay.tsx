"use client";

import { useCallback, useEffect, useRef, useState } from "react";

// Songs that only Spotify has (no Apple or Deezer sample anywhere) still play
// from the card's own red button: it drives Spotify's own player (its 30-second
// preview) through Spotify's official iFrame API, kept out of sight. If the
// phone won't let it start (iOS can refuse audio inside an embedded player),
// the Spotify player shows in place so one more tap plays it there.
// https://developer.spotify.com/documentation/embeds/references/iframe-api

type Controller = {
  togglePlay(): void;
  pause(): void;
  destroy(): void;
  addListener(event: "playback_update", cb: (e: { data: Playback }) => void): void;
  addListener(event: "ready", cb: () => void): void;
};
type Playback = { isPaused: boolean; isBuffering?: boolean; position: number; duration: number };
type IFrameAPI = {
  createController(el: HTMLElement, opts: { uri: string; width?: string | number; height?: number }, cb: (c: Controller) => void): void;
};

let api: Promise<IFrameAPI> | null = null;
function loadApi(): Promise<IFrameAPI> {
  api ??= new Promise((resolve, reject) => {
    const w = window as unknown as { onSpotifyIframeApiReady?: (a: IFrameAPI) => void };
    w.onSpotifyIframeApiReady = resolve;
    const s = document.createElement("script");
    s.src = "https://open.spotify.com/embed/iframe-api/v1";
    s.async = true;
    s.onerror = () => {
      api = null;
      reject(new Error("spotify iframe api"));
    };
    document.body.appendChild(s);
  });
  return api;
}

// only one Spotify preview plays at a time, across every card
let current: Controller | null = null;

export function spotifyTrackUri(embedSrc: string): string | null {
  const m = embedSrc.match(/\/embed\/(track|album)\/([A-Za-z0-9]+)/);
  return m ? `spotify:${m[1]}:${m[2]}` : null;
}

export function useSpotifyPlay(uri: string | null, onStart?: () => void) {
  const [box, setBox] = useState<HTMLDivElement | null>(null);
  const ctl = useRef<Controller | null>(null);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<Playback | null>(null);
  // the phone refused to start it from our button: show Spotify's player
  const [shown, setShown] = useState(false);
  const wanted = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!uri || !box) return;
    let live = true;
    const el = document.createElement("div");
    box.appendChild(el);
    loadApi()
      .then((a) =>
        a.createController(el, { uri, width: "100%", height: 152 }, (c) => {
          if (!live) return c.destroy();
          ctl.current = c;
          c.addListener("ready", () => live && setReady(true));
          c.addListener("playback_update", (e) => {
            if (!live) return;
            setState(e.data);
            if (!e.data.isPaused && wanted.current) {
              clearTimeout(wanted.current);
              wanted.current = null;
            }
          });
        }),
      )
      .catch(() => live && setShown(true));
    return () => {
      live = false;
      if (wanted.current) clearTimeout(wanted.current);
      if (current === ctl.current) current = null;
      ctl.current?.destroy();
      ctl.current = null;
      el.remove();
      setReady(false);
      setState(null);
    };
  }, [uri, box]);

  const toggle = useCallback(() => {
    const c = ctl.current;
    if (!c) return setShown(true);
    const starting = !state || state.isPaused;
    if (starting) {
      if (current && current !== c) current.pause();
      current = c;
      onStart?.();
      // nothing within 2.5 s: the phone said no, so hand over Spotify's player
      if (wanted.current) clearTimeout(wanted.current);
      wanted.current = setTimeout(() => {
        wanted.current = null;
        setShown(true);
      }, 2500);
    }
    c.togglePlay();
  }, [state, onStart]);

  const pause = useCallback(() => {
    if (state && !state.isPaused) ctl.current?.pause();
  }, [state]);

  return {
    box: setBox,
    ready,
    shown,
    playing: !!state && !state.isPaused,
    at: state?.position ?? 0,
    of: state?.duration || 30_000,
    started: !!state && state.position > 0,
    toggle,
    pause,
  };
}
