import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

/**
 * 组装运行时目录：仅复制网页运行所需文件，避免把服务端源码、测试和本地配置发布出去。
 */
const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outIndex = process.argv.indexOf('--out');
const outRoot = path.resolve(repoRoot, outIndex > -1 ? process.argv[outIndex + 1] : 'public');
const publicFiles = [
  'index.html',
  'learn.html',
  'theme.css',
  'youtube-player.html',
  'web-videos.js',
  'web-session.js',
  'web-api.js',
  'web-ui.js',
  'web-tutorials.js',
  'manifest.webmanifest',
  'web-icon.png'
];

fs.rmSync(outRoot, { recursive: true, force: true });
fs.mkdirSync(outRoot, { recursive: true });
for (const file of publicFiles) {
  const source = path.join(repoRoot, file);
  if (!fs.existsSync(source)) throw new Error(`缺少运行文件：${file}`);
  fs.copyFileSync(source, path.join(outRoot, file));
}
fs.cpSync(path.join(repoRoot, 'assets'), path.join(outRoot, 'assets'), { recursive: true });

const required = path.join(outRoot, 'learn.html');
if (!fs.existsSync(required)) throw new Error('构建结果缺少 learn.html');
console.log(`public prepared: ${outRoot}`);
