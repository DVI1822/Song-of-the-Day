"use client";

import { useState } from "react";
import { savePushOff, type PushKind } from "@/app/actions";

// Settings > Notifications: turn off the kinds of push you don't want,
// without turning TopTrack off altogether in the phone's settings.
const ROWS: [PushKind, string, string][] = [
  ["post", "Friends post their song", "When someone on your globe posts today's song."],
  ["friend", "Friend adds", "When someone adds you to their globe."],
  ["reaction", "Likes and notes", "When someone likes your song or leaves a note on it."],
  ["saved", "Saves", "When someone saves your song to their Globe."],
  ["crowned", "Crowns", "When someone crowns your song (they stay anonymous)."],
  ["lol", "Laughs at your repeats", "When people laugh at a song you posted before."],
  ["nudge", "Reminders to post", "At noon and 9 PM, only if you haven't posted yet."],
  ["crownnudge", "Reminder to crown a song", "At 7 PM, only if you haven't crowned one yet."],
];

export function PushSwitches({ initial }: { initial: PushKind[] }) {
  const [off, setOff] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const flip = async (k: PushKind, on: boolean) => {
    const before = off;
    const next = on ? off.filter((x) => x !== k) : [...off, k];
    setOff(next); // feels instant; put back if the save fails
    setError(null);
    const r = await savePushOff(next);
    if (r.error) {
      setOff(before);
      setError(r.error);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {ROWS.map(([k, name, text]) => (
        <label key={k} className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={!off.includes(k)}
            onChange={(e) => flip(k, e.target.checked)}
            className="mt-0.5 h-5 w-5 flex-none accent-[var(--color-accent)]"
          />
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-semibold">{name}</span>
            <span className="text-xs text-card-muted">{text}</span>
          </span>
        </label>
      ))}
      <p className="text-xs text-card-muted">
        To turn notifications off or on altogether, use your phone&apos;s Settings &gt; Notifications &gt; TopTrack.
      </p>
      {error && <p className="text-xs text-accent-deep">{error}</p>}
    </div>
  );
}
