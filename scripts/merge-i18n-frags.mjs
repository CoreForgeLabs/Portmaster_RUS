#!/usr/bin/env node
/**
 * merge-i18n-frags.mjs — слияние фрагментов переводов в основные словари.
 *
 * Каждый фрагмент — JSON-массив объектов { "key": "ns.key", "en": "...", "ru": "..." }.
 * Ключи с точками создают вложенность, ключи со слэшами (config.filter/enable.name)
 * остаются одним сегментом — как и в самих словарях.
 *
 * Использование:
 *   node scripts/merge-i18n-frags.mjs <каталог-с-фрагментами> [--dry]
 *
 * После слияния копия словарей в desktop/angular/src/assets/i18n обновляется
 * автоматически (этот каталог в .gitignore, его создаёт сборка).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "..");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const fragDir = path.resolve(args[0] || path.join(repo, "..", "work"));
const dryRun = process.argv.includes("--dry");

function getPath(obj, dotted) {
  let cur = obj;
  for (const part of dotted.split(".")) {
    if (typeof cur !== "object" || cur === null) return undefined;
    cur = cur[part];
  }
  return cur;
}

function setPath(obj, dotted, value) {
  const parts = dotted.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== "object" || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function leaves(obj, prefix = "", acc = []) {
  for (const [key, value] of Object.entries(obj)) {
    const k = prefix ? prefix + "." + key : key;
    if (value && typeof value === "object") leaves(value, k, acc);
    else acc.push(k);
  }
  return acc;
}

if (!fs.existsSync(fragDir)) {
  console.error("нет каталога с фрагментами: " + fragDir);
  process.exit(1);
}

const canonical = path.join(repo, "assets", "data", "i18n");
const en = JSON.parse(fs.readFileSync(path.join(canonical, "en.json"), "utf8"));
const ru = JSON.parse(fs.readFileSync(path.join(canonical, "ru.json"), "utf8"));

const frags = fs.readdirSync(fragDir).filter((f) => /^i18n-frag-.*\.json$/.test(f)).sort();
const overwriteEn = process.argv.includes("--overwrite-en");
const report = { fragDir, fragments: frags, added: 0, unchanged: 0, skippedEn: [], conflicts: [] };

for (const frag of frags) {
  let items;
  try {
    items = JSON.parse(fs.readFileSync(path.join(fragDir, frag), "utf8"));
  } catch (err) {
    report.conflicts.push(frag + ": ошибка разбора JSON — " + err.message);
    continue;
  }
  if (!Array.isArray(items)) {
    report.conflicts.push(frag + ": ожидался массив");
    continue;
  }
  for (const item of items) {
    if (!item || typeof item.key !== "string" || typeof item.en !== "string" || typeof item.ru !== "string") {
      report.conflicts.push(frag + ": некорректная запись " + JSON.stringify(item).slice(0, 120));
      continue;
    }
    const oldEn = getPath(en, item.key);
    const oldRu = getPath(ru, item.key);
    // Английский текст существующих ключей не меняем: цель форка — русская
    // локализация, английский UI должен остаться таким, как в апстриме.
    let enValue = item.en;
    if (oldEn !== undefined && oldEn !== item.en) {
      if (overwriteEn) {
        report.conflicts.push("en: " + item.key + " было=" + JSON.stringify(oldEn) + " стало=" + JSON.stringify(item.en));
      } else {
        report.skippedEn.push(item.key + ": " + JSON.stringify(oldEn) + " (фрагмент предлагал " + JSON.stringify(item.en) + ")");
        enValue = oldEn;
      }
    }
    if (oldRu !== undefined && oldRu !== item.ru) {
      report.conflicts.push("ru (заменено): " + item.key + " было=" + JSON.stringify(oldRu) + " стало=" + JSON.stringify(item.ru));
    }
    setPath(en, item.key, enValue);
    setPath(ru, item.key, item.ru);
    if (oldEn === undefined) report.added++;
    else report.unchanged++;
  }
}

if (!dryRun) {
  fs.writeFileSync(path.join(canonical, "en.json"), JSON.stringify(en, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(canonical, "ru.json"), JSON.stringify(ru, null, 2) + "\n", "utf8");
  const copy = path.join(repo, "desktop", "angular", "src", "assets", "i18n");
  fs.mkdirSync(copy, { recursive: true });
  fs.copyFileSync(path.join(canonical, "en.json"), path.join(copy, "en.json"));
  fs.copyFileSync(path.join(canonical, "ru.json"), path.join(copy, "ru.json"));
}

const enL = leaves(en);
const ruL = new Set(leaves(ru));
report.enKeys = enL.length;
report.ruKeys = ruL.size;
report.missingInRu = enL.filter((k) => !ruL.has(k));
report.extraInRu = [...ruL].filter((k) => !enL.includes(k));
console.log(JSON.stringify({ ...report, missingInRu: report.missingInRu.slice(0, 20), extraInRu: report.extraInRu.slice(0, 20) }, null, 2));
if (report.conflicts.length) process.exitCode = 2;
