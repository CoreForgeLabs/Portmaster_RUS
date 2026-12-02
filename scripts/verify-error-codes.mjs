#!/usr/bin/env node
/**
 * verify-error-codes.mjs - паритет машинных кодов ошибок валидации конфигурации.
 *
 * Код ошибки - часть контракта между ядром и UI (см. docs/I18N.md, раздел 10):
 * ядро отдаёт машинный код, UI переводит его по ключу config.errors.<code>.
 * Один и тот же код должен быть объявлен в четырёх местах, иначе пользователь
 * увидит либо английский текст, либо сырой {{path}}:
 *
 *   1. base/config/errcode.go - const Code* (значение кода) и карта
 *      validationErrorCodes (какие коды ядро считает известными);
 *   2. desktop/angular/src/app/shared/config/validation-error.ts -
 *      тип CoreValidationErrorCode, массив CORE_VALIDATION_ERROR_CODES и карта
 *      REQUIRED_PARAMS (какие параметры нужны переводу);
 *   3. assets/data/i18n/en.json - ключи config.errors.*;
 *   4. все остальные 21 словарь - те же ключи, непустые значения и те же
 *      плейсхолдеры, что в английском.
 *
 * Использование:
 *   node scripts/verify-error-codes.mjs          # отчёт + код возврата
 *   node scripts/verify-error-codes.mjs --json   # машинный вывод
 *
 * Код возврата: 0 - наборы совпадают, 1 - есть расхождения, 2 - проверить нельзя.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const jsonOnly = process.argv.slice(2).includes('--json');

const GO_FILE = path.join(repo, 'base', 'config', 'errcode.go');
const TS_FILE = path.join(repo, 'desktop', 'angular', 'src', 'app', 'shared', 'config', 'validation-error.ts');
const I18N_DIR = path.join(repo, 'assets', 'data', 'i18n');
const EN_FILE = path.join(I18N_DIR, 'en.json');

class CannotCheck extends Error {}

function readText(file) {
  try {
    return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch (err) {
    throw new CannotCheck('нет файла ' + path.relative(repo, file) + ' (' + err.message + ')');
  }
}

function readJson(file) {
  try {
    return JSON.parse(readText(file));
  } catch (err) {
    if (err instanceof CannotCheck) throw err;
    throw new CannotCheck('не разбирается ' + path.relative(repo, file) + ': ' + err.message);
  }
}

// Блок от строки-открывашки до парной закрывающей скобки (для карт и массивов Go/TS).
function blockAfter(text, marker, open = '{', close = '}') {
  const start = text.indexOf(marker);
  if (start < 0) return '';
  let i = text.indexOf(open, start + marker.length - 1);
  if (i < 0) return '';
  let depth = 0;
  for (let j = i; j < text.length; j++) {
    if (text[j] === open) depth++;
    else if (text[j] === close) {
      depth--;
      if (depth === 0) return text.slice(i + 1, j);
    }
  }
  return '';
}

function uniq(list) {
  return [...new Set(list)];
}

function quoted(text) {
  return uniq((text.match(/['\x60]([A-Za-z0-9_][\w.\/-]*)['\x60]/g) || []).map((m) => m.slice(1, -1)));
}

/* ------------------------------------------------------------------ */
/* 1. Go: константы кодов и карта validationErrorCodes                 */
/* ------------------------------------------------------------------ */
function readGoCodes(goSource) {
  const consts = [];
  const constRe = /^\s*(Code[A-Za-z0-9]+)\s+ValidationErrorCode\s*=\s*"([^"]+)"/gm;
  let m;
  while ((m = constRe.exec(goSource))) consts.push({ name: m[1], code: m[2] });
  const mapBody = blockAfter(goSource, 'var validationErrorCodes = map[ValidationErrorCode]struct{}');
  const inMap = [];
  const mapRe = /^\s*(Code[A-Za-z0-9]+)\s*:\s*\{\s*\},?\s*$/gm;
  while ((m = mapRe.exec(mapBody))) inMap.push(m[1]);
  return { consts, inMap };
}

/* ------------------------------------------------------------------ */
/* 2. TS: тип, массив кодов и карта обязательных параметров             */
/* ------------------------------------------------------------------ */
function readTsCodes(tsSource) {
  const typeBlock = blockAfter(tsSource, 'export type CoreValidationErrorCode =', '=', ';');
  const union = quoted(typeBlock || '');
  // Маркер включает хвостовую "[", иначе blockAfter попал бы в тип "[]" аннотации.
  const arrayBody = blockAfter(tsSource, 'export const CORE_VALIDATION_ERROR_CODES: readonly CoreValidationErrorCode[] = [', '[', ']');
  const array = quoted(arrayBody || '');
  const requiredParams = new Map();
  const paramsBody = blockAfter(tsSource, 'const REQUIRED_PARAMS: Record<CoreValidationErrorCode, readonly string[]>', '{', '}');
  const entryRe = /['\x60]([\w.\/-]+)['\x60]\s*:\s*\[([^\]]*)\]/g;
  let m;
  while ((m = entryRe.exec(paramsBody || ''))) requiredParams.set(m[1], quoted(m[2]));
  return { union, array, requiredParams };
}

/* ------------------------------------------------------------------ */
/* 3-4. Словари                                                       */
/* ------------------------------------------------------------------ */
function placeholders(value) {
  return uniq((String(value).match(/\{\{[^}]*\}\}/g) || []).map((x) => x.replace(/[\s{}]/g, '')));
}

function dictionaryCodes(dict) {
  const errors = (dict && dict.config && dict.config.errors) || {};
  return errors;
}

/* ------------------------------------------------------------------ */
/* main                                                              */
/* ------------------------------------------------------------------ */
function main() {
  const problems = [];
  const push = (section, message) => problems.push({ section, message });

  const go = readGoCodes(readText(GO_FILE));
  if (go.consts.length === 0) throw new CannotCheck('в base/config/errcode.go не найдено ни одной константы Code*');
  if (go.inMap.length === 0) throw new CannotCheck('в base/config/errcode.go не разобрана карта validationErrorCodes');
  const ts = readTsCodes(readText(TS_FILE));
  if (ts.union.length === 0) throw new CannotCheck('в validation-error.ts не разобран тип CoreValidationErrorCode');
  if (ts.array.length === 0) throw new CannotCheck('в validation-error.ts не разобран CORE_VALIDATION_ERROR_CODES');
  const langs = fs.readdirSync(I18N_DIR).filter((f) => f.endsWith('.json') && f !== 'languages.json').sort();
  if (!langs.includes('en.json')) throw new CannotCheck('в assets/data/i18n нет en.json');
  const dicts = new Map();
  for (const file of langs) dicts.set(file.replace(/\.json$/, ''), dictionaryCodes(readJson(path.join(I18N_DIR, file))));
  const en = dicts.get('en');
  if (!en || Object.keys(en).length === 0) throw new CannotCheck('в en.json нет ни одного ключа config.errors.*');

  const goConstCodes = go.consts.map((c) => c.code);
  const goMapNames = new Set(go.inMap);
  const goConstNames = new Set(go.consts.map((c) => c.name));

  // 1. внутри Go: каждая константа объявлена в карте, и наоборот
  for (const c of go.consts) {
    if (!goMapNames.has(c.name)) push('go', 'константа ' + c.name + ' ("' + c.code + '") не внесена в validationErrorCodes');
  }
  for (const name of go.inMap) {
    if (!goConstNames.has(name)) push('go', 'карта validationErrorCodes ссылается на несуществующую константу ' + name);
  }

  const compare = (section, what, expected, actual, describe) => {
    const missing = expected.filter((x) => !actual.includes(x));
    const extra = actual.filter((x) => !expected.includes(x));
    for (const x of missing) push(section, what + ' не хватает ' + describe(x));
    for (const x of extra) push(section, what + ' лишний ' + describe(x));
  };

  // 2. Go <-> TS: тип и массив
  compare('ts', 'в CoreValidationErrorCode', goConstCodes, ts.union, (x) => 'кода "' + x + '"');
  compare('ts', 'в CORE_VALIDATION_ERROR_CODES', goConstCodes, ts.array, (x) => 'кода "' + x + '"');
  compare('ts', 'тип CoreValidationErrorCode против массива', ts.union, ts.array, (x) => '"' + x + '"');

  // 3. Go <-> en.json
  const enKeys = Object.keys(en);
  compare('i18n', 'в en.json config.errors', goConstCodes, enKeys, (x) => 'ключа "' + x + '"');

  // 4. REQUIRED_PARAMS: у каждого кода есть запись, плейсхолдеры совпадают со словарём
  for (const code of goConstCodes) {
    if (!ts.requiredParams.has(code)) {
      push('ts', 'в REQUIRED_PARAMS нет записи для кода "' + code + '"');
      continue;
    }
    const needed = ts.requiredParams.get(code);
    const inDict = placeholders(en[code] || '');
    compare('i18n', 'в config.errors.' + code + ' плейсхолдеров против REQUIRED_PARAMS', needed, inDict, (x) => '"' + x + '"');
  }
  for (const code of ts.requiredParams.keys()) {
    if (!goConstCodes.includes(code)) push('ts', 'REQUIRED_PARAMS описывает неизвестный ядру код "' + code + '"');
  }

  // 5. остальные словари: те же ключи, непустые, те же плейсхолдеры
  for (const [lang, errors] of dicts) {
    if (lang === 'en') continue;
    const keys = Object.keys(errors);
    compare('i18n', lang + ': config.errors', enKeys, keys, (x) => 'ключа "' + x + '"');
    for (const key of enKeys) {
      if (!(key in errors)) continue;
      const value = errors[key];
      if (typeof value !== 'string' || value.trim() === '') {
        push('i18n', lang + ': config.errors.' + key + ' пустой');
        continue;
      }
      const want = placeholders(en[key] || []).join(',');
      const have = placeholders(value).join(',');
      if (want !== have) push('i18n', lang + ': config.errors.' + key + ' - плейсхолдеры [' + have + '] вместо [' + want + ']');
    }
  }

  const report = {
    goCodes: goConstCodes.slice().sort(),
    tsCodes: ts.array.slice().sort(),
    enKeys: enKeys.slice().sort(),
    languages: dicts.size,
    problemCount: problems.length,
    problems,
  };

  if (jsonOnly) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('verify-error-codes: кодов в ядре ' + goConstCodes.length + ', в TS ' + ts.array.length +
      ', ключей config.errors.* в en ' + enKeys.length + ', словарей ' + dicts.size);
    if (problems.length === 0) {
      console.log('наборы кодов совпадают, плейсхолдеры во всех словарях сходятся');
    } else {
      console.log('РАСХОЖДЕНИЙ: ' + problems.length);
      for (const p of problems) console.log('  [' + p.section + '] ' + p.message);
    }
  }

  return problems.length > 0 ? 1 : 0;
}

try {
  process.exit(main());
} catch (err) {
  if (err instanceof CannotCheck) {
    console.error('verify-error-codes: проверить нельзя: ' + err.message);
    process.exit(2);
  }
  console.error('verify-error-codes: непредвиденная ошибка: ' + (err && err.stack ? err.stack : err));
  process.exit(2);
}
