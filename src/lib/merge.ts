import type { State, Word } from "./store";

/** A word row on the server. `data` is null when the word was deleted. */
export type RemoteWord = { id: string; data: Word | null; updated: number };

/** The single per-user row holding the category list and practice history. */
export type Meta = { categories: string[]; sessions: string[]; lastSession: number | null; updated: number };

export type MergeResult = {
  next: State;
  pushWords: RemoteWord[];
  pushMeta: Meta | null;
  changed: boolean;
};

const metaKey = (m: Pick<Meta, "categories" | "sessions" | "lastSession">) =>
  JSON.stringify([m.categories, m.sessions, m.lastSession]);

/**
 * Merges this device's data with the server's. The newest change per word wins,
 * and a delete wins over an edit made before it. Sessions are combined, and the
 * category list follows whichever side changed it last.
 */
export function merge(local: State, remoteWords: RemoteWord[], remoteMeta: Meta | null): MergeResult {
  const words = new Map(local.words.map((w) => [w.id, w]));
  const deleted: Record<string, number> = { ...local.deleted };
  const pushWords: RemoteWord[] = [];
  const seen = new Set<string>();

  for (const r of remoteWords) {
    seen.add(r.id);
    const lw = words.get(r.id);
    const localTs = lw ? lw.updated : (deleted[r.id] ?? -1);
    if (r.updated > localTs) {
      if (r.data) {
        words.set(r.id, { ...r.data, updated: r.updated });
        delete deleted[r.id];
      } else {
        words.delete(r.id);
        deleted[r.id] = r.updated;
      }
    } else if (localTs > r.updated) {
      pushWords.push(lw ? { id: r.id, data: lw, updated: lw.updated } : { id: r.id, data: null, updated: localTs });
    }
  }
  for (const [id, w] of words) {
    if (!seen.has(id) && local.words.some((x) => x.id === id)) pushWords.push({ id, data: w, updated: w.updated });
  }
  for (const [id, ts] of Object.entries(deleted)) {
    if (!seen.has(id) && !words.has(id)) pushWords.push({ id, data: null, updated: ts });
  }

  let categories = local.categories;
  let metaUpdated = local.metaUpdated;
  if (remoteMeta && remoteMeta.updated > local.metaUpdated) {
    categories = remoteMeta.categories;
    metaUpdated = remoteMeta.updated;
  }
  // Never leave a word in a category that is not in the list.
  const missing = [...words.values()].map((w) => w.category).filter((c) => c && !categories.includes(c));
  if (missing.length) categories = [...categories, ...new Set(missing)];

  const sessions = [...new Set([...local.sessions, ...(remoteMeta?.sessions ?? [])])].sort();
  const lastSession = Math.max(local.lastSession ?? 0, remoteMeta?.lastSession ?? 0) || null;

  const merged: Meta = { categories, sessions, lastSession, updated: metaUpdated };
  const pushMeta = !remoteMeta || metaKey(merged) !== metaKey(remoteMeta) ? merged : null;

  const next: State = {
    ...local,
    words: [...words.values()].sort((a, b) => a.added - b.added),
    deleted,
    categories,
    sessions,
    lastSession,
    metaUpdated,
  };
  const changed =
    JSON.stringify([next.words, next.deleted, next.categories, next.sessions, next.lastSession, next.metaUpdated]) !==
    JSON.stringify([local.words, local.deleted, local.categories, local.sessions, local.lastSession, local.metaUpdated]);
  return { next, pushWords, pushMeta, changed };
}
