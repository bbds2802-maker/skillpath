import { buildKeywordPlan } from './keywords.mjs';
import { rankItems } from './ranking.mjs';
import { searchBilibili } from './providers/bilibili.mjs';
import { searchYouTube } from './providers/youtube.mjs';
import { XIAOHONGSHU_STATUS } from './providers/xiaohongshu.mjs';
import { ProviderError } from './providers/shared.mjs';

export const PLATFORMS = ['YouTube', 'B站', '小红书'];
const cache = new Map();
const MAX_LESSON_TITLE = 200;

export function normalizePlatforms(input) {
  const requested = Array.isArray(input) ? input : [];
  const ordered = [...requested.filter(item => PLATFORMS.includes(item)), ...PLATFORMS];
  return [...new Set(ordered)];
}

export function clearTutorialCache() {
  cache.clear();
}

function readCache(key, ttlMs, failureTtlMs) {
  const entry = cache.get(key);
  if (!entry) return null;
  const ttl = entry.result.status === 'ok' || entry.result.status === 'empty' ? ttlMs : failureTtlMs;
  if (Date.now() - entry.at > ttl) {
    cache.delete(key);
    return null;
  }
  return entry.result;
}

function writeCache(key, result) {
  cache.set(key, { at: Date.now(), result });
  if (cache.size > 300) cache.delete(cache.keys().next().value);
}

async function runPlatform(platform, { keyword, limit, context, config, fetchImpl }) {
  const key = [platform, keyword, limit, context.minutes, context.levelHint].join('|');
  const cached = readCache(key, config.cacheTtlMs, config.failureTtlMs);
  if (cached) return { ...cached, cached: true };

  let result;
  try {
    if (platform === '小红书') {
      result = {
        platform,
        status: 'unsupported',
        reason: XIAOHONGSHU_STATUS.reason,
        keyword,
        items: [],
        considered: 0,
        filtered: 0
      };
    } else {
      const search = platform === 'YouTube'
        ? await searchYouTube({ keyword, limit, config, fetchImpl })
        : await searchBilibili({ keyword, limit, config, fetchImpl });
      const ranked = rankItems(search.items, context, limit);
      result = {
        platform,
        status: ranked.items.length ? 'ok' : 'empty',
        reason: ranked.items.length ? '' : '没有找到与这一课足够相关的教程。',
        keyword,
        items: ranked.items,
        considered: ranked.considered,
        filtered: ranked.filtered
      };
    }
  } catch (error) {
    const known = error instanceof ProviderError;
    result = {
      platform,
      status: known ? error.status : 'unavailable',
      reason: known ? error.message : `${platform} 检索暂时失败，请稍后重试。`,
      keyword,
      items: [],
      considered: 0,
      filtered: 0
    };
  }
  writeCache(key, result);
  return result;
}

/**
 * 为一节课匹配教程。任一平台失败只影响该平台，整体仍返回可展示的结果。
 */
export async function matchLessonTutorials(input, config, { fetchImpl = fetch } = {}) {
  const lesson = input?.lesson || {};
  const title = String(lesson.title || '').trim();
  if (!title) throw Object.assign(new Error('缺少课时标题，无法生成关键词。'), { statusCode: 400 });
  if (title.length > MAX_LESSON_TITLE) throw Object.assign(new Error('课时标题过长。'), { statusCode: 400 });

  const platforms = normalizePlatforms(input.platforms);
  const keywordPlan = buildKeywordPlan({
    skill: input.skill,
    goal: input.goal,
    lessonTitle: title,
    lessonQuery: lesson.query,
    level: input.level
  });
  const minutes = Number(lesson.minutes) || 30;
  const context = { tokens: keywordPlan.tokens, anchors: keywordPlan.anchors, minutes, levelHint: keywordPlan.levelHint };
  const limit = Math.min(10, Math.max(3, Number(input.limit) || 6));

  const settled = await Promise.all(platforms.map(platform => runPlatform(platform, {
    keyword: keywordPlan.keywords[platform] || keywordPlan.primary,
    limit,
    context,
    config,
    fetchImpl
  })));

  const items = settled
    .flatMap(result => result.items)
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);

  return {
    ok: true,
    lessonId: typeof lesson.id === 'string' ? lesson.id.slice(0, 100) : '',
    generatedAt: new Date().toISOString(),
    keywords: keywordPlan.keywords,
    primaryKeyword: keywordPlan.primary,
    platforms: settled.map(result => ({
      platform: result.platform,
      status: result.status,
      reason: result.reason,
      keyword: result.keyword,
      count: result.items.length,
      considered: result.considered,
      filtered: result.filtered,
      cached: Boolean(result.cached)
    })),
    items,
    stats: {
      requested: platforms.length,
      available: settled.filter(result => result.status === 'ok').length,
      matched: items.length,
      filtered: settled.reduce((total, result) => total + result.filtered, 0)
    }
  };
}
