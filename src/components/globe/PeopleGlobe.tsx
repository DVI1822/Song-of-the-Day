"use client";

import { useEffect, useRef } from "react";
import { coverAt } from "@/lib/cover";
import type { Profile } from "@/lib/types";
import { initials } from "@/lib/day";
import { CHALK, CORAL, GREEN, INK, css } from "./ink";

// The core: a globe made of the people on someone's globe, their pictures
// turning slowly on the same tilt as the daily Globe. Behind it the core's
// ink spiral drifts outward, and now and then one of their songs floats out
// of the middle. Tap a face to open that person's core; drag to spin it.

export type Face = { id: string; name: string; url: string | null; posted?: boolean; profile?: Profile };

const TILT = (23.4 * Math.PI) / 180;
const TURN = (2 * Math.PI) / 45; // one turn every 45 s, like the Globe
const FPS = 30; // plenty for a slow drift, and half the work of 60
const HUES = ["#FF5E57", "#5FAF6B", "#5B8DEF", "#F2B632", "#B77DE8", "#2FB5A8", "#EF7FB0", "#E8894A"];

const hue = (id: string) => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return HUES[Math.abs(h) % HUES.length];
};

// pictures load once and are shared by every core you open
const pics = new Map<string, HTMLImageElement>();
function pic(url: string) {
  let im = pics.get(url);
  if (!im) {
    im = new Image();
    im.decoding = "async";
    im.src = url;
    pics.set(url, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}

export function PeopleGlobe({
  faces,
  covers,
  cy,
  R,
  night,
  onPick,
}: {
  faces: Face[];
  covers: (string | null)[]; // their songs, newest first, to float out of the middle
  cy: number; // where the globe sits, the same spot as the daily Globe
  R: number;
  night: boolean;
  onPick(id: string): void;
}) {
  const cv = useRef<HTMLCanvasElement>(null);
  const live = useRef({ faces, covers, cy, R, night, onPick });
  useEffect(() => {
    live.current = { faces, covers, cy, R, night, onPick };
  });

  useEffect(() => {
    const el = cv.current;
    if (!el) return;
    const g = el.getContext("2d");
    if (!g) return;
    let raf = 0,
      last = performance.now(),
      acc = 0,
      rot = 0,
      spin = 0,
      t = 0,
      nextSong = 1.5,
      w = 0,
      h = 0,
      dpr = 1;
    const songs: { born: number; a: number; life: number; url: string | null; turn: number }[] = [];
    let hits: { id: string; x: number; y: number; r: number; z: number }[] = [];

    const fit = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = el.clientWidth;
      h = el.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    };
    fit();
    window.addEventListener("resize", fit);

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += dt;
      if (acc < 1 / FPS - 0.002) return;
      const step = Math.min(0.1, acc);
      acc = 0;
      t += step;
      rot += step * TURN + spin;
      spin *= Math.exp(-step * 4);
      const { faces, covers, cy, R, night } = live.current;
      const cx = w / 2;
      const line = night ? CHALK : INK;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);

      // the spiral: wobbly ink rings drifting out from the middle, one coral
      // and one green among them, fading toward the edges
      const gap = 30 * (R / 150),
        drift = (t * 8) % gap,
        far = Math.hypot(w, h) * 0.62,
        boil = Math.floor(t * 4);
      g.lineWidth = 1.8;
      for (let i = 0; i < 40; i++) {
        const r0 = 16 + i * gap + drift;
        if (r0 > far) break;
        const a = Math.max(0, 1 - r0 / far) * (night ? 0.4 : 0.32);
        const c = i % 5 === 2 ? CORAL : i % 5 === 4 ? GREEN : line;
        g.beginPath();
        for (let k = 0; k <= 48; k++) {
          const an = (k / 48) * Math.PI * 2;
          const wob = 1 + 0.012 * (Math.sin(an * 3 + boil * 1.7 + i) + 0.6 * Math.sin(an * 5 - boil + i * 2));
          const rr = r0 * wob + (k / 48) * gap * 0.35; // each ring runs into the next: a spiral
          g.lineTo(cx + Math.cos(an) * rr, cy + Math.sin(an) * rr);
        }
        g.strokeStyle = css(c, a);
        g.stroke();
      }

      // their songs, floating slowly out of the middle now and then
      if (t > nextSong && covers.length) {
        songs.push({
          born: t,
          a: Math.random() * Math.PI * 2,
          life: 9 + Math.random() * 4,
          url: covers[Math.floor(Math.random() * Math.min(covers.length, 40))],
          turn: (Math.random() - 0.5) * 0.8,
        });
        nextSong = t + 2.5 + Math.random() * 3;
      }
      for (let i = songs.length - 1; i >= 0; i--) {
        const s = songs[i],
          k = (t - s.born) / s.life;
        if (k >= 1) {
          songs.splice(i, 1);
          continue;
        }
        const d = 20 + k * far,
          x = cx + Math.cos(s.a) * d,
          y = cy + Math.sin(s.a) * d * 0.85,
          sz = (16 + k * 34) * (R / 150);
        g.save();
        g.globalAlpha = Math.min(1, k * 5) * (1 - k) * 0.75;
        g.translate(x, y);
        g.rotate(s.turn * k * 3);
        const im = s.url ? pic(coverAt(s.url, 60)!) : null;
        rounded(g, -sz / 2, -sz / 2, sz, sz, sz * 0.24);
        if (im) {
          g.save();
          g.clip();
          g.drawImage(im, -sz / 2, -sz / 2, sz, sz);
          g.restore();
        } else {
          g.fillStyle = css(CORAL, 0.6);
          g.fill();
        }
        g.strokeStyle = css(INK);
        g.lineWidth = 1.5;
        g.stroke();
        g.restore();
      }

      // the ball itself: an ink circle, a little paper inside so faces read
      g.beginPath();
      g.arc(cx, cy, R + 6, 0, Math.PI * 2);
      g.fillStyle = night ? "rgba(13,20,40,0.35)" : "rgba(255,253,246,0.32)";
      g.fill();
      g.strokeStyle = css(line, 0.85);
      g.lineWidth = 2.5;
      g.stroke();
      for (const lat of [-0.55, 0, 0.55]) {
        const rr = Math.sqrt(1 - lat * lat);
        g.beginPath();
        g.ellipse(cx, cy + lat * R * 0.92, R * rr, R * 0.17 * rr, -TILT * 0.4, 0, Math.PI * 2);
        g.strokeStyle = css(line, 0.14);
        g.lineWidth = 1.4;
        g.stroke();
      }

      // the faces, spread evenly over the sphere, back ones faint and small
      const n = faces.length;
      const size = Math.max(11, Math.min(24, (R * 1.7) / Math.sqrt(Math.max(1, n)))) * 1.05;
      const placed = faces.map((f, i) => {
        const y0 = 1 - ((i + 0.5) / n) * 2,
          r = Math.sqrt(1 - y0 * y0),
          th = i * 2.399963;
        const x0 = Math.cos(th) * r,
          z0 = Math.sin(th) * r;
        const x1 = x0 * Math.cos(rot) + z0 * Math.sin(rot),
          z1 = -x0 * Math.sin(rot) + z0 * Math.cos(rot);
        const y2 = y0 * Math.cos(TILT) - z1 * Math.sin(TILT),
          z2 = y0 * Math.sin(TILT) + z1 * Math.cos(TILT);
        const xs = x1 * Math.cos(TILT * 0.5) - y2 * Math.sin(TILT * 0.5),
          ys = x1 * Math.sin(TILT * 0.5) + y2 * Math.cos(TILT * 0.5);
        return { f, x: cx + xs * R, y: cy + ys * R, z: z2 };
      });
      placed.sort((a, b) => a.z - b.z);
      hits = [];
      for (const p of placed) {
        const front = p.z > -0.05;
        const r = size * (0.62 + 0.38 * (p.z + 1) * 0.5) * (front ? 1 : 0.8);
        // the middle of the ball belongs to the owner's own picture
        if (Math.hypot(p.x - cx, p.y - cy) < 50 * (R / 150) && p.z > 0) continue;
        g.globalAlpha = front ? 1 : 0.3;
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        const im = p.f.url ? pic(p.f.url) : null;
        if (im) {
          g.save();
          g.clip();
          g.drawImage(im, p.x - r, p.y - r, r * 2, r * 2);
          g.restore();
        } else {
          g.fillStyle = hue(p.f.id);
          g.fill();
          if (front && r > 9) {
            g.fillStyle = "#FFFFFF";
            g.font = `600 ${Math.round(r * 0.78)}px system-ui, sans-serif`;
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.fillText(initials(p.f.name).slice(0, 2), p.x, p.y + 1);
          }
        }
        g.beginPath();
        g.arc(p.x, p.y, r, 0, Math.PI * 2);
        // a coral ring: they've posted today
        g.strokeStyle = p.f.posted && front ? css(CORAL) : css(INK);
        g.lineWidth = p.f.posted && front ? 2.6 : 1.8;
        g.stroke();
        if (front) hits.push({ id: p.f.id, x: p.x, y: p.y, r: r + 4, z: p.z });
      }
      g.globalAlpha = 1;
    };
    raf = requestAnimationFrame(frame);

    // drag to spin it, tap a face to open their core
    let down: { x: number; y: number; lx: number; moved: boolean } | null = null;
    const at = (e: PointerEvent) => {
      const b = el.getBoundingClientRect();
      return { x: e.clientX - b.left, y: e.clientY - b.top };
    };
    const onDown = (e: PointerEvent) => {
      const p = at(e);
      down = { ...p, lx: p.x, moved: false };
      el.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!down) return;
      const p = at(e);
      if (Math.hypot(p.x - down.x, p.y - down.y) > 10) down.moved = true;
      if (down.moved) {
        spin = ((p.x - down.lx) / Math.max(60, live.current.R)) * 0.5;
        rot += spin;
      }
      down.lx = p.x;
    };
    const onUp = (e: PointerEvent) => {
      if (!down) return;
      const moved = down.moved;
      down = null;
      if (moved) return;
      const p = at(e);
      let best: (typeof hits)[number] | null = null;
      for (const h of hits) if (Math.hypot(h.x - p.x, h.y - p.y) < h.r && (!best || h.z > best.z)) best = h;
      if (best) live.current.onPick(best.id);
    };
    const onCancel = () => void (down = null);
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onCancel);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
    };
  }, []);

  return (
    <canvas
      ref={cv}
      role="img"
      aria-label="The people on this globe. Tap a picture to open their core."
      className="pointer-events-auto absolute inset-0 h-full w-full touch-none"
    />
  );
}

function rounded(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
