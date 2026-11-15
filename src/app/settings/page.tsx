import { signOut, unblockUser } from "@/app/actions";
import { ProfileForm } from "@/app/welcome/ProfileForm";
import { LegalLinks } from "@/components/Legal";
import { Card, Shell, ghostButtonClass } from "@/components/Shell";
import { requireProfile } from "@/lib/data";
import { countOpenReports, isAdminEmail } from "@/lib/admin";
import { DeleteAccount } from "./DeleteAccount";
import { FindMe } from "./FindMe";
import { PushSwitches } from "./PushSwitches";
import type { PushKind } from "@/app/actions";
import { ScenePicker } from "./ScenePicker";

export default async function SettingsPage() {
  const { supabase, profile } = await requireProfile();
  const [{ data: blocks }, { data: keys }, { data: prefs }] = await Promise.all([
    supabase.rpc("my_blocks"),
    supabase.from("contact_keys").select("phone_hint, findable").eq("user_id", profile.id).maybeSingle(),
    // missing until the push_prefs SQL is run: everything on
    supabase.from("push_prefs").select("off").eq("user_id", profile.id).maybeSingle(),
  ]);
  const { data: claims } = await supabase.auth.getClaims();
  const isAdmin = isAdminEmail(claims?.claims?.email);
  const openReports = isAdmin ? await countOpenReports() : 0;
  const blocked = (blocks ?? []) as { id: string; username: string; display_name: string }[];

  return (
    <Shell back={{ href: "/", label: "Globe" }}>
      {isAdmin && (
        <a
          href="/admin"
          className="mb-8 flex items-center gap-3 rounded-2xl bg-card-ink px-4 py-3.5 text-white"
        >
          <span className="flex flex-1 flex-col">
            <span className="text-sm font-semibold">Admin dashboard</span>
            <span className="text-xs opacity-70">Stats and reports. Only you see this.</span>
          </span>
          {openReports > 0 && (
            <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold">
              {openReports} report{openReports > 1 ? "s" : ""}
            </span>
          )}
          <span aria-hidden className="text-lg">›</span>
        </a>
      )}
      <h1 className="display mb-6 text-3xl">Your profile</h1>
      <Card>
        <ProfileForm submitLabel="Save" initial={profile} />
      </Card>
      <p className="mt-3 text-xs text-muted">
        Saving also updates your timezone to this device&apos;s, which decides when your midnight is.
      </p>

      <h2 className="display mb-3 mt-10 text-xl">Finding you</h2>
      <Card>
        <FindMe initial={{ phoneHint: keys?.phone_hint ?? null, findable: keys?.findable ?? true }} />
      </Card>

      <h2 className="display mb-3 mt-10 text-xl">Notifications</h2>
      <Card>
        <PushSwitches initial={((prefs?.off as PushKind[] | undefined) ?? [])} />
      </Card>

      <h2 className="display mb-3 mt-10 text-xl">Your scene</h2>
      <Card>
        <ScenePicker />
      </Card>

      {blocked.length > 0 && (
        <>
          <h2 className="display mb-3 mt-10 text-xl">Blocked</h2>
          <Card className="flex flex-col gap-1">
            {blocked.map((b) => (
              <form key={b.id} action={unblockUser.bind(null, b.id)} className="flex h-11 items-center gap-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{b.display_name}</span>
                  <span className="truncate text-xs text-card-muted">@{b.username}</span>
                </span>
                <button className="text-xs font-semibold text-accent-deep">Unblock</button>
              </form>
            ))}
          </Card>
        </>
      )}

      <h2 className="display mb-3 mt-10 text-xl">Account</h2>
      <form action={signOut}>
        <button className={ghostButtonClass}>Sign out</button>
      </form>
      <Card className="mt-4">
        <DeleteAccount username={profile.username} />
      </Card>
      <LegalLinks className="mt-10" />
    </Shell>
  );
}
