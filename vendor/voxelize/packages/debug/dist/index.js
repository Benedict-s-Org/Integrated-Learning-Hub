"use strict";
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const applyStyles = (element, styles) => {
  if (!element) return;
  for (const key of Object.keys(styles)) {
    const value = styles[key];
    if (value === void 0) continue;
    const style = element.style;
    style[key] = value;
  }
};
const createElement = (tag, options = {}) => {
  const el = document.createElement(tag);
  if (options.className) el.className = options.className;
  if (options.id) el.id = options.id;
  if (options.text !== void 0) el.textContent = options.text;
  if (options.title) el.title = options.title;
  if (options.attrs) {
    for (const [k, v] of Object.entries(options.attrs)) {
      el.setAttribute(k, v);
    }
  }
  if (options.styles) applyStyles(el, options.styles);
  if (options.parent) options.parent.appendChild(el);
  return el;
};
const isInteractiveTarget = (target) => {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
};
class FrameSampler {
  constructor(options = {}) {
    this.frameTimes = [];
    this.sortScratch = [];
    this.lastFrameAt = null;
    this.lastPublishAt = 0;
    this.publishedFps = 0;
    this.publishedMedianFps = 0;
    this.publishedFrameMs = 0;
    this.publishedP95FrameMs = 0;
    this.publishedWorstFrameMs = 0;
    this.publishedDroppedFrames = 0;
    this.publishedRevision = 0;
    this.isResumingAfterPause = false;
    this.visibilityHandler = null;
    this.historySize = options.historySize ?? 80;
    this.publishIntervalMs = options.publishIntervalMs ?? 200;
    if (typeof document !== "undefined") {
      this.visibilityHandler = () => {
        if (document.visibilityState === "visible") this.noteRenderingResumed();
      };
      document.addEventListener("visibilitychange", this.visibilityHandler);
    }
  }
  // The one interval the sampler refuses, and it refuses it on a fact rather
  // than on the gap's size: rendering that stopped and restarted leaves dead
  // time nobody waited on. Judging that by duration instead would also swallow
  // a genuine multi-second stall, which is the reading that matters most.
  noteRenderingResumed() {
    this.isResumingAfterPause = true;
  }
  dispose() {
    if (!this.visibilityHandler) return;
    document.removeEventListener("visibilitychange", this.visibilityHandler);
    this.visibilityHandler = null;
  }
  update() {
    const now = performance.now();
    const previous = this.lastFrameAt;
    this.lastFrameAt = now;
    if (this.isResumingAfterPause) {
      this.isResumingAfterPause = false;
      return;
    }
    if (previous === null) return;
    const frameMs = now - previous;
    if (frameMs <= 0) return;
    this.frameTimes.push(frameMs);
    if (this.frameTimes.length > this.historySize) this.frameTimes.shift();
    if (now - this.lastPublishAt < this.publishIntervalMs) return;
    this.lastPublishAt = now;
    this.publish();
  }
  /** Frames delivered per second across the history window: the frames
   * counted against the time they took. A missed refresh lowers it, so it
   * cannot read a full 60 over a window that hitched. */
  get fps() {
    return this.publishedFps;
  }
  /** The rate the typical frame is running at. It ignores hitches by design,
   * which makes it the cadence missed refreshes are counted against and the
   * wrong number to show a person on its own. */
  get medianFps() {
    return this.publishedMedianFps;
  }
  /** The typical (median) frame time. */
  get frameMs() {
    return this.publishedFrameMs;
  }
  get p95FrameMs() {
    return this.publishedP95FrameMs;
  }
  get worstFrameMs() {
    return this.publishedWorstFrameMs;
  }
  /** Refreshes missed across the history window, counted against the cadence
   * the client is actually holding. One missed refresh in eighty moves `fps`
   * by a single frame; this is the reading that names it. */
  get droppedFrames() {
    return this.publishedDroppedFrames;
  }
  // Bumped once per publish so renderers can skip redrawing a stale graph.
  get revision() {
    return this.publishedRevision;
  }
  get frames() {
    return this.frameTimes;
  }
  publish() {
    const sorted = this.sortScratch;
    sorted.length = 0;
    let windowMs = 0;
    for (const ms of this.frameTimes) {
      sorted.push(ms);
      windowMs += ms;
    }
    sorted.sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    if (median <= 0) return;
    this.publishedFrameMs = Math.round(median * 10) / 10;
    this.publishedMedianFps = Math.round(1e3 / median);
    this.publishedFps = Math.round(this.frameTimes.length * 1e3 / windowMs);
    this.publishedP95FrameMs = Math.round(sorted[Math.floor((sorted.length - 1) * 0.95)] * 10) / 10;
    this.publishedWorstFrameMs = Math.round(sorted[sorted.length - 1] * 10) / 10;
    let dropped = 0;
    for (const ms of this.frameTimes) {
      const refreshes = Math.round(ms / median);
      if (refreshes > 1) dropped += refreshes - 1;
    }
    this.publishedDroppedFrames = dropped;
    this.publishedRevision += 1;
  }
}
class InputLagSampler {
  constructor(options = {}) {
    this.samples = [];
    this.sortScratch = [];
    this.pendingInputAt = null;
    this.lastSampleAt = 0;
    this.lastPublishAt = 0;
    this.publishedMedianMs = null;
    this.publishedP95Ms = null;
    this.historySize = options.historySize ?? 60;
    this.publishIntervalMs = options.publishIntervalMs ?? 200;
    this.stalenessMs = options.stalenessMs ?? 1e3;
    this.eventTypes = options.eventTypes ?? [
      "pointermove",
      "pointerdown",
      "keydown"
    ];
    this.listener = (event) => {
      if (this.pendingInputAt === null) this.pendingInputAt = event.timeStamp;
    };
    if (typeof window !== "undefined") {
      for (const type of this.eventTypes) {
        window.addEventListener(type, this.listener, {
          capture: true,
          passive: true
        });
      }
    }
  }
  sample() {
    const now = performance.now();
    if (this.pendingInputAt !== null) {
      this.samples.push(now - this.pendingInputAt);
      if (this.samples.length > this.historySize) this.samples.shift();
      this.pendingInputAt = null;
      this.lastSampleAt = now;
    }
    if (now - this.lastPublishAt < this.publishIntervalMs) return;
    this.lastPublishAt = now;
    if (this.samples.length === 0 || now - this.lastSampleAt > this.stalenessMs) {
      this.samples.length = 0;
      this.publishedMedianMs = null;
      this.publishedP95Ms = null;
      return;
    }
    const sorted = this.sortScratch;
    sorted.length = 0;
    for (const ms of this.samples) sorted.push(ms);
    sorted.sort((a, b) => a - b);
    this.publishedMedianMs = Math.round(sorted[sorted.length >> 1] * 10) / 10;
    this.publishedP95Ms = Math.round(sorted[Math.floor((sorted.length - 1) * 0.95)] * 10) / 10;
  }
  /** Null when the player has not moved or typed recently -- there is nothing
   * to measure, which is a different statement from "zero lag". */
  get medianMs() {
    return this.publishedMedianMs;
  }
  get p95Ms() {
    return this.publishedP95Ms;
  }
  dispose() {
    if (typeof window === "undefined") return;
    for (const type of this.eventTypes) {
      window.removeEventListener(type, this.listener, { capture: true });
    }
  }
}
const LEVELS = ["debug", "info", "warn", "error"];
const DEFAULT_FILTERS = {
  levels: { debug: true, info: true, warn: true, error: true }
};
class LogPane {
  constructor(options) {
    this.levelButtons = /* @__PURE__ */ new Map();
    this.rows = /* @__PURE__ */ new Map();
    this.unsubscribe = null;
    this.autoScroll = true;
    this.unreadCount = 0;
    this.logger = options.logger;
    this.storage = options.storage;
    this.filters = this.loadFilters();
    this.element = createElement("div", {
      className: "vxd-logs"
    });
    const header = createElement("div", {
      className: "vxd-logs-header",
      parent: this.element
    });
    this.headerTitle = createElement("span", {
      className: "vxd-logs-title",
      text: "Logs",
      parent: header
    });
    this.badgeElement = createElement("span", {
      className: "vxd-logs-badge",
      parent: header
    });
    const collapseButton = createElement("button", {
      className: "vxd-logs-collapse",
      attrs: { type: "button" },
      text: "−",
      parent: header
    });
    this.bodyElement = createElement("div", {
      className: "vxd-logs-body",
      parent: this.element
    });
    const toolbar = createElement("div", {
      className: "vxd-logs-toolbar",
      parent: this.bodyElement
    });
    for (const level of LEVELS) {
      const button = createElement("button", {
        className: `vxd-logs-level vxd-logs-level-${level}`,
        attrs: { type: "button" },
        text: level,
        parent: toolbar
      });
      button.addEventListener("click", () => {
        this.filters.levels[level] = !this.filters.levels[level];
        this.applyLevelButtonState(level);
        this.persistFilters();
        this.rerender();
      });
      this.levelButtons.set(level, button);
      this.applyLevelButtonState(level);
    }
    this.searchInput = createElement("input", {
      className: "vxd-logs-search",
      attrs: {
        type: "text",
        placeholder: "filter…",
        spellcheck: "false",
        autocomplete: "off"
      },
      parent: toolbar
    });
    this.searchInput.value = this.filters.search;
    this.searchInput.addEventListener("input", () => {
      this.filters.search = this.searchInput.value;
      this.persistFilters();
      this.rerender();
    });
    this.pauseButton = createElement("button", {
      className: "vxd-logs-action",
      attrs: { type: "button", title: "Pause logging" },
      text: "pause",
      parent: toolbar
    });
    this.pauseButton.addEventListener("click", () => {
      const next = !this.logger.isPaused();
      this.logger.setPaused(next);
      this.pauseButton.textContent = next ? "resume" : "pause";
      if (next) this.pauseButton.classList.add("vxd-logs-action-active");
      else this.pauseButton.classList.remove("vxd-logs-action-active");
    });
    this.clearButton = createElement("button", {
      className: "vxd-logs-action",
      attrs: { type: "button", title: "Clear log buffer" },
      text: "clear",
      parent: toolbar
    });
    this.clearButton.addEventListener("click", () => {
      this.logger.clear();
      this.listElement.innerHTML = "";
      this.rows.clear();
    });
    this.listElement = createElement("div", {
      className: "vxd-logs-list",
      parent: this.bodyElement
    });
    this.listElement.addEventListener("scroll", () => {
      const distanceFromBottom = this.listElement.scrollHeight - this.listElement.scrollTop - this.listElement.clientHeight;
      this.autoScroll = distanceFromBottom < 24;
    });
    const stored = this.storage.storage.get("ui.logs.collapsed");
    this.isCollapsed = typeof stored === "boolean" ? stored : true;
    this.applyCollapsed();
    collapseButton.addEventListener("click", () => {
      this.setCollapsed(!this.isCollapsed);
    });
    header.addEventListener("click", (event) => {
      if (event.target === collapseButton) return;
      if (event.target.closest(".vxd-logs-collapse")) return;
      this.setCollapsed(!this.isCollapsed);
    });
    for (const entry of this.logger.snapshot()) this.appendRow(entry);
    this.scrollToBottom();
    this.unsubscribe = this.logger.subscribe((entry) => {
      if (entry.id === -1 && entry.message === "__cleared__") {
        this.listElement.innerHTML = "";
        this.rows.clear();
        return;
      }
      this.appendRow(entry);
      if (this.autoScroll && !this.isCollapsed) this.scrollToBottom();
      if (this.isCollapsed && (entry.level === "warn" || entry.level === "error")) {
        this.unreadCount += 1;
        this.refreshBadge();
      }
    });
  }
  setCollapsed(collapsed) {
    if (this.isCollapsed === collapsed) return;
    this.isCollapsed = collapsed;
    this.applyCollapsed();
    this.storage.storage.set("ui.logs.collapsed", collapsed);
    if (!collapsed) {
      this.unreadCount = 0;
      this.refreshBadge();
      this.scrollToBottom();
    }
  }
  toggleCollapsed() {
    this.setCollapsed(!this.isCollapsed);
  }
  isOpen() {
    return !this.isCollapsed;
  }
  getUnreadCount() {
    return this.unreadCount;
  }
  setTitle(title) {
    this.headerTitle.textContent = title;
  }
  dispose() {
    var _a;
    (_a = this.unsubscribe) == null ? void 0 : _a.call(this);
    this.element.remove();
    this.rows.clear();
  }
  appendRow(entry) {
    if (!this.matchesFilters(entry)) return;
    const row = this.renderRow(entry);
    this.listElement.appendChild(row);
    this.rows.set(entry.id, row);
    this.trim();
  }
  renderRow(entry) {
    const row = createElement("div", {
      className: `vxd-log vxd-log-${entry.level}`,
      attrs: { "data-id": String(entry.id) }
    });
    createElement("span", {
      className: "vxd-log-time",
      text: formatTime(entry.at),
      parent: row
    });
    createElement("span", {
      className: `vxd-log-level vxd-log-level-${entry.level}`,
      text: entry.level,
      parent: row
    });
    if (entry.source) {
      createElement("span", {
        className: "vxd-log-source",
        text: entry.source,
        parent: row
      });
    }
    createElement("span", {
      className: "vxd-log-message",
      text: entry.message,
      parent: row
    });
    if (entry.data !== void 0) {
      const payload = formatPayload(entry.data);
      if (payload) {
        createElement("span", {
          className: "vxd-log-data",
          text: payload,
          parent: row
        });
      }
    }
    return row;
  }
  matchesFilters(entry) {
    if (!this.filters.levels[entry.level]) return false;
    if (!this.filters.search) return true;
    const needle = this.filters.search.toLowerCase();
    return entry.message.toLowerCase().includes(needle) || entry.source.toLowerCase().includes(needle);
  }
  rerender() {
    this.listElement.innerHTML = "";
    this.rows.clear();
    for (const entry of this.logger.snapshot()) this.appendRow(entry);
    if (this.autoScroll) this.scrollToBottom();
  }
  trim() {
    const max = 500;
    while (this.listElement.childNodes.length > max) {
      const first = this.listElement.firstChild;
      if (!first) break;
      this.listElement.removeChild(first);
    }
  }
  scrollToBottom() {
    this.listElement.scrollTop = this.listElement.scrollHeight;
  }
  applyLevelButtonState(level) {
    const button = this.levelButtons.get(level);
    if (!button) return;
    if (this.filters.levels[level]) button.classList.add("vxd-logs-level-on");
    else button.classList.remove("vxd-logs-level-on");
  }
  applyCollapsed() {
    if (this.isCollapsed) this.element.classList.add("vxd-logs-collapsed");
    else this.element.classList.remove("vxd-logs-collapsed");
  }
  refreshBadge() {
    if (this.unreadCount > 0) {
      this.badgeElement.textContent = String(this.unreadCount);
      this.badgeElement.classList.add("vxd-logs-badge-visible");
    } else {
      this.badgeElement.textContent = "";
      this.badgeElement.classList.remove("vxd-logs-badge-visible");
    }
  }
  loadFilters() {
    const stored = this.storage.storage.get("ui.logs.filters");
    if (stored && typeof stored === "object" && !Array.isArray(stored) && "levels" in stored) {
      const raw = stored;
      const levels = { ...DEFAULT_FILTERS.levels };
      if (raw.levels && typeof raw.levels === "object" && !Array.isArray(raw.levels)) {
        for (const level of LEVELS) {
          const value = raw.levels[level];
          if (typeof value === "boolean") levels[level] = value;
        }
      }
      const search = typeof raw.search === "string" ? raw.search : "";
      return { levels, search };
    }
    return { levels: { ...DEFAULT_FILTERS.levels }, search: "" };
  }
  persistFilters() {
    this.storage.storage.set("ui.logs.filters", {
      levels: this.filters.levels,
      search: this.filters.search
    });
  }
}
const formatTime = (at) => {
  const date = new Date(at);
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  const millis = String(date.getMilliseconds()).padStart(3, "0");
  return `${hours}:${minutes}:${seconds}.${millis}`;
};
const formatPayload = (data) => {
  if (data === void 0 || data === null) return "";
  if (typeof data === "string") return data;
  try {
    const text = JSON.stringify(data);
    if (!text || text === "{}") return "";
    if (text.length > 200) return `${text.slice(0, 197)}…`;
    return text;
  } catch {
    return "";
  }
};
class Logger {
  constructor(options = {}) {
    this.buffer = [];
    this.nextId = 1;
    this.listeners = /* @__PURE__ */ new Set();
    this.paused = false;
    this.debug = (message, data, source) => {
      this.push("debug", message, data, source);
    };
    this.info = (message, data, source) => {
      this.push("info", message, data, source);
    };
    this.warn = (message, data, source) => {
      this.push("warn", message, data, source);
    };
    this.error = (message, data, source) => {
      this.push("error", message, data, source);
    };
    this.clear = () => {
      this.buffer = [];
      for (const listener of this.listeners) {
        listener({
          id: -1,
          at: Date.now(),
          level: "info",
          source: "logger",
          message: "__cleared__"
        });
      }
    };
    this.maxEntries = options.maxEntries ?? 500;
    this.defaultSource = options.defaultSource ?? "app";
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  snapshot() {
    return this.buffer;
  }
  setMaxEntries(n) {
    this.maxEntries = Math.max(1, Math.floor(n));
    while (this.buffer.length > this.maxEntries) this.buffer.shift();
  }
  setPaused(value) {
    this.paused = value;
  }
  isPaused() {
    return this.paused;
  }
  push(level, message, data, source) {
    if (this.paused) return;
    const entry = {
      id: this.nextId++,
      at: Date.now(),
      level,
      source: source ?? this.defaultSource,
      message,
      data
    };
    this.buffer.push(entry);
    while (this.buffer.length > this.maxEntries) this.buffer.shift();
    for (const listener of this.listeners) listener(entry);
  }
}
const readPerformanceMemory = () => {
  if (typeof performance === "undefined") return null;
  const memory = performance.memory;
  if (!memory) return null;
  return {
    usedBytes: memory.usedJSHeapSize,
    totalBytes: memory.totalJSHeapSize,
    limitBytes: memory.jsHeapSizeLimit
  };
};
const measureUserAgentSpecificMemory = typeof performance !== "undefined" && typeof performance.measureUserAgentSpecificMemory === "function" ? async () => {
  const measure = performance.measureUserAgentSpecificMemory;
  if (!measure) return null;
  const result = await measure.call(performance);
  return {
    totalBytes: result.bytes,
    realms: result.breakdown.map((entry) => ({
      bytes: entry.bytes,
      isWorker: entry.attribution.some(
        (attribution) => attribution.scope === "DedicatedWorkerGlobalScope" || attribution.scope === "SharedWorkerGlobalScope" || attribution.scope === "ServiceWorkerGlobalScope"
      )
    }))
  };
} : null;
class MemorySampler {
  constructor(options = {}) {
    this.floors = [];
    this.currentBucketStartedAt = null;
    this.currentBucketFloor = Infinity;
    this.trendStartsAt = null;
    this.lastSampleAt = -Infinity;
    this.latest = null;
    this.isHeapAvailable = false;
    this.publishedGrowthBytesPerMinute = null;
    this.publishedRevision = 0;
    this.detailed = null;
    this.detailedMeasuredAt = null;
    this.isDetailedInFlight = false;
    this.isDetailedRefused = false;
    this.nextDetailedAt = 0;
    this.isDisposed = false;
    this.sampleIntervalMs = options.sampleIntervalMs ?? 500;
    this.bucketMs = options.bucketMs ?? 15e3;
    this.bucketCount = options.bucketCount ?? 20;
    this.minBucketsForTrend = options.minBucketsForTrend ?? 8;
    this.trendGraceMs = options.trendGraceMs ?? 6e4;
    this.detailedIntervalMs = options.detailedIntervalMs ?? 2e4;
    this.readHeap = options.readHeap ?? readPerformanceMemory;
    this.measureDetailed = options.measureDetailed ?? null;
  }
  update() {
    const now = performance.now();
    if (now - this.lastSampleAt < this.sampleIntervalMs) return;
    this.lastSampleAt = now;
    const reading = this.readHeap();
    this.isHeapAvailable = reading !== null;
    if (reading) {
      this.latest = reading;
      if (this.trendStartsAt === null) {
        this.trendStartsAt = now + this.trendGraceMs;
      }
      if (now >= this.trendStartsAt) this.recordFloor(reading.usedBytes, now);
    }
    this.maybeMeasureDetailed(now);
  }
  dispose() {
    this.isDisposed = true;
  }
  /** False where the browser exposes no heap counters at all. */
  get isAvailable() {
    return this.isHeapAvailable;
  }
  get usedBytes() {
    var _a;
    return ((_a = this.latest) == null ? void 0 : _a.usedBytes) ?? 0;
  }
  get totalBytes() {
    var _a;
    return ((_a = this.latest) == null ? void 0 : _a.totalBytes) ?? 0;
  }
  get limitBytes() {
    var _a;
    return ((_a = this.latest) == null ? void 0 : _a.limitBytes) ?? 0;
  }
  /** How close the heap is to the ceiling the engine will refuse to grow past,
   * 0..1. This, not the raw size, is what turns into frame drops: near the
   * limit every collection is a full one and they come faster and faster. */
  get pressure() {
    if (!this.latest || this.latest.limitBytes <= 0) return 0;
    return this.latest.usedBytes / this.latest.limitBytes;
  }
  /** The lowest reading in the window -- the best available estimate of the
   * live set once collection has had its say. */
  get floorBytes() {
    let floor = this.currentBucketFloor;
    for (const value of this.floors) if (value < floor) floor = value;
    return Number.isFinite(floor) ? floor : this.usedBytes;
  }
  /** Bytes per minute the floor is rising by, or null until enough buckets
   * have completed to tell a rise from a collection that has not happened
   * yet. Negative when the live set is shrinking. A one-off step -- a dense
   * build flown into, a join's fill-in -- reads as zero once it is a small part
   * of the window and the floors since have held. */
  get growthBytesPerMinute() {
    return this.publishedGrowthBytesPerMinute;
  }
  /** Per-bucket floors, oldest first. */
  get floorHistory() {
    return this.floors;
  }
  /** The floor of the bucket still filling, or null before its first sample
   * (and throughout the grace period). It can only fall until the bucket
   * closes and joins {@link floorHistory}. */
  get pendingFloorBytes() {
    return Number.isFinite(this.currentBucketFloor) ? this.currentBucketFloor : null;
  }
  /** How long the trend window currently covers, in milliseconds. */
  get trendSpanMs() {
    return this.floors.length * this.bucketMs;
  }
  /** The latest detailed measurement, when the browser offers one. */
  get detailedReading() {
    return this.detailed;
  }
  /** performance.now() of the latest detailed measurement. */
  get detailedMeasuredAtMs() {
    return this.detailedMeasuredAt;
  }
  /** Bumps whenever something a readout draws has changed: a bucket
   * closing, the pending floor falling, a detailed measurement landing. */
  get revision() {
    return this.publishedRevision;
  }
  recordFloor(usedBytes, now) {
    if (this.currentBucketStartedAt === null) {
      this.currentBucketStartedAt = now;
    }
    while (now - this.currentBucketStartedAt >= this.bucketMs) {
      if (Number.isFinite(this.currentBucketFloor)) {
        this.floors.push(this.currentBucketFloor);
        if (this.floors.length > this.bucketCount) this.floors.shift();
        this.publishTrend();
      }
      this.currentBucketStartedAt += this.bucketMs;
      this.currentBucketFloor = Infinity;
      if (now - this.currentBucketStartedAt >= this.bucketMs) {
        this.currentBucketStartedAt = now;
        break;
      }
    }
    if (usedBytes < this.currentBucketFloor) {
      this.currentBucketFloor = usedBytes;
      this.publishedRevision += 1;
    }
  }
  publishTrend() {
    const n = this.floors.length;
    if (n < this.minBucketsForTrend) {
      this.publishedGrowthBytesPerMinute = null;
      this.publishedRevision += 1;
      return;
    }
    const slopes = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        slopes.push((this.floors[j] - this.floors[i]) / (j - i));
      }
    }
    slopes.sort((a, b) => a - b);
    const middle = slopes.length >> 1;
    const bytesPerBucket = slopes.length % 2 === 1 ? slopes[middle] : (slopes[middle - 1] + slopes[middle]) / 2;
    this.publishedGrowthBytesPerMinute = bytesPerBucket * 6e4 / this.bucketMs;
    this.publishedRevision += 1;
  }
  maybeMeasureDetailed(now) {
    if (!this.measureDetailed || this.isDetailedInFlight) return;
    if (this.isDetailedRefused || now < this.nextDetailedAt) return;
    this.isDetailedInFlight = true;
    this.measureDetailed().then((reading) => {
      if (this.isDisposed) return;
      if (reading) {
        this.detailed = reading;
        this.detailedMeasuredAt = performance.now();
        this.publishedRevision += 1;
      }
    }).catch((error) => {
      if ((error == null ? void 0 : error.name) === "SecurityError") {
        this.isDetailedRefused = true;
      }
    }).finally(() => {
      this.isDetailedInFlight = false;
      this.nextDetailedAt = performance.now() + this.detailedIntervalMs;
    });
  }
}
const TONE_VARIABLES = {
  neutral: "--vxd-fg-value",
  ok: "--vxd-accent",
  warn: "--vxd-accent-warning",
  error: "--vxd-accent-error"
};
const TONE_FALLBACKS = {
  neutral: "#f5f5f5",
  ok: "#5fb86b",
  warn: "#d6a44e",
  error: "#d04a4a"
};
const resolveToneColors = (element) => {
  const computed = getComputedStyle(element);
  const colors = {};
  for (const tone of Object.keys(TONE_VARIABLES)) {
    const value = computed.getPropertyValue(TONE_VARIABLES[tone]).trim();
    colors[tone] = value || TONE_FALLBACKS[tone];
  }
  return colors;
};
const DEFAULT_FRAME_THRESHOLDS = {
  goodMs: 17,
  fairMs: 25,
  ceilingMs: 33
};
const frameTone = (ms, thresholds) => {
  if (ms <= thresholds.goodMs) return "ok";
  if (ms <= thresholds.fairMs) return "warn";
  return "error";
};
const drawFrameGraph = (canvas, frames, historySize, thresholds) => {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  if (frames.length === 0) return;
  const colors = resolveToneColors(canvas);
  const barWidth = width / historySize;
  for (let i = 0; i < frames.length; i++) {
    const ms = frames[i];
    const normalized = Math.min(ms / thresholds.ceilingMs, 1);
    const barHeight = Math.max(1, Math.round(normalized * height));
    context.fillStyle = colors[frameTone(ms, thresholds)];
    context.fillRect(
      Math.floor(i * barWidth),
      height - barHeight,
      Math.max(1, Math.ceil(barWidth) - 1),
      barHeight
    );
  }
};
const DIM_VARIABLE = "--vxd-fg-dim";
const DIM_FALLBACK = "rgba(255, 255, 255, 0.4)";
const PENDING_ALPHA = 0.45;
const drawTrendGraph = (canvas, series, options) => {
  const context = canvas.getContext("2d");
  if (!context) return;
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  const capacity = Math.max(options.capacity, series.length, 1);
  const barWidth = width / capacity;
  const slotWidth = Math.max(1, Math.ceil(barWidth) - 1);
  const dim = getComputedStyle(canvas).getPropertyValue(DIM_VARIABLE).trim() || DIM_FALLBACK;
  context.fillStyle = dim;
  for (let i = 0; i < capacity; i++) {
    context.fillRect(Math.floor(i * barWidth), height - 1, slotWidth, 1);
  }
  const pending = options.pending !== void 0 && options.pending !== null && Number.isFinite(options.pending) ? options.pending : null;
  if (series.length === 0 && pending === null) return;
  let low = Infinity;
  let high = -Infinity;
  for (const value of series) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  if (pending !== null) {
    if (pending < low) low = pending;
    if (pending > high) high = pending;
  }
  const minSpan = high * (options.minSpanRatio ?? 0);
  const span = Math.max(high - low, minSpan, Number.EPSILON);
  const base = high - low < minSpan ? (low + high) / 2 - minSpan / 2 : low;
  const colors = resolveToneColors(canvas);
  const color = colors[options.tone ?? "neutral"];
  const drawBar = (index, value) => {
    const normalized = Math.min(Math.max((value - base) / span, 0), 1);
    const barHeight = Math.max(2, Math.round(normalized * (height - 1)) + 1);
    context.fillRect(
      Math.floor(index * barWidth),
      height - barHeight,
      slotWidth,
      barHeight
    );
  };
  context.fillStyle = color;
  for (let i = 0; i < series.length; i++) drawBar(i, series[i]);
  if (pending !== null && series.length < capacity) {
    context.globalAlpha = PENDING_ALPHA;
    drawBar(series.length, pending);
    context.globalAlpha = 1;
  }
};
const TONE_CLASSES = {
  neutral: "vxd-tone-neutral",
  ok: "vxd-tone-ok",
  warn: "vxd-tone-warn",
  error: "vxd-tone-error"
};
const STATUS_BAR_HEIGHT_VARIABLE = "--vxd-statusbar-height";
class StatusBar {
  constructor(options) {
    this.items = /* @__PURE__ */ new Map();
    this.lastRefreshAt = 0;
    this.sampler = options.sampler;
    this.heightPx = options.heightPx ?? 22;
    this.refreshIntervalMs = options.refreshIntervalMs ?? 200;
    this.frameThresholds = options.frameThresholds ?? DEFAULT_FRAME_THRESHOLDS;
    this.element = createElement("div", {
      className: "vxd-statusbar"
    });
    this.leftElement = createElement("div", {
      className: "vxd-statusbar-side vxd-statusbar-side-left",
      parent: this.element
    });
    this.rightElement = createElement("div", {
      className: "vxd-statusbar-side vxd-statusbar-side-right",
      parent: this.element
    });
    document.documentElement.style.setProperty(
      STATUS_BAR_HEIGHT_VARIABLE,
      `${this.heightPx}px`
    );
  }
  item(options) {
    var _a, _b, _c, _d, _e, _f;
    if (this.items.has(options.id)) return this;
    const element = createElement("div", { className: "vxd-statusbar-item" });
    if (options.side === "right") this.rightElement.prepend(element);
    else this.leftElement.appendChild(element);
    let dotElement = null;
    let sparkCanvas = null;
    if (((_a = options.adornment) == null ? void 0 : _a.kind) === "dot") {
      dotElement = createElement("span", {
        className: "vxd-statusbar-dot",
        parent: element
      });
    } else if (((_b = options.adornment) == null ? void 0 : _b.kind) === "spark" || ((_c = options.adornment) == null ? void 0 : _c.kind) === "trend") {
      sparkCanvas = createElement("canvas", {
        className: "vxd-statusbar-spark",
        attrs: { width: "68", height: "22" },
        parent: element
      });
      if (options.adornment.kind === "trend") {
        const adornment = options.adornment;
        drawTrendGraph(sparkCanvas, adornment.series(), {
          capacity: adornment.capacity(),
          minSpanRatio: adornment.minSpanRatio,
          tone: (_d = adornment.tone) == null ? void 0 : _d.call(adornment),
          pending: ((_e = adornment.pending) == null ? void 0 : _e.call(adornment)) ?? null
        });
      }
    } else if (((_f = options.adornment) == null ? void 0 : _f.kind) === "glyph") {
      createElement("span", {
        className: "vxd-statusbar-glyph",
        text: options.adornment.glyph,
        parent: element
      });
    }
    if (options.label) {
      createElement("span", {
        className: "vxd-statusbar-label",
        text: options.label,
        parent: element
      });
    }
    const valueElement = createElement("span", {
      className: "vxd-statusbar-value",
      parent: element
    });
    if (options.valueWidthCh !== void 0) {
      valueElement.style.minWidth = `${options.valueWidthCh}ch`;
    }
    if (options.onClick) {
      element.classList.add("vxd-statusbar-item-clickable");
      element.addEventListener("click", options.onClick);
    }
    this.items.set(options.id, {
      options,
      element,
      valueElement,
      dotElement,
      sparkCanvas,
      lastText: null,
      lastTone: null,
      lastDotTone: null,
      lastTitle: "",
      lastSparkRevision: -1
    });
    return this;
  }
  remove(id) {
    const item = this.items.get(id);
    if (!item) return this;
    item.element.remove();
    this.items.delete(id);
    return this;
  }
  update() {
    const now = performance.now();
    if (now - this.lastRefreshAt < this.refreshIntervalMs) return;
    this.lastRefreshAt = now;
    for (const item of this.items.values()) this.refreshItem(item);
  }
  dispose() {
    for (const item of this.items.values()) item.element.remove();
    this.items.clear();
    document.documentElement.style.removeProperty(STATUS_BAR_HEIGHT_VARIABLE);
    this.element.remove();
  }
  refreshItem(item) {
    const read = this.readItem(item);
    const isVisible = Boolean(read.text) || Boolean(item.options.adornment);
    if (read.text !== item.lastText) {
      item.lastText = read.text;
      item.valueElement.textContent = read.text;
      item.element.style.display = isVisible ? "" : "none";
    }
    if (!isVisible) return;
    if (read.tone !== item.lastTone) {
      if (item.lastTone)
        item.element.classList.remove(TONE_CLASSES[item.lastTone]);
      item.element.classList.add(TONE_CLASSES[read.tone]);
      item.lastTone = read.tone;
    }
    if (read.title !== item.lastTitle) {
      item.lastTitle = read.title;
      if (read.title) item.element.title = read.title;
      else item.element.removeAttribute("title");
    }
    if (item.dotElement) this.refreshDot(item);
    if (item.sparkCanvas) this.refreshSpark(item);
  }
  readItem(item) {
    var _a, _b, _c, _d;
    try {
      return {
        text: item.options.get(),
        tone: ((_b = (_a = item.options).tone) == null ? void 0 : _b.call(_a)) ?? "neutral",
        title: ((_d = (_c = item.options).title) == null ? void 0 : _d.call(_c)) ?? ""
      };
    } catch (error) {
      return { text: "!", tone: "error", title: error.message };
    }
  }
  refreshDot(item) {
    const adornment = item.options.adornment;
    if (!item.dotElement || (adornment == null ? void 0 : adornment.kind) !== "dot") return;
    const tone = adornment.tone();
    if (tone === item.lastDotTone) return;
    if (item.lastDotTone) {
      item.dotElement.classList.remove(TONE_CLASSES[item.lastDotTone]);
    }
    item.dotElement.classList.add(TONE_CLASSES[tone]);
    item.lastDotTone = tone;
  }
  refreshSpark(item) {
    var _a, _b;
    if (!item.sparkCanvas) return;
    const adornment = item.options.adornment;
    if ((adornment == null ? void 0 : adornment.kind) === "trend") {
      const revision = adornment.revision();
      if (item.lastSparkRevision === revision) return;
      item.lastSparkRevision = revision;
      drawTrendGraph(item.sparkCanvas, adornment.series(), {
        capacity: adornment.capacity(),
        minSpanRatio: adornment.minSpanRatio,
        tone: (_a = adornment.tone) == null ? void 0 : _a.call(adornment),
        pending: ((_b = adornment.pending) == null ? void 0 : _b.call(adornment)) ?? null
      });
      return;
    }
    if (item.lastSparkRevision === this.sampler.revision) return;
    item.lastSparkRevision = this.sampler.revision;
    drawFrameGraph(
      item.sparkCanvas,
      this.sampler.frames,
      this.sampler.historySize,
      this.frameThresholds
    );
  }
}
class DebugStorage {
  constructor(options) {
    this.document = {};
    this.writeTimer = null;
    this.listeners = /* @__PURE__ */ new Set();
    this.flush = () => {
      if (this.writeTimer !== null) {
        clearTimeout(this.writeTimer);
        this.writeTimer = null;
      }
      this.write();
    };
    this.key = options.key;
    this.debounceMs = options.debounceMs ?? 150;
    this.isAvailable = this.checkAvailable();
    this.load(options.legacyKeys ?? []);
    if (this.isAvailable && typeof window !== "undefined") {
      window.addEventListener("beforeunload", this.flush);
    }
  }
  /** Writes what is pending and stops listening for the page to unload. A
   * storage that is dropped without this leaves its unload listener, and
   * itself, behind for the life of the page. */
  dispose() {
    this.flush();
    if (typeof window !== "undefined") {
      window.removeEventListener("beforeunload", this.flush);
    }
    this.listeners.clear();
  }
  get(path) {
    const segments = path.split(".");
    let current = this.document;
    for (const segment of segments) {
      if (current === null || typeof current !== "object" || Array.isArray(current)) {
        return void 0;
      }
      current = current[segment];
      if (current === void 0) return void 0;
    }
    return current;
  }
  getOr(path, fallback) {
    const value = this.get(path);
    return value === void 0 ? fallback : value;
  }
  set(path, value) {
    const segments = path.split(".");
    const last = segments.pop();
    if (!last) return;
    let container = this.document;
    for (const segment of segments) {
      const next = container[segment];
      if (next === void 0 || next === null || typeof next !== "object" || Array.isArray(next)) {
        container[segment] = {};
      }
      container = container[segment];
    }
    container[last] = value;
    this.scheduleWrite();
    this.notify();
  }
  delete(path) {
    const segments = path.split(".");
    const last = segments.pop();
    if (!last) return;
    let container = this.document;
    for (const segment of segments) {
      const next = container[segment];
      if (next === void 0 || next === null || typeof next !== "object" || Array.isArray(next)) {
        return;
      }
      container = next;
    }
    delete container[last];
    this.scheduleWrite();
    this.notify();
  }
  subscribe(listener) {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }
  snapshot() {
    return this.document;
  }
  scheduleWrite() {
    if (!this.isAvailable) return;
    if (this.writeTimer !== null) clearTimeout(this.writeTimer);
    this.writeTimer = setTimeout(() => {
      this.writeTimer = null;
      this.write();
    }, this.debounceMs);
  }
  write() {
    if (!this.isAvailable) return;
    try {
      window.localStorage.setItem(this.key, JSON.stringify(this.document));
    } catch {
      this.isAvailable = false;
    }
  }
  load(legacyKeys) {
    if (!this.isAvailable) return;
    let parsed = null;
    try {
      const raw = window.localStorage.getItem(this.key);
      if (raw) parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      this.document = parsed;
    }
    let migrated = false;
    for (const legacy of legacyKeys) {
      try {
        const raw = window.localStorage.getItem(legacy);
        if (!raw) continue;
        const value = JSON.parse(raw);
        if (value && typeof value === "object" && !Array.isArray(value)) {
          const base = this.document.settings ?? {};
          this.document.settings = { ...base, ...value };
          migrated = true;
        }
      } catch {
      }
    }
    if (migrated) this.write();
  }
  notify() {
    for (const listener of this.listeners) listener(this.document);
  }
  checkAvailable() {
    try {
      if (typeof window === "undefined" || !window.localStorage) return false;
      const probe = "__voxelize_debug_probe__";
      window.localStorage.setItem(probe, probe);
      window.localStorage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  }
}
const STATUS_BAR_INSET_VARIABLE = "--vxd-statusbar-inset";
class DebugUI {
  constructor(options = {}) {
    this.visiblePath = "ui.visible";
    this.hotkeyHandler = null;
    const namespace = options.namespace ?? "voxelize";
    const storageKey = `${namespace}.debug.v1`;
    this.storage = new DebugStorage({
      key: storageKey,
      legacyKeys: options.legacyStorageKeys ?? []
    });
    this.storageScope = { storage: this.storage, basePath: "settings" };
    this.logger = options.logger ?? new Logger({ maxEntries: 500 });
    this.sampler = new FrameSampler();
    this.inputLag = new InputLagSampler();
    this.memory = new MemorySampler(options.memory);
    this.parent = options.parent ?? document.body;
    const existing = document.getElementById(`${namespace}-debug-root`);
    if (existing) existing.remove();
    this.element = createElement("div", {
      className: "vxd-root",
      id: `${namespace}-debug-root`
    });
    const rightColumn = createElement("div", {
      className: "vxd-column vxd-column-right",
      parent: this.element
    });
    this.logs = new LogPane({
      logger: this.logger,
      storage: this.storageScope
    });
    if (options.showLogs !== false) rightColumn.appendChild(this.logs.element);
    this.statusBar = new StatusBar({
      sampler: this.sampler,
      heightPx: options.statusBarHeightPx
    });
    this.isStatusBarMounted = options.showStatusBar !== false;
    if (this.isStatusBarMounted) {
      this.element.appendChild(this.statusBar.element);
    }
    const storedVisible = this.storage.get(this.visiblePath);
    this.isVisible = typeof storedVisible === "boolean" ? storedVisible : options.visibleByDefault ?? false;
    this.applyVisibility();
    this.parent.appendChild(this.element);
    if (options.hotkey) this.bindHotkey(options.hotkey);
  }
  setVisible(visible) {
    if (this.isVisible === visible) return;
    this.isVisible = visible;
    this.applyVisibility();
    this.storage.set(this.visiblePath, visible);
  }
  toggleVisibility() {
    this.setVisible(!this.isVisible);
  }
  isShown() {
    return this.isVisible;
  }
  update() {
    this.sampler.update();
    this.inputLag.sample();
    this.memory.update();
    if (!this.isVisible) return;
    this.statusBar.update();
  }
  dispose() {
    if (this.hotkeyHandler) {
      window.removeEventListener("keydown", this.hotkeyHandler);
      this.hotkeyHandler = null;
    }
    this.sampler.dispose();
    this.inputLag.dispose();
    this.memory.dispose();
    this.publishStatusBarInset(false);
    this.logs.dispose();
    this.statusBar.dispose();
    this.storage.dispose();
    this.element.remove();
  }
  applyVisibility() {
    if (this.isVisible) this.element.classList.add("vxd-visible");
    else this.element.classList.remove("vxd-visible");
    this.publishStatusBarInset(this.isVisible);
  }
  publishStatusBarInset(visible) {
    const inset = visible && this.isStatusBarMounted ? `${this.statusBar.heightPx}px` : "0px";
    document.documentElement.style.setProperty(
      STATUS_BAR_INSET_VARIABLE,
      inset
    );
  }
  bindHotkey(hotkey) {
    this.hotkeyHandler = (event) => {
      if (event.code !== hotkey) return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (isInteractiveTarget(event.target)) return;
      this.toggleVisibility();
    };
    window.addEventListener("keydown", this.hotkeyHandler);
  }
}
class FpsMeter {
  constructor(options) {
    this.renderedRevision = -1;
    this.sampler = options.sampler;
    this.thresholds = options.thresholds ?? DEFAULT_FRAME_THRESHOLDS;
    this.element = createElement("div", { className: "vxd-fps" });
    const header = createElement("div", {
      className: "vxd-fps-header",
      parent: this.element
    });
    this.fpsLabel = createElement("span", {
      className: "vxd-fps-value",
      text: "-- fps",
      parent: header
    });
    this.msLabel = createElement("span", {
      className: "vxd-fps-ms",
      text: "-- ms",
      parent: header
    });
    this.canvas = createElement("canvas", {
      className: "vxd-fps-graph",
      attrs: {
        width: String(this.sampler.historySize * 2),
        height: "24"
      },
      parent: this.element
    });
  }
  update() {
    if (this.renderedRevision === this.sampler.revision) return;
    this.renderedRevision = this.sampler.revision;
    this.fpsLabel.textContent = `${this.sampler.fps} fps`;
    this.msLabel.textContent = `${this.sampler.frameMs.toFixed(1)} ms`;
    drawFrameGraph(
      this.canvas,
      this.sampler.frames,
      this.sampler.historySize,
      this.thresholds
    );
  }
  dispose() {
    this.element.remove();
  }
}
const defaultOptions = {
  stats: true,
  onByDefault: true,
  containerId: "voxelize-debug",
  dataClass: "debug-data",
  entriesClass: "debug-entries",
  lineClass: "debug-line",
  dataStyles: {},
  entriesStyles: {},
  lineStyles: {},
  newLineStyles: {},
  statsStyles: {},
  showVoxelize: true,
  asyncPeriod: 1e3
};
const defaultFormatter = (value) => {
  if (value === void 0 || value === null) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number") {
    if (Number.isInteger(value)) return String(value);
    return value.toFixed(2);
  }
  if (Array.isArray(value)) return value.join(", ");
  return String(value);
};
class LegacyDebug {
  constructor(domElement = document.body, options = {}) {
    this.visible = true;
    this.entries = [];
    this.registerDisplay = (title, object, attribute, formatter = defaultFormatter) => {
      const entry = this.makeEntry(title);
      let getter;
      if (typeof object === "function") {
        getter = object;
      } else if (object !== void 0 && object !== null && attribute !== void 0) {
        const target = object;
        const key = attribute;
        getter = () => target[key];
      } else if (object !== void 0 && object !== null) {
        getter = () => object;
      }
      entry.source = getter;
      entry.formatter = formatter;
      return this;
    };
    this.removeDisplay = (title) => {
      const index = this.entries.findIndex((entry) => entry.title === title);
      if (index < 0) return;
      const [removed] = this.entries.splice(index, 1);
      removed.element.remove();
    };
    this.displayTitle = (title) => {
      const line = this.makeLine(true);
      line.textContent = title;
      line.classList.add("debug-section-title");
      this.entriesWrapper.insertBefore(line, this.entriesWrapper.firstChild);
      return this;
    };
    this.displayNewline = () => {
      const line = this.makeLine(true);
      this.entriesWrapper.insertBefore(line, this.entriesWrapper.firstChild);
      return this;
    };
    this.toggle = (force = null) => {
      this.visible = force !== null ? force : !this.visible;
      const visibility = this.visible ? "visible" : "hidden";
      this.dataWrapper.style.visibility = visibility;
    };
    this.update = () => {
      var _a, _b;
      requestAnimationFrame(() => {
        for (const entry of this.entries) {
          if (!entry.source) continue;
          let value = "";
          try {
            value = entry.source();
          } catch (error) {
            value = `error: ${error.message}`;
          }
          const formatted = entry.formatter(value);
          if (entry.labelElement && entry.valueElement) {
            if (entry.valueElement.textContent !== formatted) {
              entry.valueElement.textContent = formatted;
            }
          } else {
            const wholeString = entry.title ? `${entry.title}: ${formatted}` : formatted;
            if (entry.element.textContent !== wholeString) {
              entry.element.textContent = wholeString;
            }
          }
          entry.lastText = formatted;
        }
      });
      (_a = this.sampler) == null ? void 0 : _a.update();
      (_b = this.stats) == null ? void 0 : _b.update();
    };
    this.dispose = () => {
      var _a;
      (_a = this.sampler) == null ? void 0 : _a.dispose();
      this.dataWrapper.remove();
      this.entries = [];
    };
    this.remove = () => {
      this.dispose();
    };
    this.options = {
      ...defaultOptions,
      ...options,
      dataStyles: { ...defaultOptions.dataStyles, ...options.dataStyles },
      entriesStyles: {
        ...defaultOptions.entriesStyles,
        ...options.entriesStyles
      },
      lineStyles: { ...defaultOptions.lineStyles, ...options.lineStyles },
      newLineStyles: {
        ...defaultOptions.newLineStyles,
        ...options.newLineStyles
      },
      statsStyles: { ...defaultOptions.statsStyles, ...options.statsStyles }
    };
    this.domElement = domElement;
    this.dataWrapper = createElement("div", {
      className: this.options.dataClass,
      id: this.options.containerId,
      styles: this.options.dataStyles
    });
    this.entriesWrapper = createElement("div", {
      className: this.options.entriesClass,
      styles: this.options.entriesStyles,
      parent: this.dataWrapper
    });
    if (this.options.stats) {
      this.sampler = new FrameSampler();
      this.stats = new FpsMeter({ sampler: this.sampler });
      applyStyles(this.stats.element, {
        marginTop: "6px",
        ...this.options.statsStyles ?? {}
      });
      this.dataWrapper.appendChild(this.stats.element);
    }
    if (this.options.showVoxelize) {
      this.displayTitle("Voxelize __VOXELIZE_VERSION__");
      this.displayNewline();
    }
    this.domElement.appendChild(this.dataWrapper);
    this.toggle(this.options.onByDefault);
  }
  makeEntry(title) {
    const line = this.makeLine(false);
    const labelElement = createElement("span", {
      className: "debug-label",
      text: `${title}: `,
      parent: line
    });
    const valueElement = createElement("span", {
      className: "debug-value",
      parent: line
    });
    const entry = {
      element: line,
      labelElement,
      valueElement,
      title,
      formatter: defaultFormatter,
      lastText: ""
    };
    this.entries.push(entry);
    this.entriesWrapper.insertBefore(line, this.entriesWrapper.firstChild);
    return entry;
  }
  makeLine(isNewline) {
    const line = createElement("p", {
      className: this.options.lineClass,
      styles: {
        ...isNewline ? { height: "10px", ...this.options.newLineStyles } : {},
        ...this.options.lineStyles
      }
    });
    return line;
  }
}
exports.DEFAULT_FRAME_THRESHOLDS = DEFAULT_FRAME_THRESHOLDS;
exports.Debug = LegacyDebug;
exports.DebugStorage = DebugStorage;
exports.DebugUI = DebugUI;
exports.FpsMeter = FpsMeter;
exports.FrameSampler = FrameSampler;
exports.InputLagSampler = InputLagSampler;
exports.LogPane = LogPane;
exports.Logger = Logger;
exports.MemorySampler = MemorySampler;
exports.STATUS_BAR_HEIGHT_VARIABLE = STATUS_BAR_HEIGHT_VARIABLE;
exports.STATUS_BAR_INSET_VARIABLE = STATUS_BAR_INSET_VARIABLE;
exports.StatusBar = StatusBar;
exports.drawFrameGraph = drawFrameGraph;
exports.drawTrendGraph = drawTrendGraph;
exports.frameTone = frameTone;
exports.measureUserAgentSpecificMemory = measureUserAgentSpecificMemory;
exports.readPerformanceMemory = readPerformanceMemory;
exports.resolveToneColors = resolveToneColors;
