"use client";

import { useState, type ReactNode } from "react";
import { DunceCap, LolIcon } from "./Dunce";
import { ChatIcon } from "./Chat";
import { CrownIcon, GoldCrown } from "./Ranks";
import { OpenIcon } from "./Preview";
import { CoreIcon, LevelsIcon, NoteIcon } from "./Reactions";
import { MoreIcon } from "./Safety";
import { RedoArrows } from "./Redo";
import { ShareIcon } from "./ShareStory";
import { PlayAllIcon } from "./Shuffle";
import { CloseIcon, GearIcon, glass, GlobePlusIcon, RecenterIcon, TabIcon } from "./ui";
import { SCENES } from "./SceneWheel";
import { Half, Plain, PlayIcon, PlusIcon, Round, Tab, Tile, Words } from "./keyBits";
import { Guide } from "./Guide";
import { StreakFlame } from "./Streaks";

// The key: what every button on TopTrack does, drawn with the real icons.
// It opens from the little key at the top left. The sheet has a second tab,
// Welcome (Guide.tsx): the step-by-step tour new people get on their first
// sign-in, which the ? at the top right opens again. Four Key pages, so
// nothing scrolls far.

type Row = { icon: ReactNode; name: string; text: string };
type Page = { tab: string; title: string; rows: Row[] };

const SkyIcon = () => (
  <svg aria-hidden width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="9" cy="9" r="3.4" />
    <path d="M9 2.5v1.6M2.5 9h1.6M4.4 4.4l1.1 1.1M13.6 4.4l-1.1 1.1" />
    <path d="M8 20h9.5a3.5 3.5 0 0 0 .3-7 5 5 0 0 0-9.4 1.4A2.8 2.8 0 0 0 8 20z" fill="white" />
  </svg>
);
const CalendarIcon = () => (
  <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
    <path d="M3.5 10h17M8 3v4M16 3v4" />
    <circle cx="12" cy="15.2" r="1.6" fill="currentColor" stroke="none" />
  </svg>
);
const PersonIcon = () => (
  <svg aria-hidden width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <circle cx="12" cy="9" r="3.6" />
    <path d="M5 20c1.2-3.6 3.8-5.4 7-5.4s5.8 1.8 7 5.4" />
  </svg>
);

const PAGES: Page[] = [
  {
    tab: "Globe",
    title: "On the Globe",
    rows: [
      { icon: <Round accent><PlusIcon /></Round>, name: "Add today's song", text: "Tap + and type the song's name (pick it from the list), or paste its link from your music app. Add a comment or photo if you like. They go on the back of the cover." },
      { icon: <Tile />, name: "Songs", text: "Each square is a friend's song today. Tap one to open it. Drag anywhere to spin the globe." },
      { icon: <Round><RecenterIcon /></Round>, name: "Bring songs to the front", text: "Turns every song round to face you for a few seconds." },
      { icon: <Round><PlayAllIcon /></Round>, name: "Play", text: "The little play circle just below recenter, on the globe's curve. Tap it and the globe spins fast, then lands on a random song and opens its card, already playing. Swipe the card sideways for the next song. While songs play, a little player grows out of the circle: the cover, the song, its artist and album, and whose TopTrack it is, with next and stop; the circle becomes pause, with a red ring filling as the 30 seconds go by. When a song ends another one from your globe starts, and the globe turns to it. Tap the song in the player and it unfolds into a bigger card with their photo, their caption, a time bar and back; tap it again to open the song's card." },
      { icon: <Tile />, name: "Your TopTrack today", text: "Once you've posted, your song sits on a tile at the bottom of the daily Globe, the same one as under your globe. The line under the artist counts, so far today: saves (the little emblem), likes (the bars), notes (the bubble) and crowns. Tap the tile to open your card, do anything you'd do on it, and swipe it up or down to put it back on the tile." },
      { icon: <Words top="12" bottom="SONGS" size={14} />, name: "Song count", text: "The line under the date and time counts the songs on the Globe today, yours included. At midnight everyone picks a new song, and today's goes into your TopTracks on My Globe." },
      { icon: <Round>{SCENES[1].icon}</Round>, name: "Backdrop wheel", text: "The see-through dial low on the right-hand side picks the scene behind your Globe. Tap it for the next one, or spin it. The pin means where you really are." },
      { icon: <Plain><SkyIcon /></Plain>, name: "Your sky", text: "The sky follows the real sun, weather and season where you are." },
      { icon: <Round><span className="text-sm font-semibold">?</span></Round>, name: "Welcome", text: "The ? at the top right opens the Welcome tour again: how TopTrack works, step by step. It's also the Welcome tab next to this Key." },
    ],
  },
  {
    tab: "A song",
    title: "When you open a song",
    rows: [
      { icon: <Tile flip />, name: "Tap the cover", text: "Flips it over to the comment and photo on the back. Pinch the photo for a closer look; let go and it snaps back." },
      { icon: <Round accent><PlayIcon /></Round>, name: "Play", text: "Hear the song right here. It keeps playing when you close the card." },
      { icon: <Plain><OpenIcon /></Plain>, name: "Open in your app", text: "Hear the whole song in Spotify or your own music app." },
      { icon: <Half><CoreIcon /></Half>, name: "Save to Globe", text: "Saves the song to your Globe for good, under TopTracks > Saved on My Globe. Once saved it lights up and spins, and the person who posted it gets a notification. On your own song the same button shows how many saved it; tap it to see who and when." },
      { icon: <Half><LevelsIcon size={46} stroke={1.4} /></Half>, name: "Like", text: "The bars dance when you like a song. Tap the number to see who liked it." },
      { icon: <Half><NoteIcon ring={0} /></Half>, name: "Notes", text: "Tap the bubble and everyone's notes shoot up onto the cover like a group chat, yours on the right in red. Write yours in the box at the bottom of the cover and it flies up to join them. Tap a note for who wrote it and when (and Delete or Report). \u201c+N earlier\u201d shows older ones. Tap the bubble again, or the X, to put them away." },
      { icon: <Plain><ShareIcon size={19} /></Plain>, name: "Share to your Story", text: "On your own song: turns it into a short Instagram Story video of your doodle world and your globe packed with covers, your song's cover crowned on top. Your link is copied, ready for Instagram's Link sticker." },
      { icon: <Plain><MoreIcon /></Plain>, name: "More", text: "On a friend's song: report it, hide their songs, or block them." },
      { icon: <Round><PersonIcon /></Round>, name: "Their name", text: "Tap the name under a song to visit that person's globe." },
    ],
  },
  {
    tab: "Friends",
    title: "Today's songs, friends, leaderboard and chat",
    rows: [
      { icon: <Tab><TabIcon name="globe" /></Tab>, name: "TopTracks", text: "The top tab on the left: your own song of the day sits at the very top (tap it to open your card, or tap + to pick one if you haven't yet). Right under it, On your song lists who liked it, who left a note (and what it says), who saved it to their Globe and who crowned it, newest first; a red dot marks anything new. Then today's songs as a list. Only people who have posted today show up, newest song on top, with who picked it, their streak (the flame: days in a row they've posted) and when. Tap anywhere on a row to fly to that song on the Globe. The play button on the right plays it right here; tap again to pause. Below, “Add to my globe” looks people up by name or username, with anyone who added you and a few people you may know. In the app, Connect under the search checks which of your contacts are already here (only scrambled fingerprints of their numbers and emails are sent, and nothing is kept) and lists the rest to invite. Invite, beside the TopTracks header, sends your link (Send link) or makes your song Story for Instagram (Share to Story). A red number means new songs, or new likes and notes on yours. Tap a section's header to fold it up. Tap any side tab, or grab it and pull it out like a drawer; push it back to put it away." },
      { icon: <Tab><TabIcon name="friends" /></Tab>, name: "Friends", text: "In My Globe, the Friends tab on the left has two tabs at the top. Friends: everyone on your globe (who has posted today and who hasn't) and anyone you've hidden. Add: look people up by name or username, Invite to send your link or share your song Story, Connect contacts (in the app), who added you, and People you may know: people from your contacts, marked “From contacts” with the name you saved them under, then friends of your friends. Contacts who aren't here yet are listed below to invite. Only scrambled fingerprints of your contacts' numbers and emails are sent, and nothing is kept. A number on the My Globe tab means someone added you or added you back, and you also get a notification when someone adds you (tap it to land on Add). Tap any section's header (Posted today, Hidden, Added you, People you may know, Invite from contacts) to fold it up; it stays how you left it." },
      {
        icon: <Round><GlobePlusIcon size={20} /></Round>,
        name: "Add to my globe",
        text: "The globe with a plus at the top right of someone's globe, across from Recenter. Puts their songs on your globe; it turns into a tick once they're on it. Tap the tick to take them back off your globe (tap the plus again to put them back). When they add you back, you're mutual friends.",
      },
      { icon: <span className="flex h-10 w-10 items-center justify-center text-card-ink"><CrownIcon on size={34} stroke={1.4} /></span>, name: "Your TopTrack", text: "Once you've posted, tap the crown, the fourth button under a friend's song, to crown it your TopTrack today. Before you've posted, the crown is there too, and a tap says to post your TopTrack first, with a button to do it. The crown lands on their cover with confetti. One crown a day, never your own, and you can move it until midnight. Each crown is a point for them. Only they can see who crowned their songs, on My Globe." },
      { icon: <span className="flex h-10 w-10 items-center justify-center"><GoldCrown width={30} /></span>, name: "Crowns on your song", text: "On your own song, the crown in its button row shows how many friends have crowned it so far today, live, with the count beside it. The same count sits on your TopTrack today tile, under your globe and at the bottom of the daily Globe. Tap it to see who crowned you and when. Only you see it; the points land on the Leaderboard and your globe the next morning." },
      { icon: <span className="flex h-10 w-10 items-center justify-center"><StreakFlame size={24} /></span>, name: "Streaks", text: "Post a song every day and your streak grows: it's the flame on the sticker beside your name, in Leaderboard > Streaks, and on the Streak card in Taste on My Globe. Every 7 days in a row earns a streak saver (you hold up to 2); miss a day and a saver keeps your streak alive. Reach 7, 30, 100 and 365 days for the week, month, 100-day and year badges. Whoever's on the longest streak on a globe (3 days or more) wears a gold flame pin in the bottom-left corner of their tile. On a streak of a week or more, the 9 PM reminder tells you how long it is." },
      { icon: <span className="flex h-10 w-10 items-center justify-center"><DunceCap width={22} stroke={1.4} /></span>, name: "Dunce cap", text: "Post a song you've already posted on an earlier day and your tile wears a paper dunce cap for the day, with red REPEAT tape crossed over it. The cap's on your picture on the Leaderboard too. A repeat can't be crowned. Friends get an lol button instead, and every lol puts a laughing face on your tile. Your redo takes it off if you swap the song." },
      { icon: <span className="flex h-10 w-10 items-center justify-center text-card-ink"><LolIcon on size={34} stroke={1.4} /></span>, name: "lol", text: "Where the crown would be, under a friend's repeat. Tap it to laugh at them; tap again to take it back. Your laughing face pops onto their tile. It doesn't show who laughed." },
      { icon: <span className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-card-ink bg-[#ffc94a] text-card-ink"><CrownIcon on size={26} stroke={1.6} /></span>, name: "Crown reminder", text: "Once you've posted, until you've crowned a song, a crown circle sits just above recenter on the globe's curve with a red \"!\" in its own little white circle bouncing on top. Tap it, or the 7 PM notification, and a square grows out of the crown into the middle of the screen asking who had the best track, and reminding you that you only get one crown a day; tap outside it or the X to put it back. Once you've crowned, the circle goes away. Before you've posted, the crown circle is there without the \"!\", and tapping it (or Give it on the Leaderboard) says you need to post your TopTrack before you can crown, with a Post your song button. The Leaderboard says up top whether you still have a crown to give." },
      { icon: <Tab right><CrownIcon on={false} size={15} stroke={1.8} /></Tab>, name: "Leaderboard", text: "The tab on the right with the crown. Everyone on your globe by points this month, most first. Switch it to All time to rank everyone by every crown they've ever won, or to Streaks to rank everyone by days in a row posting, with their best ever under the name. On the Globe, this month's #1 wears a gold border round their tile, and the All time #1 wears the gold crown on top; lead both and you wear both. Each morning it adds the day before's crowns. The leaders wear the same emblems here: a gold ring round the month's #1, the gold crown over the All time #1, and the flame pin beside the longest streak. Tap the ? next to the title for how it all works. The line up top says if you still have today's crown to give." },
      { icon: <Tab><ChatIcon size={15} /></Tab>, name: "Chat", text: "On the left, under TopTracks. Globe chat is with your mutual friends and starts fresh every midnight, like the songs. Messages are one to one." },
      {
        icon: <span className="flex h-10 w-10 items-center justify-center"><span className="rounded-full px-1.5 py-1 text-[9px] font-semibold" style={glass(false)}>Message</span></span>,
        name: "Message",
        text: "On a mutual friend's globe, talk one on one. Those messages stay, under Messages in the chat.",
      },
    ],
  },
  {
    tab: "My Globe",
    title: "My Globe",
    rows: [
      { icon: <Tab><TabIcon name="globe" /></Tab>, name: "My Globe", text: "The red tab on the left, under Chat. The daily Globe swipes off to the right and your own globe swipes in from the left, its tiles the people on it, and the tabs turn into TopTracks, Taste and Friends. Tap a picture to open their globe, and the arrow at the top to come back to yours. Press and hold a picture on a globe to see it big with their name and bio; let go and it goes back. On their globe, tap their picture next to their name to see it big too. The paper sticker beside a name shows their all-time place on your Leaderboard (#2), every crown they've won and their streak (the flame: days in a row with a song). Tap it for what each number means, and from there see their crowned songs (on yours, who crowned you). A number on the tab means someone added you." },
      { icon: <Tab><TabIcon name="songs" /></Tab>, name: "TopTracks, Taste, Friends", text: "The tabs on the left of My Globe. TopTracks is the songs you crowned, your own songs and the songs you saved, each bundled by month; tap a month to fold it open or shut. The search box at the top looks through all of them at once (song, artist, album, caption or a friend's name), and each result says whether it's your song, one you crowned or one you saved. On a friend's globe it's their TopTracks, laid out the same: their songs that got crowned and all their songs (what they crowned and saved stays private). Taste is your Taste Overview with your top genre, decade and artists; tap your crowns there to see who crowned your songs. Friends has two tabs: Friends (everyone on your globe, with a search box to find one by name, @username or today's song) and Add (look up new people, your contacts and who you may know). Tap a tab to pull it out, scroll through it, and tap it again or swipe it left to put it away." },
      { icon: <Tab><TabIcon name="globe" /></Tab>, name: "Daily Globe", text: "The red tab on the right of My Globe, straight across from My Globe. Swipes the daily Globe back in from the right." },
      { icon: <Round><RecenterIcon /></Round>, name: "Recenter", text: "The round button at the globe's lower right on My Globe. Stands the globe back upright." },
      { icon: <Tile />, name: "TopTrack today", text: "Under every globe, yours or anyone's: the song they picked today. Tap it to open the card, and swipe it up or down to put it back. A handy way to explore people's picks before adding them. On your own, the line under the artist counts your saves, likes, notes and crowns so far today." },
      { icon: <Round><RedoArrows /></Round>, name: "One redo a day", text: "Changed your mind? Open your song and tap the arrows on its cover. It gets sucked away and you pick another, once a day." },
      { icon: <Round><CalendarIcon /></Round>, name: "Your archive", text: "At midnight your song moves into your TopTracks on My Globe, sorted into a playlist for each month." },
      { icon: <Half><CoreIcon on /></Half>, name: "Saved", text: "Songs you saved from friends, kept on your Globe under TopTracks > Saved." },
      { icon: <Round><PersonIcon /></Round>, name: "Your picture", text: "Tap your picture on My Globe to add or change it." },
      { icon: <Round><GearIcon /></Round>, name: "My profile", text: "The tab on the top right of My Globe, across from TopTracks. It slides out like the other tabs: Log out is right at the top, then your name and username, your phone number (so friends find you from their contacts), which notifications you get, people you've blocked, and deleting your account. Swipe it back to the right to put it away." },
    ],
  },
];

export type KeyTab = "welcome" | "key";

export function Key({ start = "key", onClose, onApp }: { start?: KeyTab; onClose(): void; onApp?(): void }) {
  const [tab, setTab] = useState<KeyTab>(start);
  const [page, setPage] = useState(0);
  const p = PAGES[page];
  return (
    <div className="fixed inset-0 z-[600] flex items-center justify-center px-4">
      <button type="button" aria-label="Close" onClick={onClose} className="absolute inset-0 cursor-default bg-[#0D2A3F]/30" />
      <div
        role="dialog"
        aria-label={tab === "welcome" ? "Welcome to TopTrack" : "Key: what every button does"}
        className="rise-in relative flex max-h-[min(720px,88dvh)] w-full max-w-[400px] flex-col rounded-[28px] border border-white/60 bg-white/[0.95] text-card-ink backdrop-blur-none"
        style={{ boxShadow: "0 30px 80px -30px rgba(13,42,63,0.55)" }}
      >
        <div className="flex items-center px-5 pb-1 pt-4">
          {/* Welcome and Key: two tabs drawn like the Key's own page tabs, a size up */}
          <div role="tablist" aria-label="Welcome or Key" className="grid grid-cols-2 gap-1 rounded-full p-1" style={{ background: "rgba(13,42,63,0.06)" }}>
            {(["welcome", "key"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className={`flex h-9 items-center justify-center gap-1.5 rounded-full px-4 text-[14px] font-semibold transition-colors ${tab === t ? "bg-white shadow-[0_4px_14px_-6px_rgba(13,42,63,0.35)]" : "text-muted"}`}
              >
                {t === "welcome" ? <WaveIcon /> : <KeyIcon size={15} />}
                {t === "welcome" ? "Welcome" : "Key"}
              </button>
            ))}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-2 ml-auto flex h-11 w-11 items-center justify-center">
            <CloseIcon size={20} />
          </button>
        </div>
        {tab === "welcome" ? (
          <Guide onDone={onClose} onKey={() => setTab("key")} onApp={onApp} />
        ) : (
          <>
            <div className="px-6 pb-3 pt-2">
              <h2 className="display text-[26px] leading-tight">Key</h2>
              <p className="text-[13px] text-muted">What every button does</p>
            </div>
            <div role="tablist" className="mx-5 grid grid-cols-4 gap-1 rounded-full p-1" style={{ background: "rgba(13,42,63,0.06)" }}>
              {PAGES.map((x, i) => (
                <button
                  key={x.tab}
                  type="button"
                  role="tab"
                  aria-selected={i === page}
                  onClick={() => setPage(i)}
                  className={`h-8 rounded-full text-[13px] font-semibold transition-colors ${i === page ? "bg-white shadow-[0_4px_14px_-6px_rgba(13,42,63,0.35)]" : "text-muted"}`}
                >
                  {x.tab}
                </button>
              ))}
            </div>
            <div key={page} role="tabpanel" aria-label={p.title} className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pt-3">
              <ul className="flex flex-col">
                {p.rows.map((r) => (
                  <li key={r.name} className="flex items-start gap-3.5 border-b border-[#0D2A3F]/[0.07] py-2.5 last:border-0">
                    <span className="flex w-11 flex-none justify-center">{r.icon}</span>
                    <span className="min-w-0 pt-0.5">
                      <span className="block text-[14px] font-semibold leading-snug">{r.name}</span>
                      <span className="block text-[13px] leading-snug text-muted">{r.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// The key itself, as on the button.
const KeyIcon = ({ size = 17 }: { size?: number }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="8" cy="15.5" r="4.5" />
    <path d="M11.3 12.2 20 3.5M16.5 7l2.5 2.5M14 9.5l2 2" />
  </svg>
);
// A little wave hello: three music-note arcs.
const WaveIcon = () => (
  <svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 18V6l10-2v12" />
    <circle cx="6.5" cy="18" r="2.5" />
    <circle cx="16.5" cy="16" r="2.5" />
  </svg>
);

// The little key at the top left that opens it, the ?'s twin.
type KeyProps = { dark: boolean; onClick(): void; buttonRef: (el: HTMLButtonElement | null) => void };
export function KeyButton({ dark, onClick, buttonRef }: KeyProps) {
  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      aria-label="Key: what every button does"
      className="absolute left-3 top-[max(14px,env(safe-area-inset-top))] z-[430] flex h-8 w-8 items-center justify-center rounded-full"
      style={glass(dark)}
    >
      <KeyIcon />
    </button>
  );
}
