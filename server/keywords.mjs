const EN_STOP = new Set([
  'the', 'and', 'for', 'with', 'your', 'from', 'this', 'that', 'into', 'learn', 'learning',
  'tutorial', 'tutorials', 'course', 'courses', 'how', 'what', 'intro', 'introduction',
  'basics', 'beginner', 'beginners', 'guide', 'step', 'steps', 'part', 'lesson', 'video',
  'class', 'classes', 'training', 'masterclass', 'full', 'complete', 'series', 'free', 'online'
]);

const CN_NOISE = ['教程', '视频', '学习', '课程', '教学', '完整', '全集', '系列', '合集', '保姆级', '零基础'];

function unique(list) {
  return [...new Set(list.filter(Boolean))];
}

/** 去掉课时编号、平台口播和多余标点，避免关键词被噪声带偏。 */
export function cleanTopic(value) {
  let text = String(value || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\b(day|week|lesson|part|episode)\s*\d+\b/gi, ' ')
    .replace(/第\s*[0-9一二三四五六七八九十百]+\s*[课讲集节天周]/g, ' ')
    .replace(/[「」【】\[\]()（）《》<>]/g, ' ')
    .replace(/[|｜·•—–~～]+/g, ' ')
    .replace(/[，。,.!！?？:：;；"'“”‘’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length > 60) text = text.slice(0, 60).trim();
  return text;
}

/** 中英混合分词：英文按词，中文按二元组，供相关性计算使用。 */
export function tokenize(value) {
  const tokens = new Set();
  const text = String(value || '').toLowerCase();
  for (const match of text.matchAll(/[a-z0-9][a-z0-9+#._-]{1,}/g)) {
    const word = match[0].replace(/[._-]+$/, '');
    if (word.length >= 2 && !EN_STOP.has(word)) tokens.add(word);
  }
  for (const match of text.matchAll(/[\u4e00-\u9fff]+/g)) {
    const run = match[0];
    if (run.length <= 6 && !CN_NOISE.includes(run)) tokens.add(run);
    for (let index = 0; index < run.length - 1; index += 1) {
      const pair = run.slice(index, index + 2);
      if (!CN_NOISE.includes(pair)) tokens.add(pair);
    }
  }
  return [...tokens];
}

function withSuffix(topic, suffix) {
  return topic.includes(suffix) ? topic : `${topic} ${suffix}`;
}

/**
 * 为同一节课生成各平台可用的搜索词。
 * 关键词只由课程内容与用户设置推导，不引入平台推荐。
 */
export function buildKeywordPlan({ skill = '', goal = '', lessonTitle = '', lessonQuery = '', level = '' } = {}) {
  const skillName = cleanTopic(skill) || '技能';
  const goalName = cleanTopic(goal);
  const topic = cleanTopic(lessonTitle) || cleanTopic(lessonQuery) || goalName || skillName;
  const asciiTopic = /^[\x20-\x7e]+$/.test(topic);

  const chinese = withSuffix(unique([skillName, topic, goalName]).join(' '), '教程').slice(0, 110);
  const youtube = asciiTopic
    ? `${skillName} ${topic} tutorial`.replace(/\s+/g, ' ').slice(0, 110)
    : chinese;

  const keywords = {
    YouTube: youtube,
    B站: chinese,
    小红书: withSuffix(unique([skillName, topic]).join(' '), '教程').slice(0, 60)
  };

  return {
    keywords,
    primary: keywords['B站'],
    tokens: unique([...tokenize(skillName), ...tokenize(topic), ...tokenize(goalName)]),
    // 技能名作为锚点：缺少技能词的跨领域结果（例如英语字母课）不应进入韩语课时。
    anchors: tokenize(skillName),
    levelHint: String(level || '')
  };
}
