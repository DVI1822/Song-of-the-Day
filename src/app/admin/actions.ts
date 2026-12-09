"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { handleReport, isAdminEmail, removeReportedPost } from "@/lib/admin";

async function mustBeAdmin() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!isAdminEmail(data?.claims?.email)) throw new Error("Not allowed");
}

export async function markHandled(id: string) {
  await mustBeAdmin();
  const r = await handleReport(id);
  revalidatePath("/admin");
  return r;
}

export async function takeDownSong(postId: string) {
  await mustBeAdmin();
  const r = await removeReportedPost(postId);
  revalidatePath("/admin");
  return r;
}
