#!/usr/bin/env node
// Генерирует assets/data/i18n/languages.json — список языков, которые реально
// поставляются в этой сборке (есть файл словаря), с покрытием перевода.
//
// Запуск:  node scripts/gen-language-index.mjs [--quiet]
// Пишет:   assets/data/i18n/languages.json
//
// languages.json читает UI (LocaleService) и скрипты проверки. Никаких зашитых
// списков языков в коде UI больше нет: добавили <code>.json — язык появился в селекторе.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KNOWN_LANGUAGES, DEFAULT_LANGUAGE } from './languages.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DICT_DIR = path.join(ROOT, 'assets', 'data', 'i18n');
const OUT = path.join(DICT_DIR, 'languages.json');

const quiet = process.argv.includes('--quiet');

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function flatten(obj, prefix = '', out = new Map()) {
  for (const [k, v] of Object.entries(obj || {})) {
    const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) flatten(v, key, out);
    else out.set(key, v);
  }
  return out;
}

const enFile = path.join(DICT_DIR, DEFAULT_LANGUAGE + '.json');
if (!fs.existsSync(enFile)) {
  console.error('[languages] нет базового словаря ' + enFile);
  process.exit(1);
}
const en = flatten(readJson(enFile));

const languages = [];
const skipped = [];

for (const meta of KNOWN_LANGUAGES) {
  const file = path.join(DICT_DIR, meta.code + '.json');
  if (!fs.existsSync(file)) {
    skipped.push(meta.code);
    continue;
  }

  let coverage = 100;
  if (meta.code !== DEFAULT_LANGUAGE) {
    let dict;
    try {
      dict = flatten(readJson(file));
    } catch (e) {
      console.error('[languages] битый словарь ' + meta.code + ': ' + e.message);
      continue;
    }
    let filled = 0;
    for (const [key, value] of en) {
      const tr = dict.get(key);
      if (typeof tr === 'string' && tr.trim() !== '' && tr !== value) filled++;
    }
    coverage = en.size === 0 ? 0 : Math.round((filled / en.size) * 100);
  }

  languages.push({
    code: meta.code,
    nativeName: meta.nativeName,
    englishName: meta.englishName,
    dir: meta.dir,
    coverage,
  });
}

// английский всегда первым: он же фолбэк
languages.sort((a, b) => (a.code === DEFAULT_LANGUAGE ? -1 : b.code === DEFAULT_LANGUAGE ? 1 : 0));

// generatedAt обновляем только если состав списка реально изменился. Иначе каждая
// сборка трогала файл одной строкой с датой, и в истории копились пустые диффы.
let generatedAt = new Date().toISOString();
if (fs.existsSync(OUT)) {
  try {
    const previous = JSON.parse(fs.readFileSync(OUT, 'utf8'));
    const same =
      previous &&
      previous.default === DEFAULT_LANGUAGE &&
      JSON.stringify(previous.languages) === JSON.stringify(languages) &&
      typeof previous.generatedAt === 'string';
    if (same) generatedAt = previous.generatedAt;
  } catch {
    // прошлый реестр битый - перезаписываем как есть
  }
}

const payload = {
  generatedAt,
  default: DEFAULT_LANGUAGE,
  languages,
};

// Переводы строк сохраняем такие, какие уже лежат на диске: git с core.autocrlf=true
// отдаёт файл в CRLF, и запись в LF держала бы его вечно "изменённым" без диффа.
let eol = '\n';
if (fs.existsSync(OUT)) {
  try {
    if (fs.readFileSync(OUT, 'utf8').includes('\r\n')) eol = '\r\n';
  } catch {
    // не смогли прочитать - пишем LF
  }
}
const json = JSON.stringify(payload, null, 2).replace(/\n/g, eol) + eol;
fs.writeFileSync(OUT, json, 'utf8');

if (!quiet) {
  console.log('[languages] ' + path.relative(ROOT, OUT) + ': ' + languages.length + ' языков');
  for (const l of languages) console.log('  ' + l.code.padEnd(6) + l.coverage + '%  ' + l.nativeName);
  if (skipped.length) console.log('  (нет словаря, в сборку не попадут: ' + skipped.join(', ') + ')');
}
