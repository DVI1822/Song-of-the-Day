import { DemoGlobe } from "./DemoGlobe";

export const metadata = { title: "Demo · TopTrack" };

// A look at the Globe with made-up friends. Works without signing in.
// /demo?friends=120 tries it with a bigger list (40 by default).
export default async function DemoPage({ searchParams }: { searchParams: Promise<{ friends?: string }> }) {
  const { friends } = await searchParams;
  const n = Math.min(400, Math.max(0, Math.floor(Number(friends)) || 0));
  return <DemoGlobe count={n || undefined} />;
}
