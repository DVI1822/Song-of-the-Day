// Finding a song by its name, for people who don't have a link handy.
// Apple's free iTunes catalog search; a hit's Apple Music link then goes
// through the same lookup as a pasted link (lib/songs.ts resolveSong).

export type SongHit = {
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  url: string; // music.apple.com link, posted like a pasted one
};

type Track = {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  trackViewUrl?: string;
};

export const searchUrl = (q: string) =>
  `https://itunes.apple.com/search?entity=song&limit=8&term=${encodeURIComponent(q.trim().slice(0, 80))}`;

export function hits(data: { results?: Track[] }): SongHit[] {
  const seen = new Set<string>();
  const out: SongHit[] = [];
  for (const t of data.results ?? []) {
    if (!t.trackName || !t.artistName || !t.trackViewUrl) continue;
    const key = `${t.trackName}|${t.artistName}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      title: t.trackName,
      artist: t.artistName,
      album: t.collectionName ?? "",
      artworkUrl: t.artworkUrl100?.replace("100x100bb", "200x200bb") ?? null,
      url: t.trackViewUrl,
    });
  }
  return out.slice(0, 6);
}

export async function itunesSearch(q: string, signal?: AbortSignal): Promise<SongHit[]> {
  if (q.trim().length < 2) return [];
  const res = await fetch(searchUrl(q), { signal: signal ?? AbortSignal.timeout(6000) });
  if (!res.ok) throw new Error(`itunes ${res.status}`);
  return hits(await res.json());
}
