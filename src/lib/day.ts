// Calendar helpers. A "day" is a YYYY-MM-DD string in someone's timezone.

export function todayIn(timeZone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// A streak: days in a row with a song, ending today (or yesterday, if today's
// song isn't in yet, so the streak is still alive). Every 7 days posted in a
// streak earns a streak saver (you hold at most 2), and a day you miss uses
// one up instead of ending the streak; a saved day doesn't add to it. best is
// the longest streak ever, savers included. The database counts the same way
// (streak_run() in 20261217000000_streak_savers.sql): keep the two in step.
export const SAVER_EVERY = 7;
export const SAVER_MAX = 2;
export type StreakInfo = { days: number; best: number; savers: number };

export function streakInfo(days: string[], today: string): StreakInfo {
  const set = new Set(days);
  const sorted = [...set].filter((d) => d <= today).sort();
  if (!sorted.length) return { days: 0, best: 0, savers: 0 };
  let run = 0,
    earn = 0,
    savers = 0,
    best = 0;
  for (let d = sorted[0]; d <= today; d = addDays(d, 1)) {
    if (set.has(d)) {
      run++;
      earn++;
      if (earn === SAVER_EVERY) {
        savers = Math.min(SAVER_MAX, savers + 1);
        earn = 0;
      }
      best = Math.max(best, run);
    } else if (d < today) {
      if (run > 0 && savers > 0) savers--;
      else {
        run = 0;
        earn = 0;
        savers = 0;
      }
    }
  }
  return { days: run, best, savers };
}

export function streak(days: string[], today: string): number {
  return streakInfo(days, today).days;
}

// The streak badges: a week, a month, 100 days and a year in a row.
export const STREAK_BADGES = [7, 30, 100, 365] as const;

export function formatTime(iso: string, timeZone?: string): string {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  });
}

export function formatDay(day: string, opts: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" }) {
  return new Date(day + "T12:00:00Z").toLocaleDateString("en-US", { ...opts, timeZone: "UTC" });
}

export function monthKey(day: string) {
  return day.slice(0, 7);
}

export function monthName(key: string, withYear: boolean) {
  return new Date(key + "-15T12:00:00Z").toLocaleDateString("en-US", {
    month: "long",
    year: withYear ? "numeric" : undefined,
    timeZone: "UTC",
  });
}

// The hour someone usually posts, like "8am".
export function usualHour(times: string[], timeZone: string): string | null {
  if (!times.length) return null;
  const counts = new Map<number, number>();
  for (const t of times) {
    const h = Number(
      new Date(t).toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone }),
    ) % 24;
    counts.set(h, (counts.get(h) ?? 0) + 1);
  }
  const [h] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;
}

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}
