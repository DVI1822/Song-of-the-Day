import { ogCard, ogSize } from "@/lib/og";

// The preview card for a plain www.mytoptrack.io link.

export const size = ogSize;
export const contentType = "image/png";
export const alt = "TopTrack";

export default function Image() {
  return ogCard({ headline: "Every day has a top track", line: "Pick yours. Crown the best one on your globe." });
}
