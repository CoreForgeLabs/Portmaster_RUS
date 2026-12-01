#!/usr/bin/env node
/*
 * i18n-discover.mjs - поиск НОВЫХ английских строк, появившихся в апстриме,
 * и генерация фрагментов i18n-frag-auto-*.json для scripts/merge-i18n-frags.mjs.
 *
 * Зачем: в апстриме Portmaster нет i18n вообще - строки зашиты в шаблоны.
 * Значит "новые ключи" нельзя получить из словаря апстрима: их надо ВЫЧИСЛИТЬ
 * из разницы между предыдущим и новым тегом в desktop/angular/src.
 *
 * Запуск:
 *   node scripts/i18n-discover.mjs --repo <путь-к-репо> --base v2.2.9 --head v2.3.0 \
 *        --out <каталог-фрагментов> [--report <файл.json>] [--dry]
 *
 * Выход:
 *   <out>/i18n-frag-auto-<ns>.json  - массив { key, en, ru } (ru = en, как заглушка)
 *   <out>/i18n-discover-report.json - что найдено, откуда, что переиспользовано
 *   код возврата: 0 - ок (даже если находок нет), 2 - некорректные аргументы
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

function parseArgs(argv) {
  const out = { repo: process.cwd(), base: "", head: "", out: "", report: "", dry: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--dry") { out.dry = true; continue; }
    const key = a.replace(/^-+/, "");
    if (!["repo", "base", "head", "out", "report"].includes(key)) continue;
    out[key] = argv[i + 1];
    i++;
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
if (!args.base || !args.head) {
  console.error("нужно указать --base <tag|sha> и --head <tag|sha>");
  process.exit(2);
}
const repo = path.resolve(args.repo);
if (!fs.existsSync(path.join(repo, "go.mod"))) {
  console.error("не похоже на репозиторий Portmaster: " + repo);
  process.exit(2);
}
const outDir = args.out ? path.resolve(args.out) : path.join(repo, "..", "work", "i18n-frags");

function git(argv) {
  return execFileSync("git", ["-C", repo].concat(argv), { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
}

// --- существующий словарь: нужен, чтобы не плодить дубликаты ключей ---------
const dictPath = path.join(repo, "assets", "data", "i18n", "en.json");
const dict = JSON.parse(fs.readFileSync(dictPath, "utf8"));
function leaves(obj, prefix, acc) {
  acc = acc || [];
  prefix = prefix || "";
  for (const [k, v] of Object.entries(obj)) {
    const kk = prefix ? prefix + "." + k : k;
    if (v && typeof v === "object") leaves(v, kk, acc);
    else acc.push([kk, String(v)]);
  }
  return acc;
}
const existing = leaves(dict);
const byValue = new Map();
for (const [k, v] of existing) {
  const n = norm(v);
  if (!byValue.has(n)) byValue.set(n, k);
}
function norm(s) {
  return String(s).replace(/\s+/g, " ").trim().toLowerCase();
}

// --- пространства имён: по пути файла, чтобы ключи были предсказуемыми --------
function namespaceOf(rel) {
  const p = rel.replace(/\\/g, "/");
  const rules = [
    [/\/pages\/settings\//, "settings"],
    [/\/pages\/monitor\//, "monitor"],
    [/\/shared\/netquery\//, "monitor"],
    [/\/pages\/dashboard\//, "dashboard"],
    [/\/pages\/app-view\//, "app"],
    [/\/pages\/spn\//, "spn"],
    [/\/intro\//, "intro"],
    [/\/layout\/navigation\//, "nav"],
    [/\/shared\/config\//, "config"],
    [/\/shared\/prompt-list\//, "prompts"],
    [/\/shared\/notification/, "notifications"],
    [/\/shared\/exit-screen\//, "exit"],
    [/\/shared\/spn-/, "spn"],
    [/\/shared\/feature-scout\//, "features"],
    [/\/shared\/network-scout\//, "features"],
    [/\/shared\/process-details-dialog\//, "dialogs"],
    [/\/shared\/edit-profile-dialog\//, "dialogs"],
    [/\/projects\/safing\/ui\//, "ui"],
  ];
  for (const [re, ns] of rules) if (re.test(p)) return ns;
  return "misc";
}

function slugOf(text, maxWords) {
  const words = String(text)
    .replace(/[^A-Za-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  const take = words.slice(0, maxWords || 5);
  let s = take
    .map((w, i) => (i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()))
    .join("");
  if (!s) s = "text";
  return s.slice(0, 48);
}

// --- фильтры "это не пользовательский текст" --------------------------------
const SKIP_PATTERNS = [
  /^[0-9\s.,:%+\-\/]+$/,
  /^(http|https|ftp):\/\//i,
  /^[a-z0-9_\-]+\.[a-z0-9_\-]+$/i,
  /^(px|em|rem|ms|s|kb|mb|gb)$/i,
  /^(true|false|null|undefined|nan)$/i,
  /^[A-Za-z0-9_\-]+\/[A-Za-z0-9_\-\/]+$/,
];
function looksLikeText(s) {
  const t = s.trim();
  if (t.length < 2 || t.length > 160) return false;
  if (!/[A-Za-z]{2,}/.test(t)) return false;
  if (!/\s/.test(t) && t.length < 4) return false;
  for (const re of SKIP_PATTERNS) if (re.test(t)) return false;
  if (/^(<<<<<<<|=======|>>>>>>>)/.test(t)) return false;
  return true;
}

// --- выборка кандидатов из diff --------------------------------------------
const UI_PATHS = ["desktop/angular/src", "desktop/angular/projects"];
let nameStatus = "";
try {
  nameStatus = git(["diff", "--name-status", args.base, args.head, "--"].concat(UI_PATHS));
} catch (err) {
  console.error("git diff не удался: " + err.message);
  process.exit(2);
}

const ATTRS = ["label", "title", "placeholder", "hint", "tooltip", "description", "header", "text", "caption", "message"];
const attrRe = new RegExp("(?:^|\\s)(" + ATTRS.join("|") + ")\\s*=\\s*[\"\x27]([^\"\x27]{2,160})[\"\x27]", "g");
const textRe = />([^<>]+)</g;
const tsRe = /(?:label|title|placeholder|description|header|hint|tooltip|message)\s*[:=]\s*["\x27]([^"\x27]{2,160})["\x27]/g;

const found = [];
const files = nameStatus.split(/\r?\n/).filter(Boolean).map((l) => l.split(/\t/));

// "Якорь" строки - обработчик/id/класс элемента. Нужен, чтобы отличить НОВУЮ
// строку от ПЕРЕИМЕНОВАННОЙ: если в том же hunk у удалённой строки тот же
// якорь, то это правка текста существующего элемента, а не новый элемент.
function anchorOf(line) {
  const m = line.match(/\((click|change|submit|blur|input)\)\s*=\s*\"[^\"]*\"/);
  if (m) return m[0];
  const id = line.match(/\bid\s*=\s*\"[^\"]+\"/);
  if (id) return id[0];
  const h = line.match(/\b(routerLink|href|name)\s*=\s*\"[^\"]+\"/);
  if (h) return h[0];
  return "";
}

for (const [status, rel] of files) {
  if (!/^(M|A|R[0-9]*)$/.test(status)) continue;
  if (!/\.(html|ts)$/.test(rel)) continue;
  if (/\/(node_modules|dist)\//.test(rel)) continue;
  let diff = "";
  try {
    diff = git(["diff", "-U0", args.base, args.head, "--", rel]);
  } catch {
    continue;
  }
  // Разбираем diff на hunks: в каждом отдельно плюсы и минусы.
  const hunks = [];
  let cur = null;
  for (const raw of diff.split(/\r?\n/)) {
    const m = raw.match(/^@@ -[0-9,]+ \+([0-9]+)/);
    if (m) { cur = { line: parseInt(m[1], 10), plus: [], minus: [] }; hunks.push(cur); continue; }
    if (!cur) continue;
    if (raw.startsWith("+++") || raw.startsWith("---")) continue;
    if (raw.startsWith("+")) cur.plus.push({ line: cur.line, text: raw.slice(1) });
    else if (raw.startsWith("-")) cur.minus.push({ line: cur.line, text: raw.slice(1) });
    if (!raw.startsWith("-")) cur.line++;
  }
  for (const h of hunks) {
    const minusAnchors = new Map();
    for (const ml of h.minus) {
      const a = anchorOf(ml.text);
      if (a) minusAnchors.set(a, ml.text);
    }
    for (const pl of h.plus) {
      const hits = [];
      if (/\.html$/.test(rel)) {
        let mm;
        textRe.lastIndex = 0;
        while ((mm = textRe.exec(pl.text))) hits.push(mm[1]);
        attrRe.lastIndex = 0;
        while ((mm = attrRe.exec(pl.text))) hits.push(mm[2]);
      } else {
        let mm;
        tsRe.lastIndex = 0;
        while ((mm = tsRe.exec(pl.text))) hits.push(mm[1]);
      }
      const anchor = anchorOf(pl.text);
      for (const hstr of hits) {
        const text = hstr.replace(/\{\{[^}]*\}\}/g, " ").replace(/\s+/g, " ").trim();
        if (!looksLikeText(text)) continue;
        const renameFrom = anchor && minusAnchors.has(anchor) ? anchor : "";
        found.push({
          file: rel,
          line: pl.line,
          en: text,
          anchor,
          possibleRename: !!renameFrom,
          renameLine: renameFrom ? minusAnchors.get(renameFrom).trim() : "",
        });
      }
    }
  }
}
// --- ключи и фрагменты ------------------------------------------------------
const used = new Set(existing.map(([k]) => k));
const seen = new Set();
const entries = [];
for (const f of found) {
  const n = norm(f.en);
  if (seen.has(n)) continue;
  seen.add(n);
  const reuse = byValue.get(n);
  if (reuse) {
    entries.push({ key: reuse, en: f.en, file: f.file, line: f.line, reused: true, anchor: f.anchor, possibleRename: f.possibleRename, renameLine: f.renameLine });
    continue;
  }
  const ns = namespaceOf(f.file);
  let base = ns + "." + slugOf(f.en);
  let key = base;
  let i = 2;
  while (used.has(key)) { key = base + i; i++; }
  used.add(key);
  entries.push({ key, en: f.en, file: f.file, line: f.line, reused: false, anchor: f.anchor, possibleRename: f.possibleRename, renameLine: f.renameLine });
}

const byNs = new Map();
for (const e of entries) {
  if (e.reused) continue;
  const ns = e.key.split(".")[0];
  if (!byNs.has(ns)) byNs.set(ns, []);
  byNs.get(ns).push({ key: e.key, en: e.en, ru: e.en });
}

const report = {
  base: args.base,
  head: args.head,
  filesChanged: files.length,
  candidates: found.length,
  uniqueStrings: entries.length,
  reusedKeys: entries.filter((e) => e.reused).length,
  newKeys: entries.filter((e) => !e.reused).length,
  possibleRenames: entries.filter((e) => !e.reused && e.possibleRename).length,
  fragmentsWritten: [],
  entries,
};

if (!args.dry) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const [ns, items] of byNs) {
    const name = "i18n-frag-auto-" + ns + ".json";
    fs.writeFileSync(path.join(outDir, name), JSON.stringify(items, null, 2) + "\n", "utf8");
    report.fragmentsWritten.push(name);
  }
  const rp = args.report ? path.resolve(args.report) : path.join(outDir, "i18n-discover-report.json");
  fs.writeFileSync(rp, JSON.stringify(report, null, 2) + "\n", "utf8");
}
console.log(JSON.stringify({
  base: report.base,
  head: report.head,
  filesChanged: report.filesChanged,
  candidates: report.candidates,
  uniqueStrings: report.uniqueStrings,
  reusedKeys: report.reusedKeys,
  newKeys: report.newKeys,
  possibleRenames: report.possibleRenames,
  fragmentsWritten: report.fragmentsWritten,
}, null, 2));