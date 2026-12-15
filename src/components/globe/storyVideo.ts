"use client";

import type { SettingKind } from "@/lib/setting";
import type { Weather } from "@/lib/weather";
import type { Post } from "@/lib/types";
import { createDoodle } from "./doodle-engine";
import { doodleScene, doodleWeather } from "./doodle";
import { css, drawInkGlobe, inkRing } from "./ink";
import { type Camera, type V3, camV, sunLight } from "./math";
import { corePoints, nearFar } from "./signal";
import { WORDMARK_ART } from "./Wordmark";
import { ArrayBufferTarget, Muxer } from "mp4-muxer";

// A TopTrack Story for Instagram, drawn on the phone in the app's own look:
// your doodle world (your scene, your sky, your weather, rolling by), the
// ink Globe packed with real covers on both sides turning in front of it,
// the ink core inside, and on top either
//  - your song: its real cover, crowned, tilted over the globe, with your
//    name, the song and "Join me on TopTrack" (from the share button on
//    your song), or
//  - an invite: "<Name> saved you a spot on their globe" (from Invite).
// Recorded as a short silent video where the browser can (Instagram mutes
// or takes down Stories with recorded music), otherwise kept as a picture.
// Everything is laid out on a 540 x 960 stage and drawn at twice that.

const W = 1080,
  H = 1920,
  S = 2; // stage px -> story px
const SW = W / S,
  SH = H / S;
export const SECONDS = 16;
const TURN = 45; // seconds for the globe to turn once, as in the app
const PERSP = 1000 * (SW / 405); // the app's perspective, at this stage's size

const NAVY = "#0d2a3f",
  CORAL = "#ff5e57",
  GOLD = "#ffc94a",
  PAPER = "#fffdf6",
  SKY_PAPER = "#fbf8f1";

// the globe, where it sits on the stage
const G = { cx: SW / 2, cy: 392, R: 222 };
const RB = G.R; // where the songs sit: right on the ball's surface
const TILES = 50; // a packed globe, front and back

export type StoryWorld = {
  kind: SettingKind | null; // your scene
  weather: Weather | null;
  geo: { lat: number; lon: number };
};
export type StoryInput = {
  post: Post; // your song
  today: boolean; // posted today, or your latest
  name: string;
  username: string;
  avatar: string | null;
  songs: Post[]; // covers for the globe: songs on your globe today, then your own
  world: StoryWorld;
  stats?: StoryStats | null; // shown when the song has no photo or caption
};
// your numbers, for a Story whose song has no photo or caption: people on
// your globe, every crown you've won and your place on the All time board
export type StoryStats = { friends: number; crowns: number; rank: number | null };

const canvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
type Ctx = CanvasRenderingContext2D;

// A cover, straight from its image server, or through the site's own
// resizer when the browser won't let a canvas read it.
function loadImage(url: string, size: number): Promise<HTMLImageElement> {
  const load = (src: string, cors: boolean) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      if (cors) img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });
  return load(url, true).catch(() => load(`/_next/image?url=${encodeURIComponent(url)}&w=${size}&q=85`, false));
}

// a fresh random order each time (Fisher-Yates)
function shuffle<T>(a: T[]) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Square covers at tile size, so each frame only scales them a little.
function tileImage(img: CanvasImageSource) {
  const c = canvas(160, 160);
  c.getContext("2d")!.drawImage(img, 0, 0, 160, 160);
  return c;
}

// ---------------------------------------------------------------- the doodle world

type Engine = {
  setScene(k: string): void;
  setInput(o: { el?: number; az?: number; kind?: string; lat?: number; lon?: number; date?: Date | null }): void;
  resize(w: number, h: number): void;
  frame(dt: number, t: number): void;
};

// Its own copy of the doodle engine, on a stage off screen, so the Story
// has the world without touching the one behind the Globe.
function doodleWorld(w: StoryWorld) {
  const scene = doodleScene(w.kind) ?? "suburbs";
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.style.cssText = `position:fixed;left:-${SW * 3}px;top:0;width:${SW}px;height:${SH}px;overflow:hidden;pointer-events:none`;
  document.body.appendChild(root);
  try {
    const eng = createDoodle(root) as Engine;
    const sun = sunLight(new Date(), w.geo);
    eng.resize(SW, SH);
    eng.setInput({
      el: (sun.el * 180) / Math.PI,
      az: (((sun.az * 180) / Math.PI) % 360 + 360) % 360,
      kind: doodleWeather(w.weather),
      lat: w.geo.lat,
      lon: w.geo.lon,
      date: new Date(),
    });
    eng.setScene(scene);
    return {
      root,
      // a frame of the world, drawn straight onto the Story
      draw(x: Ctx, dt: number, ms: number) {
        eng.frame(dt, ms);
        const box = root.getBoundingClientRect();
        // every layer in the world's own order: its canvases, and the sky's
        // tint, a colored layer multiplied over what's under it that warms
        // the world at golden hour, darkens it at night and greys it under
        // clouds (without it the Story looked paler than the app)
        for (const c of root.children) {
          const st = getComputedStyle(c);
          if (st.display === "none" || st.visibility === "hidden") continue;
          if (c instanceof HTMLCanvasElement) {
            if (!c.width) continue;
            const r = c.getBoundingClientRect();
            x.globalAlpha = Number(st.opacity) || 0;
            if (x.globalAlpha > 0) x.drawImage(c, (r.left - box.left) * S, (r.top - box.top) * S, r.width * S, r.height * S);
          } else if (c instanceof HTMLElement && st.mixBlendMode === "multiply") {
            // where the tint is headed, not part way through its fade in
            x.globalAlpha = Number(c.style.opacity || st.opacity) || 0;
            if (x.globalAlpha <= 0) continue;
            x.globalCompositeOperation = "multiply";
            x.fillStyle = c.style.backgroundColor || st.backgroundColor;
            x.fillRect(0, 0, W, H);
            x.globalCompositeOperation = "source-over";
          }
        }
        x.globalAlpha = 1;
      },
    };
  } catch {
    // no WebGL2: plain paper
    root.remove();
    return null;
  }
}

// ---------------------------------------------------------------- the globe

// the songs' spots: spread evenly over the whole ball
const SPOTS: V3[] = Array.from({ length: TILES }, (_, i) => {
  const y = 1 - ((i + 0.5) * 2) / TILES,
    r = Math.sqrt(1 - y * y),
    a = i * 2.39996;
  return [Math.sin(a) * r, y, Math.cos(a) * r];
});
const HALF = 0.38 * Math.sqrt((4 * Math.PI) / TILES); // a tile's half width, as an angle

const unit = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

function project(v: V3, cam: Camera) {
  const e = camV(v, cam);
  const k = PERSP / (PERSP - RB * e[2]);
  return { x: (G.cx + RB * e[0] * k) * S, y: (G.cy + RB * e[1] * k) * S, z: e[2] };
}

// one tile: the cover on a rounded square with an ink edge, bent to lie on
// the ball (drawn in small patches, each pinned to the sphere), seen from
// the back, mirrored and faint, through the glass when it's on the far side
const PATCH = 4;
const EDGE: [number, number][] = (() => {
  const r = 0.4,
    pts: [number, number][] = [];
  for (const [cx, cy, a0] of [[1 - r, -(1 - r), -Math.PI / 2], [1 - r, 1 - r, 0], [-(1 - r), 1 - r, Math.PI / 2], [-(1 - r), -(1 - r), Math.PI]] as const)
    for (let k = 0; k <= 6; k++) {
      const a = a0 + (k / 6) * (Math.PI / 2);
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
  return pts;
})();
function drawTile(x: Ctx, img: CanvasImageSource, v: V3, cam: Camera) {
  // world y points down, so up is -y
  const east = unit(cross(v, [0, -1, 0])),
    north = cross(east, v);
  // a point on the tile, (a, b) from -1 to 1, pressed onto the sphere
  const at = (a: number, b: number) =>
    project(unit([v[0] + (east[0] * a + north[0] * b) * HALF, v[1] + (east[1] * a + north[1] * b) * HALF, v[2] + (east[2] * a + north[2] * b) * HALF]), cam);
  const z = camV(v, cam)[2];
  const back = z < 0;
  x.save();
  // the near side solid, as in the app; the far side faint, through the glass
  x.globalAlpha = back ? 0.22 + (z + 1) * 0.12 : 1;
  const edge = new Path2D();
  EDGE.forEach(([a, b], i) => {
    const p = at(a, -b);
    if (i) edge.lineTo(p.x, p.y);
    else edge.moveTo(p.x, p.y);
  });
  edge.closePath();
  x.save();
  x.clip(edge);
  const iw = (img as HTMLCanvasElement).width,
    ih = (img as HTMLCanvasElement).height,
    q = 2 / PATCH;
  for (let i = 0; i < PATCH; i++)
    for (let j = 0; j < PATCH; j++) {
      const a0 = -1 + i * q,
        b0 = 1 - j * q;
      const tl = at(a0, b0),
        tr = at(a0 + q, b0),
        bl = at(a0, b0 - q);
      const sw = iw / PATCH,
        sh = ih / PATCH;
      // a hair bigger than the patch, so no seams show between them
      x.setTransform((tr.x - tl.x) / sw, (tr.y - tl.y) / sw, (bl.x - tl.x) / sh, (bl.y - tl.y) / sh, tl.x, tl.y);
      x.drawImage(img, i * sw, j * sh, sw, sh, -0.6, -0.6, sw + 1.2, sh + 1.2);
    }
  x.setTransform(1, 0, 0, 1, 0, 0);
  if (!back) {
    // the app's gloss: a soft light spot top right
    const c = at(0.45, 0.45),
      g = x.createRadialGradient(c.x, c.y, 0, c.x, c.y, 60 * S);
    g.addColorStop(0, "rgba(255,255,255,0.3)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g;
    x.fill(edge);
  }
  x.restore();
  x.lineJoin = "round";
  x.lineWidth = 3.5 * S * (back ? 0.7 : 1);
  // navy edges day and night, as in the app (white ones read as a haze)
  x.strokeStyle = NAVY;
  x.stroke(edge);
  x.restore();
}

// the core, the way the Globe draws it: rings of ink, one coral, one green,
// boiling a few times a second
function drawCore(x: Ctx, t: number, night: boolean) {
  const n = 13,
    Rc = G.R * 0.36 * S,
    b = Math.floor(t * 4);
  const all = corePoints(n, Rc, { yaw: t * 0.35, pitch: -0.35, roll: 0 }, b / 4, 0.13, 120);
  const hash = (k: number) => {
    const v = Math.sin(k * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  x.save();
  x.translate(G.cx * S, G.cy * S);
  x.lineJoin = x.lineCap = "round";
  for (const front of [false, true])
    all.forEach((pts, i) => {
      const c = inkRing(i, night);
      for (const run of nearFar(pts, front)) {
        if (run.length < 2) continue;
        x.beginPath();
        run.forEach(([px, py], j) => {
          const o = (hash(j * 3.1 + i * 17 + (b % 3) * 101) - 0.5) * 2.4;
          if (j) x.lineTo(px + o, py - o);
          else x.moveTo(px + o, py - o);
        });
        x.globalAlpha = front ? 0.95 : 0.28;
        x.strokeStyle = css(c);
        x.lineWidth = front ? 4.4 : 3;
        x.stroke();
      }
    });
  x.restore();
}

// ---------------------------------------------------------------- the words

// The TopTrack name, as at the top of the Globe: the crowned Globe O from
// the logo, and the letters in Londrina with a navy edge and drawn shadow.
async function paintWordmark(font: string) {
  const k = 300 / 370; // the drawing is 370 wide; 300 on the stage
  const c = canvas(Math.round(460 * k * S), Math.round(130 * k * S)),
    x = c.getContext("2d")!;
  x.scale(k * S, k * S);
  x.translate(33, 6);
  // the O and its crown: the logo's own drawing, without its lettering
  const shapes = WORDMARK_ART.replace(/<g[^>]*>\s*<text[\s\S]*?<\/text>\s*<\/g>/g, "").replace(/<metadata>[\s\S]*?<\/metadata>/, "").replaceAll("WMID", "st");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-33 -6 460 126" width="920" height="252">${shapes}</svg>`;
  const img = await new Promise<HTMLImageElement | null>((r) => {
    const i = new Image();
    i.onload = () => r(i);
    i.onerror = () => r(null);
    i.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
  x.font = `96px ${font}`;
  x.lineJoin = "round";
  x.lineWidth = 3;
  const word = (s: string, at: number, spacing = 0) => {
    x.letterSpacing = `${spacing}px`;
    x.fillStyle = x.strokeStyle = NAVY;
    x.strokeText(s, at + 4, 100);
    x.fillText(s, at + 4, 100);
    x.strokeText(s, at, 96);
    x.fillStyle = CORAL;
    x.fillText(s, at, 96);
    x.letterSpacing = "0px";
  };
  word("T", 14);
  if (img) x.drawImage(img, -33, -6, 460, 126);
  word("pTrack", 128, 1);
  return c;
}

function fitText(x: Ctx, s: string, size: number, font: (px: number) => string, max: number) {
  let px = size;
  x.font = font(px);
  while (x.measureText(s).width > max && px > size * 0.6) x.font = font((px -= 2));
  let out = s;
  while (x.measureText(out).width > max && out.length > 1) out = out.slice(0, -2) + "…";
  return out;
}

// a paper card with an ink edge and the app's hard navy shadow
function inkCard(x: Ctx, l: number, t: number, w: number, h: number, r: number) {
  x.beginPath();
  x.roundRect(l + 5 * S, t + 6 * S, w, h, r);
  x.fillStyle = NAVY;
  x.fill();
  x.beginPath();
  x.roundRect(l, t, w, h, r);
  x.fillStyle = PAPER;
  x.fill();
  x.lineWidth = 3 * S;
  x.strokeStyle = NAVY;
  x.stroke();
}

function drawCrown(x: Ctx, cx: number, base: number, w: number) {
  const k = w / 52;
  x.save();
  x.translate(cx, base);
  x.scale(k, k);
  const p = new Path2D("M-20 0 L-23 -21 L-11 -10 L0 -27 L11 -10 L23 -21 L20 0 Z");
  x.lineJoin = "round";
  x.save();
  x.translate(3, 3);
  x.fillStyle = NAVY;
  x.fill(p);
  x.restore();
  x.fillStyle = GOLD;
  x.fill(p);
  x.lineWidth = 3;
  x.strokeStyle = NAVY;
  x.stroke(p);
  for (const [px, py] of [[-23, -21], [0, -27], [23, -21]]) {
    x.beginPath();
    x.arc(px, py, 3.2, 0, 7);
    x.fillStyle = CORAL;
    x.fill();
    x.lineWidth = 2.4;
    x.stroke();
  }
  x.restore();
}

function avatarDot(x: Ctx, img: HTMLImageElement | null, name: string, cx: number, cy: number, r: number, body: (w: number) => (px: number) => string) {
  x.save();
  x.beginPath();
  x.arc(cx, cy, r, 0, 7);
  x.fillStyle = "#7fd1b9";
  x.fill();
  if (img) {
    x.save();
    x.clip();
    const s = Math.min(img.width, img.height);
    x.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, cx - r, cy - r, r * 2, r * 2);
    x.restore();
  } else {
    x.fillStyle = NAVY;
    x.font = body(700)(r * 1.05);
    x.textAlign = "center";
    x.textBaseline = "middle";
    x.fillText((name.trim()[0] ?? "?").toUpperCase(), cx, cy + r * 0.05);
  }
  x.lineWidth = 2.5 * S;
  x.strokeStyle = NAVY;
  x.stroke();
  x.restore();
}

function pill(x: Ctx, label: string, sub: string, cy: number, body: (w: number) => (px: number) => string) {
  x.font = body(600)(17 * S);
  const pw = x.measureText(label).width + 46 * S,
    ph = 46 * S,
    l = (W - pw) / 2,
    t = cy - ph / 2;
  x.beginPath();
  x.roundRect(l + 3 * S, t + 4 * S, pw, ph, ph / 2);
  x.fillStyle = NAVY;
  x.fill();
  x.beginPath();
  x.roundRect(l, t, pw, ph, ph / 2);
  x.fillStyle = CORAL;
  x.fill();
  x.lineWidth = 3 * S;
  x.strokeStyle = NAVY;
  x.stroke();
  x.fillStyle = "#fff";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(label, W / 2, cy + 1);
  x.font = body(600)(12.5 * S);
  x.fillStyle = "rgba(13,42,63,0.78)";
  x.fillText(sub, W / 2, t + ph + 18 * S);
}

type Fonts = { hand: string; body: string; londrina: string };

// The words and your cover's card, painted once on top. The cover itself
// moves, so it's kept apart.
function paintFront(input: StoryInput, avatar: HTMLImageElement | null, fonts: Fonts, low: boolean) {
  const c = canvas(W, H),
    x = c.getContext("2d")!;
  const body = (w: number) => (px: number) => `${w} ${px}px ${fonts.body}`,
    hand = (px: number) => `700 ${px}px ${fonts.hand}`;
  const first = input.name.split(" ")[0] || input.name;
  const sub = `@${input.username} · free on the App Store`;
  x.textAlign = "center";

  // the song's card, under its cover
  // smaller beside the cover and card, which take the room above it
  const k = low ? 0.7 : 1;
  const cw = 400 * k * S,
    ch = 116 * k * S,
    l = (W - cw) / 2,
    t = low ? (775 - (116 * k) / 2) * S : 648 * S;
  inkCard(x, l, t, cw, ch, 24 * S);
  const kicker = `${first.toUpperCase()}'S ${input.today ? "TOPTRACK TODAY" : "LATEST TOPTRACK"}`;
  x.font = body(700)(12.5 * k * S);
  x.letterSpacing = `${1.6 * k * S}px`;
  const kw = x.measureText(kicker).width,
    ax = W / 2 - (kw + 42 * k * S) / 2 + 15 * k * S;
  avatarDot(x, avatar, first, ax, t + 28 * k * S, 15 * k * S, body);
  x.fillStyle = "rgba(13,42,63,0.72)";
  x.textAlign = "left";
  x.textBaseline = "middle";
  x.fillText(kicker, ax + 25 * k * S, t + 29 * k * S);
  x.letterSpacing = "0px";
  x.textAlign = "center";
  x.textBaseline = "alphabetic";
  x.fillStyle = NAVY;
  x.fillText(fitText(x, input.post.title, 36 * k * S, hand, cw - 40 * k * S), W / 2, t + 82 * k * S);
  x.fillStyle = "rgba(13,42,63,0.75)";
  x.fillText(fitText(x, input.post.artist, 16 * k * S, body(400), cw - 40 * k * S), W / 2, t + 104 * k * S);
  pill(x, "Join me on TopTrack", sub, (low ? 888 : 868) * S, body);
  return c;
}

// Words wrapped to at most `most` lines in the width, the last one cut short.
function wrap(x: Ctx, s: string, max: number, most: number) {
  const lines: string[] = [];
  let line = "";
  for (const w of s.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${w}` : w;
    if (x.measureText(next).width <= max || !line) line = next;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length > most) {
    lines.length = most;
    let last = lines[most - 1];
    while (x.measureText(last + "…").width > max && last.length > 1) last = last.slice(0, -1);
    lines[most - 1] = last.trimEnd() + "…";
  }
  return lines;
}

// The card beside your cover, the same size and shape, painted once,
// upright (it's turned as it's drawn): the photo you posted with the song,
// your caption on a paper strip along its bottom; just the caption when
// there's no photo; with neither, your numbers.
const PAD = 12; // room round the card for its shadow
function paintNote(input: StoryInput, photo: HTMLImageElement | null, fonts: Fonts) {
  const body = (w: number) => (px: number) => `${w} ${px}px ${fonts.body}`,
    hand = (px: number) => `700 ${px}px ${fonts.hand}`;
  const caption = input.post.caption?.trim() ?? "";
  const z = SIDE * S,
    r = z * 0.09,
    l = PAD * S,
    t = PAD * S;
  const c = canvas(z + 2 * PAD * S, z + 2 * PAD * S),
    x = c.getContext("2d")!;
  // the hard ink shadow and the paper
  x.beginPath();
  x.roundRect(l + 6 * S, t + 7 * S, z, z, r);
  x.fillStyle = NAVY;
  x.fill();
  x.beginPath();
  x.roundRect(l, t, z, z, r);
  x.fillStyle = PAPER;
  x.fill();
  x.save();
  x.clip();
  x.textAlign = "center";
  x.fillStyle = NAVY;

  if (photo) {
    const k = Math.min(photo.width, photo.height);
    x.drawImage(photo, (photo.width - k) / 2, (photo.height - k) / 2, k, k, l, t, z, z);
    if (caption) {
      // the caption on a paper strip across the bottom of the photo
      const px = CAPTION * S,
        lh = px * 1.1,
        inner = z - 16 * S;
      x.font = hand(px);
      const lines = wrap(x, caption, inner, 3);
      const sh = 6 * S + lines.length * lh + 8 * S,
        st = t + z - sh;
      x.fillStyle = PAPER;
      x.fillRect(l, st, z, sh);
      x.beginPath();
      x.moveTo(l, st);
      x.lineTo(l + z, st);
      x.lineWidth = 3 * S;
      x.strokeStyle = NAVY;
      x.stroke();
      x.fillStyle = NAVY;
      x.textBaseline = "alphabetic";
      lines.forEach((ln, i) => x.fillText(ln, l + z / 2, st + 6 * S + (i + 0.8) * lh));
    }
  } else if (caption) {
    // just your words, as big as fit
    let px = 30 * S,
      lines: string[] = [];
    const inner = z * 0.82;
    for (; px > 10 * S; px -= S) {
      x.font = hand(px);
      lines = wrap(x, caption, inner, 99);
      if (lines.length * px * 1.1 <= z * 0.82) break;
    }
    lines = wrap(x, caption, inner, Math.max(1, Math.floor((z * 0.82) / (px * 1.1))));
    const lh = px * 1.1,
      top = t + (z - lines.length * lh) / 2;
    x.textBaseline = "alphabetic";
    lines.forEach((ln, i) => x.fillText(ln, l + z / 2, top + (i + 0.8) * lh));
  } else {
    // your numbers
    const st = input.stats ?? { friends: 0, crowns: 0, rank: null };
    const first = (input.name.split(" ")[0] || input.name).toUpperCase();
    const rows: [string, string][] = [
      [String(st.crowns), st.crowns === 1 ? "crown" : "crowns"],
      ...(st.rank ? [[`#${st.rank}`, "all time"] as [string, string]] : []),
      [String(st.friends), st.friends === 1 ? "friend" : "friends"],
    ];
    const kick = z * 0.058,
      num = z * 0.2,
      lab = z * 0.075,
      gap = z * 0.04,
      block = kick + z * 0.06 + rows.length * num + (rows.length - 1) * gap;
    let y = t + (z - block) / 2;
    x.font = body(700)(kick);
    x.letterSpacing = `${kick * 0.12}px`;
    x.fillStyle = "rgba(13,42,63,0.72)";
    x.textBaseline = "top";
    x.fillText(`${first} ON TOPTRACK`, l + z / 2, y);
    x.letterSpacing = "0px";
    y += kick + z * 0.06;
    x.textAlign = "left";
    x.textBaseline = "alphabetic";
    for (const [n, label] of rows) {
      const left = l + z * 0.08;
      x.font = `${num}px ${fonts.londrina}`;
      x.fillStyle = NAVY;
      x.fillText(n, left, y + num * 0.9);
      const nw = x.measureText(n).width;
      x.font = body(600)(lab);
      x.fillStyle = "rgba(13,42,63,0.73)";
      x.fillText(label, left + nw + 8 * S, y + num * 0.9);
      y += num + gap;
    }
  }
  x.restore();
  x.beginPath();
  x.roundRect(l, t, z, z, r);
  x.lineWidth = 3 * S;
  x.strokeStyle = NAVY;
  x.stroke();
  return c;
}

// ---------------------------------------------------------------- prepare + draw

// Everything that doesn't change between frames, ready to draw any moment.
export async function prepare(input: StoryInput) {
  const root = getComputedStyle(document.body);
  const fonts: Fonts = {
    hand: root.getPropertyValue("--font-hand").trim() || "cursive",
    body: root.getPropertyValue("--font-outfit").trim() || "sans-serif",
    londrina: root.getPropertyValue("--font-londrina").trim() || "sans-serif",
  };
  await Promise.all([
    document.fonts.load(`700 36px ${fonts.hand}`),
    document.fonts.load(`400 16px ${fonts.body}`),
    document.fonts.load(`600 16px ${fonts.body}`),
    document.fonts.load(`700 16px ${fonts.body}`),
    document.fonts.load(`96px ${fonts.londrina}`),
  ]).catch(() => {});

  const { post } = input;
  const hero = post.artwork_url ? await loadImage(post.artwork_url, 640).catch(() => null) : null;
  const avatar = input.avatar ? await loadImage(input.avatar, 128).catch(() => null) : null;
  // the photo posted with the song (gone once the day ends)
  const photo = post.photo_url ? await loadImage(post.photo_url, 640).catch(() => null) : null;
  // the tilted card: your photo and caption, else your numbers
  const note = hero && (photo || post.caption?.trim() || input.stats) ? paintNote(input, photo, fonts) : null;
  // one tile per song, never the same song twice: each distinct track (by
  // title and artist, so a song posted on many days counts once, and so does
  // the one you're sharing), picked at random from all of them
  const key = (s: Post) => `${s.title}\u0000${s.artist}`.toLowerCase().replace(/\s+/g, " ").trim();
  const seen = new Set([key(post)]);
  const pool = shuffle(
    input.songs.filter((s) => {
      if (!s.artwork_url || seen.has(key(s))) return false;
      seen.add(key(s));
      return true;
    }),
  );
  // a few spares in case some covers don't load
  const loaded = await Promise.all(pool.slice(0, TILES + 15).map((s) => loadImage(s.artwork_url!, 256).then(tileImage, () => null)));
  const covers = loaded.filter((c) => c !== null).slice(0, hero ? TILES - 1 : TILES);
  if (hero) covers.unshift(tileImage(hero));
  // every spot gets a cover, so the globe is packed front and back; only
  // with fewer songs than spots do they come round again, in the same order,
  // so a repeat is never next to itself
  const art = covers.length ? Array.from({ length: TILES }, (_, i) => covers[i % covers.length]) : [];

  const sun = sunLight(new Date(), input.world.geo);
  return {
    world: doodleWorld(input.world),
    wordmark: await paintWordmark(fonts.londrina),
    front: paintFront(input, avatar, fonts, !!note),
    note,
    hero,
    art,
    night: sun.day < 0.35,
    sunL: sun.L,
    globe: canvas(SW, SH),
    dispose() {
      this.world?.root.remove();
    },
  };
}
export type Prepared = Awaited<ReturnType<typeof prepare>>;

// where the cover and the card sit (stage px, centers; turns in radians),
// side by side and the same size, as Derek laid them out
const COVER_ALONE = { x: SW / 2, y: 505, size: 220, turn: -0.05 };
const SIDE = 219; // the cover and the card, square
const NOTE = { x: 391, y: 541, turn: (12 * Math.PI) / 180 };
const COVER_BY = { x: 151, y: 540, size: SIDE, turn: (-12 * Math.PI) / 180 };
const CAPTION = 14; // the caption's size on the photo

let last = -1;
// One frame, t seconds in.
export function drawFrame(x: Ctx, s: Prepared, t: number) {
  x.setTransform(1, 0, 0, 1, 0, 0);
  x.fillStyle = SKY_PAPER;
  x.fillRect(0, 0, W, H);
  const dt = last < 0 || t < last ? 1 / 30 : Math.min(0.1, t - last);
  last = t;
  s.world?.draw(x, dt, t * 1000);

  const cam: Camera = { yaw: 0.6 + (t / TURN) * Math.PI * 2, pitch: -0.3, roll: 0 };
  const order = s.art
    .map((img, i) => ({ img, v: SPOTS[i], z: camV(SPOTS[i], cam)[2] }))
    .sort((a, b) => a.z - b.z);

  // the far side through the glass, the ink ball, the core, the near side
  for (const o of order) if (o.z < 0) drawTile(x, o.img, o.v, cam);
  const sunCam = camV(s.sunL, cam, true);
  drawInkGlobe(s.globe, {
    w: SW,
    h: SH,
    cx: G.cx,
    cy: G.cy,
    R: G.R,
    Rb: RB,
    zoom: 1,
    cam,
    op: 1,
    dk: s.night ? 1 : 0,
    day: s.night ? 0 : 1,
    sun: sunCam,
    t,
  });
  x.drawImage(s.globe, 0, 0, W, H);
  drawCore(x, t, s.night);
  for (const o of order) if (o.z >= 0) drawTile(x, o.img, o.v, cam);

  x.drawImage(s.wordmark, (W - s.wordmark.width) / 2 + 6 * S, 30 * S);

  if (s.note) {
    // the card, tipped to the right, beside the cover
    const n = s.note,
      bob = Math.sin(t * 1.2 + 2) * 3 * S;
    x.save();
    x.translate(NOTE.x * S, NOTE.y * S + bob);
    x.rotate(NOTE.turn + Math.sin(t * 0.9) * 0.01);
    x.drawImage(n, -n.width / 2, -n.height / 2);
    x.restore();
  }
  if (s.hero) {
    // your song: its real cover, crowned, gently bobbing in front; with a
    // card, tipped to the left beside it, just over its edge
    const on = s.note ? COVER_BY : COVER_ALONE;
    const C = on.size * S,
      bob = Math.sin(t * 1.4) * 4 * S,
      rock = on.turn + Math.sin(t * 1.1 + 1) * 0.012;
    x.save();
    x.translate(on.x * S, on.y * S + bob);
    x.rotate(rock);
    x.beginPath();
    x.roundRect(-C / 2 + 6 * S, -C / 2 + 7 * S, C, C, 20 * S);
    x.fillStyle = NAVY;
    x.fill();
    x.save();
    x.beginPath();
    x.roundRect(-C / 2, -C / 2, C, C, 20 * S);
    x.clip();
    x.drawImage(s.hero, -C / 2, -C / 2, C, C);
    x.restore();
    x.beginPath();
    x.roundRect(-C / 2, -C / 2, C, C, 20 * S);
    x.lineWidth = 3 * S;
    x.strokeStyle = NAVY;
    x.stroke();
    x.rotate(0.18);
    drawCrown(x, 0, -C / 2 - 4 * S, (C / S / 220) * 70 * S);
    x.restore();
  }
  x.drawImage(s.front, 0, 0);
}

export const FPS = 30;

// The video made frame by frame: each frame drawn in full, then stamped at
// exactly 1/30 s, so it plays smooth and at true speed however long the
// phone takes to draw one (recording live, a phone that draws 8 frames a
// second made a stuttering, slow-looking video). Needs WebCodecs (iPhone
// iOS 16.4+, recent Chrome); null when the browser has no H.264 encoder.
export async function encodeStory(
  c: HTMLCanvasElement,
  s: Prepared,
  onProgress: (at: number) => void,
  alive: () => boolean,
): Promise<Blob | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  const base = { width: W, height: H, bitrate: 10_000_000, framerate: FPS };
  let config: VideoEncoderConfig | null = null;
  for (const codec of ["avc1.640028", "avc1.4d0028", "avc1.42002a"]) {
    const ok = await VideoEncoder.isConfigSupported({ ...base, codec }).catch(() => null);
    if (ok?.supported) {
      config = { ...base, codec };
      break;
    }
  }
  if (!config) return null;
  const muxer = new Muxer({ target: new ArrayBufferTarget(), video: { codec: "avc", width: W, height: H, frameRate: FPS }, fastStart: "in-memory" });
  let failed: unknown = null;
  const enc = new VideoEncoder({ output: (chunk, meta) => muxer.addVideoChunk(chunk, meta), error: (e) => (failed = e) });
  enc.configure(config);
  const x = c.getContext("2d")!;
  const n = SECONDS * FPS,
    step = 1e6 / FPS;
  for (let i = 0; i < n; i++) {
    if (!alive()) {
      enc.close();
      return null;
    }
    if (failed) throw failed;
    drawFrame(x, s, i / FPS);
    const f = new VideoFrame(c, { timestamp: Math.round(i * step), duration: Math.round(step) });
    enc.encode(f, { keyFrame: i % FPS === 0 });
    f.close();
    onProgress((i + 1) / n);
    // let the sheet show progress, and don't pile up frames for the encoder
    do await new Promise((r) => setTimeout(r, 0));
    while (enc.encodeQueueSize > 2);
  }
  await enc.flush();
  enc.close();
  if (failed) throw failed;
  muxer.finalize();
  return new Blob([muxer.target.buffer], { type: "video/mp4" });
}

// The best video the browser can record live, where it can't encode frame
// by frame, that Instagram will take.
export function videoType() {
  if (typeof MediaRecorder === "undefined" || typeof HTMLCanvasElement.prototype.captureStream !== "function") return null;
  return ["video/mp4;codecs=avc1.42E01F", "video/mp4;codecs=avc1", "video/mp4"].find((t) => MediaRecorder.isTypeSupported(t)) ?? null;
}

export const W_STORY = W,
  H_STORY = H;
