(function (root, factory) {
  const api = factory(root);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.SkillPathTutorials = api;
})(typeof globalThis === 'object' ? globalThis : this, function (root) {
  const CACHE_KEY = 'sp_tutorial_match_v1';
  const CACHE_TTL = 6 * 60 * 60 * 1000;
  const MAX_CACHE_ENTRIES = 40;
  const PLATFORMS = ['YouTube', 'B站', '小红书'];
  const PLATFORM_LABEL = { YouTube: 'YouTube', 'B站': 'B站', '小红书': '小红书' };
  const PLATFORM_CLASS = { YouTube: 'yt', 'B站': 'bili', '小红书': 'xhs' };

  function escapeHTML(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
  }

  function apiBase() {
    const injected = typeof root.SKILLPATH_TUTORIAL_API === 'string' ? root.SKILLPATH_TUTORIAL_API.trim() : '';
    const meta = root.document && root.document.querySelector('meta[name="skillpath-tutorial-api"]');
    const configured = (injected || (meta && meta.content) || '').trim();
    return configured ? configured.replace(/\/+$/, '') : '';
  }

  function searchUrl(platform, keyword) {
    const value = encodeURIComponent(String(keyword || '').slice(0, 100));
    if (platform === 'B站') return `https://search.bilibili.com/all?keyword=${value}`;
    if (platform === '小红书') return `https://www.xiaohongshu.com/search_result?keyword=${value}`;
    return `https://www.youtube.com/results?search_query=${value}`;
  }

  // 所有链接都由视频 ID 自行拼装；服务器返回的 url 一律不采用。
  function videoUrl(item) {
    if (!item || typeof item !== 'object') return '';
    const platform = item.platform;
    if (platform === 'YouTube' || (!platform && (item.videoId || item.id))) {
      const id = String(item.videoId || item.id || '');
      return /^[A-Za-z0-9_-]{11}$/.test(id) ? `https://www.youtube.com/watch?v=${id}` : '';
    }
    if (platform === 'B站' || item.bvid) {
      const bvid = String(item.bvid || item.id || '');
      if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) return '';
      const page = Number.parseInt(item.page, 10);
      const suffix = Number.isInteger(page) && page > 1 && page < 10000 ? `?p=${page}` : '';
      return `https://www.bilibili.com/video/${bvid}/${suffix}`;
    }
    return '';
  }

  function normalizeItem(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const platform = ['YouTube', 'B站'].includes(raw.platform) ? raw.platform : '';
    if (!platform) return null;
    const url = videoUrl({ ...raw, platform });
    if (!url) return null;
    const title = String(raw.title || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().slice(0, 160);
    if (!title) return null;
    const reasons = Array.isArray(raw.reasons)
      ? raw.reasons.map(reason => String(reason).replace(/<[^>]*>/g, '').trim()).filter(Boolean).slice(0, 3)
      : [];
    const duration = Number(raw.durationSeconds);
    const score = Number(raw.score);
    return {
      platform,
      url,
      title,
      author: String(raw.author || '').replace(/<[^>]*>/g, '').trim().slice(0, 60),
      durationSeconds: Number.isFinite(duration) && duration > 0 ? duration : 0,
      views: Number.isFinite(Number(raw.views)) && Number(raw.views) > 0 ? Math.floor(Number(raw.views)) : 0,
      score: Number.isFinite(score) ? Math.round(score * 100) : 0,
      reasons
    };
  }

  function formatDuration(seconds) {
    if (!seconds) return '时长未知';
    const minutes = Math.round(seconds / 60);
    if (minutes < 1) return '不足 1 分钟';
    if (minutes < 60) return `${minutes} 分钟`;
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? `${hours} 小时 ${rest} 分` : `${hours} 小时`;
  }

  function formatViews(views) {
    if (!views) return '';
    if (views >= 100000000) return `${(views / 100000000).toFixed(1)} 亿播放`;
    if (views >= 10000) return `${(views / 10000).toFixed(1)} 万播放`;
    return `${views} 播放`;
  }

  function readCache() {
    try {
      const data = JSON.parse(root.localStorage?.getItem(CACHE_KEY) || '{}');
      return data && typeof data === 'object' ? data : {};
    } catch {
      return {};
    }
  }

  function writeCache(key, payload) {
    try {
      const cache = readCache();
      cache[key] = { at: Date.now(), payload };
      const entries = Object.entries(cache).sort((a, b) => b[1].at - a[1].at).slice(0, MAX_CACHE_ENTRIES);
      root.localStorage?.setItem(CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
      // 存储不可用时不缓存，功能仍可正常使用。
    }
  }

  function cacheKey(lesson, context) {
    return [
      String(lesson.id || lesson.title || '').slice(0, 80),
      String(lesson.minutes || ''),
      String(context.level || ''),
      [...context.platforms].sort().join(',')
    ].join('|');
  }

  // 服务不可达时仍需给出可用的搜索词，但只作为手动搜索，不当作匹配结果。
  function localKeyword(lesson, context) {
    const clean = value => String(value || '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\b(day|week|lesson|part)\s*\d+\b/gi, ' ')
      .replace(/第\s*[0-9一二三四五六七八九十]+\s*[课讲集节]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const topic = clean(lesson.title) || clean(lesson.query) || clean(context.goal) || clean(context.skill);
    return [clean(context.skill), topic, '教程'].filter(Boolean).join(' ').slice(0, 100);
  }

  function normalizePayload(payload, context) {
    const items = (Array.isArray(payload.items) ? payload.items : [])
      .map(normalizeItem)
      .filter(Boolean)
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
    const statuses = new Map((Array.isArray(payload.platforms) ? payload.platforms : []).map(row => [row.platform, row]));
    const platforms = PLATFORMS.filter(platform => context.platforms.includes(platform)).map(platform => {
      const row = statuses.get(platform);
      if (!row) return { platform, status: 'unavailable', reason: '本次没有返回该平台的结果。', count: 0, keyword: '' };
      return {
        platform,
        status: ['ok', 'empty', 'unavailable', 'unsupported'].includes(row.status) ? row.status : 'unavailable',
        reason: String(row.reason || '').slice(0, 200),
        count: Number(row.count) || 0,
        keyword: String(row.keyword || '').slice(0, 120)
      };
    });
    return {
      items,
      platforms,
      keywords: payload.keywords && typeof payload.keywords === 'object' ? payload.keywords : {},
      primaryKeyword: String(payload.primaryKeyword || ''),
      stats: {
        matched: items.length,
        filtered: Number(payload.stats?.filtered) || 0,
        available: Number(payload.stats?.available) || 0
      },
      generatedAt: String(payload.generatedAt || new Date().toISOString())
    };
  }

  async function requestMatch(lesson, context) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    let response;
    try {
      response = await root.fetch(`${apiBase()}/api/tutorials/match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          lesson: {
            id: String(lesson.id || '').slice(0, 100),
            title: String(lesson.title || '').slice(0, 200),
            query: String(lesson.query || '').slice(0, 200),
            minutes: Number(lesson.minutes) || 30
          },
          skill: String(context.skill || '').slice(0, 80),
          goal: String(context.goal || '').slice(0, 80),
          level: String(context.level || '').slice(0, 40),
          platforms: context.platforms,
          limit: 6
        }),
        credentials: 'omit',
        referrerPolicy: 'strict-origin-when-cross-origin',
        signal: controller.signal
      });
    } catch (error) {
      throw new Error(error?.name === 'AbortError' ? '教程匹配超时，请稍后重试。' : '教程匹配服务未连接，无法获取真实检索结果。');
    } finally {
      clearTimeout(timer);
    }
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (response.status === 404) throw new Error('教程匹配服务未连接：当前页面未由教程服务托管。');
    if (!response.ok || !payload || payload.ok === false) {
      throw new Error(payload?.error || `教程匹配服务暂时不可用（HTTP ${response.status}）。`);
    }
    return normalizePayload(payload, context);
  }

  async function match(lesson, context, options = {}) {
    const key = cacheKey(lesson, context);
    if (!options.force) {
      const cached = readCache()[key];
      if (cached && Date.now() - cached.at < CACHE_TTL && cached.payload) {
        return { ...normalizePayload(cached.payload, context), fromCache: true };
      }
    }
    const data = await requestMatch(lesson, context);
    if (data.items.length) writeCache(key, data);
    return { ...data, fromCache: false };
  }

  function renderCard(item) {
    const meta = [item.author, formatViews(item.views)].filter(Boolean).join(' · ');
    return `<a class="st-card" href="${escapeHTML(item.url)}" target="_blank" rel="noopener noreferrer">
      <div class="st-card-top">
        <span class="st-plat st-plat-${PLATFORM_CLASS[item.platform]}">${escapeHTML(PLATFORM_LABEL[item.platform])}</span>
        <span class="st-dur">${escapeHTML(formatDuration(item.durationSeconds))}</span>
        <span class="st-score">匹配 ${item.score}</span>
      </div>
      <div class="st-title">${escapeHTML(item.title)}</div>
      ${meta ? `<div class="st-meta">${escapeHTML(meta)}</div>` : ''}
      ${item.reasons.length ? `<div class="st-reasons">${item.reasons.map(reason => `<span>${escapeHTML(reason)}</span>`).join('')}</div>` : ''}
      <div class="st-open">打开教程 ↗</div>
    </a>`;
  }

  function renderStatusRow(row) {
    const label = PLATFORM_LABEL[row.platform];
    if (row.status === 'ok') {
      return `<div class="st-status-row"><span class="st-plat st-plat-${PLATFORM_CLASS[row.platform]}">${label}</span><span class="st-status-text">已匹配 ${row.count} 个教程</span></div>`;
    }
    if (row.status === 'empty') {
      return `<div class="st-status-row"><span class="st-plat st-plat-${PLATFORM_CLASS[row.platform]}">${label}</span><span class="st-status-text">没有找到足够相关的教程</span></div>`;
    }
    return `<div class="st-status-row is-muted"><span class="st-plat st-plat-${PLATFORM_CLASS[row.platform]}">${label}</span><span class="st-status-text">${escapeHTML(row.reason || '暂时无法检索')}</span></div>`;
  }

  function renderNotice(state) {
    const keyword = state.data?.primaryKeyword || state.keyword || '';
    const links = state.context.platforms.map(platform => `<a href="${escapeHTML(searchUrl(platform, keyword))}" target="_blank" rel="noopener noreferrer">${PLATFORM_LABEL[platform]} 手动搜索</a>`).join('');
    return `<div class="st-notice">
      <strong>${escapeHTML(state.error || '教程服务未连接')}</strong>
      <p>${state.error && /未连接|404/.test(state.error)
        ? '当前页面没有连接到教程匹配服务，因此无法展示真实检索结果。不会用占位内容代替。'
        : '已保留课程与笔记，稍后可以重新匹配。'}</p>
      ${keyword ? `<p class="st-hint">本课关键词：${escapeHTML(keyword)}</p>` : ''}
      <div class="st-manual">${links}</div>
      <p class="st-hint">手动搜索会进入平台页面，可能看到推荐内容。</p>
    </div>`;
  }

  function render(container, state) {
    const data = state.data;
    if (state.phase === 'loading') {
      container.innerHTML = `<div class="st-head"><span class="st-count">正在为这一课检索教程…</span><span class="st-badge">真实接口</span></div>
        <div class="st-loading"><i></i><i></i><i></i></div>
        <p class="st-hint">只检索本课关键词，不加载平台推荐流。</p>`;
      return;
    }
    if (state.phase === 'error') {
      container.innerHTML = `<div class="st-head"><span class="st-count">未获取到匹配结果</span><button class="st-refresh" type="button" data-st-action="refresh">重新匹配</button></div>${renderNotice(state)}`;
      return;
    }
    const rows = data.platforms.map(renderStatusRow).join('');
    const cards = data.items.map(renderCard).join('');
    container.innerHTML = `<div class="st-head">
        <span class="st-count">${data.items.length ? `${data.items.length} 个匹配教程` : '暂未匹配到教程'}${data.fromCache ? ' · 缓存' : ''}</span>
        <button class="st-refresh" type="button" data-st-action="refresh">重新匹配</button>
      </div>
      ${data.primaryKeyword ? `<p class="st-keyword">关键词：<b>${escapeHTML(data.primaryKeyword)}</b>${data.stats.filtered ? ` · 已过滤 ${data.stats.filtered} 条重复或无关结果` : ''}</p>` : ''}
      ${cards ? `<div class="st-list">${cards}</div>` : `<p class="st-empty">${escapeHTML(data.platforms.find(row => row.status === 'unavailable')?.reason || '换一个关键词或稍后再试。')}</p>`}
      <div class="st-statuses">${rows}</div>
      <p class="st-hint">结果为一次性检索，不会继续推送；打开教程前请以平台实际内容为准。</p>`;
  }

  function mount(container, lesson, context = {}) {
    if (!container || !lesson) return Promise.resolve(null);
    const resolved = {
      skill: context.skill || '',
      goal: context.goal || '',
      level: context.level || '',
      platforms: Array.isArray(context.platforms) && context.platforms.length
        ? [...new Set([...context.platforms.filter(item => PLATFORMS.includes(item)), ...PLATFORMS])]
        : [...PLATFORMS]
    };
    const lessonKey = `${lesson.id || ''}|${lesson.title || ''}`;
    const token = String(Number(container.dataset.stToken || 0) + 1);
    container.dataset.stToken = token;
    container.dataset.stLesson = lessonKey;

    container.__stState = { lesson, context: resolved };
    if (!container.dataset.stBound) {
      container.dataset.stBound = '1';
      container.addEventListener('click', event => {
        const button = event.target.closest('[data-st-action="refresh"]');
        if (!button) return;
        const last = container.__stState;
        if (!last) return;
        button.disabled = true;
        mount(container, last.lesson, { ...last.context, force: true });
      });
    }

    const state = { phase: 'loading', lesson, context: resolved, data: null, error: '', keyword: localKeyword(lesson, resolved) };
    render(container, state);

    return match(lesson, resolved, { force: Boolean(context.force) })
      .then(data => {
        if (container.dataset.stToken !== token) return null;
        render(container, { ...state, phase: 'ready', data });
        return data;
      })
      .catch(error => {
        if (container.dataset.stToken !== token) return null;
        render(container, { ...state, phase: 'error', error: error.message || '教程匹配暂时失败。' });
        return null;
      });
  }

  async function status() {
    try {
      const response = await root.fetch(`${apiBase()}/api/tutorials/status`, { credentials: 'omit' });
      const payload = await response.json();
      return response.ok ? payload : null;
    } catch {
      return null;
    }
  }

  return { match, mount, render, status, normalizeItem, videoUrl, searchUrl, formatDuration, cacheKey, CACHE_KEY };
});
