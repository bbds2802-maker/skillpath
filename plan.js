import './web-api.js';

export const SKILLS = [
  { id: 'korean', name: '韩语', en: 'KOREAN', icon: 'globe' },
  { id: 'coding', name: '编程', en: 'CODING', icon: 'code' },
  { id: 'design', name: '设计', en: 'DESIGN', icon: 'design' },
  { id: 'photography', name: '摄影', en: 'PHOTOGRAPHY', icon: 'camera' },
  { id: 'music', name: '音乐', en: 'MUSIC', icon: 'music' },
  { id: 'writing', name: '写作', en: 'WRITING', icon: 'writing' }
];

export const LEVELS = [
  { id: 'beginner', name: '零基础', en: 'START HERE', description: '完全没接触过，从最核心的概念开始' },
  { id: 'basic', name: '学过一点', en: 'SOME BASICS', description: '了解零散知识，希望建立系统的方法' },
  { id: 'intermediate', name: '有基础', en: 'KEEP GROWING', description: '能独立完成基础任务，想进一步提升' }
];

export const PLATFORMS = [
  { id: 'YouTube', name: 'YouTube', mark: 'YT', description: '系统课程与全球创作者' },
  { id: 'B站', name: 'B站', mark: 'B', description: '中文讲解与系列教程' },
  { id: '小红书', name: '小红书', mark: 'RED', description: '经验分享与轻量笔记' }
];

const KOREAN_DIRECTIONS = [
  { id: 'daily', name: '日常交流', icon: 'chat', description: '问候、点餐、购物与真实情境对话' },
  { id: 'pronunciation', name: '韩语发音', icon: 'sound', description: '韩文字母、收音、连音与自然语调' },
  { id: 'drama', name: '追剧听力', icon: 'play', description: '听懂高频台词，逐步摆脱字幕依赖' },
  { id: 'topik', name: 'TOPIK 备考', icon: 'book', description: '词汇、语法、阅读与写作系统训练' }
];

const DIRECTION_MAP = {
  coding: [
    { id: 'web', name: '网页开发', icon: 'code', description: 'HTML、CSS、JavaScript 与第一个网站' },
    { id: 'python', name: 'Python 入门', icon: 'terminal', description: '语法、数据处理与自动化小工具' },
    { id: 'app', name: '应用开发', icon: 'grid', description: '从界面到交互，完成一个移动应用' }
  ],
  design: [
    { id: 'visual', name: '视觉设计', icon: 'design', description: '字体、色彩、版式与视觉秩序' },
    { id: 'ui', name: 'UI 设计', icon: 'grid', description: '界面规范、组件与完整页面实践' },
    { id: 'brand', name: '品牌设计', icon: 'spark', description: '从品牌概念到视觉识别系统' }
  ],
  photography: [
    { id: 'basics', name: '摄影基础', icon: 'camera', description: '曝光、对焦、构图与光线观察' },
    { id: 'portrait', name: '人像摄影', icon: 'user', description: '用光、引导、构图与后期调色' },
    { id: 'street', name: '街头摄影', icon: 'route', description: '瞬间捕捉、画面叙事与专题拍摄' }
  ],
  music: [
    { id: 'theory', name: '乐理基础', icon: 'music', description: '节奏、音阶、和弦与读谱能力' },
    { id: 'guitar', name: '吉他弹唱', icon: 'music', description: '和弦、节奏型与完整歌曲演奏' },
    { id: 'piano', name: '钢琴入门', icon: 'grid', description: '手型、识谱、双手配合与小品' }
  ],
  writing: [
    { id: 'expression', name: '自由表达', icon: 'writing', description: '观察、素材积累与稳定写作习惯' },
    { id: 'story', name: '故事创作', icon: 'book', description: '人物、冲突、结构与短篇作品' },
    { id: 'content', name: '内容写作', icon: 'edit', description: '选题、结构、标题与清晰表达' }
  ]
};

export function getDirections(skillId, skillName = '') {
  if (skillId === 'korean' || /韩语|korean/i.test(skillName)) return KOREAN_DIRECTIONS;
  return DIRECTION_MAP[skillId] || [
    { id: 'foundation', name: '系统入门', icon: 'path', description: `建立${skillName}的核心知识与基础方法` },
    { id: 'practice', name: '专项提升', icon: 'target', description: '聚焦一项具体能力，进行针对性练习' },
    { id: 'project', name: '作品实践', icon: 'spark', description: '通过完整项目，把知识变成实际成果' }
  ];
}

export function getLevel(levelId) {
  return LEVELS.find(level => level.id === levelId) || LEVELS[0];
}

function pad(value) {
  return String(value).padStart(2, '0');
}

export function formatDate(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseLocalDate(value) {
  return new Date(`${value}T12:00:00`);
}

function createSchedule(preferences, planId) {
  const weekdays = [...preferences.weekdays].sort((a, b) => a - b);
  const total = preferences.weeks * weekdays.length;
  const dates = [];
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  cursor.setDate(cursor.getDate() + 1);
  while (dates.length < total) {
    if (weekdays.includes(cursor.getDay())) dates.push(formatDate(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates.map((date, index) => ({
    id: `${planId}-lesson-${index + 1}`,
    order: index + 1,
    week: Math.floor(index / weekdays.length) + 1,
    date,
    duration: preferences.minutes,
    platform: preferences.platforms[index % preferences.platforms.length],
    completed: false
  }));
}

const KOREAN_TRACKS = {
  daily: [
    '认识 Hangul：韩文字母的结构', '问候与自我介绍：안녕하세요', '基础助词：은 / 는 与 이 / 가',
    '数字与时间：安排我的一天', '日常礼貌表达：谢谢与对不起', '点餐句型：주세요 与 있어요',
    '购物交流：价格、数量与选择', '地点与方向：어디에 있어요?', '描述今天：天气、心情与状态',
    '邀约与回应：같이 가요', '电话与聊天：常用短句', '综合实战：完成一段日常对话'
  ],
  pronunciation: [
    'Hangul 入门：字母与音节结构', '基础元音：ㅏ · ㅓ · ㅗ · ㅜ', '复合元音：ㅐ · ㅔ · ㅟ · ㅢ',
    '松音与紧音：ㄱ / ㄲ · ㄷ / ㄸ', '送气音：ㅋ · ㅌ · ㅍ · ㅊ', '收音基础：받침 的代表音',
    '连音规则：让音节自然衔接', '鼻音化与流音化：识别常见变化', '紧音化：掌握辅音强化规律',
    '语调与停顿：像说话而不是拼读', '影子跟读：模仿真实语速', '发音复盘：录音、对比与纠正'
  ],
  drama: [
    '追剧听力方法：从场景到语块', '高频称呼与问候台词', '台词中的基础助词与省略',
    '常见动词词尾：해요体与한다体', '情绪表达：开心、惊讶与遗憾', '日常缩略表达与口语连读',
    '长句拆分：抓住核心信息', '无字幕精听：三遍听辨法', '场景听写：从声音还原台词',
    '角色跟读：语气与情绪同步', '片段复述：用自己的话说剧情', '综合挑战：理解一段完整剧情'
  ],
  topik: [
    'TOPIK 结构与备考方法', '高频汉字词与构词规律', '核心连接词尾', '阅读中的指代与省略',
    '听力场景与关键信息定位', '小作文图表描述句式', '大作文结构与论证', '错题归因与针对性复习',
    '限时阅读训练', '限时听力训练', '写作批改与表达优化', '完整模拟与复盘'
  ]
};

const GENERAL_TRACKS = {
  coding: ['搭建练习环境并运行第一段代码', '值、变量与数据类型', '条件判断与程序分支', '循环与重复任务', '函数：封装可复用步骤', '数组与对象：组织信息', '阅读报错与调试', '接口与异步基础', '拆分一个小项目', '完成核心功能', '测试与改进体验', '项目发布与代码复盘'],
  design: ['设计观察：形、色与秩序', '字体层级与阅读体验', '色彩关系与情绪表达', '网格与版式基础', '留白、对齐与视觉动线', '建立可复用的组件', '完成一张主题海报', '从反馈中迭代设计', '建立小型视觉规范', '完成核心页面', '检查一致性与细节', '整理作品与设计说明'],
  photography: ['熟悉相机与稳定持握', '曝光三要素：光圈、快门、ISO', '对焦与景深控制', '构图：寻找画面重心', '观察自然光的方向', '色彩与白平衡', '同一场景的多角度拍摄', '用组照讲述一个故事', '基础筛选与后期调整', '完成一次主题拍摄', '整理一组摄影作品', '复盘照片与下一步方向'],
  music: ['节奏感知与稳定节拍', '音高、音阶与唱名', '基础音符与休止符', '和弦的构成与听感', '识谱与演奏位置', '左右手或左右脑协调练习', '选择一首合适的练习曲', '分段慢速练习', '连接段落与保持节奏', '加入力度和情绪', '完整演奏并录音', '回听、修正与成果记录'],
  writing: ['建立观察与素材记录方法', '写出准确而有画面的句子', '段落：围绕一个中心表达', '结构：为想法搭建骨架', '视角、语气与读者意识', '细节、动作与情绪表达', '完成一篇自由草稿', '删减冗余与强化重点', '标题、开头与结尾', '重写一个关键段落', '完成并校对整篇作品', '复盘写作过程与风格']
};

function localTopics(preferences) {
  if (preferences.skillId === 'korean' || /韩语|korean/i.test(preferences.skillName)) {
    return KOREAN_TRACKS[preferences.directionId] || KOREAN_TRACKS.daily;
  }
  return GENERAL_TRACKS[preferences.skillId] || [
    `认识${preferences.skillName}：核心概念与学习地图`, '选择可靠材料并建立练习环境', '完成第一个最小基础练习',
    '识别常见错误并修正方法', '核心技巧一：分解与慢练', '核心技巧二：模仿与反馈',
    '把技巧组合成一个完整动作', '针对薄弱环节进行强化', '确定一个可完成的小作品',
    '完成作品的核心部分', '测试、调整并完善细节', '展示成果并复盘整个学习过程'
  ];
}

function buildLocalLessons(schedule, preferences) {
  const topics = localTopics(preferences);
  const occurrences = new Map();
  const level = getLevel(preferences.level);
  return schedule.map((lesson, index) => {
    const ratio = index / Math.max(1, schedule.length - 1);
    const phase = ratio < .25 ? '基础认知' : ratio < .55 ? '核心技能' : ratio < .82 ? '情境练习' : '综合实践';
    const topic = topics[Math.min(topics.length - 1, Math.floor(index * topics.length / schedule.length))];
    const occurrence = occurrences.get(topic) || 0;
    occurrences.set(topic, occurrence + 1);
    const suffix = occurrence === 1 ? ' · 巩固练习' : occurrence > 1 ? ` · 进阶实践 ${occurrence}` : '';
    const levelApproach = preferences.level === 'beginner' ? '先看示范，再拆成小步骤模仿' : preferences.level === 'basic' ? '先回忆已有知识，再通过练习补齐漏洞' : '减少讲解时间，把重点放在实战、反馈与纠错';
    return {
      ...lesson,
      phase,
      title: `${topic}${suffix}`,
      description: `${preferences.directionName} · ${phase}。本课聚焦「${topic}」，适合${level.name}学习者。`,
      task: `${levelApproach}。用 ${preferences.minutes} 分钟完成一次可记录的练习，并写下最想继续解决的一个问题。`,
      query: `${preferences.skillName} ${preferences.directionName} ${topic} ${level.name} 教程`
    };
  });
}

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

let apiClient;
let verification = null;
let verificationScript = null;
let verificationWidget = null;

function loadVerificationScript() {
  if (window.turnstile) return Promise.resolve();
  if (verificationScript) return verificationScript;
  verificationScript = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    const timer = setTimeout(() => {
      script.remove();
      verificationScript = null;
      reject(new Error('访问验证加载超时，请检查网络后重试'));
    }, 15000);
    script.onload = () => { clearTimeout(timer); resolve(); };
    script.onerror = () => { clearTimeout(timer); verificationScript = null; reject(new Error('访问验证暂时无法加载')); };
    document.head.append(script);
  });
  return verificationScript;
}

function finishVerification(error, token) {
  if (!verification) return;
  if (error) verification.reject(error);
  else verification.resolve(token);
}

export function cancelVerification() {
  finishVerification(new Error('已取消联网服务验证'));
}

async function openVerification(sitekey) {
  if (verification) throw new Error('访问验证正在进行');
  const panel = document.querySelector('#web-verification');
  panel.hidden = false;
  const previousFocus = document.activeElement;
  const completion = new Promise((resolve, reject) => { verification = { resolve, reject }; });
  completion.catch(() => {});
  try {
    await Promise.race([loadVerificationScript(), completion]);
    if (!verification) throw new Error('已取消联网服务验证');
    if (verificationWidget !== null) turnstile.remove(verificationWidget);
    verificationWidget = turnstile.render('#web-verification-widget', {
      sitekey,
      action: 'skillpath-web',
      retry: 'never',
      callback: token => finishVerification(null, token),
      'error-callback': () => { finishVerification(new Error('访问验证未完成，请重试')); return true; },
      'timeout-callback': () => finishVerification(new Error('验证等待超时，请重试')),
      'expired-callback': () => finishVerification(new Error('访问验证已过期，请重试'))
    });
    return await completion;
  } finally {
    verification = null;
    panel.hidden = true;
    if (verificationWidget !== null && window.turnstile) {
      turnstile.remove(verificationWidget);
      verificationWidget = null;
    }
    previousFocus?.focus();
  }
}

function getApiClient() {
  if (!apiClient) {
    apiClient = globalThis.SkillPathWebAPI.createClient({
      base: 'https://skillpath-entry.pages.dev',
      verify: openVerification,
      storage: sessionStorage
    });
  }
  return apiClient;
}

function useLocalGenerator() {
  return location.protocol === 'file:' || ['localhost', '127.0.0.1'].includes(location.hostname) || new URLSearchParams(location.search).has('localAI');
}

export async function generateLearningPlan(preferences, onProgress = () => {}) {
  const planId = crypto.randomUUID();
  const schedule = createSchedule(preferences, planId);
  let lessons;
  let source;
  let warning = null;

  if (useLocalGenerator()) {
    const messages = ['正在理解你的目标与基础', '正在组织循序渐进的课时', '正在匹配日期与学习平台'];
    for (let index = 0; index < messages.length; index++) {
      onProgress((index + 1) / 4, messages[index]);
      await wait(360);
    }
    lessons = buildLocalLessons(schedule, preferences);
    source = 'local';
  } else {
    try {
      onProgress(.06, '正在安全连接 AI 学习引擎');
      const api = getApiClient();
      await api.connect();
      const rows = [];
      for (let offset = 0; offset < schedule.length; offset += 8) {
        const count = Math.min(8, schedule.length - offset);
        onProgress(.1 + (offset / schedule.length) * .78, `AI 正在设计第 ${offset + 1}—${offset + count} 课`);
        const result = await api.run('generatePlan', {
          skill: preferences.skillName,
          goal: preferences.directionName,
          level: getLevel(preferences.level).name,
          style: 'step-by-step',
          platforms: preferences.platforms,
          minutes: preferences.minutes,
          count,
          offset,
          totalCount: schedule.length,
          previousTopics: rows.map(row => row.title).filter(Boolean)
        });
        if (!Array.isArray(result.lessons) || result.lessons.length !== count) throw new Error('AI 返回的课时数量不完整');
        rows.push(...result.lessons);
      }
      lessons = schedule.map((lesson, index) => ({
        ...lesson,
        title: String(rows[index].title || `第 ${index + 1} 课`),
        description: String(rows[index].description || rows[index].summary || `${preferences.directionName} · 第 ${index + 1} 课`),
        task: String(rows[index].task || rows[index].tip || '完成本课练习，并记录一个问题。'),
        query: String(rows[index].query || `${preferences.skillName} ${rows[index].title} 教程`),
        phase: index < schedule.length * .25 ? '基础认知' : index < schedule.length * .55 ? '核心技能' : index < schedule.length * .82 ? '情境练习' : '综合实践'
      }));
      source = 'ai';
    } catch (error) {
      lessons = buildLocalLessons(schedule, preferences);
      source = 'fallback';
      warning = error.message || 'AI 服务暂时不可用';
    }
  }

  onProgress(.94, '正在保存你的完整学习路径');
  const now = new Date().toISOString();
  return {
    version: 2,
    id: planId,
    title: `${preferences.skillName} · ${preferences.directionName}`,
    createdAt: now,
    updatedAt: now,
    source,
    warning,
    preferences: { ...preferences, weekdays: [...preferences.weekdays], platforms: [...preferences.platforms] },
    lessons
  };
}

export function platformSearchUrl(platform, query) {
  const value = encodeURIComponent(query);
  if (platform === 'B站') return `https://search.bilibili.com/all?keyword=${value}`;
  if (platform === '小红书') return `https://www.xiaohongshu.com/search_result?keyword=${value}`;
  return `https://www.youtube.com/results?search_query=${value}`;
}
