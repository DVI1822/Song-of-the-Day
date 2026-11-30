"use client";

import { Capacitor } from "@capacitor/core";
import { Contacts } from "@capacitor-community/contacts";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { ContactMatch, FindMe } from "@/app/actions";
import { emailKey, fingerprint, phoneKey } from "@/lib/contactKey";
import { initials } from "@/lib/day";
import { inviteUrl } from "@/lib/invite";
import type { Friend, Profile } from "@/lib/types";
import type { GlobeApi } from "./api";

// Find friends from your contacts. In the iPhone app (a build with the
// Contacts plugin) it reads the address book once you allow it; in Chrome on
// Android it uses the browser's contact picker. Everywhere else (Safari,
// desktop, older app builds) it doesn't show, and the Invite button is the way.
//
// Every email and number is turned into a fingerprint on the phone
// (lib/contactKey.ts) and only those are sent. What comes back is who's
// here, which is shown with the name you saved them under. Nothing about
// your contacts is stored anywhere; the list lives only in this screen.

type Person = { name: string; email?: string; tel?: string; keys: string[] };
type Found = { people: Person[]; matches: ContactMatch[]; at: number };

type PickerApi = {
  select(props: string[], opts: { multiple: boolean }): Promise<{ name?: string[]; email?: string[]; tel?: string[] }[]>;
};
const picker = () =>
  typeof navigator !== "undefined" ? ((navigator as Navigator & { contacts?: PickerApi }).contacts ?? null) : null;

type Source = "app" | "picker" | null;
const source = (): Source =>
  Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Contacts") ? "app" : picker() ? "picker" : null;
const noop = () => () => {};
const useSource = () =>
  useSyncExternalStore(
    noop,
    source,
    () => null,
  );

// Kept while the app is open, so flipping between tabs doesn't read the
// address book again. Fresh again after ten minutes.
let kept: Found | null = null;
const FRESH = 10 * 60_000;

const CHUNK = 1000;

async function readAddressBook(): Promise<Person[]> {
  const { contacts } = await Contacts.getContacts({ projection: { name: true, phones: true, emails: true } });
  return contacts.map((c) => {
    const emails = (c.emails ?? []).flatMap((e) => (e.address ? [e.address] : []));
    const tels = (c.phones ?? []).flatMap((p) => (p.number ? [p.number] : []));
    const name = c.name?.display || [c.name?.given, c.name?.family].filter(Boolean).join(" ") || emails[0] || tels[0] || "";
    return { name, email: emails[0], tel: tels[0], keys: [...emails, ...tels] };
  });
}

async function pickFromBrowser(): Promise<Person[]> {
  const rows = (await picker()?.select(["name", "email", "tel"], { multiple: true }).catch(() => null)) ?? [];
  return rows.map((r) => ({
    name: r.name?.[0] || r.email?.[0] || r.tel?.[0] || "",
    email: r.email?.[0],
    tel: r.tel?.[0],
    keys: [...(r.email ?? []), ...(r.tel ?? [])],
  }));
}

// Turns each person's raw emails and numbers into fingerprints, and asks
// which belong to someone here, a thousand at a time.
async function match(api: GlobeApi, raw: Person[]): Promise<Found> {
  const emails = new Set<string>();
  const phones = new Set<string>();
  const people: Person[] = [];
  for (const p of raw) {
    const vals: ["e" | "p", string][] = [];
    for (const v of p.keys) {
      const e = v.includes("@") ? emailKey(v) : null;
      const t = e ? null : phoneKey(v);
      if (e) vals.push(["e", e]);
      else if (t) vals.push(["p", t]);
    }
    const keys = await Promise.all(vals.map(([, k]) => fingerprint(k)));
    vals.forEach(([kind], i) => void (kind === "e" ? emails : phones).add(keys[i]));
    if (keys.length && p.name) people.push({ ...p, keys });
  }
  const all = [...[...emails].map((h) => ["e", h] as const), ...[...phones].map((h) => ["p", h] as const)];
  const matches = new Map<string, ContactMatch>();
  for (let i = 0; i < all.length; i += CHUNK) {
    const part = all.slice(i, i + CHUNK);
    const r = await api.matchContacts(
      part.filter(([k]) => k === "e").map(([, h]) => h),
      part.filter(([k]) => k === "p").map(([, h]) => h),
    );
    if (r.error) throw new Error(r.error);
    for (const m of r.matches ?? []) {
      const had = matches.get(m.id);
      matches.set(m.id, had ? { ...had, keys: [...had.keys, ...m.keys] } : m);
    }
  }
  return { people, matches: [...matches.values()], at: Date.now() };
}

const inviteMessage = (link: string) => `Come put your top track on my globe: ${link}`;

export function FromContacts({
  api,
  username,
  firstName,
  friends,
  row,
  className = "",
}: {
  api: GlobeApi;
  username: string;
  firstName: string;
  friends: Friend[];
  row(p: Profile, sub: string): React.ReactNode; // the same person row as the rest of the tab
  className?: string;
}) {
  const from = useSource();
  const [found, setFound] = useState<Found | null>(kept);
  const [state, setState] = useState<"idle" | "busy" | "off" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(8);
  const [findMe, setFindMe] = useState<FindMe | null>(null);

  const run = async (read: () => Promise<Person[]>) => {
    setState("busy");
    setError(null);
    try {
      const people = await read();
      if (!people.length) {
        setState("idle");
        return;
      }
      const f = await match(api, people);
      kept = f;
      setFound(f);
      setState("idle");
    } catch (e) {
      setError(e instanceof Error && e.message.length < 60 ? e.message : "Couldn't check your contacts. Try again.");
      setState("error");
    }
  };

  // In the app, once contacts are allowed they're simply there: no button.
  useEffect(() => {
    if (from !== "app") return;
    let live = true;
    Contacts.checkPermissions()
      .then(({ contacts }) => {
        if (!live) return;
        if (contacts === "denied") setState("off");
        else if ((contacts === "granted" || contacts === "limited") && !(kept && Date.now() - kept.at < FRESH)) run(readAddressBook);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from]);

  // whether you've given a number friends can find you by
  useEffect(() => {
    if (!found || !api.findMe) return;
    let live = true;
    api.findMe().then((m) => live && setFindMe(m)).catch(() => {});
    return () => {
      live = false;
    };
  }, [found, api]);

  if (!from) return null;

  const connect = async () => {
    if (from === "picker") return run(pickFromBrowser);
    const { contacts } = await Contacts.requestPermissions().catch(() => ({ contacts: "denied" as const }));
    if (contacts === "granted" || contacts === "limited") run(readAddressBook);
    else setState("off");
  };

  const onGlobe = new Set(friends.map((f) => f.id));
  const nameFor = new Map<string, string>();
  for (const p of found?.people ?? []) for (const k of p.keys) if (!nameFor.has(k)) nameFor.set(k, p.name);
  const here = (found?.matches ?? []).filter((m) => !onGlobe.has(m.id)).sort((a, b) => a.display_name.localeCompare(b.display_name));
  const already = (found?.matches ?? []).length - here.length;
  const matchedKeys = new Set((found?.matches ?? []).flatMap((m) => m.keys));
  const toInvite = (found?.people ?? [])
    .filter((p) => !p.keys.some((k) => matchedKeys.has(k)) && (p.tel || p.email))
    .sort((a, b) => a.name.localeCompare(b.name));

  const link = inviteUrl(typeof window === "undefined" ? "" : window.location.origin, username);
  const message = inviteMessage(link);
  const inviteHref = (p: Person) =>
    p.tel
      ? `sms:${p.tel.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(message)}`
      : `mailto:${p.email}?subject=${encodeURIComponent(`${firstName} invited you to TopTrack`)}&body=${encodeURIComponent(message)}`;
  const savedAs = (m: ContactMatch) => {
    const n = m.keys.map((k) => nameFor.get(k)).find(Boolean);
    return n && n.toLowerCase() !== m.display_name.toLowerCase() ? `Saved as ${n}` : "In your contacts";
  };

  const pill = "flex h-9 flex-none items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold";

  if (!found) {
    return (
      <div className={`mx-1 mt-2.5 flex items-center gap-3 rounded-[18px] border border-card-ink/12 px-3 py-2.5 ${className}`}>
        <span className="flex h-9 w-9 flex-none items-center justify-center rounded-full bg-card-ink/[0.06] text-card-ink">
          <PeopleIcon />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-semibold leading-tight">Friends from contacts</span>
          <span className="text-[11px] leading-snug text-muted">
            {state === "off"
              ? "Contacts are off for TopTrack. Turn them on in your iPhone's Settings, under TopTrack."
              : state === "error"
                ? error
                : "See who's already here. Checked, never saved."}
          </span>
        </div>
        {state !== "off" && (
          <button
            type="button"
            onClick={connect}
            disabled={state === "busy"}
            className={`${pill} bg-accent text-white active:scale-95 disabled:opacity-60`}
          >
            {state === "busy" ? "Looking…" : state === "error" ? "Try again" : "Connect"}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`pt-2 ${className}`}>
      <Kicker>
        From your contacts · {here.length}
        {from === "picker" && (
          <button type="button" onClick={connect} className="ml-2 font-semibold normal-case tracking-normal text-accent-deep">
            Pick more
          </button>
        )}
      </Kicker>
      {here.map((m) => row(m, savedAs(m)))}
      {!here.length && (
        <div className="px-2 pb-1 text-[13px] leading-snug text-muted">
          {already ? "Everyone from your contacts who's here is on your globe." : "None of your contacts are here yet. Invite a few below."}
        </div>
      )}
      {here.length > 0 && already > 0 && (
        <div className="px-2 pb-1 text-[11px] text-muted">
          {already} more {already === 1 ? "is" : "are"} already on your globe.
        </div>
      )}

      {findMe && !findMe.phoneHint && findMe.findable && api.saveFindMe && (
        <PhoneNudge onSave={(phone) => api.saveFindMe!({ phone })} onSaved={setFindMe} />
      )}

      {toInvite.length > 0 && (
        <>
          <Kicker>Invite · {toInvite.length}</Kicker>
          {toInvite.slice(0, more).map((p, i) => (
            <div key={`${p.name}-${i}`} className="flex h-[50px] items-center gap-2.5 px-2">
              <div className="box-border flex h-9 w-9 flex-none items-center justify-center rounded-full border border-dashed border-muted text-[10px] font-semibold text-muted">
                {initials(p.name)}
              </div>
              <div className="min-w-0 flex-1 truncate pl-1 text-sm">{p.name}</div>
              <a href={inviteHref(p)} className={`${pill} border border-card-ink/20`}>
                Invite
              </a>
            </div>
          ))}
          {toInvite.length > more && (
            <button
              type="button"
              onClick={() => setMore(more + 30)}
              className="mx-2 mt-1 text-xs font-semibold text-accent-deep"
            >
              Show more
            </button>
          )}
        </>
      )}
    </div>
  );
}

// "Add your number so friends can find you": the number itself is never
// kept, only its fingerprint and last two digits.
function PhoneNudge({
  onSave,
  onSaved,
}: {
  onSave(phone: string): Promise<{ me?: FindMe; error?: string }>;
  onSaved(m: FindMe): void;
}) {
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setError(null);
    const r = await onSave(phone);
    setBusy(false);
    if (r.me) onSaved(r.me);
    else setError(r.error ?? "Couldn't save that. Try again.");
  };
  return (
    <div className="mx-1 mt-2 rounded-[18px] bg-card-ink/[0.045] px-3 py-2.5">
      <div className="text-[13px] font-semibold leading-tight">Let friends find you too</div>
      <div className="pb-2 pt-0.5 text-[11px] leading-snug text-muted">
        Add your number, and you&apos;ll show up when friends who have it connect their contacts.
      </div>
      <div className="flex items-center gap-2">
        <input
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="Your phone number"
          aria-label="Your phone number"
          className="h-9 min-w-0 flex-1 rounded-full border border-card-ink/12 bg-card px-3.5 text-base outline-none placeholder:text-muted/70"
        />
        <button
          type="button"
          onClick={save}
          disabled={busy || !phone.trim()}
          className="flex h-9 flex-none items-center rounded-full bg-accent px-3.5 text-xs font-semibold text-white active:scale-95 disabled:opacity-50"
        >
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
      {error && <p className="pt-1.5 text-xs text-accent-deep">{error}</p>}
    </div>
  );
}

const Kicker = ({ children }: { children: React.ReactNode }) => (
  <div className="flex items-center px-2 pb-1.5 pt-2 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">
    {children}
  </div>
);

const PeopleIcon = () => (
  <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="9" cy="8" r="3.4" />
    <path d="M3 19.5c.8-3.4 3.2-5.2 6-5.2s5.2 1.8 6 5.2" />
    <path d="M15.5 4.9a3.2 3.2 0 0 1 0 6.2M17.6 14.6c1.8.6 3 2.2 3.4 4.9" />
  </svg>
);
