"use client";

import { useState } from "react";
import { saveFindMe, type FindMe as Me } from "@/app/actions";
import { buttonClass, inputClass } from "@/components/Shell";

// How friends find you from their contacts: by your sign-in email, and by a
// phone number if you add one (only its fingerprint and last two digits are
// kept). Or not at all.
export function FindMe({ initial }: { initial: Me }) {
  const [me, setMe] = useState(initial);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState<"phone" | "remove" | "find" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const save = async (what: "phone" | "remove" | "find", input: { phone?: string | null; findable?: boolean }) => {
    setBusy(what);
    setError(null);
    const r = await saveFindMe(input);
    setBusy(null);
    if (r.me) {
      setMe(r.me);
      setPhone("");
    } else setError(r.error ?? "Couldn't save that. Try again.");
  };

  return (
    <div className="flex flex-col gap-4">
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={me.findable}
          disabled={busy === "find"}
          onChange={(e) => save("find", { findable: e.target.checked })}
          className="mt-0.5 h-5 w-5 flex-none accent-[var(--color-accent)]"
        />
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-semibold">Friends can find me from their contacts</span>
          <span className="text-xs text-card-muted">
            When someone who has your email or number connects their contacts, you show up for them.
          </span>
        </span>
      </label>

      {me.findable && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Your phone number</span>
          {me.phoneHint ? (
            <div className="flex items-center gap-3">
              <span className="flex-1 text-sm text-card-muted">Ending in ··{me.phoneHint}</span>
              <button
                type="button"
                onClick={() => save("remove", { phone: null })}
                disabled={busy === "remove"}
                className="text-xs font-semibold text-accent-deep"
              >
                {busy === "remove" ? "Removing…" : "Remove"}
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="Add it so friends find you"
                aria-label="Your phone number"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => save("phone", { phone })}
                disabled={busy === "phone" || !phone.trim()}
                className={`${buttonClass} flex-none`}
              >
                {busy === "phone" ? "Saving…" : "Save"}
              </button>
            </div>
          )}
          <span className="text-xs text-card-muted">
            Never shown to anyone. We keep only a scrambled fingerprint of it and its last two digits.
          </span>
        </div>
      )}
      {error && <p className="text-xs text-accent-deep">{error}</p>}
    </div>
  );
}
