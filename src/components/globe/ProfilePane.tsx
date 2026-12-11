"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { loadSettings, signOut, unblockUser, type MySettings } from "@/app/actions";
import { ProfileForm } from "@/app/welcome/ProfileForm";
import { FindMe } from "@/app/settings/FindMe";
import { PushSwitches } from "@/app/settings/PushSwitches";
import { DeleteAccount } from "@/app/settings/DeleteAccount";
import { LegalLinks } from "@/components/Legal";

// My profile, in the panel that slides out from the right of My Globe.
// Log out sits at the very top, where nobody has to hunt for it. Everything
// else is a short list of rows; tap one and it opens in place.
type Row = "name" | "phone" | "push" | "blocked" | "delete";

export function ProfilePane() {
  const router = useRouter();
  const [me, setMe] = useState<MySettings | null | undefined>(undefined);
  const [open, setOpen] = useState<Row | null>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    let on = true;
    loadSettings()
      .then((s) => on && setMe(s))
      .catch(() => on && setMe(null));
    return () => {
      on = false;
    };
  }, []);
  const toggle = (r: Row) => setOpen((o) => (o === r ? null : r));

  if (me === undefined) return <p className="px-1 text-sm text-card-muted">Loading…</p>;
  if (me === null)
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm">Couldn&apos;t load your profile. Check your connection and try again.</p>
        <LogOut leaving={leaving} onLeave={() => setLeaving(true)} />
      </div>
    );

  const p = me.profile;
  return (
    <div className="flex flex-col gap-5">
      {/* who's signed in, and the way out */}
      <div className="flex flex-col gap-3 rounded-[22px] border border-line bg-white p-4">
        <div className="flex flex-col">
          <span className="text-xs text-card-muted">Logged in as</span>
          <span className="truncate text-sm font-semibold">{me.email ?? `@${p.username}`}</span>
        </div>
        <LogOut leaving={leaving} onLeave={() => setLeaving(true)} />
      </div>

      {me.admin && (
        <a href="/admin" className="flex items-center gap-3 rounded-[22px] bg-card-ink px-4 py-3.5 text-white">
          <span className="flex flex-1 flex-col">
            <span className="text-sm font-semibold">Admin dashboard</span>
            <span className="text-xs opacity-70">Stats and reports. Only you see this.</span>
          </span>
          {me.admin.reports > 0 && (
            <span className="rounded-full bg-accent px-2.5 py-1 text-xs font-semibold">
              {me.admin.reports} report{me.admin.reports > 1 ? "s" : ""}
            </span>
          )}
          <span aria-hidden className="text-lg">
            ›
          </span>
        </a>
      )}

      <div className="flex flex-col overflow-hidden rounded-[22px] border border-line bg-white">
        <Item icon={<NameIcon />} title="Name and username" sub={`${p.display_name} · @${p.username}`} open={open === "name"} onTap={() => toggle("name")}>
          <ProfileForm submitLabel="Save" initial={p} stay onSaved={() => router.refresh()} />
        </Item>
        <Item
          icon={<PhoneIcon />}
          title="Phone number"
          sub={me.findMe.phoneHint ? `Ends in ${me.findMe.phoneHint}` : "So friends find you in their contacts"}
          open={open === "phone"}
          onTap={() => toggle("phone")}
        >
          <FindMe initial={me.findMe} />
        </Item>
        <Item
          icon={<BellIcon />}
          title="Notifications"
          sub="Pick which ones you get"
          open={open === "push"}
          onTap={() => toggle("push")}
        >
          <PushSwitches initial={me.pushOff} />
        </Item>
        {me.blocked.length > 0 && (
          <Item
            icon={<BlockIcon />}
            title="Blocked people"
            sub={`${me.blocked.length} blocked`}
            open={open === "blocked"}
            onTap={() => toggle("blocked")}
          >
            <div className="flex flex-col gap-1">
              {me.blocked.map((b) => (
                <div key={b.id} className="flex h-11 items-center gap-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{b.display_name}</span>
                    <span className="truncate text-xs text-card-muted">@{b.username}</span>
                  </span>
                  <button
                    type="button"
                    className="text-xs font-semibold text-accent-deep"
                    onClick={async () => {
                      await unblockUser(b.id);
                      setMe((m) => (m ? { ...m, blocked: m.blocked.filter((x) => x.id !== b.id) } : m));
                    }}
                  >
                    Unblock
                  </button>
                </div>
              ))}
            </div>
          </Item>
        )}
        <Item icon={<TrashIcon />} title="Delete account" sub="Erase everything for good" open={open === "delete"} onTap={() => toggle("delete")} danger>
          <DeleteAccount username={p.username} />
        </Item>
      </div>

      <LegalLinks />
    </div>
  );
}

function LogOut({ leaving, onLeave }: { leaving: boolean; onLeave(): void }) {
  return (
    <form action={signOut} onSubmit={onLeave}>
      <button
        disabled={leaving}
        className="flex h-12 w-full items-center justify-center gap-2 rounded-full border-2 border-card-ink text-[15px] font-semibold text-card-ink active:bg-card-ink/5 disabled:opacity-50"
      >
        <DoorIcon />
        {leaving ? "Logging out…" : "Log out"}
      </button>
    </form>
  );
}

function Item({
  icon,
  title,
  sub,
  open,
  onTap,
  danger = false,
  children,
}: {
  icon: ReactNode;
  title: string;
  sub: string;
  open: boolean;
  onTap(): void;
  danger?: boolean;
  children: ReactNode;
}) {
  // opening a row brings it up into view, so what opened isn't below the fold
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) box.current?.scrollIntoView({ block: "start", behavior: "smooth" });
  }, [open]);
  return (
    <div ref={box} className="scroll-mt-2 border-b border-line last:border-b-0">
      <button type="button" onClick={onTap} aria-expanded={open} className="flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left">
        <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-full ${danger ? "bg-accent/10 text-accent-deep" : "bg-card-ink/[0.06]"}`}>
          {icon}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className={`text-[15px] font-semibold ${danger ? "text-accent-deep" : ""}`}>{title}</span>
          <span className="truncate text-xs text-card-muted">{sub}</span>
        </span>
        <svg
          aria-hidden
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          className={`flex-none text-card-muted transition-transform ${open ? "rotate-90" : ""}`}
        >
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      {open && <div className="px-4 pb-5 pt-1">{children}</div>}
    </div>
  );
}

const ico = { "aria-hidden": true, width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const NameIcon = () => (
  <svg {...ico}>
    <circle cx="12" cy="8" r="4" />
    <path d="M4.5 20.5c1-4 4-6 7.5-6s6.5 2 7.5 6" />
  </svg>
);
const PhoneIcon = () => (
  <svg {...ico}>
    <rect x="7" y="2.5" width="10" height="19" rx="2.5" />
    <path d="M11 18.5h2" />
  </svg>
);
const BellIcon = () => (
  <svg {...ico}>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
    <path d="M10 20.5a2 2 0 0 0 4 0" />
  </svg>
);
const BlockIcon = () => (
  <svg {...ico}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M6 6l12 12" />
  </svg>
);
const TrashIcon = () => (
  <svg {...ico}>
    <path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13" />
  </svg>
);
const DoorIcon = () => (
  <svg {...ico}>
    <path d="M14 4.5H6.5v15H14" />
    <path d="M11 12h9.5M17.5 9l3 3-3 3" />
  </svg>
);
