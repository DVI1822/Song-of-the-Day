import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createClient } from "@supabase/supabase-js";
import { ImageResponse } from "next/og";
import { isConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/env";

// The preview cards a messaging app (iMessage, WhatsApp, ...) shows for a
// TopTrack link: a big square (a song cover, or the app icon), a headline,
// and "Free on the App Store" so the preview itself says where to get it.

export const ogSize = { width: 1200, height: 630 };

let icon: Promise<string | null> | null = null;
const appIcon = () =>
  (icon ??= readFile(join(process.cwd(), "public", "icon-512.png"))
    .then((b) => `data:image/png;base64,${b.toString("base64")}`)
    .catch(() => null));

// someone's name and their latest song cover, by username
export async function person(username: string) {
  if (!isConfigured) return null;
  const supabase = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false } });
  const { data: p } = await supabase
    .from("profiles")
    .select("id, display_name")
    .eq("username", username.toLowerCase())
    .maybeSingle();
  if (!p) return null;
  const { data: post } = await supabase
    .from("posts")
    .select("artwork_url")
    .eq("user_id", p.id)
    .order("day", { ascending: false })
    .limit(1)
    .maybeSingle();
  return { name: p.display_name as string, cover: (post?.artwork_url as string | null) ?? null };
}

export async function ogCard({ cover, headline, line }: { cover?: string | null; headline: string; line: string }) {
  const src = cover ?? (await appIcon());
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        gap: 64,
        padding: "0 90px",
        background: "linear-gradient(180deg, #BFE2F5 0%, #E4F3FB 60%, #FFFFFF 100%)",
        color: "#0D2A3F",
        fontFamily: "sans-serif",
      }}
    >
      <div
        style={{
          width: 360,
          height: 360,
          flex: "none",
          display: "flex",
          borderRadius: 80,
          overflow: "hidden",
          boxShadow: "0 30px 60px -30px rgba(13,42,63,0.55)",
          background: "#173C47",
        }}
      >
        {src && <img src={src} alt="" width={360} height={360} style={{ objectFit: "cover" }} />}
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 20, flex: 1 }}>
        <div style={{ fontSize: 30, color: "#6A818C", fontWeight: 600 }}>TopTrack</div>
        <div style={{ fontSize: 64, fontWeight: 700, lineHeight: 1.08 }}>{headline}</div>
        <div style={{ fontSize: 28, color: "#D7262B", fontWeight: 600 }}>{line}</div>
        <div
          style={{
            display: "flex",
            alignSelf: "flex-start",
            marginTop: 8,
            padding: "14px 28px",
            borderRadius: 999,
            background: "#0D2A3F",
            color: "#FFFFFF",
            fontSize: 26,
            fontWeight: 600,
          }}
        >
          Free on the App Store
        </div>
      </div>
    </div>,
    ogSize,
  );
}
