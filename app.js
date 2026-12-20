const SKILLS = {
  coding: {
    name: '编程', en: 'CODING', icon: 'code',
    firstLesson: '认识代码：写下第一行指令',
    nextLesson: '变量：让信息拥有名字',
    phases: ['理解编程与基本语法', '用变量处理真实信息', '组合逻辑解决小问题', '完成第一个独立作品']
  },
  design: {
    name: '设计', en: 'DESIGN', icon: 'design',
    firstLesson: '设计观察：看懂形与色',
    nextLesson: '版式基础：建立视觉秩序',
    phases: ['建立设计观察的方法', '理解字体、色彩与版式', '完成三组视觉练习', '设计一件完整作品']
  },
  photography: {
    name: '摄影', en: 'PHOTOGRAPHY', icon: 'camera',
    firstLesson: '认识曝光：光如何成为照片',
    nextLesson: '构图练习：找到画面重心',
    phases: ['熟悉光线与曝光', '掌握构图和画面语言', '完成主题拍摄练习', '整理第一组摄影作品']
  },
  language: {
    name: '外语', en: 'LANGUAGES', icon: 'globe',
    firstLesson: '开口第一步：声音与问候',
    nextLesson: '高频表达：介绍你自己',
    phases: ['建立声音与语感', '掌握高频日常表达', '完成真实情境对话', '进行一次完整表达']
  },
  music: {
    name: '音乐', en: 'MUSIC', icon: 'music',
    firstLesson: '节奏感知：找到音乐的脉搏',
    nextLesson: '音阶入门：听见音与音的距离',
    phases: ['感知节奏与节拍', '理解音高和基础音阶', '完成一段跟奏练习', '演奏一首喜欢的作品']
  },
  writing: {
    name: '写作', en: 'WRITING', icon: 'writing',
    firstLesson: '观察练习：把感受写成句子',
    nextLesson: '结构基础：给想法一个骨架',
    phases: ['积累观察与表达素材', '理解句子和段落结构', '完成三轮主题写作', '打磨第一篇完整作品']
  }
};

const STORAGE_KEY = 'skillpath.goal.v1';
const VALID_TABS = ['today', 'path', 'focus', 'profile'];
const splashScreen = document.querySelector('#splash-screen');
const goalScreen = document.querySelector('#goal-screen');
const mainScreen = document.querySelector('#main-screen');
const tabContent = document.querySelector('#tab-content');
const createPathButton = document.querySelector('#create-path');
const selectionName = document.querySelector('#selection-name');
const customGoalButton = document.querySelector('#custom-goal');
const customDialog = document.querySelector('#custom-dialog');
const customInput = document.querySelector('#custom-input');
const customError = document.querySelector('#custom-error');

const state = {
  goal: loadGoal(),
  draftGoal: null,
  tab: 'today',
  splashFrame: null,
  splashLeaving: false,
  toastTimer: null,
  timer: { duration: 900, remaining: 900, running: false, interval: null }
};
state.draftGoal = state.goal;

function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"></use></svg>`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>'"]/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
  })[character]);
}

function loadGoal() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!saved || typeof saved !== 'object') return null;
    if (SKILLS[saved.id]) return { id: saved.id };
    if (saved.id === 'custom' && typeof saved.name === 'string' && saved.name.trim() && saved.name.length <= 20) {
      return { id: 'custom', name: saved.name.trim() };
    }
  } catch {
    // A blocked or malformed local store should never prevent onboarding.
  }
  return null;
}

function saveGoal(goal) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(goal));
  } catch {
    showToast('目标已保留在本次会话中');
  }
}

function getSkill(goal = state.goal) {
  if (goal?.id === 'custom') {
    return {
      name: goal.name, en: 'MY DIRECTION', icon: 'spark',
      firstLesson: `认识${goal.name}：找到第一个起点`,
      nextLesson: '基础练习：完成一次最小实践',
      phases: ['认识领域与基本概念', '掌握一项核心基础', '完成一次针对性练习', '做出第一个小作品']
    };
  }
  return SKILLS[goal?.id] || SKILLS.coding;
}

function startSplash() {
  cancelAnimationFrame(state.splashFrame);
  state.splashLeaving = false;
  splashScreen.classList.remove('is-leaving');
  splashScreen.hidden = false;
  goalScreen.hidden = true;
  mainScreen.hidden = true;

  const progress = document.querySelector('#boot-progress');
  const count = document.querySelector('#boot-count');
  const label = document.querySelector('#boot-label');
  progress.style.width = '0%';
  count.textContent = '00';
  label.textContent = '正在初始化专注空间';

  const startedAt = performance.now();
  const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 2200;
  const update = now => {
    const ratio = Math.min((now - startedAt) / duration, 1);
    const percent = Math.round(ratio * 100);
    progress.style.width = `${percent}%`;
    count.textContent = String(percent).padStart(2, '0');
    label.textContent = ratio < .32 ? '正在断开无尽信息流' : ratio < .76 ? '正在整理学习模块' : '专注空间已就绪';
    if (ratio < 1) state.splashFrame = requestAnimationFrame(update);
    else state.splashFrame = requestAnimationFrame(() => leaveSplash());
  };
  state.splashFrame = requestAnimationFrame(update);
}

function leaveSplash() {
  if (state.splashLeaving) return;
  state.splashLeaving = true;
  cancelAnimationFrame(state.splashFrame);
  document.querySelector('#boot-progress').style.width = '100%';
  document.querySelector('#boot-count').textContent = '100';
  splashScreen.classList.add('is-leaving');
  window.setTimeout(() => {
    splashScreen.hidden = true;
    splashScreen.classList.remove('is-leaving');
    if (state.goal) showMain(state.tab);
    else showGoal();
  }, 260);
}

function showGoal() {
  splashScreen.hidden = true;
  mainScreen.hidden = true;
  goalScreen.hidden = false;
  state.draftGoal = state.goal;
  renderGoalSelection();
  document.querySelector('.goal-content').scrollTop = 0;
}

function renderGoalSelection() {
  document.querySelectorAll('.skill-card').forEach(card => {
    const selected = state.draftGoal?.id === card.dataset.skill;
    card.classList.toggle('is-selected', selected);
    card.setAttribute('aria-pressed', String(selected));
  });

  const isCustom = state.draftGoal?.id === 'custom';
  customGoalButton.classList.toggle('is-selected', isCustom);
  customGoalButton.querySelector('strong').textContent = isCustom ? state.draftGoal.name : '其他技能';
  customGoalButton.querySelector('small').textContent = isCustom ? '自定义学习方向 · 已选择' : '自定义我的学习方向';
  selectionName.textContent = state.draftGoal ? getSkill(state.draftGoal).name : '尚未选择';
  createPathButton.disabled = !state.draftGoal;
}

function selectBuiltInSkill(id) {
  state.draftGoal = { id };
  renderGoalSelection();
}

function showMain(tab = 'today') {
  splashScreen.hidden = true;
  goalScreen.hidden = true;
  mainScreen.hidden = false;
  setTab(VALID_TABS.includes(tab) ? tab : 'today');
}

function setTab(tab) {
  if (!VALID_TABS.includes(tab)) return;
  state.tab = tab;
  document.querySelectorAll('.nav-tab').forEach(button => {
    const active = button.dataset.tab === tab;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });

  const renderers = { today: renderToday, path: renderPath, focus: renderFocus, profile: renderProfile };
  tabContent.innerHTML = renderers[tab]();
  tabContent.scrollTop = 0;
  history.replaceState(null, '', `#${tab}`);
  if (tab === 'focus') updateTimerUI();
}

function renderToday() {
  const skill = getSkill();
  const name = escapeHTML(skill.name);
  const now = new Date();
  const hour = now.getHours();
  const greeting = hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
  const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric', weekday: 'long' }).format(now);

  return `<section class="page today-page" aria-labelledby="today-title">
    <div class="page-heading">
      <div><span class="page-kicker">${date}</span><h1 id="today-title">${greeting}，探索者。</h1><p>今天也不必走很远，只要向前一步。</p></div>
      <div class="day-number">DAY<strong>01</strong></div>
    </div>
    <article class="today-route-card">
      <div class="module-topline"><span>TODAY'S MISSION</span><span>${skill.en} / 01</span></div>
      <h2>从「${name}」的<br>第一步开始。</h2>
      <p>${escapeHTML(skill.firstLesson)}</p>
      <div class="route-visual" aria-label="学习流程：认识、练习、作品">
        <span class="route-stop is-done"><i></i>方向</span>
        <span class="route-stop is-current"><i></i>认识</span>
        <span class="route-stop"><i></i>练习</span>
        <span class="route-stop"><i></i>作品</span>
      </div>
      <div class="lesson-meta"><span>${icon('clock')}15 分钟</span><span>${icon('book')}1 个知识点</span></div>
      <button class="primary-button" type="button" data-action="start-focus"><span>开始今日学习</span>${icon('play')}</button>
    </article>
    <div class="section-title-row"><h2>接下来</h2><span>NEXT ON YOUR PATH</span></div>
    <button class="next-lesson" type="button" data-action="go-path">
      <span class="next-lesson-index">02</span>
      <span><strong>${escapeHTML(skill.nextLesson)}</strong><small>完成今日学习后解锁</small></span>
      ${icon('lock')}
    </button>
    <div class="no-feed-strip">
      <p><strong>没有下一条，只有下一步。</strong>完成这一刻，就已经很好。</p>
      <div class="no-feed-stat">0<small>RECOMMENDED VIDEOS</small></div>
    </div>
  </section>`;
}

function renderPath() {
  const skill = getSkill();
  const name = escapeHTML(skill.name);
  const subtitles = ['建立最基本的认识', '通过练习形成理解', '把知识变成自己的能力', '用作品确认你的成长'];
  const steps = skill.phases.map((phase, index) => {
    const current = index === 0;
    const content = `<span class="path-step-marker">${current ? '01' : icon('lock')}</span>
      <span class="path-step-copy"><small>PHASE 0${index + 1}${current ? ' · CURRENT' : ''}</small><strong>${escapeHTML(phase)}</strong><span>${subtitles[index]}</span></span>
      ${icon(current ? 'arrow-right' : 'lock')}`;
    return current
      ? `<button class="path-step is-current" type="button" data-action="start-focus">${content}</button>`
      : `<div class="path-step">${content}</div>`;
  }).join('');

  return `<section class="page path-page" aria-labelledby="path-title">
    <div class="page-heading"><div><span class="page-kicker">A ROUTE, NOT A FEED</span><h1 id="path-title">你的${name}路径</h1><p>每一步都有来处，也都有去处。</p></div></div>
    <article class="path-overview">
      <div class="path-overview-top">
        <span class="path-overview-icon">${icon(skill.icon)}</span>
        <div><h2>${name} · 从兴趣到作品</h2><p>4 个阶段 · 由 AI 按你的节奏组织</p></div>
        <span class="path-id">P—01</span>
      </div>
      <div class="progress-copy"><span>路径进度</span><strong>00 / 04</strong></div>
      <div class="progress-rail" aria-label="路径进度 0%"><i></i></div>
    </article>
    <div class="section-title-row"><h2>学习阶段</h2><span>ONE STEP AT A TIME</span></div>
    <div class="path-list">${steps}</div>
    <div class="path-footer-note">${icon('spark')}<p>路径不是固定公式。后续可根据你的掌握情况，调整难度与学习节奏。</p></div>
  </section>`;
}

function renderFocus() {
  const skill = getSkill();
  return `<section class="page focus-page" aria-labelledby="focus-title">
    <div class="page-heading"><div><span class="page-kicker">LESS FEED, MORE FOCUS</span><h1 id="focus-title">把世界，调成静音。</h1><p>此刻只关于${escapeHTML(skill.name)}，也只关于你。</p></div></div>
    <div class="timer-module">
      <i class="screw screw--tl"></i><i class="screw screw--tr"></i><i class="screw screw--bl"></i><i class="screw screw--br"></i>
      <div class="timer-module-label"><span>DEEP FOCUS / SP—15</span><span id="timer-state">READY</span></div>
      <div class="timer-dial">
        <div class="timer-ticks"></div>
        <svg viewBox="0 0 112 112" aria-hidden="true"><circle class="timer-track" cx="56" cy="56" r="50"></circle><circle id="timer-circle" class="timer-progress" cx="56" cy="56" r="50"></circle></svg>
        <div class="timer-readout"><strong id="timer-time">15:00</strong><span>MINUTES / SECONDS</span></div>
      </div>
      <div class="timer-presets" role="group" aria-label="专注时长">
        <button type="button" data-minutes="10">10 MIN</button><button class="is-active" type="button" data-minutes="15">15 MIN</button><button type="button" data-minutes="25">25 MIN</button>
      </div>
      <div class="timer-controls">
        <button id="toggle-timer" class="primary-button" type="button" data-action="toggle-timer">${icon('play')}<span>开始专注</span></button>
        <button class="icon-button" type="button" data-action="reset-timer" aria-label="重置计时器">${icon('reset')}</button>
      </div>
    </div>
    <div class="focus-principle">${icon('target')}<div><strong>一次只做一件事</strong><p>计时期间，不推送视频、不推荐内容。<br>把注意力，留给正在发生的事。</p></div></div>
  </section>`;
}

function renderProfile() {
  const skill = getSkill();
  return `<section class="page profile-page" aria-labelledby="profile-title">
    <div class="page-heading"><div><span class="page-kicker">YOUR PACE, YOUR RULES</span><h1 id="profile-title">你的节奏，你来定义。</h1></div></div>
    <article class="profile-card">
      <div class="profile-identity"><span class="profile-avatar">${icon('user')}</span><div><h2>探索者 001</h2><p>CURIOUS MIND · INTENTIONAL LEARNER</p></div></div>
      <div class="profile-goal"><span>当前学习方向</span><strong>${escapeHTML(skill.name)}</strong></div>
    </article>
    <div class="stats-grid">
      <div class="stat-card"><strong>01</strong><span>学习路径</span></div>
      <div class="stat-card"><strong>00</strong><span>完成课时</span></div>
      <div class="stat-card"><strong>00</strong><span>算法推荐</span></div>
    </div>
    <div class="settings-list"><h2>个人设置</h2>
      <button class="setting-button" type="button" data-action="reselect">${icon('target')}<span><strong>调整学习目标</strong><small>重新选择你想掌握的技能</small></span>${icon('arrow-right')}</button>
      <button class="setting-button" type="button" data-action="replay">${icon('path')}<span><strong>重播启动页</strong><small>再看看出发时的那句话</small></span>${icon('arrow-right')}</button>
    </div>
    <p class="profile-manifesto">在被算法决定之前，先决定自己。<span>SKILLPATH · LEARN WITH INTENTION</span></p>
  </section>`;
}

function startTimer() {
  if (state.timer.remaining <= 0) state.timer.remaining = state.timer.duration;
  if (state.timer.running) return;
  state.timer.running = true;
  clearInterval(state.timer.interval);
  state.timer.interval = window.setInterval(() => {
    state.timer.remaining = Math.max(0, state.timer.remaining - 1);
    updateTimerUI();
    if (state.timer.remaining === 0) {
      pauseTimer();
      showToast('这一轮专注完成了。现在，休息一下。');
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

function setTimerDuration(minutes) {
  pauseTimer();
  state.timer.duration = minutes * 60;
  state.timer.remaining = state.timer.duration;
  document.querySelectorAll('[data-minutes]').forEach(button => {
    button.classList.toggle('is-active', Number(button.dataset.minutes) === minutes);
  });
  updateTimerUI();
}

function updateTimerUI() {
  if (state.tab !== 'focus') return;
  const time = document.querySelector('#timer-time');
  if (!time) return;
  const minutes = Math.floor(state.timer.remaining / 60);
  const seconds = state.timer.remaining % 60;
  time.textContent = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  const ratio = state.timer.remaining / state.timer.duration;
  document.querySelector('#timer-circle').style.strokeDashoffset = String(314 * (1 - ratio));
  document.querySelector('#timer-state').textContent = state.timer.running ? 'FOCUSING' : state.timer.remaining === 0 ? 'COMPLETE' : state.timer.remaining < state.timer.duration ? 'PAUSED' : 'READY';
  const toggle = document.querySelector('#toggle-timer');
  const label = state.timer.running ? '暂停专注' : state.timer.remaining === 0 ? '再来一轮' : state.timer.remaining < state.timer.duration ? '继续专注' : '开始专注';
  toggle.innerHTML = `${icon(state.timer.running ? 'pause' : 'play')}<span>${label}</span>`;
  document.querySelectorAll('[data-minutes]').forEach(button => {
    button.classList.toggle('is-active', Number(button.dataset.minutes) * 60 === state.timer.duration);
  });
}

function showToast(message) {
  const toast = document.querySelector('#toast');
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.add('is-visible');
  state.toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2400);
}

document.querySelector('#enter-app').addEventListener('click', leaveSplash);
document.querySelector('#goal-brand').addEventListener('click', startSplash);
document.querySelector('#skill-grid').addEventListener('click', event => {
  const card = event.target.closest('[data-skill]');
  if (card) selectBuiltInSkill(card.dataset.skill);
});

customGoalButton.addEventListener('click', () => {
  customError.textContent = '';
  customInput.value = state.draftGoal?.id === 'custom' ? state.draftGoal.name : '';
  customDialog.showModal();
  window.setTimeout(() => customInput.focus(), 80);
});
document.querySelector('#close-custom').addEventListener('click', () => customDialog.close());
customDialog.addEventListener('click', event => {
  if (event.target === customDialog) customDialog.close();
});
document.querySelector('#custom-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = customInput.value.trim();
  if (!name) {
    customError.textContent = '先写下一个你想学习的方向吧。';
    customInput.focus();
    return;
  }
  state.draftGoal = { id: 'custom', name };
  customDialog.close();
  renderGoalSelection();
});

createPathButton.addEventListener('click', () => {
  if (!state.draftGoal) return;
  state.goal = state.draftGoal;
  saveGoal(state.goal);
  showMain('today');
  showToast(`你的${getSkill().name}路径已准备好`);
});

document.querySelector('.bottom-nav').addEventListener('click', event => {
  const button = event.target.closest('[data-tab]');
  if (button) setTab(button.dataset.tab);
});

tabContent.addEventListener('click', event => {
  const minutesButton = event.target.closest('[data-minutes]');
  if (minutesButton) {
    setTimerDuration(Number(minutesButton.dataset.minutes));
    return;
  }
  const actionButton = event.target.closest('[data-action]');
  if (!actionButton) return;
  const actions = {
    'start-focus': () => { setTab('focus'); startTimer(); },
    'go-path': () => setTab('path'),
    'toggle-timer': () => state.timer.running ? pauseTimer() : startTimer(),
    'reset-timer': resetTimer,
    'reselect': () => { pauseTimer(); showGoal(); },
    'replay': () => { pauseTimer(); startSplash(); }
  };
  actions[actionButton.dataset.action]?.();
});

const initialTab = location.hash.slice(1);
if (VALID_TABS.includes(initialTab)) state.tab = initialTab;
startSplash();
