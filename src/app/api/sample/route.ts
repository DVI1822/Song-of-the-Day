import { type NextRequest } from "next/server";
import { createClient as createAdmin } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";
import { supabaseUrl } from "@/lib/supabase/env";
import { findSample } from "@/lib/songs";

// A 30-second sample for a post that was shared without one (iTunes didn't
// find it at the time). The card asks for it as it opens, so one tap on its
// play button can start the sample. A lasting (iTunes) link is saved with the
// post, so the next listener, and Play on the Globe, get it straight away.
export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("post") ?? "";
  if (!/^[0-9a-f-]{36}$/i.test(id)) return Response.json({ url: null }, { status: 400 });

  // read as the listener, so only posts they're allowed to see
  const supabase = await createClient();
  const { data: post } = await supabase
    .from("posts")
    .select("id, title, artist, preview_url")
    .eq("id", id)
    .maybeSingle<{ id: string; title: string; artist: string; preview_url: string | null }>();
  if (!post) return Response.json({ url: null }, { status: 404 });
  // ?audio=1 sends the player straight to the sound, so a tap can start it
  // before the card has heard back
  const audio = request.nextUrl.searchParams.has("audio");
  const answer = (url: string | null, maxAge: number) =>
    audio
      ? url
        ? new Response(null, { status: 302, headers: { location: url, "cache-control": `private, max-age=${maxAge}` } })
        : new Response(null, { status: 404 })
      : Response.json({ url }, { headers: { "cache-control": `private, max-age=${maxAge}` } });
  if (post.preview_url) return answer(post.preview_url, 86400);

  const found = await findSample(post.title, post.artist);
  if (found?.keep) {
    const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (key) {
      const db = createAdmin(supabaseUrl, key, { auth: { persistSession: false } });
      await db.from("posts").update({ preview_url: found.url }).eq("id", post.id).is("preview_url", null);
    }
  }
  // Deezer links expire, so those (and misses) are only kept a short while
  return answer(found?.url ?? null, found?.keep ? 86400 : 600);
}
