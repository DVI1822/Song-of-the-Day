// Turning a pasted song link into title / artist / artwork, and into a
// player we can embed. We never host audio: playback is always the
// platform's own embed.

export type PlatformLinks = Partial<Record<Platform, string>>;
export type Platform =
  | "spotify"
  | "appleMusic"
  | "youtube"
  | "youtubeMusic"
  | "soundcloud"
  | "tidal"
  | "deezer"
  | "amazonMusic";

export type ResolvedSong = {
  songUrl: string;
  pageUrl: string | null;
  title: string;
  artist: string;
  album: string;
  artworkUrl: string | null;
  previewUrl: string | null;
  links: PlatformLinks;
};

export const PLATFORM_NAMES: Record<Platform, string> = {
  spotify: "Spotify",
  appleMusic: "Apple Music",
  youtube: "YouTube",
  youtubeMusic: "YouTube Music",
  soundcloud: "SoundCloud",
  tidal: "Tidal",
  deezer: "Deezer",
  amazonMusic: "Amazon Music",
};

const PLATFORMS = Object.keys(PLATFORM_NAMES) as Platform[];

// Hosts we accept a pasted link from.
const SONG_HOSTS = [
  "open.spotify.com",
  "spotify.link",
  "music.apple.com",
  "itunes.apple.com",
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "soundcloud.com",
  "on.soundcloud.com",
  "tidal.com",
  "listen.tidal.com",
  "deezer.com",
  "www.deezer.com",
  "music.amazon.com",
  "song.link",
  "album.link",
  "odesli.co",
];

export function parseSongUrl(raw: string): URL | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  return SONG_HOSTS.includes(url.hostname) ? url : null;
}

function httpsOrNull(v: unknown): string | null {
  if (typeof v !== "string") return null;
  try {
    return new URL(v).protocol === "https:" ? v : null;
  } catch {
    return null;
  }
}

// Ask song.link (Odesli) for the same song on every platform.
// Docs: https://linktr.ee/s/developers/
async function fromOdesli(url: string): Promise<ResolvedSong | null> {
  const api = new URL("https://api.song.link/v1-alpha.1/links");
  api.searchParams.set("url", url);
  api.searchParams.set("userCountry", "US");
  if (process.env.ODESLI_API_KEY) api.searchParams.set("key", process.env.ODESLI_API_KEY);

  const res = await fetch(api, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) return null;
  const data = await res.json();

  const entities: Record<string, OdesliEntity> = data.entitiesByUniqueId ?? {};
  const byPlatform: Record<string, { url: string; entityUniqueId: string }> =
    data.linksByPlatform ?? {};

  const links: PlatformLinks = {};
  for (const p of PLATFORMS) {
    const link = httpsOrNull(byPlatform[p]?.url);
    if (link) links[p] = link;
  }

  // Spotify and Apple have the cleanest titles and the biggest artwork.
  const preferred = ["spotify", "appleMusic", "deezer", "tidal"]
    .map((p) => entities[byPlatform[p]?.entityUniqueId])
    .concat(entities[data.entityUniqueId])
    .filter(Boolean);
  const main = preferred[0];
  if (!main?.title) return null;

  const art = preferred.find((e) => e.thumbnailUrl)?.thumbnailUrl;
  return {
    songUrl: url,
    pageUrl: httpsOrNull(data.pageUrl),
    title: main.title,
    artist: main.artistName ?? "",
    album: "",
    artworkUrl: biggerArtwork(httpsOrNull(art)),
    previewUrl: null,
    links,
  };
}

type OdesliEntity = {
  title?: string;
  artistName?: string;
  thumbnailUrl?: string;
};

// Apple serves artwork at whatever size you put in the URL.
function biggerArtwork(url: string | null) {
  if (!url) return url;
  return url.replace(/\/\d+x\d+bb\.(jpg|png|webp)$/, "/1000x1000bb.$1");
}

// Backup when song.link is down: the platform's own oEmbed endpoint.
async function fromOEmbed(url: URL): Promise<ResolvedSong | null> {
  let endpoint: string | null = null;
  if (url.hostname === "open.spotify.com") endpoint = "https://open.spotify.com/oembed";
  else if (url.hostname.endsWith("youtube.com") || url.hostname === "youtu.be")
    endpoint = "https://www.youtube.com/oembed";
  else if (url.hostname.endsWith("soundcloud.com")) endpoint = "https://soundcloud.com/oembed";
  if (!endpoint) return null;

  const api = new URL(endpoint);
  api.searchParams.set("url", url.toString());
  api.searchParams.set("format", "json");
  const res = await fetch(api, { signal: AbortSignal.timeout(6000) });
  if (!res.ok) return null;
  const data = await res.json();
  if (!data.title) return null;

  const platform: Platform = endpoint.includes("spotify")
    ? "spotify"
    : endpoint.includes("youtube")
      ? "youtube"
      : "soundcloud";
  return {
    songUrl: url.toString(),
    pageUrl: null,
    title: String(data.title).slice(0, 200),
    artist: platform === "spotify" ? "" : String(data.author_name ?? "").slice(0, 200),
    album: "",
    artworkUrl: httpsOrNull(data.thumbnail_url),
    previewUrl: null,
    links: { [platform]: url.toString() },
  };
}

// Spotify's own track page names the artist, even when song.link is down
// (its oEmbed only gives the title).
async function fromSpotifyPage(url: URL): Promise<{ title: string; artist: string; album: string; art: string | null } | null> {
  const m = url.pathname.match(/\/track\/([A-Za-z0-9]+)/);
  if (url.hostname !== "open.spotify.com" || !m) return null;
  const res = await fetch(`https://open.spotify.com/track/${m[1]}`, {
    headers: { "User-Agent": "Mozilla/5.0 (compatible; TopTrack/1.0)", "Accept-Language": "en" },
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return null;
  const html = await res.text();
  const meta = (prop: string) =>
    decodeEntities(html.match(new RegExp(`<meta[^>]+(?:property|name)="${prop}"[^>]+content="([^"]*)"`))?.[1] ?? "");
  const pageTitle = decodeEntities(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? "");

  // "Song - song and lyrics by Artist | Spotify"
  const t = pageTitle.match(/^(.*) - song(?: and lyrics)? by (.*) \| Spotify$/);
  // "Artist · Album · Song · 2024"
  const parts = meta("og:description").split(" · ");
  const title = t?.[1] || meta("og:title");
  const artist = t?.[2] || (parts.length >= 3 ? parts[0] : "");
  const album = parts.length >= 4 ? parts[1] : "";
  if (!title) return null;
  return { title, artist, album, art: httpsOrNull(meta("og:image")) };
}

function decodeEntities(s: string) {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

// Apple's free iTunes catalog fills in the album and a 30-second preview.
type ItunesTrack = {
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  previewUrl?: string;
  artworkUrl100?: string;
};

const norm = (x: string) => x.toLowerCase().replace(/\(.*?\)|\[.*?\]|-.*$/g, "").replace(/[^a-z0-9]/g, "");
// "Big Moe, Dirty $, Tyte Eyez" -> "Big Moe": the catalogs credit the lead
// artist alone far more often than the whole list.
const leadArtist = (a: string) => a.split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bwith\b)\s*/i)[0]?.trim() ?? "";

async function itunesSearch(term: string): Promise<ItunesTrack[]> {
  const res = await fetch(`https://itunes.apple.com/search?entity=song&limit=25&term=${encodeURIComponent(term)}`, {
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return [];
  return ((await res.json()).results ?? []) as ItunesTrack[];
}

// The best match for a title and artist: same title and an artist that
// shares the lead artist, else the same title alone.
// `loose` takes the title alone too, for a search that already named the artist.
function bestMatch(results: ItunesTrack[], title: string, artist: string, loose = false) {
  const want = norm(title);
  const all = norm(artist);
  const lead = norm(leadArtist(artist));
  const named = (r: ItunesTrack) => r.trackName && norm(r.trackName) === want && r.previewUrl;
  const by = (r: ItunesTrack) => {
    const a = norm(r.artistName ?? "");
    return !lead || a === all || a.includes(lead) || lead.includes(a);
  };
  return results.find((r) => named(r) && by(r)) ?? (loose || !lead ? results.find(named) : null) ?? null;
}

async function fromItunes(song: ResolvedSong): Promise<ItunesTrack | null> {
  const appleId = song.links.appleMusic ? new URL(song.links.appleMusic).searchParams.get("i") : null;
  if (appleId) {
    const res = await fetch(`https://itunes.apple.com/lookup?id=${encodeURIComponent(appleId)}&entity=song`, {
      signal: AbortSignal.timeout(6000),
    });
    const hit = res.ok ? (((await res.json()).results ?? []) as ItunesTrack[]).find((r) => r.previewUrl) : null;
    if (hit) return hit;
  }
  return findItunes(song.title, song.artist);
}

// Try the full credit, then the lead artist only, then the title alone (and
// check the artist ourselves), since iTunes' search is picky about extra names
// and punctuation.
// "Never Say Die - 2014 Remaster" -> "Never Say Die": Spotify tacks edition
// notes onto titles that Apple and Deezer list without them, and their
// searches need every word to match.
const EDITION = /remaster|version|edit\b|mix\b|live\b|mono\b|stereo|deluxe|anniversary|feat\.?|ft\.|with\b|single|acoustic|demo\b|\b(19|20)\d\d\b/i;
export function cleanTitle(title: string) {
  return title
    .replace(/\s*[([]([^)\]]*)[)\]]/g, (m, inner: string) => (EDITION.test(inner) ? "" : m))
    .replace(/\s+-\s+(.*)$/, (m, tail: string) => (EDITION.test(tail) ? "" : m))
    .trim() || title;
}

async function findItunes(title: string, artist: string): Promise<ItunesTrack | null> {
  const lead = leadArtist(artist);
  const clean = cleanTitle(title);
  const terms = [`${title} ${artist}`, `${clean} ${artist}`, `${clean} ${lead}`, clean].map((t) => t.trim());
  for (const term of [...new Set(terms)].filter(Boolean)) {
    // a search that named the whole credit may take the title alone
    const hit = bestMatch(await itunesSearch(term), title, artist, !!artist && term.endsWith(artist));
    if (hit) return hit;
  }
  return null;
}

// Deezer's free catalog, for songs iTunes doesn't carry. Its sample links
// expire after a while, so they're looked up when needed, never saved.
async function findDeezer(title: string, artist: string): Promise<string | null> {
  const q = `track:"${cleanTitle(title).replace(/"/g, "")}" artist:"${leadArtist(artist).replace(/"/g, "")}"`;
  const res = await fetch(`https://api.deezer.com/search?limit=25&q=${encodeURIComponent(q)}`, {
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return null;
  const rows: { title?: string; preview?: string; artist?: { name?: string } }[] = (await res.json()).data ?? [];
  const hit = bestMatch(
    rows.map((r) => ({ trackName: r.title, artistName: r.artist?.name, previewUrl: r.preview })),
    title,
    artist,
  );
  return httpsOrNull(hit?.previewUrl);
}

// A 30-second sample for a song that was posted without one. `keep` says
// whether the link lasts (iTunes) and may be saved with the post.
export async function findSample(title: string, artist: string): Promise<{ url: string; keep: boolean } | null> {
  const it = await attempt(() => findItunes(title, artist));
  const url = httpsOrNull(it?.previewUrl);
  if (url) return { url, keep: true };
  const dz = await attempt(() => findDeezer(title, artist));
  return dz ? { url: dz, keep: false } : null;
}

async function attempt<T>(fn: () => Promise<T | null>): Promise<T | null> {
  try {
    return await fn();
  } catch {
    return null;
  }
}

// Apple Music links: Apple's own catalog, by the song's id (?i=123 on an
// album link, or /song/<name>/123), for when song.link can't be reached.
// Apple links had no other fallback, so search picks failed whenever it was down.
async function fromAppleLookup(url: URL): Promise<ResolvedSong | null> {
  if (url.hostname !== "music.apple.com" && url.hostname !== "itunes.apple.com") return null;
  const id = url.searchParams.get("i") ?? url.pathname.match(/\/song\/(?:[^/]+\/)?(\d+)/)?.[1];
  if (!id || !/^\d+$/.test(id)) return null;
  const country = url.pathname.match(/^\/([a-z]{2})\//)?.[1] ?? "us";
  const res = await fetch(`https://itunes.apple.com/lookup?id=${id}&entity=song&country=${country}`, {
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) return null;
  const t = (((await res.json()).results ?? []) as (ItunesTrack & { wrapperType?: string })[]).find(
    (r) => r.trackName,
  );
  if (!t?.trackName) return null;
  return {
    songUrl: url.toString(),
    pageUrl: null,
    title: t.trackName,
    artist: t.artistName ?? "",
    album: t.collectionName ?? "",
    artworkUrl: biggerArtwork(httpsOrNull(t.artworkUrl100)),
    previewUrl: httpsOrNull(t.previewUrl),
    links: { appleMusic: url.toString() },
  };
}

export async function resolveSong(raw: string): Promise<ResolvedSong | null> {
  const url = parseSongUrl(raw);
  if (!url) return null;

  let song =
    (await attempt(() => fromOdesli(url.toString()))) ??
    (await attempt(() => fromOEmbed(url))) ??
    (await attempt(() => fromAppleLookup(url)));

  // Spotify links: fill the artist and album from Spotify's own page.
  if (url.hostname === "open.spotify.com" && (!song || !song.artist)) {
    const page = await attempt(() => fromSpotifyPage(url));
    if (page) {
      song = song ?? {
        songUrl: url.toString(),
        pageUrl: null,
        title: page.title,
        artist: "",
        album: "",
        artworkUrl: page.art,
        previewUrl: null,
        links: { spotify: url.toString() },
      };
      song.artist ||= page.artist;
      song.album ||= page.album;
      song.artworkUrl ||= page.art;
    }
  }
  if (!song) return null;

  const it = await attempt(() => fromItunes(song));
  if (it) {
    song.artist ||= it.artistName ?? "";
    song.album ||= it.collectionName ?? "";
    song.previewUrl = httpsOrNull(it.previewUrl);
    song.artworkUrl ||= biggerArtwork(httpsOrNull(it.artworkUrl100?.replace("100x100bb", "600x600bb")));
  }
  return song;
}

// Only keep links that are https and on a host we know.
export function cleanLinks(input: unknown): PlatformLinks {
  const out: PlatformLinks = {};
  if (!input || typeof input !== "object") return out;
  for (const p of PLATFORMS) {
    const v = (input as Record<string, unknown>)[p];
    if (typeof v === "string" && parseSongUrl(v)) out[p] = v;
  }
  return out;
}

export type Embed = { src: string; height: number; platform: Platform };

// Build a player URL from the song's links. We parse ids out of the links
// rather than trusting them, so the iframe can only ever point at a real
// platform player.
export function embedFor(links: PlatformLinks, songUrl?: string): Embed | null {
  const all: PlatformLinks = { ...links };
  const pasted = songUrl ? parseSongUrl(songUrl) : null;
  if (pasted) {
    const h = pasted.hostname;
    if (h === "open.spotify.com") all.spotify ??= songUrl;
    if (h === "music.apple.com") all.appleMusic ??= songUrl;
    if (h.endsWith("youtube.com") || h === "youtu.be") all.youtube ??= songUrl;
    if (h.endsWith("soundcloud.com")) all.soundcloud ??= songUrl;
  }

  if (all.spotify) {
    const m = new URL(all.spotify).pathname.match(/\/(track|album)\/([A-Za-z0-9]+)/);
    if (m) return { platform: "spotify", height: 152, src: `https://open.spotify.com/embed/${m[1]}/${m[2]}?utm_source=generator&theme=0` };
  }
  if (all.appleMusic) {
    const u = new URL(all.appleMusic);
    if (u.hostname === "music.apple.com") {
      return { platform: "appleMusic", height: 175, src: `https://embed.music.apple.com${u.pathname}${u.search}` };
    }
  }
  const yt = all.youtube ?? all.youtubeMusic;
  if (yt) {
    const u = new URL(yt);
    const id = u.hostname === "youtu.be" ? u.pathname.slice(1) : u.searchParams.get("v");
    if (id && /^[A-Za-z0-9_-]{6,20}$/.test(id))
      return { platform: "youtube", height: 200, src: `https://www.youtube-nocookie.com/embed/${id}` };
  }
  if (all.soundcloud) {
    return {
      platform: "soundcloud",
      height: 166,
      src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(all.soundcloud)}&color=%23d7262b&visual=false`,
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// The song's own Spotify link, for songs posted from search or from another
// app's link (song.link, which used to give us this, shut its API in 2026).
// One call per post with the app's own credentials (no listener signs in).
// Without SPOTIFY_CLIENT_ID / SPOTIFY_CLIENT_SECRET, or if Spotify says no,
// the card's Open in Spotify falls back to Spotify's search for the song.
// ---------------------------------------------------------------------------

let spotifyToken: { value: string; until: number } | null = null;

async function spotifyAppToken(): Promise<string | null> {
  const id = process.env.SPOTIFY_CLIENT_ID,
    secret = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !secret) return null;
  if (spotifyToken && spotifyToken.until > Date.now()) return spotifyToken.value;
  const res = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) return null;
  spotifyToken = { value: data.access_token, until: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000 };
  return spotifyToken.value;
}

type SpotifyTrack = { name?: string; artists?: { name?: string }[]; external_urls?: { spotify?: string } };

export async function findSpotifyLink(title: string, artist: string): Promise<string | null> {
  return attempt(async () => {
    const token = await spotifyAppToken();
    if (!token || !title) return null;
    const q = `track:${cleanTitle(title).replace(/["()]/g, " ")} artist:${leadArtist(artist).replace(/["()]/g, " ")}`;
    const res = await fetch(`https://api.spotify.com/v1/search?type=track&limit=10&q=${encodeURIComponent(q)}`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const items: SpotifyTrack[] = (await res.json()).tracks?.items ?? [];
    // same title, and an artist that shares the lead artist
    const want = norm(title);
    const lead = norm(leadArtist(artist));
    const hit = items.find(
      (t) =>
        t.name &&
        norm(t.name) === want &&
        (!lead || (t.artists ?? []).some((a) => {
          const n = norm(a.name ?? "");
          return n && (n.includes(lead) || lead.includes(n));
        })),
    );
    const link = httpsOrNull(hit?.external_urls?.spotify);
    return link && new URL(link).hostname === "open.spotify.com" ? link : null;
  });
}
