#!/usr/bin/env node
/**
 * verify-i18n.mjs — проверка словарей интерфейса для всех языков.
 *
 * Что проверяет:
 *  - есть ли в каждом языке все ключи английского словаря (структурный дрейф);
 *  - пустые значения и значения, оставшиеся английскими (кроме терминов);
 *  - совпадение плейсхолдеров {{ ... }} с английским оригиналом;
 *  - ключи, которые встречаются в шаблонах/коде, но отсутствуют в словарях;
 *  - «мёртвые» ключи, на которые никто не ссылается;
 *  - паритет файлов хелптекстов (helptexts*.yaml).
 *
 * Использование:
 *   node scripts/verify-i18n.mjs                 # отчёт, всегда exit 0 (для людей)
 *   node scripts/verify-i18n.mjs --strict        # exit 1 при реальных проблемах
 *   node scripts/verify-i18n.mjs --min-coverage=80 --strict
 *   node scripts/verify-i18n.mjs --json          # только JSON
 *
 * В --strict ошибкой считаются: пропавшие ключи, пустые значения, разъехавшиеся
 * плейсхолдеры, ссылки на несуществующие ключи и (опционально) покрытие ниже
 * --min-coverage. Частичный перевод без --min-coverage ошибкой не считается:
 * такие языки допустимы, недостающие строки берутся из английского.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_LANGUAGE } from './languages.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const i18nDir = path.join(repo, 'assets', 'data', 'i18n');

const argv = process.argv.slice(2);
const jsonOnly = argv.includes('--json');
const strict = argv.includes('--strict');
const minCoverageArg = argv.find(a => a.startsWith('--min-coverage='));
const minCoverage = minCoverageArg ? Number(minCoverageArg.split('=')[1]) : null;

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function leaves(obj, prefix = '', acc = new Map()) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) leaves(v, key, acc);
    else acc.set(key, v);
  }
  return acc;
}

const placeholders = (s) =>
  (String(s).match(/\{\{[^}]*\}\}/g) || []).map(x => x.replace(/\s/g, '')).sort().join(',');

const enL = leaves(readJson(path.join(i18nDir, DEFAULT_LANGUAGE + '.json')));

// какие ключи вообще используются в коде (статически)
function walk(dir, cb) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!['node_modules', 'dist', 'dist-lib', '.angular', 'assets'].includes(e.name)) walk(p, cb);
    } else cb(p);
  }
}
const refs = new Map();
const addRef = (k, where) => { const s = refs.get(k) || new Set(); s.add(where); refs.set(k, s); };
// Ссылки из выражений перед | translate. Они шире, чем addRef: в окно выражения
// может попасть и не-ключ, поэтому мёртвые ключи считаются по ним, а проверка
// «ссылки на несуществующие ключи» - по строгим совпадениям refs.
const refsInExpressions = new Map();
const addRefWide = (k, where) => { const s = refsInExpressions.get(k) || new Set(); s.add(where); refsInExpressions.set(k, s); };
// Пайп translate в любом месте строки: нужен, чтобы найти литералы, которые
// стоят не рядом с ним, а в начале выражения:
//   {{ (x ? 'a' : 'b') | translate }}   [prop]="cond ? 'a' : 'b' | translate"
// Простое совпадение "литерал + пайп" их не видит, из-за чего живые ключи
// тернарников попадали в мёртвые.
const pipeTailRe = /\|\s*translate\b/g;
const keyLiteralRe = /["'\x60]([A-Za-z0-9_][A-Za-z0-9_.\/-]{1,})["'\x60]/g;
const EXPR_WINDOW = 400;
const EXPR_MARKERS = ['{{', '="', "='", '=', '}}'];
// Начало выражения-биндинга, в котором стоит пайп: отрезаем всё до последней
// границы {{ ... }}, кавычки атрибута или знака равенства.
function expressionHead(text, pipeIndex) {
  const head = text.slice(Math.max(0, pipeIndex - EXPR_WINDOW), pipeIndex);
  let cut = 0;
  for (const marker of EXPR_MARKERS) {
    const i = head.lastIndexOf(marker);
    if (i >= 0) cut = Math.max(cut, i + marker.length);
  }
  return head.slice(cut);
}
const pipeRe = /["'\x60]([A-Za-z0-9_][A-Za-z0-9_.\/-]{1,})["'\x60]\s*\|\s*translate/g;
const callRe = /translate\s*\.\s*(?:instant|get|stream)\s*\(\s*["'\x60]([^"'\x60]+)["'\x60]/g;
walk(path.join(repo, 'desktop', 'angular', 'src'), (p) => {
  if (!/\.(html|ts)$/.test(p)) return;
  const rel = path.relative(repo, p);
  const s = fs.readFileSync(p, 'utf8');
  let m;
  while ((m = pipeRe.exec(s))) { addRef(m[1], rel); addRefWide(m[1], rel); }
  // Литералы-ключи в выражении перед пайпом: тернарники, скобки, конкатенации.
  let t;
  while ((t = pipeTailRe.exec(s))) {
    const head = expressionHead(s, t.index);
    let k;
    while ((k = keyLiteralRe.exec(head))) addRefWide(k[1], rel);
  }
  while ((m = callRe.exec(s))) { addRef(m[1], rel); addRefWide(m[1], rel); }
});

// Ключи, которые собираются в рантайме из настроек/перечислений: статически не видны.
const dynamicPrefixes = [
  'config.',
  'configValues.',
  'configUnits.',
  'settings.category.',
  'settings.subsystem.',
  'support.',
  'folderExclusions.',
  'apps.deleteSelectedProfiles.',
  'features.',
  // netquery/utils.ts собирает "connectionFields." + ключ поля соединения
  'connectionFields.',
  // netquery.component.html: 'monitor.results.' + pluralForm(count)
  'monitor.results.',
  // validation-error.ts: 'config.errors.' + код ошибки ядра (base/config/errcode.go)
  'config.errors.',
];
// Ключи, которые используются, но собираются в константу и рендерятся переменной
// (exit.service.ts -> app.component.html): статический поиск их не видит.
const dynamicKeys = ['nav.connectingToPortmaster', 'nav.restartingPortmaster'];
const isDynamicOk = (k) => dynamicKeys.includes(k) || dynamicPrefixes.some((prefix) => k.startsWith(prefix));
const isReferenced = (k) =>
  k.endsWith('.') ? [...enL.keys()].some((x) => x.startsWith(k)) : enL.has(k);
const referencedButMissing = [...refs.keys()].filter((k) => !isReferenced(k) && !isDynamicOk(k));
const deadKeys = [...enL.keys()].filter((k) => !refsInExpressions.has(k) && !isDynamicOk(k));

// языки: все словари каталога, кроме служебного реестра
const codes = fs.readdirSync(i18nDir)
  .filter(f => f.endsWith('.json') && f !== 'languages.json')
  .map(f => f.slice(0, -5));

const report = {
  languages: [],
  // строгие ссылки: литерал вплотную к пайпу или translate.instant(...)
  referencedKeys: refs.size,
  // все ключи, найденные в выражениях перед | translate (по ним считаются мёртвые)
  referencedKeysInExpressions: refsInExpressions.size,
  referencedButMissing,
};
for (const code of codes.sort((a, b) => (a === DEFAULT_LANGUAGE ? -1 : b === DEFAULT_LANGUAGE ? 1 : a.localeCompare(b)))) {
  const dict = leaves(readJson(path.join(i18nDir, code + '.json')));
  const missing = [...enL.keys()].filter(k => !dict.has(k));
  const extra = [...dict.keys()].filter(k => !enL.has(k));
  const empty = [];
  const identical = [];
  const placeholderMismatch = [];

  for (const [key, value] of dict) {
    const enValue = enL.get(key);
    if (typeof value !== 'string' || value.trim() === '') { empty.push(key); continue; }
    if (enValue === value) identical.push(key);
    else if (placeholders(enValue) !== placeholders(value)) placeholderMismatch.push(key);
  }

  const translated = [...enL.keys()].filter(k => {
    const v = dict.get(k);
    return typeof v === 'string' && v.trim() !== '' && v !== enL.get(k);
  }).length;
  const coverage = code === DEFAULT_LANGUAGE ? 100 : (enL.size === 0 ? 0 : Math.round((translated / enL.size) * 100));

  report.languages.push({
    code,
    keys: dict.size,
    coverage,
    missingCount: missing.length,
    missing: missing.slice(0, 25),
    extraCount: extra.length,
    extra: extra.slice(0, 25),
    emptyCount: empty.length,
    empty: empty.slice(0, 15),
    identicalCount: identical.length,
    identical: identical.slice(0, 15),
    placeholderMismatchCount: placeholderMismatch.length,
    placeholderMismatch: placeholderMismatch.slice(0, 15),
  });
}

// хелптексты: паритет ключей между языками
const helpDir = path.join(repo, 'desktop', 'angular', 'src', 'i18n');
const helpFiles = fs.existsSync(helpDir)
  ? fs.readdirSync(helpDir).filter(f => /^helptexts(\.[a-zA-Z-]+)?\.yaml$/.test(f)).sort()
  : [];
// подсказки: канонические JSON по языкам (источник правды) + YAML-источники en/ru.
// Проверка структуры живёт в scripts/verify-helptexts.mjs, здесь - сводка по языкам:
// сколько языков покрыто и насколько текст отличается от английского.
const helpJsonDir = path.join(repo, 'assets', 'data', 'helptexts');
const helpJsonLangs = fs.existsSync(helpJsonDir)
  ? fs.readdirSync(helpJsonDir).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')).sort()
  : [];
const flattenHelp = (obj, prefix = '', acc = []) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flattenHelp(v, key, acc);
    else acc.push([key, String(v)]);
  }
  return acc;
};
const helpSummary = [];
let helpEn = new Map();
try {
  if (helpJsonLangs.includes('en')) helpEn = new Map(flattenHelp(JSON.parse(fs.readFileSync(path.join(helpJsonDir, 'en.json'), 'utf8'))));
} catch (err) {
  helpEn = new Map();
}
for (const lang of helpJsonLangs) {
  if (lang === 'en') continue;
  try {
    const map = new Map(flattenHelp(JSON.parse(fs.readFileSync(path.join(helpJsonDir, lang + '.json'), 'utf8'))));
    const same = [...helpEn.keys()].filter(k => map.get(k) === helpEn.get(k)).length;
    helpSummary.push({ code: lang, values: map.size, missing: [...helpEn.keys()].filter(k => !map.has(k)).length, translatedShare: helpEn.size ? Math.round(((helpEn.size - same) / helpEn.size) * 100) : 0 });
  } catch (err) {
    helpSummary.push({ code: lang, error: err.message });
  }
}
const registryCodes = [];
try {
  const reg = JSON.parse(fs.readFileSync(path.join(repo, 'assets', 'data', 'i18n', 'languages.json'), 'utf8'));
  for (const item of (reg.languages || [])) registryCodes.push(item.code);
} catch (err) { /* реестра может не быть до первой сборки */ }
report.helptexts = {
  files: helpFiles,
  jsonLanguages: helpJsonLangs,
  summary: helpSummary,
  withoutTranslation: registryCodes.filter(c => !helpJsonLangs.includes(c)),
};

// переводы настроек ядра: base/i18n/translations/<lang>.json (встраиваются в бинарник)
const coreTrDir = path.join(repo, 'base', 'i18n', 'translations');
const coreTrLangs = fs.existsSync(coreTrDir)
  ? fs.readdirSync(coreTrDir).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')).sort()
  : [];
const coreTrSummary = [];
let coreEnNames = {};
try {
  const coreEn = JSON.parse(fs.readFileSync(path.join(coreTrDir, 'en.json'), 'utf8').replace(/^\uFEFF/, ''));
  coreEnNames = (coreEn && coreEn.config) || {};
} catch (err) { /* до появления файлов нечего сверять */ }
for (const lang of coreTrLangs) {
  if (lang === 'en') continue;
  try {
    const data = JSON.parse(fs.readFileSync(path.join(coreTrDir, lang + '.json'), 'utf8').replace(/^\uFEFF/, ''));
    const cfg = (data && data.config) || {};
    const keys = Object.keys(cfg);
    const missing = Object.keys(coreEnNames).filter(k => !keys.includes(k)).length;
    const empty = keys.filter(k => !String((cfg[k] || {}).name || '').trim() || !String((cfg[k] || {}).description || '').trim()).length;
    const same = keys.filter(k => String((cfg[k] || {}).name || '').trim() === String((coreEnNames[k] || {}).name || '').trim()).length;
    coreTrSummary.push({ code: lang, keys: keys.length, missing, empty, identicalShare: keys.length ? Math.round((same / keys.length) * 100) : 0 });
  } catch (err) {
    coreTrSummary.push({ code: lang, error: err.message });
  }
}
// сверка подписей настроек: ядро (base/i18n/translations) против словарей UI (config.<key>).
// UI не запрашивает config/options?lang=, он берёт подписи из @ngx-translate, поэтому один и
// тот же текст живёт в двух местах. Пропавшая подпись в словаре UI означает английский текст
// в интерфейсе на выбранном языке, поэтому это проблема, а не предупреждение.
const CONFIG_LABELS_IGNORE = new Set(['template/language']);
const normalizeLabel = (s) => String(s || '').trim().toLowerCase();
const coreCfgByLang = {};
for (const lang of coreTrLangs) {
  try {
    coreCfgByLang[lang] = (JSON.parse(fs.readFileSync(path.join(coreTrDir, lang + '.json'), 'utf8').replace(/^\uFEFF/, '')).config) || {};
  } catch (err) { coreCfgByLang[lang] = {}; }
}
const labelSummary = [];
const channelLabelSummary = [];
const labelProblems = [];
for (const lang of coreTrLangs) {
  const uiFile = path.join(repo, 'assets', 'data', 'i18n', lang + '.json');
  if (!fs.existsSync(uiFile)) { labelProblems.push(lang + ': нет словаря UI assets/data/i18n/' + lang + '.json'); continue; }
  let uiCfg = {};
  try { uiCfg = (JSON.parse(fs.readFileSync(uiFile, 'utf8')).config) || {}; } catch (err) { labelProblems.push(lang + ': словарь UI не разбирается (' + err.message + ')'); continue; }
  const coreKeys = Object.keys(coreCfgByLang[lang] || {}).filter(k => !CONFIG_LABELS_IGNORE.has(k));
  const missing = coreKeys.filter(k => !uiCfg[k] || typeof uiCfg[k] !== 'object');
  const empty = coreKeys.filter(k => uiCfg[k] && typeof uiCfg[k] === 'object' && (!String(uiCfg[k].name || '').trim() || !String(uiCfg[k].description || '').trim()));
  const identical = coreKeys.filter(k => uiCfg[k] && normalizeLabel(uiCfg[k].name) === normalizeLabel((coreCfgByLang[lang] || {})[k].name)).length;
  if (missing.length) labelProblems.push(lang + ': в словаре UI нет подписи ' + missing.length + ' настроек (' + missing.slice(0, 3).join(', ') + ')');
  if (empty.length) labelProblems.push(lang + ': в словаре UI пустые name/description у ' + empty.length + ' настроек (' + empty.slice(0, 3).join(', ') + ')');
  // переключатель канала обновлений (наша доработка): подписи значений обязаны быть во всех языках,
  // иначе в списке выбора настроек видны английские community/official/off.
  const channel = uiCfg['core/updateChannel'];
  if (channel && typeof channel === 'object') {
    const wanted = ['community', 'official', 'off'];
    const values = (channel.values && typeof channel.values === 'object') ? channel.values : {};
    const lacking = wanted.filter(v => !String(values[v] || '').trim());
    if (lacking.length) labelProblems.push(lang + ': у переключателя канала нет подписи значений ' + lacking.join(', '));
    channelLabelSummary.push({ code: lang, values: Object.keys(values).length, lacking: lacking.length });
  } else {
    labelProblems.push(lang + ': в словаре UI нет настройки core/updateChannel (переключатель канала)');
  }
  labelSummary.push({ code: lang, checked: coreKeys.length, missing: missing.length, empty: empty.length, identicalShare: coreKeys.length ? Math.round((identical / coreKeys.length) * 100) : 0 });
}

report.coreTranslations = {
  languages: coreTrLangs,
  keyCount: Object.keys(coreEnNames).length,
  summary: coreTrSummary,
  withoutTranslation: registryCodes.filter(c => !coreTrLangs.includes(c)),
  labels: {
    channelValues: channelLabelSummary,
    ignoredKeys: [...CONFIG_LABELS_IGNORE],
    summary: labelSummary,
  },
};

report.deadKeyCount = deadKeys.length;
// Отдаём ВЕСЬ список: машина-потребитель (--json) не должна молча получать
// усечённую выборку. Если появится причина резать - режем и здесь, и в текстовом
// выводе, и ставим deadKeysTruncated: true.
report.deadKeys = deadKeys;
report.deadKeysTruncated = false;

const problems = [];
if (referencedButMissing.length) problems.push('ссылки на отсутствующие ключи: ' + referencedButMissing.length);
for (const lang of report.languages) {
  if (lang.code === DEFAULT_LANGUAGE) continue;
  if (lang.missingCount) problems.push(lang.code + ': нет ключей ' + lang.missingCount);
  // Пустое значение = пустая подпись в интерфейсе (ngx-translate вернёт ""), и это
  // не ловил ни один гейт: у ru пустые проверял только verify-i18n-gate.mjs,
  // у остальных 20 языков - никто.
  if (lang.emptyCount) problems.push(lang.code + ': пустые значения ' + lang.emptyCount);
  if (lang.placeholderMismatchCount) problems.push(lang.code + ': разъехались плейсхолдеры ' + lang.placeholderMismatchCount);
  if (minCoverage !== null && lang.coverage < minCoverage) problems.push(lang.code + ': покрытие ' + lang.coverage + '% < ' + minCoverage + '%');
}
for (const note of labelProblems) problems.push(note);

report.problems = problems;
report.strict = strict;

if (jsonOnly) {
  console.log(JSON.stringify(report, null, 2));
} else {
  console.log('ключей в en: ' + enL.size + ', ссылок в коде: ' + report.referencedKeys);
  console.log('языки:');
  for (const lang of report.languages) {
    const flags = [];
    if (lang.missingCount) flags.push('нет ' + lang.missingCount);
    if (lang.emptyCount) flags.push('не переведено ' + lang.emptyCount);
    if (lang.placeholderMismatchCount) flags.push('плейсхолдеры ' + lang.placeholderMismatchCount);
    console.log('  ' + lang.code.padEnd(7) + String(lang.coverage).padStart(3) + '%  ключей ' + String(lang.keys).padStart(5) + (flags.length ? '  [' + flags.join(', ') + ']' : ''));
  }
  if (referencedButMissing.length) console.log('\nссылки на отсутствующие ключи (' + referencedButMissing.length + '): ' + referencedButMissing.slice(0, 10).join(', '));
  if (report.deadKeyCount) console.log('мёртвых ключей: ' + report.deadKeyCount);
  if (helpFiles.length) console.log('хелптексты (YAML-источники): ' + helpFiles.join(', '));
  if (helpJsonLangs.length) {
    console.log('подсказки: ' + helpJsonLangs.length + ' языков (' + helpJsonLangs.join(', ') + ')');
    const noHelp = (report.helptexts.withoutTranslation || []);
    if (noHelp.length) console.log('  без перевода подсказок: ' + noHelp.join(', '));
    const worst = helpSummary.filter(s => !s.error).sort((a, b) => a.translatedShare - b.translatedShare).slice(0, 3);
    if (worst.length) console.log('  меньше всего переведено: ' + worst.map(s => s.code + ' ' + s.translatedShare + '%').join(', '));
    const broken = helpSummary.filter(s => s.error || s.missing);
    if (broken.length) console.log('  ПРОБЛЕМЫ: ' + broken.map(s => s.code + (s.error ? ' (json)' : ' (нет ' + s.missing + ')')).join(', '));
  }
  if (report.coreTranslations && report.coreTranslations.languages.length) {
    const core = report.coreTranslations;
    console.log('настройки ядра: ' + core.languages.length + ' языков (' + core.languages.join(', ') + '), ключей в en: ' + core.keyCount);
    const noCore = (core.withoutTranslation || []);
    if (noCore.length) console.log('  без файла перевода ядра: ' + noCore.join(', '));
    const poorCore = core.summary.filter(s => !s.error && (s.missing || s.empty));
    if (poorCore.length) console.log('  неполные переводы ядра: ' + poorCore.map(s => s.code + (s.missing ? ' (нет ' + s.missing + ')' : ' (пустые)')).join(', '));
    const latin = core.summary.filter(s => !s.error).sort((a, b) => b.identicalShare - a.identicalShare)[0];
    if (latin) console.log('  больше всего английских имён в ядре: ' + latin.code + ' ' + latin.identicalShare + '%');
    const labels = core.labels.summary || [];
    const badLabels = labels.filter(s => s.missing || s.empty);
    if (labels.length) console.log('    подписи в словарях UI: ' + (labels.length - badLabels.length) + ' из ' + labels.length + ' языков без пропусков' + (badLabels.length ? ', ПРОБЛЕМЫ: ' + badLabels.map(s => s.code).join(', ') : ''));
    const cv = core.labels.channelValues || [];
    const badCv = cv.filter(s => s.lacking);
    if (cv.length) console.log('    переключатель канала: подписи значений есть в ' + (cv.length - badCv.length) + ' из ' + cv.length + ' языков' + (badCv.length ? ', ПРОБЛЕМЫ: ' + badCv.map(s => s.code).join(', ') : ''));
    const sameLabels = labels.filter(s => s.identicalShare >= 50);
    if (sameLabels.length) console.log('    половина и больше имён совпадает с ядром: ' + sameLabels.map(s => s.code + ' ' + s.identicalShare + '%').join(', '));
  }
  if (problems.length) console.log('\nпроблемы:\n  ' + problems.join('\n  '));
  else console.log('\nпроблем нет');
}

if (strict && problems.length) process.exit(1);
