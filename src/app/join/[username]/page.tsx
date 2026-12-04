import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { inApp, onAndroid, onIos } from "@/lib/appStore";
import { todayIn } from "@/lib/day";
import { createClient } from "@/lib/supabase/server";
import type { Post, Profile } from "@/lib/types";
import { JoinView } from "./JoinView";

async function inviter(username: string) {
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("username", username.toLowerCase())
    .maybeSingle<Profile>();
  if (!profile) return null;
  const { data: posts } = await supabase
    .from("posts")
    .select("*")
    .eq("user_id", profile.id)
    .order("day", { ascending: false })
    .limit(7);
  return { supabase, profile, posts: (posts ?? []) as Post[] };
}

export async function generateMetadata({ params }: PageProps<"/join/[username]">) {
  const { username } = await params;
  const page = await inviter(username);
  const name = page?.profile.display_name ?? `@${username}`;
  // iMessage shows the title under the picture (not the description)
  const title = `Join ${name.split(" ")[0]} on TopTrack`;
  const description = `${name} saved you a spot on their globe. Pick your top track of the day. Free on the App Store.`;
  return { title, description, openGraph: { title, description }, twitter: { card: "summary_large_image" } };
}

export default async function JoinPage({ params, searchParams }: PageProps<"/join/[username]">) {
  const { username } = await params;
  const web = "web" in (await searchParams);
  const page = await inviter(username);
  if (!page) notFound();
  const { supabase, profile, posts } = page;
  const today = posts.find((p) => p.day === todayIn(profile.timezone)) ?? null;

  const { data } = await supabase.auth.getClaims();
  const me = data?.claims?.sub ?? null;
  const mine = me === profile.id;
  const { data: already } =
    me && !mine
      ? await supabase
          .from("follows")
          .select("follower_id")
          .eq("follower_id", me)
          .eq("following_id", profile.id)
          .maybeSingle()
      : { data: null };

  // An iPhone that isn't signed in here goes straight to the App Store (by
  // way of /go, which keeps who invited them). With the app installed, a
  // Universal Link opens the app instead and never reaches this page.
  // ?web stays on the web page. Link previews (iMessage's fetcher isn't an
  // iPhone browser) still read this page's card.
  const ua = (await headers()).get("user-agent");
  if (!me && !web && onIos(ua)) redirect(`/join/${profile.username}/go?store`);
  const store = onAndroid(ua) || inApp(ua) ? "none" : "also";

  return (
    <JoinView profile={profile} posts={posts} today={today} me={me} mine={mine} already={Boolean(already)} store={store} />
  );
}
