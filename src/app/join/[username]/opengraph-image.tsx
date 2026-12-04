import { ogCard, ogSize, person } from "@/lib/og";

// The preview card a messaging app shows for an invite link: the inviter's
// latest song cover beside their name.

export const size = ogSize;
export const contentType = "image/png";
export const alt = "An invite to TopTrack";

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const p = await person(username);
  const first = (p?.name ?? `@${username}`).split(" ")[0];
  return ogCard({ cover: p?.cover, headline: `${first} saved you a spot on their globe`, line: "Pick your top track of the day" });
}
