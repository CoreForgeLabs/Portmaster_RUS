#!/usr/bin/env node
/**
 * verify-i18n-quality.mjs — машинный аудит качества переводов всех словарей UI.
 *
 * В отличие от verify-i18n.mjs (структурный дрейф, покрытие, ссылки в коде), этот
 * скрипт проверяет именно КАЧЕСТВО данных в словарях: валидность JSON, паритет
 * ключей с en.json, плейсхолдеры/теги, пустые значения, «не переведено»,
 * дубли ключей внутри файла и наличие переводов для ar/fa.
 *
 * Проверки:
 *  1. JSON валиден; набор ключей совпадает с en.json. missing/extra в ru — ошибка,
 *     в остальных языках — предупреждение. Списки ключей попадают в JSON-отчёт.
 *     (Остальные проверки — ошибка для любого языка: они ломают рантайм, а не
 *     означают неполноту перевода. «Не переведено» и расхождение копии для UI —
 *     предупреждения.)
 *  2. Плейсхолдеры и параметры совпадают с английским: {{name}}, {name}, %s, %d,
 *     а также HTML-теги (<b>…</b>, <pre>…</pre>) — набор должен совпадать.
 *  3. Пустые значения и значения из одних пробелов — ошибка.
 *  4. «Не переведено»: значение дословно равно английскому. Есть белый список
 *     (nav.spn, spn.title, features.safing_privacy_network — имя продукта) и
 *     правило «значение без букв» (цифры/символы переводить не нужно).
 *     Считается доля непереведённых по каждому языку (таблица в отчёте).
 *  5. Дубли ключей внутри файла (JSON.parse их скрывает) — сканер сырого текста.
 *  6. ar и fa: словарь есть и в нём действительно есть переводы.
 *  7. Ключи, которые есть в en.json, но отсутствуют в ru.json — ошибка.
 *
 * Дополнительно: сверка с копией словарей в desktop/angular/src/assets/i18n —
 * она уезжает в сборку UI. Каталог генерируется build-all.ps1 и в git не лежит,
 * поэтому его отсутствие не ошибка, а расхождение — предупреждение.
 *
 * Использование:
 *   node scripts/verify-i18n-quality.mjs                  # человекочитаемый отчёт
 *   node scripts/verify-i18n-quality.mjs --json           # только JSON
 *   node scripts/verify-i18n-quality.mjs --report out.md  # записать markdown-отчёт
 *   node scripts/verify-i18n-quality.mjs --strict         # предупреждения тоже валят
 *   node scripts/verify-i18n-quality.mjs --lang de        # только один язык
 *   node scripts/verify-i18n-quality.mjs --help
 *
 * Коды выхода: 0 — чисто, 1 — есть ошибки (или предупреждения при --strict).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_LANGUAGE, KNOWN_LANGUAGES } from './languages.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');

const SOURCE_DIR = path.join(repo, 'assets', 'data', 'i18n');
const UI_DIR = path.join(repo, 'desktop', 'angular', 'src', 'assets', 'i18n');
const BT = String.fromCharCode(96); // обратная кавычка для markdown

const argv = process.argv.slice(2);
const hasFlag = (f) => argv.includes(f);
const flagValue = (f) => {
  const i = argv.indexOf(f);
  return i !== -1 && i + 1 < argv.length ? argv[i + 1] : null;
};
const jsonOnly = hasFlag('--json');
const strict = hasFlag('--strict');
const onlyLang = flagValue('--lang');
const reportPath = flagValue('--report');
const showHelp = hasFlag('--help') || hasFlag('-h');

if (showHelp) {
  // шапка файла без shebang — это и есть --help
  const self = fs.readFileSync(fileURLToPath(import.meta.url), 'utf8');
  console.log(self.slice(0, self.indexOf('*/') + 2).replace(/^#![^\n]*\n/, ''));
  process.exit(0);
}

// ---------- утилиты ----------

const readJsonFile = (file) => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));

/** Плоский список листьев словаря: 'group.key' -> значение. Массивы — тоже лист. */
function leaves(obj, prefix = '', acc = new Map()) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) leaves(v, key, acc);
    else acc.set(key, v);
  }
  return acc;
}

const isString = (v) => typeof v === 'string';
const norm = (s) => String(s).replace(/^\uFEFF/, '').trim();

const UNTRANSLATED_ALLOWED = new Set([
  'nav.spn',                        // имя продукта — не переводится
  'spn.title',
  'features.safing_privacy_network',
]);
/** Значение без букв (цифры, знаки, пустые скобки) переводить не нужно. */
const hasLetters = (s) => /\p{L}/u.test(String(s));

/**
 * Плейсхолдеры и теги строки: {{name}}, {name}, %s, %d, <b>/</b>, <pre>…
 * Возвращает отсортированное мультимножество токенов — наборы сравниваются целиком.
 */
function placeholderTokens(value) {
  const s = String(value);
  const tokens = [];
  // Angular/ngx-translate: {{ name }}
  for (const m of s.matchAll(/\{\{\s*([^{}]*?)\s*\}\}/g)) tokens.push('{{' + m[1].replace(/\s+/g, '') + '}}');
  // однофигурные параметры: {name} (внутри {{…}} уже разобрано — вырезаем)
  const noDouble = s.replace(/\{\{[^{}]*\}\}/g, '');
  for (const m of noDouble.matchAll(/\{([A-Za-z0-9_.-]+)\}/g)) tokens.push('{' + m[1] + '}');
  // printf-подобные: %s, %d
  for (const m of s.matchAll(/%[sd]/g)) tokens.push(m[0]);
  // HTML-теги: имя + направление, атрибуты игнорируем
  for (const m of s.matchAll(/<\/?([A-Za-z][A-Za-z0-9]*)\b[^>]*>/g)) {
    tokens.push('<' + (m[0][1] === '/' ? '/' : '') + m[1].toLowerCase() + '>');
  }
  return tokens.sort();
}

const countMap = (arr) => {
  const m = new Map();
  for (const x of arr) m.set(x, (m.get(x) || 0) + 1);
  return m;
};

/** Разница мультимножеств: что в en есть, а в переводе нет (и наоборот). */
function diffTokens(enTokens, trTokens) {
  const a = countMap(enTokens);
  const b = countMap(trTokens);
  const missing = [];
  const extra = [];
  for (const [t, n] of a) {
    const d = n - (b.get(t) || 0);
    for (let i = 0; i < d; i++) missing.push(t);
  }
  for (const [t, n] of b) {
    const d = n - (a.get(t) || 0);
    for (let i = 0; i < d; i++) extra.push(t);
  }
  return { missing, extra };
}

/**
 * Сканер сырого JSON: находит повторяющиеся ключи в одном объекте
 * (JSON.parse молча оставляет последнее значение).
 * Возвращает пути вида 'config.core/dns.name'.
 */
function scanDuplicateKeys(text) {
  const dups = [];
  let i = 0;
  const n = text.length;
  const ws = new Set([' ', '\n', '\r', '\t', '\uFEFF']);
  const skipWs = () => { while (i < n && ws.has(text[i])) i++; };

  function parseStringRaw() {
    const start = i;
    i++; // открывающая кавычка
    while (i < n) {
      const c = text[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '"') { i++; break; }
      i++;
    }
    const raw = text.slice(start, i);
    try { return JSON.parse(raw); } catch (e) { return raw.slice(1, -1); }
  }

  function parseValue(basePath) {
    skipWs();
    if (i >= n) throw new Error('неожиданный конец файла');
    const c = text[i];
    if (c === '{') return parseObject(basePath);
    if (c === '[') return parseArray(basePath);
    if (c === '"') { parseStringRaw(); return; }
    while (i < n && !/[\],}\s]/.test(text[i])) i++; // число/true/false/null
  }

  function parseObject(basePath) {
    i++; // {
    const seen = new Set();
    skipWs();
    if (text[i] === '}') { i++; return; }
    for (;;) {
      skipWs();
      if (text[i] !== '"') throw new Error('ожидался ключ, позиция ' + i);
      const key = parseStringRaw();
      const full = basePath ? basePath + '.' + key : key;
      if (seen.has(key)) dups.push(full);
      seen.add(key);
      skipWs();
      if (text[i] !== ':') throw new Error('ожидалось двоеточие, позиция ' + i);
      i++;
      parseValue(full);
      skipWs();
      if (text[i] === ',') { i++; continue; }
      if (text[i] === '}') { i++; return; }
      throw new Error('ожидалась запятая или закрывающая скобка, позиция ' + i);
    }
  }

  function parseArray(basePath) {
    i++; // [
    skipWs();
    if (text[i] === ']') { i++; return; }
    for (;;) {
      parseValue(basePath);
      skipWs();
      if (text[i] === ',') { i++; continue; }
      if (text[i] === ']') { i++; return; }
      throw new Error('ожидалась запятая или закрывающая скобка, позиция ' + i);
    }
  }

  parseValue('');
  return dups;
}

// ---------- сбор языков ----------

const listCodes = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((f) => f.endsWith('.json') && f !== 'languages.json').map((f) => f.slice(0, -5))
    : [];

const sourceCodes = listCodes(SOURCE_DIR);
const uiCodes = listCodes(UI_DIR);
// Каталог копии для UI генерируется build-all.ps1 и в git не лежит, поэтому его
// отсутствие — не ошибка: на чистом клоне сверять нечего.
const mirrorAvailable = fs.existsSync(UI_DIR);
if (!sourceCodes.includes(DEFAULT_LANGUAGE)) {
  console.error('не найден эталонный словарь ' + path.join(SOURCE_DIR, DEFAULT_LANGUAGE + '.json'));
  process.exit(1);
}

const knownOrder = (KNOWN_LANGUAGES || []).map((l) => l.code);
const knownName = new Map((KNOWN_LANGUAGES || []).map((l) => [l.code, l.nativeName]));
// ar и fa проверяются всегда: п.6 требует подтвердить, что словарь есть и переведён,
// даже если файла нет (иначе проверка молча не выполнялась бы).
const MANDATORY_CODES = ['ar', 'fa'];
const registryCodes = (KNOWN_LANGUAGES || [])
  .filter((l) => l.status !== 'planned' || MANDATORY_CODES.includes(l.code))
  .map((l) => l.code);
const orderedCodes = [...new Set([...sourceCodes, ...uiCodes, ...registryCodes])].sort((a, b) => {
  if (a === DEFAULT_LANGUAGE) return -1;
  if (b === DEFAULT_LANGUAGE) return 1;
  if (a === 'ru') return -1;
  if (b === 'ru') return 1;
  const ia = knownOrder.indexOf(a);
  const ib = knownOrder.indexOf(b);
  if (ia !== -1 && ib !== -1) return ia - ib;
  if (ia !== -1) return -1;
  if (ib !== -1) return 1;
  return a.localeCompare(b);
});

if (onlyLang && !orderedCodes.includes(onlyLang)) {
  console.error('язык "' + onlyLang + '" не найден в ' + path.relative(repo, SOURCE_DIR) + ' (есть: ' + orderedCodes.join(', ') + ')');
  process.exit(1);
}
const codes = onlyLang ? [onlyLang] : orderedCodes;

// ---------- эталон ----------

const enFile = path.join(SOURCE_DIR, DEFAULT_LANGUAGE + '.json');
let en;
try {
  en = leaves(readJsonFile(enFile));
} catch (err) {
  console.error('en.json не разбирается: ' + err.message);
  process.exit(1);
}

// ---------- проверки одного языка ----------

const issues = []; // {severity, code, lang, message, keys?}
const addIssue = (severity, code, lang, message, keys) => issues.push({ severity, code, lang, message, keys });

function auditLanguage(code) {
  const file = path.join(SOURCE_DIR, code + '.json');
  const isEn = code === DEFAULT_LANGUAGE;
  const isRu = code === 'ru';
  /**
   * Политика строгости: расхождение набора ключей в ru (наш основной язык) —
   * ошибка, в остальных языках — предупреждение. Всё остальное (битый JSON,
   * пустые значения, плейсхолдеры, дубли) — ошибка для любого языка: это
   * ломает рантайм, а не «неполнота перевода».
   */
  const keyParitySeverity = isRu ? 'error' : 'warning';

  const res = {
    code,
    name: knownName.get(code) || code,
    file: path.relative(repo, file),
    exists: fs.existsSync(file),
    keys: 0,
    jsonOk: false,
    missing: [],
    extra: [],
    empty: [],
    untranslated: [],
    untranslatedShare: 0,
    placeholderMismatch: [],
    duplicates: [],
    mirror: null,
    errors: 0,
    warnings: 0,
  };
  if (!res.exists) {
    addIssue('error', 'dictionary-missing', code, 'словарь отсутствует: ' + res.file);
    res.errors++;
    return res;
  }

  const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');

  // 5. дубли ключей — по сырому тексту, до JSON.parse
  try {
    res.duplicates = [...new Set(scanDuplicateKeys(raw))];
  } catch (err) {
    res.duplicates = []; // сломанную структуру покажет проверка JSON ниже
  }
  if (res.duplicates.length) {
    addIssue('error', 'duplicates', code,
      'дубли ключей в файле: ' + res.duplicates.length + ' (' + res.duplicates.slice(0, 5).join(', ') + ')', res.duplicates);
  }

  // 1. JSON валиден
  let dict;
  try {
    dict = leaves(JSON.parse(raw));
    res.jsonOk = true;
  } catch (err) {
    addIssue('error', 'json', code, 'JSON не разбирается: ' + String(err.message).split('\n')[0]);
    res.errors++;
    return res;
  }
  res.keys = dict.size;

  // 7. en ⊆ ru — отдельный явный вердикт (подробности по ключам — в проверке 1)
  if (isRu) {
    const absent = [...en.keys()].filter((k) => !dict.has(k));
    if (absent.length) {
      addIssue('error', 'ru-missing', code,
        'в ru.json нет ' + absent.length + ' ключей en.json (' + absent.slice(0, 5).join(', ') + ')', absent);
    }
  }

  // 1. паритет ключей
  if (!isEn) {
    res.missing = [...en.keys()].filter((k) => !dict.has(k));
    res.extra = [...dict.keys()].filter((k) => !en.has(k));
    if (res.missing.length) {
      addIssue(keyParitySeverity, 'missing-keys', code,
        'нет ключей en.json: ' + res.missing.length + ' (' + res.missing.slice(0, 5).join(', ') + ')', res.missing);
    }
    if (res.extra.length) {
      addIssue(keyParitySeverity, 'extra-keys', code,
        'лишние ключи (нет в en.json): ' + res.extra.length + ' (' + res.extra.slice(0, 5).join(', ') + ')', res.extra);
    }
  }

  // 2, 3, 4 по значениям
  for (const [key, value] of dict) {
    if (!isString(value)) {
      addIssue('error', 'not-a-string', code,
        key + ': значение не строка (' + (Array.isArray(value) ? 'array' : typeof value) + ')', [key]);
      continue;
    }
    if (norm(value) === '') {
      res.empty.push(key);
      addIssue('error', 'empty', code, key + ': пустое значение', [key]);
      continue;
    }
    const enValue = en.get(key);
    if (enValue === undefined || !isString(enValue)) continue;

    // 2. плейсхолдеры и теги
    const enTokens = placeholderTokens(enValue);
    const trTokens = placeholderTokens(value);
    if (enTokens.join('\u0000') !== trTokens.join('\u0000')) {
      const { missing, extra } = diffTokens(enTokens, trTokens);
      if (missing.length || extra.length) {
        res.placeholderMismatch.push({
          key,
          missing: [...new Set(missing)],
          extra: [...new Set(extra)],
        });
        const parts = [];
        if (missing.length) parts.push('не хватает ' + [...new Set(missing)].join(' '));
        if (extra.length) parts.push('лишние ' + [...new Set(extra)].join(' '));
        addIssue('error', 'placeholders', code, key + ': ' + parts.join('; '), [key]);
      }
    }

    // 4. «не переведено»
    if (!isEn && norm(value) === norm(enValue)) {
      if (UNTRANSLATED_ALLOWED.has(key)) continue;
      if (!hasLetters(value)) continue; // только цифры/символы — переводить нечего
      res.untranslated.push(key);
    }
  }

  if (!isEn) {
    const total = res.untranslated.length + res.empty.length;
    res.untranslatedShare = dict.size ? Math.round((total / dict.size) * 1000) / 10 : 0;
    if (res.untranslated.length) {
      addIssue('warning', 'untranslated', code,
        'не переведено (совпадает с en): ' + res.untranslated.length + ' — ' + res.untranslatedShare + '%',
        res.untranslated);
    }
  }

  // 6. ar/fa: словарь есть и переводы в нём реально есть
  // (считаем по сырому совпадению с en, без белого списка и правила «без букв»)
  if (MANDATORY_CODES.includes(code) || code === 'ar' || code === 'fa') {
    let sameAsEn = 0;
    for (const [k, v] of dict) {
      const ev = en.get(k);
      if (isString(v) && isString(ev) && norm(v) === norm(ev)) sameAsEn++;
    }
    res.sameAsEn = sameAsEn;
    if (dict.size > 0 && sameAsEn >= dict.size) {
      addIssue('error', 'rtl-untranslated', code, 'в словаре нет ни одного перевода (100% совпадает с en)');
    }
  }

  // копия в ассетах UI должна совпадать с источником правды.
  // Каталог генерируется сборкой (build-all.ps1) и в git не лежит: его отсутствие —
  // нормальное состояние чистого клона, а расхождение — повод синхронизировать.
  const uiFile = path.join(UI_DIR, code + '.json');
  if (!mirrorAvailable) {
    res.mirror = 'not-built';
  } else if (fs.existsSync(uiFile)) {
    const uiRaw = fs.readFileSync(uiFile, 'utf8').replace(/^\uFEFF/, '');
    res.mirror = uiRaw === raw ? 'ok' : 'differs';
    if (res.mirror === 'differs') {
      addIssue('warning', 'mirror', code,
        'копия ' + path.relative(repo, uiFile) + ' отличается от источника правды (нужна синхронизация)');
    }
  } else {
    res.mirror = 'missing';
    addIssue('warning', 'mirror', code,
      'в ' + path.relative(repo, UI_DIR) + ' нет копии словаря (пересобрать build-all.ps1)');
  }

  res.errors = issues.filter((x) => x.lang === code && x.severity === 'error').length;
  res.warnings = issues.filter((x) => x.lang === code && x.severity === 'warning').length;
  return res;
}

const languages = codes.map(auditLanguage);

const totals = {
  errors: issues.filter((i) => i.severity === 'error').length,
  warnings: issues.filter((i) => i.severity === 'warning').length,
};
const failed = totals.errors > 0 || (strict && totals.warnings > 0);

const result = {
  generatedAt: new Date().toISOString(),
  repo,
  dictionaries: path.relative(repo, SOURCE_DIR),
  mirror: path.relative(repo, UI_DIR),
  mirrorAvailable,
  reference: DEFAULT_LANGUAGE,
  referenceKeys: en.size,
  languagesChecked: languages.length,
  strict,
  totals,
  ok: !failed,
  exitCode: failed ? 1 : 0,
  untranslatedAllowList: [...UNTRANSLATED_ALLOWED],
  languages,
  issues,
};

// ---------- вывод ----------

function pad(s, w) {
  s = String(s);
  return s + ' '.repeat(Math.max(0, w - s.length));
}

function humanReport() {
  const out = [];
  out.push('verify-i18n-quality: словари ' + result.dictionaries + ' (эталон ' + result.reference + '.json, ' + en.size + ' ключей)');
  out.push('копия для UI: ' + (mirrorAvailable ? result.mirror + (uiCodes.length ? ' (' + uiCodes.length + ' файлов)' : '') : 'нет каталога (генерируется build-all.ps1), сверка копии пропущена') + (strict ? '; режим --strict' : ''));
  out.push('');
  out.push(pad('язык', 8) + pad('ключей', 8) + pad('missing', 9) + pad('extra', 7) + pad('пусто', 7) + pad('плейсх.', 9) + pad('дубли', 7) + pad('неперев.', 9) + 'доля');
  out.push('-'.repeat(80));
  for (const l of languages) {
    if (!l.exists) { out.push(pad(l.code, 8) + 'словарь отсутствует'); continue; }
    out.push(
      pad(l.code, 8) + pad(l.keys, 8) + pad(l.missing.length, 9) + pad(l.extra.length, 7) +
      pad(l.empty.length, 7) + pad(l.placeholderMismatch.length, 9) + pad(l.duplicates.length, 7) +
      pad(l.untranslated.length, 9) + (l.code === DEFAULT_LANGUAGE ? '—' : l.untranslatedShare + '%')
    );
  }
  out.push('');
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  if (errors.length) {
    out.push('ОШИБКИ (' + errors.length + ')');
    for (const e of errors.slice(0, 40)) out.push('  [' + e.lang + '] ' + e.message);
    if (errors.length > 40) out.push('  … ещё ' + (errors.length - 40));
    out.push('');
  }
  if (warnings.length) {
    out.push('ПРЕДУПРЕЖДЕНИЯ (' + warnings.length + ')');
    for (const w of warnings.slice(0, 40)) out.push('  [' + w.lang + '] ' + w.message);
    if (warnings.length > 40) out.push('  … ещё ' + (warnings.length - 40));
    out.push('');
  }
  out.push(failed
    ? 'ИТОГ: FAIL — ошибок ' + totals.errors + ', предупреждений ' + totals.warnings + (strict && !totals.errors ? ' (--strict)' : '')
    : 'ИТОГ: OK — ошибок 0, предупреждений ' + totals.warnings);
  return out.join('\n');
}

function mdCode(s) {
  return BT + s + BT;
}

function markdownReport() {
  const out = [];
  out.push('# Аудит качества переводов i18n');
  out.push('');
  out.push('- Дата: ' + result.generatedAt);
  out.push('- Словари: ' + mdCode(result.dictionaries) + ' (источник правды), копия для UI: ' + mdCode(result.mirror));
  out.push('- Эталон: ' + mdCode(result.reference + '.json') + ' — ' + result.referenceKeys + ' ключей; проверено языков: ' + result.languagesChecked);
  out.push('- Итог: **' + (failed ? 'FAIL' : 'OK') + '** — ошибок ' + totals.errors + ', предупреждений ' + totals.warnings + (strict ? ' (--strict)' : ''));
  out.push('');
  out.push('## Сводка по языкам');
  out.push('');
  out.push('| Язык | Ключей | Нет ключей | Лишние | Пустые | Плейсхолдеры | Дубли | Не переведено | Доля |');
  out.push('|---|---|---|---|---|---|---|---|---|');
  for (const l of languages) {
    if (!l.exists) { out.push('| ' + mdCode(l.code) + ' | — | — | — | — | — | — | — | словарь отсутствует |'); continue; }
    out.push('| ' + mdCode(l.code) + ' | ' + l.keys + ' | ' + l.missing.length + ' | ' + l.extra.length + ' | ' + l.empty.length +
      ' | ' + l.placeholderMismatch.length + ' | ' + l.duplicates.length + ' | ' + l.untranslated.length +
      ' | ' + (l.code === DEFAULT_LANGUAGE ? '—' : l.untranslatedShare + '%') + ' |');
  }
  out.push('');
  out.push('## Непереведённые строки');
  out.push('');
  out.push('Белый список (имена продуктов): ' + [...UNTRANSLATED_ALLOWED].map(mdCode).join(', ') +
    '. Значения без букв (цифры/символы) не считаются. Остальные совпадения с ' + mdCode('en.json') + ' — кандидаты на перевод.');
  out.push('');
  out.push('| Язык | Не переведено | Доля от словаря |');
  out.push('|---|---|---|');
  for (const l of languages.filter((x) => x.exists && x.code !== DEFAULT_LANGUAGE).sort((a, b) => b.untranslatedShare - a.untranslatedShare)) {
    out.push('| ' + mdCode(l.code) + ' | ' + l.untranslated.length + ' | ' + l.untranslatedShare + '% |');
  }
  out.push('');

  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const section = (title, list) => {
    out.push('## ' + title + (list.length ? ' (' + list.length + ')' : ''));
    out.push('');
    if (!list.length) out.push('нет');
    for (const it of list) {
      out.push('- ' + mdCode(it.lang) + ' (' + it.code + '): ' + it.message);
      if (it.keys && it.keys.length) {
        out.push('  - ключи: ' + it.keys.slice(0, 25).map(mdCode).join(', ') + (it.keys.length > 25 ? ' …' : ''));
      }
    }
    out.push('');
  };
  section('Ошибки', errors);
  section('Предупреждения', warnings);
  return out.join('\n');
}

if (reportPath) {
  const target = path.isAbsolute(reportPath) ? reportPath : path.resolve(process.cwd(), reportPath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, markdownReport() + '\n', 'utf8');
  if (!jsonOnly) console.error('markdown-отчёт записан: ' + target);
}

if (jsonOnly) console.log(JSON.stringify(result, null, 2));
else console.log(humanReport());

process.exit(failed ? 1 : 0);
