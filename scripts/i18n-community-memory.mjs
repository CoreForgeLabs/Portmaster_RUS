#!/usr/bin/env node
/**
 * Память переводов из community-попыток локализации.
 *
 * В апстриме нет i18n-словарей, поэтому авторы community-локализаций правят шаблоны
 * напрямую: в патче строка с «-» — это исходный английский текст, строка с «+» —
 * их перевод. Скрипт собирает такие пары в память переводов и сверяет её с нашим
 * словарём: сколько ключей сообщество перевело так же, как мы, и где формулировки
 * расходятся. Словари скрипт НИКОГДА не меняет — это отчёт для человека.
 *
 * Использование:
 *   node scripts/i18n-community-memory.mjs --patch <файл.patch> --lang zh-CN
 *   node scripts/i18n-community-memory.mjs --patch a.patch --patch b.patch --lang ja --json
 *   node scripts/i18n-community-memory.mjs --patch x.patch --lang ja --candidates out.json
 *
 * Коды выхода: 0 — отчёт построен, 2 — патч не разобран (нет пар «-»/«+»), 11 — ошибка аргументов.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');

const argv = process.argv.slice(2);
const patches = [];
let lang = '';
let jsonOut = false;
let candidatesFile = '';
let quiet = false;
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a === '--patch') patches.push(argv[++i]);
  else if (a.startsWith('--patch=')) patches.push(a.slice(8));
  else if (a === '--lang') lang = argv[++i];
  else if (a.startsWith('--lang=')) lang = a.slice(7);
  else if (a === '--json') jsonOut = true;
  else if (a === '--quiet') quiet = true;
  else if (a === '--candidates') candidatesFile = argv[++i];
  else if (a.startsWith('--candidates=')) candidatesFile = a.slice(13);
  else if (a === '-h' || a === '--help') { console.log('см. комментарий в начале файла'); process.exit(0); }
  else { console.error('неизвестный аргумент: ' + a); process.exit(11); }
}
if (!patches.length) { console.error('нужен хотя бы один --patch'); process.exit(11); }
for (const p of patches) {
  if (!fs.existsSync(p)) { console.error('нет файла: ' + p); process.exit(11); }
}

/** Строка шаблона -> сопоставимый текст: без разметки, сущностей, интерполяций и кавычек. */
function clean(s) {
  return String(s)
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-zA-Z#0-9]+;/g, ' ')
    .replace(/\{\{[^}]*\}\}/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/[\u2018\u2019\u201c\u201d«»"'`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const hasAscii = (s) => /[A-Za-z]{3}/.test(s);
const hasNonAsciiLetter = (s) => /[^\x00-\x7F]/.test(s) && /\p{L}/u.test(s);

/** Разбирает unified diff в пары «английская строка -> строка перевода». */
function pairsFromPatch(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const hunks = [];
  let cur = null;
  for (const line of lines) {
    if (line.startsWith('+++ ') || line.startsWith('--- ') || line.startsWith('index ') || line.startsWith('\\')) continue;
    if (line.startsWith('@@')) { cur = { minus: [], plus: [] }; hunks.push(cur); continue; }
    if (!cur) continue;
    if (line.startsWith('+')) cur.plus.push(line.slice(1));
    else if (line.startsWith('-')) cur.minus.push(line.slice(1));
  }
  const pairs = [];
  let skippedHunks = 0;
  for (const h of hunks) {
    if (!h.minus.length || h.minus.length !== h.plus.length) { skippedHunks++; continue; }
    for (let i = 0; i < h.minus.length; i++) {
      const en = clean(h.minus[i]);
      const tr = clean(h.plus[i]);
      if (!hasAscii(en) || !hasNonAsciiLetter(tr)) continue;
      pairs.push([en, tr]);
    }
  }
  return { pairs, hunks: hunks.length, skippedHunks };
}

const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, ''));
function leaves(obj, prefix = '', acc = new Map()) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? prefix + '.' + k : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) leaves(v, key, acc);
    else acc.set(key, v);
  }
  return acc;
}

const memory = new Map();
const perPatch = [];
for (const p of patches) {
  const { pairs, hunks, skippedHunks } = pairsFromPatch(p);
  perPatch.push({ file: path.relative(repo, path.resolve(p)), pairs: pairs.length, hunks, skippedHunks });
  for (const [en, tr] of pairs) {
    const set = memory.get(en) || new Set();
    set.add(tr);
    memory.set(en, set);
  }
}
if (!memory.size) {
  console.error('в патчах не нашлось пар «английский текст -> перевод»');
  process.exit(2);
}

const result = { patches: perPatch, memoryPhrases: memory.size, language: lang || null };
if (lang) {
  const dictFile = path.join(repo, 'assets', 'data', 'i18n', lang + '.json');
  const enFile = path.join(repo, 'assets', 'data', 'i18n', 'en.json');
  if (!fs.existsSync(dictFile)) { console.error('нет словаря: ' + dictFile); process.exit(11); }
  const en = leaves(readJson(enFile));
  const dict = leaves(readJson(dictFile));
  const same = [];
  const differ = [];
  for (const [key, enValue] of en) {
    const variants = memory.get(clean(String(enValue)));
    if (!variants) continue;
    const ours = String(dict.get(key));
    const theirs = [...variants].filter(v => v !== ours);
    if (!theirs.length) same.push(key);
    else differ.push({ key, en: String(enValue), ours, community: theirs });
  }
  const matched = same.length + differ.length;
  result.matched = matched;
  result.same = same.length;
  result.differ = differ.length;
  result.agreement = matched ? Math.round((same.length / matched) * 100) : null;
  result.differSamples = differ.slice(0, 25);
  if (candidatesFile) {
    fs.writeFileSync(candidatesFile, JSON.stringify(differ, null, 1), 'utf8');
    result.candidatesFile = path.resolve(candidatesFile);
  }
}

if (jsonOut) {
  console.log(JSON.stringify(result, null, 1));
} else if (!quiet) {
  console.log('патчей: ' + result.patches.length + ', фраз в памяти: ' + result.memoryPhrases);
  for (const p of result.patches) console.log('  ' + p.file + ': пар ' + p.pairs + ' из ' + p.hunks + ' хунков (пропущено ' + p.skippedHunks + ')');
  if (lang) {
    console.log('словарь ' + lang + ': совпало с памятью ' + result.matched + ' ключей, из них');
    console.log('  тот же перевод: ' + result.same + ' (' + result.agreement + '%)');
    console.log('  другой перевод: ' + result.differ);
    for (const d of result.differSamples.slice(0, 12)) {
      console.log('  - ' + d.key);
      console.log('      en:        ' + d.en);
      console.log('      у нас:     ' + d.ours);
      console.log('      community: ' + d.community.join(' | '));
    }
  }
}
process.exit(0);
