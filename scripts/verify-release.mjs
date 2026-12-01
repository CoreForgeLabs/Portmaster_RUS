#!/usr/bin/env node
/**
 * verify-release.mjs — проверка уже опубликованного релиза по факту, а не по логу публикатора.
 *
 * Запуск:
 *   node scripts/verify-release.mjs --tag v2.2.9-r3
 *   node scripts/verify-release.mjs --tag v2.2.9-r3 --dir ../work/build/v2.2.9-r3
 *   node scripts/verify-release.mjs --tag v2.2.9-r3 --json
 *   node scripts/verify-release.mjs --tag v2.2.9-r8 --commitish 786caf29   (тег стоит на этом коммите)
 *
 * Что проверяется:
 *   - релиз с таким тегом существует и не draft;
 *   - на месте все обязательные ассеты (portmaster.zip, portmaster-core.exe,
 *     manifest-<версия>.json, manifest.json), у каждого state=uploaded и ненулевой размер;
 *   - манифест скачивается и разбирается, его tag/версия/ревизия совпадают с тегом;
 *   - у каждого артефакта в манифесте корректный SHA-256 (64 hex), размер и https-URL
 *     с разрешённого хоста (тот же белый список, что в service/updates/community);
 *   - SHA-256 и размеры из манифеста совпадают с дайджестами, которые посчитал GitHub;
 *   - если задан --dir: локальные файлы побайтово те же (SHA-256 + размер);
 *   - если задан --commitish: тег на GitHub указывает ровно на этот коммит. Это ловит
 *     случай, когда релиз создан через API без target_commitish и GitHub поставил тег
 *     на вершину ветки по умолчанию (у нас development) вместо собранного коммита.
 *
 * Коды возврата: 0 — всё сошлось, 1 — есть расхождения, 2 — проверку не удалось выполнить
 * (нет сети, нет ответа API).
 *
 * Про коды возврата: завершать процесс через process.exit() сразу после сетевых запросов
 * нельзя — Node 24 на Windows в этом случае отдаёт -1073740791 вместо заданного кода.
 * Поэтому здесь main() возвращает код, а выставляется он через process.exitCode.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const ALLOWED_HOSTS = new Set([
  'github.com',
  'api.github.com',
  'objects.githubusercontent.com',
  'release-assets.githubusercontent.com',
  'raw.githubusercontent.com',
]);

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex').toUpperCase();

function parseArgs(argv) {
  const arg = (name, fallback = '') => {
    const i = argv.indexOf(name);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
  };
  return {
    jsonOnly: argv.includes('--json'),
    tag: arg('--tag'),
    owner: arg('--owner', 'CoreForgeLabs'),
    repo: arg('--repo', 'Portmaster_RUS'),
    localDir: arg('--dir'),
    commitish: arg('--commitish'),
    token: process.env.GITHUB_TOKEN || process.env.PORTMASTER_RU_GH_TOKEN || '',
  };
}

/**
 * Загрузка с повторами. Ассет, загруженный секунду назад, по browser_download_url
 * ещё отдаёт 404: файл уже в релизе, а CDN его ещё не раздаёт. Без повторов любая
 * публикация «проваливала» проверку на ровном месте.
 */
async function fetchWithRetry(url, opts, attempts = 6, delayMs = 1000) {
  let lastError = null;
  for (let i = 1; i <= attempts; i += 1) {
    try {
      const res = await fetch(url, opts);
      if (res.ok) return res;
      // 404 (не разъехалось по CDN) и 5xx (временная ошибка) - имеет смысл повторить.
      if (res.status !== 404 && res.status < 500) return res;
      lastError = new Error('HTTP ' + res.status + ' (попытка ' + i + ' из ' + attempts + ')');
    } catch (err) {
      lastError = err;
    }
    if (i < attempts) await new Promise((resolve) => setTimeout(resolve, delayMs * i));
  }
  throw lastError || new Error('не удалось загрузить ' + url);
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Байты ассета. Сначала API-эндпоинт ассета: он отдаёт то, что реально лежит в релизе,
 * и не проходит через CDN. Ссылка releases/download/... после перезаписи ассета какое-то
 * время отдаёт прошлую копию файла - проверка ловила это как «манифест не сходится».
 */
async function fetchAssetBytes(asset, apiUrl, downloadHeaders) {
  const apiResponse = await fetch(apiUrl + '/releases/assets/' + asset.id, {
    headers: { 'User-Agent': downloadHeaders['User-Agent'], Accept: 'application/octet-stream' },
    cache: 'no-store',
  });
  if (apiResponse.ok) return apiResponse;
  return fetchWithRetry(asset.browser_download_url, { headers: downloadHeaders, redirect: 'follow' });
}

/** Совпадают ли размеры и SHA-256 артефактов из манифеста с тем, что посчитал GitHub. */
function manifestMatchesAssets(manifest, byName) {
  const artifacts = (manifest && manifest.RusManifest && Array.isArray(manifest.RusManifest.artifacts))
    ? manifest.RusManifest.artifacts
    : [];
  if (!artifacts.length) return false;
  for (const a of artifacts) {
    const asset = byName.get(a.filename);
    if (!asset || asset.size !== a.size) return false;
    const ghDigest = asset.digest ? String(asset.digest).replace(/^sha256:/i, '').toUpperCase() : '';
    if (!ghDigest || ghDigest !== String(a.sha256).toUpperCase()) return false;
  }
  return true;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!args.tag) {
    console.error('usage: node scripts/verify-release.mjs --tag <tag> [--dir <каталог>] [--json]');
    return 2;
  }

  // Тег нашего формата: v2.2.9 или v2.2.9-r3. Версия задаёт имя ассета с манифестом.
  const tagMatch = /^v?(\d+(?:\.\d+){1,3})(?:-r(\d+))?$/.exec(args.tag);
  if (!tagMatch) {
    console.error('тег не нашего формата: ' + args.tag);
    return 2;
  }
  const version = tagMatch[1];
  const revision = tagMatch[2] ? Number(tagMatch[2]) : 0;

  // cache: 'no-store' обязателен: сразу после перезагрузки ассетов GitHub успевает
  // отдать закешированный список, и проверка подтвердила бы прошлое состояние.
  const headers = { 'User-Agent': 'portmaster-rus-verify-release', Accept: 'application/vnd.github+json', 'Cache-Control': 'no-cache' };
  // Для самих файлов - обычный Accept. Если отправить на адрес скачивания заголовок
  // Accept: application/vnd.github+json (или Cache-Control: no-cache), GitHub уводит
  // запрос на устаревший blob и отдаёт 404 BlobNotFound, хотя ассет на месте.
  // Проверено на живом релизе: с этими заголовками 404, без них - 200.
  const downloadHeaders = { 'User-Agent': 'portmaster-rus-verify-release', Accept: '*/*' };
  if (args.token) headers.Authorization = 'Bearer ' + args.token;

  const problems = [];
  const notes = [];
  const fail = (m) => problems.push(m);
  const note = (m) => notes.push(m);

  const checkUrl = (u, label) => {
    let parsed;
    try { parsed = new URL(u); } catch { fail(label + ': не URL — ' + u); return; }
    if (parsed.protocol !== 'https:') fail(label + ': не https — ' + u);
    if (!ALLOWED_HOSTS.has(parsed.host)) fail(label + ': хост вне белого списка — ' + parsed.host);
  };

  const apiUrl = 'https://api.github.com/repos/' + args.owner + '/' + args.repo;
  let release;
  try {
    const res = await fetch(apiUrl + '/releases/tags/' + encodeURIComponent(args.tag), { headers, cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status + ' — ' + (await res.text()).slice(0, 200));
    release = await res.json();
  } catch (err) {
    console.error('не удалось получить релиз: ' + err.message);
    return 2;
  }

  if (release.draft) fail('релиз помечен как draft');
  if (release.tag_name !== args.tag) fail('тег ответа ' + release.tag_name + ' не равен запрошенному ' + args.tag);

// Тег должен указывать на тот коммит, из которого собраны артефакты: иначе релиз
// помечен чужим кодом и по нему нельзя воспроизвести сборку.
if (args.commitish) {
  const want = String(args.commitish).trim().toLowerCase();
  try {
    const refRes = await fetch(apiUrl + '/git/ref/tags/' + encodeURIComponent(args.tag), { headers, cache: 'no-store' });
    if (!refRes.ok) {
      fail('не удалось прочитать тег ' + args.tag + ' через API: HTTP ' + refRes.status);
    } else {
      const ref = await refRes.json();
      let sha = ref && ref.object ? String(ref.object.sha || '') : '';
      const kind = ref && ref.object ? String(ref.object.type || '') : '';
      if (kind === 'tag' && sha) {
        const tagRes = await fetch(apiUrl + '/git/tags/' + sha, { headers, cache: 'no-store' });
        if (!tagRes.ok) fail('тег аннотированный, но объект тега не читается: HTTP ' + tagRes.status);
        else {
          const tagObj = await tagRes.json();
          sha = tagObj && tagObj.object ? String(tagObj.object.sha || '') : '';
        }
      }
      if (!sha) fail('у тега ' + args.tag + ' не удалось определить коммит');
      else if (!sha.toLowerCase().startsWith(want) && !want.startsWith(sha.toLowerCase())) {
        fail('тег ' + args.tag + ' стоит на коммите ' + sha.slice(0, 7) + ', а собран из ' + want.slice(0, 7));
      } else {
        note('тег ' + args.tag + ' -> коммит ' + sha.slice(0, 7) + ' (' + (kind === 'tag' ? 'аннотированный' : 'легковесный') + ')');
      }
    }
  } catch (err) {
    fail('проверка коммита тега не удалась: ' + (err && err.message ? err.message : err));
  }
}
  note('релиз: ' + release.html_url);

  const assets = Array.isArray(release.assets) ? release.assets : [];
  const byName = new Map(assets.map((a) => [a.name, a]));
  const required = ['portmaster.zip', 'portmaster-core.exe', 'manifest-' + version + '.json', 'manifest.json'];
  for (const name of required) {
    const a = byName.get(name);
    if (!a) { fail('нет ассета ' + name); continue; }
    if (a.state !== 'uploaded') fail('ассет ' + name + ' в состоянии ' + a.state);
    if (!(a.size > 0)) fail('ассет ' + name + ' пустой');
    checkUrl(a.browser_download_url, 'ассет ' + name);
  }

  // Манифест скачиваем и разбираем как обычный файл: важно именно то, что лежит в релизе.
  let manifest = null;
  const manifestAsset = byName.get('manifest-' + version + '.json');
  if (!manifestAsset) {
    fail('нет манифеста manifest-' + version + '.json, проверять нечего');
  } else {
    // Манифест перезаписывается при каждой публикации, и несколько секунд после загрузки
    // по ссылке может приходить прошлая копия. Повторяем, пока он не сойдётся с ассетами.
    let lastError = null;
    for (let attempt = 1; attempt <= 8; attempt += 1) {
      try {
        const res = await fetchAssetBytes(manifestAsset, apiUrl, downloadHeaders);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        // Релиз читает не Node, а Go-ядро: encoding/json падает на метке BOM, и установка
        // обновления упирается в "invalid character 'ï'". Node прячет BOM при декодировании,
        // поэтому смотрим байты, а не текст.
        const manifestBytes = new Uint8Array(await res.arrayBuffer());
        if (manifestBytes.length > 2 && manifestBytes[0] === 0xef && manifestBytes[1] === 0xbb && manifestBytes[2] === 0xbf) {
          throw new Error('манифест начинается с метки BOM: Go-ядро такой файл не разберёт');
        }
        manifest = JSON.parse(new TextDecoder().decode(manifestBytes));
        lastError = null;
        if (manifestMatchesAssets(manifest, byName)) break;
        lastError = new Error('манифест ещё не совпадает с ассетами (попытка ' + attempt + ' из 8)');
      } catch (err) {
        manifest = null;
        lastError = err;
      }
      if (attempt < 8) await sleep(1000 * attempt);
    }
    if (!manifest) fail('манифест не скачивается/не разбирается: ' + (lastError ? lastError.message : 'неизвестно'));
  }

  if (manifest) {
    note('манифест без BOM, ядро его разберёт');
    if (args.localDir) {
      for (const name of ['manifest-' + version + '.json', 'manifest.json']) {
        const p = path.join(args.localDir, name);
        if (!fs.existsSync(p)) continue;
        const buf = fs.readFileSync(p);
        if (buf.length > 2 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
          fail('локальный ' + name + ' начинается с BOM: ядро не прочитает манифест');
        }
      }
    }
    if (manifest.Version !== version) fail('Version в манифесте ' + manifest.Version + ' не равен ' + version);
    const rus = manifest.RusManifest || {};
    if (rus.tag && rus.tag !== args.tag) fail('RusManifest.tag ' + rus.tag + ' не равен ' + args.tag);
    if (typeof rus.revision === 'number' && rus.revision !== revision) fail('RusManifest.revision ' + rus.revision + ' не равен ' + revision);
    if (rus.manifestVersion !== 1) fail('manifestVersion ' + rus.manifestVersion + ' не поддерживается');

    const artifacts = Array.isArray(rus.artifacts) ? rus.artifacts : [];
    if (!artifacts.length) fail('в манифесте нет ни одного артефакта');
    if (artifacts.length > 2) fail('в манифесте ' + artifacts.length + ' артефактов, установщик ставит только portmaster.zip и portmaster-core.exe');

    let localChecked = 0;
    for (const a of artifacts) {
      const label = 'манифест: ' + (a.filename || '?');
      if (!a.filename) { fail('артефакт без filename'); continue; }
      if (!/^[0-9a-fA-F]{64}$/.test(String(a.sha256 || ''))) fail(label + ': некорректный sha256');
      if (!(a.size > 0)) fail(label + ': размер не задан');
      for (const u of a.urls || []) checkUrl(u, label);

      // Сверка с тем, что посчитал GitHub при загрузке.
      const asset = byName.get(a.filename);
      if (!asset) { fail(label + ': файла нет в релизе'); continue; }
      if (asset.size !== a.size) fail(label + ': размер в манифесте ' + a.size + ', на GitHub ' + asset.size);
      const ghDigest = asset.digest ? String(asset.digest).replace(/^sha256:/i, '').toUpperCase() : '';
      if (!ghDigest) fail(label + ': GitHub не отдал дайджест, сверить нечем');
      else if (ghDigest !== String(a.sha256).toUpperCase()) fail(label + ': SHA-256 в манифесте ' + a.sha256 + ', на GitHub ' + ghDigest);

      // Локальная сборка должна быть ровно тем, что уехало в релиз.
      if (args.localDir) {
        const p = path.join(args.localDir, a.filename);
        if (!fs.existsSync(p)) { fail(label + ': нет локального файла ' + p); continue; }
        const buf = fs.readFileSync(p);
        const localSha = sha256(buf);
        if (buf.length !== a.size) fail(label + ': локальный размер ' + buf.length + ' не равен ' + a.size);
        if (localSha !== String(a.sha256).toUpperCase()) fail(label + ': локальный SHA-256 ' + localSha + ' не равен манифесту');
        localChecked += 1;
      }
    }
    if (args.localDir) note('сверено локальных файлов: ' + localChecked);
  }

  const report = {
    tag: args.tag,
    version,
    revision,
    releaseUrl: release.html_url,
    assets: assets.map((a) => ({ name: a.name, size: a.size, state: a.state, digest: a.digest || null })),
    notes,
    problems,
    ok: problems.length === 0,
  };

  if (args.jsonOnly) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log('релиз ' + args.tag + ': ' + release.html_url);
    for (const a of report.assets) console.log('  ' + a.name.padEnd(24) + String(a.size).padStart(10) + '  ' + a.state + '  ' + (a.digest || '-'));
    for (const n of notes) console.log('  ' + n);
    if (problems.length) {
      console.log('ПРОБЛЕМЫ:');
      for (const p of problems) console.log('  FAIL: ' + p);
    } else {
      console.log('  OK: тег, состав ассетов, манифест, SHA-256 и размеры сходятся');
    }
  }

  return problems.length ? 1 : 0;
}

main().then(
  (code) => { process.exitCode = code; },
  (err) => { console.error('сбой проверки: ' + (err && err.stack ? err.stack : err)); process.exitCode = 2; },
);
