import {
  SKILLS, LEVELS, PLATFORMS, getDirections, getLevel,
  generateLearningPlan, platformSearchUrl, parseLocalDate, cancelVerification
} from './plan.js';

const PLAN_KEY = 'skillpath.plan.v2';
const DRAFT_KEY = 'skillpath.onboarding.v1';
const VALID_TABS = ['today', 'path', 'focus', 'profile'];
const WEEKDAYS = [
  { value: 1, label: '一', en: 'MON' }, { value: 2, label: '二', en: 'TUE' },
  { value: 3, label: '三', en: 'WED' }, { value: 4, label: '四', en: 'THU' },
  { value: 5, label: '五', en: 'FRI' }, { value: 6, label: '六', en: 'SAT' },
  { value: 0, label: '日', en: 'SUN' }
];
const emptyDraft = () => ({
  step: 1, skillId: '', skillName: '', directionId: '', directionName: '',
  level: '', weeks: 0, weekdays: [], minutes: 30, platforms: []
});

const elements = {
  splash: document.querySelector('#splash-screen'),
  setup: document.querySelector('#setup-screen'),
  setupContent: document.querySelector('#setup-content'),
  setupNext: document.querySelector('#setup-next'),
  setupBack: document.querySelector('#setup-back'),
  generating: document.querySelector('#generating-screen'),
  main: document.querySelector('#main-screen'),
  tabs: document.querySelector('#tab-content'),
  lessonDialog: document.querySelector('#lesson-dialog'),
  lessonContent: document.querySelector('#lesson-dialog-content')
};

let storageReadWarning = false;
const restoredDraft = loadDraft();
const state = {
  plan: loadPlan(),
  draft: restoredDraft || emptyDraft(),
  restoredDraft: Boolean(restoredDraft),
  step: restoredDraft?.step || 1,
  tab: VALID_TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'today',
  pathFilter: 'all',
  activeLessonId: null,
  splashFrame: null,
  splashLeaving: false,
  generating: false,
  toastTimer: null,
  timerPlanId: null,
  timer: { duration: 1800, remaining: 1800, running: false, interval: null }
};

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function escapeHTML(value) {
  return String(value ?? '').replace(/[&<>'"]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[character]);
}

function loadDraft() {
  try {
    const value = JSON.parse(localStorage.getItem(DRAFT_KEY));
    if (!value || value.version !== 1) return null;
    const draft = { ...emptyDraft(), ...value.data };
    if (typeof draft.skillName !== 'string' || draft.skillName.length > 40 || !Number.isInteger(draft.step) || draft.step < 1 || draft.step > 6) return null;
    draft.weekdays = Array.isArray(draft.weekdays) ? [...new Set(draft.weekdays.filter(day => Number.isInteger(day) && day >= 0 && day <= 6))] : [];
    draft.platforms = Array.isArray(draft.platforms) ? draft.platforms.filter(platform => PLATFORMS.some(item => item.id === platform)) : [];
    draft.weeks = Number(draft.weeks) || 0;
    draft.minutes = Number(draft.minutes) || 30;
    return draft;
  } catch {
    storageReadWarning = true;
    return null;
  }
}

function loadPlan() {
  try {
    const plan = JSON.parse(localStorage.getItem(PLAN_KEY));
    if (!plan || plan.version !== 2 || typeof plan.id !== 'string' || !plan.preferences || !Array.isArray(plan.lessons) || !plan.lessons.length || plan.lessons.length > 200) return null;
    const p = plan.preferences;
    if (typeof p.skillName !== 'string' || typeof p.directionName !== 'string' || !Number.isInteger(p.weeks) || p.weeks < 1 || p.weeks > 52 || !Array.isArray(p.weekdays) || !p.weekdays.length || !Array.isArray(p.platforms) || !p.platforms.length) return null;
    if (plan.lessons.length !== p.weeks * p.weekdays.length) return null;
    const ids = new Set();
    for (const lesson of plan.lessons) {
      if (!lesson || typeof lesson.id !== 'string' || ids.has(lesson.id) || typeof lesson.title !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(lesson.date) || !Number.isInteger(lesson.order)) return null;
      ids.add(lesson.id);
      lesson.completed = Boolean(lesson.completed);
    }
    return plan;
  } catch {
    storageReadWarning = true;
    return null;
  }
}

function saveDraft() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ version: 1, savedAt: new Date().toISOString(), data: { ...state.draft, step: state.step } }));
    const status = document.querySelector('#draft-status');
    if (status) status.textContent = `已自动保存 · ${new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  } catch {
    const status = document.querySelector('#draft-status');
    if (status) status.textContent = '浏览器存储不可用，本页内仍会保留';
  }
}

function savePlan() {
  if (!state.plan) return;
  try {
    state.plan.updatedAt = new Date().toISOString();
    localStorage.setItem(PLAN_KEY, JSON.stringify(state.plan));
  } catch {
    showToast('计划暂时无法写入浏览器，请检查存储空间');
  }
}

function clearDraft() {
  state.draft = emptyDraft();
  state.step = 1;
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* The generated plan is already saved. */ }
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');
  state.toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 2800);
}

function startSplash() {
  cancelAnimationFrame(state.splashFrame);
  pauseTimer();
  state.splashLeaving = false;
  elements.splash.hidden = false;
  elements.setup.hidden = true;
  elements.generating.hidden = true;
  elements.main.hidden = true;
  elements.splash.classList.remove('is-leaving');
  const startedAt = performance.now();
  const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 500 : 1900;
  const update = now => {
    const ratio = Math.min((now - startedAt) / duration, 1);
    const percent = Math.round(ratio * 100);
    document.querySelector('#boot-progress').style.width = `${percent}%`;
    document.querySelector('#boot-count').textContent = String(percent).padStart(2, '0');
    document.querySelector('#boot-label').textContent = ratio < .35 ? '正在断开无尽信息流' : ratio < .8 ? '正在恢复你的学习路径' : '专注空间已就绪';
    if (ratio < 1) state.splashFrame = requestAnimationFrame(update);
    else state.splashFrame = requestAnimationFrame(leaveSplash);
  };
  state.splashFrame = requestAnimationFrame(update);
}

function leaveSplash() {
  if (state.splashLeaving) return;
  state.splashLeaving = true;
  cancelAnimationFrame(state.splashFrame);
  elements.splash.classList.add('is-leaving');
  setTimeout(() => {
    elements.splash.hidden = true;
    elements.splash.classList.remove('is-leaving');
    if (state.plan) showMain(state.tab);
    else showSetup(state.step);
    if (storageReadWarning) {
      showToast('部分本地数据无法读取，请重新创建计划');
      storageReadWarning = false;
    } else if (state.restoredDraft && !state.plan) {
      showToast(`已恢复第 ${state.step} 步的填写内容`);
      state.restoredDraft = false;
    }
  }, 240);
}

function showSetup(step = 1) {
  state.step = Math.min(6, Math.max(1, step));
  elements.splash.hidden = true;
  elements.generating.hidden = true;
  elements.main.hidden = true;
  elements.setup.hidden = false;
  renderSetup();
  saveDraft();
}

function stepIsValid() {
  const draft = state.draft;
  if (state.step === 1) return Boolean(draft.skillName.trim());
  if (state.step === 2) return Boolean(draft.directionId && draft.directionName);
  if (state.step === 3) return Boolean(draft.level);
  if (state.step === 4) return draft.weeks >= 2;
  if (state.step === 5) return draft.weekdays.length > 0 && draft.minutes > 0;
  return draft.platforms.length > 0;
}

function stepHeading(kicker, title, intro) {
  return `<span class="section-kicker"><i></i>${kicker}</span><h1>${title}</h1><p class="step-intro">${intro}</p>`;
}

function selectedClass(selected) {
  return selected ? ' is-selected' : '';
}

function renderSetup(preserveScroll = false) {
  const scrollTop = preserveScroll ? elements.setupContent.scrollTop : 0;
  const draft = state.draft;
  document.querySelector('#setup-step-code').textContent = `0${state.step} / 06`;
  document.querySelector('#setup-progress').innerHTML = Array.from({ length: 6 }, (_, index) => `<span class="${index + 1 === state.step ? 'is-current' : index + 1 < state.step ? 'is-done' : ''}"></span>`).join('');
  document.querySelector('#setup-progress').setAttribute('aria-label', `学习计划创建进度：第 ${state.step} 步，共 6 步`);

  const renderers = [renderSkillStep, renderDirectionStep, renderLevelStep, renderPeriodStep, renderScheduleStep, renderPlatformStep];
  elements.setupContent.innerHTML = renderers[state.step - 1]();
  elements.setupContent.scrollTop = scrollTop;
  elements.setupBack.hidden = state.step === 1;
  elements.setupNext.innerHTML = state.step === 6
    ? `<span>AI 生成学习计划</span>${icon('spark')}`
    : `<span>下一步</span>${icon('arrow-right')}`;
  elements.setupNext.disabled = !stepIsValid();
  if (draft.skillId === 'custom' && state.step === 1 && preserveScroll) {
    const input = document.querySelector('#custom-skill-input');
    if (input && document.activeElement !== input) input.focus();
  }
}

function renderSkillStep() {
  const cards = SKILLS.map((skill, index) => {
    const selected = state.draft.skillId === skill.id;
    return `<button class="skill-card${selectedClass(selected)}" type="button" data-choice="skill" data-value="${skill.id}" aria-pressed="${selected}">
      <span class="skill-index">0${index + 1}</span><span class="skill-icon">${icon(skill.icon)}</span>
      <span class="skill-copy"><strong>${skill.name}</strong><small>${skill.en}</small></span><span class="selected-check">${icon('check')}</span>
    </button>`;
  }).join('');
  const custom = state.draft.skillId === 'custom';
  return `<section class="step-page">
    ${stepHeading('01 · CHOOSE YOUR DIRECTION', '这一次，<br>想学会什么？', '不被推荐牵着走。选一个方向，<br>我们会把兴趣拆成清晰的学习路径。')}
    <div class="step-label"><span>热门技能</span><small>SINGLE SELECT / 单选</small></div>
    <div class="skill-grid">${cards}</div>
    <button class="custom-skill-button${selectedClass(custom)}" type="button" data-choice="custom" aria-pressed="${custom}"><span>${icon('plus')}</span><span><strong>其他技能</strong><small>自由输入任何想学的内容</small></span>${icon('arrow-right')}</button>
    ${custom ? `<div class="inline-field"><label for="custom-skill-input">你想学习什么？</label><input id="custom-skill-input" class="text-input" type="text" maxlength="40" autocomplete="off" value="${escapeHTML(state.draft.skillName)}" placeholder="例如：韩语、法语、烘焙、视频剪辑"><small class="field-hint">输入越明确，AI 越容易理解你的目标。</small></div>` : ''}
    <span class="step-error" role="alert"></span>
  </section>`;
}

function renderDirectionStep() {
  const directions = getDirections(state.draft.skillId, state.draft.skillName);
  const options = directions.map(direction => {
    const selected = state.draft.directionId === direction.id;
    return `<button class="option-card${selectedClass(selected)}" type="button" data-choice="direction" data-value="${direction.id}" aria-pressed="${selected}"><span class="option-icon">${icon(direction.icon)}</span><span class="option-copy"><strong>${escapeHTML(direction.name)}</strong><small>${escapeHTML(direction.description)}</small></span><span class="radio-mark"></span></button>`;
  }).join('');
  return `<section class="step-page">
    ${stepHeading('02 · DEFINE YOUR FOCUS', `想把${escapeHTML(state.draft.skillName)}，<br>用在什么地方？`, '选择一个最想先实现的方向。专注一个目标，<br>比同时追赶所有内容更有效。')}
    <div class="step-label"><span>细分方向</span><small>ONE CLEAR OUTCOME</small></div><div class="direction-list">${options}</div><span class="step-error" role="alert"></span>
  </section>`;
}

function renderLevelStep() {
  const levels = LEVELS.map((level, index) => {
    const selected = state.draft.level === level.id;
    return `<button class="option-card level-card${selectedClass(selected)}" type="button" data-choice="level" data-value="${level.id}" aria-pressed="${selected}"><span class="level-number">0${index + 1}</span><span class="option-copy"><strong>${level.name}<small>${level.en}</small></strong><small>${level.description}</small></span><span class="radio-mark"></span></button>`;
  }).join('');
  return `<section class="step-page">
    ${stepHeading('03 · FIND YOUR STARTING POINT', '你现在的<br>起点在哪里？', '不需要准确评估，只要选择最接近的一项。<br>AI 会据此调整讲解密度与练习难度。')}
    <div class="step-label"><span>当前基础</span><small>BE HONEST, START EASY</small></div><div class="level-list">${levels}</div><span class="step-error" role="alert"></span>
  </section>`;
}

function renderPeriodStep() {
  const periods = [
    { weeks: 2, note: '快速体验 · 建立感觉' }, { weeks: 4, note: '养成节奏 · 推荐起点' },
    { weeks: 8, note: '系统学习 · 稳步积累' }, { weeks: 12, note: '完整进阶 · 深入实践' }
  ];
  const options = periods.map(period => `<button class="period-card${selectedClass(state.draft.weeks === period.weeks)}" type="button" data-choice="weeks" data-value="${period.weeks}" aria-pressed="${state.draft.weeks === period.weeks}"><strong>${String(period.weeks).padStart(2, '0')}<small>周</small></strong><span>${period.note}</span></button>`).join('');
  return `<section class="step-page">
    ${stepHeading('04 · SET YOUR TIMELINE', '给自己<br>多久时间？', '周期不是截止日期，而是一段可执行的容器。<br>选择适合你当前生活的学习长度。')}
    <div class="step-label"><span>总学习周期</span><small>2—12 WEEKS</small></div><div class="period-grid">${options}</div>
    <div class="period-note">${icon('calendar')}<p><strong>短期高频，长期适量。</strong>之后选择的每周日期会在这个周期内循环，自动形成完整课表。</p></div><span class="step-error" role="alert"></span>
  </section>`;
}

function renderScheduleStep() {
  const days = WEEKDAYS.map(day => `<button class="weekday-button${selectedClass(state.draft.weekdays.includes(day.value))}" type="button" data-choice="weekday" data-value="${day.value}" aria-pressed="${state.draft.weekdays.includes(day.value)}"><span>${day.label}</span><small>${day.en}</small></button>`).join('');
  const durations = [15, 30, 45, 60].map(minutes => `<button class="duration-button${selectedClass(state.draft.minutes === minutes)}" type="button" data-choice="minutes" data-value="${minutes}" aria-pressed="${state.draft.minutes === minutes}">${minutes} MIN</button>`).join('');
  const total = state.draft.weeks * state.draft.weekdays.length;
  return `<section class="step-page">
    ${stepHeading('05 · MAKE TIME FOR LEARNING', '哪些时刻，<br>留给学习？', '选择每周可以重复发生的日期。<br>我们只在这些天安排课程，不制造额外压力。')}
    <div class="step-label"><span>每周学习日期</span><small>MULTI SELECT / 至少一天</small></div><div class="weekday-grid">${days}</div>
    <div class="step-label"><span>单次学习时长</span><small>ONE SESSION</small></div><div class="duration-grid">${durations}</div>
    <div class="schedule-estimate"><span>${state.draft.weekdays.length ? `每周 ${state.draft.weekdays.length} 次 · 连续 ${state.draft.weeks} 周<br>全部课程会自动分配到所选日期` : '选择每周日期后<br>自动计算完整课时数量'}</span><strong>${total || '—'}<small>${total ? 'TOTAL LESSONS / 总课时' : 'WAITING FOR DAYS'}</small></strong></div><span class="step-error" role="alert"></span>
  </section>`;
}

function renderPlatformStep() {
  const platforms = PLATFORMS.map(platform => {
    const selected = state.draft.platforms.includes(platform.id);
    return `<button class="option-card platform-card${selectedClass(selected)}" type="button" data-choice="platform" data-value="${platform.id}" aria-pressed="${selected}"><span class="platform-mark">${platform.mark}</span><span class="option-copy"><strong>${platform.name}</strong><small>${platform.description}</small></span><span class="checkbox-mark">${icon('check')}</span></button>`;
  }).join('');
  const total = state.draft.weeks * state.draft.weekdays.length;
  const dayNames = WEEKDAYS.filter(day => state.draft.weekdays.includes(day.value)).map(day => `周${day.label}`).join('、');
  return `<section class="step-page">
    ${stepHeading('06 · CHOOSE YOUR RESOURCES', '你喜欢<br>在哪里学习？', '可多选。AI 会结合平台特点组织课程内容，<br>但不会把你交给无尽推荐。')}
    <div class="step-label"><span>偏好学习平台</span><small>MULTI SELECT / 至少一个</small></div><div class="platform-list">${platforms}</div>
    <div class="plan-recap"><h2>你的学习配置</h2>
      <div class="recap-row"><span>学习目标</span><strong>${escapeHTML(state.draft.skillName)} · ${escapeHTML(state.draft.directionName)}</strong></div>
      <div class="recap-row"><span>当前基础</span><strong>${getLevel(state.draft.level).name}</strong></div>
      <div class="recap-row"><span>学习节奏</span><strong>${state.draft.weeks} 周 · ${dayNames}</strong></div>
      <div class="recap-row"><span>课程安排</span><strong>${total} 课时 · 每课 ${state.draft.minutes} 分钟</strong></div>
    </div>
    <div class="ai-note">${icon('spark')}<p><strong>生成即保存。</strong>AI 只使用以上学习偏好设计课程；配置、排课与完成进度都会保存在本机。</p></div><span class="step-error" role="alert"></span>
  </section>`;
}

function updateCustomSkill(value) {
  state.draft.skillName = value.slice(0, 40);
  elements.setupNext.disabled = !stepIsValid();
  saveDraft();
}

function handleSetupChoice(button) {
  const { choice, value } = button.dataset;
  const draft = state.draft;
  if (choice === 'skill') {
    const skill = SKILLS.find(item => item.id === value);
    if (!skill) return;
    if (draft.skillId !== skill.id) { draft.directionId = ''; draft.directionName = ''; }
    draft.skillId = skill.id;
    draft.skillName = skill.name;
  } else if (choice === 'custom') {
    if (draft.skillId !== 'custom') { draft.skillName = ''; draft.directionId = ''; draft.directionName = ''; }
    draft.skillId = 'custom';
  } else if (choice === 'direction') {
    const direction = getDirections(draft.skillId, draft.skillName).find(item => item.id === value);
    if (!direction) return;
    draft.directionId = direction.id;
    draft.directionName = direction.name;
  } else if (choice === 'level') draft.level = value;
  else if (choice === 'weeks') draft.weeks = Number(value);
  else if (choice === 'weekday') {
    const day = Number(value);
    draft.weekdays = draft.weekdays.includes(day) ? draft.weekdays.filter(item => item !== day) : [...draft.weekdays, day].sort((a, b) => a - b);
  } else if (choice === 'minutes') draft.minutes = Number(value);
  else if (choice === 'platform') {
    draft.platforms = draft.platforms.includes(value) ? draft.platforms.filter(item => item !== value) : [...draft.platforms, value];
  }
  saveDraft();
  renderSetup(true);
  if (choice === 'custom') setTimeout(() => document.querySelector('#custom-skill-input')?.focus(), 50);
}

function nextSetupStep() {
  if (!stepIsValid()) {
    const messages = ['先选择或输入一项技能', '请选择一个细分方向', '请选择当前基础水平', '请选择总学习周期', '至少选择一天和单次时长', '至少选择一个学习平台'];
    const error = elements.setupContent.querySelector('.step-error');
    if (error) error.textContent = messages[state.step - 1];
    return;
  }
  if (state.step < 6) {
    state.step += 1;
    saveDraft();
    renderSetup();
  } else runGeneration();
}

async function runGeneration() {
  if (state.generating) return;
  state.generating = true;
  const preferences = {
    skillId: state.draft.skillId,
    skillName: state.draft.skillName.trim(),
    directionId: state.draft.directionId,
    directionName: state.draft.directionName,
    level: state.draft.level,
    weeks: state.draft.weeks,
    weekdays: [...state.draft.weekdays],
    minutes: state.draft.minutes,
    platforms: [...state.draft.platforms]
  };
  elements.setup.hidden = true;
  elements.main.hidden = true;
  elements.generating.hidden = false;
  const total = preferences.weeks * preferences.weekdays.length;
  document.querySelector('#generation-count').textContent = `${total} 课时待安排`;
  document.querySelector('#generation-summary').innerHTML = [preferences.skillName, preferences.directionName, getLevel(preferences.level).name, `${preferences.weeks} 周`, `每课 ${preferences.minutes} 分钟`].map(value => `<span>${escapeHTML(value)}</span>`).join('');
  updateGenerationProgress(0, '正在理解你的学习目标');

  try {
    const plan = await generateLearningPlan(preferences, updateGenerationProgress);
    state.plan = plan;
    savePlan();
    clearDraft();
    resetTimerForPlan();
    updateGenerationProgress(1, `${plan.lessons.length} 课时已全部排入日期`);
    await new Promise(resolve => setTimeout(resolve, 350));
    showMain('today');
    if (plan.source === 'ai') showToast(`AI 已生成 ${plan.lessons.length} 课时并完成排课`);
    else if (plan.source === 'fallback') showToast('AI 暂时不可用，已保存基础路径，可稍后调整');
    else showToast(`已生成 ${plan.lessons.length} 课时 · 本地预览课程引擎`);
  } catch (error) {
    elements.generating.hidden = true;
    elements.setup.hidden = false;
    state.step = 6;
    renderSetup();
    showToast(error.message || '生成暂时中断，填写内容已保存，请重试');
  } finally {
    state.generating = false;
  }
}

function updateGenerationProgress(ratio, message) {
  const percent = Math.min(100, Math.round(ratio * 100));
  document.querySelector('#generation-progress').style.width = `${percent}%`;
  document.querySelector('#generation-percent').textContent = `${String(percent).padStart(2, '0')}%`;
  document.querySelector('#generation-message').textContent = message;
}

function showMain(tab = 'today') {
  if (!state.plan) { showSetup(); return; }
  elements.splash.hidden = true;
  elements.setup.hidden = true;
  elements.generating.hidden = true;
  elements.main.hidden = false;
  resetTimerForPlan();
  setTab(tab);
}

function setTab(tab) {
  if (!VALID_TABS.includes(tab) || !state.plan) return;
  state.tab = tab;
  document.querySelectorAll('.nav-tab').forEach(button => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  const renderers = { today: renderToday, path: renderPath, focus: renderFocus, profile: renderProfile };
  elements.tabs.innerHTML = renderers[tab]();
  elements.tabs.scrollTop = 0;
  history.replaceState(null, '', `#${tab}`);
  if (tab === 'focus') updateTimerUI();
}

function nextLesson() {
  return state.plan?.lessons.find(lesson => !completed(lesson)) || null;
}

function completed(lesson) {
  return Boolean(lesson.completed);
}

function formatLessonDate(dateValue, includeYear = false) {
  const date = parseLocalDate(dateValue);
  const weekday = ['日', '一', '二', '三', '四', '五', '六'][date.getDay()];
  return `${includeYear ? `${date.getFullYear()} 年 ` : ''}${date.getMonth() + 1} 月 ${date.getDate()} 日 · 周${weekday}`;
}

function renderToday() {
  const plan = state.plan;
  const lesson = nextLesson();
  const done = plan.lessons.filter(completed).length;
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(now);
  const lessonCard = lesson ? `<article class="today-card">
      <div class="module-topline"><span>NEXT ON YOUR PATH</span><span>LESSON ${String(lesson.order).padStart(2, '0')} / ${plan.lessons.length}</span></div>
      <h2>${escapeHTML(lesson.title)}</h2><p>${escapeHTML(lesson.description)}</p>
      <div class="lesson-meta"><span>${icon('calendar')}${formatLessonDate(lesson.date)}</span><span>${icon('clock')}${lesson.duration} 分钟</span><span>${icon('play')}${escapeHTML(lesson.platform)}</span></div>
      <button class="primary-button" type="button" data-action="open-lesson" data-id="${lesson.id}"><span>查看本课学习安排</span>${icon('arrow-right')}</button>
    </article>` : `<div class="completion-banner">${icon('spark')}<h2>这条路径，你走完了。</h2><p>完成不是停止好奇心，而是拥有下一次选择的能力。</p></div>`;
  const following = lesson ? plan.lessons.find(item => !completed(item) && item.order > lesson.order) : null;
  return `<section class="tab-page">
    <div class="page-heading"><div><span class="page-kicker">${date}</span><h1>${greeting}，探索者。</h1><p>${escapeHTML(plan.title)} · 已完成 ${done} / ${plan.lessons.length} 课</p></div><div class="day-number">LESSON<strong>${String(Math.min(done + 1, plan.lessons.length)).padStart(2, '0')}</strong></div></div>
    ${lessonCard}
    ${following ? `<div class="section-title-row"><h2>接下来</h2><span>${formatLessonDate(following.date)}</span></div><button class="next-lesson-button" type="button" data-action="open-lesson" data-id="${following.id}"><span class="next-lesson-index">${String(following.order).padStart(2, '0')}</span><span><strong>${escapeHTML(following.title)}</strong><small>${following.duration} 分钟 · ${escapeHTML(following.platform)}</small></span>${icon('arrow-right')}</button>` : ''}
    <div class="no-feed-strip"><p><strong>没有下一条，只有下一步。</strong>你的课程只出现在你选择的日期。</p><div class="no-feed-stat">0<small>RECOMMENDED VIDEOS</small></div></div>
  </section>`;
}

function renderPath() {
  const plan = state.plan;
  const p = plan.preferences;
  const done = plan.lessons.filter(completed).length;
  const progress = Math.round(done / plan.lessons.length * 100);
  const filtered = plan.lessons.filter(lesson => state.pathFilter === 'all' || (state.pathFilter === 'done' ? completed(lesson) : !completed(lesson)));
  const weeks = [...new Set(filtered.map(lesson => lesson.week))];
  const source = plan.source === 'ai' ? 'AI GENERATED' : plan.source === 'fallback' ? 'AI FALLBACK' : 'LOCAL ENGINE';
  const groups = weeks.map(week => {
    const lessons = filtered.filter(lesson => lesson.week === week);
    const rows = lessons.map(lesson => {
      const date = parseLocalDate(lesson.date);
      const isDone = completed(lesson);
      return `<article class="schedule-lesson${isDone ? ' is-complete' : ''}"><button class="lesson-open" type="button" data-action="open-lesson" data-id="${lesson.id}" aria-label="查看第 ${lesson.order} 课：${escapeHTML(lesson.title)}"><span class="lesson-date">周${['日','一','二','三','四','五','六'][date.getDay()]}<strong>${date.getDate()}</strong></span><span class="lesson-list-copy"><strong>${String(lesson.order).padStart(2, '0')} · ${escapeHTML(lesson.title)}</strong><small>${lesson.duration} 分钟 · ${escapeHTML(lesson.platform)} · ${escapeHTML(lesson.phase || '学习课时')}</small></span></button><button class="completion-button${isDone ? ' is-complete' : ''}" type="button" data-action="toggle-complete" data-id="${lesson.id}" aria-label="${isDone ? '标记为未完成' : '标记为完成'}">${icon('check')}</button></article>`;
    }).join('');
    return `<section class="week-section"><div class="week-header"><h2>第 ${String(week).padStart(2, '0')} 周</h2><span>${lessons.length} LESSONS</span></div>${rows}</section>`;
  }).join('');
  return `<section class="tab-page">
    <div class="page-heading"><div><span class="page-kicker">A ROUTE, NOT A FEED</span><h1>你的完整学习路径</h1><p>${escapeHTML(p.skillName)} · ${escapeHTML(p.directionName)} · ${getLevel(p.level).name}</p></div></div>
    <article class="path-overview"><div class="path-overview-top"><span class="path-overview-icon">${icon('route')}</span><div><h2>${escapeHTML(plan.title)}</h2><p>${p.weeks} 周 · ${plan.lessons.length} 课时 · 每课 ${p.minutes} 分钟</p></div><span class="source-badge">${source}</span></div><div class="progress-copy"><span>已完成 ${done} 课</span><strong>${progress}%</strong></div><div class="progress-rail" aria-label="学习进度 ${progress}%"><i style="width:${progress}%"></i></div></article>
    <div class="path-filter" role="group" aria-label="筛选课程"><button class="${state.pathFilter === 'all' ? 'is-active' : ''}" type="button" data-filter="all">全部 ${plan.lessons.length}</button><button class="${state.pathFilter === 'pending' ? 'is-active' : ''}" type="button" data-filter="pending">待学习 ${plan.lessons.length - done}</button><button class="${state.pathFilter === 'done' ? 'is-active' : ''}" type="button" data-filter="done">已完成 ${done}</button></div>
    ${groups || '<div class="empty-filter">这个筛选下暂时没有课时。</div>'}
  </section>`;
}

function renderFocus() {
  const lesson = nextLesson();
  return `<section class="tab-page"><div class="page-heading"><div><span class="page-kicker">LESS FEED, MORE FOCUS</span><h1>把世界，调成静音。</h1><p>一次只学一课，不打开无尽推荐。</p></div></div>
    <div class="timer-module"><i class="screw screw--tl"></i><i class="screw screw--tr"></i><i class="screw screw--bl"></i><i class="screw screw--br"></i><div class="timer-module-label"><span>DEEP FOCUS / SP—02</span><span id="timer-state">READY</span></div><div class="timer-dial"><div class="timer-ticks"></div><svg viewBox="0 0 112 112"><circle class="timer-track" cx="56" cy="56" r="50"></circle><circle id="timer-circle" class="timer-progress" cx="56" cy="56" r="50"></circle></svg><div class="timer-readout"><strong id="timer-time">30:00</strong><span>MINUTES / SECONDS</span></div></div><div class="timer-presets">${[15,30,45,60].map(minutes => `<button type="button" data-minutes="${minutes}" class="${state.timer.duration === minutes * 60 ? 'is-active' : ''}">${minutes} MIN</button>`).join('')}</div><div class="timer-controls"><button id="toggle-timer" class="primary-button" type="button" data-action="toggle-timer">${icon('play')}<span>开始专注</span></button><button class="icon-button" type="button" data-action="reset-timer" aria-label="重置计时器">${icon('reset')}</button></div></div>
    <div class="focus-lesson">${icon('target')}<div><strong>${lesson ? `当前课时 · ${escapeHTML(lesson.title)}` : '当前路径已全部完成'}</strong><p>${lesson ? `${formatLessonDate(lesson.date)} · 完成后记得回到「路径」标记进度。` : '可以选择调整计划，开启下一条学习路径。'}</p></div></div>
  </section>`;
}

function renderProfile() {
  const plan = state.plan;
  const p = plan.preferences;
  const done = plan.lessons.filter(completed).length;
  const totalMinutes = done * p.minutes;
  const sourceLabel = plan.source === 'ai' ? 'AI 在线生成' : plan.source === 'fallback' ? 'AI 不可用时的基础路径' : '本地预览课程引擎';
  return `<section class="tab-page"><div class="page-heading"><div><span class="page-kicker">YOUR PACE, YOUR RULES</span><h1>你的节奏，你来定义。</h1></div></div>
    <article class="profile-card"><div class="profile-identity"><span class="profile-avatar">${icon('user')}</span><div><h2>探索者 001</h2><p>CURIOUS MIND · INTENTIONAL LEARNER</p></div></div><div class="profile-goal"><span>当前学习路径</span><strong>${escapeHTML(plan.title)}</strong></div></article>
    <div class="stats-grid"><div class="stat-card"><strong>${String(done).padStart(2, '0')}</strong><span>完成课时</span></div><div class="stat-card"><strong>${totalMinutes}</strong><span>专注分钟</span></div><div class="stat-card"><strong>00</strong><span>算法推荐</span></div></div>
    <div class="settings-list"><h2>学习计划</h2><button class="setting-button" type="button" data-action="edit-plan">${icon('target')}<span><strong>调整个性化设置</strong><small>重新选择方向、周期、日期和平台</small></span>${icon('arrow-right')}</button><button class="setting-button" type="button" data-action="replay">${icon('path')}<span><strong>重播启动页</strong><small>再看看出发时的那句话</small></span>${icon('arrow-right')}</button></div>
    <p class="storage-note">${sourceLabel} · 计划更新于 ${new Date(plan.updatedAt).toLocaleString('zh-CN')}<br>学习配置、排课与完成状态均已保存在当前浏览器。</p><p class="profile-manifesto">在被算法决定之前，先决定自己。</p>
  </section>`;
}

function openLesson(id) {
  const lesson = state.plan?.lessons.find(item => item.id === id);
  if (!lesson) return;
  state.activeLessonId = id;
  renderLessonDialog(lesson);
  if (!elements.lessonDialog.open) elements.lessonDialog.showModal();
}

function renderLessonDialog(lesson) {
  const isDone = completed(lesson);
  elements.lessonContent.innerHTML = `<article class="lesson-detail"><span class="dialog-handle"></span><button class="dialog-close icon-button" type="button" data-lesson-action="close" aria-label="关闭">${icon('close')}</button><span class="section-kicker"><i></i>LESSON ${String(lesson.order).padStart(2, '0')} · ${escapeHTML(lesson.phase || 'LEARNING SESSION')}</span><h2 id="lesson-dialog-title">${escapeHTML(lesson.title)}</h2><p class="lesson-detail-description">${escapeHTML(lesson.description)}</p><div class="lesson-meta"><span>${icon('calendar')}${formatLessonDate(lesson.date, true)}</span><span>${icon('clock')}${lesson.duration} 分钟</span><span>${icon('play')}${escapeHTML(lesson.platform)}</span></div><div class="lesson-task"><strong>本课练习任务</strong><p>${escapeHTML(lesson.task)}</p></div><a class="resource-link" href="${platformSearchUrl(lesson.platform, lesson.query || lesson.title)}" target="_blank" rel="noopener noreferrer"><span>在 ${escapeHTML(lesson.platform)} 搜索本课教程</span>${icon('external')}</a><button class="primary-button${isDone ? ' is-complete' : ''}" type="button" data-lesson-action="toggle" data-id="${lesson.id}">${icon('check')}<span>${isDone ? '已完成 · 点击标记为未完成' : '完成本课并保存进度'}</span></button></article>`;
}

function toggleLesson(id) {
  const lesson = state.plan?.lessons.find(item => item.id === id);
  if (!lesson) return;
  lesson.completed = !completed(lesson);
  savePlan();
  setTab(state.tab);
  if (elements.lessonDialog.open) renderLessonDialog(lesson);
  showToast(lesson.completed ? `第 ${lesson.order} 课已完成，进度已保存` : `第 ${lesson.order} 课已恢复为待学习`);
}

function resetTimerForPlan() {
  if (!state.plan || state.timerPlanId === state.plan.id) return;
  pauseTimer();
  const minutes = state.plan.preferences.minutes;
  state.timer = { duration: minutes * 60, remaining: minutes * 60, running: false, interval: null };
  state.timerPlanId = state.plan.id;
}

function startTimer() {
  if (state.timer.remaining <= 0) state.timer.remaining = state.timer.duration;
  if (state.timer.running) return;
  state.timer.running = true;
  clearInterval(state.timer.interval);
  state.timer.interval = setInterval(() => {
    state.timer.remaining = Math.max(0, state.timer.remaining - 1);
    updateTimerUI();
    if (state.timer.remaining === 0) {
      pauseTimer();
      showToast('这一轮专注完成了，现在休息一下');
    }
  }, 1000);
  updateTimerUI();
}

function pauseTimer() {
  state.timer.running = false;
  clearInterval(state.timer.interval);
  state.timer.interval = null;
  updateTimerUI();
}

function resetTimer() {
  pauseTimer();
  state.timer.remaining = state.timer.duration;
  updateTimerUI();
}

function setTimerMinutes(minutes) {
  pauseTimer();
  state.timer.duration = minutes * 60;
  state.timer.remaining = minutes * 60;
  updateTimerUI();
}

function updateTimerUI() {
  if (state.tab !== 'focus' || elements.main.hidden) return;
  const time = document.querySelector('#timer-time');
  if (!time) return;
  const minutes = Math.floor(state.timer.remaining / 60);
  const seconds = state.timer.remaining % 60;
  time.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  document.querySelector('#timer-circle').style.strokeDashoffset = String(314 * (1 - state.timer.remaining / state.timer.duration));
  document.querySelector('#timer-state').textContent = state.timer.running ? 'FOCUSING' : state.timer.remaining === 0 ? 'COMPLETE' : state.timer.remaining < state.timer.duration ? 'PAUSED' : 'READY';
  const label = state.timer.running ? '暂停专注' : state.timer.remaining === 0 ? '再来一轮' : state.timer.remaining < state.timer.duration ? '继续专注' : '开始专注';
  document.querySelector('#toggle-timer').innerHTML = `${icon(state.timer.running ? 'pause' : 'play')}<span>${label}</span>`;
  document.querySelectorAll('[data-minutes]').forEach(button => button.classList.toggle('is-active', Number(button.dataset.minutes) * 60 === state.timer.duration));
}

document.querySelector('#enter-app').addEventListener('click', leaveSplash);
document.querySelector('#setup-brand').addEventListener('click', startSplash);
document.querySelector('#setup-next').addEventListener('click', nextSetupStep);
document.querySelector('#setup-back').addEventListener('click', () => { if (state.step > 1) { state.step -= 1; saveDraft(); renderSetup(); } });
document.querySelector('#cancel-verification').addEventListener('click', cancelVerification);

elements.setupContent.addEventListener('click', event => {
  const choice = event.target.closest('[data-choice]');
  if (choice) handleSetupChoice(choice);
});
elements.setupContent.addEventListener('input', event => {
  if (event.target.id === 'custom-skill-input') updateCustomSkill(event.target.value);
});

document.querySelector('.bottom-nav').addEventListener('click', event => {
  const button = event.target.closest('[data-tab]');
  if (button) setTab(button.dataset.tab);
});

elements.tabs.addEventListener('click', event => {
  const minutes = event.target.closest('[data-minutes]');
  if (minutes) { setTimerMinutes(Number(minutes.dataset.minutes)); return; }
  const filter = event.target.closest('[data-filter]');
  if (filter) { state.pathFilter = filter.dataset.filter; setTab('path'); return; }
  const action = event.target.closest('[data-action]');
  if (!action) return;
  const id = action.dataset.id;
  const actions = {
    'open-lesson': () => openLesson(id),
    'toggle-complete': () => toggleLesson(id),
    'toggle-timer': () => state.timer.running ? pauseTimer() : startTimer(),
    'reset-timer': resetTimer,
    'edit-plan': () => {
      pauseTimer();
      state.draft = { ...state.plan.preferences, weekdays: [...state.plan.preferences.weekdays], platforms: [...state.plan.preferences.platforms] };
      showSetup(1);
    },
    'replay': startSplash
  };
  actions[action.dataset.action]?.();
});

elements.lessonDialog.addEventListener('click', event => {
  if (event.target === elements.lessonDialog) { elements.lessonDialog.close(); return; }
  const action = event.target.closest('[data-lesson-action]');
  if (!action) return;
  if (action.dataset.lessonAction === 'close') elements.lessonDialog.close();
  if (action.dataset.lessonAction === 'toggle') toggleLesson(action.dataset.id);
});

startSplash();
