import { tokenize } from './keywords.mjs';

const BEGINNER = /(零基础|入门|新手|初学|初级|基础|从零|小白|第一次|beginner|basic|starter|first)/i;
const ADVANCED = /(进阶|提高|高级|实战|深入|精通|进阶课|advanced|expert|pro\b|master)/i;

const COMPLETENESS_SIGNALS = [
  { pattern: /(完整|全集|系列|合集|系统|保姆级|全套|从零到|逐字|精讲)/i, label: '内容较完整' },
  { pattern: /\b(full course|complete|series|playlist|masterclass|bootcamp|all[- ]in[- ]one)\b/i, label: '完整系列' },
  { pattern: /(\d+\s*(讲|课|集|节))/, label: '多课时合集' }
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function levelWanted(levelHint) {
  const text = String(levelHint || '').toLowerCase();
  if (/(零基础|新手|初学|beginner|starter|basic)/.test(text)) return 'beginner';
  if (/(进阶|提高|高级|intermediate|advanced|expert)/.test(text)) return 'advanced';
  return '';
}

/** 相关性：标题命中权重高于简介与作者。 */
export function relevanceOf(tokens, item) {
  if (!tokens.length) return 0;
  const title = new Set(tokenize(item.title));
  const body = new Set(tokenize(`${item.description || ''} ${item.author || ''}`));
  let hit = 0;
  let total = 0;
  for (const token of tokens) {
    total += 2;
    if (title.has(token)) hit += 2;
    else if (body.has(token)) hit += 1;
  }
  return total ? clamp(hit / total, 0, 1) : 0;
}

export function durationFit(seconds, minutes) {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0.45;
  if (seconds < 90) return 0.1;
  const ideal = clamp(Number(minutes) || 30, 10, 90) * 60;
  const ratio = seconds / ideal;
  if (ratio < 0.35) return 0.32;
  if (ratio < 0.65) return 0.72;
  if (ratio <= 2.6) return 1;
  if (ratio <= 5) return 0.45;
  return 0.3;
}

export function levelFit(text, levelHint) {
  const wanted = levelWanted(levelHint);
  const beginner = BEGINNER.test(text);
  const advanced = ADVANCED.test(text);
  if (!wanted) return beginner || advanced ? 0.72 : 0.6;
  if (wanted === 'beginner') {
    if (beginner && !advanced) return 1;
    if (advanced && !beginner) return 0.18;
    return 0.6;
  }
  if (advanced && !beginner) return 1;
  if (beginner && !advanced) return 0.35;
  return 0.6;
}

export function completenessOf(item) {
  const text = `${item.title || ''} ${item.description || ''}`;
  let value = 0.28;
  const labels = [];
  for (const signal of COMPLETENESS_SIGNALS) {
    if (signal.pattern.test(text)) {
      value = Math.max(value, 0.78);
      labels.push(signal.label);
      break;
    }
  }
  if ((item.durationSeconds || 0) >= 900) value = Math.min(1, value + 0.14);
  if ((item.views || 0) >= 50000) value = Math.min(1, value + 0.08);
  return { value: clamp(value, 0, 1), labels };
}

/** 单个结果的综合得分与可展示的解释。 */
export function scoreItem(item, context) {
  const relevance = relevanceOf(context.tokens, item);
  const text = `${item.title || ''} ${item.description || ''}`;
  const level = levelFit(text, context.levelHint);
  const duration = durationFit(item.durationSeconds, context.minutes);
  const completeness = completenessOf(item);
  const engagement = item.views > 0 ? clamp(Math.log10(item.views + 1) / 6, 0, 1) : 0;
  const score = 0.44 * relevance + 0.16 * level + 0.18 * duration + 0.14 * completeness.value + 0.08 * engagement;
  const reasons = [];
  if (relevance >= 0.5) reasons.push('标题与课时高度相关');
  else if (relevance >= 0.28) reasons.push('主题相关');
  if (duration >= 0.95) reasons.push('时长接近本课安排');
  else if (duration <= 0.2) reasons.push('时长为短片段');
  if (level >= 0.95) reasons.push('难度与当前水平匹配');
  else if (level <= 0.3) reasons.push('难度可能偏高');
  reasons.push(...completeness.labels);
  if (item.views >= 100000) reasons.push('播放量较高');
  return {
    ...item,
    score: Math.round(score * 100) / 100,
    relevance: Math.round(relevance * 100) / 100,
    reasons: [...new Set(reasons)].slice(0, 3)
  };
}

function canonicalTitle(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[\s\-_·•|｜,，。.!！?？:：;；'"“”‘’()（）\[\]【】<>《》/\\+]/g, '')
    .replace(/\d{4}/g, '');
}

function jaccard(a, b) {
  if (!a.size || !b.size) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection += 1;
  return intersection / (a.size + b.size - intersection);
}

/** 同平台去重：重复投稿、同一视频的多集切片、标题近乎一致的转载只保留分数最高的一条。 */
export function dedupe(items) {
  const kept = [];
  const ids = new Set();
  const titles = new Set();
  const tokenSets = [];
  for (const item of items) {
    if (!item || !item.id) continue;
    const key = `${item.platform}:${item.id}`;
    if (ids.has(key)) continue;
    const canonical = canonicalTitle(item.title);
    if (canonical && titles.has(`${item.platform}:${canonical}`)) continue;
    const tokens = new Set(tokenize(item.title));
    if (tokenSets.some(existing => jaccard(existing, tokens) > 0.86)) continue;
    ids.add(key);
    if (canonical) titles.add(`${item.platform}:${canonical}`);
    tokenSets.push(tokens);
    kept.push(item);
  }
  return kept;
}

function anchorMatches(item, anchors) {
  if (!Array.isArray(anchors) || !anchors.length) return true;
  const text = `${item.title || ''} ${item.description || ''} ${item.author || ''}`.toLowerCase();
  return anchors.some(token => text.includes(token));
}

/**
 * 排序主流程：先算分，再剔除跨领域与明显无关内容，最后去重并截断。
 * 返回 kept 与丢弃统计，便于前端解释“已过滤多少条”。
 */
export function rankItems(items, context, limit = 6) {
  const scored = items.map(item => scoreItem(item, context));
  const anchored = scored.filter(item => item.relevance >= 0.12 && anchorMatches(item, context.anchors));
  const pool = anchored.length ? anchored : scored.filter(item => item.relevance >= 0.4);
  const unique = dedupe(pool.sort((a, b) => b.score - a.score));
  return {
    items: unique.slice(0, limit),
    considered: scored.length,
    filtered: scored.length - unique.length
  };
}
