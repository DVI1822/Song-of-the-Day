import { DemoGlobe } from "./DemoGlobe";

export const metadata = { title: "Demo · TopTrack" };

// A look at the Globe with made-up friends. Works without signing in.
// /demo?friends=120 tries it with a bigger list (40 by default), and
// &posted=15 has only that many of them post a song today.
export default async function DemoPage({ searchParams }: { searchParams: Promise<{ friends?: string; posted?: string }> }) {
  const { friends, posted } = await searchParams;
  const n = Math.min(400, Math.max(0, Math.floor(Number(friends)) || 0));
  const p = posted === undefined ? NaN : Math.floor(Number(posted));
  return <DemoGlobe count={n || undefined} posted={p >= 0 ? p : undefined} />;
}
