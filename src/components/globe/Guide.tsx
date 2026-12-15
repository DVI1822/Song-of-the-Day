"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { GoldCrown } from "./Ranks";
import { OpenIcon } from "./Preview";
import { GlobePlusIcon, TabIcon } from "./ui";
import { PlayIcon, PlusIcon, Round, Tab, Words } from "./keyBits";
import { Wordmark } from "./Wordmark";

// Welcome to TopTrack: the step-by-step tour of the daily loop. It's the
// Welcome tab of the Key sheet (Key.tsx), opened by itself on someone's first
// sign-in, and again from the ? at the top right. One idea per step, each
// with a little drawing made from the app's real buttons. Swipe or tap
// Next / Back; Reduce Motion turns the slide off (globals.css).

const navy = "#0D2A3F";
const paper = "#fffdf6";

type Step = { title: string; art: ReactNode; body: ReactNode };

// A cover in the app's own gradient colours.
const COVERS = [
  "linear-gradient(135deg,#ff8a5c 0%,#ff5e57 35%,#6b4cff 100%)",
  "linear-gradient(135deg,#b9f0a8 0%,#8fd0ff 100%)",
  "linear-gradient(135deg,#ffc94a 0%,#ff8a5c 100%)",
  "linear-gradient(160deg,#0d2a3f 0%,#3b6e8f 100%)",
  "linear-gradient(135deg,#ffd1e0 0%,#b48cff 100%)",
];
const Cover = ({ size, i = 0, style }: { size: number; i?: number; style?: React.CSSProperties }) => (
  <span
    className="block flex-none"
    style={{
      width: size,
      height: size,
      borderRadius: Math.round(size * 0.26),
      background: COVERS[i % COVERS.length],
      boxShadow: "0 6px 14px -6px rgba(13,42,63,0.5)",
      ...style,
    }}
  />
);

// The paper the drawings sit on.
const Art = ({ children }: { children: ReactNode }) => (
  <div
    aria-hidden
    className="relative flex h-[128px] items-center justify-center gap-3 overflow-hidden rounded-[22px]"
    style={{ background: paper, boxShadow: `inset 0 0 0 1.5px rgba(13,42,63,0.1)` }}
  >
    {children}
  </div>
);

// A small Globe: the paper sphere with its ink lines and a few songs on it.
function MiniGlobe() {
  const id = "g" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const tiles: [number, number, number, number][] = [
    // x, y, size, cover
    [-30, -26, 30, 0],
    [10, -36, 24, 1],
    [24, -2, 32, 2],
    [-16, 14, 28, 4],
    [-44, 6, 18, 3],
    [14, 34, 18, 1],
  ];
  return (
    <svg width="150" height="132" viewBox="-75 -66 150 132">
      <defs>
        <clipPath id={id}>
          <circle r="58" />
        </clipPath>
      </defs>
      <ellipse cx="4" cy="62" rx="46" ry="5" fill={navy} opacity="0.1" />
      <circle r="58" fill={paper} stroke={navy} strokeWidth="2" />
      <g clipPath={`url(#${id})`} transform="rotate(23.4)" fill="none" stroke={navy} strokeWidth="1" opacity="0.28">
        <ellipse rx="22" ry="58" />
        <ellipse rx="46" ry="58" />
        <ellipse rx="58" ry="13" />
      </g>
      {tiles.map(([x, y, s, c], i) => (
        <foreignObject key={i} x={x - s / 2} y={y - s / 2} width={s} height={s} style={{ overflow: "visible" }}>
          <Cover size={s} i={c} />
        </foreignObject>
      ))}
    </svg>
  );
}

// What you type (a name, or a link you paste) in the add-song box.
const PasteBox = () => (
  <div className="flex flex-col items-start gap-2">
    <span className="flex h-9 w-[168px] items-center rounded-full bg-white px-3 text-[11px] text-muted" style={{ boxShadow: `inset 0 0 0 1.5px rgba(13,42,63,0.18)` }}>
      molecule sea tur<span className="ml-0.5 h-4 w-px bg-card-ink" />
    </span>
    <span className="flex items-center gap-2">
      <Cover size={34} i={0} />
      <span className="text-left leading-tight">
        <span className="block text-[12px] font-semibold">Molecule</span>
        <span className="block text-[11px] text-muted">Sea Turtle</span>
      </span>
    </span>
  </div>
);

// A few rows of this month's leaderboard.
const MiniBoard = () => (
  <div className="flex w-[118px] flex-col gap-1 text-left text-[11px]">
    {[
      ["1", "Maya", "12"],
      ["2", "Jonah", "9"],
      ["3", "You", "7"],
    ].map(([n, name, pts]) => (
      <span key={n} className={`flex items-center gap-2 rounded-full px-2 py-1 ${n === "1" ? "bg-[#ffc94a]/40" : "bg-[#0D2A3F]/[0.05]"}`}>
        <span className="w-2 font-semibold tabular-nums">{n}</span>
        <span className="flex-1 font-semibold">{name}</span>
        <span className="tabular-nums text-muted">{pts}</span>
      </span>
    ))}
  </div>
);

const Pill = ({ children }: { children: ReactNode }) => (
  <span className="rounded-full bg-[#0D2A3F]/[0.06] px-2 py-0.5 text-[11px] font-semibold">{children}</span>
);

const STEPS: Step[] = [
  {
    title: "Welcome to TopTrack",
    art: (
      <Art>
        <Wordmark size={22} />
      </Art>
    ),
    body: (
      <>
        <p>
          <b>One song a day.</b> Of everything you played today, post the one that hit hardest. Your friends do the
          same, and their picks fill your globe.
        </p>
        <p>Here&apos;s how it all works, in a few quick steps.</p>
      </>
    ),
  },
  {
    title: "Post your song",
    art: (
      <Art>
        <Round accent>
          <PlusIcon />
        </Round>
        <PasteBox />
      </Art>
    ),
    body: (
      <>
        <p>
          Tap the red <b>+</b> and type the song&apos;s name, or paste its link from Spotify, Apple Music or any
          music app. The song, artist and cover fill in by themselves.
        </p>
        <p>
          Add a comment or photo if you like; they go on the back of the cover. Changed your mind? You get{" "}
          <b>one redo a day</b>.
        </p>
      </>
    ),
  },
  {
    title: "Spin the Globe",
    art: (
      <Art>
        <MiniGlobe />
        <span className="flex flex-col gap-2">
          <Round accent>
            <PlayIcon />
          </Round>
          <Round>
            <OpenIcon />
          </Round>
        </span>
      </Art>
    ),
    body: (
      <>
        <p>
          Each square is a friend&apos;s song today. Drag to spin, tap one to open it, and tap its cover to flip it to
          their comment and photo. Pinch a photo to zoom in.
        </p>
        <p>
          <b>Play</b>, the little circle below recenter, spins the globe and opens a random song, already playing. Close
          the card and a little player shows who picked it and keeps the songs coming. The
          arrow on a card opens the whole song in your music app. The <b>TopTracks</b> tab
          on the left lists today&apos;s songs. Once you&apos;ve posted, your own song sits at the bottom with its
          saves, likes, notes and crowns so far.
        </p>
      </>
    ),
  },
  {
    title: "Crown the best one",
    art: (
      <Art>
        <span className="flex flex-col items-center gap-1.5">
          <GoldCrown width={58} />
          <Pill>1 crown a day</Pill>
        </span>
        <MiniBoard />
      </Art>
    ),
    body: (
      <>
        <p>
          Once you&apos;ve posted, tap the <b>crown</b> under a friend&apos;s song to make it your TopTrack today. One a
          day, never your own, and you can move it until midnight.
        </p>
        <p>
          Each crown is a point on the <b>Leaderboard</b>, the tab on the right. The month&apos;s #1 gets a gold border on
          their tile, the all time #1 wears the crown. Until you&apos;ve given yours, a little crown circle with a red
          &ldquo;!&rdquo; waits beside recenter.
        </p>
        <p>
          Post every day to grow your <b>streak</b> (the flame by your name). Every 7 days earns a streak saver for a day
          you miss, and the longest streak on your globe wears a gold flame pin.
        </p>
        <p>
          Post a song you&apos;ve posted before and you wear the <b>dunce cap</b> for the day: no crowns, just lols.
        </p>
      </>
    ),
  },
  {
    title: "Fill your globe",
    art: (
      <Art>
        <span className="flex flex-col items-center gap-1.5">
          <span className="text-accent">
            <Tab>
              <TabIcon name="globe" />
            </Tab>
          </span>
          <Pill>My Globe</Pill>
        </span>
        <span className="flex flex-col items-center gap-1.5">
          <Round>
            <GlobePlusIcon size={20} />
          </Round>
          <Pill>Add</Pill>
        </span>
        <span className="flex flex-col items-center gap-1.5">
          <Round>
            <TabIcon name="friends" />
          </Round>
          <Pill>Friends</Pill>
        </span>
      </Art>
    ),
    body: (
      <>
        <p>
          The red <b>My Globe</b> tab on the left shows your own globe, made of the people on it. On anyone&apos;s
          globe, the globe with a plus adds them to yours.
        </p>
        <p>
          Its <b>Friends</b> tab has <b>Add</b>: search by name, send your invite link, or find friends in your
          contacts (in the app).
        </p>
        <p>
          The <b>My profile</b> tab on the right of My Globe has your name, notifications and <b>Log out</b>.
        </p>
      </>
    ),
  },
  {
    title: "Midnight starts a new day",
    art: (
      <Art>
        <Words top="4:12" bottom="NEXT SONG" size={22} />
        <span className="flex items-center gap-1.5">
          <Cover size={30} i={2} />
          <Cover size={30} i={1} />
          <Cover size={30} i={4} />
        </span>
      </Art>
    ),
    body: (
      <>
        <p>
          The countdown under the Globe runs to midnight. Then everyone picks a new song, and yours is kept on My Globe
          under <b>TopTracks</b>, with the songs you crowned and saved.
        </p>
      </>
    ),
  },
];

export function Guide({ onDone, onKey, onApp }: { onDone(): void; onKey(): void; onApp?(): void }) {
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const last = step === STEPS.length - 1;
  const go = (n: number) => {
    if (n < 0 || n >= STEPS.length) return;
    setDir(n > step ? 1 : -1);
    setStep(n);
  };
  const s = STEPS[step];
  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onTouchStart={(e) => (touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY })}
      onTouchEnd={(e) => {
        const t = touch.current;
        touch.current = null;
        if (!t) return;
        const dx = e.changedTouches[0].clientX - t.x;
        const dy = e.changedTouches[0].clientY - t.y;
        if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy) * 1.4) go(step + (dx < 0 ? 1 : -1));
      }}
    >
      <div key={step} role="tabpanel" aria-label={s.title} className={`min-h-0 flex-1 overflow-y-auto px-5 pb-2 pt-3 ${dir > 0 ? "guide-in-r" : "guide-in-l"}`}>
        {s.art}
        <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
          {step === 0 ? "Hello" : `Step ${step} of ${STEPS.length - 1}`}
        </p>
        <h2 className="display mt-0.5 text-[24px] leading-tight">{s.title}</h2>
        <div className="mt-2 flex flex-col gap-2 text-[14px] leading-relaxed text-card-ink">{s.body}</div>
      </div>

      <div className="px-5 pb-5 pt-2">
        {/* where you are: a dot per step, tap one to jump */}
        <div className="mb-3 flex justify-center gap-1.5">
          {STEPS.map((x, i) => (
            <button
              key={x.title}
              type="button"
              aria-label={`Go to ${x.title}`}
              aria-current={i === step}
              onClick={() => go(i)}
              className="flex h-6 items-center justify-center px-0.5"
            >
              <span
                className="block h-2 rounded-full transition-all duration-300"
                style={{ width: i === step ? 20 : 8, background: i === step ? navy : "rgba(13,42,63,0.2)" }}
              />
            </button>
          ))}
        </div>
        {last ? (
          <div className="flex flex-col gap-1">
            <button type="button" onClick={onDone} className="h-12 rounded-full bg-accent text-[15px] font-semibold text-white">
              Let&apos;s go
            </button>
            <button type="button" onClick={onKey} className="h-10 text-sm font-semibold text-card-ink">
              What every button does
            </button>
            {onApp && (
              <button type="button" onClick={onApp} className="web-only flex h-10 items-center justify-center gap-2 text-sm font-semibold text-card-ink">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icon-192.png" alt="" width={20} height={20} className="h-5 w-5 rounded-[5px]" />
                Get the app on your home screen
              </button>
            )}
          </div>
        ) : (
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => go(step - 1)}
                className="h-12 flex-1 rounded-full text-[15px] font-semibold text-card-ink"
                style={{ background: "rgba(13,42,63,0.06)" }}
              >
                Back
              </button>
            )}
            <button type="button" onClick={() => go(step + 1)} className="h-12 flex-[2] rounded-full bg-accent text-[15px] font-semibold text-white">
              {step === 0 ? "Show me" : "Next"}
            </button>
          </div>
        )}
        {step === 0 && (
          <button type="button" onClick={onDone} className="mt-1 h-10 w-full text-sm font-semibold text-muted">
            Skip for now
          </button>
        )}
      </div>
    </div>
  );
}
