import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const i18nDir = path.join(repo, "assets", "data", "i18n");
const en = JSON.parse(fs.readFileSync(path.join(i18nDir, "en.json"), "utf8"));
const ru = JSON.parse(fs.readFileSync(path.join(i18nDir, "ru.json"), "utf8"));
const leaves = (o, p = "", acc = []) => { for (const [k, v] of Object.entries(o)) { const kk = p ? p + "." + k : k; if (v && typeof v === "object") leaves(v, kk, acc); else acc.push([kk, v]); } return acc; };
const enL = new Map(leaves(en)), ruL = new Map(leaves(ru));
const missingRu = [...enL.keys()].filter(k => !ruL.has(k));
const extraRu = [...ruL.keys()].filter(k => !enL.has(k));
const emptyRu = [...ruL.entries()].filter(([k, v]) => typeof v === "string" && !v.trim()).map(([k]) => k);
const identical = [...ruL.entries()].filter(([k, v]) => enL.get(k) === v).map(([k, v]) => k + "=" + JSON.stringify(v));

function walk(dir, cb) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (!["node_modules", "dist", "dist-lib", ".angular"].includes(e.name)) walk(p, cb); }
    else cb(p);
  }
}
const refs = new Map();
const add = (k, where) => { const s = refs.get(k) || new Set(); s.add(where); refs.set(k, s); };
const pipeRe = /["'\x60]([A-Za-z0-9_][A-Za-z0-9_.\/-]{1,})["'\x60]\s*\|\s*translate/g;
const callRe = /translate\s*\.\s*(?:instant|get|stream)\s*\(\s*["'\x60]([^"'\x60]+)["'\x60]/g;
walk(path.join(repo, "desktop", "angular", "src"), (p) => {
  if (!/\.(html|ts)$/.test(p)) return;
  const s = fs.readFileSync(p, "utf8");
  let m;
  while ((m = pipeRe.exec(s))) add(m[1], path.relative(repo, p));
  while ((m = callRe.exec(s))) add(m[1], path.relative(repo, p));
});

// Namespaces, whose keys are built up dynamically at runtime (e.g. from option
// keys, enum labels or plural categories). Static references cannot cover them.
const dynamicPrefixes = [
  "config.",
  "configValues.",
  "configUnits.",
  "settings.category.",
  "settings.subsystem.",
  "support.",
  "folderExclusions.",
  "apps.deleteSelectedProfiles.",
];
const isDynamicOk = (k) => dynamicPrefixes.some((prefix) => k.startsWith(prefix));

// A reference ending with "." is a prefix of dynamically built keys (e.g.
// "apps.deleteSelectedProfiles." + pluralForm()). It is satisfied when at least
// one dictionary key starts with it.
const isReferenced = (k) =>
  k.endsWith(".") ? [...enL.keys()].some((x) => x.startsWith(k)) : enL.has(k) || ruL.has(k);
const missing = [...refs.keys()].filter((k) => !isReferenced(k) && !isDynamicOk(k));
const dead = [...enL.keys()].filter((k) => !refs.has(k) && !isDynamicOk(k));
const placeholders = (s) => (String(s).match(/\{\{[^}]*\}\}/g) || []).map(x => x.replace(/\s/g, "")).sort().join(",");
const phBad = [...enL.entries()].filter(([k, v]) => ruL.has(k) && placeholders(v) !== placeholders(ruL.get(k))).map(([k, v]) => k + " en=[" + placeholders(v) + "] ru=[" + placeholders(ruL.get(k)) + "]");
console.log(JSON.stringify({
  en: enL.size, ru: ruL.size,
  missingInRuCount: missingRu.length, missingInRu: missingRu.slice(0, 20),
  extraInRuCount: extraRu.length, extraInRu: extraRu.slice(0, 20),
  emptyRuCount: emptyRu.length, emptyRu: emptyRu.slice(0, 10),
  identicalCount: identical.length, identical: identical.slice(0, 15),
  referencedKeys: refs.size,
  referencedButMissingCount: missing.length, referencedButMissing: missing.slice(0, 40),
  deadKeyCount: dead.length, deadSample: dead.slice(0, 25),
  placeholderMismatchCount: phBad.length, placeholderMismatch: phBad.slice(0, 15),
}, null, 2));
