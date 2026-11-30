#!/usr/bin/env node
/**
 * i18n-apply-chunk.mjs — добавляет кусок перевода в словарь языка.
 *
 * Использование:
 *   node scripts/i18n-apply-chunk.mjs <code> <файл-с-куском.json> [--dry]
 *
 * <файл-с-куском.json> — объект той же вложенности, что и en.json (можно только
 * часть дерева, например {"common": {...}, "nav": {...}}). Ключи берутся ровно
 * как в en.json, значения — переведённые строки.
 *
 * Что делает:
 *  - создаёт assets/data/i18n/<code>.json, если его нет (взяв структуру en.json);
 *  - вставляет значения по путям ключей, НЕ трогая остальные ключи;
 *  - отвергает ключи, которых нет в en.json (опечатки не проходят молча);
 *  - обновляет копию словарей в desktop/angular/src/assets/i18n;
 *  - печатает покрытие языка в процентах.
 *
 * Пустые значения и значения, совпадающие с английскими, считаются
 * непереведёнными.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_LANGUAGE, languageByCode } from './languages.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const dictDir = path.join(repo, 'assets', 'data', 'i18n');
const uiDictDir = path.join(repo, 'desktop', 'angular', 'src', 'assets', 'i18n');

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const code = args[0];
const chunkFile = args[1];
const dryRun = process.argv.includes('--dry');

if (!code || !chunkFile) {
  console.error('usage: node scripts/i18n-apply-chunk.mjs <code> <chunk.json> [--dry]');
  process.exit(2);
}
if (code === DEFAULT_LANGUAGE) {
  console.error('refusing to patch the default language: ' + code);
  process.exit(2);
}
if (!languageByCode(code)) {
  console.error('unknown language code: ' + code + ' (см. scripts/languages.mjs)');
  process.exit(2);
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}

function cloneEmpty(value) {
  if (Array.isArray(value)) return [];
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) out[k] = cloneEmpty(v);
    return out;
  }
  return '';
}

function getPath(obj, dotted) {
  let cur = obj;
  for (const part of dotted.split('.')) {
    if (typeof cur !== 'object' || cur === null) return undefined;
    cur = cur[part];
  }
  return cur;
}

function setPath(obj, dotted, value) {
  const parts = dotted.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (typeof cur[parts[i]] !== 'object' || cur[parts[i]] === null) cur[parts[i]] = {};
    cur = cur[parts[i]];
  }
  cur[parts[parts.length - 1]] = value;
}

function leaves(obj, prefix = '', acc = new Map()) {
  for (const [key, value] of Object.entries(obj)) {
    const k = prefix ? prefix + '.' + key : key;
    if (value && typeof value === 'object') leaves(value, k, acc);
    else acc.set(k, value);
  }
  return acc;
}

const en = readJson(path.join(dictDir, DEFAULT_LANGUAGE + '.json'));
const enLeaves = leaves(en);
const target = path.join(dictDir, code + '.json');
const dict = fs.existsSync(target) ? readJson(target) : cloneEmpty(en);

const chunk = readJson(chunkFile);
const chunkLeaves = leaves(chunk);

const unknown = [];
let applied = 0;
for (const [key, value] of chunkLeaves) {
  if (!enLeaves.has(key)) {
    unknown.push(key);
    continue;
  }
  if (typeof value !== 'string' || value.trim() === '') {
    unknown.push(key + ' (пустое значение)');
    continue;
  }
  setPath(dict, key, value);
  applied++;
}

if (unknown.length) {
  console.error('ОТКЛОНЕНО (нет в en.json или пусто): ' + unknown.length);
  for (const k of unknown.slice(0, 20)) console.error('  ' + k);
  if (!dryRun) process.exit(1);
}

let filled = 0;
for (const [key, value] of enLeaves) {
  const tr = getPath(dict, key);
  if (typeof tr === 'string' && tr.trim() !== '' && tr !== value) filled++;
}
const coverage = enLeaves.size === 0 ? 0 : Math.round((filled / enLeaves.size) * 100);

if (!dryRun) {
  // порядок ключей как в en.json — стабильные диффы
  const ordered = cloneEmpty(en);
  for (const [key, value] of leaves(dict)) {
    if (enLeaves.has(key)) setPath(ordered, key, value);
  }
  fs.writeFileSync(target, JSON.stringify(ordered, null, 2) + '\n', 'utf8');

  if (fs.existsSync(uiDictDir)) {
    fs.copyFileSync(target, path.join(uiDictDir, code + '.json'));
  }
}

console.log('[i18n] ' + code + ': применено ' + applied + ' ключей, покрытие ' + coverage + '% (' + filled + '/' + enLeaves.size + ')' + (dryRun ? ' [dry]' : ''));
