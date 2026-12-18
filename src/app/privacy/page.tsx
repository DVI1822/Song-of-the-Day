import type { Metadata } from "next";
import { LegalPage } from "@/components/Legal";

export const metadata: Metadata = { title: "Privacy · TopTrack" };

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy policy" updated="December 18, 2026">
      <p>
        TopTrack is a small site and iPhone app for sharing one song a day with friends. This page says what it keeps
        about you, why, and how to get rid of it. It covers the website (www.mytoptrack.io) and the TopTrack app, which
        are the same service.
      </p>

      <h2>What we keep</h2>
      <ul>
        <li>Your email address, so you can sign in.</li>
        <li>
          Your phone number, only if you add one so friends can find you. We keep a one-way fingerprint of it and its
          last two digits, not the number itself.
        </li>
        <li>
          Your name, username, timezone and profile picture if you add one. The timezone decides when your day ends at
          midnight.
        </li>
        <li>
          Your songs: the link you paste, the song&apos;s title, artist and cover (looked up from public music pages), and
          any caption or photo you add. Photos are deleted when your day ends; the song and caption stay on your profile.
        </li>
        <li>
          The town or city a song was posted from (like &ldquo;Austin, TX&rdquo;), worked out roughly from your internet
          connection, never your exact location. It shows on the song&apos;s card.
        </li>
        <li>Likes, notes, your daily TopTrack pick, and the messages you send in chat.</li>
        <li>Who you follow and who follows you, and anyone you block.</li>
        <li>Reports you send about a song or a person, which only the site&apos;s team can read.</li>
      </ul>

      <h2>Music</h2>
      <p>
        Songs play as 30-second samples, and whole songs open in your own music app. TopTrack doesn&apos;t connect to your
        Spotify or any other music account, and doesn&apos;t read your playlists, library or listening history.
        Album covers, samples and song search come straight from Apple (iTunes), Spotify and Deezer, so your phone or
        browser connects to them, and like any website they see its internet (IP) address when it does. If a sample
        plays through Spotify&apos;s own player, Spotify&apos;s privacy policy applies to that player. We don&apos;t
        send them your name, email or anything else about you.
      </p>

      <h2>Your contacts</h2>
      <p>
        If you connect your contacts in the app, TopTrack reads them on your phone and turns each email address and
        phone number into a one-way fingerprint before anything leaves the phone. Only those fingerprints are sent, to
        see which belong to people already on TopTrack, and they&apos;re thrown away straight after. We never store
        your contacts, their names or their numbers, and never message them. Inviting someone opens your own Messages
        or Mail with a link, and you choose whether to send it. You can turn contacts off any time in your
        phone&apos;s Settings. If you don&apos;t want friends to find you from their contacts, turn off{" "}
        <strong>Friends can find me from their contacts</strong> in Settings.
      </p>

      <h2>Weather</h2>
      <p>
        The Globe shows the weather where you are. To find it, we use your device&apos;s location if you&apos;ve allowed it,
        or else a rough location from your internet connection. It&apos;s rounded to about 10 km and sent to Open-Meteo
        (weather) and OpenStreetMap (what kind of place it is, for the scene behind the Globe). Your device&apos;s location
        is kept only on your device; we never store it.
      </p>

      <h2>Notifications</h2>
      <p>
        If you turn notifications on, we keep an address for your browser or phone (on the iPhone app, the device token
        Apple gives it) so we can tell you when friends post, when someone likes your song, leaves a note or crowns it, and remind
        you at noon and 9 PM if you haven&apos;t posted, and at 7 PM if you haven&apos;t crowned a song yet. It&apos;s used for nothing else, and it&apos;s deleted when you
        turn notifications off or delete your account. You can turn them off any time in your phone&apos;s Settings.
      </p>

      <h2>Taste overview</h2>
      <p>
        My Globe can show a short overview of your taste. To write it, the titles, artists and dates of your picks
        (never your name or anything else about you) are sent to Anthropic&apos;s Claude.
      </p>

      <h2>Who sees what</h2>
      <p>
        TopTrack is public: your name, username, picture, songs, captions and photos can be seen by anyone with your
        profile link, and they show on the globes of people who add you. Chat messages are seen by the people on your
        globe, or only by the person you message. We don&apos;t sell or share your information with
        anyone, and there are no ads or trackers, in the app or on the site. The site runs on Supabase (accounts and
        data) and Vercel (hosting), which store it on our behalf, and sign-in emails go out through Resend.
      </p>

      <h2>Deleting your data</h2>
      <p>
        You can delete a post on the day you share it. To delete your whole account and everything in it (songs,
        photos, likes, notes, messages, follows and blocks), open My Globe, open My profile, then{" "}
        <strong>Delete my account</strong>. It&apos;s
        erased right away and can&apos;t be undone. This works the same in the app.
      </p>

      <h2>Contact</h2>
      <p>
        Questions about your data, or anything else: email{" "}
        <a href="mailto:hello@mytoptrack.io">hello@mytoptrack.io</a>.
      </p>
    </LegalPage>
  );
}
