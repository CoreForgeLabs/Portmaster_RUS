#!/usr/bin/env node
/*
 * helptexts-to-json.mjs - переносит подсказки интерфейса (helptexts.yaml) в
 * канонические JSON-словари assets/data/helptexts/<lang>.json.
 *
 * Зачем: сейчас UI статически импортирует ровно два YAML-файла (en и ru) и
 * переключатель языков к ним не относится - подсказки всегда остаются на языке,
 * который был при сборке. JSON в assets/data - тот же формат, что у словарей
 * i18n: его можно копировать в сборку шагом build-all.ps1 и подгружать по
 * выбранному языку с откатом на en.
 *
 * Запуск:
 *   node scripts/helptexts-to-json.mjs [--repo <путь>] [--check]
 *     --check  только сравнить, ничего не писать (код 2 при расхождении)
 *
 * Источники:
 *   desktop/angular/src/i18n/helptexts.yaml     -> assets/data/helptexts/en.json
 *   desktop/angular/src/i18n/helptexts.ru.yaml  -> assets/data/helptexts/ru.json
 */
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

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
const repo = path.resolve(args.repo || path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), ".."));
const angularDir = path.join(repo, "desktop", "angular");
const requireFromAngular = createRequire(path.join(angularDir, "package.json"));
const yaml = requireFromAngular("js-yaml");

const jobs = [
  { src: path.join(angularDir, "src", "i18n", "helptexts.yaml"), dst: path.join(repo, "assets", "data", "helptexts", "en.json") },
  { src: path.join(angularDir, "src", "i18n", "helptexts.ru.yaml"), dst: path.join(repo, "assets", "data", "helptexts", "ru.json") },
];

let failed = 0;
for (const job of jobs) {
  if (!fs.existsSync(job.src)) { console.error("нет файла: " + job.src); failed = 1; continue; }
  let parsed;
  try { parsed = yaml.load(fs.readFileSync(job.src, "utf8")); } catch (err) { console.error("не разобрался YAML " + job.src + ": " + err.message); failed = 1; continue; }
  if (!parsed || typeof parsed !== "object") { console.error("YAML не стал объектом: " + job.src); failed = 1; continue; }
  const json = JSON.stringify(parsed, null, 2) + "\n";
  const rel = path.relative(repo, job.dst);
  if (args.check) {
    const current = fs.existsSync(job.dst) ? fs.readFileSync(job.dst, "utf8") : "";
    const same = current === json;
    console.log((same ? "OK   " : "РАСХОЖДЕНИЕ ") + rel);
    if (!same) failed = 2;
    continue;
  }
  fs.mkdirSync(path.dirname(job.dst), { recursive: true });
  fs.writeFileSync(job.dst, json, "utf8");
  const keys = Object.keys(parsed).length;
  console.log("записан " + rel + " (" + keys + " записей, " + json.length + " б)");
}
process.exitCode = failed;
