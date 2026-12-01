#!/usr/bin/env node
/*
 * verify-i18n-gate.mjs - обёртка над scripts/verify-i18n.mjs, у которой есть КОДЫ ВОЗВРАТА.
 *
 * Почему нужна: verify-i18n.mjs только печатает JSON и ВСЕГДА выходит с кодом 0
 * (проверено: exit=0 при identicalCount=14). Как гейт в автоматической сборке он
 * бесполезен - пайплайн не заметит, что ключи разъехались.
 *
 * Запуск:
 *   node scripts/verify-i18n-gate.mjs --repo <путь> [--max-identical 40] [--json]
 *
 * Коды: 0 - ок, 1 - есть нарушения, 2 - не удалось выполнить проверку
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

function parseArgs(argv) {
  const out = { repo: process.cwd(), maxIdentical: 40, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") { out.json = true; continue; }
    if (a === "--repo") { out.repo = argv[++i]; continue; }
    if (a === "--max-identical") { out.maxIdentical = parseInt(argv[++i], 10); continue; }
  }
  return out;
}
const args = parseArgs(process.argv.slice(2));
const repo = path.resolve(args.repo);
const script = path.join(repo, "scripts", "verify-i18n.mjs");
if (!fs.existsSync(script)) {
  console.error("нет " + script);
  process.exit(2);
}
const res = spawnSync(process.execPath, [script, "--json"], { cwd: repo, encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
if (res.status !== 0) {
  console.error("verify-i18n.mjs упал: " + (res.stderr || res.stdout));
  process.exit(2);
}
let data;
try {
  data = JSON.parse(res.stdout);
} catch (err) {
  console.error("не удалось разобрать JSON от verify-i18n.mjs: " + err.message);
  process.exit(2);
}

// verify-i18n.mjs отдаёт отчёт с массивом languages[]; плоских счётчиков по ru в нём нет,
// поэтому считаем сводку здесь (плейсхолдеры - по всем языкам, остальное - по ru).
const langs = data.languages || [];
const ruLang = langs.find((l) => l.code === "ru") || {};
const sumBy = (field) => langs.reduce((acc, l) => acc + (l[field] || 0), 0);
data.en = ((langs.find((l) => l.code === "en") || {}).keys) || 0;
data.ru = ruLang.keys || 0;
data.missingInRuCount = ruLang.missingCount || 0;
data.missingInRu = ruLang.missing || [];
data.extraInRuCount = ruLang.extraCount || 0;
data.extraInRu = ruLang.extra || [];
data.emptyRuCount = ruLang.emptyCount || 0;
data.identicalCount = ruLang.identicalCount || 0;
data.placeholderMismatchCount = sumBy("placeholderMismatchCount");
data.placeholderMismatch = langs.flatMap((l) => (l.placeholderMismatch || []).map((x) => l.code + ": " + x));
data.referencedButMissing = data.referencedButMissing || [];
data.referencedButMissingCount = data.referencedButMissing.length;

const problems = [];
function must(cond, message) { if (!cond) problems.push(message); }
must(data.missingInRuCount === 0, "не переведено ключей: " + data.missingInRuCount + " (пример: " + (data.missingInRu || []).slice(0, 5).join(", ") + ")");
must(data.extraInRuCount === 0, "лишних ключей в ru.json: " + data.extraInRuCount + " (пример: " + (data.extraInRu || []).slice(0, 5).join(", ") + ")");
must(data.placeholderMismatchCount === 0, "несовпадение плейсхолдеров: " + data.placeholderMismatchCount + " (" + (data.placeholderMismatch || []).slice(0, 5).join("; ") + ")");
must(data.referencedButMissingCount === 0, "ключи используются в коде, но отсутствуют в словарях: " + data.referencedButMissingCount + " (" + (data.referencedButMissing || []).slice(0, 5).join(", ") + ")");
must(data.emptyRuCount === 0, "пустых переводов: " + data.emptyRuCount);
must(data.identicalCount <= args.maxIdentical, "ru совпадает с en у " + data.identicalCount + " ключей, порог " + args.maxIdentical + " (вероятно, непереведённые строки)");

const summary = {
  en: data.en,
  ru: data.ru,
  missingInRu: data.missingInRuCount,
  extraInRu: data.extraInRuCount,
  emptyRu: data.emptyRuCount,
  identical: data.identicalCount,
  maxIdentical: args.maxIdentical,
  placeholderMismatch: data.placeholderMismatchCount,
  referencedButMissing: data.referencedButMissingCount,
  deadKeys: data.deadKeyCount,
  ok: problems.length === 0,
  problems,
};
if (args.json) console.log(JSON.stringify(summary, null, 2));
else {
  console.log("verify-i18n-gate: en=" + summary.en + " ru=" + summary.ru + " identical=" + summary.identical + "/" + summary.maxIdentical);
  for (const p of problems) console.log("  FAIL: " + p);
  if (!problems.length) console.log("  OK: все проверки пройдены");
}
process.exit(problems.length ? 1 : 0);
