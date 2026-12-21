export class ProviderError extends Error {
  constructor(message, { code = 'PROVIDER_ERROR', status = 'unavailable' } = {}) {
    super(message);
    this.name = 'ProviderError';
    this.code = code;
    this.status = status;
  }
}

export function stripHtml(value) {
  return String(value || '')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** 支持 "12:34"、"1:02:03" 与纯秒数。 */
export function parseClock(value) {
  const text = String(value || '').trim();
  if (!text) return 0;
  if (/^\d+$/.test(text)) return Number(text);
  const parts = text.split(':').map(Number);
  if (!parts.length || parts.some(part => !Number.isFinite(part) || part < 0)) return 0;
  return parts.reduce((total, part) => total * 60 + part, 0);
}

/** 解析 ISO 8601 时长（YouTube contentDetails.duration）。 */
export function parseIsoDuration(value) {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(String(value || ''));
  if (!match) return 0;
  const [, days, hours, minutes, seconds] = match.map(part => Number(part || 0));
  return days * 86400 + hours * 3600 + minutes * 60 + seconds;
}

export function toCount(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.floor(number);
}

export function safeThumbnail(value, allowedHost) {
  try {
    const url = new URL(String(value || '').replace(/^\/\//, 'https://'));
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return '';
    if (allowedHost && !allowedHost.test(url.hostname)) return '';
    return url.href;
  } catch {
    return '';
  }
}
