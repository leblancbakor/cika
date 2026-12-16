import { merge } from "../src/lib/merge.ts";
const W = (id: string, hanzi: string, updated: number, category = "A") => ({ id, hanzi, pinyin: "", meaning: "", category, note: "", box: 0, due: 0, added: 1, updated });
const S = (words: any[], deleted = {}, categories = ["A"], metaUpdated = 1) => ({ version: 1 as const, words, categories, sessions: [], lastSession: null, deleted, metaUpdated });
let ok = true;
const eq = (name: string, a: unknown, b: unknown) => { const pass = JSON.stringify(a) === JSON.stringify(b); if (!pass) { ok = false; console.log("FAIL", name, JSON.stringify(a), "!=", JSON.stringify(b)); } else console.log("ok  ", name); };

// remote newer wins
let r = merge(S([W("1", "旧", 10)]), [{ id: "1", data: W("1", "新", 20), updated: 20 }], null);
eq("remote newer", r.next.words[0].hanzi, "新"); eq("no push", r.pushWords.length, 0);
// local newer pushed
r = merge(S([W("1", "新", 30)]), [{ id: "1", data: W("1", "旧", 20), updated: 20 }], null);
eq("local newer kept", r.next.words[0].hanzi, "新"); eq("local pushed", r.pushWords.map(p => p.id), ["1"]);
// new local word pushed; new remote word pulled
r = merge(S([W("1", "我", 5)]), [{ id: "2", data: W("2", "你", 6), updated: 6 }], null);
eq("both words", r.next.words.map(w => w.id).sort(), ["1", "2"]); eq("push only local", r.pushWords.map(p => p.id), ["1"]);
// remote delete newer than local edit
r = merge(S([W("1", "我", 5)]), [{ id: "1", data: null, updated: 9 }], null);
eq("remote delete applied", r.next.words.length, 0); eq("tombstone kept", r.next.deleted["1"], 9);
// local delete newer than remote
r = merge(S([], { "1": 9 }), [{ id: "1", data: W("1", "我", 5), updated: 5 }], null);
eq("local delete wins", r.next.words.length, 0); eq("delete pushed", r.pushWords, [{ id: "1", data: null, updated: 9 }]);
// edit after delete elsewhere wins
r = merge(S([W("1", "我", 20)]), [{ id: "1", data: null, updated: 9 }], null);
eq("edit beats older delete", r.next.words.length, 1); eq("restored pushed", r.pushWords.length, 1);
// meta: remote categories newer; sessions union
r = merge({ ...S([], {}, ["A"], 1), sessions: ["2026-01-01"] }, [], { categories: ["B"], sessions: ["2026-01-02"], lastSession: 7, updated: 5 });
eq("remote cats", r.next.categories, ["B"]); eq("sessions union", r.next.sessions, ["2026-01-01", "2026-01-02"]); eq("meta pushed (sessions differ)", !!r.pushMeta, true);
// category of a word is always listed
r = merge(S([W("1", "我", 1, "Z")], {}, ["A"], 1), [], null);
eq("missing cat added", r.next.categories, ["A", "Z"]);
// idempotent
const first = merge(S([W("1", "我", 1)]), [], null);
const again = merge(first.next, [{ id: "1", data: W("1", "我", 1), updated: 1 }], first.pushMeta);
eq("steady state: nothing to push", [again.pushWords.length, again.pushMeta, again.changed], [0, null, false]);
process.exit(ok ? 0 : 1);
