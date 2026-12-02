#!/usr/bin/env node
/**
 * verify-ui-text.mjs - сканер захардкоженного английского текста в UI.
 *
 * Зачем: остальные проверки (verify-i18n.mjs, verify-i18n-gate.mjs) смотрят только
 * словари и ссылки на ключи. Место, где в шаблоне или в TS просто написан
 * английский текст без | translate, не ловила ни одна проверка - поэтому такие
 * строки доживали до релиза при зелёном светофоре.
 *
 * Что ищет в desktop/angular/src/app: все .html и .ts (кроме *.spec.ts):
 *  (a) текстовые узлы HTML длиннее двух слов и без {{ ... }};
 *  (b) литеральные значения атрибутов title / placeholder / aria-label / alt /
 *      label / sfng-tooltip (+ nzTitle, nzMessage как их аналоги), включая
 *      связанный литерал вида [title]="'Текст'" без | translate;
 *  (c) строковые литералы в TS, присваиваемые свойствам с именем из
 *      USER_VISIBLE_PROPS (displayText, label, title, name, menuTitle,
 *      placeholder, description и подобные).
 *
 * Не проверяются: *.spec.ts (это тестовые данные, не UI), комментарии,
 * <script>/<style>, содержимое enum (там технические имена и коды), а также
 * значения, которые не похожи на человеческий текст (CSS-классы, transform,
 * SVG-пути, URL, идентификаторы, ключи словаря).
 *
 * Исключения (ALLOWED_WORDS) - бренды, аббревиатуры, единицы измерения и имена
 * клавиш: их намеренно не переводят, они остаются английскими во всех языках.
 * Список ниже - единственное место, где такое разрешено; добавление слова
 * требует комментария, почему это не текст для перевода.
 *
 * Использование:
 *   node scripts/verify-ui-text.mjs          # отчёт + код возврата
 *   node scripts/verify-ui-text.mjs --json   # машинный вывод
 *
 * Код возврата: 0 - находок нет, 1 - есть находки, 2 - проверку выполнить не удалось.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const appDir = path.join(repo, 'desktop', 'angular', 'src', 'app');
// --dir=<путь> - проверить другой каталог (нужно для тестовых фикстур, в светофоре не используется).
const dirArg = process.argv.slice(2).find((a) => a.startsWith('--dir='));

const argv = process.argv.slice(2);
const jsonOnly = argv.includes('--json');

/* ------------------------------------------------------------------ */
/* Исключения: бренды, технические термины, единицы, имена клавиш.     */
/* ------------------------------------------------------------------ */
// Форма слова пишется в нижнем регистре; сравнение идёт по нормализованной
// форме (см. normalizeWord): без пунктуации, кроме '/' и '-', по которому
// различаются Mbit/s и A-Z.
const ALLOWED_WORDS = new Set([
  // имена собственные и продукты: пишутся латиницей во всех языках
  'portmaster', 'safing', 'spn', 'github', 'discord', 'tor', 'torbrowser',
  // сетевые протоколы, технологии и аббревиатуры
  'dns', 'dot', 'doh', 'dhcp', 'tls', 'ssl', 'http', 'https', 'quic', 'udp',
  'tcp', 'icmp', 'nat', 'upnp', 'vpn', 'wan', 'lan', 'ip', 'ipv4', 'ipv6',
  'asn', 'url', 'uri', 'api', 'json', 'yaml', 'html', 'css', 'sql', 'utf8',
  'ascii', 'webview', 'webview2', 'id', 'uid', 'pid', 'ttl', 'mtu',
  // единицы измерения: переводят только подпись, а не единицу
  'ms', 's', 'us', 'ns', 'mbit/s', 'gbit/s', 'kbit/s', 'mbit', 'gbit', 'kbit',
  'kb', 'mb', 'gb', 'tb', 'bps', 'hz', 'mhz', 'ghz', 'px', 'dp', 'kb/s', 'mb/s',
  // имена клавиш: раскладку и названия клавиш не переводят
  'enter', 'return', 'esc', 'escape', 'ctrl', 'control', 'shift', 'alt', 'tab',
  'space', 'spacebar', 'del', 'delete', 'ins', 'insert', 'home', 'end', 'pgup',
  'pgdn', 'up', 'down', 'left', 'right', 'click', 'dblclick',
  // HTTP-методы и технические значения, которые стоят в UI как есть
  'get', 'post', 'put', 'patch', 'head', 'options', 'on', 'off', 'auto',
  'a-z', 'z-a', 'true', 'false', 'null', 'ok',
]);

// Служебные значения, которые выглядят как текст, но текстом не являются:
// это имена полей структур (конфиг поиска по настройкам, таблицы экспорта),
// а не что-то, что видит пользователь.
const TECHNICAL_VALUES = new Set(['name', 'description', 'key', 'value', 'text', 'id', 'type', 'weight', 'category']);

// Имена свойств TS, значение которых попадает в интерфейс.
// Если свойство называется так, литерал - это текст для пользователя.
const USER_VISIBLE_PROPS = new Set([
  'displaytext', 'label', 'labels', 'buttonlabel', 'nextbuttonlabel',
  'prevbuttonlabel', 'menutitle', 'title', 'name', 'placeholder',
  'description', 'text', 'message', 'msg', 'notice', 'connectionnotice',
  'hint', 'tooltip', 'subtitle', 'caption', 'header', 'footer', 'emptytext',
  'emptymessage', 'confirmtext', 'canceltext', 'actiontext', 'errortext',
  'errormessage', 'imageerror', 'helptext', 'buttontext', 'labeltext',
]);

// Свойства, для которых находкой считается и одно слово ('Secure', 'Today'):
// в интерфейсе это готовая подпись, а не метаданные.
const SINGLE_WORD_PROPS = new Set([
  'displaytext', 'label', 'buttonlabel', 'nextbuttonlabel', 'prevbuttonlabel',
  'menutitle', 'title', 'name', 'placeholder', 'text', 'message', 'msg',
  'notice', 'connectionnotice', 'imageerror', 'errormessage',
]);

// Атрибуты шаблона, значение которых видит пользователь.
// nzTitle/nzMessage - это title/message компонентов ng-zorro, они ведут себя так же.
const USER_VISIBLE_ATTRS = new Set(['title', 'placeholder', 'aria-label', 'alt', 'label', 'sfng-tooltip', 'nztitle', 'nzmessage']);

/* ------------------------------------------------------------------ */
/* Эвристики: что считать текстом для перевода                          */
/* ------------------------------------------------------------------ */
const CYRILLIC = /[\u0400-\u04FF]/;
const LATIN = /[A-Za-z]/;

// Нормализация слова для сверки с ALLOWED_WORDS.
function normalizeWord(word) {
  return word.toLowerCase().replace(/[^a-z0-9\/\-]/g, '');
}

// Все ли слова строки - разрешённые бренды/термины.
function onlyAllowedWords(words) {
  return words.length > 0 && words.every((w) => ALLOWED_WORDS.has(normalizeWord(w)));
}

// Похоже ли значение на человеческий текст, а не на код/разметку/идентификатор.
function looksLikeUiText(value) {
  if (!value || !LATIN.test(value)) return false;
  if (CYRILLIC.test(value)) return false;                       // перевод уже есть
  if (value.includes('{{') || value.includes('}}')) return false; // интерполяция Angular
  // Значение - это ключ словаря (support.page.wiki.title, configValues.off):
  // его переведёт Angular, это не текст для перевода.
  if (/^[a-z][A-Za-z0-9_]*([.][A-Za-z0-9_-]+)+$/.test(value)) return false;
  // Код и разметка: операторы, объекты, шаблонные подстановки.
  if (/[=!|&<>{};,$`]/.test(value)) return false;
  // Вызов функции (scaleX(1), translateY(0px), bytes(n)) - это CSS или код,
  // а не текст. Скобки в обычном тексте ('Secure (SPN Paused)') разрешены.
  if (/[A-Za-z_$][\w$.]*[(]/.test(value)) return false;
  if (value.includes('=>')) return false;
  // CSS-классы Tailwind и утилиты стилей: text-primary, bg-red-500, translate-x-1.
  if (/(^|\s)(text|bg|border|font|shadow|fill|stroke|flex|grid|rounded|hover|focus|translate|scale|rotate|calc|opacity|absolute|relative|hidden|block|inline|container|justify|items|gap|top|left|right|bottom|w|h|p|m|px|py|mt|mb|ml|mr)-/.test(value)) return false;
  if (/^[a-z]+-[a-z0-9]+(\s+[a-z]+-[a-z0-9]+)*$/.test(value)) return false;
  // SVG path / transform-функции / цвет.
  if (/^[MLHVCSQTAmlhvcsqta][\d\s.,\-]/.test(value)) return false;
  if (/^(scale|translate|rotate|matrix|skew)[XY]?[(]/.test(value)) return false;
  if (/^#[0-9a-f]{3,8}$/i.test(value)) return false;
  return true;
}

// Слова, которые считаются текстом (не пустая пунктуация).
function textWords(value) {
  return value.replace(/\s+/g, ' ').trim()
    .split(' ')
    .filter((w) => /[A-Za-z]{2,}/.test(w));
}

// Строковый литерал-идентификатор (имя пайпа, класс ошибки, CSS-класс),
// а не текст: appFingerprint, FolderExclusionError, text-primary.
function looksLikeIdentifier(value, words) {
  if (words.length !== 1) return false;
  const v = value.trim();
  if (!/^[A-Za-z_$][\w$-]*$/.test(v)) return false;
  if (/[A-Z]/.test(v.slice(1))) return true;   // camelCase / PascalCase с внутренней заглавной
  if (v === v.toLowerCase() && v.length <= 12 && !/^[A-Z]/.test(v)) return true; // safe, core, bytes
  return false;
}

/* ------------------------------------------------------------------ */
/* Обход файлов                                                       */
/* ------------------------------------------------------------------ */
function walkFiles(dir, acc = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', 'dist', 'dist-lib', '.angular', 'assets'].includes(entry.name)) continue;
      walkFiles(full, acc);
    } else {
      acc.push(full);
    }
  }
  return acc;
}

const findings = [];
const checked = { html: 0, ts: 0 };
const rel = (file) => path.relative(repo, file).split(path.sep).join('/');
const addFinding = (file, line, kind, detail, text) => {
  findings.push({ file: rel(file), line, kind, detail, text: text.replace(/\s+/g, ' ').trim().slice(0, 160) });
};
const lineAt = (text, index) => text.slice(0, index).split('\n').length;

/* ------------------------------------------------------------------ */
/* (a), (b): шаблоны                                                 */
/* ------------------------------------------------------------------ */
function stripComments(html) {
  return html.replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '));
}

function checkHtml(file) {
  const raw = fs.readFileSync(file, 'utf8');
  let text = stripComments(raw);
  // содержимое <script> и <style> пользователю не показывается
  text = text.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, (m) => m.replace(/[^\n]/g, ' '));
  checked.html++;

  // (a) текстовые узлы между тегами
  const nodeRe = /(?:^|>)([^<>]+)(?=<|$)/g;
  let m;
  while ((m = nodeRe.exec(text))) {
    const value = m[1];
    const index = m.index + m[0].length - value.length;
    const trimmed = value.trim();
    if (!trimmed || !looksLikeUiText(trimmed)) continue;
    const words = textWords(trimmed);
    if (words.length <= 2) continue;   // (a) - только длиннее двух слов
    if (onlyAllowedWords(words)) continue;
    addFinding(file, lineAt(text, index), 'html-text', 'текстовый узел', trimmed);
  }

  // (b) литеральные значения атрибутов
  const attrRe = /([A-Za-z_][\w\-.:\[\]]*)\s*=\s*"([^"]*)"/g;
  while ((m = attrRe.exec(text))) {
    const name = m[1].toLowerCase();
    const bound = name.startsWith('[') && name.endsWith(']');
    const base = bound ? name.slice(1, -1) : name;
    if (!USER_VISIBLE_ATTRS.has(base)) continue;
    let value = m[2].trim();
    if (!value || value.includes('{{') || /\|\s*translate/.test(value)) continue;
    // связанный литерал: [title]="'Текст'"
    if (bound) {
      const quoted = value.match(/^(['\x60])([\s\S]*)\1$/);
      if (!quoted) continue;   // это выражение, а не литерал - не наша забота
      value = quoted[2];
    }
    if (!looksLikeUiText(value)) continue;
    const words = textWords(value);
    if (words.length === 0) continue;
    if (onlyAllowedWords(words)) continue;
    addFinding(file, lineAt(text, m.index), 'html-attr', '@' + m[1], value);
  }
}

/* ------------------------------------------------------------------ */
/* (c): литералы в TS                                                */
/* ------------------------------------------------------------------ */
function blankComments(src) {
  // комментарии заменяем пробелами, сохраняя переводы строк (нумерация строк)
  const noBlock = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));
  return noBlock.replace(/(^|[^:\\])\/\/[^\n]*/g, (m, p1) => p1 + ' '.repeat(m.length - p1.length));
}

// Диапазоны enum: там имена и коды, а не подписи для пользователя.
function enumSpans(src) {
  const spans = [];
  const re = /\benum\s+\w+\s*\{/g;
  let m;
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length - 1;
    let depth = 0;
    for (; i < src.length; i++) {
      if (src[i] === '{') depth++;
      else if (src[i] === '}') { depth--; if (depth === 0) break; }
    }
    spans.push([m.index, i]);
  }
  return spans;
}

function checkTs(file) {
  const src = blankComments(fs.readFileSync(file, 'utf8'));
  checked.ts++;
  const spans = enumSpans(src);
  const inEnum = (pos) => spans.some(([a, b]) => pos >= a && pos <= b);
  const re = /\b([A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*(=|:)\s*(['\x60])((?:\\.|(?!\3)[^\\\n])*)\3/g;
  let m;
  while ((m = re.exec(src))) {
    const prop = m[1].split('.').pop();
    // Name / Description (с заглавной) - поля справочников вроде subsystems.ts:
    // их текст подставляется через translateOrDefault по ключу, это не подпись
    if (prop[0] !== prop[0].toLowerCase()) continue;
    const propKey = prop.toLowerCase();
    if (!USER_VISIBLE_PROPS.has(propKey)) continue;
    if (inEnum(m.index)) continue;
    const value = m[4].trim();
    if (!value || !looksLikeUiText(value)) continue;
    const words = textWords(value);
    if (words.length === 0) continue;
    if (looksLikeIdentifier(value, words)) continue;
    if (words.length === 1 && !SINGLE_WORD_PROPS.has(propKey)) continue;
    if (words.length === 1 && TECHNICAL_VALUES.has(normalizeWord(value))) continue;
    if (onlyAllowedWords(words)) continue;
    addFinding(file, lineAt(src, m.index), 'ts-literal', prop + ' ' + m[2] + ' "' + value + '"', value);
  }
}

/* ------------------------------------------------------------------ */
/* Точечные исключения: строки, которые видит не пользователь.         */
/* ------------------------------------------------------------------ */
// Каждая запись обязана иметь причину. Ключ - путь файла и точный текст.
// Это не способ «позеленить» находку в шаблоне: для текста, который видит
// пользователь, исключений быть не должно - только перевод.
const INTENTIONAL_UNTRANSLATED = [
  {
    file: 'desktop/angular/src/app/integration/taur-app.ts',
    text: 'Portmaster Prompt',
    reason: 'title нативного окна prompt: окно создаётся с decorations:false и skipTaskbar:true, ' +
      'заголовок не рендерится и существует только в метаданных (см. комментарий в самом файле).'
  },
];

const isIntentional = (f) => INTENTIONAL_UNTRANSLATED.some((e) => e.file === f.file && e.text.trim() === f.text);

/* ------------------------------------------------------------------ */
/* main                                                              */
/* ------------------------------------------------------------------ */
function main() {
  const scanDir = dirArg ? path.resolve(repo, dirArg.slice('--dir='.length)) : appDir;
  if (!fs.existsSync(scanDir)) {
    console.error('verify-ui-text: нет каталога ' + path.relative(repo, scanDir));
    return 2;
  }

  let files;
  try {
    files = walkFiles(scanDir);
  } catch (err) {
    console.error('verify-ui-text: не удалось обойти ' + path.relative(repo, scanDir) + ': ' + err.message);
    return 2;
  }

  for (const file of files.sort()) {
    try {
      if (file.endsWith('.html')) checkHtml(file);
      else if (file.endsWith('.ts') && !file.endsWith('.spec.ts')) checkTs(file);
    } catch (err) {
      console.error('verify-ui-text: ошибка разбора ' + rel(file) + ': ' + err.message);
      return 2;
    }
  }

  const kept = findings.filter((f) => !isIntentional(f));
  const intentional = findings.filter((f) => isIntentional(f));
  kept.sort((a, b) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1));

  const summary = {
    checked: { html: checked.html, ts: checked.ts, total: checked.html + checked.ts },
    findingCount: kept.length,
    findings: kept,
    intentionalCount: intentional.length,
    intentional: intentional.map((f) => ({ file: f.file, line: f.line, text: f.text })),
  };

  if (jsonOnly) {
    console.log(JSON.stringify(summary, null, 2));
  } else {
    console.log('verify-ui-text: проверено файлов ' + summary.checked.total +
      ' (html ' + summary.checked.html + ', ts ' + summary.checked.ts + ')');
    if (kept.length === 0) {
      console.log('захардкоженного английского текста в UI не найдено');
    } else {
      console.log('НАЙДЕНО мест с английским текстом без перевода: ' + kept.length);
      for (const f of kept) {
        console.log('  ' + f.file + ':' + f.line + '  [' + f.kind + '] ' + f.detail);
        console.log('      "' + f.text + '"');
      }
      console.log('');
      console.log('Как чинить: добавить ключ в assets/data/i18n/*.json и заменить текст на');
      console.log('{{ \'key\' | translate }} в шаблоне или на translate.instant(\'key\') в TS.');
    }
    if (intentional.length) {
      console.log('исключено намеренно (по списку INTENTIONAL_UNTRANSLATED): ' + intentional.length);
      for (const f of intentional) console.log('  ' + f.file + ':' + f.line + '  "' + f.text + '"');
    }
    // Итоговая строка с маркером ИТОГ: - её показывает светофор run-all-checks.ps1
    // в качестве причины FAIL, иначе он берёт последнюю строку вывода.
    console.log('ИТОГ: находок ' + kept.length + ' в файлах ' + new Set(kept.map((f) => f.file)).size +
      ', намеренно исключено ' + intentional.length);
  }

  return kept.length > 0 ? 1 : 0;
}

process.exit(main());

