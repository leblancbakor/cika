import { useSyncExternalStore } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { applyMerged, getState, onLocalChange } from "./store";
import { merge, type Meta, type RemoteWord } from "./merge";

export type SyncStatus = "off" | "signed-out" | "idle" | "syncing" | "error";
type Snapshot = { status: SyncStatus; email: string | null; lastSynced: number | null; error: string };

const USER_KEY = "cika.syncUser";
let snap: Snapshot = {
  status: supabase ? "signed-out" : "off",
  email: null,
  lastSynced: null,
  error: "",
};
const listeners = new Set<() => void>();
let userId: string | null = null;
let running = false;
let again = false;
let timer: number | undefined;

function set(patch: Partial<Snapshot>) {
  snap = { ...snap, ...patch };
  listeners.forEach((l) => l());
}

export function useSync(): Snapshot {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => snap,
  );
}

const CHUNK = 400;

export async function syncNow(): Promise<void> {
  if (!supabase || !userId) return;
  if (running) {
    again = true;
    return;
  }
  running = true;
  set({ status: "syncing", error: "" });
  try {
    const [w, m] = await Promise.all([
      supabase.from("words").select("id,data,updated"),
      supabase.from("meta").select("data,updated").maybeSingle(),
    ]);
    if (w.error) throw w.error;
    if (m.error) throw m.error;

    const remoteWords: RemoteWord[] = (w.data ?? []).map((r) => ({
      id: r.id as string,
      data: r.data as RemoteWord["data"],
      updated: Number(r.updated),
    }));
    const remoteMeta: Meta | null = m.data
      ? { ...(m.data.data as Omit<Meta, "updated">), updated: Number(m.data.updated) }
      : null;

    const result = merge(getState(), remoteWords, remoteMeta);
    if (result.changed) applyMerged(result.next);

    for (let i = 0; i < result.pushWords.length; i += CHUNK) {
      const rows = result.pushWords.slice(i, i + CHUNK).map((r) => ({
        user_id: userId,
        id: r.id,
        data: r.data,
        updated: r.updated,
      }));
      const { error } = await supabase.from("words").upsert(rows, { onConflict: "user_id,id" });
      if (error) throw error;
    }
    if (result.pushMeta) {
      const { updated, ...data } = result.pushMeta;
      const { error } = await supabase.from("meta").upsert({ user_id: userId, data, updated }, { onConflict: "user_id" });
      if (error) throw error;
    }
    set({ status: "idle", lastSynced: Date.now() });
  } catch (e) {
    const message = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : "Sync failed";
    set({ status: "error", error: message });
  } finally {
    running = false;
    if (again) {
      again = false;
      void syncNow();
    }
  }
}

function schedule() {
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void syncNow(), 1500);
}

function onSession(session: Session | null) {
  if (!session) {
    userId = null;
    set({ status: supabase ? "signed-out" : "off", email: null });
    return;
  }
  if (userId === session.user.id) return;
  let previous: string | null = null;
  try {
    previous = localStorage.getItem(USER_KEY);
  } catch {
    /* ignore */
  }
  if (previous && previous !== session.user.id && getState().words.length > 0) {
    const ok = window.confirm(
      "This device still has words from a different account. Add them to this account too?\n\nCancel signs you out and leaves them here.",
    );
    if (!ok) {
      void supabase?.auth.signOut();
      return;
    }
  }
  try {
    localStorage.setItem(USER_KEY, session.user.id);
  } catch {
    /* ignore */
  }
  userId = session.user.id;
  set({ status: "idle", email: session.user.email ?? null });
  void syncNow();
}

let started = false;
export function startSync() {
  if (!supabase || started) return;
  started = true;
  supabase.auth.onAuthStateChange((_event, session) => {
    // Defer: supabase-js warns against awaiting its own calls inside this callback.
    setTimeout(() => onSession(session), 0);
  });
  onLocalChange(() => {
    if (userId) schedule();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && userId) void syncNow();
  });
  window.addEventListener("online", () => void syncNow());
}

export async function sendCode(email: string): Promise<string | null> {
  if (!supabase) return "Sync is not set up on this site.";
  const { error } = await supabase.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: window.location.origin },
  });
  return error ? error.message : null;
}

export async function verifyCode(email: string, token: string): Promise<string | null> {
  if (!supabase) return "Sync is not set up on this site.";
  const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: "email" });
  return error ? error.message : null;
}

export async function signOut() {
  await supabase?.auth.signOut();
}
