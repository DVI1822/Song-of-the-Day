import Link from "next/link";
import { Artwork } from "@/components/Artwork";
import { CoreOrb } from "@/components/CoreOrb";
import { LegalLinks } from "@/components/Legal";
import { buttonClass } from "@/components/Shell";
import { APP_STORE_URL } from "@/lib/appStore";
import type { Post, Profile } from "@/lib/types";
import { PlayToday } from "./PlayToday";

// Where an invite link lands: the inviter's songs circling their core, a
// little globe with an empty spot waiting for you.
// How far the ring leans toward you.
const TILT = 18;

export function JoinView({
  profile,
  posts,
  today,
  me,
  mine,
  already,
  store,
}: {
  profile: Profile;
  posts: Post[];
  today: Post | null;
  me: string | null;
  mine: boolean;
  already: boolean;
  // where the App Store button goes: first (iPhone), also (computer), none
  store: "first" | "also" | "none";
}) {
  const first = profile.display_name.split(" ")[0];
  // Their songs plus your empty spot, round the core.
  const tiles: (Post | "you" | "empty")[] = [...posts];
  tiles.splice(Math.min(2, tiles.length), 0, "you");
  while (tiles.length < 6) tiles.push("empty");
  const n = tiles.length;
  const R = n > 6 ? 140 : 125;

  return (
    <div
      className="relative min-h-dvh overflow-hidden"
      style={{ background: "linear-gradient(180deg, #BFE2F5 0%, #E4F3FB 55%, #FFFFFF 100%)" }}
    >
      <div className="aura fixed left-1/2 top-[34%] h-[640px] w-[640px] -translate-x-1/2 -translate-y-1/2" />
      <main className="relative mx-auto flex min-h-dvh max-w-md flex-col items-center px-5 pb-10 pt-8 text-center">
        <div className="display text-[15px] tracking-tight">TopTrack</div>

        <div className="relative mt-4 flex h-[340px] w-full items-center justify-center" style={{ perspective: 900 }}>
          <div className="preserve-3d relative" style={{ transform: `rotateX(${-TILT}deg) rotateZ(-23.4deg)` }}>
            <div className="preserve-3d absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
              <CoreOrb size={96} />
            </div>
            <div className="preserve-3d" style={{ animation: "orbit 45s linear infinite" }}>
              {tiles.map((t, i) => (
                // round the ring, but always turned to face you
                <div
                  key={i}
                  className="preserve-3d absolute"
                  style={{ transform: `rotateY(${(i * 360) / n}deg) translateZ(${R}px) rotateY(${(-i * 360) / n}deg)` }}
                >
                  <div className="preserve-3d" style={{ animation: "orbit 45s linear infinite reverse" }}>
                    <div
                      className="absolute -left-[36px] -top-[36px] h-[72px] w-[72px]"
                      style={{ transform: `rotateZ(23.4deg) rotateX(${TILT}deg)` }}
                    >
                      {typeof t === "object" ? (
                        <Artwork
                          src={t.artwork_url}
                          size={72}
                          alt={`${t.title} by ${t.artist}`}
                          className="h-full w-full rounded-[19px] shadow-[0_10px_24px_-12px_rgba(13,42,63,0.5)]"
                        />
                      ) : t === "you" ? (
                        <div className="flex h-full w-full items-center justify-center rounded-[19px] border-2 border-dashed border-accent/70 bg-white/50 text-[11px] font-semibold text-accent-deep">
                          {mine ? "a friend" : "you"}
                        </div>
                      ) : (
                        <div className="h-full w-full rounded-[19px] border border-ink/15 bg-white/30" />
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <h1 className="display mt-2 text-[30px] leading-tight">
          {mine ? "This is your invite link" : `${first} saved you a spot on their globe`}
        </h1>
        <p className="mt-2 max-w-[300px] text-sm text-muted">
          {mine
            ? "Send it to friends. Whoever joins through it lands on your globe, and you on theirs."
            : "Everyone picks a top track each day, the song that ran their day. Join and you'll be on each other's globes."}
        </p>

        {today && !mine && (
          <div className="mt-5 flex w-full max-w-[300px] items-center gap-3 rounded-[22px] border border-line bg-white/90 p-2.5 text-left backdrop-blur-none">
            <Artwork src={today.artwork_url} alt="" size={48} className="h-12 w-12 flex-none rounded-[13px]" />
            <div className="min-w-0 flex-1">
              <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
                {first}&apos;s song today
              </div>
              <div className="truncate text-sm font-semibold">{today.title}</div>
              <div className="truncate text-xs text-muted">{today.artist}</div>
            </div>
            {today.preview_url && <PlayToday src={today.preview_url} title={today.title} />}
          </div>
        )}

        <div className="mt-auto flex w-full max-w-[300px] flex-col gap-2 pt-8">
          {mine || already ? (
            <Link href="/" className={buttonClass}>
              {mine ? "Back to your globe" : `${first} is on your globe`}
            </Link>
          ) : !me && store === "first" ? (
            <>
              <AppStoreButton />
              <p className="text-xs text-muted">Free. Once it&apos;s on your phone, tap {first}&apos;s link again to land on their globe.</p>
              <a href={`/join/${profile.username}/go`} className="mt-2 text-sm font-semibold text-accent-deep underline underline-offset-4">
                Or join on the web
              </a>
            </>
          ) : (
            <>
              <a href={`/join/${profile.username}/go`} className={buttonClass}>
                {me ? `Add ${first} to your globe` : `Join ${first}`}
              </a>
              {!me && <p className="text-xs text-muted">Free. Just an email, no password.</p>}
              {!me && store === "also" && (
                <a href={APP_STORE_URL} className="mt-2 text-sm font-semibold text-accent-deep underline underline-offset-4">
                  On an iPhone? Get the app
                </a>
              )}
            </>
          )}
        </div>
        <LegalLinks className="mt-6" />
      </main>
    </div>
  );
}

// Black "Download on the App Store" pill, in the shape of Apple's badge.
function AppStoreButton() {
  return (
    <a
      href={APP_STORE_URL}
      className="flex h-14 w-full items-center justify-center gap-3 rounded-full bg-black text-white shadow-[0_10px_24px_-12px_rgba(13,42,63,0.6)]"
    >
      <svg aria-hidden width="22" height="26" viewBox="0 0 814 1000" fill="currentColor">
        <path d="M788 341c-6 4-108 62-108 190 0 148 130 200 134 202-1 3-21 72-69 142-43 62-88 124-156 124s-86-40-165-40c-77 0-104 41-166 41s-106-58-156-128C44 790 0 671 0 557 0 375 118 279 235 279c62 0 114 41 153 41 37 0 95-43 166-43 27 0 124 2 188 64zM562 172c29-35 50-83 50-131 0-7-1-14-2-19-48 2-104 32-138 72-27 30-52 79-52 127 0 7 1 15 2 17 3 1 8 1 13 1 43 0 97-29 127-67z" />
      </svg>
      <span className="flex flex-col items-start leading-none">
        <span className="text-[11px] font-medium">Download on the</span>
        <span className="text-[21px] font-semibold tracking-tight">App Store</span>
      </span>
    </a>
  );
}
