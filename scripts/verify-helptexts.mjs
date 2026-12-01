#!/usr/bin/env node
/*
 * verify-helptexts.mjs - проверяет словари подсказок assets/data/helptexts/<lang>.json.
 *
 * Что проверяет:
 *   1. набор ключей и вложенность совпадают с en.json (эталон);
 *   2. нет пустых значений;
 *   3. служебные поля не переведены: url, urlText-ссылки, nextKey;
 *   4. доля значений, совпадающих с английскими, - для контроля "не переведено";
 *   5. для языков с нелатинской письменностью (ar, fa, hi, ja, ko, ru, uk, zh-CN)
 *      доля нелатинских букв должна быть выше порога: иначе файл просто скопирован из en.
 *
 * Запуск: node scripts/verify-helptexts.mjs [--repo <путь>] [--max-identical 30] [--quiet]
 * Коды: 0 - всё в порядке, 2 - есть проблемы.
 */
import fs from "node:fs";
import path from "node:path";

const NON_LATIN_MIN = { ar: 0.6, fa: 0.6, hi: 0.6, ja: 0.5, ko: 0.5, ru: 0.6, uk: 0.6, "zh-CN": 0.5 };
// Поля-идентификаторы: их значения - машинные, перевод здесь всегда ошибка.
const KEEP_AS_IS = ["nextKey", "Type", "Payload"];

function parseArgs(argv) {
  const out = { repo: "", maxIdentical: 30, quiet: false, allowMissing: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--quiet") { out.quiet = true; continue; }
    if (a === "--allow-missing") { out.allowMissing = true; continue; }
    if (a === "--repo") { out.repo = argv[i + 1]; i++; continue; }
    if (a === "--max-identical") { out.maxIdentical = Number(argv[i + 1]); i++; continue; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const repo = path.resolve(args.repo || path.join(here, ".."));
const dir = path.join(repo, "assets", "data", "helptexts");

function flatten(obj, prefix, acc) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? prefix + "." + k : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flatten(v, key, acc);
    else acc.push([key, String(v)]);
  }
  return acc;
}
const leafName = (key) => key.slice(key.lastIndexOf(".") + 1);

if (!fs.existsSync(dir)) { console.error("нет каталога " + dir); process.exit(2); }
const enPath = path.join(dir, "en.json");
if (!fs.existsSync(enPath)) { console.error("нет эталона " + enPath); process.exit(2); }
const en = new Map(flatten(JSON.parse(fs.readFileSync(enPath, "utf8")), "", []));
const languages = fs.readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "en.json").map((f) => f.replace(/\.json$/, "")).sort();

const problems = [];
const warnings = [];
const nonLatinShare = (s) => {
  const letters = [...s].filter((c) => /\p{L}/u.test(c));
  if (!letters.length) return 0;
  return letters.filter((c) => !/[A-Za-z]/.test(c)).length / letters.length;
};

const rows = [];
for (const lang of languages) {
  const file = path.join(dir, lang + ".json");
  let parsed;
  try { parsed = JSON.parse(fs.readFileSync(file, "utf8")); } catch (err) { problems.push(lang + ": JSON не разбирается (" + err.message + ")"); continue; }
  const map = new Map(flatten(parsed, "", []));
  const missing = [...en.keys()].filter((k) => !map.has(k));
  const extra = [...map.keys()].filter((k) => !en.has(k));
  // В недельной синхронизации новая тема апстрима ещё не переведена: --allow-missing
  // делает это предупреждением, чтобы обновление не блокировалось (перевод догоняет).
  if (missing.length) {
    const note = lang + ": нет " + missing.length + " ключей, например " + missing.slice(0, 3).join(", ");
    if (args.allowMissing) warnings.push(note); else problems.push(note);
  }
  if (extra.length) problems.push(lang + ": лишние ключи " + extra.slice(0, 3).join(", "));
  let empty = 0, same = 0, checked = 0, nonLatin = 0;
  for (const [key, enValue] of en) {
    const value = map.get(key);
    if (value == null) continue;
    if (!value.trim()) { empty += 1; continue; }
    if (KEEP_AS_IS.includes(leafName(key)) && value !== enValue) problems.push(lang + ": " + key + " должен остаться без изменений");
    if (/^url$/i.test(leafName(key)) && value !== enValue) problems.push(lang + ": " + key + " (ссылка) изменён");
    if (value.trim() === enValue.trim()) same += 1;
    if (enValue.trim().length > 8) { checked += 1; nonLatin += nonLatinShare(value); }
  }
  if (empty) problems.push(lang + ": пустых значений " + empty);
  const measured = checked ? nonLatin / checked : 0;
  const min = NON_LATIN_MIN[lang];
  if (min != null && measured < min) problems.push(lang + ": доля нелатинских букв " + (measured * 100).toFixed(0) + "%, ожидалось не меньше " + (min * 100).toFixed(0) + "% (похоже, текст не переведён)");
  const identicalShare = en.size ? (same / en.size) * 100 : 0;
  if (identicalShare > args.maxIdentical && !args.allowMissing) problems.push(lang + ": " + identicalShare.toFixed(0) + "% значений совпадают с английскими (порог " + args.maxIdentical + "%)");
  rows.push({ lang, keys: map.size, same, identicalShare, nonLatin: measured });
}

if (!args.quiet) {
  console.log("эталон en: " + en.size + " значений");
  for (const r of rows) {
    console.log("  " + r.lang.padEnd(7) + " значений " + String(r.keys).padStart(3) +
      " | как в en " + r.identicalShare.toFixed(0).padStart(3) + "%" +
      " | нелатиница " + (r.nonLatin * 100).toFixed(0).padStart(3) + "%");
  }
}

if (warnings.length) {
  console.log("\nпредупреждения (" + warnings.length + "):");
  for (const w of warnings.slice(0, 20)) console.log("  - " + w);
}

if (problems.length) {
  console.error("\nпроблемы (" + problems.length + "):");
  for (const p of problems.slice(0, 40)) console.error("  - " + p);
  if (problems.length > 40) console.error("  ... ещё " + (problems.length - 40));
  process.exit(2);
}
console.log("\nOK: словари подсказок согласованы (" + languages.length + " языков + en)");
process.exit(0);
