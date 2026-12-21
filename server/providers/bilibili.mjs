import { ProviderError, parseClock, safeThumbnail, stripHtml, toCount } from './shared.mjs';

const BVID_PATTERN = /^BV[0-9A-Za-z]{10}$/;
const ENDPOINT = 'https://api.bilibili.com/x/web-interface/search/type';
const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36';
const COOKIE_TTL = 20 * 60 * 1000;

let cookieCache = { value: '', at: 0 };

export function resetBilibiliCookie() {
  cookieCache = { value: '', at: 0 };
}

/** 把 B站返回条目规范化为统一结构；无法验证的条目直接丢弃。 */
export function mapBilibiliResult(row) {
  if (!row || typeof row !== 'object') return null;
  const bvid = String(row.bvid || '').trim();
  if (!BVID_PATTERN.test(bvid)) return null;
  const title = stripHtml(row.title);
  if (!title) return null;
  const page = Number.parseInt(row.page, 10);
  return {
    platform: 'B站',
    id: bvid,
    bvid,
    page: Number.isInteger(page) && page > 0 && page < 10000 ? page : 1,
    title: title.slice(0, 200),
    author: stripHtml(row.author).slice(0, 80),
    description: stripHtml(row.description || '').slice(0, 300),
    durationSeconds: parseClock(row.duration),
    views: toCount(row.play),
    publishedAt: Number.isFinite(Number(row.pubdate)) ? new Date(Number(row.pubdate) * 1000).toISOString() : '',
    thumbnail: safeThumbnail(row.pic, /(^|\.)hdslb\.com$/)
  };
}

function errorFor(code, message) {
  if (code === -412) {
    return new ProviderError('B站风控暂时限制了自动检索，请稍后再试；服务端配置 BILIBILI_COOKIE 可提升稳定性。', { code: 'RISK_CONTROL' });
  }
  if (code === -101) {
    return new ProviderError('B站接口要求登录凭证，请由服务端配置 BILIBILI_COOKIE。', { code: 'AUTH_REQUIRED' });
  }
  return new ProviderError(`B站检索未成功${message ? `：${message}` : ''}`, { code: `BILI_${code}` });
}

/** 匿名检索先访问一次首页拿到 buvid3 等会话 Cookie，明显降低 412 概率。 */
async function sessionCookie(config, fetchImpl) {
  if (config.bilibiliCookie) return config.bilibiliCookie;
  if (cookieCache.value && Date.now() - cookieCache.at < COOKIE_TTL) return cookieCache.value;
  try {
    const response = await fetchImpl('https://www.bilibili.com/', {
      headers: { 'User-Agent': USER_AGENT, Accept: 'text/html,application/xhtml+xml' },
      signal: AbortSignal.timeout(config.timeoutMs)
    });
    const raw = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : [];
    const cookies = raw.map(item => String(item).split(';')[0]).filter(Boolean).join('; ');
    cookieCache = { value: cookies, at: Date.now() };
    return cookies;
  } catch {
    return '';
  }
}

async function requestOnce({ keyword, limit, cookie, config, fetchImpl }) {
  const url = new URL(ENDPOINT);
  url.searchParams.set('search_type', 'video');
  url.searchParams.set('keyword', keyword);
  url.searchParams.set('page', '1');
  url.searchParams.set('page_size', String(Math.min(30, Math.max(10, limit * 3))));
  url.searchParams.set('order', 'totalrank');

  const headers = {
    'User-Agent': USER_AGENT,
    Referer: 'https://www.bilibili.com/',
    Origin: 'https://www.bilibili.com',
    Accept: 'application/json, text/plain, */*',
    'Accept-Language': 'zh-CN,zh;q=0.9'
  };
  if (cookie) headers.Cookie = cookie;

  let response;
  try {
    response = await fetchImpl(url, { headers, signal: AbortSignal.timeout(config.timeoutMs) });
  } catch {
    throw new ProviderError('当前服务器无法访问 B站，暂时无法检索教程。', { code: 'NETWORK' });
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (payload && typeof payload.code === 'number') {
    if (payload.code !== 0) throw errorFor(payload.code, payload.message);
  } else if (!response.ok) {
    if (response.status === 412) {
      throw new ProviderError('B站风控暂时限制了自动检索，请稍后再试；服务端配置 BILIBILI_COOKIE 可提升稳定性。', { code: 'RISK_CONTROL' });
    }
    throw new ProviderError(`B站接口返回 HTTP ${response.status}，暂时无法检索教程。`, { code: 'HTTP' });
  }
  const rows = Array.isArray(payload?.data?.result) ? payload.data.result : [];
  const items = rows
    .filter(row => !row?.type || row.type === 'video')
    .map(mapBilibiliResult)
    .filter(Boolean);
  return { items, total: items.length };
}

export async function searchBilibili({ keyword, limit = 6, config, fetchImpl = fetch }) {
  if (!config.enableBilibili) {
    throw new ProviderError('服务端已关闭 B站检索。', { code: 'DISABLED' });
  }
  let cookie = await sessionCookie(config, fetchImpl);
  try {
    return await requestOnce({ keyword, limit, cookie, config, fetchImpl });
  } catch (error) {
    const retryable = error instanceof ProviderError && error.code === 'RISK_CONTROL' && !config.bilibiliCookie;
    if (!retryable) throw error;
    // 风控只重试一次，并强制刷新会话 Cookie，避免对平台造成额外压力。
    resetBilibiliCookie();
    await new Promise(resolve => setTimeout(resolve, 800));
    cookie = await sessionCookie(config, fetchImpl);
    return requestOnce({ keyword, limit, cookie, config, fetchImpl });
  }
}
