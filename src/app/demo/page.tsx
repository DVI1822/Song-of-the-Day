import { DemoGlobe } from "./DemoGlobe";

export const metadata = { title: "Demo · TopTrack" };

// A look at the Globe with made-up friends. Works without signing in.
// /demo?friends=120 tries it with a bigger list (40 by default), and
// &posted=15 has only that many of them post a song today, and &mine=1
// starts with your own song already picked.
export default async function DemoPage({ searchParams }: { searchParams: Promise<{ friends?: string; posted?: string; mine?: string }> }) {
  const { friends, posted, mine } = await searchParams;
  const n = Math.min(400, Math.max(0, Math.floor(Number(friends)) || 0));
  const p = posted === undefined ? NaN : Math.floor(Number(posted));
  return <DemoGlobe count={n || undefined} posted={p >= 0 ? p : undefined} mine={mine === "1"} />;
}
