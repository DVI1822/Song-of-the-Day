import type { Score } from "@/lib/types";

// Someone's place on your Leaderboard, beside their name on an open card.
// Counted as the Leaderboard counts: you and everyone on your globe, equal
// points sharing a place (1, 2, 2, 4), no place without a point. It's the
// better of this month and all time (both when they're the same place),
// tied when someone else has the same points.
export type Standing = { n: number; tied: boolean; month: boolean; all: boolean };

export function standing(board: Score[], uid: string, on: Set<string>): Standing | null {
  const rows = board.filter((x) => on.has(x.who));
  const them = rows.find((x) => x.who === uid);
  if (!them) return null;
  const at = (pts: (x: Score) => number) => {
    const p = pts(them);
    if (p <= 0) return null;
    return { n: 1 + rows.filter((x) => pts(x) > p).length, tied: rows.some((x) => x.who !== uid && pts(x) === p) };
  };
  const m = at((x) => x.month),
    a = at((x) => x.all ?? 0);
  if (m && (!a || m.n < a.n)) return { ...m, month: true, all: false };
  if (a && (!m || a.n < m.n)) return { ...a, month: false, all: true };
  if (m && a) return { n: m.n, tied: m.tied || a.tied, month: true, all: true };
  return null;
}

// "#1 in December", "#T3 all time" (tied) or "#2 Dec + all time"
export function standingLine({ n, tied, month, all }: Standing) {
  const m = new Date().toLocaleString("en-US", { month: "long" });
  const at = `#${tied ? "T" : ""}${n}`;
  return month && all ? `${at} ${m.slice(0, 3)} + all time` : month ? `${at} in ${m}` : `${at} all time`;
}
