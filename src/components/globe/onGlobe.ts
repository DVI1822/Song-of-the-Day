import type { Friend, Profile } from "@/lib/types";

// Who gets a tile. Everyone you add stays your friend and stays in your
// Friends lists; a globe just shows so many of them, so the tiles never get
// too small to read and the physics never runs out of room.
//
// My Globe (and anyone's people globe): the 75 most active.
// The daily Globe: up to 90, everyone who posted today first, then the most
// active of the rest as waiting spots.
export const MY_GLOBE_MAX = 75;
export const DAILY_MAX = 90;

// How active someone is: songs posted in the last 30 days (activity, from
// the friend_activity function), then their latest song, newest first.
export type Activity = { n: number; last: string | null };

// Most active first. Before the friend_activity SQL is run nobody has a
// count, so it falls back on today's song and the streak. Last of all, the
// friends you've had longest.
const lastDay = (f: Friend) => f.post?.day ?? f.last_day ?? "";
export function byActivity(a: Friend, b: Friend) {
  return (
    (b.active ?? 0) - (a.active ?? 0) ||
    lastDay(b).localeCompare(lastDay(a)) ||
    (b.streak ?? 0) - (a.streak ?? 0) ||
    a.followed_at.localeCompare(b.followed_at)
  );
}

// the friends (as indexes into the list) on My Globe, in list order
export function myGlobeKeys(friends: Friend[]): number[] {
  const shown = friends.flatMap((f, i) => (f.hidden ? [] : [i]));
  if (shown.length <= MY_GLOBE_MAX) return shown;
  return shown
    .sort((i, j) => byActivity(friends[i], friends[j]))
    .slice(0, MY_GLOBE_MAX)
    .sort((i, j) => i - j);
}

// the friends on the daily Globe: today's songs first, then waiting spots
export function dailyKeys(friends: Friend[]): number[] {
  const shown = friends.flatMap((f, i) => (f.hidden ? [] : [i]));
  if (shown.length <= DAILY_MAX) return shown;
  return shown
    .sort((i, j) => Number(!!friends[j].post) - Number(!!friends[i].post) || byActivity(friends[i], friends[j]))
    .slice(0, DAILY_MAX)
    .sort((i, j) => i - j);
}

// someone else's people globe: the 75 most active of the people on it
export function theirGlobe(people: Profile[], active?: Record<string, Activity>): Profile[] {
  if (people.length <= MY_GLOBE_MAX) return people;
  const a = (p: Profile) => active?.[p.id];
  return people
    .map((p, i) => ({ p, i }))
    .sort((x, y) => (a(y.p)?.n ?? 0) - (a(x.p)?.n ?? 0) || (a(y.p)?.last ?? "").localeCompare(a(x.p)?.last ?? "") || x.i - y.i)
    .slice(0, MY_GLOBE_MAX)
    .sort((x, y) => x.i - y.i)
    .map((x) => x.p);
}
