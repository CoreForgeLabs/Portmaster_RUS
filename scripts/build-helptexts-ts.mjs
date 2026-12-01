#!/usr/bin/env node
/*
 * build-helptexts-ts.mjs - собирает desktop/angular/src/i18n/helptexts.generated.ts
 * из канонических словарей подсказок assets/data/helptexts/<lang>.json.
 *
 * Зачем: раньше UI статически импортировал ровно два YAML (en и ru), поэтому при
 * выборе любого другого языка подсказки оставались английскими. Теперь все
 * словари попадают в один сгенерированный модуль, а сервис подсказок выбирает
 * язык по текущей локали с откатом на en.
 *
 * Запуск: node scripts/build-helptexts-ts.mjs [--repo <путь>] [--check]
 *   --check  не писать файл, а только проверить, что он совпадает с JSON (код 2 при расхождении)
 */
import fs from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const out = { repo: "", check: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--check") { out.check = true; continue; }
    if (a === "--repo") { out.repo = argv[i + 1]; i++; continue; }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const repo = path.resolve(args.repo || path.join(here, ".."));
const srcDir = path.join(repo, "assets", "data", "helptexts");
const dstFile = path.join(repo, "desktop", "angular", "src", "i18n", "helptexts.generated.ts");

if (!fs.existsSync(srcDir)) { console.error("нет каталога " + srcDir); process.exit(2); }
const files = fs.readdirSync(srcDir).filter((f) => f.endsWith(".json")).sort();
const langs = files.map((f) => f.replace(/\.json$/, ""));
if (!langs.includes("en")) { console.error("нет en.json - без эталона модуль не собрать"); process.exit(2); }

// Дозаполнение: апстрим мог добавить новую тему подсказки, а переведённые языки
// её ещё не знают. Подставляем английский текст (интерфейс не останется с пустым
// местом) и печатаем, что именно ждёт перевода.
function fillMissing(target, source, prefix) {
  const filled = [];
  for (const [k, v] of Object.entries(source)) {
    const key = prefix ? prefix + "." + k : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      if (!target[k] || typeof target[k] !== "object" || Array.isArray(target[k])) target[k] = {};
      filled.push(...fillMissing(target[k], v, key));
    } else if (target[k] === undefined) {
      target[k] = v;
      filled.push(key);
    }
  }
  return filled;
}

const enData = JSON.parse(fs.readFileSync(path.join(srcDir, "en.json"), "utf8"));
const parts = [];
let totalFilled = 0;
for (const lang of langs) {
  const data = JSON.parse(fs.readFileSync(path.join(srcDir, lang + ".json"), "utf8"));
  if (lang !== "en") {
    const added = fillMissing(data, enData, "");
    if (added.length) {
      totalFilled += added.length;
      console.log("дозаполнено из en: " + lang + " (" + added.length + " значений): " + added.slice(0, 4).join(", ") + (added.length > 4 ? ", ..." : ""));
    }
  }
  parts.push("  " + JSON.stringify(lang) + ": " + JSON.stringify(data, null, 2).split("\n").join("\n  "));
}

const body = [
  "/* eslint-disable */",
  "// ФАЙЛ СГЕНЕРИРОВАН: scripts/build-helptexts-ts.mjs из assets/data/helptexts/*.json.",
  "// Руками не править. Правьте JSON (или YAML-источник en/ru) и запустите скрипт заново.",
  "// Сгенерировано: " + new Date().toISOString().slice(0, 19) + "Z, языков: " + langs.length,
  "export type HelpTextEntry = { title?: string; content?: string; url?: string; urlText?: string; nextKey?: string; [key: string]: any };",
  "export type HelpTextsMap = { [topic: string]: HelpTextEntry };",
  "",
  "export const HELPTEXT_LANGUAGES: string[] = " + JSON.stringify(langs) + ";",
  "",
  "export const HELPTEXTS: { [lang: string]: HelpTextsMap } = {",
  parts.join(",\n"),
  "};",
  "",
  "export function getHelpTextsFor(lang: string): HelpTextsMap {",
  "  return HELPTEXTS[lang] || HELPTEXTS['en'];",
  "}",
  "",
].join("\n");

if (args.check) {
  const current = fs.existsSync(dstFile) ? fs.readFileSync(dstFile, "utf8") : "";
  const strip = (s) => s.split("\n").filter((l) => !l.startsWith("// Сгенерировано:")).join("\n");
  const same = strip(current) === strip(body);
  console.log((same ? "OK   " : "РАСХОЖДЕНИЕ ") + path.relative(repo, dstFile) + " (языков: " + langs.length + ")");
  process.exit(same ? 0 : 2);
}

fs.writeFileSync(dstFile, body, "utf8");
if (totalFilled) console.log("дозаполнено английским всего: " + totalFilled + " значений - это задание для перевода");
console.log("записан " + path.relative(repo, dstFile) + ": языков " + langs.length + " (" + langs.join(", ") + "), " + body.length + " б");
