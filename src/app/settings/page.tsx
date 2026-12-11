import { Shell } from "@/components/Shell";
import { ProfilePane } from "@/components/globe/ProfilePane";
import { requireProfile } from "@/lib/data";

// The same My profile that slides out of My Globe, as a page for old links.
export default async function SettingsPage() {
  await requireProfile();
  return (
    <Shell back={{ href: "/", label: "Globe" }}>
      <h1 className="display mb-6 text-3xl">My profile</h1>
      <ProfilePane />
    </Shell>
  );
}
