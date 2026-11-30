import { Suspense } from "react";
import { after, connection } from "next/server";
import { redirect } from "next/navigation";
import { GlobeApp } from "@/components/globe/GlobeApp";
import { Shell } from "@/components/Shell";
import { getGlobe, getSession, sweepPhotos } from "@/lib/data";
import { isConfigured } from "@/lib/supabase/env";
import { needsFullName } from "@/lib/types";
import { Landing } from "./Landing";

// The page streams: the opening paper (components/Launch.tsx, in the
// layout) goes out at once while your globe is looked up, so it's on screen,
// and the app's code downloading, instead of a blank wait for the database.
export default function Home() {
  return (
    <Suspense fallback={<Opening />}>
      <HomePage />
    </Suspense>
  );
}

// plain paper until the page is in; the opening animation waits on it
function Opening() {
  return <div data-launch-wait className="fixed inset-0" style={{ background: "#fffdf6" }} />;
}

async function HomePage() {
  await connection();
  if (!isConfigured) return <NotConfigured />;

  const { supabase, userId, profile } = await getSession();
  if (!userId) return <Landing />;
  if (!profile || needsFullName(profile)) redirect("/welcome");

  // clearing out old photos is housekeeping: it carries on after the page
  // has gone out instead of holding it up
  after(sweepPhotos(supabase, profile).catch(() => {}));
  const { friends, myPost, mySongs, redoUsed, addedMe, activity } = await getGlobe(profile);
  return (
    <GlobeApp
      me={profile}
      myPost={myPost}
      friends={friends}
      mySongs={mySongs}
      redoUsed={redoUsed}
      addedMe={addedMe}
      activity={activity}
    />
  );
}

function NotConfigured() {
  return (
    <Shell>
      <div className="flex flex-1 flex-col justify-center gap-4">
        <h1 className="display text-3xl">Almost there</h1>
        <p className="text-muted">
          The app isn&apos;t connected to Supabase yet. Follow the steps in <code>SETUP.md</code> to add your
          Supabase URL and key, then reload this page.
        </p>
      </div>
    </Shell>
  );
}
