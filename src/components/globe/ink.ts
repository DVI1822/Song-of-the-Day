// The drawn look: the whole Globe as simple ink lines, to match the
// line-drawn places behind it (line.ts, world.ts). On for everyone;
// ?ink=0 turns it off on this device (remembered), ?ink=1 turns it back on.
//
// What changes: the glass ball becomes an ink circle with a few lines of
// latitude and longitude turning with it and a couple of shine marks (no
// shadow on the ground); the songs get an ink outline; the core's
// neon rings are drawn in ink with a coral and a green one; and the buttons,
// tabs and panels become paper with a wobbly ink edge (globals.css, under
// [data-ink]). The lines "boil" a few times a second, the way hand-drawn
// animation does.

import { camV, PERSPECTIVE, stayBlank, type Camera, type V3 } from "./math";
import { TG_GOLD, TG_RUST, thanksgiving } from "./thanksgiving";

const KEY = "tt-ink";
let on: boolean | null = null;

export function inkMode(): boolean {
  if (on !== null) return on;
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search).get("ink");
  try {
    if (q === "1") localStorage.setItem(KEY, "1");
    if (q === "0") localStorage.setItem(KEY, "0");
    on = localStorage.getItem(KEY) !== "0";
  } catch {
    on = q !== "0";
  }
  return on;
}

export const INK: V3 = [29, 36, 51];
export const CHALK: V3 = [236, 240, 248];
// on Thanksgiving the coloured rings turn turkey rust and gold (thanksgiving.ts)
const TG = thanksgiving();
export const CORAL: V3 = TG ? TG_RUST : [255, 94, 87];
export const GREEN: V3 = TG ? TG_GOLD : [120, 200, 120];

const TAU = Math.PI * 2;
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
// smooth 1D noise, so a line wanders rather than jitters
function noise(x: number, seed: number) {
  const i = Math.floor(x),
    f = x - i;
  const u = f * f * (3 - 2 * f);
  return (hash(i + seed * 57.3) * (1 - u) + hash(i + 1 + seed * 57.3) * u) * 2 - 1;
}
export const css = (c: V3, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

// which of three wobbles the lines are on right now: they redraw ~4 times a
// second, like a pencil test
export const boil = (t: number) => Math.floor(t * 4) % 3;

function fit(cv: HTMLCanvasElement, w: number, h: number, dpr: number) {
  const W = Math.round(w * dpr),
    H = Math.round(h * dpr);
  if (cv.width !== W || cv.height !== H) {
    cv.width = W;
    cv.height = H;
  }
}

// a line through points, wobbled sideways a little along its length
export function wobbly(g: CanvasRenderingContext2D, pts: [number, number][], seed: number, amp = 0.9) {
  if (pts.length < 2) return;
  g.beginPath();
  let d = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i) d += Math.hypot(x - pts[i - 1][0], y - pts[i - 1][1]);
    const a = i < pts.length - 1 ? pts[i + 1] : pts[i - 1];
    let nx = -(a[1] - y),
      ny = a[0] - x;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl;
    ny /= nl;
    const o = noise(d / 22, seed) * amp;
    if (i) g.lineTo(x + nx * o, y + ny * o);
    else g.moveTo(x + nx * o, y + ny * o);
  }
  g.stroke();
}

// What the ball is made of. "glass" is see-through (as it's been since the
// frost went); the others give it a body. ?body=tint|wash|hatch|solid tries one
// on this device (remembered), ?body=glass goes back.
export type InkBody = "glass" | "tint" | "wash" | "hatch" | "solid";
const BODY_KEY = "tt-body";
let body: InkBody | null = null;
export function inkBody(): InkBody {
  if (body) return body;
  if (typeof window === "undefined") return "glass";
  const ok = (v: string | null): v is InkBody => v === "glass" || v === "tint" || v === "wash" || v === "hatch" || v === "solid";
  const q = new URLSearchParams(window.location.search).get("body");
  try {
    if (ok(q)) localStorage.setItem(BODY_KEY, q);
    const v = localStorage.getItem(BODY_KEY);
    body = ok(v) ? v : "glass";
  } catch {
    body = ok(q) ? q : "glass";
  }
  return body;
}
// how much of what's behind the ball it hides (the far side's songs go with it)
export const bodyCover = (b: InkBody) => (b === "glass" ? 0 : b === "tint" ? 0.7 : b === "hatch" ? 0.72 : b === "wash" ? 0.9 : 1);

const PAPER: V3 = [251, 248, 240];
const NIGHT_PAPER: V3 = [26, 32, 46];

// the watercolor ball, painted once and kept until its size, light or the
// night changes: a pale wash, pooled darker round the edge the way paint dries,
// a few blooms of pigment, and the paper left bare where the sun hits
let washCache: { key: string; cv: HTMLCanvasElement } | null = null;
function washBall(R: number, sa: number, night: boolean, dpr: number) {
  const key = `${Math.round(R)}|${Math.round(sa * 12)}|${night ? 1 : 0}|${dpr}`;
  if (washCache?.key === key) return washCache.cv;
  const S = Math.ceil((R + 2) * 2 * dpr);
  const cv = washCache?.cv ?? document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, S, S);
  const c = R + 2;
  g.save();
  g.beginPath();
  g.arc(c, c, R - 0.5, 0, TAU);
  g.clip();
  const base: V3 = night ? [30, 40, 60] : [226, 234, 238];
  const pig: V3 = night ? [12, 18, 32] : [150, 176, 196];
  g.fillStyle = css(base, 0.9);
  g.fillRect(0, 0, c * 2, c * 2);
  // light from the sun's side, shade round the far side
  const lx = c + Math.cos(sa) * R * 0.45,
    ly = c + Math.sin(sa) * R * 0.45;
  const lg = g.createRadialGradient(lx, ly, R * 0.05, lx, ly, R * 1.5);
  lg.addColorStop(0, css(night ? [70, 84, 112] : [255, 253, 246], 0.85));
  lg.addColorStop(0.45, css(night ? [70, 84, 112] : [255, 253, 246], 0));
  lg.addColorStop(1, css(pig, 0.5));
  g.fillStyle = lg;
  g.fillRect(0, 0, c * 2, c * 2);
  // blooms
  let n = 7;
  for (let i = 0; i < 14; i++) {
    n = (n * 9301 + 49297) % 233280;
    const a = (n / 233280) * TAU;
    n = (n * 9301 + 49297) % 233280;
    const d = Math.sqrt(n / 233280) * R * 0.9;
    n = (n * 9301 + 49297) % 233280;
    const r = R * (0.12 + 0.22 * (n / 233280));
    const x = c + Math.cos(a) * d,
      y = c + Math.sin(a) * d;
    const bg = g.createRadialGradient(x, y, r * 0.2, x, y, r);
    bg.addColorStop(0, css(pig, 0));
    bg.addColorStop(0.8, css(pig, 0.1));
    bg.addColorStop(1, css(pig, 0));
    g.fillStyle = bg;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
  }
  // the edge, where the paint pooled as it dried
  const eg = g.createRadialGradient(c, c, R * 0.8, c, c, R);
  eg.addColorStop(0, css(pig, 0));
  eg.addColorStop(0.85, css(pig, 0.25));
  eg.addColorStop(1, css(pig, 0.6));
  g.fillStyle = eg;
  g.fillRect(0, 0, c * 2, c * 2);
  g.restore();
  washCache = { key, cv };
  return cv;
}

export type InkGlobeFrame = {
  w: number;
  h: number;
  cx: number;
  cy: number;
  R: number; // the ball's outline on screen
  Rb: number; // where the songs sit
  zoom: number;
  cam: Camera;
  op: number; // fades out flying into a song or the core
  dk: number;
  day: number;
  sun: V3; // toward the sun, camera space
  t: number;
};

export function drawInkGlobe(cv: HTMLCanvasElement | null, f: InkGlobeFrame) {
  if (!cv) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  fit(cv, f.w, f.h, dpr);
  cv.style.opacity = f.op.toFixed(3);
  const g = cv.getContext("2d");
  if (!g || stayBlank(cv, f.op <= 0.01)) return;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, cv.width, cv.height);
  if (f.op <= 0.01) return;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.lineCap = "round";
  g.lineJoin = "round";
  const night = f.dk > 0.6;
  const ink = night ? CHALK : INK;
  const b = boil(f.t);
  const kind = inkBody();
  const R = f.R * f.zoom;
  const sa = Math.atan2(f.sun[1], f.sun[0]);

  // the ball's body, behind everything else on it
  if (kind !== "glass") {
    const paper = night ? NIGHT_PAPER : PAPER;
    if (kind === "wash") {
      const cv2 = washBall(R, sa, night, dpr);
      g.drawImage(cv2, f.cx - R - 2, f.cy - R - 2, cv2.width / dpr, cv2.height / dpr);
    } else {
      g.beginPath();
      g.arc(f.cx, f.cy, R - 0.5, 0, TAU);
      g.fillStyle = css(paper, bodyCover(kind));
      g.fill();
    }
    if (kind === "solid") {
      // a solid ball: lit on the sun's side, shaded round the other
      const lx = f.cx + Math.cos(sa) * R * 0.5,
        ly = f.cy + Math.sin(sa) * R * 0.5;
      const lg = g.createRadialGradient(lx, ly, R * 0.1, lx, ly, R * 1.6);
      lg.addColorStop(0, css(night ? [60, 72, 98] : [255, 255, 255], 0.7));
      lg.addColorStop(0.4, css(night ? [60, 72, 98] : [255, 255, 255], 0));
      lg.addColorStop(1, css(night ? [0, 0, 0] : [13, 42, 63], night ? 0.45 : 0.34));
      g.beginPath();
      g.arc(f.cx, f.cy, R - 0.5, 0, TAU);
      g.fillStyle = lg;
      g.fill();
    }
    if (kind === "hatch") {
      // ink hatching on the side away from the sun, like a pen drawing of a ball
      g.save();
      g.beginPath();
      g.arc(f.cx, f.cy, R - 1, 0, TAU);
      g.clip();
      const ox = f.cx + Math.cos(sa) * R * 0.42,
        oy = f.cy + Math.sin(sa) * R * 0.42;
      const inLit = (x: number, y: number) => Math.hypot(x - ox, y - oy) < R * 1.02;
      const ha = sa + Math.PI / 2 + 0.6; // the strokes' slant
      const dx = Math.cos(ha),
        dy = Math.sin(ha);
      const step = 7;
      g.strokeStyle = css(ink, 0.32);
      g.lineWidth = 1.1;
      for (let o = -R; o <= R; o += step) {
        // a line across the ball, kept where it's out of the light
        const px = f.cx - dy * o,
          py = f.cy + dx * o;
        let run: [number, number][] = [];
        const out = () => {
          if (run.length > 1) wobbly(g, run, 31 + o + b, 0.7);
          run = [];
        };
        for (let t = -R; t <= R; t += 4) {
          const x = px + dx * t,
            y = py + dy * t;
          if (Math.hypot(x - f.cx, y - f.cy) < R && !inLit(x, y)) run.push([x, y]);
          else out();
        }
        out();
      }
      g.restore();
    }
  }
  const seeThrough = bodyCover(kind) < 0.8;

  // lines of latitude and longitude, turning with the songs; the far side
  // faint and broken, seen through the glass
  const Rg = f.Rb * 0.97 * f.zoom;
  const P = PERSPECTIVE;
  const proj = (v: V3) => {
    const e = camV(v, f.cam);
    const k = P / (P - Rg * e[2]);
    return { x: f.cx + Rg * e[0] * k, y: f.cy + Rg * e[1] * k, z: e[2] };
  };
  const curves: V3[][] = [];
  for (const lat of [-60, -30, 0, 30, 60]) {
    const la = (lat * Math.PI) / 180;
    const c: V3[] = [];
    for (let i = 0; i <= 96; i++) {
      const lo = (i / 96) * TAU;
      c.push([Math.cos(la) * Math.sin(lo), -Math.sin(la), Math.cos(la) * Math.cos(lo)]);
    }
    curves.push(c);
  }
  for (let m = 0; m < 6; m++) {
    const lo = (m / 6) * Math.PI;
    const c: V3[] = [];
    for (let i = 0; i <= 96; i++) {
      const a = (i / 96) * TAU;
      c.push([Math.cos(a) * Math.sin(lo), Math.sin(a), Math.cos(a) * Math.cos(lo)]);
    }
    curves.push(c);
  }
  curves.forEach((c, ci) => {
    const pts = c.map(proj);
    for (const front of seeThrough ? [false, true] : [true]) {
      let run: [number, number][] = [];
      const flush = () => {
        if (run.length > 1) {
          if (!front) g.setLineDash([3, 5]);
          g.strokeStyle = css(ink, front ? 0.42 : 0.16);
          g.lineWidth = front ? 1.1 : 0.9;
          wobbly(g, run, ci * 7 + b, 0.8);
          g.setLineDash([]);
        }
        run = [];
      };
      for (const p of pts) {
        if (p.z > 0 === front) run.push([p.x, p.y]);
        else flush();
      }
      flush();
    }
  });

  // the outline of the ball, drawn twice the way a quick sketch overlaps
  // itself where the pen comes round
  const ring = (r: number, a0: number, a1: number, seed: number) => {
    const pts: [number, number][] = [];
    for (let i = 0; i <= 120; i++) {
      const a = a0 + ((a1 - a0) * i) / 120;
      pts.push([f.cx + Math.cos(a) * r, f.cy + Math.sin(a) * r]);
    }
    wobbly(g, pts, seed, 1.1);
  };
  g.strokeStyle = css(ink, 0.9);
  g.lineWidth = 2.2;
  ring(R, -2.2, -2.2 + TAU + 0.18, 3 + b);
  // a few shine marks on the side facing the sun
  const shine = night ? 0.35 : 0.75 * (0.4 + 0.6 * f.day);
  g.strokeStyle = css(night ? CHALK : [255, 255, 255], shine);
  g.lineWidth = 3;
  ring(R * 0.86, sa - 0.42, sa + 0.12, 11 + b);
  g.lineWidth = 2.4;
  ring(R * 0.86, sa + 0.24, sa + 0.34, 12 + b);
  // and a little shadow line inside on the far side
  g.strokeStyle = css(ink, 0.3);
  g.lineWidth = 1.4;
  ring(R * 0.93, sa + Math.PI - 0.7, sa + Math.PI + 0.7, 13 + b);
}

// colour of the core's ring i in ink: mostly ink, one coral and one green
export function inkRing(i: number, night: boolean): V3 {
  if (i % 5 === 2) return CORAL;
  if (i % 5 === 4) return GREEN;
  return night ? CHALK : INK;
}
