import { ProviderError, parseIsoDuration, safeThumbnail, stripHtml, toCount } from './shared.mjs';

const ENDPOINT = 'https://www.googleapis.com/youtube/v3/';

function mapSnippet(row) {
  const id = String(row?.id?.videoId || '').trim();
  if (!/^[A-Za-z0-9_-]{11}$/.test(id)) return null;
  if (row?.snippet?.liveBroadcastContent && row.snippet.liveBroadcastContent !== 'none') return null;
  const title = stripHtml(row?.snippet?.title);
  if (!title) return null;
  return {
    platform: 'YouTube',
    id,
    videoId: id,
    title: title.slice(0, 200),
    author: stripHtml(row?.snippet?.channelTitle).slice(0, 80),
    description: stripHtml(row?.snippet?.description || '').slice(0, 300),
    durationSeconds: 0,
    views: 0,
    publishedAt: row?.snippet?.publishedAt || '',
    thumbnail: safeThumbnail(row?.snippet?.thumbnails?.medium?.url || row?.snippet?.thumbnails?.default?.url, /(^|\.)ytimg\.com$/)
  };
}

export function mapYouTubeResult(row) {
  return mapSnippet(row);
}

function reasonFor(payload, status) {
  const reason = payload?.error?.errors?.[0]?.reason || '';
  if (reason === 'quotaExceeded') return 'YouTube 今日检索额度已用完，请稍后或更换服务端密钥。';
  if (reason === 'keyInvalid' || reason === 'badRequest') return '服务端 YOUTUBE_API_KEY 无效，请检查配置。';
  if (reason === 'ipRefererBlocked') return '当前服务器所在网络被 YouTube 接口拒绝访问。';
  if (reason === 'accessNotConfigured') return '服务端项目尚未启用 YouTube Data API v3。';
  return `YouTube 接口返回 HTTP ${status}，暂时无法检索教程。`;
}

async function callApi(path, params, config, fetchImpl) {
  const url = new URL(path, ENDPOINT);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  url.searchParams.set('key', config.youtubeKey);
  let response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(config.timeoutMs), headers: { Accept: 'application/json' } });
  } catch {
    throw new ProviderError('当前服务器无法访问 YouTube，暂时无法检索教程。', { code: 'NETWORK' });
  }
  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  if (!response.ok) throw new ProviderError(reasonFor(payload, response.status), { code: 'YOUTUBE_HTTP' });
  return payload;
}

export async function searchYouTube({ keyword, limit = 6, config, fetchImpl = fetch }) {
  if (!config.youtubeKey) {
    throw new ProviderError('服务端未配置 YOUTUBE_API_KEY，无法调用 YouTube 官方检索接口。', { code: 'NOT_CONFIGURED' });
  }
  const search = await callApi('search', {
    part: 'snippet',
    type: 'video',
    maxResults: String(Math.min(25, Math.max(10, limit * 3))),
    q: keyword,
    relevanceLanguage: 'zh-Hans',
    safeSearch: 'moderate',
    videoEmbeddable: 'true'
  }, config, fetchImpl);
  const items = (search?.items || []).map(mapYouTubeResult).filter(Boolean);
  if (!items.length) return { items: [], total: 0 };

  // 时长与播放量来自 videos 接口；失败时保留结果但明确标注时长未知。
  let details = null;
  try {
    details = await callApi('videos', {
      part: 'contentDetails,statistics',
      id: items.map(item => item.id).join(','),
      maxResults: '50'
    }, config, fetchImpl);
  } catch {
    details = null;
  }
  if (details?.items?.length) {
    const byId = new Map(details.items.map(row => [row.id, row]));
    for (const item of items) {
      const meta = byId.get(item.id);
      if (!meta) continue;
      item.durationSeconds = parseIsoDuration(meta.contentDetails?.duration);
      item.views = toCount(meta.statistics?.viewCount);
    }
  }
  return { items, total: items.length };
}
