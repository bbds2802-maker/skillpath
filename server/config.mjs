import fs from 'node:fs';
import path from 'node:path';

/**
 * 读取本地 .env（仅用于本地开发）。已存在的 process.env 优先，避免覆盖部署环境变量。
 */
export function loadEnvFile(rootDir, filename = '.env') {
  const file = path.join(rootDir, filename);
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return;
  }
  for (const line of raw.split(/\r?\n/)) {
    const text = line.trim();
    if (!text || text.startsWith('#')) continue;
    const index = text.indexOf('=');
    if (index < 1) continue;
    const key = text.slice(0, index).trim();
    let value = text.slice(index + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

function positiveInt(value, fallback, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export function readConfig(env = process.env) {
  return {
    youtubeKey: String(env.YOUTUBE_API_KEY || '').trim(),
    bilibiliCookie: String(env.BILIBILI_COOKIE || '').trim(),
    // B站公开检索可匿名调用；如服务器出口被风控，可在服务端注入登录 Cookie。
    enableBilibili: String(env.BILIBILI_ENABLED || 'true').toLowerCase() !== 'false',
    timeoutMs: positiveInt(env.TUTORIAL_HTTP_TIMEOUT_MS, 9000, 3000, 20000),
    cacheTtlMs: positiveInt(env.TUTORIAL_CACHE_TTL_SECONDS, 900, 60, 86400) * 1000,
    failureTtlMs: 30 * 1000,
    userAgent: String(env.TUTORIAL_USER_AGENT || '').trim() || 'SkillPathTutorialMatcher/1.0 (+https://github.com/bbds2802-maker/skillpath)'
  };
}

/**
 * 只暴露平台是否具备检索条件，不泄露密钥内容。
 */
export function platformStatus(config) {
  return {
    YouTube: config.youtubeKey
      ? { configured: true, reason: '' }
      : { configured: false, reason: '服务端未配置 YOUTUBE_API_KEY，无法调用 YouTube 官方检索接口。' },
    B站: config.enableBilibili
      ? { configured: true, reason: '' }
      : { configured: false, reason: '服务端已关闭 B站检索（BILIBILI_ENABLED=false）。' },
    小红书: { configured: false, reason: '小红书未提供公开的教程检索接口，无法自动检索；可在课程下方查看已保存的原帖。' }
  };
}
