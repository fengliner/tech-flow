const state = {
  brief: null,
  sources: [],
  settings: null,
  playback: {
    isPlaying: false,
    activeTitle: "",
    utterance: null
  }
};

const typeLabels = {
  rss: "RSS",
  official: "官网",
  community: "社区",
  repo: "代码仓库"
};

const staticMode = window.location.protocol === "file:" || !["localhost", "127.0.0.1"].includes(window.location.hostname);
const apiRoutes = {
  brief: staticMode ? "data/briefs.json" : "api/briefs/today",
  sources: staticMode ? "data/sources.json" : "api/sources",
  settings: staticMode ? "data/settings.json" : "api/settings"
};

const $ = (selector) => document.querySelector(selector);

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function api(path, options = {}) {
  if (staticMode && options.method && options.method !== "GET") {
    return null;
  }

  const response = await fetch(path, {
    headers: {
      "Content-Type": "application/json"
    },
    ...options
  });

  if (!response.ok) {
    throw new Error(`Request failed: ${response.status}`);
  }

  return response.json();
}

function readLocalJson(key, fallback) {
  try {
    const value = window.localStorage.getItem(key);
    return value ? JSON.parse(value) : fallback;
  } catch (error) {
    return fallback;
  }
}

function writeLocalJson(key, value) {
  window.localStorage.setItem(key, JSON.stringify(value));
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.hidden = false;
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    toast.hidden = true;
  }, 2200);
}

function showView(targetId) {
  document.querySelectorAll(".view").forEach((view) => {
    view.classList.toggle("view-active", view.id === targetId);
  });

  document.querySelectorAll(".nav-item").forEach((item) => {
    item.classList.toggle("active", item.dataset.target === targetId);
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderBrief() {
  const brief = state.brief;
  if (!brief) return;

  $("#today-date").textContent = brief.date;
  $("#brief-title").textContent = brief.title;
  $("#generated-at").textContent = brief.generatedAt;
  $("#brief-greeting").textContent = brief.greeting;
  $("#duration").textContent = brief.durationText;
  $("#item-count").textContent = `${brief.items.length} 条重点`;
  $("#saved-minutes").textContent = `省 ${brief.stats.savedMinutes} 分钟`;
  $("#source-count").textContent = `${brief.stats.sourceCount} 个来源`;

  $("#brief-list").innerHTML = brief.items.map((item) => `
    <article class="brief-card">
      <div class="card-head">
        <span class="tag">${escapeHtml(item.category)}</span>
        <span class="importance">重要度 ${escapeHtml(item.importance)}</span>
      </div>
      <h3>${escapeHtml(item.title)}</h3>
      <p class="summary">${escapeHtml(item.summary)}</p>
      <div class="why">
        <strong>为什么值得看</strong>
        <p>${escapeHtml(item.whyItMatters)}</p>
      </div>
      <p class="meta">${escapeHtml(item.sourceName)} · ${escapeHtml(item.publishedAt)} · ${escapeHtml(item.readTime)}</p>
      <div class="card-actions">
        <button class="secondary-button" data-play-item="${escapeHtml(item.id)}" type="button">收听这条</button>
        <a class="secondary-button" href="${escapeHtml(item.url)}" target="_blank" rel="noreferrer">原文</a>
      </div>
    </article>
  `).join("");
}

function renderSources() {
  $("#enabled-count").textContent = `${state.sources.filter((source) => source.enabled).length} / ${state.sources.length}`;
  $("#source-list").innerHTML = state.sources.map((source) => `
    <article class="source-card">
      <div class="source-head">
        <div>
          <h3>${escapeHtml(source.name)}</h3>
          <p class="source-url">${escapeHtml(source.url)}</p>
        </div>
        <input class="source-toggle" data-source-id="${escapeHtml(source.id)}" type="checkbox" ${source.enabled ? "checked" : ""} aria-label="启用 ${escapeHtml(source.name)}" />
      </div>
      <p class="source-note">
        <span class="tag">${escapeHtml(typeLabels[source.type] || source.type)}</span>
        <span>${escapeHtml(source.note)}</span>
      </p>
    </article>
  `).join("");
}

function renderSettings() {
  const settings = state.settings;
  if (!settings) return;

  $("#brief-time").value = settings.briefTime;
  $("#voice").value = settings.voice;
  $("#max-items").value = String(settings.maxItems);
  $("#daily-budget").value = String(settings.dailyBudgetCents);
  $("#include-community").checked = settings.includeCommunity;
  $("#cache-audio").checked = settings.cacheAudio;
}

function updatePlaybackUi() {
  $("#play-icon").textContent = state.playback.isPlaying ? "■" : "▶";
  $("#play-text").textContent = state.playback.isPlaying ? "停止收听" : "开始收听";
  const nowPlaying = $("#now-playing");
  nowPlaying.hidden = !state.playback.isPlaying;
  nowPlaying.textContent = state.playback.isPlaying ? `正在播放：${state.playback.activeTitle}` : "";
}

function buildSpeechText(item) {
  if (item) {
    return `${item.title}。${item.summary}。为什么值得看：${item.whyItMatters}`;
  }

  const brief = state.brief;
  const lines = brief.items.map((entry, index) => `第 ${index + 1} 条，${entry.title}。${entry.summary}`);
  return `${brief.greeting}。${lines.join("。")}`;
}

function stopPlayback() {
  if (state.playback.utterance) {
    window.speechSynthesis.cancel();
  }

  state.playback = {
    isPlaying: false,
    activeTitle: "",
    utterance: null
  };
  updatePlaybackUi();
}

function playSpeech(item) {
  if (!("speechSynthesis" in window)) {
    showToast("当前浏览器不支持语音朗读");
    return;
  }

  stopPlayback();

  const text = buildSpeechText(item);
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = "zh-CN";
  utterance.rate = state.settings?.voice === "fast_news" ? 1.12 : 0.96;
  utterance.pitch = 1;
  utterance.onend = stopPlayback;
  utterance.onerror = stopPlayback;

  state.playback = {
    isPlaying: true,
    activeTitle: item ? item.title : state.brief.title,
    utterance
  };
  updatePlaybackUi();
  window.speechSynthesis.speak(utterance);
}

async function loadAll() {
  const [brief, sourceResult, settings] = await Promise.all([
    api(apiRoutes.brief),
    api(apiRoutes.sources),
    api(apiRoutes.settings)
  ]);

  state.brief = brief.today || brief;
  state.sources = readLocalJson("tech-flow:sources", sourceResult.sources || sourceResult || []);
  state.settings = readLocalJson("tech-flow:settings", settings);

  renderBrief();
  renderSources();
  renderSettings();
  updatePlaybackUi();
}

function bindEvents() {
  document.querySelectorAll(".nav-item").forEach((item) => {
    item.addEventListener("click", () => showView(item.dataset.target));
  });

  $("#play-brief").addEventListener("click", () => {
    if (state.playback.isPlaying) {
      stopPlayback();
      return;
    }
    playSpeech();
  });

  $("#brief-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-play-item]");
    if (!button) return;
    const item = state.brief.items.find((entry) => entry.id === button.dataset.playItem);
    if (item) playSpeech(item);
  });

  $("#share-brief").addEventListener("click", async () => {
    const shareData = {
      title: state.brief?.title || "晨间科技",
      text: state.brief?.greeting || "每天几分钟，听完科技重点。",
      url: window.location.href
    };

    if (navigator.share) {
      await navigator.share(shareData).catch(() => {});
      return;
    }

    await navigator.clipboard.writeText(window.location.href);
    showToast("链接已复制");
  });

  $("#source-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const source = {
      id: `local-${Date.now()}`,
      enabled: true,
      cadence: "daily",
      note: "本地自定义来源",
      ...Object.fromEntries(form.entries())
    };

    if (staticMode) {
      state.sources = [source, ...state.sources];
      writeLocalJson("tech-flow:sources", state.sources);
      event.currentTarget.reset();
      renderSources();
      showToast("来源已保存到本机浏览器");
      return;
    }

    const result = await api(apiRoutes.sources, {
      method: "POST",
      body: JSON.stringify(source)
    });

    state.sources = result.sources || state.sources;
    event.currentTarget.reset();
    renderSources();
    showToast("来源已添加");
  });

  $("#source-list").addEventListener("change", async (event) => {
    const checkbox = event.target.closest("[data-source-id]");
    if (!checkbox) return;

    const source = state.sources.find((entry) => entry.id === checkbox.dataset.sourceId);
    if (!source) return;

    if (staticMode) {
      state.sources = state.sources.map((entry) => {
        if (entry.id === source.id) {
          return {
            ...entry,
            enabled: checkbox.checked
          };
        }

        return entry;
      });
      writeLocalJson("tech-flow:sources", state.sources);
      renderSources();
      return;
    }

    const result = await api(`api/sources/${encodeURIComponent(source.id)}`, {
      method: "PUT",
      body: JSON.stringify({
        ...source,
        enabled: checkbox.checked
      })
    });

    state.sources = result.sources || state.sources;
    renderSources();
  });

  $("#settings-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const settings = {
      briefTime: form.get("briefTime"),
      voice: form.get("voice"),
      maxItems: Number(form.get("maxItems")),
      dailyBudgetCents: Number(form.get("dailyBudgetCents")),
      includeCommunity: $("#include-community").checked,
      cacheAudio: $("#cache-audio").checked
    };

    if (staticMode) {
      state.settings = settings;
      writeLocalJson("tech-flow:settings", settings);
      renderSettings();
      showToast("设置已保存到本机浏览器");
      return;
    }

    state.settings = await api(apiRoutes.settings, {
      method: "PUT",
      body: JSON.stringify(settings)
    });
    renderSettings();
    showToast("设置已保存");
  });
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  try {
    await navigator.serviceWorker.register("sw.js");
  } catch (error) {
    console.warn("Service worker registration failed", error);
  }
}

bindEvents();
loadAll().catch((error) => {
  console.error(error);
  showToast("加载失败，请确认本地服务已启动");
});
registerServiceWorker();
