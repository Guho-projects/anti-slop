const CONFIG = {
  SUPABASE_URL: "https://liztgdlqdfsmrftpttlm.supabase.co",
  SUPABASE_ANON_KEY: "sb_publishable_58QQntYqLT5zPwMau5_4hQ_oDIDpYsy",
  CHROME_STORE_URL: "https://chromewebstore.google.com/detail/miolhmmlbdcimdcmmbokkkkccigkfgge",
  TELEGRAM_URL: "https://t.me/AntiSlopModBot",
  SUPPORT_EMAIL: "antislop.ext@gmail.com",
  TELEGRAM_USERNAME: "AntiSlopModBot",
  FALLBACK_STATS: { hiddenVideos: 12527, bannedChannels: 40, verifiedHumans: 27 }
};

(function () {
  "use strict";

  const LANG_KEY = "antislop-lang";
  const SUPPORTED = ["ru", "en"];
  const RU_LIKE = ["ru", "uk", "be", "kk"];
  const PAGE_SIZE = 1000;
  const MAX_PAGES = 30;
  const REQUEST_TIMEOUT_MS = 8000;
  const LINE_ROWS = 13;
  const LINE_MIN = 28;
  const LINE_MAX = 120;
  const GAP_MIN = 48;
  const GAP_MAX = 260;

  const root = document.documentElement;
  let currentLang = "en";
  let stats = null;

  function detectLang() {
    let saved = null;
    try {
      saved = localStorage.getItem(LANG_KEY);
    } catch (error) {
      saved = null;
    }
    if (SUPPORTED.includes(saved)) return saved;
    const browser = (navigator.languages && navigator.languages[0]) || navigator.language || "en";
    const base = String(browser).toLowerCase().split("-")[0];
    return RU_LIKE.includes(base) ? "ru" : "en";
  }

  function applyLang(lang, persist) {
    currentLang = SUPPORTED.includes(lang) ? lang : "en";
    root.setAttribute("lang", currentLang);
    root.setAttribute("data-ui-lang", currentLang);

    const title = root.getAttribute("data-title-" + currentLang);
    if (title) document.title = title;

    document.querySelectorAll("[data-set-lang]").forEach((button) => {
      const active = button.getAttribute("data-set-lang") === currentLang;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });

    document.querySelectorAll("[data-aria-" + currentLang + "]").forEach((node) => {
      node.setAttribute("aria-label", node.getAttribute("data-aria-" + currentLang));
    });

    document.querySelectorAll("[data-ph-" + currentLang + "]").forEach((node) => {
      node.setAttribute("placeholder", node.getAttribute("data-ph-" + currentLang));
    });

    loadShots();

    if (persist) {
      try {
        localStorage.setItem(LANG_KEY, currentLang);
      } catch (error) {
        currentLang = SUPPORTED.includes(lang) ? lang : "en";
      }
    }
    renderStats(false);
  }

  function applyLinks() {
    document.querySelectorAll('[data-link="store"]').forEach((link) => {
      link.setAttribute("href", CONFIG.CHROME_STORE_URL || "#install");
      if (/^https?:\/\//.test(CONFIG.CHROME_STORE_URL)) {
        link.setAttribute("target", "_blank");
        link.setAttribute("rel", "noopener");
      }
    });

    document.querySelectorAll('[data-link="telegram"]').forEach((link) => {
      link.setAttribute("href", CONFIG.TELEGRAM_URL);
    });

    document.querySelectorAll('[data-link="telegram-web"]').forEach((link) => {
      link.setAttribute("href", "https://web.telegram.org/k/#@" + CONFIG.TELEGRAM_USERNAME);
    });

    document.querySelectorAll("[data-tg-username]").forEach((node) => {
      node.textContent = "@" + CONFIG.TELEGRAM_USERNAME;
    });

    document.querySelectorAll('[data-link="email"]').forEach((link) => {
      link.setAttribute("href", "mailto:" + CONFIG.SUPPORT_EMAIL);
      if (!link.children.length) link.textContent = CONFIG.SUPPORT_EMAIL;
    });

    document.querySelectorAll("[data-email-text]").forEach((node) => {
      node.textContent = CONFIG.SUPPORT_EMAIL;
    });
  }

  const TOAST_TEXT = {
    email: { ru: "Почта скопирована: ", en: "Email copied: " },
    telegram: { ru: "Ник бота скопирован: ", en: "Bot username copied: " }
  };
  const TOAST_MS = 2500;
  let toastNode = null;
  let toastTimer = null;

  function showToast(text) {
    if (!toastNode) {
      toastNode = document.createElement("div");
      toastNode.className = "toast";
      toastNode.setAttribute("role", "status");
      toastNode.setAttribute("aria-live", "polite");
      document.body.appendChild(toastNode);
    }
    toastNode.textContent = text;
    toastNode.classList.remove("is-visible");
    void toastNode.offsetWidth;
    toastNode.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastNode.classList.remove("is-visible");
    }, TOAST_MS);
  }

  function copyFallback(text) {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (error) {
      ok = false;
    }
    area.remove();
    return ok;
  }

  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text).then(() => true, () => copyFallback(text));
    }
    return Promise.resolve(copyFallback(text));
  }

  function copyWithToast(text, kind) {
    copyText(text).then((ok) => {
      if (ok) showToast(TOAST_TEXT[kind][currentLang] + text);
    });
  }

  function initCopyLinks() {
    document.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (!target) return;
      const mail = target.closest('a[href^="mailto:"]');
      if (mail) {
        copyWithToast(CONFIG.SUPPORT_EMAIL, "email");
        return;
      }
      const tg = target.closest("[data-copy-telegram]");
      if (tg) {
        event.preventDefault();
        copyWithToast("@" + CONFIG.TELEGRAM_USERNAME, "telegram");
      }
    });
  }

  function isConfigured() {
    const url = String(CONFIG.SUPABASE_URL || "");
    const key = String(CONFIG.SUPABASE_ANON_KEY || "");
    return /^https:\/\//.test(url) && key.length > 20 && !url.includes("YOUR_") && !key.includes("YOUR_");
  }

  function requestHeaders(extra) {
    const key = CONFIG.SUPABASE_ANON_KEY;
    const headers = Object.assign({ apikey: key, Accept: "application/json" }, extra || {});
    if (key.startsWith("eyJ")) headers.Authorization = "Bearer " + key;
    return headers;
  }

  async function getJson(path, extraHeaders) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const base = CONFIG.SUPABASE_URL.replace(/\/+$/, "");
      const response = await fetch(base + "/rest/v1/" + path, {
        headers: requestHeaders(extraHeaders),
        signal: controller.signal,
        cache: "no-store"
      });
      if (!response.ok) {
        const failure = new Error("HTTP " + response.status);
        failure.status = response.status;
        throw failure;
      }
      return { data: await response.json(), headers: response.headers };
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadChannels(select) {
    const rows = [];
    for (let page = 0; page < MAX_PAGES; page++) {
      const offset = page * PAGE_SIZE;
      const { data } = await getJson(
        "channels?select=" + select +
        "&status=in.(banned,verified)&order=channel_id.asc&limit=" + PAGE_SIZE + "&offset=" + offset
      );
      if (!Array.isArray(data) || !data.length) break;
      rows.push(...data);
      if (data.length < PAGE_SIZE) break;
    }
    return rows;
  }

  async function countHiddenVideos() {
    const { data, headers } = await getJson(
      "videos?select=video_id&is_hidden=eq.true&limit=1",
      { Prefer: "count=exact" }
    );
    const range = headers.get("content-range") || "";
    const total = Number(range.split("/")[1]);
    if (Number.isFinite(total)) return total;
    return Array.isArray(data) ? data.length : 0;
  }

  async function fetchLiveStats() {
    let channels;
    try {
      channels = await loadChannels("status,video_count");
    } catch (error) {
      if (error.status !== 400) throw error;
      channels = await loadChannels("status");
    }

    let bannedChannels = 0;
    let verifiedHumans = 0;
    let bannedChannelVideos = 0;
    channels.forEach((row) => {
      if (row.status === "banned") {
        bannedChannels++;
        bannedChannelVideos += Number(row.video_count) > 0 ? Number(row.video_count) : 0;
      } else if (row.status === "verified") {
        verifiedHumans++;
      }
    });

    const hiddenVideos = bannedChannelVideos + (await countHiddenVideos());
    return { hiddenVideos, bannedChannels, verifiedHumans };
  }

  function formatNumber(value) {
    return Number(value || 0).toLocaleString(currentLang === "ru" ? "ru-RU" : "en-US");
  }

  function renderStats(animate) {
    if (!stats) return;
    const nodes = document.querySelectorAll("[data-stat]");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    nodes.forEach((node) => {
      const target = Number(stats[node.getAttribute("data-stat")]) || 0;
      if (!animate || reduceMotion) {
        node.textContent = formatNumber(target);
        return;
      }
      const duration = 1400;
      let startTime = null;
      node.textContent = formatNumber(0);
      const step = (now) => {
        if (startTime === null) startTime = now;
        const progress = Math.max(0, Math.min(1, (now - startTime) / duration));
        const eased = 1 - Math.pow(1 - progress, 3);
        const value = Math.max(0, Math.round(target * eased));
        node.textContent = formatNumber(progress >= 1 ? target : value);
        if (progress < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  async function initStats() {
    if (!document.querySelector("[data-stats]")) return;
    let live = false;
    if (isConfigured()) {
      try {
        stats = await fetchLiveStats();
        live = true;
      } catch (error) {
        stats = null;
      }
    }
    if (!stats) stats = Object.assign({}, CONFIG.FALLBACK_STATS);

    const status = document.querySelector("[data-stats-status]");
    if (status) status.hidden = !live;
    renderStats(true);
  }

  function random(min, max) {
    return min + Math.random() * (max - min);
  }

  const COLOR_BAG = [].concat(Array(12).fill("gray"), Array(5).fill("red"), Array(3).fill("green"));
  let colorQueue = [];

  function nextColorKind() {
    if (!colorQueue.length) {
      colorQueue = COLOR_BAG.slice();
      for (let i = colorQueue.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const swap = colorQueue[i];
        colorQueue[i] = colorQueue[j];
        colorQueue[j] = swap;
      }
    }
    return colorQueue.pop();
  }

  function lineColor() {
    const kind = nextColorKind();
    if (kind === "red") return "rgba(239, 68, 68, " + random(0.22, 0.32).toFixed(3) + ")";
    if (kind === "green") return "rgba(34, 197, 94, " + random(0.16, 0.24).toFixed(3) + ")";
    return "rgba(255, 255, 255, " + random(0.08, 0.14).toFixed(3) + ")";
  }

  function buildLineSequence(minWidth) {
    const fragment = document.createDocumentFragment();
    let width = 0;
    while (width < minWidth) {
      const segment = document.createElement("span");
      const length = Math.round(random(LINE_MIN, LINE_MAX));
      const gap = Math.round(random(GAP_MIN, GAP_MAX));
      segment.className = "line-seg";
      segment.style.width = length + "px";
      segment.style.marginRight = gap + "px";
      segment.style.background = lineColor();
      fragment.appendChild(segment);
      width += length + gap;
    }
    return fragment;
  }

  function initLines() {
    if (document.querySelector(".bg-lines")) return;
    const container = document.createElement("div");
    container.className = "bg-lines";
    container.setAttribute("aria-hidden", "true");
    const span = Math.max(window.screen ? window.screen.width : 0, window.innerWidth, 1280) + 200;

    for (let index = 1; index <= LINE_ROWS; index++) {
      const row = document.createElement("div");
      row.className = "line-row" + (index % 2 === 0 ? " line-row--right" : "") + (index % 3 === 0 ? " line-row--thick" : "");
      const track = document.createElement("div");
      track.className = "line-track";
      track.style.animationDuration = Math.round(random(35, 65)) + "s";
      const sequence = buildLineSequence(span);
      const copy = sequence.cloneNode(true);
      track.appendChild(sequence);
      track.appendChild(copy);
      row.appendChild(track);
      container.appendChild(row);
    }
    document.body.insertBefore(container, document.body.firstChild);
  }

  function shotSources(base) {
    const other = currentLang === "ru" ? "en" : "ru";
    return [currentLang, other].map((lang) => "images/" + base + "-" + lang + ".png");
  }

  function probeImage(src) {
    return new Promise((resolve) => {
      const probe = new Image();
      probe.onload = () => resolve(probe.naturalWidth > 0 && probe.naturalHeight > 0
        ? { src: src, ratio: probe.naturalWidth / probe.naturalHeight }
        : null);
      probe.onerror = () => resolve(null);
      probe.src = src;
    });
  }

  async function loadShot(figure) {
    const base = figure.getAttribute("data-shot");
    const image = figure.querySelector(".shot__img");
    const placeholder = figure.querySelector(".shot__placeholder");
    const fileLabel = figure.querySelector(".shot__file");
    const sources = shotSources(base);
    const token = (Number(figure.dataset.token) || 0) + 1;
    figure.dataset.token = String(token);

    let found = null;
    for (const src of sources) {
      found = await probeImage(src);
      if (found) break;
    }
    if (String(token) !== figure.dataset.token) return;

    figure.classList.remove("is-loading");
    if (found) {
      figure.style.setProperty("--ar", found.ratio.toFixed(4));
      image.src = found.src;
      image.hidden = false;
      placeholder.hidden = true;
      figure.classList.add("is-ready");
      figure.classList.remove("is-missing");
    } else {
      figure.style.removeProperty("--ar");
      image.hidden = true;
      image.removeAttribute("src");
      fileLabel.textContent = sources[0];
      placeholder.hidden = false;
      figure.classList.add("is-missing");
      figure.classList.remove("is-ready");
    }
  }

  function loadShots() {
    document.querySelectorAll("[data-shot]").forEach((figure) => loadShot(figure));
  }

  let lastFocus = null;

  function lockScroll() {
    root.classList.add("is-locked");
  }

  function unlockScroll() {
    if (!document.querySelector(".modal:not([hidden])") && !document.querySelector(".lightbox:not([hidden])")) {
      root.classList.remove("is-locked");
    }
  }

  function openModal(id, trigger) {
    const modal = document.getElementById(id);
    if (!modal) return;
    lastFocus = trigger || document.activeElement;
    modal.hidden = false;
    modal.scrollTop = 0;
    lockScroll();
    const close = modal.querySelector("[data-close-modal]");
    if (close) close.focus();
  }

  function closeModal(modal) {
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    unlockScroll();
    if (lastFocus && typeof lastFocus.focus === "function") lastFocus.focus();
  }

  const lightboxState = { trigger: null };

  function openLightbox(src, trigger) {
    const lightbox = document.getElementById("lightbox");
    if (!lightbox || !src) return;
    lightbox.querySelector(".lightbox__img").src = src;
    lightbox.hidden = false;
    lightboxState.trigger = trigger;
    lockScroll();
    lightbox.querySelector("[data-close-lightbox]").focus();
  }

  function closeLightbox() {
    const lightbox = document.getElementById("lightbox");
    if (!lightbox || lightbox.hidden) return;
    lightbox.hidden = true;
    lightbox.querySelector(".lightbox__img").removeAttribute("src");
    unlockScroll();
    if (lightboxState.trigger) lightboxState.trigger.focus();
  }

  function initOverlays() {
    document.querySelectorAll("[data-open-modal]").forEach((button) => {
      button.addEventListener("click", () => openModal(button.getAttribute("data-open-modal"), button));
    });

    document.querySelectorAll(".modal").forEach((modal) => {
      modal.addEventListener("click", (event) => {
        if (event.target === modal || event.target.closest("[data-close-modal]")) closeModal(modal);
      });
    });

    document.querySelectorAll(".shot__open").forEach((button) => {
      button.addEventListener("click", () => {
        const figure = button.closest(".shot");
        const image = figure.querySelector(".shot__img");
        if (figure.classList.contains("is-ready") && image.src) openLightbox(image.src, button);
      });
    });

    const lightbox = document.getElementById("lightbox");
    if (lightbox) {
      lightbox.addEventListener("click", (event) => {
        if (!event.target.classList.contains("lightbox__img")) closeLightbox();
      });
    }

    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      const openLightboxNode = document.querySelector(".lightbox:not([hidden])");
      if (openLightboxNode) {
        closeLightbox();
        return;
      }
      const openModalNode = document.querySelector(".modal:not([hidden])");
      if (openModalNode) closeModal(openModalNode);
    });
  }

  function makeChip(text) {
    const chip = document.createElement("li");
    chip.className = "pp-chip";
    const label = document.createElement("span");
    label.textContent = text;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "pp-chip__del";
    remove.textContent = "×";
    remove.setAttribute("data-aria-ru", "Удалить");
    remove.setAttribute("data-aria-en", "Remove");
    remove.setAttribute("aria-label", currentLang === "ru" ? "Удалить" : "Remove");
    chip.appendChild(label);
    chip.appendChild(remove);
    return chip;
  }

  function updateListCounts(container) {
    ["black", "white"].forEach((name) => {
      const list = container.querySelector('[data-list="' + name + '"]');
      const total = list ? list.querySelectorAll("[data-list-item]").length : 0;
      container.querySelectorAll('[data-count="' + name + '"]').forEach((node) => {
        node.textContent = String(total);
      });
    });
  }

  function initDemos() {
    document.querySelectorAll("[data-kw-form]").forEach((form) => {
      const input = form.querySelector("input");
      const list = form.parentElement.querySelector("[data-kw-list]");
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        const existing = Array.from(list.querySelectorAll(".pp-chip > span")).map((node) => node.innerText.trim().toLowerCase());
        input.value.split(",").map((word) => word.trim().toLowerCase()).filter(Boolean).forEach((word) => {
          if (word.length > 40 || existing.includes(word) || list.children.length >= 12) return;
          existing.push(word);
          list.appendChild(makeChip(word));
        });
        input.value = "";
      });
      list.addEventListener("click", (event) => {
        const remove = event.target.closest(".pp-chip__del");
        if (remove) remove.closest(".pp-chip").remove();
      });
    });

    document.querySelectorAll("[data-lists]").forEach((container) => {
      container.addEventListener("click", (event) => {
        const remove = event.target.closest(".pp-list__del");
        if (!remove) return;
        remove.closest("[data-list-item]").remove();
        updateListCounts(container);
      });
    });
  }

  function initHeader() {
    const header = document.querySelector(".site-header");
    if (!header) return;
    const update = () => header.classList.toggle("is-scrolled", window.scrollY > 8);
    update();
    window.addEventListener("scroll", update, { passive: true });
  }

  function initLangSwitch() {
    document.querySelectorAll("[data-set-lang]").forEach((button) => {
      button.addEventListener("click", () => applyLang(button.getAttribute("data-set-lang"), true));
    });
  }

  function init() {
    initLines();
    applyLang(detectLang(), false);
    initLangSwitch();
    applyLinks();
    initCopyLinks();
    initOverlays();
    initDemos();
    initHeader();
    initStats();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
