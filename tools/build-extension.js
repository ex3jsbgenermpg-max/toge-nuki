#!/usr/bin/env node
// Chrome / Edge 用の拡張機能を組み立てる。
//
//   node tools/build-extension.js            → extension/ と docs/toge-nuki-chrome.zip を作る
//   node tools/build-extension.js --api-origin http://127.0.0.1:8787 --out /tmp/ext-test
//                                            → テスト用（偽のGeminiサーバーに向けた版）
//
// ユーザースクリプト（toge-nuki-x.user.js）が唯一の元。拡張機能のコードはそこから生成する。

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const API_ORIGIN = opt('--api-origin', 'https://generativelanguage.googleapis.com');
const OUT = path.resolve(opt('--out', path.join(ROOT, 'extension')));
const isRelease = API_ORIGIN === 'https://generativelanguage.googleapis.com';

const userscript = fs.readFileSync(path.join(ROOT, 'toge-nuki-x.user.js'), 'utf8');
const version = (userscript.match(/@version\s+([\d.]+)/) || [])[1];
if (!version) throw new Error('@version が見つかりません');

// メタデータ部分を取り除いた本体
const body = userscript.replace(/^\/\/ ==UserScript==[\s\S]*?\/\/ ==\/UserScript==\s*/, '');
let core = body;
if (!isRelease) {
  core = core.replace(
    "const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';",
    "const API_BASE = '" + API_ORIGIN + "/v1beta/models/';",
  );
  if (core === body) throw new Error('API_BASE の置き換えに失敗しました');
}

const shim = fs.readFileSync(path.join(ROOT, 'extension-src', 'gm-shim.js'), 'utf8');
const background = fs
  .readFileSync(path.join(ROOT, 'extension-src', 'background.js'), 'utf8')
  .replace('__API_ORIGIN__', API_ORIGIN);

const header =
  '// トゲ抜き for X v' +
  version +
  '（Chrome / Edge 拡張機能版）\n// このファイルは tools/build-extension.js が toge-nuki-x.user.js から自動生成します。直接編集しないでください。\n\n';

const manifest = {
  manifest_version: 3,
  name: 'トゲ抜き for X',
  short_name: 'トゲ抜き',
  version,
  description:
    'Xで、根拠のない「他者への攻撃的な感想」だけをAIで判定し、自分の画面で折りたたみます。根拠のある批判や自分の弱音はそのまま表示します。',
  homepage_url: 'https://ex3jsbgenermpg-max.github.io/toge-nuki/',
  icons: { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
  action: {
    default_title: 'トゲ抜き for X の設定',
    default_icon: { 16: 'icons/icon16.png', 32: 'icons/icon32.png' },
  },
  permissions: ['storage'],
  host_permissions: [API_ORIGIN + '/*'],
  background: { service_worker: 'background.js' },
  content_scripts: [
    {
      matches: ['https://x.com/*', 'https://twitter.com/*', 'https://mobile.x.com/*', 'https://mobile.twitter.com/*'],
      js: ['content.js'],
      run_at: 'document_start',
    },
  ],
};

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'icons'), { recursive: true });
fs.writeFileSync(path.join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
fs.writeFileSync(path.join(OUT, 'content.js'), header + shim + '\n' + core);
fs.writeFileSync(path.join(OUT, 'background.js'), header + background);

// アイコン（sharp があれば SVG から作る。無ければ既存の icons をそのまま使う）
async function icons() {
  const srcSvg = path.join(ROOT, 'extension-src', 'icon.svg');
  const cached = path.join(ROOT, 'extension-src', 'icons');
  let sharp = null;
  for (const p of ['sharp', path.join(process.env.HOME || '', '.npm-global/lib/node_modules/sharp')]) {
    try {
      sharp = require(p);
      break;
    } catch (e) {
      /* 次を試す */
    }
  }
  fs.mkdirSync(cached, { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    const dest = path.join(cached, 'icon' + size + '.png');
    if (sharp) await sharp(srcSvg, { density: 384 }).resize(size, size).png().toFile(dest);
    fs.copyFileSync(dest, path.join(OUT, 'icons', 'icon' + size + '.png'));
  }
}

icons()
  .then(() => {
    if (isRelease && !opt('--out')) {
      const zipPath = path.join(ROOT, 'docs', 'toge-nuki-chrome.zip');
      fs.rmSync(zipPath, { force: true });
      execFileSync('zip', ['-q', '-r', '-X', zipPath, '.'], { cwd: OUT });
      console.log('zip:', path.relative(ROOT, zipPath));
    }
    console.log('built v' + version + ' →', OUT, '(API:', API_ORIGIN + ')');
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
