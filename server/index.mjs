import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile, platformStatus, readConfig } from './config.mjs';
import { matchLessonTutorials } from './tutorials.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, '..');
loadEnvFile(repoRoot);
loadEnvFile(process.cwd());

const config = readConfig();
const publicRoot = process.env.PUBLIC_ROOT ? path.resolve(process.env.PUBLIC_ROOT) : path.join(repoRoot, 'public');
const PORT = Number(process.env.PORT) || 8080;
const ALLOWED_ORIGIN = String(process.env.TUTORIAL_ALLOWED_ORIGIN || '').trim();

const STATIC_FILES = new Set([
  '/index.html', '/learn.html', '/theme.css', '/youtube-player.html',
  '/web-videos.js', '/web-session.js', '/web-api.js', '/web-ui.js', '/web-tutorials.js',
  '/manifest.webmanifest', '/web-icon.png'
]);
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf'
};

const buckets = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (buckets.get(ip) || []).filter(at => now - at < 60000);
  if (list.length >= 30) {
    buckets.set(ip, list);
    return true;
  }
  list.push(now);
  buckets.set(ip, list);
  if (buckets.size > 500) buckets.delete(buckets.keys().next().value);
  return false;
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    ...headers
  });
  res.end(body);
}

function sendJson(res, status, payload, origin = '') {
  const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
  if (origin) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers.Vary = 'Origin';
  }
  send(res, status, JSON.stringify(payload), headers);
}

function corsOrigin(req) {
  if (!ALLOWED_ORIGIN) return '';
  const origin = String(req.headers.origin || '');
  return origin && origin === ALLOWED_ORIGIN ? origin : '';
}

async function readJsonBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('请求内容过大。'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(Object.assign(new Error('请求格式不是有效的 JSON。'), { statusCode: 400 }));
      }
    });
    req.on('error', reject);
  });
}

async function handleApi(req, res, url) {
  const origin = corsOrigin(req);
  if (req.method === 'OPTIONS') {
    const headers = { 'Cache-Control': 'no-store' };
    if (origin) {
      headers['Access-Control-Allow-Origin'] = origin;
      headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
      headers['Access-Control-Allow-Headers'] = 'Content-Type';
      headers['Access-Control-Max-Age'] = '600';
    }
    send(res, origin ? 204 : 403, '', headers);
    return;
  }

  if (url.pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, service: 'skillpath-tutorials' }, origin);
    return;
  }

  if (url.pathname === '/api/tutorials/status' && req.method === 'GET') {
    sendJson(res, 200, {
      ok: true,
      service: 'skillpath-tutorials',
      platforms: platformStatus(config),
      policy: '仅服务端持有密钥；不返回平台推荐流内容。'
    }, origin);
    return;
  }

  if (url.pathname === '/api/tutorials/match') {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: '请使用 POST 请求。' }, origin);
      return;
    }
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim();
    if (rateLimited(ip)) {
      sendJson(res, 429, { ok: false, error: '请求过于频繁，请稍后再试。' }, origin);
      return;
    }
    let body;
    try {
      body = await readJsonBody(req);
    } catch (error) {
      sendJson(res, error.statusCode || 400, { ok: false, error: error.message }, origin);
      return;
    }
    try {
      const result = await matchLessonTutorials(body, config);
      sendJson(res, 200, result, origin);
    } catch (error) {
      sendJson(res, error.statusCode || 502, { ok: false, error: error.message || '教程匹配暂时失败。' }, origin);
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: '接口不存在。' }, origin);
}

async function serveStatic(req, res, url) {
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    send(res, 400, 'Bad Request');
    return;
  }
  if (pathname.includes('\0') || pathname.includes('..')) {
    send(res, 400, 'Bad Request');
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  const assetLike = /^\/assets\/[\w./-]+\.(svg|png|jpe?g|webp|gif|css|js|woff2?|ttf)$/i.test(pathname);
  if (!STATIC_FILES.has(pathname) && !assetLike) {
    send(res, 404, 'Not Found');
    return;
  }
  const file = path.join(publicRoot, pathname);
  if (!file.startsWith(publicRoot + path.sep)) {
    send(res, 403, 'Forbidden');
    return;
  }
  try {
    const data = await fs.readFile(file);
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const cacheControl = type.startsWith('text/html') ? 'no-store' : 'public, max-age=3600';
    send(res, 200, req.method === 'HEAD' ? '' : data, { 'Content-Type': type, 'Cache-Control': cacheControl });
  } catch {
    send(res, 404, 'Not Found');
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      send(res, 405, 'Method Not Allowed');
      return;
    }
    await serveStatic(req, res, url);
  } catch (error) {
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: '服务器内部错误。' });
    else res.end();
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`SkillPath tutorial service listening on 0.0.0.0:${PORT}`);
});
