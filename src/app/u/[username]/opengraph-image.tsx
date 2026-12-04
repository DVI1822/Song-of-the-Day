import { ogCard, ogSize, person } from "@/lib/og";

// The preview card for a profile link: their latest song cover and name.

export const size = ogSize;
export const contentType = "image/png";
export const alt = "A globe on TopTrack";

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const p = await person(username);
  const first = (p?.name ?? `@${username}`).split(" ")[0];
  return ogCard({ cover: p?.cover, headline: `${first}'s top tracks`, line: "One song a day, the one that ran the day" });
}
