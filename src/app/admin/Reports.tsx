"use client";

import { useState } from "react";
import type { ReportRow } from "@/lib/admin";
import { markHandled, takeDownSong } from "./actions";

// Reports people sent from a song or a globe (Safety.tsx). The terms promise
// they're read within 24 hours, so open ones sit at the top of /admin.
const REASON: Record<string, string> = {
  offensive: "Offensive",
  harassment: "Harassment",
  spam: "Spam",
  copyright: "Copyright",
  other: "Something else",
};

const ago = (iso: string) => {
  const h = (Date.now() - Date.parse(iso)) / 3_600_000;
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min ago`;
  if (h < 48) return `${Math.round(h)} h ago`;
  return `${Math.round(h / 24)} days ago`;
};

export function Reports({ reports }: { reports: ReportRow[] }) {
  const [showDone, setShowDone] = useState(false);
  const open = reports.filter((r) => !r.handled_at);
  const done = reports.filter((r) => r.handled_at);
  return (
    <>
      <h2>
        Reports <span className="muted">· {open.length ? `${open.length} open` : "none open"}</span>
      </h2>
      {open.length === 0 && <p className="card muted">Nothing to look at. New reports show up here.</p>}
      <div className="grid two">
        {open.map((r) => (
          <Report key={r.id} r={r} />
        ))}
      </div>
      {done.length > 0 && (
        <p className="small" style={{ marginTop: 10 }}>
          <button type="button" className="linkish" onClick={() => setShowDone((v) => !v)}>
            {showDone ? "Hide" : "Show"} {done.length} handled
          </button>
        </p>
      )}
      {showDone && (
        <div className="grid two">
          {done.map((r) => (
            <Report key={r.id} r={r} />
          ))}
        </div>
      )}
    </>
  );
}

function Report({ r }: { r: ReportRow }) {
  const [busy, setBusy] = useState<"handle" | "down" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = async (what: "handle" | "down") => {
    if (what === "down" && !window.confirm(`Take down "${r.post?.title}" for everyone? This can't be undone.`)) return;
    setBusy(what);
    setError(null);
    const res = what === "handle" ? await markHandled(r.id) : await takeDownSong(r.post!.id);
    setBusy(null);
    if (res.error) setError(res.error);
  };
  return (
    <div className="card report" style={r.handled_at ? { opacity: 0.6 } : undefined}>
      <div className="report-head">
        <span className="pill">{REASON[r.reason] ?? r.reason}</span>
        <span className="muted">{ago(r.created_at)}</span>
      </div>
      <p style={{ margin: "8px 0" }}>
        <b>@{r.reporter?.username ?? "deleted"}</b> reported{" "}
        {r.reported ? (
          <a href={`/u/${r.reported.username}`}>
            <b>{r.reported.name}</b> <span className="muted">@{r.reported.username}</span>
          </a>
        ) : (
          <span className="muted">a deleted account</span>
        )}
        {r.reportsOnThem > 1 && <span className="bad"> · {r.reportsOnThem} reports on them</span>}
      </p>
      {r.note && <p className="quote">“{r.note}”</p>}
      {r.post ? (
        <div className="report-post">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {r.post.artwork && <img src={r.post.artwork} alt="" width={48} height={48} />}
          <div style={{ minWidth: 0 }}>
            <div>
              <b>{r.post.title}</b> <span className="muted">· {r.post.artist}</span>
            </div>
            {r.post.caption && <div className="muted">“{r.post.caption}”</div>}
            {r.post.photo && (
              <a href={r.post.photo} target="_blank" rel="noreferrer" className="muted">
                View photo ↗
              </a>
            )}
          </div>
        </div>
      ) : (
        r.reported && <p className="muted small">About their globe, not one song{r.post === null ? " (or the song is already gone)" : ""}.</p>
      )}
      {!r.handled_at && (
        <div className="report-actions">
          {r.post && (
            <button type="button" className="danger" disabled={!!busy} onClick={() => run("down")}>
              {busy === "down" ? "Taking down…" : "Take down song"}
            </button>
          )}
          <button type="button" disabled={!!busy} onClick={() => run("handle")}>
            {busy === "handle" ? "Saving…" : "Mark handled"}
          </button>
        </div>
      )}
      {error && <p className="bad small">{error}</p>}
    </div>
  );
}
