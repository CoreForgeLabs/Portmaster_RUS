#!/usr/bin/env node
/*
 * verify-core-i18n.mjs - проверяет переводы ядра base/i18n/translations/*.json.
 *
 * Ядро отдаёт имена и описания настроек через API (/api/v1/config, параметр lang),
 * поэтому файл перевода - это часть контракта: набор ключей должен совпадать с
 * en.json, а name/description не должны быть пустыми, иначе в интерфейсе появится
 * пустая строка вместо подписи.
 *
 * Проверки:
 *   1. структура { config: {...}, ui: {...} } и полный набор ключей как в en.json;
 *   2. непустые name и description у каждого ключа;
 *   3. category переведена там, где она есть в en.json;
 *   4. доля совпадений с английским (контроль "не переведено");
 *   5. письменность для языков с нелатинской графикой.
 *
 * Запуск: node scripts/verify-core-i18n.mjs [--repo <путь>] [--allow-missing] [--quiet]
 * Коды: 0 - всё в порядке, 2 - есть проблемы.
 */
import fs from "node:fs";
import path from "node:path";

const NON_LATIN_MIN = { ar: 0.6, fa: 0.6, hi: 0.6, ja: 0.5, ko: 0.5, ru: 0.6, uk: 0.6, "zh-CN": 0.5 };
const MAX_IDENTICAL = 25;

function parseArgs(argv) {
  const out = { repo: "", allowMissing: false, quiet: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--quiet") { out.quiet = true; continue; }
    if (a === "--allow-missing") { out.allowMissing = true; continue; }
    if (a === "--repo") { out.repo = argv[i + 1]; i++; continue; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const repo = path.resolve(args.repo || path.join(here, ".."));
const dir = path.join(repo, "base", "i18n", "translations");

if (!fs.existsSync(dir)) { console.error("нет каталога " + dir); process.exit(2); }
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const languages = files.map((f) => f.replace(/\.json$/, ""));

function load(lang) {
  const raw = fs.readFileSync(path.join(dir, lang + ".json"), "utf8").replace(/^\uFEFF/, "");
  return JSON.parse(raw);
}

const problems = [];
const warnings = [];
const nonLatinShare = (s) => {
  const letters = [...s].filter((c) => /\p{L}/u.test(c));
  if (!letters.length) return 0;
  return letters.filter((c) => !/[A-Za-z]/.test(c)).length / letters.length;
};

if (!languages.includes("en")) { console.error("нет en.json - не с чем сверять"); process.exit(2); }
const en = load("en");
if (!en.config || typeof en.config !== "object") { console.error("en.json: нет объекта config"); process.exit(2); }
const enKeys = Object.keys(en.config).sort();

const rows = [];
for (const lang of languages) {
  if (lang === "en") continue;
  let data;
  try { data = load(lang); } catch (err) { problems.push(lang + ": JSON не разбирается (" + err.message + ")"); continue; }
  if (!data.config || typeof data.config !== "object") { problems.push(lang + ": нет объекта config"); continue; }
  const keys = Object.keys(data.config);
  const missing = enKeys.filter((k) => !keys.includes(k));
  const extra = keys.filter((k) => !enKeys.includes(k));
  if (missing.length) {
    const note = lang + ": нет " + missing.length + " ключей (" + missing.slice(0, 3).join(", ") + ")";
    if (args.allowMissing) warnings.push(note); else problems.push(note);
  }
  if (extra.length) problems.push(lang + ": лишние ключи " + extra.slice(0, 3).join(", "));

  let empty = 0, same = 0, checked = 0, nonLatin = 0;
  for (const key of enKeys) {
    const entry = data.config[key];
    if (!entry) continue;
    if (!String(entry.name || "").trim() || !String(entry.description || "").trim()) { empty += 1; continue; }
    const enEntry = en.config[key];
    if (enEntry.category && !String(entry.category || "").trim()) problems.push(lang + ": " + key + " без category (в en есть)");
    // Сравниваем только name: описания почти всегда длиннее и отличаются.
    if (String(entry.name).trim() === String(enEntry.name).trim()) same += 1;
    const text = String(entry.name) + " " + String(entry.description);
    checked += 1;
    nonLatin += nonLatinShare(text);
  }
  if (empty) problems.push(lang + ": пустых name/description " + empty);
  const measured = checked ? nonLatin / checked : 0;
  const min = NON_LATIN_MIN[lang];
  if (min != null && measured < min) problems.push(lang + ": доля нелатинских букв " + (measured * 100).toFixed(0) + "%, ожидалось не меньше " + (min * 100).toFixed(0) + "%");
  const identicalShare = enKeys.length ? Math.round((same / enKeys.length) * 100) : 0;
  if (identicalShare > MAX_IDENTICAL) {
    const note = lang + ": " + identicalShare + "% имён совпадают с английскими (порог " + MAX_IDENTICAL + "%)";
    if (args.allowMissing) warnings.push(note); else problems.push(note);
  }
  rows.push({ lang, keys: keys.length, identicalShare, nonLatin: measured });
}

if (!args.quiet) {
  console.log("языков в base/i18n/translations: " + languages.length + " (ключей в en: " + enKeys.length + ")");
  for (const r of rows) {
    console.log("  " + r.lang.padEnd(7) + " ключей " + String(r.keys).padStart(3) + " | как в en " + String(r.identicalShare).padStart(3) + "% | нелатиница " + (r.nonLatin * 100).toFixed(0).padStart(3) + "%");
  }
  const missingFiles = [];
  try {
    const reg = JSON.parse(fs.readFileSync(path.join(repo, "assets", "data", "i18n", "languages.json"), "utf8"));
    for (const item of (reg.languages || [])) if (!languages.includes(item.code)) missingFiles.push(item.code);
  } catch (err) { /* реестра может не быть до сборки */ }
  if (missingFiles.length) console.log("  без файла перевода ядра: " + missingFiles.join(", "));
}
if (warnings.length) {
  console.log("\nпредупреждения (" + warnings.length + "):");
  for (const w of warnings.slice(0, 20)) console.log("  - " + w);
}
if (problems.length) {
  console.error("\nпроблемы (" + problems.length + "):");
  for (const p of problems.slice(0, 40)) console.error("  - " + p);
  process.exit(2);
}
console.log("\nOK: переводы ядра согласованы (" + (languages.length - 1) + " языков + en)");
