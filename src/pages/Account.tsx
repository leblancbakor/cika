import { useState, type FormEvent } from "react";
import { sendCode, signOut, syncNow, useSync, verifyCode } from "../lib/sync";
import { missingSettings } from "../lib/supabase";
import { useStore } from "../lib/store";
import { plural } from "../lib/utils";

export function Account() {
  const sync = useSync();
  const { words } = useStore();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const err = await sendCode(email);
    setBusy(false);
    if (err) setError(err);
    else setSent(true);
  }

  async function verify(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const err = await verifyCode(email, code);
    setBusy(false);
    if (err) setError(err);
    else setCode("");
  }

  return (
    <>
      <h1 className="m-0 text-[clamp(40px,6vw,60px)] leading-[1.02] font-normal tracking-[-0.035em]">Account</h1>

      {sync.status === "off" && (
        <p className="m-0 max-w-xl text-lg">
          Sync is not set up on this site. Your {plural(words.length, "word")} stay in this browser only.
          {missingSettings.length > 0 && (
            <>
              {" "}
              This build is missing: <code>{missingSettings.join(", ")}</code>.
            </>
          )}
        </p>
      )}

      {sync.status === "signed-out" && (
        <div className="flex max-w-xl flex-col gap-6">
          <p className="m-0 text-lg">
            You are using cika as a guest. Your {plural(words.length, "word")} stay in this browser. Sign in to keep them in sync
            across your devices. Words already on this device are added to your account.
          </p>
          {!sent ? (
            <form onSubmit={send} className="flex flex-wrap items-end gap-3">
              <div className="field min-w-[220px] flex-[1_1_280px]">
                <label htmlFor="email">Email</label>
                <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <button type="submit" className="pill solid big" disabled={busy || !email.trim()}>
                {busy ? "Sending…" : "Email me a code"}
              </button>
            </form>
          ) : (
            <form onSubmit={verify} className="flex flex-col gap-4">
              <p role="status" className="m-0 text-lg">
                We emailed {email}. Click the link in it, or type the code here.
              </p>
              <div className="flex flex-wrap items-end gap-3">
                <div className="field min-w-[200px] flex-[1_1_220px]">
                  <label htmlFor="code">Code</label>
                  <input id="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} />
                </div>
                <button type="submit" className="pill solid big" disabled={busy || code.trim().length < 6}>
                  {busy ? "Checking…" : "Sign in"}
                </button>
              </div>
              <button type="button" className="pill self-start" onClick={() => { setSent(false); setCode(""); setError(""); }}>
                Use a different email
              </button>
            </form>
          )}
          {error && (
            <p role="alert" className="error m-0">
              {error}
            </p>
          )}
        </div>
      )}

      {(sync.status === "idle" || sync.status === "syncing" || sync.status === "error") && (
        <div className="flex max-w-xl flex-col gap-6">
          <p className="m-0 text-lg">
            Signed in as <strong className="font-medium">{sync.email}</strong>. {plural(words.length, "word")} on this device.
          </p>
          <p role="status" className={sync.status === "error" ? "error m-0" : "m-0 text-lg"}>
            {sync.status === "syncing" && "Syncing…"}
            {sync.status === "idle" && (sync.lastSynced ? `Synced at ${new Date(sync.lastSynced).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}.` : "Signed in.")}
            {sync.status === "error" && `Sync failed: ${sync.error}`}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" className="pill solid big" onClick={() => void syncNow()} disabled={sync.status === "syncing"}>
              Sync now
            </button>
            <button type="button" className="pill big" onClick={() => void signOut()}>
              Sign out
            </button>
          </div>
          <p className="m-0 text-sm text-muted">Signing out keeps the words on this device and stops syncing.</p>
        </div>
      )}
    </>
  );
}
