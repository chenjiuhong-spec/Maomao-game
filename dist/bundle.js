(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __commonJS = (cb, mod) => function __require() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // ../tmp/pf-build-phaser-shim-IM0jql/phaser-global-shim.cjs
  var require_phaser_global_shim = __commonJS({
    "../tmp/pf-build-phaser-shim-IM0jql/phaser-global-shim.cjs"(exports, module) {
      module.exports = globalThis.Phaser;
    }
  });

  // src/main.ts
  var import_phaser3 = __toESM(require_phaser_global_shim());

  // ../opt/pillowfort/web-kit/platform.ts
  var HOST_STORAGE_TIMEOUT_MS = 2e3;
  var timedOutStorages = /* @__PURE__ */ new WeakSet();
  function getPillowfort() {
    return globalThis.pillowfort;
  }
  function callHostStorage(storage, fn) {
    if (timedOutStorages.has(storage)) {
      return Promise.reject(new Error("Host storage timed out"));
    }
    return new Promise((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        timedOutStorages.add(storage);
        console.warn(
          "[web-kit] host storage timed out; falling back to localStorage for this session."
        );
        reject(new Error("Host storage timed out"));
      }, HOST_STORAGE_TIMEOUT_MS);
      Promise.resolve().then(fn).then(
        (value) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            resolve(value);
          }
        },
        (err) => {
          clearTimeout(timer);
          if (!settled) {
            settled = true;
            reject(err);
          }
        }
      );
    });
  }
  function readLocalStorage(key, defaultValue) {
    try {
      const raw = globalThis.localStorage?.getItem(key);
      if (raw === null || raw === void 0) return defaultValue;
      return JSON.parse(raw);
    } catch {
      return defaultValue;
    }
  }
  function writeLocalStorage(key, value) {
    try {
      if (value === void 0) {
        globalThis.localStorage?.removeItem(key);
        return;
      }
      const serialized = JSON.stringify(value);
      if (serialized !== void 0) {
        globalThis.localStorage?.setItem(key, serialized);
      }
    } catch {
    }
  }
  async function loadState(key, defaultValue) {
    const storage = getPillowfort()?.storage;
    if (storage?.get) {
      try {
        const value = await callHostStorage(
          storage,
          () => storage.get(key, defaultValue)
        );
        return value === null || value === void 0 ? defaultValue : value;
      } catch {
      }
    }
    return readLocalStorage(key, defaultValue);
  }
  async function saveState(key, value) {
    const storage = getPillowfort()?.storage;
    if (storage?.set) {
      try {
        return await callHostStorage(storage, () => storage.set(key, value));
      } catch {
      }
    }
    writeLocalStorage(key, value);
    return value;
  }
  function mirrorAutoSaveToLocalStorage(data, options) {
    if (data === void 0 || data === null) return;
    if (options.key) {
      writeLocalStorage(options.key, data);
    } else if (typeof data === "object" && !Array.isArray(data)) {
      for (const [k, v] of Object.entries(data)) {
        if (v !== void 0) writeLocalStorage(k, v);
      }
    }
  }
  async function persistAutoSaveResult(data, options) {
    if (data === void 0 || data === null) return;
    if (options.key) {
      await saveState(options.key, data);
    } else if (typeof data === "object" && !Array.isArray(data)) {
      await Promise.all(
        Object.entries(data).filter(([, v]) => v !== void 0).map(([k, v]) => saveState(k, v))
      );
    }
  }
  function registerAutoSave(callback, options = {}) {
    const storage = getPillowfort()?.storage;
    if (storage?.onAutoSave && !timedOutStorages.has(storage)) {
      return storage.onAutoSave(async (reason) => {
        const data = await callback(reason);
        if (timedOutStorages.has(storage)) {
          await persistAutoSaveResult(data, options);
          return void 0;
        }
        mirrorAutoSaveToLocalStorage(data, options);
        return data;
      }, options);
    }
    let disposed = false;
    const run = async (reason) => {
      if (disposed) return;
      try {
        const data = await callback(reason);
        await persistAutoSaveResult(data, options);
      } catch (error) {
        console.error("[web-kit] auto-save:", error);
      }
    };
    const abort = new AbortController();
    const listenerOpts = { signal: abort.signal };
    const doc = globalThis.document;
    const win = globalThis.window;
    doc?.addEventListener(
      "visibilitychange",
      () => {
        if (doc?.visibilityState === "hidden") void run("visibilitychange");
      },
      listenerOpts
    );
    win?.addEventListener("pagehide", () => void run("pagehide"), listenerOpts);
    const rawInterval = options.intervalMs ?? 1e4;
    let timer = null;
    if (Number.isFinite(rawInterval) && rawInterval > 0) {
      const clampedMs = Math.max(1e3, rawInterval);
      timer = setInterval(() => void run("interval"), clampedMs);
    }
    return () => {
      disposed = true;
      abort.abort();
      if (timer !== null) clearInterval(timer);
    };
  }

  // ../opt/pillowfort/web-kit/audio.ts
  function clamp01(v) {
    return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0;
  }
  async function readSavedMute(key) {
    const val = await loadState(key, null);
    return typeof val === "boolean" ? val : null;
  }
  function writeSavedMute(key, muted) {
    void saveState(key, muted);
  }
  function createAudio(options = {}) {
    let bgmVolume = clamp01(options.bgmVolume ?? 0.5);
    let sfxVolume = clamp01(options.sfxVolume ?? 0.8);
    let muted = Boolean(options.muted ?? false);
    const muteStorageKey = options.muteStorageKey;
    const defaultSfxMinGapMs = Math.max(0, options.defaultSfxMinGapMs ?? 40);
    const now = options.now ?? (() => performance.now());
    let ctx = null;
    let masterGain = null;
    let bgmGain = null;
    let sfxGain = null;
    let disposed = false;
    let muteExplicitlySet = false;
    const rawBytes = /* @__PURE__ */ new Map();
    const decoded = /* @__PURE__ */ new Map();
    const pendingLoads = /* @__PURE__ */ new Map();
    const registeredKeys = /* @__PURE__ */ new Set();
    const pendingDecodes = /* @__PURE__ */ new Map();
    const lastSfxAt = /* @__PURE__ */ new Map();
    let currentBgm = null;
    let pendingBgm = null;
    let loadingBgmKey = null;
    let bgmGeneration = 0;
    if (muteStorageKey) {
      void readSavedMute(muteStorageKey).then((saved) => {
        if (!disposed && !muteExplicitlySet && saved !== null) {
          muted = saved;
          syncGains();
        }
      });
    }
    function syncGains() {
      if (masterGain) masterGain.gain.value = muted ? 0 : 1;
      if (bgmGain) bgmGain.gain.value = bgmVolume;
      if (sfxGain) sfxGain.gain.value = sfxVolume;
    }
    function ensureContext() {
      if (disposed) return null;
      if (ctx) return ctx;
      const ctor = options.createContext ?? (() => {
        const AudioCtx = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!AudioCtx) throw new Error("AudioContext unavailable");
        return new AudioCtx();
      });
      try {
        ctx = ctor();
        masterGain = ctx.createGain();
        bgmGain = ctx.createGain();
        sfxGain = ctx.createGain();
        bgmGain.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(ctx.destination);
        syncGains();
        return ctx;
      } catch {
        ctx = null;
        return null;
      }
    }
    async function fetchBytes(url) {
      try {
        const res = await fetch(String(url));
        if (!res.ok) return null;
        return await res.arrayBuffer();
      } catch {
        return null;
      }
    }
    async function resolveBuffer(keyOrUrl) {
      if (disposed) return null;
      const cached = decoded.get(keyOrUrl);
      if (cached) return cached;
      const inflight = pendingDecodes.get(keyOrUrl);
      if (inflight) return inflight;
      const task = (async () => {
        try {
          const pendingLoad = pendingLoads.get(keyOrUrl);
          if (pendingLoad) {
            await pendingLoad;
            if (disposed) return null;
            const afterLoad = decoded.get(keyOrUrl);
            if (afterLoad) return afterLoad;
          }
          const audioCtx = ensureContext();
          if (!audioCtx) return null;
          let bytes = rawBytes.get(keyOrUrl);
          if (!bytes) {
            if (registeredKeys.has(keyOrUrl)) return null;
            const fetched = await fetchBytes(keyOrUrl);
            if (!fetched || disposed) return null;
            bytes = fetched;
          }
          const buf = await audioCtx.decodeAudioData(bytes.slice(0));
          if (disposed) return null;
          rawBytes.delete(keyOrUrl);
          decoded.set(keyOrUrl, buf);
          return buf;
        } catch {
          rawBytes.delete(keyOrUrl);
          return null;
        } finally {
          pendingDecodes.delete(keyOrUrl);
        }
      })();
      pendingDecodes.set(keyOrUrl, task);
      return task;
    }
    function stopBgm(fadeMs = 0) {
      bgmGeneration++;
      pendingBgm = null;
      loadingBgmKey = null;
      if (!currentBgm) return;
      const active = currentBgm;
      currentBgm = null;
      try {
        if (fadeMs > 0 && ctx && active.gain.gain.linearRampToValueAtTime) {
          const t2 = ctx.currentTime;
          active.gain.gain.cancelScheduledValues?.(t2);
          active.gain.gain.setValueAtTime?.(active.gain.gain.value, t2);
          active.gain.gain.linearRampToValueAtTime(0, t2 + fadeMs / 1e3);
          active.source.stop(t2 + fadeMs / 1e3);
        } else {
          active.source.stop();
        }
      } catch {
      }
    }
    function startBgmNow(key, opts, gen) {
      loadingBgmKey = key;
      void resolveBuffer(key).then((buffer) => {
        if (gen === bgmGeneration && loadingBgmKey === key) {
          loadingBgmKey = null;
        }
        if (disposed || gen !== bgmGeneration || !buffer || !ctx || !bgmGain) {
          return;
        }
        if (ctx.state === "suspended") {
          pendingBgm = { key, opts };
          return;
        }
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const targetVol = clamp01(opts.volume ?? 1);
        source.buffer = buffer;
        source.loop = opts.loop ?? true;
        source.connect(gain);
        gain.connect(bgmGain);
        const fadeMs = Math.max(0, opts.fadeMs ?? 0);
        if (fadeMs > 0 && gain.gain.linearRampToValueAtTime) {
          const t2 = ctx.currentTime;
          gain.gain.setValueAtTime?.(0, t2);
          gain.gain.linearRampToValueAtTime(targetVol, t2 + fadeMs / 1e3);
        } else {
          gain.gain.value = targetVol;
        }
        source.onended = () => {
          if (currentBgm?.source === source) {
            currentBgm = null;
          }
        };
        source.start();
        currentBgm = { key, source, gain };
      });
    }
    function playBgm(keyOrUrl, opts = {}) {
      if (disposed) return;
      if (currentBgm?.key === keyOrUrl || loadingBgmKey === keyOrUrl) return;
      stopBgm(opts.fadeMs ?? 0);
      const gen = ++bgmGeneration;
      const audioCtx = ensureContext();
      if (!audioCtx || audioCtx.state === "suspended") {
        pendingBgm = { key: keyOrUrl, opts };
        return;
      }
      startBgmNow(keyOrUrl, opts, gen);
    }
    async function unlock() {
      if (disposed) return;
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      if (audioCtx.state === "suspended") {
        try {
          await audioCtx.resume();
        } catch {
          return;
        }
      }
      if (audioCtx.state === "running") {
        abort.abort();
        if (pendingBgm && !disposed) {
          const { key, opts } = pendingBgm;
          pendingBgm = null;
          startBgmNow(key, opts, bgmGeneration);
        }
      }
    }
    const abort = new AbortController();
    const win = globalThis.window;
    if (win?.addEventListener) {
      const onGesture = () => {
        void unlock();
      };
      win.addEventListener("pointerdown", onGesture, { signal: abort.signal });
      win.addEventListener("keydown", onGesture, { signal: abort.signal });
    }
    return {
      get context() {
        return ctx;
      },
      get bgmGain() {
        return bgmGain;
      },
      get sfxGain() {
        return sfxGain;
      },
      unlock,
      async load(tracks) {
        if (disposed) return { loaded: [], failed: Object.keys(tracks) };
        const loaded = [];
        const failed = [];
        await Promise.all(
          Object.entries(tracks).map(([key, url]) => {
            registeredKeys.add(key);
            const task = (async () => {
              const bytes = await fetchBytes(url);
              if (!bytes || disposed) {
                failed.push(key);
                return;
              }
              if (ctx) {
                try {
                  const buf = await ctx.decodeAudioData(bytes.slice(0));
                  if (disposed) {
                    failed.push(key);
                    return;
                  }
                  decoded.set(key, buf);
                  loaded.push(key);
                  return;
                } catch {
                  failed.push(key);
                  return;
                }
              }
              rawBytes.set(key, bytes);
              loaded.push(key);
            })();
            const tracked = task.finally(() => {
              if (pendingLoads.get(key) === tracked) {
                pendingLoads.delete(key);
              }
            });
            pendingLoads.set(key, tracked);
            return tracked;
          })
        );
        return { loaded, failed };
      },
      playBgm,
      stopBgm,
      playSfx(keyOrUrl, opts = {}) {
        if (disposed || muted) return;
        const audioCtx = ensureContext();
        if (!audioCtx || audioCtx.state === "suspended" || !sfxGain) return;
        const minGap = opts.minGapMs ?? defaultSfxMinGapMs;
        const t2 = now();
        const prev = lastSfxAt.get(keyOrUrl);
        if (minGap > 0 && prev !== void 0 && t2 - prev < minGap) return;
        lastSfxAt.set(keyOrUrl, t2);
        void resolveBuffer(keyOrUrl).then((buffer) => {
          if (disposed || muted || !buffer || !ctx || !sfxGain) return;
          const source = ctx.createBufferSource();
          const gain = ctx.createGain();
          source.buffer = buffer;
          const baseRate = opts.rate ?? 1;
          const jitter = opts.jitter ?? 0;
          if (source.playbackRate) {
            source.playbackRate.value = jitter > 0 ? Math.max(0.25, baseRate + (Math.random() * 2 - 1) * jitter) : baseRate;
          }
          gain.gain.value = clamp01(opts.volume ?? 1);
          source.connect(gain);
          gain.connect(sfxGain);
          source.start();
        });
      },
      setMuted(next) {
        muteExplicitlySet = true;
        muted = Boolean(next);
        syncGains();
        if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
      },
      toggleMute() {
        muteExplicitlySet = true;
        muted = !muted;
        syncGains();
        if (muteStorageKey) writeSavedMute(muteStorageKey, muted);
        return muted;
      },
      isMuted: () => muted,
      setBgmVolume(volume) {
        bgmVolume = clamp01(volume);
        syncGains();
      },
      setSfxVolume(volume) {
        sfxVolume = clamp01(volume);
        syncGains();
      },
      dispose() {
        disposed = true;
        stopBgm();
        abort.abort();
        const toClose = ctx;
        ctx = null;
        masterGain = null;
        bgmGain = null;
        sfxGain = null;
        void toClose?.close?.().catch(() => {
        });
      }
    };
  }

  // src/audio.ts
  var SFX_TRACKS = {
    bgm: "assets/audio/bgm_garden.mp3",
    flip: "assets/audio/sfx_flip.wav",
    match: "assets/audio/sfx_match.wav",
    golden: "assets/audio/sfx_golden.wav",
    bark: "assets/audio/sfx_bark.wav",
    miss: "assets/audio/sfx_miss.wav",
    decoy: "assets/audio/sfx_decoy.wav",
    swoop: "assets/audio/sfx_swoop.wav",
    win: "assets/audio/sfx_win.wav",
    click: "assets/audio/sfx_click.wav"
  };
  var GardenAudio = class {
    manager;
    loaded = false;
    loadingPromise = null;
    bgmStarted = false;
    constructor() {
      this.manager = createAudio({
        bgmVolume: 0.34,
        sfxVolume: 0.72,
        muteStorageKey: "shihtzu_garden_muted",
        defaultSfxMinGapMs: 55
      });
    }
    unlockAndStartBgm() {
      this.manager.unlock();
      if (!this.loaded && !this.loadingPromise) {
        this.loadingPromise = this.manager.load(SFX_TRACKS).then(() => {
          this.loaded = true;
          if (!this.bgmStarted) {
            this.bgmStarted = true;
            this.manager.playBgm("bgm", { loop: true, volume: 0.34, fadeMs: 900 });
          }
        }).catch(() => {
        });
      } else if (this.loaded && !this.bgmStarted) {
        this.bgmStarted = true;
        this.manager.playBgm("bgm", { loop: true, volume: 0.34, fadeMs: 600 });
      }
    }
    play(key, rate = 1) {
      if (!this.loaded) return;
      this.manager.playSfx(key, { rate, jitter: 0.04 });
    }
    toggleMute() {
      this.manager.unlock();
      const muted = this.manager.toggleMute();
      if (!muted && this.loaded && !this.bgmStarted) {
        this.bgmStarted = true;
        this.manager.playBgm("bgm", { loop: true, volume: 0.34, fadeMs: 400 });
      }
      return muted;
    }
    isMuted() {
      return this.manager.isMuted();
    }
  };

  // src/i18n.ts
  var LANG_STORAGE_KEY = "shihtzu_garden_lang_v1";
  function detectInitialLang() {
    try {
      const saved = window.localStorage?.getItem(LANG_STORAGE_KEY);
      if (saved === "zh" || saved === "en") {
        return saved;
      }
    } catch {
    }
    const candidates = [];
    if (typeof navigator !== "undefined") {
      if (Array.isArray(navigator.languages)) {
        candidates.push(...navigator.languages);
      }
      if (navigator.language) {
        candidates.push(navigator.language);
      }
    }
    const primary = (candidates[0] || "").toLowerCase();
    return primary.startsWith("en") ? "en" : "zh";
  }
  var currentLang = detectInitialLang();
  var listeners = /* @__PURE__ */ new Set();
  function getLang() {
    return currentLang;
  }
  function setLang(lang, persist = true) {
    if (lang !== "zh" && lang !== "en") return;
    if (persist) {
      try {
        window.localStorage?.setItem(LANG_STORAGE_KEY, lang);
      } catch {
      }
    }
    if (currentLang === lang) return;
    currentLang = lang;
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    document.title = t("gameTitle");
    for (const cb of listeners) {
      cb(lang);
    }
  }
  function toggleLang() {
    const next = currentLang === "zh" ? "en" : "zh";
    setLang(next, true);
    return next;
  }
  function onLangChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
  }
  var ZH = {
    gameTitle: "\u897F\u65BD\u72AC\u89E3\u8C1C\u82B1\u56ED",
    titleSubtitle: "\u548C\u5C0F\u897F\u65BD\u72AC\u300C\u9EBB\u85AF\u300D\u4E00\u8D77\u6F2B\u6B65\u9633\u5149\u5BA2\u5385\u3001\u82B1\u56ED\u4E0E\u82B1\u5E02\uFF0C\u5F00\u542F\u6E29\u99A8\u7684\u65E0\u5C3D\u8BB0\u5FC6\u55C5\u63A2\u4E4B\u65C5\u3002",
    bestStreak: "\u6700\u9AD8\u8FDE\u80DC",
    avgStepsLeft: "\u5E73\u5747\u4F59\u6B65",
    bestScore: "\u6700\u9AD8\u5206\u6570",
    playEndless: "\u5F00\u59CB\u65E0\u5C3D\u6A21\u5F0F",
    leaderboard: "\u{1F3C6} \u6392\u884C\u699C",
    howToPlay: "? \u73A9\u6CD5\u8BF4\u660E",
    hudRound: "\u5173\u5361",
    hudStepsLeft: "\u5269\u4F59\u6B65\u6570",
    hudScore: "\u5206\u6570",
    hudStreak: "\u8FDE\u80DC",
    btnRanks: "\u{1F3C6} \u6392\u884C",
    btnGuide: "? \u73A9\u6CD5",
    btnSound: "\u{1F50A} \u97F3\u6548",
    btnMuted: "\u{1F507} \u9759\u97F3",
    btnLangToggle: "\u4E2D/EN",
    btnLangAria: "\u5207\u6362\u4E2D\u82F1\u6587",
    btnReady: "\u8BB0\u597D\u4E86\uFF01\u5F00\u59CB\u55C5\u63A2",
    btnBark: "\u{1F43E} \u6C6A\u6C6A\uFF01",
    btnBarkUrgent: "\u{1F43E} \u6C6A\u6C6A\u8D76\u8D70\u5B83\uFF01",
    shortcutSpace: " (\u7A7A\u683C)",
    howToTitle: "\u73A9\u6CD5\u8BF4\u660E",
    howToSubtitle: "\u8F7B\u677E\u62A4\u8111\u7684\u6BCF\u65E5\u8BB0\u5FC6\u4E0E\u89C2\u5BDF\u529B\u5C0F\u7EC3\u4E60",
    howToStep1Title: "1. \u5148\u770B\u518D\u8BB0\uFF1A",
    howToStep1Body: "\u6BCF\u5173\u5F00\u59CB\u90FD\u4F1A\u77ED\u6682\u5C55\u793A\u9690\u85CF\u7684\u73A9\u5177\u3001\u96F6\u98DF\u3001\u82B1\u6735\u6216\u6570\u5B57\u6C14\u5473\u8DB3\u8FF9\uFF0C\u968F\u540E\u7FFB\u9762\u9690\u85CF\u3002",
    howToStep2Title: "2. \u70B9\u51FB\u55C5\u63A2\uFF1A",
    howToStep2Body: "\u70B9\u51FB\u4EFB\u610F\u5361\u7247\u8BA9\u9EBB\u85AF\u5C0F\u8DD1\u8FC7\u53BB\u7FFB\u5F00\u5B83\uFF0C\u5728<strong>\u5269\u4F59\u6B65\u6570</strong>\u8017\u5C3D\u524D\u5B8C\u6210\u76EE\u6807\uFF01",
    howToStep3Title: "3. \u6C6A\u6C6A\u8D76\u8BBF\u5BA2\uFF1A",
    howToStep3Body: "\u8C03\u76AE\u7684\u5C0F\u9E1F\u6216\u8774\u8776\u6709\u65F6\u4F1A\u98DE\u6765\u9738\u5360\u5361\u7247\uFF0C\u70B9\u51FB<strong>\u6C6A\u6C6A\uFF01</strong>\uFF08\u6216\u6309<strong>\u7A7A\u683C\u952E</strong>\uFF09\u8BA9\u9EBB\u85AF\u5413\u8DD1\u5B83\u4EEC\uFF01",
    howToStep4Title: "4. \u65E0\u5C3D\u5C0F\u60CA\u559C\uFF1A",
    howToStep4Body: "\u7559\u610F<strong>\u9EC4\u91D1\u96F6\u98DF</strong>\uFF08+2\u6B65\u5E76\u52A0\u5206\uFF09\u3001<strong>\u7070\u5C18\u81ED\u889C\u5B50</strong>\uFF08\u591A\u62631\u6B65\uFF09\u4EE5\u53CA<strong>\u955C\u50CF\u53CD\u8F6C</strong>\u53D8\u5316\uFF01",
    btnCloseHowTo: "\u77E5\u9053\u4E86\uFF0C\u5F00\u59CB\u73A9\u5427\uFF01",
    rcPointsLabel: "\u672C\u5173\u5F97\u5206",
    rcStepsLabel: "\u5269\u4F59\u6B65\u6570",
    rcStreakLabel: "\u5F53\u524D\u8FDE\u80DC",
    rcTotalLabel: "\u7D2F\u8BA1\u603B\u5206",
    btnNextRound: "\u4E0B\u4E00\u5173 \u2192",
    goTitle: "\u8BE5\u60EC\u610F\u5C0F\u61A9\u4E00\u4E0B\u5566\uFF01",
    goScoreLabel: "\u6700\u7EC8\u5F97\u5206",
    goStreakLabel: "\u672C\u6B21\u8FDE\u80DC",
    goAvgStepsLabel: "\u5E73\u5747\u4F59\u6B65",
    goBestStreakLabel: "\u5386\u53F2\u6700\u9AD8\u8FDE\u80DC",
    btnPlayAgain: "\u518D\u6765\u4E00\u5C40",
    btnDailyLeaderboard: "\u{1F3C6} \u6BCF\u65E5\u6392\u884C\u699C",
    lbTitle: "\u6BCF\u65E5\u8FDE\u80DC\u6392\u884C\u699C",
    lbDefaultSubtitle: "\u6309\u8FDE\u7EED\u901A\u5173\u8BB0\u5F55\u4E0E\u5E73\u5747\u5269\u4F59\u6B65\u6570\u6392\u540D",
    lbYourNickname: "\u4F60\u7684\u6635\u79F0\uFF1A",
    lbSave: "\u4FDD\u5B58",
    lbColPlayer: "\u73A9\u5BB6",
    lbColStreak: "\u8FDE\u80DC",
    lbColAvgSteps: "\u5E73\u5747\u4F59\u6B65",
    lbColScore: "\u5206\u6570",
    btnBackToGarden: "\u8FD4\u56DE\u82B1\u56ED",
    defaultNickname: "\u82B1\u56ED\u597D\u53CB",
    youTag: "\uFF08\u4F60\uFF09",
    toastNicknameSaved: "\u6635\u79F0\u5DF2\u4FDD\u5B58\uFF01",
    toastFirstRound: "\u5148\u8BB0\u4F4F\u5361\u7247\u4F4D\u7F6E\uFF0C\u70B9\u51FB\u8BA9\u9EBB\u85AF\u53BB\u55C5\u63A2\u914D\u5BF9\uFF0C\u5C0F\u9E1F\u98DE\u6765\u65F6\u6309\u300C\u6C6A\u6C6A\uFF01\u300D\u8D76\u8D70\u5B83\uFF01",
    toastMirrorPeek: "\u955C\u50CF\u53CD\u8F6C\uFF01\u4ED4\u7EC6\u770B\u597D\u2014\u2014\u7FFB\u9762\u540E\u68CB\u76D8\u4F1A\u5DE6\u53F3\u955C\u50CF\uFF01",
    toastMirrorFlipped: "\u68CB\u76D8\u5DF2\u5DE6\u53F3\u955C\u50CF\u53CD\u8F6C\uFF01\u5F00\u59CB\u55C5\u63A2\u5427\uFF01",
    toastShoppingPeek: "\u5FEB\u8BB0\u4F4F\u9EBB\u85AF\u5FC3\u613F\u5355\u91CC\u7684\u5B9D\u8D1D\u85CF\u5728\u54EA\u91CC\uFF01",
    toastPairsPeek: "\u5FEB\u8BB0\u4F4F\u9690\u85CF\u7684\u73A9\u5177\u3001\u96F6\u98DF\u4E0E\u82B1\u6735\u4F4D\u7F6E\uFF01",
    toastGoodBark: "\u6C6A\u5F97\u6F02\u4EAE\uFF01\u5C0F\u8BBF\u5BA2\u628A\u5361\u7247\u653E\u4E0B\u98DE\u8D70\u5566\uFF01",
    toastDecoySock: "\u8E29\u5230\u7070\u5C18\u81ED\u889C\u5B50\u5566\uFF01\u9EBB\u85AF\u6253\u4E86\u4E2A\u55B7\u568F\uFF08\u591A\u62631\u6B65\uFF09\u3002",
    toastBreezeSwap: "\u4E00\u9635\u5FAE\u98CE\u62C2\u8FC7\uFF01\u4E24\u5F20\u5361\u7247\u6084\u6084\u4E92\u6362\u4E86\u4F4D\u7F6E\uFF01",
    toastBirdTrap: "\u4E00\u53EA\u5C0F\u9E1F\u843D\u5728\u5361\u7247\u4E0A\u5566\uFF01\u5FEB\u70B9\u300C\u6C6A\u6C6A\uFF01\u300D\u8D76\u8D70\u5B83\uFF01",
    toastButterflyTrap: "\u4E00\u53EA\u8774\u8776\u505C\u5728\u5361\u7247\u4E0A\u5566\uFF01\u5FEB\u70B9\u300C\u6C6A\u6C6A\uFF01\u300D\u8D76\u8D70\u5B83\uFF01",
    toastPetMochi: "\u9EBB\u85AF\u5F00\u5FC3\u5730\u6447\u8D77\u4E86\u5C0F\u5C3E\u5DF4\uFF01\u2665",
    floatWoof: "\u6C6A\u6C6A\uFF01",
    floatWoofBonus: "\u6C6A\u6C6A\uFF01+50",
    floatPressBark: "\u5FEB\u6309\u300C\u6C6A\u6C6A\uFF01\u300D\u8D76\u8D70\u5B83\uFF01",
    floatDecoy: "\u963F\u568F\uFF01-1 \u989D\u5916\u6B65\u6570",
    floatGolden: "\u9EC4\u91D1\u96F6\u98DF\uFF01+150 & +2\u6B65",
    floatNotOnList: "\u4E0D\u5728\u5FC3\u613F\u5355\u91CC\uFF01",
    praises: ["\u55C5\u89C9\u8D85\u8D5E\uFF01", "\u806A\u660E\u5C0F\u72D7\uFF01", "\u8D85\u5F3A\u8BB0\u5FC6\uFF01", "\u82B1\u56ED\u51A0\u519B\uFF01", "\u6E29\u99A8\u5927\u80DC\uFF01"],
    settings: {
      living_room: "\u6E29\u99A8\u5BA2\u5385",
      sunny_garden: "\u9633\u5149\u82B1\u56ED",
      flower_market: "\u6625\u65E5\u82B1\u5E02"
    },
    modes: {
      pairs: "\u6C14\u5473\u914D\u5BF9",
      trail: "\u6C14\u5473\u8DB3\u8FF9",
      shopping: "\u82B1\u56ED\u5FC3\u613F\u5355"
    },
    twists: {
      mirror: "\u955C\u50CF\u53CD\u8F6C",
      decoys: "\u5E72\u6270\u889C\u5B50",
      traps: "\u6363\u86CB\u8BBF\u5BA2",
      golden: "\u9EC4\u91D1\u96F6\u98DF",
      breeze: "\u5FAE\u98CE\u6362\u4F4D"
    },
    items: {
      item_bone: "\u9AA8\u5934\u997C\u5E72",
      item_ball: "\u7F51\u7403",
      item_duck: "\u5C0F\u9EC4\u9E2D",
      item_yarn: "\u6BDB\u7EBF\u7403",
      item_sunflower: "\u5411\u65E5\u8475",
      item_rose: "\u82B1\u56ED\u73AB\u7470",
      item_teacup: "\u788E\u82B1\u8336\u676F",
      item_golden_treat: "\u9EC4\u91D1\u96F6\u98DF",
      item_decoy: "\u7070\u5C18\u81ED\u889C\u5B50"
    }
  };
  var EN = {
    gameTitle: "Shih Tzu Puzzle Garden",
    titleSubtitle: "Explore sunlit rooms, gardens, and flower markets with Mochi in an endless brain-training memory adventure.",
    bestStreak: "Best Streak",
    avgStepsLeft: "Avg Steps Left",
    bestScore: "Best Score",
    playEndless: "Play Endless Mode",
    leaderboard: "\u{1F3C6} Leaderboard",
    howToPlay: "? How to Play",
    hudRound: "Round",
    hudStepsLeft: "Steps Left",
    hudScore: "Score",
    hudStreak: "Streak",
    btnRanks: "\u{1F3C6} Ranks",
    btnGuide: "? Guide",
    btnSound: "\u{1F50A} Sound",
    btnMuted: "\u{1F507} Muted",
    btnLangToggle: "\u4E2D\u6587/EN",
    btnLangAria: "Switch Language",
    btnReady: "Ready! Start Sniffing",
    btnBark: "\u{1F43E} Bark!",
    btnBarkUrgent: "\u{1F43E} Bark to Shoo!",
    shortcutSpace: " (Space)",
    howToTitle: "How to Play",
    howToSubtitle: "A gentle daily workout for memory & observation",
    howToStep1Title: "1. Peek & Remember:",
    howToStep1Body: "Each round briefly reveals the hidden toys, treats, flowers, or a numbered scent trail before flipping over.",
    howToStep2Title: "2. Tap to Sniff:",
    howToStep2Body: "Tap any tile to send Mochi over to flip it. Finish the puzzle before your <strong>Steps Left</strong> run out!",
    howToStep3Title: "3. Bark at Visitors:",
    howToStep3Body: "Playful birds and butterflies sometimes swoop in to guard a tile. Press <strong>Bark!</strong> (or <strong>Space</strong>) so Mochi scares them off and drops the tile!",
    howToStep4Title: "4. Endless Twists:",
    howToStep4Body: "Watch for <strong>Golden Treats</strong> (+2 steps &amp; bonus points), <strong>Decoy Socks</strong> (-1 extra step), and <strong>Mirror Twists</strong>!",
    btnCloseHowTo: "Got It, Let's Play!",
    rcPointsLabel: "Round Points",
    rcStepsLabel: "Steps Remaining",
    rcStreakLabel: "Win Streak",
    rcTotalLabel: "Total Score",
    btnNextRound: "Next Round \u2192",
    goTitle: "Time for a Cozy Nap!",
    goScoreLabel: "Final Score",
    goStreakLabel: "Run Streak",
    goAvgStepsLabel: "Avg Steps Left",
    goBestStreakLabel: "Best Streak",
    btnPlayAgain: "Play Again",
    btnDailyLeaderboard: "\u{1F3C6} Daily Leaderboard",
    lbTitle: "Daily Streak Leaderboard",
    lbDefaultSubtitle: "Ranked by consecutive win streak & avg. remaining steps",
    lbYourNickname: "Your Nickname:",
    lbSave: "Save",
    lbColPlayer: "Player",
    lbColStreak: "Streak",
    lbColAvgSteps: "Avg Steps",
    lbColScore: "Score",
    btnBackToGarden: "Back to Garden",
    defaultNickname: "GardenFriend",
    youTag: " (You)",
    toastNicknameSaved: "Nickname saved!",
    toastFirstRound: "Peek at the tiles, tap to sniff pairs, and press Bark! if a bird swoops in!",
    toastMirrorPeek: "Mirror Twist! Watch closely \u2014 the board will mirror!",
    toastMirrorFlipped: "Board mirrored left-to-right! Now start sniffing!",
    toastShoppingPeek: "Memorize where Mochi's wish-list items are hiding!",
    toastPairsPeek: "Peek and remember the hidden toys & treats!",
    toastGoodBark: "Good bark! Visitor dropped the tile!",
    toastDecoySock: "Dusty decoy sock! Mochi sneezed (-1 extra step).",
    toastBreezeSwap: "Gentle Breeze! Two tiles gracefully swapped places!",
    toastBirdTrap: "A cheerful songbird landed on a tile! Press Bark! to shoo it!",
    toastButterflyTrap: "A butterfly landed on a tile! Press Bark! to shoo it!",
    toastPetMochi: "Mochi wags happily! \u2665",
    floatWoof: "Woof!",
    floatWoofBonus: "Woof! +50",
    floatPressBark: "Press Bark! to shoo!",
    floatDecoy: "Achoo! -1 Extra Step",
    floatGolden: "Golden Treat! +150 & +2 Steps",
    floatNotOnList: "Not on list!",
    praises: ["Wonderful Nose!", "Clever Pup!", "Brilliant Memory!", "Garden Champion!", "Cozy Victory!"],
    settings: {
      living_room: "Living Room",
      sunny_garden: "Sunny Garden",
      flower_market: "Flower Market"
    },
    modes: {
      pairs: "Scent Pairs",
      trail: "Scent Trail",
      shopping: "Garden Wish List"
    },
    twists: {
      mirror: "Mirror Twist",
      decoys: "Decoy Socks",
      traps: "Swooping Visitors",
      golden: "Golden Treat",
      breeze: "Breeze Swap"
    },
    items: {
      item_bone: "Bone Biscuit",
      item_ball: "Tennis Ball",
      item_duck: "Rubber Duck",
      item_yarn: "Yarn Ball",
      item_sunflower: "Sunflower",
      item_rose: "Garden Rose",
      item_teacup: "Floral Teacup",
      item_golden_treat: "Golden Treat",
      item_decoy: "Dusty Sock"
    }
  };
  function getTable(lang = currentLang) {
    return lang === "zh" ? ZH : EN;
  }
  function t(key) {
    return getTable()[key];
  }
  function getSettingLabel(setting, lang = currentLang) {
    return getTable(lang).settings[setting];
  }
  function getModeLabel(mode, lang = currentLang) {
    return getTable(lang).modes[mode];
  }
  function getItemLabel(item, lang = currentLang) {
    return getTable(lang).items[item];
  }
  function getTwistLabel(twist, lang = currentLang) {
    return getTable(lang).twists[twist];
  }
  function getObjectiveText(mode, trailLength, lang = currentLang) {
    if (lang === "zh") {
      if (mode === "pairs") return "\u627E\u51FA\u6240\u6709\u9690\u85CF\u7684\u73A9\u5177\u3001\u96F6\u98DF\u4E0E\u82B1\u6735\u914D\u5BF9";
      if (mode === "trail") return `\u6309\u987A\u5E8F\u8FFD\u8E2A\u9EBB\u85AF\u7684\u6570\u5B57\u6C14\u5473\u8DB3\u8FF9 (1 \u5230 ${trailLength})`;
      return "\u6839\u636E\u4E0A\u65B9\u5FC3\u613F\u5355\u55C5\u51FA\u9EBB\u85AF\u60F3\u8981\u7684\u5B9D\u8D1D";
    }
    if (mode === "pairs") return "Match all hidden pairs of toys, treats & flowers";
    if (mode === "trail") return `Trace Mochi's numbered scent trail (1 to ${trailLength})`;
    return "Sniff out Mochi's wish-list items above";
  }
  function formatTrailPeekToast(trailLength, lang = currentLang) {
    return lang === "zh" ? `\u8BB0\u4F4F\u6570\u5B57\u6C14\u5473\u8DB3\u8FF9\u7684\u987A\u5E8F (1 \u5230 ${trailLength})\uFF01` : `Memorize the numbered scent trail (1 to ${trailLength})!`;
  }
  function formatMatchFloat(pts, lang = currentLang) {
    return lang === "zh" ? `\u914D\u5BF9\u6210\u529F\uFF01+${pts}` : `Match! +${pts}`;
  }
  function formatTrailHitFloat(idx, pts, lang = currentLang) {
    return lang === "zh" ? `\u8DB3\u8FF9 #${idx}\uFF01+${pts}` : `Trail #${idx}! +${pts}`;
  }
  function formatTrailNeedFloat(idx, lang = currentLang) {
    return lang === "zh" ? `\u9700\u8981\u8DB3\u8FF9 #${idx}` : `Need Trail #${idx}`;
  }
  function formatFoundItemFloat(itemKey, pts, lang = currentLang) {
    const label = getItemLabel(itemKey, lang);
    return lang === "zh" ? `\u627E\u5230${label}\uFF01+${pts}` : `Found ${label}! +${pts}`;
  }
  function formatRoundClearSubtitle(roundNumber, setting, lang = currentLang) {
    const settingLabel = getSettingLabel(setting, lang);
    return lang === "zh" ? `\u7B2C ${roundNumber} \u5173\uFF08${settingLabel}\uFF09\u901A\u5173\uFF01` : `Round ${roundNumber} (${settingLabel}) Complete`;
  }
  function formatStreakValue(streak, lang = currentLang) {
    return lang === "zh" ? `\u8FDE\u80DC ${streak} \u5173` : `${streak} in a row`;
  }
  function formatGameOverSubtitle(roundNumber, lang = currentLang) {
    return lang === "zh" ? `\u9EBB\u85AF\u5728\u7B2C ${roundNumber} \u5173\u8017\u5C3D\u4E86\u8010\u5FC3\u6B65\u6570\uFF0C\u5148\u4F11\u606F\u4E00\u4E0B\u5427\u3002` : `Mochi ran out of patience steps on Round ${roundNumber}.`;
  }
  function formatTodayLeaderboardSubtitle(lang = currentLang) {
    const now = /* @__PURE__ */ new Date();
    if (lang === "zh") {
      const y = now.getFullYear();
      const m = now.getMonth() + 1;
      const d = now.getDate();
      return `\u6BCF\u65E5\u4FF1\u4E50\u90E8 \u2022 ${y}\u5E74${m}\u6708${d}\u65E5 \u2022 \u6309\u8FDE\u80DC\u4E0E\u5E73\u5747\u4F59\u6B65\u6392\u540D`;
    }
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    return `Daily Club \u2022 ${months[now.getMonth()]} ${now.getDate()}, ${now.getFullYear()} \u2022 Ranked by Streak & Avg Steps Left`;
  }

  // src/scenes/GardenScene.ts
  var import_phaser2 = __toESM(require_phaser_global_shim());

  // src/mochiCompanion.ts
  var import_phaser = __toESM(require_phaser_global_shim());
  var MochiCompanion = class {
    scene;
    sprite;
    shadow;
    onPetCallback;
    // Position & sizing
    x = 140;
    groundY = 420;
    homeX = 140;
    homeY = 420;
    baseScale = 0.34;
    hopOffsetY = 0;
    // Board / viewport bounds for smart patrolling & zoomies
    viewportW = 1280;
    viewportH = 720;
    boardBounds = null;
    isTitleMode = true;
    // State machine
    state = "idle";
    stateTimeMs = 0;
    stateDurationMs = 0;
    totalTimeMs = 0;
    // Movement target
    startX = 140;
    startY = 420;
    targetX = 140;
    targetY = 420;
    moveDurationMs = 700;
    moveElapsedMs = 0;
    facingRight = true;
    afterMoveState = "idle";
    sniffFocusX = 0;
    // Idle timers
    patrolCooldownMs = 900;
    wagTimerMs = 600;
    dustCooldownMs = 0;
    sleepyCooldownMs = 0;
    // Zoomies waypoints
    zoomieWaypoints = [];
    zoomieIndex = 0;
    // Emotion flags
    isDecoyReaction = false;
    isBigHappy = false;
    constructor(scene, onPet) {
      this.scene = scene;
      this.onPetCallback = onPet;
      this.shadow = scene.add.ellipse(0, 0, 90, 26, 3942942, 0.22).setDepth(39);
      this.sprite = scene.add.sprite(0, 0, "shih_tzu", 0).setOrigin(0.5, 0.86).setDepth(42);
      this.sprite.setInteractive({ useHandCursor: true });
      this.sprite.on("pointerdown", (_ptr, _lx, _ly, ev) => {
        ev.stopPropagation();
        this.reactPetted();
        this.onPetCallback?.();
      });
    }
    getPosition() {
      return { x: Math.round(this.x), y: Math.round(this.groundY - this.hopOffsetY) };
    }
    setLayout(viewportW, viewportH, homeX, homeY, baseScale, boardBounds, isTitleMode) {
      const firstPlace = this.totalTimeMs === 0;
      this.viewportW = viewportW;
      this.viewportH = viewportH;
      this.homeX = homeX;
      this.homeY = homeY;
      this.baseScale = baseScale;
      this.boardBounds = boardBounds;
      this.isTitleMode = isTitleMode;
      if (firstPlace || this.state === "nap") {
        this.x = homeX;
        this.groundY = homeY;
        this.targetX = homeX;
        this.targetY = homeY;
      } else {
        const marginX = Math.max(46, 130 * baseScale);
        const marginTop = 100;
        const marginBot = 28;
        this.x = import_phaser.default.Math.Clamp(this.x, marginX, Math.max(marginX, viewportW - marginX));
        this.groundY = import_phaser.default.Math.Clamp(this.groundY, marginTop, Math.max(marginTop, viewportH - marginBot));
      }
      this.applyVisuals(1, 1, 0);
    }
    resetForRound() {
      this.state = "idle";
      this.stateTimeMs = 0;
      this.hopOffsetY = 0;
      this.patrolCooldownMs = 1500;
      this.facingRight = this.boardBounds ? this.x < this.boardBounds.x + this.boardBounds.width / 2 : true;
      const dist = import_phaser.default.Math.Distance.Between(this.x, this.groundY, this.homeX, this.homeY);
      if (dist > 60) {
        this.beginMove(this.homeX, this.homeY, "idle", 420);
      }
    }
    /**
     * When the player taps a tile, Mochi eagerly trots/hops right up beside it and sniffs!
     */
    onTileTapped(tileX, tileY, tileSize) {
      const spot = this.pickStandOffSpot(tileX, tileY, tileSize);
      this.sniffFocusX = tileX;
      this.beginMove(spot.x, spot.y, "sniffing", 360);
      this.state = "trot_to_tile";
      this.spawnPawDust(this.x, this.groundY);
    }
    /**
     * Match, trail step, golden treat, or petting!
     */
    reactHappy(isBig = false) {
      this.state = "happy";
      this.stateTimeMs = 0;
      this.stateDurationMs = isBig ? 1150 : 820;
      this.isBigHappy = isBig;
      this.patrolCooldownMs = 3400;
      this.spawnEmotionBurst("happy", isBig ? 6 : 4);
    }
    /**
     * Direct click/tap on Mochi!
     */
    reactPetted() {
      if (this.state === "zoomies") return;
      this.state = "happy";
      this.stateTimeMs = 0;
      this.stateDurationMs = 900;
      this.isBigHappy = true;
      this.patrolCooldownMs = 3e3;
      this.spawnEmotionBurst("pet", 5);
    }
    /**
     * Mismatch or Decoy Sock sneeze!
     */
    reactConfused(isDecoy) {
      this.state = "confused";
      this.stateTimeMs = 0;
      this.stateDurationMs = isDecoy ? 950 : 780;
      this.isDecoyReaction = isDecoy;
      this.patrolCooldownMs = 3200;
      if (isDecoy) {
        const recoilDir = this.facingRight ? -1 : 1;
        const marginX = Math.max(46, 120 * this.baseScale);
        this.x = import_phaser.default.Math.Clamp(this.x + recoilDir * 18, marginX, this.viewportW - marginX);
        this.spawnEmotionBurst("decoy", 4);
      } else {
        this.spawnEmotionBurst("miss", 2);
      }
    }
    /**
     * Brave bark with puff-up bounce & watercolor sound-wave rings!
     */
    reactBark(trapX, trapY) {
      if (trapX !== void 0 && trapY !== void 0) {
        this.facingRight = trapX >= this.x;
        const dx = trapX - this.x;
        const dy = trapY - this.groundY;
        const dist = Math.hypot(dx, dy) || 1;
        const lunge = Math.min(54, dist * 0.3);
        const marginX = Math.max(46, 120 * this.baseScale);
        this.x = import_phaser.default.Math.Clamp(this.x + dx / dist * lunge, marginX, this.viewportW - marginX);
        this.groundY = import_phaser.default.Math.Clamp(this.groundY + dy / dist * lunge * 0.6, 110, this.viewportH - 36);
      }
      this.state = "barking";
      this.stateTimeMs = 0;
      this.stateDurationMs = 700;
      this.patrolCooldownMs = 3200;
      const snoutX = this.x + (this.facingRight ? 26 : -26) * (this.baseScale / 0.34);
      const snoutY = this.groundY - 46 * (this.baseScale / 0.34);
      for (let i = 0; i < 2; i++) {
        const ring = this.scene.add.circle(snoutX, snoutY, 20, 14195501, 0).setDepth(45);
        ring.setStrokeStyle(4, 13132870, 0.85);
        this.scene.tweens.add({
          targets: ring,
          radius: 165 + i * 52,
          alpha: 0,
          delay: i * 90,
          duration: 450,
          ease: "Cubic.easeOut",
          onComplete: () => ring.destroy()
        });
      }
      this.spawnEmotionIcon("!", "#c86446", -10);
    }
    /**
     * Joyful victory zoomies around the perimeter of the board!
     */
    reactVictoryZoomies() {
      this.zoomieWaypoints = this.buildPerimeterWaypoints(true);
      if (this.zoomieWaypoints.length < 2) {
        this.reactHappy(true);
        return;
      }
      this.zoomieIndex = 0;
      this.state = "zoomies";
      this.stateTimeMs = 0;
      this.stateDurationMs = 4200;
      const first = this.zoomieWaypoints[0];
      this.startX = this.x;
      this.startY = this.groundY;
      this.targetX = first.x;
      this.targetY = first.y;
      this.moveElapsedMs = 0;
      this.moveDurationMs = 380;
      this.facingRight = this.targetX >= this.x;
      this.spawnEmotionBurst("happy", 6);
    }
    /**
     * Cozy sleepy nap on game over.
     */
    reactSleepy() {
      this.state = "nap";
      this.stateTimeMs = 0;
      this.hopOffsetY = 0;
      this.sleepyCooldownMs = 400;
    }
    update(dtMs) {
      this.totalTimeMs += dtMs;
      this.stateTimeMs += dtMs;
      if (this.dustCooldownMs > 0) this.dustCooldownMs -= dtMs;
      let scaleXMult = 1;
      let scaleYMult = 1;
      let angleDeg = 0;
      switch (this.state) {
        case "idle": {
          this.hopOffsetY = 0;
          const breath = Math.sin(this.totalTimeMs * 36e-4);
          scaleYMult = 1 + breath * 0.032;
          scaleXMult = 1 - breath * 0.018;
          const tiltCycle = Math.sin(this.totalTimeMs * 17e-4);
          if (Math.abs(tiltCycle) > 0.72) {
            angleDeg = Math.sign(tiltCycle) * (Math.abs(tiltCycle) - 0.72) * 24;
          }
          this.wagTimerMs += dtMs;
          if (this.wagTimerMs > 1800) {
            const wagPhase = (this.wagTimerMs - 1800) * 0.028;
            if (wagPhase < Math.PI * 4) {
              angleDeg += Math.sin(wagPhase) * 4.5;
              scaleXMult += Math.sin(wagPhase * 2) * 0.025;
            } else {
              this.wagTimerMs = 0;
            }
          }
          this.sprite.setFrame(0);
          this.patrolCooldownMs -= dtMs;
          if (this.patrolCooldownMs <= 0) {
            this.startRandomPatrol();
          }
          break;
        }
        case "patrol":
        case "trot_to_tile": {
          this.moveElapsedMs += dtMs;
          const t2 = Math.min(1, this.moveElapsedMs / Math.max(1, this.moveDurationMs));
          const eased = import_phaser.default.Math.Easing.Sine.InOut(t2);
          this.x = import_phaser.default.Math.Linear(this.startX, this.targetX, eased);
          this.groundY = import_phaser.default.Math.Linear(this.startY, this.targetY, eased);
          const steps = this.state === "trot_to_tile" ? 3 : Math.max(2, Math.round(this.moveDurationMs / 240));
          const gaitPhase = t2 * steps * Math.PI;
          this.hopOffsetY = Math.abs(Math.sin(gaitPhase)) * (this.state === "trot_to_tile" ? 16 : 12);
          const frameToggle = Math.floor(t2 * steps * 2) % 2 === 0;
          this.sprite.setFrame(frameToggle ? 2 : 3);
          const bounceStretch = Math.abs(Math.sin(gaitPhase));
          scaleYMult = 0.95 + bounceStretch * 0.1;
          scaleXMult = 1.05 - bounceStretch * 0.07;
          angleDeg = (this.facingRight ? 1 : -1) * Math.sin(gaitPhase) * 4;
          if (this.dustCooldownMs <= 0 && t2 < 0.9) {
            this.spawnPawDust(this.x, this.groundY);
            this.dustCooldownMs = this.state === "trot_to_tile" ? 110 : 170;
          }
          if (t2 >= 1) {
            this.hopOffsetY = 0;
            if (this.afterMoveState === "sniffing") {
              this.state = "sniffing";
              this.stateTimeMs = 0;
              this.stateDurationMs = 680;
              this.facingRight = this.sniffFocusX >= this.x;
              this.spawnScentPuffs();
            } else {
              this.state = "idle";
              this.stateTimeMs = 0;
              this.patrolCooldownMs = this.isTitleMode ? 2200 + Math.random() * 1800 : 3200 + Math.random() * 2200;
              const centerX = this.boardBounds ? this.boardBounds.x + this.boardBounds.width / 2 : this.viewportW / 2;
              this.facingRight = centerX >= this.x;
            }
          }
          break;
        }
        case "sniffing": {
          this.sprite.setFrame(1);
          const sniffOsc = Math.sin(this.stateTimeMs * 0.032);
          this.hopOffsetY = Math.max(0, sniffOsc * 4);
          scaleXMult = 1 + sniffOsc * 0.05;
          scaleYMult = 1 - sniffOsc * 0.04;
          angleDeg = (this.facingRight ? 1 : -1) * (3 + sniffOsc * 4);
          if (this.stateTimeMs >= this.stateDurationMs) {
            this.state = "idle";
            this.stateTimeMs = 0;
            this.hopOffsetY = 0;
            this.patrolCooldownMs = 3400 + Math.random() * 1800;
          }
          break;
        }
        case "happy": {
          const p = Math.min(1, this.stateTimeMs / Math.max(1, this.stateDurationMs));
          const hops = this.isBigHappy ? 3 : 2;
          const arc = Math.abs(Math.sin(p * hops * Math.PI));
          this.hopOffsetY = arc * (this.isBigHappy ? 30 : 22);
          this.sprite.setFrame(arc > 0.35 ? 3 : 2);
          if (this.isBigHappy && p > 0.25 && p < 0.72) {
            scaleXMult = Math.cos((p - 0.25) / 0.47 * Math.PI * 2);
            if (Math.abs(scaleXMult) < 0.18) scaleXMult = Math.sign(scaleXMult || 1) * 0.18;
          } else {
            scaleXMult = 1 - arc * 0.06;
          }
          scaleYMult = 0.94 + arc * 0.14;
          angleDeg = Math.sin(p * hops * Math.PI * 2) * 8;
          if (p >= 1) {
            this.state = "idle";
            this.stateTimeMs = 0;
            this.hopOffsetY = 0;
          }
          break;
        }
        case "confused": {
          const p = Math.min(1, this.stateTimeMs / Math.max(1, this.stateDurationMs));
          this.sprite.setFrame(this.isDecoyReaction && p < 0.35 ? 1 : 0);
          if (this.isDecoyReaction) {
            const shiver = Math.sin(p * Math.PI * 10) * (1 - p);
            angleDeg = shiver * 14;
            this.hopOffsetY = p < 0.25 ? Math.sin(p / 0.25 * Math.PI) * 14 : 0;
            scaleXMult = 1 + Math.abs(shiver) * 0.08;
            scaleYMult = 1 - Math.abs(shiver) * 0.06;
          } else {
            const tilt = Math.sin(p * Math.PI);
            angleDeg = (this.facingRight ? 1 : -1) * tilt * 14 + Math.sin(p * Math.PI * 6) * 3 * (1 - p);
            this.hopOffsetY = 0;
            scaleYMult = 1 - tilt * 0.03;
          }
          if (p >= 1) {
            this.state = "idle";
            this.stateTimeMs = 0;
            this.hopOffsetY = 0;
          }
          break;
        }
        case "barking": {
          const p = Math.min(1, this.stateTimeMs / Math.max(1, this.stateDurationMs));
          this.sprite.setFrame(2);
          const pop = Math.sin(Math.min(1, p * 2.2) * Math.PI);
          this.hopOffsetY = pop * 20;
          scaleXMult = 1 + pop * 0.16;
          scaleYMult = 1 + pop * 0.16;
          angleDeg = (this.facingRight ? -1 : 1) * pop * 7;
          if (p >= 1) {
            this.state = "idle";
            this.stateTimeMs = 0;
            this.hopOffsetY = 0;
          }
          break;
        }
        case "zoomies": {
          this.moveElapsedMs += dtMs;
          const segT = Math.min(1, this.moveElapsedMs / Math.max(1, this.moveDurationMs));
          const eased = import_phaser.default.Math.Easing.Sine.InOut(segT);
          this.x = import_phaser.default.Math.Linear(this.startX, this.targetX, eased);
          this.groundY = import_phaser.default.Math.Linear(this.startY, this.targetY, eased);
          const bounce = Math.abs(Math.sin(segT * Math.PI * 2));
          this.hopOffsetY = bounce * 22;
          this.sprite.setFrame(bounce > 0.45 ? 3 : 2);
          scaleYMult = 0.94 + bounce * 0.14;
          scaleXMult = 1.06 - bounce * 0.08;
          angleDeg = (this.facingRight ? 1 : -1) * Math.sin(segT * Math.PI * 2) * 9;
          if (this.dustCooldownMs <= 0) {
            this.spawnZoomieSparkle(this.x, this.groundY - 12);
            this.dustCooldownMs = 130;
          }
          if (segT >= 1) {
            this.zoomieIndex = (this.zoomieIndex + 1) % this.zoomieWaypoints.length;
            const nextPt = this.zoomieWaypoints[this.zoomieIndex];
            this.startX = this.x;
            this.startY = this.groundY;
            this.targetX = nextPt.x;
            this.targetY = nextPt.y;
            this.moveElapsedMs = 0;
            const segDist = import_phaser.default.Math.Distance.Between(this.startX, this.startY, this.targetX, this.targetY);
            this.moveDurationMs = import_phaser.default.Math.Clamp(segDist * 1.15, 280, 560);
            this.facingRight = this.targetX >= this.x;
          }
          if (this.stateTimeMs >= this.stateDurationMs) {
            this.state = "idle";
            this.stateTimeMs = 0;
            this.hopOffsetY = 0;
          }
          break;
        }
        case "nap": {
          this.sprite.setFrame(0);
          this.hopOffsetY = 0;
          const slowBreath = Math.sin(this.totalTimeMs * 22e-4);
          scaleYMult = 0.96 + slowBreath * 0.03;
          scaleXMult = 1.04 - slowBreath * 0.02;
          angleDeg = slowBreath * 2.5;
          this.sleepyCooldownMs -= dtMs;
          if (this.sleepyCooldownMs <= 0) {
            this.sleepyCooldownMs = 1150;
            this.spawnEmotionIcon(Math.random() > 0.5 ? "z" : "Z", "#6b5240", 8);
          }
          break;
        }
      }
      this.applyVisuals(scaleXMult, scaleYMult, angleDeg);
    }
    applyVisuals(scaleXMult, scaleYMult, angleDeg) {
      const frameIndex = Number(this.sprite.frame.name);
      this.sprite.setFlipX(frameIndex !== 0 && this.facingRight);
      this.sprite.setPosition(this.x, this.groundY - this.hopOffsetY);
      this.sprite.setScale(this.baseScale * scaleXMult, this.baseScale * scaleYMult);
      this.sprite.setAngle(angleDeg);
      const airRatio = import_phaser.default.Math.Clamp(1 - this.hopOffsetY / 75, 0.55, 1);
      this.shadow.setPosition(this.x, this.groundY - 5).setDisplaySize(220 * this.baseScale * airRatio, 54 * this.baseScale * airRatio).setAlpha(0.22 * airRatio);
    }
    beginMove(tx, ty, nextState, speedFactor = 600) {
      this.startX = this.x;
      this.startY = this.groundY;
      this.targetX = tx;
      this.targetY = ty;
      this.moveElapsedMs = 0;
      const dist = import_phaser.default.Math.Distance.Between(this.x, this.groundY, tx, ty);
      this.moveDurationMs = import_phaser.default.Math.Clamp(dist / speedFactor * 1e3, 260, 1200);
      this.facingRight = tx >= this.x;
      this.afterMoveState = nextState;
      this.state = "patrol";
      this.stateTimeMs = 0;
    }
    startRandomPatrol() {
      const waypoints = this.buildPerimeterWaypoints(false);
      if (waypoints.length === 0) {
        this.patrolCooldownMs = 3e3;
        return;
      }
      const farOnes = waypoints.filter(
        (pt) => import_phaser.default.Math.Distance.Between(this.x, this.groundY, pt.x, pt.y) > 65
      );
      const pool = farOnes.length > 0 ? farOnes : waypoints;
      const chosen = pool[Math.floor(Math.random() * pool.length)];
      this.beginMove(chosen.x, chosen.y, "idle", this.isTitleMode ? 220 : 250);
    }
    buildPerimeterWaypoints(forZoomies) {
      const w = this.viewportW;
      const h = this.viewportH;
      const marginX = Math.max(52, 130 * this.baseScale);
      const marginBot = Math.max(24, h < 460 ? 22 : 30);
      if (this.isTitleMode || !this.boardBounds) {
        const yLow = h - marginBot;
        const yMid = Math.max(h * 0.72, yLow - 68);
        return [
          { x: Math.max(marginX, w * 0.14), y: yLow },
          { x: w * 0.32, y: yMid },
          { x: w * 0.68, y: yMid },
          { x: Math.min(w - marginX, w * 0.86), y: yLow }
        ];
      }
      const b = this.boardBounds;
      const offset = Math.max(44, 135 * this.baseScale);
      const leftX = Math.max(marginX, b.x - offset);
      const rightX = Math.min(w - marginX, b.x + b.width + offset);
      const topY = Math.max(122, b.y + 18);
      const midY = b.y + b.height * 0.55;
      const botY = Math.min(h - marginBot, b.y + b.height + Math.min(54, offset * 0.7));
      const isPortrait = h > w;
      if (isPortrait) {
        return [
          { x: Math.max(marginX, w * 0.16), y: h - marginBot },
          { x: w * 0.34, y: Math.min(h - marginBot, b.y + b.height + 52) },
          { x: w * 0.66, y: Math.min(h - marginBot, b.y + b.height + 52) },
          { x: Math.min(w - marginX, w * 0.84), y: h - marginBot }
        ];
      }
      if (forZoomies) {
        return [
          { x: leftX, y: botY },
          { x: leftX, y: topY },
          { x: b.x + b.width * 0.5, y: Math.max(115, b.y - 12) },
          { x: rightX, y: topY },
          { x: rightX, y: botY },
          { x: b.x + b.width * 0.5, y: botY + 8 }
        ];
      }
      return [
        { x: leftX, y: topY + 20 },
        { x: leftX, y: midY },
        { x: leftX, y: botY },
        { x: rightX, y: midY },
        { x: rightX, y: botY },
        { x: rightX, y: topY + 20 }
      ];
    }
    /**
     * Picks a cozy spot right near the tapped tile so Mochi visibly trots over to inspect it
     * without covering the tile's revealed illustration.
     */
    pickStandOffSpot(tileX, tileY, tileSize) {
      const w = this.viewportW;
      const h = this.viewportH;
      const marginX = Math.max(48, 120 * this.baseScale);
      const marginTop = 115;
      const marginBot = 26;
      if (h > w) {
        const tx = import_phaser.default.Math.Clamp(tileX, marginX, w - marginX);
        const ty = import_phaser.default.Math.Clamp(
          this.boardBounds ? this.boardBounds.y + this.boardBounds.height + 46 : h - 34,
          marginTop,
          h - marginBot
        );
        return { x: tx, y: ty };
      }
      const standDist = tileSize * 0.72 + 28 * (this.baseScale / 0.34);
      const boardCenter = this.boardBounds ? this.boardBounds.x + this.boardBounds.width / 2 : w / 2;
      const goLeft = tileX <= boardCenter;
      let targetX = goLeft ? tileX - standDist : tileX + standDist;
      if (this.boardBounds) {
        const outerPad = Math.max(36, 95 * this.baseScale);
        if (goLeft) {
          targetX = Math.min(targetX, this.boardBounds.x - outerPad * 0.55);
        } else {
          targetX = Math.max(targetX, this.boardBounds.x + this.boardBounds.width + outerPad * 0.55);
        }
      }
      return {
        x: import_phaser.default.Math.Clamp(targetX, marginX, w - marginX),
        y: import_phaser.default.Math.Clamp(tileY + tileSize * 0.22, marginTop, h - marginBot)
      };
    }
    // ---------- PARTICLE & EMOTION VISUALS ----------
    spawnPawDust(x, y) {
      const puff = this.scene.add.circle(
        x + (Math.random() - 0.5) * 14,
        y - 6,
        5 + Math.random() * 4,
        16115140,
        0.75
      ).setDepth(38);
      this.scene.tweens.add({
        targets: puff,
        y: y - 18,
        scale: 1.7,
        alpha: 0,
        duration: 360,
        ease: "Quad.easeOut",
        onComplete: () => puff.destroy()
      });
    }
    spawnZoomieSparkle(x, y) {
      const symbols = ["\u2726", "\u2665", "\u273F"];
      const colors = ["#d89b2d", "#d96b7c", "#6b9467"];
      const idx = Math.floor(Math.random() * symbols.length);
      const txt = this.scene.add.text(x, y, symbols[idx], {
        fontFamily: "VarelaRound, sans-serif",
        fontSize: "18px",
        color: colors[idx],
        stroke: "#fffaf0",
        strokeThickness: 3
      }).setOrigin(0.5).setDepth(46);
      this.scene.tweens.add({
        targets: txt,
        y: y - 28,
        x: x + (Math.random() - 0.5) * 26,
        alpha: 0,
        scale: 1.25,
        duration: 550,
        ease: "Cubic.easeOut",
        onComplete: () => txt.destroy()
      });
    }
    spawnScentPuffs() {
      const dir = this.facingRight ? 1 : -1;
      const noseX = this.x + dir * 32 * (this.baseScale / 0.34);
      const noseY = this.groundY - 24 * (this.baseScale / 0.34);
      for (let i = 0; i < 3; i++) {
        const dot = this.scene.add.circle(
          noseX + dir * i * 6,
          noseY + (Math.random() - 0.5) * 8,
          4 + i % 2 * 2,
          16176506,
          0.85
        ).setDepth(45);
        this.scene.tweens.add({
          targets: dot,
          x: noseX + dir * (22 + i * 10),
          y: noseY - 18 - i * 6,
          scale: 1.4,
          alpha: 0,
          delay: i * 85,
          duration: 420,
          ease: "Sine.easeOut",
          onComplete: () => dot.destroy()
        });
      }
    }
    spawnEmotionBurst(kind, count) {
      const headY = this.groundY - 76 * (this.baseScale / 0.34);
      for (let i = 0; i < count; i++) {
        let glyph = "\u2665";
        let color = "#d96b7c";
        if (kind === "happy") {
          glyph = i % 2 === 0 ? "\u2665" : "\u2726";
          color = i % 2 === 0 ? "#d96b7c" : "#d89b2d";
        } else if (kind === "pet") {
          glyph = "\u2665";
          color = i % 2 === 0 ? "#e06c7f" : "#f298a7";
        } else if (kind === "miss") {
          glyph = i === 0 ? "?" : "\xB7";
          color = "#8a5a3a";
        } else if (kind === "decoy") {
          glyph = i % 2 === 0 ? "\u{1F4A6}" : "\u{1F4A8}";
          color = "#6b7e96";
        }
        const spreadX = (i - (count - 1) / 2) * 24 + (Math.random() - 0.5) * 10;
        const txt = this.scene.add.text(this.x + spreadX * 0.4, headY, glyph, {
          fontFamily: "VarelaRound, sans-serif",
          fontSize: kind === "miss" ? "24px" : "20px",
          fontStyle: "bold",
          color,
          stroke: "#fffaf0",
          strokeThickness: 4
        }).setOrigin(0.5).setDepth(52);
        this.scene.tweens.add({
          targets: txt,
          x: this.x + spreadX,
          y: headY - 38 - Math.random() * 18,
          alpha: 0,
          scale: { from: 0.7, to: 1.25 },
          delay: i * 65,
          duration: 760,
          ease: "Cubic.easeOut",
          onComplete: () => txt.destroy()
        });
      }
    }
    spawnEmotionIcon(glyph, color, offsetX = 0) {
      const headY = this.groundY - 82 * (this.baseScale / 0.34);
      const txt = this.scene.add.text(this.x + offsetX, headY, glyph, {
        fontFamily: "Spectral, Georgia, serif",
        fontSize: "26px",
        fontStyle: "bold",
        color,
        stroke: "#fffaf0",
        strokeThickness: 5
      }).setOrigin(0.5).setDepth(55);
      this.scene.tweens.add({
        targets: txt,
        y: headY - 34,
        alpha: 0,
        scale: { from: 0.7, to: 1.2 },
        duration: 720,
        ease: "Back.easeOut",
        onComplete: () => txt.destroy()
      });
    }
  };

  // src/roundGenerator.ts
  var STANDARD_ITEMS = [
    { key: "item_bone", label: "Bone Biscuit" },
    { key: "item_ball", label: "Tennis Ball" },
    { key: "item_duck", label: "Rubber Duck" },
    { key: "item_yarn", label: "Yarn Ball" },
    { key: "item_sunflower", label: "Sunflower" },
    { key: "item_rose", label: "Garden Rose" },
    { key: "item_teacup", label: "Floral Teacup" }
  ];
  var SETTINGS = [
    { key: "living_room", bgKey: "bg_living_room" },
    { key: "sunny_garden", bgKey: "bg_sunny_garden" },
    { key: "flower_market", bgKey: "bg_flower_market" }
  ];
  function shuffle(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }
  function pickModeForRound(roundNumber) {
    if (roundNumber === 1) return "pairs";
    if (roundNumber === 2) return "pairs";
    if (roundNumber === 3) return "trail";
    if (roundNumber === 4) return "shopping";
    const cycle = ["pairs", "trail", "shopping"];
    return cycle[(roundNumber - 1 + Math.floor(roundNumber / 4)) % cycle.length];
  }
  function getGridDimensions(roundNumber) {
    if (roundNumber === 1) return { rows: 3, cols: 3 };
    if (roundNumber <= 4) return { rows: 3, cols: 4 };
    if (roundNumber <= 8) return { rows: 4, cols: 4 };
    return { rows: 4, cols: 5 };
  }
  function generateRoundConfig(roundNumber) {
    const settingDef = SETTINGS[(roundNumber - 1) % SETTINGS.length];
    const difficultyTier = Math.min(10, 1 + Math.floor((roundNumber - 1) / 2));
    const mode = pickModeForRound(roundNumber);
    const { rows, cols } = getGridDimensions(roundNumber);
    const totalTiles = rows * cols;
    const twists = [];
    if (roundNumber === 1 || roundNumber % 2 === 1) {
      twists.push("golden");
    }
    if (roundNumber >= 2) {
      twists.push("traps");
    }
    if (roundNumber >= 2 && (roundNumber % 2 === 0 || roundNumber >= 5)) {
      twists.push("decoys");
    }
    if (roundNumber >= 3 && (roundNumber === 4 || roundNumber % 3 === 1)) {
      twists.push("mirror");
    }
    if (roundNumber >= 6 && roundNumber % 3 === 0) {
      twists.push("breeze");
    }
    const hasGolden = twists.includes("golden");
    const decoyCount = twists.includes("decoys") ? Math.min(3, 1 + Math.floor((roundNumber - 2) / 3)) : 0;
    let tiles = [];
    let shoppingTargets = [];
    let trailLength = 0;
    let patienceSteps = 14;
    let peekDurationMs = 3400;
    const shuffledItems = shuffle(STANDARD_ITEMS.map((i) => i.key));
    if (mode === "pairs") {
      const specialSlots = (hasGolden ? 1 : 0) + decoyCount;
      const pairCount = Math.max(3, Math.floor((totalTiles - specialSlots) / 2));
      const slotList = [];
      for (let p = 0; p < pairCount; p++) {
        const item = shuffledItems[p % shuffledItems.length];
        slotList.push({ itemKey: item, isDecoy: false, isGolden: false });
        slotList.push({ itemKey: item, isDecoy: false, isGolden: false });
      }
      if (hasGolden && slotList.length < totalTiles) {
        slotList.push({ itemKey: "item_golden_treat", isDecoy: false, isGolden: true });
      }
      while (slotList.length < totalTiles) {
        slotList.push({ itemKey: "item_decoy", isDecoy: true, isGolden: false });
      }
      const placed = shuffle(slotList);
      tiles = placed.map((entry, idx) => ({
        id: idx,
        row: Math.floor(idx / cols),
        col: idx % cols,
        itemKey: entry.itemKey,
        isDecoy: entry.isDecoy,
        isGolden: entry.isGolden,
        trailIndex: 0,
        isShoppingTarget: false
      }));
      patienceSteps = pairCount * 2 + Math.max(5, 8 - Math.floor(difficultyTier / 3));
      peekDurationMs = Math.min(4800, 2900 + pairCount * 260);
    } else if (mode === "trail") {
      trailLength = Math.min(7, 4 + Math.floor(difficultyTier / 2));
      const pathIndices = [];
      const startIdx = Math.floor(Math.random() * totalTiles);
      pathIndices.push(startIdx);
      for (let step = 1; step < trailLength; step++) {
        const prev = pathIndices[pathIndices.length - 1];
        const pr = Math.floor(prev / cols);
        const pc = prev % cols;
        const neighbors = [];
        for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nr = pr + dr;
          const nc = pc + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            const nIdx = nr * cols + nc;
            if (!pathIndices.includes(nIdx)) neighbors.push(nIdx);
          }
        }
        if (neighbors.length > 0) {
          pathIndices.push(neighbors[Math.floor(Math.random() * neighbors.length)]);
        } else {
          const remaining = Array.from({ length: totalTiles }, (_, i) => i).filter(
            (i) => !pathIndices.includes(i)
          );
          if (remaining.length > 0) {
            pathIndices.push(remaining[Math.floor(Math.random() * remaining.length)]);
          }
        }
      }
      trailLength = pathIndices.length;
      const trailMap = /* @__PURE__ */ new Map();
      pathIndices.forEach((tileIdx, i) => trailMap.set(tileIdx, i + 1));
      const nonTrailIndices = shuffle(
        Array.from({ length: totalTiles }, (_, i) => i).filter((i) => !trailMap.has(i))
      );
      const decoySet = new Set(nonTrailIndices.slice(0, Math.min(decoyCount, nonTrailIndices.length)));
      const goldenIdx = hasGolden && nonTrailIndices.length > decoySet.size ? nonTrailIndices[decoySet.size] : -1;
      tiles = Array.from({ length: totalTiles }, (_, idx) => {
        const tStep = trailMap.get(idx) ?? 0;
        const isDecoy = decoySet.has(idx);
        const isGolden = idx === goldenIdx;
        let itemKey = shuffledItems[idx % shuffledItems.length];
        if (tStep === trailLength) {
          itemKey = "item_golden_treat";
        } else if (tStep > 0) {
          itemKey = shuffledItems[(tStep - 1) % shuffledItems.length];
        } else if (isDecoy) {
          itemKey = "item_decoy";
        } else if (isGolden) {
          itemKey = "item_golden_treat";
        }
        return {
          id: idx,
          row: Math.floor(idx / cols),
          col: idx % cols,
          itemKey,
          isDecoy,
          isGolden,
          trailIndex: tStep,
          isShoppingTarget: false
        };
      });
      patienceSteps = trailLength + Math.max(5, 7 - Math.floor(difficultyTier / 4));
      peekDurationMs = Math.min(5200, 3200 + trailLength * 320);
    } else {
      const targetCount = Math.min(5, 3 + Math.floor(difficultyTier / 3));
      shoppingTargets = shuffledItems.slice(0, targetCount);
      const fillerItems = shuffledItems.slice(targetCount);
      const slotList = [];
      for (const target of shoppingTargets) {
        slotList.push({ itemKey: target, isDecoy: false, isGolden: false, isTarget: true });
      }
      if (hasGolden && slotList.length < totalTiles) {
        slotList.push({ itemKey: "item_golden_treat", isDecoy: false, isGolden: true, isTarget: false });
      }
      for (let d = 0; d < decoyCount && slotList.length < totalTiles; d++) {
        slotList.push({ itemKey: "item_decoy", isDecoy: true, isGolden: false, isTarget: false });
      }
      let fIdx = 0;
      while (slotList.length < totalTiles) {
        const filler = fillerItems.length > 0 ? fillerItems[fIdx % fillerItems.length] : "item_teacup";
        slotList.push({ itemKey: filler, isDecoy: false, isGolden: false, isTarget: false });
        fIdx++;
      }
      const placed = shuffle(slotList);
      tiles = placed.map((entry, idx) => ({
        id: idx,
        row: Math.floor(idx / cols),
        col: idx % cols,
        itemKey: entry.itemKey,
        isDecoy: entry.isDecoy,
        isGolden: entry.isGolden,
        trailIndex: 0,
        isShoppingTarget: entry.isTarget
      }));
      patienceSteps = targetCount + Math.max(6, 8 - Math.floor(difficultyTier / 4));
      peekDurationMs = Math.min(5e3, 3200 + targetCount * 350);
    }
    const trapIntervalMs = Math.max(6500, 12500 - difficultyTier * 600);
    return {
      roundNumber,
      difficultyTier,
      setting: settingDef.key,
      settingLabel: getSettingLabel(settingDef.key),
      bgKey: settingDef.bgKey,
      mode,
      modeLabel: getModeLabel(mode),
      objectiveText: getObjectiveText(mode, trailLength),
      rows,
      cols,
      patienceSteps,
      peekDurationMs,
      twists,
      tiles,
      shoppingTargets,
      trailLength,
      trapIntervalMs
    };
  }

  // src/storage.ts
  var RECORD_KEY = "shihtzu_garden_record_v1";
  var DEFAULT_RECORD = {
    schemaVersion: 1,
    nickname: "",
    bestStreak: 0,
    bestScore: 0,
    totalRoundsCleared: 0,
    totalRemainingSteps: 0,
    hasSeenTutorial: false
  };
  var RIVAL_ROSTER_EN = [
    "Margaret H.",
    "Arthur B.",
    "Evelyn K.",
    "Harold W.",
    "Beatrice M.",
    "Walter C.",
    "Dorothy P.",
    "George R.",
    "Clara S.",
    "Stanley T."
  ];
  var RIVAL_ROSTER_ZH = [
    "\u6797\u963F\u59E8",
    "\u9648\u53D4\u53D4",
    "\u5468\u5976\u5976",
    "\u82CF\u5C0F\u6EE1",
    "\u987E\u7237\u7237",
    "\u6C88\u6E05\u79BE",
    "\u9646\u6F2B\u6F2B",
    "\u767D\u8336\u541B",
    "\u5510\u5C0F\u6A58",
    "\u8BB8\u77E5\u79CB"
  ];
  function sanitizeNickname(raw) {
    if (typeof raw !== "string") return "";
    const cleaned = raw.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 14);
    return cleaned;
  }
  function getDisplayNickname(record) {
    const clean = sanitizeNickname(record.nickname);
    return clean.length > 0 ? clean : t("defaultNickname");
  }
  async function loadPlayerRecord() {
    const raw = await loadState(RECORD_KEY, null);
    if (!raw || typeof raw !== "object") {
      return { ...DEFAULT_RECORD };
    }
    const cleanedNick = sanitizeNickname(raw.nickname);
    return {
      schemaVersion: 1,
      // Keep legacy default 'GardenFriend' adaptable to current language unless customized
      nickname: cleanedNick === "GardenFriend" ? "" : cleanedNick,
      bestStreak: Number.isFinite(raw.bestStreak) && raw.bestStreak >= 0 ? Math.floor(raw.bestStreak) : 0,
      bestScore: Number.isFinite(raw.bestScore) && raw.bestScore >= 0 ? Math.floor(raw.bestScore) : 0,
      totalRoundsCleared: Number.isFinite(raw.totalRoundsCleared) && raw.totalRoundsCleared >= 0 ? Math.floor(raw.totalRoundsCleared) : 0,
      totalRemainingSteps: Number.isFinite(raw.totalRemainingSteps) && raw.totalRemainingSteps >= 0 ? Math.floor(raw.totalRemainingSteps) : 0,
      hasSeenTutorial: Boolean(raw.hasSeenTutorial)
    };
  }
  async function savePlayerRecord(record) {
    await saveState(RECORD_KEY, {
      ...record,
      nickname: sanitizeNickname(record.nickname)
    });
  }
  function bindRecordAutoSave(getRecord) {
    return registerAutoSave(
      () => ({ [RECORD_KEY]: getRecord() }),
      { intervalMs: 12e3 }
    );
  }
  function getAverageSteps(record) {
    if (record.totalRoundsCleared <= 0) return 0;
    return Math.round(record.totalRemainingSteps / record.totalRoundsCleared * 10) / 10;
  }
  function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0;
      a = a + 1831565813 | 0;
      let t2 = Math.imul(a ^ a >>> 15, 1 | a);
      t2 = t2 + Math.imul(t2 ^ t2 >>> 7, 61 | t2) ^ t2;
      return ((t2 ^ t2 >>> 14) >>> 0) / 4294967296;
    };
  }
  function getTodayLabel() {
    return formatTodayLeaderboardSubtitle();
  }
  function buildDailyLeaderboard(record, liveStreak, liveScore, liveAvgSteps) {
    const now = /* @__PURE__ */ new Date();
    const daySeed = now.getFullYear() * 1e4 + (now.getMonth() + 1) * 100 + now.getDate();
    const rand = mulberry32(daySeed);
    const roster = getLang() === "zh" ? RIVAL_ROSTER_ZH : RIVAL_ROSTER_EN;
    const entries = roster.map((name, idx) => {
      const baseStreak = Math.max(1, 10 - idx + Math.floor((rand() - 0.35) * 3));
      const avgSteps = Math.round((2.4 + rand() * 5.2) * 10) / 10;
      const score = Math.round(baseStreak * (280 + avgSteps * 38 + rand() * 90));
      return { name, streak: baseStreak, avgSteps, score };
    });
    const playerBestStreak = Math.max(record.bestStreak, liveStreak);
    const playerBestScore = Math.max(record.bestScore, liveScore);
    const playerAvg = liveAvgSteps > 0 ? liveAvgSteps : getAverageSteps(record);
    entries.push({
      name: `${getDisplayNickname(record)}${t("youTag")}`,
      streak: playerBestStreak,
      avgSteps: playerAvg,
      score: playerBestScore,
      isPlayer: true
    });
    entries.sort((a, b) => {
      if (b.streak !== a.streak) return b.streak - a.streak;
      if (b.avgSteps !== a.avgSteps) return b.avgSteps - a.avgSteps;
      return b.score - a.score;
    });
    return entries;
  }

  // src/scenes/GardenScene.ts
  var GardenScene = class extends import_phaser2.default.Scene {
    audio;
    ui;
    record;
    // Scene objects
    bgImage;
    boardMat;
    mochi;
    mochiHomeX = 140;
    mochiHomeY = 420;
    mochiBaseScale = 0.34;
    butterflyTime = 0;
    tiles = [];
    activeTrap = null;
    petals = [];
    titleButterfly = null;
    // Run state
    screen = "title";
    phase = "idle";
    currentConfig = null;
    roundNumber = 1;
    score = 0;
    streak = 0;
    stepsLeft = 14;
    runRoundsCleared = 0;
    runRemainingStepsSum = 0;
    flipsSinceBreeze = 0;
    // Puzzle state
    firstFlippedTile = null;
    nextTrailExpected = 1;
    foundShoppingItems = /* @__PURE__ */ new Set();
    matchedPairsCount = 0;
    totalPairsCount = 0;
    // Timers (driven in update() so sim(seconds) works deterministically!)
    peekRemainingMs = 0;
    resolveDelayMs = 0;
    resolveAction = null;
    trapCountdownMs = 8e3;
    gamepadBarkWasDown = false;
    // Resize handler reference for clean unsubscribe
    resizeHandler;
    constructor() {
      super({ key: "GardenScene" });
    }
    initDependencies(audio, ui, record) {
      this.audio = audio;
      this.ui = ui;
      this.record = record;
    }
    preload() {
      this.load.image("bg_living_room", "assets/backgrounds/bg_living_room.png");
      this.load.image("bg_sunny_garden", "assets/backgrounds/bg_sunny_garden.png");
      this.load.image("bg_flower_market", "assets/backgrounds/bg_flower_market.png");
      this.load.spritesheet("shih_tzu", "assets/sprites/shih_tzu_sheet_4x1.png", {
        frameWidth: 512,
        frameHeight: 512
      });
      this.load.image("trap_bird", "assets/sprites/trap_bird.png");
      this.load.image("trap_butterfly", "assets/sprites/trap_butterfly.png");
      const items = [
        "item_bone",
        "item_ball",
        "item_duck",
        "item_yarn",
        "item_sunflower",
        "item_rose",
        "item_teacup",
        "item_golden_treat",
        "item_decoy"
      ];
      for (const key of items) {
        this.load.image(key, `assets/sprites/${key}.png`);
      }
    }
    create() {
      this.screen = "title";
      this.phase = "idle";
      this.tiles = [];
      this.activeTrap = null;
      this.firstFlippedTile = null;
      this.resolveAction = null;
      this.resolveDelayMs = 0;
      this.peekRemainingMs = 0;
      this.ensureCardBackTexture();
      this.bgImage = this.add.image(0, 0, "bg_sunny_garden").setOrigin(0.5, 0.5).setDepth(0);
      this.boardMat = this.add.graphics().setDepth(5).setVisible(false);
      this.createAmbientPetals();
      this.mochi = new MochiCompanion(this, () => {
        this.audio.unlockAndStartBgm();
        this.audio.play("match", 1.18);
        if (this.screen === "playing") {
          this.ui.showToast(t("toastPetMochi"), 1500);
        }
      });
      this.titleButterfly = this.add.image(this.scale.width * 0.78, this.scale.height * 0.3, "trap_butterfly").setScale(0.32).setDepth(18);
      this.input.keyboard?.on("keydown-SPACE", (ev) => {
        if (this.ui.isModalOpen()) return;
        ev.preventDefault();
        if (this.screen === "playing") {
          if (this.phase === "peek") {
            this.skipPeek();
          } else {
            this.triggerBark();
          }
        }
      });
      this.input.keyboard?.on("keydown-ENTER", () => {
        if (this.screen === "title" && !this.ui.isModalOpen()) {
          this.startNewRun();
        }
      });
      this.resizeHandler = (gameSize) => {
        this.layoutScene(gameSize.width, gameSize.height);
      };
      this.scale.on("resize", this.resizeHandler);
      this.events.once("shutdown", () => {
        if (this.resizeHandler) {
          this.scale.off("resize", this.resizeHandler);
        }
      });
      this.layoutScene(this.scale.width, this.scale.height);
      this.ui.showTitle(this.record);
    }
    ensureCardBackTexture() {
      if (this.textures.exists("paw_emblem")) return;
      const g = this.make.graphics({ x: 0, y: 0 });
      g.fillStyle(13217156, 0.55);
      g.fillEllipse(64, 76, 46, 36);
      g.fillCircle(40, 48, 11);
      g.fillCircle(56, 37, 11);
      g.fillCircle(74, 37, 11);
      g.fillCircle(90, 48, 11);
      g.generateTexture("paw_emblem", 128, 128);
      g.destroy();
    }
    createAmbientPetals() {
      this.petals = [];
      const colors = [16774870, 16307164, 15266774, 16574386];
      for (let i = 0; i < 14; i++) {
        const px = Math.random() * Math.max(800, this.scale.width);
        const py = Math.random() * Math.max(600, this.scale.height);
        const gfx = this.add.ellipse(px, py, 8 + Math.random() * 6, 5 + Math.random() * 4, colors[i % colors.length], 0.58).setDepth(3);
        this.petals.push({
          gfx,
          vx: 10 + Math.random() * 14,
          vy: 8 + Math.random() * 12,
          wobble: Math.random() * Math.PI * 2
        });
      }
    }
    // ---------- PUBLIC ACTIONS ----------
    startNewRun() {
      this.audio.unlockAndStartBgm();
      this.audio.play("click");
      this.roundNumber = 1;
      this.score = 0;
      this.streak = 0;
      this.runRoundsCleared = 0;
      this.runRemainingStepsSum = 0;
      if (this.titleButterfly) {
        this.titleButterfly.setVisible(false);
      }
      this.ui.showGameplay();
      this.startRound(1);
      if (!this.record.hasSeenTutorial) {
        this.record.hasSeenTutorial = true;
        void savePlayerRecord(this.record);
        this.ui.showToast(t("toastFirstRound"), 4200);
      }
    }
    advanceToNextRound() {
      this.audio.play("click");
      this.roundNumber += 1;
      this.startRound(this.roundNumber);
    }
    skipPeek() {
      if (this.screen !== "playing" || this.phase !== "peek") return;
      this.audio.play("click");
      this.peekRemainingMs = 0;
      this.finishPeekPhase();
    }
    triggerBark() {
      if (this.screen !== "playing" || this.phase === "peek") return;
      this.audio.unlockAndStartBgm();
      this.audio.play("bark");
      if (this.activeTrap) {
        const trap = this.activeTrap;
        this.activeTrap = null;
        this.ui.updateBarkLabel(false);
        this.mochi.reactBark(trap.sprite.x, trap.sprite.y);
        this.score += 50;
        this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
        this.spawnFloatingText(trap.sprite.x, trap.sprite.y - 24, t("floatWoofBonus"), "#b54c2e");
        this.ui.showToast(t("toastGoodBark"), 1800);
        trap.ring.destroy();
        this.tweens.add({
          targets: trap.sprite,
          x: trap.sprite.x + (Math.random() > 0.5 ? 360 : -360),
          y: -120,
          angle: 28,
          alpha: 0,
          duration: 580,
          ease: "Back.easeIn",
          onComplete: () => trap.sprite.destroy()
        });
      } else {
        this.mochi.reactBark();
        const pos = this.mochi.getPosition();
        this.spawnFloatingText(pos.x, pos.y - 78, t("floatWoof"), "#5d8259");
      }
    }
    getLeaderboardEntries() {
      const liveAvg = this.runRoundsCleared > 0 ? Math.round(this.runRemainingStepsSum / this.runRoundsCleared * 10) / 10 : getAverageSteps(this.record);
      return buildDailyLeaderboard(this.record, this.streak, this.score, liveAvg);
    }
    updateNickname(nickname) {
      this.record.nickname = sanitizeNickname(nickname);
      void savePlayerRecord(this.record);
    }
    getPublicState() {
      const pos = this.mochi ? this.mochi.getPosition() : { x: 0, y: 0 };
      return {
        screen: this.screen,
        phase: this.phase,
        round: this.roundNumber,
        score: this.score,
        lives: this.stepsLeft,
        stepsLeft: this.stepsLeft,
        streak: this.streak,
        mode: this.currentConfig?.mode ?? "pairs",
        setting: this.currentConfig?.setting ?? "sunny_garden",
        lang: getLang(),
        activeTrapTileId: this.activeTrap ? this.activeTrap.tileId : null,
        player: pos
      };
    }
    stepSimulation(seconds) {
      const stepMs = 16.666;
      const totalMs = Math.max(0, seconds * 1e3);
      let elapsed = 0;
      while (elapsed < totalMs) {
        const dt = Math.min(stepMs, totalMs - elapsed);
        this.tickLogic(dt);
        elapsed += dt;
      }
    }
    // ---------- ROUND LIFECYCLE ----------
    startRound(roundNum) {
      this.clearBoard();
      const config = generateRoundConfig(roundNum);
      this.currentConfig = config;
      this.screen = "playing";
      this.phase = "peek";
      this.stepsLeft = config.patienceSteps;
      this.firstFlippedTile = null;
      this.nextTrailExpected = 1;
      this.foundShoppingItems.clear();
      this.flipsSinceBreeze = 0;
      this.matchedPairsCount = 0;
      this.totalPairsCount = config.mode === "pairs" ? Math.floor(config.tiles.filter((t2) => !t2.isDecoy && !t2.isGolden).length / 2) : 0;
      this.peekRemainingMs = config.peekDurationMs;
      this.trapCountdownMs = config.trapIntervalMs;
      this.bgImage.setTexture(config.bgKey);
      this.boardMat.setVisible(true);
      this.buildTiles(config);
      this.layoutScene(this.scale.width, this.scale.height);
      this.mochi.resetForRound();
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.ui.updateRoundBanner(config, this.foundShoppingItems);
      this.ui.setPeekState(true);
      this.ui.updateBarkLabel(false);
      for (const tv of this.tiles) {
        this.setTileFace(tv, true, false);
      }
      if (config.twists.includes("mirror")) {
        this.ui.showToast(t("toastMirrorPeek"), 2600);
      } else if (config.mode === "trail") {
        this.ui.showToast(formatTrailPeekToast(config.trailLength), 2400);
      } else if (config.mode === "shopping") {
        this.ui.showToast(t("toastShoppingPeek"), 2400);
      } else {
        this.ui.showToast(t("toastPairsPeek"), 2200);
      }
    }
    clearBoard() {
      for (const tv of this.tiles) {
        tv.container.destroy();
      }
      this.tiles = [];
      if (this.activeTrap) {
        this.activeTrap.sprite.destroy();
        this.activeTrap.ring.destroy();
        this.activeTrap = null;
      }
      this.resolveAction = null;
      this.resolveDelayMs = 0;
    }
    buildTiles(config) {
      for (const spec of config.tiles) {
        const container = this.add.container(0, 0).setDepth(15);
        const shadow = this.add.graphics();
        const cardBg = this.add.graphics();
        const backArt = this.add.image(0, 0, "paw_emblem").setOrigin(0.5);
        const icon = this.add.image(0, 0, spec.itemKey).setOrigin(0.5).setVisible(false);
        const badgeBg = this.add.graphics().setVisible(false);
        const badgeText = this.add.text(0, 0, spec.trailIndex > 0 ? String(spec.trailIndex) : "", {
          fontFamily: "Spectral, Georgia, serif",
          fontSize: "22px",
          fontStyle: "bold",
          color: "#fffdf8"
        }).setOrigin(0.5).setVisible(false);
        const checkMark = this.add.text(0, 0, "\u2713", {
          fontFamily: "VarelaRound, sans-serif",
          fontSize: "24px",
          fontStyle: "bold",
          color: "#436140"
        }).setOrigin(0.5).setVisible(false);
        container.add([shadow, cardBg, backArt, icon, badgeBg, badgeText, checkMark]);
        const tv = {
          spec,
          container,
          shadow,
          cardBg,
          backArt,
          icon,
          badgeBg,
          badgeText,
          checkMark,
          isFaceUp: false,
          isSolved: false,
          isGoldenClaimed: false,
          baseX: 0,
          baseY: 0,
          size: 100
        };
        container.setInteractive(
          new import_phaser2.default.Geom.Rectangle(-50, -50, 100, 100),
          import_phaser2.default.Geom.Rectangle.Contains
        );
        container.on("pointerdown", () => this.onTileTapped(tv));
        this.tiles.push(tv);
      }
    }
    finishPeekPhase() {
      if (this.phase !== "peek" || !this.currentConfig) return;
      this.phase = "active";
      this.ui.setPeekState(false);
      for (const tv of this.tiles) {
        this.setTileFace(tv, false, true);
      }
      if (this.currentConfig.twists.includes("mirror")) {
        const cols = this.currentConfig.cols;
        for (const tv of this.tiles) {
          tv.spec.col = cols - 1 - tv.spec.col;
        }
        this.layoutBoardTiles(true);
        this.audio.play("swoop", 1.15);
        this.ui.showToast(t("toastMirrorFlipped"), 2300);
      }
    }
    // ---------- TILE INTERACTION ----------
    onTileTapped(tv) {
      if (this.screen !== "playing" || this.phase !== "active") return;
      if (this.ui.isModalOpen()) return;
      if (tv.isFaceUp || tv.isSolved) return;
      this.audio.unlockAndStartBgm();
      if (this.activeTrap && this.activeTrap.tileId === tv.spec.id) {
        this.audio.play("miss", 1.1);
        this.mochi.reactConfused(false);
        this.spawnFloatingText(tv.baseX, tv.baseY - tv.size * 0.45, t("floatPressBark"), "#b54c2e");
        this.tweens.add({
          targets: this.activeTrap.sprite,
          angle: { from: -12, to: 12 },
          duration: 90,
          yoyo: true,
          repeat: 2
        });
        return;
      }
      this.stepsLeft = Math.max(0, this.stepsLeft - 1);
      this.flipsSinceBreeze += 1;
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.mochi.onTileTapped(tv.baseX, tv.baseY, tv.size);
      this.audio.play("flip");
      this.setTileFace(tv, true, true);
      const config = this.currentConfig;
      if (tv.spec.isDecoy) {
        this.audio.play("decoy");
        this.stepsLeft = Math.max(0, this.stepsLeft - 1);
        this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
        this.mochi.reactConfused(true);
        this.spawnFloatingText(tv.baseX, tv.baseY - 26, t("floatDecoy"), "#8a321a");
        this.ui.showToast(t("toastDecoySock"), 1900);
        this.phase = "resolving";
        this.resolveDelayMs = 820;
        this.resolveAction = () => {
          this.setTileFace(tv, false, true);
          if (this.firstFlippedTile && !this.firstFlippedTile.isSolved) {
            this.setTileFace(this.firstFlippedTile, false, true);
            this.firstFlippedTile = null;
          }
          this.phase = "active";
          this.checkPostFlipEvents();
        };
        return;
      }
      if (tv.spec.isGolden && !tv.isGoldenClaimed && tv.spec.trailIndex === 0) {
        tv.isGoldenClaimed = true;
        tv.isSolved = true;
        this.redrawTileCard(tv);
        this.audio.play("golden");
        this.mochi.reactHappy(true);
        this.score += 150;
        this.stepsLeft += 2;
        this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
        this.spawnFloatingText(tv.baseX, tv.baseY - 26, t("floatGolden"), "#b57b10");
        this.checkPostFlipEvents();
        return;
      }
      if (config.mode === "pairs") {
        this.handlePairsFlip(tv);
      } else if (config.mode === "trail") {
        this.handleTrailFlip(tv);
      } else {
        this.handleShoppingFlip(tv);
      }
    }
    handlePairsFlip(tv) {
      if (!this.firstFlippedTile) {
        this.firstFlippedTile = tv;
        this.checkOutOfStepsOnly();
        return;
      }
      const first = this.firstFlippedTile;
      this.firstFlippedTile = null;
      if (first.spec.itemKey === tv.spec.itemKey) {
        first.isSolved = true;
        tv.isSolved = true;
        this.redrawTileCard(first);
        this.redrawTileCard(tv);
        this.matchedPairsCount += 1;
        const pts = 60 + (this.currentConfig?.difficultyTier ?? 1) * 15;
        this.score += pts;
        this.audio.play("match");
        this.mochi.reactHappy(false);
        this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
        this.spawnFloatingText(tv.baseX, tv.baseY - 24, formatMatchFloat(pts), "#436140");
        if (this.matchedPairsCount >= this.totalPairsCount) {
          this.handleRoundWin();
        } else {
          this.checkPostFlipEvents();
        }
      } else {
        this.audio.play("miss");
        this.mochi.reactConfused(false);
        this.phase = "resolving";
        this.resolveDelayMs = 760;
        this.resolveAction = () => {
          this.setTileFace(first, false, true);
          this.setTileFace(tv, false, true);
          this.phase = "active";
          this.checkPostFlipEvents();
        };
      }
    }
    handleTrailFlip(tv) {
      const config = this.currentConfig;
      if (tv.spec.trailIndex === this.nextTrailExpected) {
        tv.isSolved = true;
        this.redrawTileCard(tv);
        this.nextTrailExpected += 1;
        const pts = 70 + config.difficultyTier * 15;
        this.score += pts;
        const isFinale = tv.spec.trailIndex === config.trailLength;
        this.audio.play(isFinale ? "golden" : "match", 0.95 + tv.spec.trailIndex * 0.05);
        this.mochi.reactHappy(isFinale);
        this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
        this.spawnFloatingText(tv.baseX, tv.baseY - 24, formatTrailHitFloat(tv.spec.trailIndex, pts), "#436140");
        if (this.nextTrailExpected > config.trailLength) {
          this.handleRoundWin();
        } else {
          this.checkPostFlipEvents();
        }
      } else {
        this.audio.play("miss");
        this.mochi.reactConfused(false);
        this.spawnFloatingText(tv.baseX, tv.baseY - 24, formatTrailNeedFloat(this.nextTrailExpected), "#8a321a");
        this.phase = "resolving";
        this.resolveDelayMs = 700;
        this.resolveAction = () => {
          this.setTileFace(tv, false, true);
          this.phase = "active";
          this.checkPostFlipEvents();
        };
      }
    }
    handleShoppingFlip(tv) {
      const config = this.currentConfig;
      if (tv.spec.isShoppingTarget && !this.foundShoppingItems.has(tv.spec.itemKey)) {
        tv.isSolved = true;
        this.foundShoppingItems.add(tv.spec.itemKey);
        this.redrawTileCard(tv);
        const pts = 85 + config.difficultyTier * 15;
        this.score += pts;
        this.audio.play("match");
        this.mochi.reactHappy(false);
        this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
        this.ui.updateRoundBanner(config, this.foundShoppingItems);
        this.spawnFloatingText(tv.baseX, tv.baseY - 24, formatFoundItemFloat(tv.spec.itemKey, pts), "#436140");
        if (this.foundShoppingItems.size >= config.shoppingTargets.length) {
          this.handleRoundWin();
        } else {
          this.checkPostFlipEvents();
        }
      } else {
        this.audio.play("miss");
        this.mochi.reactConfused(false);
        this.spawnFloatingText(tv.baseX, tv.baseY - 24, t("floatNotOnList"), "#8a321a");
        this.phase = "resolving";
        this.resolveDelayMs = 680;
        this.resolveAction = () => {
          this.setTileFace(tv, false, true);
          this.phase = "active";
          this.checkPostFlipEvents();
        };
      }
    }
    checkOutOfStepsOnly() {
      if (this.stepsLeft <= 0) {
        this.handleGameOver();
      }
    }
    checkPostFlipEvents() {
      if (this.stepsLeft <= 0) {
        this.handleGameOver();
        return;
      }
      if (this.currentConfig?.twists.includes("breeze") && this.flipsSinceBreeze >= 4 && !this.firstFlippedTile) {
        this.flipsSinceBreeze = 0;
        this.triggerBreezeSwap();
      }
    }
    triggerBreezeSwap() {
      const candidates = this.tiles.filter(
        (t2) => !t2.isFaceUp && !t2.isSolved && (!this.activeTrap || this.activeTrap.tileId !== t2.spec.id)
      );
      if (candidates.length < 2) return;
      const idxA = Math.floor(Math.random() * candidates.length);
      let idxB = Math.floor(Math.random() * (candidates.length - 1));
      if (idxB >= idxA) idxB += 1;
      const a = candidates[idxA];
      const b = candidates[idxB];
      const tmpRow = a.spec.row;
      const tmpCol = a.spec.col;
      a.spec.row = b.spec.row;
      a.spec.col = b.spec.col;
      b.spec.row = tmpRow;
      b.spec.col = tmpCol;
      this.layoutBoardTiles(true);
      this.audio.play("swoop", 1.25);
      this.ui.showToast(t("toastBreezeSwap"), 2100);
    }
    handleRoundWin() {
      const config = this.currentConfig;
      this.screen = "round_clear";
      this.phase = "idle";
      if (this.activeTrap) {
        this.activeTrap.sprite.destroy();
        this.activeTrap.ring.destroy();
        this.activeTrap = null;
        this.ui.updateBarkLabel(false);
      }
      this.streak += 1;
      this.runRoundsCleared += 1;
      this.runRemainingStepsSum += this.stepsLeft;
      const roundPoints = 100 * config.difficultyTier + this.stepsLeft * 35 + this.streak * 50;
      this.score += roundPoints;
      this.record.bestStreak = Math.max(this.record.bestStreak, this.streak);
      this.record.bestScore = Math.max(this.record.bestScore, this.score);
      this.record.totalRoundsCleared += 1;
      this.record.totalRemainingSteps += this.stepsLeft;
      void savePlayerRecord(this.record);
      this.audio.play("win");
      this.mochi.reactVictoryZoomies();
      this.ui.updateHudStats(this.roundNumber, this.stepsLeft, this.score, this.streak);
      this.time.delayedCall(750, () => {
        if (this.screen === "round_clear") {
          this.ui.showRoundClear({
            roundNumber: this.roundNumber,
            roundPoints,
            remainingSteps: this.stepsLeft,
            streak: this.streak,
            totalScore: this.score,
            setting: config.setting,
            settingLabel: config.settingLabel
          });
        }
      });
    }
    handleGameOver() {
      this.screen = "gameover";
      this.phase = "idle";
      if (this.activeTrap) {
        this.activeTrap.sprite.destroy();
        this.activeTrap.ring.destroy();
        this.activeTrap = null;
        this.ui.updateBarkLabel(false);
      }
      this.record.bestStreak = Math.max(this.record.bestStreak, this.streak);
      this.record.bestScore = Math.max(this.record.bestScore, this.score);
      void savePlayerRecord(this.record);
      const avgSteps = this.runRoundsCleared > 0 ? Math.round(this.runRemainingStepsSum / this.runRoundsCleared * 10) / 10 : 0;
      this.audio.play("miss", 0.8);
      this.mochi.reactSleepy();
      this.ui.showGameOver({
        roundNumber: this.roundNumber,
        finalScore: this.score,
        runStreak: this.streak,
        avgRemainingSteps: avgSteps,
        bestStreak: this.record.bestStreak
      });
    }
    // ---------- SWOOPING TRAPS ----------
    spawnTrap() {
      if (this.activeTrap || this.screen !== "playing" || this.phase !== "active") return;
      const candidates = this.tiles.filter((t2) => !t2.isFaceUp && !t2.isSolved);
      if (candidates.length === 0) return;
      const target = candidates[Math.floor(Math.random() * candidates.length)];
      const kind = Math.random() > 0.5 ? "trap_bird" : "trap_butterfly";
      const startX = Math.random() > 0.5 ? -80 : this.scale.width + 80;
      const startY = -60;
      const ring = this.add.graphics().setDepth(28);
      ring.lineStyle(4, 13132870, 0.9);
      ring.strokeRoundedRect(
        target.baseX - target.size * 0.5,
        target.baseY - target.size * 0.5,
        target.size,
        target.size,
        14
      );
      const sprite = this.add.image(startX, startY, kind).setDepth(32).setScale(target.size * 0.72 / 256);
      this.activeTrap = {
        tileId: target.spec.id,
        sprite,
        ring,
        kind,
        bobPhase: 0
      };
      this.audio.play("swoop");
      this.ui.updateBarkLabel(true);
      this.ui.showToast(
        kind === "trap_bird" ? t("toastBirdTrap") : t("toastButterflyTrap"),
        2600
      );
      this.tweens.add({
        targets: sprite,
        x: target.baseX,
        y: target.baseY - target.size * 0.08,
        duration: 580,
        ease: "Cubic.easeOut"
      });
    }
    // ---------- VISUAL HELPERS ----------
    setTileFace(tv, faceUp, animated) {
      tv.isFaceUp = faceUp;
      const applyVisuals = () => {
        tv.backArt.setVisible(!faceUp);
        tv.icon.setVisible(faceUp);
        const showTrailBadge = faceUp && tv.spec.trailIndex > 0;
        tv.badgeBg.setVisible(showTrailBadge);
        tv.badgeText.setVisible(showTrailBadge);
        this.redrawTileCard(tv);
      };
      if (!animated) {
        applyVisuals();
        return;
      }
      this.tweens.add({
        targets: tv.container,
        scaleX: 0.05,
        duration: 110,
        ease: "Quad.easeIn",
        onComplete: () => {
          applyVisuals();
          this.tweens.add({
            targets: tv.container,
            scaleX: 1,
            duration: 130,
            ease: "Quad.easeOut"
          });
        }
      });
    }
    redrawTileCard(tv) {
      const s = tv.size;
      const half = s / 2;
      const radius = Math.max(10, Math.round(s * 0.14));
      tv.shadow.clear();
      tv.shadow.fillStyle(3942942, 0.2);
      tv.shadow.fillRoundedRect(-half + 3, -half + 5, s, s, radius);
      tv.cardBg.clear();
      if (tv.isSolved) {
        tv.cardBg.fillStyle(15135458, 0.96);
        tv.cardBg.lineStyle(3, 6128217, 1);
      } else if (tv.isFaceUp) {
        const fill = tv.spec.isGolden ? 16774084 : tv.spec.isDecoy ? 15919349 : 16775920;
        const border = tv.spec.isGolden ? 14195501 : tv.spec.isDecoy ? 9333662 : 13217930;
        tv.cardBg.fillStyle(fill, 0.98);
        tv.cardBg.lineStyle(3, border, 1);
      } else {
        tv.cardBg.fillStyle(16181968, 0.97);
        tv.cardBg.lineStyle(3, 12097128, 1);
      }
      tv.cardBg.fillRoundedRect(-half, -half, s, s, radius);
      tv.cardBg.strokeRoundedRect(-half, -half, s, s, radius);
      if (!tv.isFaceUp) {
        tv.cardBg.lineStyle(1.5, 13941652, 0.75);
        tv.cardBg.strokeRoundedRect(-half + 6, -half + 6, s - 12, s - 12, Math.max(6, radius - 4));
      }
      tv.checkMark.setVisible(tv.isSolved);
      tv.checkMark.setPosition(half - 16, -half + 16);
      if (tv.spec.trailIndex > 0) {
        const br = Math.max(13, Math.round(s * 0.16));
        tv.badgeBg.clear();
        tv.badgeBg.fillStyle(13132870, 0.95);
        tv.badgeBg.lineStyle(2, 16775920, 1);
        tv.badgeBg.fillCircle(-half + br + 4, -half + br + 4, br);
        tv.badgeBg.strokeCircle(-half + br + 4, -half + br + 4, br);
        tv.badgeText.setPosition(-half + br + 4, -half + br + 4);
        tv.badgeText.setFontSize(`${Math.max(15, Math.round(s * 0.22))}px`);
      }
    }
    spawnFloatingText(x, y, text, color) {
      const label = this.add.text(x, y, text, {
        fontFamily: "VarelaRound, PingFang SC, Microsoft YaHei, sans-serif",
        fontSize: "20px",
        fontStyle: "bold",
        color,
        stroke: "#fffaf0",
        strokeThickness: 5
      }).setOrigin(0.5).setDepth(60);
      this.tweens.add({
        targets: label,
        y: y - 42,
        alpha: 0,
        duration: 1050,
        ease: "Cubic.easeOut",
        onComplete: () => label.destroy()
      });
    }
    // ---------- RESPONSIVE LAYOUT ----------
    layoutScene(width, height) {
      if (!this.bgImage) return;
      const bgScale = Math.max(width / 2048, height / 1024);
      this.bgImage.setPosition(width / 2, height / 2).setScale(bgScale);
      const isPortrait = height > width;
      const isShort = height < 460;
      const bottomSafe = isShort ? 62 : 84;
      this.mochiBaseScale = import_phaser2.default.Math.Clamp(Math.min(width, height) / 1380, 0.23, 0.42);
      if (this.currentConfig && this.tiles.length > 0) {
        this.layoutBoardTiles(false);
      } else {
        this.mochiHomeX = isPortrait ? Math.max(58, width * 0.16) : width * 0.15;
        this.mochiHomeY = isPortrait ? height - bottomSafe - 6 : height * 0.86;
        this.mochi.setLayout(width, height, this.mochiHomeX, this.mochiHomeY, this.mochiBaseScale, null, true);
      }
    }
    layoutBoardTiles(animate) {
      const config = this.currentConfig;
      if (!config) return;
      const width = this.scale.width;
      const height = this.scale.height;
      const isPortrait = height > width;
      const isShort = height < 460;
      const topSafe = isShort ? 72 : isPortrait ? 142 : 108;
      const bottomSafe = isShort ? 66 : isPortrait ? 124 : 86;
      const sideSafe = isPortrait ? 16 : 28;
      const mochiSideRoom = isPortrait ? 0 : Math.min(175, width * 0.16);
      const availW = Math.max(220, width - sideSafe * 2 - mochiSideRoom);
      const availH = Math.max(180, height - topSafe - bottomSafe);
      const gap = Math.max(8, Math.min(16, Math.round(Math.min(availW, availH) * 0.03)));
      const tileW = (availW - gap * (config.cols - 1)) / config.cols;
      const tileH = (availH - gap * (config.rows - 1)) / config.rows;
      const tileSize = Math.floor(Math.min(tileW, tileH, 136));
      const boardW = config.cols * tileSize + (config.cols - 1) * gap;
      const boardH = config.rows * tileSize + (config.rows - 1) * gap;
      const desiredOriginX = (width - boardW) / 2;
      const minOriginX = isPortrait ? sideSafe : Math.max(sideSafe, mochiSideRoom + 12);
      const originX = Math.max(minOriginX, desiredOriginX);
      const originY = topSafe + (availH - boardH) / 2;
      if (isPortrait) {
        this.mochiHomeX = Math.max(54, width * 0.14);
        this.mochiHomeY = height - 20;
      } else {
        this.mochiHomeX = Math.max(76, originX - Math.min(104, mochiSideRoom * 0.56));
        this.mochiHomeY = originY + boardH * 0.68;
      }
      const bounds = { x: originX, y: originY, width: boardW, height: boardH };
      this.mochi.setLayout(width, height, this.mochiHomeX, this.mochiHomeY, this.mochiBaseScale, bounds, false);
      const pad = 14;
      this.boardMat.clear();
      this.boardMat.fillStyle(16643815, 0.54);
      this.boardMat.lineStyle(2.5, 13217930, 0.82);
      this.boardMat.fillRoundedRect(originX - pad, originY - pad, boardW + pad * 2, boardH + pad * 2, 22);
      this.boardMat.strokeRoundedRect(originX - pad, originY - pad, boardW + pad * 2, boardH + pad * 2, 22);
      for (const tv of this.tiles) {
        const tx = originX + tv.spec.col * (tileSize + gap) + tileSize / 2;
        const ty = originY + tv.spec.row * (tileSize + gap) + tileSize / 2;
        tv.baseX = tx;
        tv.baseY = ty;
        tv.size = tileSize;
        tv.backArt.setScale(tileSize * 0.56 / 128);
        tv.icon.setScale(tileSize * 0.72 / 256);
        tv.icon.setY(tv.spec.itemKey === "item_bone" ? -tileSize * 0.12 : 0);
        const hitRect = tv.container.input?.hitArea;
        if (hitRect) {
          hitRect.setTo(-tileSize / 2, -tileSize / 2, tileSize, tileSize);
        }
        this.redrawTileCard(tv);
        if (animate) {
          this.tweens.add({
            targets: tv.container,
            x: tx,
            y: ty,
            duration: 420,
            ease: "Cubic.easeInOut"
          });
        } else {
          tv.container.setPosition(tx, ty);
        }
        if (this.activeTrap && this.activeTrap.tileId === tv.spec.id) {
          this.activeTrap.sprite.setPosition(tx, ty - tileSize * 0.08).setScale(tileSize * 0.72 / 256);
          this.activeTrap.ring.clear();
          this.activeTrap.ring.lineStyle(4, 13132870, 0.9);
          this.activeTrap.ring.strokeRoundedRect(tx - tileSize / 2, ty - tileSize / 2, tileSize, tileSize, 14);
        }
      }
    }
    // ---------- FRAME UPDATE ----------
    update(_time, delta) {
      const dt = Math.min(delta, 100);
      this.tickLogic(dt);
      this.pollHardwareGamepad();
    }
    tickLogic(dt) {
      const w = this.scale.width;
      const h = this.scale.height;
      for (const p of this.petals) {
        p.wobble += dt * 22e-4;
        p.gfx.x += (p.vx + Math.sin(p.wobble) * 10) * (dt / 1e3);
        p.gfx.y += p.vy * (dt / 1e3);
        p.gfx.rotation += dt * 8e-4;
        if (p.gfx.x > w + 20) p.gfx.x = -20;
        if (p.gfx.y > h + 20) {
          p.gfx.y = -20;
          p.gfx.x = Math.random() * w;
        }
      }
      if (this.titleButterfly && this.titleButterfly.visible) {
        this.butterflyTime += dt * 2e-3;
        this.titleButterfly.x = w * 0.8 + Math.sin(this.butterflyTime * 0.7) * 55;
        this.titleButterfly.y = h * 0.26 + Math.cos(this.butterflyTime * 1.1) * 28;
        this.titleButterfly.rotation = Math.sin(this.butterflyTime * 1.4) * 0.16;
      }
      if (this.mochi) {
        this.mochi.update(dt);
      }
      if (this.activeTrap) {
        this.activeTrap.bobPhase += dt * 6e-3;
        this.activeTrap.sprite.angle = Math.sin(this.activeTrap.bobPhase) * 6;
      }
      if (this.screen !== "playing" || this.ui.isModalOpen()) return;
      if (this.phase === "peek") {
        this.peekRemainingMs -= dt;
        if (this.peekRemainingMs <= 0) {
          this.finishPeekPhase();
        }
        return;
      }
      if (this.phase === "resolving") {
        this.resolveDelayMs -= dt;
        if (this.resolveDelayMs <= 0 && this.resolveAction) {
          const fn = this.resolveAction;
          this.resolveAction = null;
          fn();
        }
        return;
      }
      if (this.phase === "active" && this.currentConfig?.twists.includes("traps") && !this.activeTrap) {
        this.trapCountdownMs -= dt;
        if (this.trapCountdownMs <= 0) {
          this.trapCountdownMs = this.currentConfig.trapIntervalMs;
          this.spawnTrap();
        }
      }
    }
    pollHardwareGamepad() {
      const pads = navigator.getGamepads?.();
      if (!pads) return;
      for (const pad of pads) {
        if (!pad) continue;
        const barkPressed = Boolean(pad.buttons[0]?.pressed || pad.buttons[2]?.pressed);
        if (barkPressed && !this.gamepadBarkWasDown) {
          if (this.screen === "title" && !this.ui.isModalOpen()) {
            this.startNewRun();
          } else if (this.screen === "playing") {
            this.triggerBark();
          }
        }
        this.gamepadBarkWasDown = barkPressed;
        break;
      }
    }
  };

  // src/ui.ts
  var GardenUI = class {
    cb;
    isCoarsePointer;
    toastTimer = null;
    lastMuted = false;
    lastTrapActive = false;
    lastConfig = null;
    lastFoundShopping = /* @__PURE__ */ new Set();
    lastRoundClearData = null;
    lastGameOverData = null;
    // Elements
    titleOverlay = document.getElementById("title-overlay");
    hudTop = document.getElementById("hud-top");
    hudBottom = document.getElementById("hud-bottom");
    modalHowto = document.getElementById("modal-howto");
    modalRoundClear = document.getElementById("modal-round-clear");
    modalGameOver = document.getElementById("modal-gameover");
    modalLeaderboard = document.getElementById("modal-leaderboard");
    valRound = document.getElementById("val-round");
    valSteps = document.getElementById("val-steps");
    pillSteps = document.getElementById("pill-steps");
    valScore = document.getElementById("val-score");
    valStreak = document.getElementById("val-streak");
    valSetting = document.getElementById("val-setting");
    valObjective = document.getElementById("val-objective");
    valTargets = document.getElementById("val-targets");
    btnStart = document.getElementById("btn-start");
    btnBark = document.getElementById("btn-bark");
    btnReady = document.getElementById("btn-ready");
    btnMute = document.getElementById("btn-mute");
    btnLangHud = document.getElementById("btn-lang-hud");
    btnLangTitle = document.getElementById("btn-lang-title");
    statusToast = document.getElementById("status-toast");
    titleBestStreak = document.getElementById("title-best-streak");
    titleAvgSteps = document.getElementById("title-avg-steps");
    titleBestScore = document.getElementById("title-best-score");
    rcTitle = document.getElementById("rc-title");
    rcSubtitle = document.getElementById("rc-subtitle");
    rcPoints = document.getElementById("rc-points");
    rcSteps = document.getElementById("rc-steps");
    rcStreak = document.getElementById("rc-streak");
    rcTotal = document.getElementById("rc-total");
    goSubtitle = document.getElementById("go-subtitle");
    goScore = document.getElementById("go-score");
    goStreak = document.getElementById("go-streak");
    goAvgSteps = document.getElementById("go-avg-steps");
    goBestStreak = document.getElementById("go-best-streak");
    lbDateLabel = document.getElementById("lb-date-label");
    lbTbody = document.getElementById("lb-tbody");
    inputNickname = document.getElementById("input-nickname");
    inGameplay = false;
    constructor(callbacks) {
      this.cb = callbacks;
      this.isCoarsePointer = window.matchMedia?.("(pointer: coarse)").matches ?? false;
      this.bindEvents();
      this.applyStaticTranslations();
      this.updateBarkLabel(false);
      onLangChange(() => {
        this.applyStaticTranslations();
        this.setMutedVisual(this.lastMuted);
        this.updateBarkLabel(this.lastTrapActive);
        if (this.lastConfig) {
          this.updateRoundBanner(this.lastConfig, this.lastFoundShopping);
        }
        if (this.lastRoundClearData && !this.modalRoundClear.classList.contains("hidden")) {
          this.showRoundClear(this.lastRoundClearData);
        }
        if (this.lastGameOverData && !this.modalGameOver.classList.contains("hidden")) {
          this.showGameOver(this.lastGameOverData);
        }
        if (!this.modalLeaderboard.classList.contains("hidden")) {
          this.lbDateLabel.textContent = getTodayLabel();
          this.renderLeaderboardRows(this.cb.onRequestLeaderboard());
        }
        this.cb.onLanguageChanged?.();
      });
    }
    setText(id, text) {
      const el = document.getElementById(id);
      if (el) el.textContent = text;
    }
    setHtml(id, html) {
      const el = document.getElementById(id);
      if (el) el.innerHTML = html;
    }
    applyStaticTranslations() {
      document.title = t("gameTitle");
      document.documentElement.lang = document.documentElement.lang || "zh-CN";
      this.setText("title-heading", t("gameTitle"));
      this.setText("title-subtitle", t("titleSubtitle"));
      this.setText("label-title-best-streak", t("bestStreak"));
      this.setText("label-title-avg-steps", t("avgStepsLeft"));
      this.setText("label-title-best-score", t("bestScore"));
      this.btnStart.textContent = t("playEndless");
      this.setText("btn-title-ranks", t("leaderboard"));
      this.setText("btn-title-howto", t("howToPlay"));
      this.setText("label-hud-round", t("hudRound"));
      this.setText("label-hud-steps", t("hudStepsLeft"));
      this.setText("label-hud-score", t("hudScore"));
      this.setText("label-hud-streak", t("hudStreak"));
      this.setText("btn-leaderboard", t("btnRanks"));
      this.setText("btn-howto", t("btnGuide"));
      this.btnReady.textContent = t("btnReady");
      const langLabel = `\u{1F310} ${t("btnLangToggle")}`;
      if (this.btnLangHud) {
        this.btnLangHud.textContent = langLabel;
        this.btnLangHud.title = t("btnLangAria");
        this.btnLangHud.setAttribute("aria-label", t("btnLangAria"));
      }
      if (this.btnLangTitle) {
        this.btnLangTitle.textContent = langLabel;
        this.btnLangTitle.title = t("btnLangAria");
        this.btnLangTitle.setAttribute("aria-label", t("btnLangAria"));
      }
      this.setText("howto-title", t("howToTitle"));
      this.setText("howto-subtitle", t("howToSubtitle"));
      this.setHtml("howto-step-1", `<strong>${t("howToStep1Title")}</strong> ${t("howToStep1Body")}`);
      this.setHtml("howto-step-2", `<strong>${t("howToStep2Title")}</strong> ${t("howToStep2Body")}`);
      this.setHtml("howto-step-3", `<strong>${t("howToStep3Title")}</strong> ${t("howToStep3Body")}`);
      this.setHtml("howto-step-4", `<strong>${t("howToStep4Title")}</strong> ${t("howToStep4Body")}`);
      this.setText("btn-close-howto", t("btnCloseHowTo"));
      this.setText("label-rc-points", t("rcPointsLabel"));
      this.setText("label-rc-steps", t("rcStepsLabel"));
      this.setText("label-rc-streak", t("rcStreakLabel"));
      this.setText("label-rc-total", t("rcTotalLabel"));
      this.setText("btn-next-round", t("btnNextRound"));
      this.setText("btn-rc-ranks", t("btnRanks"));
      this.setText("go-title", t("goTitle"));
      this.setText("label-go-score", t("goScoreLabel"));
      this.setText("label-go-streak", t("goStreakLabel"));
      this.setText("label-go-avg-steps", t("goAvgStepsLabel"));
      this.setText("label-go-best-streak", t("goBestStreakLabel"));
      this.setText("btn-play-again", t("btnPlayAgain"));
      this.setText("btn-go-ranks", t("btnDailyLeaderboard"));
      this.setText("lb-title", t("lbTitle"));
      this.setText("label-nickname", t("lbYourNickname"));
      this.inputNickname.placeholder = t("defaultNickname");
      this.setText("btn-save-nick", t("lbSave"));
      this.setText("lb-col-player", t("lbColPlayer"));
      this.setText("lb-col-streak", t("lbColStreak"));
      this.setText("lb-col-avg-steps", t("lbColAvgSteps"));
      this.setText("lb-col-score", t("lbColScore"));
      this.setText("btn-close-lb", t("btnBackToGarden"));
    }
    bindEvents() {
      this.btnStart.addEventListener("click", () => this.cb.onStartGame());
      const handleLangToggle = () => {
        toggleLang();
      };
      this.btnLangHud?.addEventListener("click", handleLangToggle);
      this.btnLangTitle?.addEventListener("click", handleLangToggle);
      document.getElementById("btn-title-ranks")?.addEventListener("click", () => this.openLeaderboard());
      document.getElementById("btn-title-howto")?.addEventListener("click", () => this.openHowTo());
      document.getElementById("btn-leaderboard")?.addEventListener("click", () => this.openLeaderboard());
      document.getElementById("btn-howto")?.addEventListener("click", () => this.openHowTo());
      this.btnMute.addEventListener("click", () => {
        const muted = this.cb.onToggleMute();
        this.setMutedVisual(muted);
      });
      this.btnBark.addEventListener("click", () => this.cb.onBark());
      this.btnReady.addEventListener("click", () => this.cb.onReadySkipPeek());
      document.getElementById("btn-close-howto")?.addEventListener("click", () => {
        this.modalHowto.classList.add("hidden");
        this.syncHudVisibility();
        this.cb.onCloseTutorial();
      });
      document.getElementById("btn-next-round")?.addEventListener("click", () => {
        this.modalRoundClear.classList.add("hidden");
        this.syncHudVisibility();
        this.cb.onNextRound();
      });
      document.getElementById("btn-rc-ranks")?.addEventListener("click", () => this.openLeaderboard());
      document.getElementById("btn-play-again")?.addEventListener("click", () => {
        this.modalGameOver.classList.add("hidden");
        this.syncHudVisibility();
        this.cb.onPlayAgain();
      });
      document.getElementById("btn-go-ranks")?.addEventListener("click", () => this.openLeaderboard());
      document.getElementById("btn-close-lb")?.addEventListener("click", () => {
        this.modalLeaderboard.classList.add("hidden");
        this.syncHudVisibility();
      });
      const saveNick = () => {
        const val = this.inputNickname.value.trim();
        this.cb.onSaveNickname(val);
        this.renderLeaderboardRows(this.cb.onRequestLeaderboard());
        this.showToast(t("toastNicknameSaved"), 1600);
      };
      document.getElementById("btn-save-nick")?.addEventListener("click", saveNick);
      this.inputNickname.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          saveNick();
        }
      });
    }
    setMutedVisual(muted) {
      this.lastMuted = muted;
      this.btnMute.textContent = muted ? t("btnMuted") : t("btnSound");
    }
    syncTitleStats(record) {
      this.titleBestStreak.textContent = String(record.bestStreak);
      this.titleAvgSteps.textContent = getAverageSteps(record).toFixed(1);
      this.titleBestScore.textContent = record.bestScore.toLocaleString();
      this.inputNickname.value = sanitizeNickname(record.nickname);
    }
    syncHudVisibility() {
      const showHud = this.inGameplay && !this.isModalOpen();
      this.hudTop.classList.toggle("hidden", !showHud);
      this.hudBottom.classList.toggle("hidden", !showHud);
    }
    showTitle(record) {
      this.inGameplay = false;
      this.syncTitleStats(record);
      this.titleOverlay.classList.remove("hidden");
      this.modalRoundClear.classList.add("hidden");
      this.modalGameOver.classList.add("hidden");
      this.syncHudVisibility();
    }
    showGameplay() {
      this.inGameplay = true;
      this.titleOverlay.classList.add("hidden");
      this.modalRoundClear.classList.add("hidden");
      this.modalGameOver.classList.add("hidden");
      this.syncHudVisibility();
    }
    openHowTo() {
      this.modalHowto.classList.remove("hidden");
      this.syncHudVisibility();
    }
    isModalOpen() {
      return !this.modalHowto.classList.contains("hidden") || !this.modalLeaderboard.classList.contains("hidden") || !this.modalRoundClear.classList.contains("hidden") || !this.modalGameOver.classList.contains("hidden");
    }
    updateHudStats(round, stepsLeft, score, streak) {
      this.valRound.textContent = String(round);
      this.valSteps.textContent = String(Math.max(0, stepsLeft));
      this.valScore.textContent = score.toLocaleString();
      this.valStreak.textContent = String(streak);
      if (stepsLeft <= 3) {
        this.pillSteps.classList.add("steps-low");
      } else {
        this.pillSteps.classList.remove("steps-low");
      }
    }
    updateRoundBanner(config, foundShoppingItems) {
      this.lastConfig = config;
      this.lastFoundShopping = new Set(foundShoppingItems);
      const settingLabel = getSettingLabel(config.setting);
      const modeLabel = getModeLabel(config.mode);
      const objectiveText = getObjectiveText(config.mode, config.trailLength);
      this.valSetting.textContent = `${settingLabel} \u2022 ${modeLabel}`;
      const chips = [];
      if (config.twists.includes("mirror")) {
        chips.push(`<span class="twist-chip alert">${getTwistLabel("mirror")}</span>`);
      }
      if (config.twists.includes("decoys")) {
        chips.push(`<span class="twist-chip">${getTwistLabel("decoys")}</span>`);
      }
      if (config.twists.includes("traps")) {
        chips.push(`<span class="twist-chip">${getTwistLabel("traps")}</span>`);
      }
      if (config.twists.includes("breeze")) {
        chips.push(`<span class="twist-chip">${getTwistLabel("breeze")}</span>`);
      }
      this.valObjective.innerHTML = `${objectiveText}${chips.length ? " " + chips.join(" ") : ""}`;
      if (config.mode === "shopping" && config.shoppingTargets.length > 0) {
        this.valTargets.classList.remove("hidden");
        this.valTargets.innerHTML = config.shoppingTargets.map((key) => {
          const found = foundShoppingItems.has(key);
          return `<span class="target-badge${found ? " found" : ""}"><img src="assets/sprites/${key}.png" alt="" />${getItemLabel(key)}</span>`;
        }).join("");
      } else {
        this.valTargets.classList.add("hidden");
        this.valTargets.innerHTML = "";
      }
    }
    setPeekState(isPeeking) {
      if (isPeeking) {
        this.btnReady.classList.remove("hidden");
        this.btnBark.classList.add("hidden");
      } else {
        this.btnReady.classList.add("hidden");
        this.btnBark.classList.remove("hidden");
      }
    }
    updateBarkLabel(trapActive) {
      this.lastTrapActive = trapActive;
      const shortcut = this.isCoarsePointer ? "" : t("shortcutSpace");
      if (trapActive) {
        this.btnBark.textContent = `${t("btnBarkUrgent")}${shortcut}`;
        this.btnBark.classList.add("bark-urgent");
      } else {
        this.btnBark.textContent = `${t("btnBark")}${shortcut}`;
        this.btnBark.classList.remove("bark-urgent");
      }
    }
    showToast(message, durationMs = 2200) {
      this.statusToast.textContent = message;
      this.statusToast.classList.remove("hidden");
      if (this.toastTimer !== null) {
        window.clearTimeout(this.toastTimer);
      }
      this.toastTimer = window.setTimeout(() => {
        this.statusToast.classList.add("hidden");
        this.toastTimer = null;
      }, durationMs);
    }
    showRoundClear(data) {
      this.lastRoundClearData = data;
      const praises = t("praises");
      this.rcTitle.textContent = praises[(data.roundNumber - 1) % praises.length];
      this.rcSubtitle.textContent = formatRoundClearSubtitle(data.roundNumber, data.setting);
      this.rcPoints.textContent = `+${data.roundPoints.toLocaleString()}`;
      this.rcSteps.textContent = String(data.remainingSteps);
      this.rcStreak.textContent = formatStreakValue(data.streak);
      this.rcTotal.textContent = data.totalScore.toLocaleString();
      this.modalRoundClear.classList.remove("hidden");
      this.syncHudVisibility();
    }
    showGameOver(data) {
      this.lastGameOverData = data;
      this.goSubtitle.textContent = formatGameOverSubtitle(data.roundNumber);
      this.goScore.textContent = data.finalScore.toLocaleString();
      this.goStreak.textContent = String(data.runStreak);
      this.goAvgSteps.textContent = data.avgRemainingSteps.toFixed(1);
      this.goBestStreak.textContent = String(data.bestStreak);
      this.modalGameOver.classList.remove("hidden");
      this.syncHudVisibility();
    }
    openLeaderboard() {
      this.lbDateLabel.textContent = getTodayLabel();
      const entries = this.cb.onRequestLeaderboard();
      this.renderLeaderboardRows(entries);
      this.modalLeaderboard.classList.remove("hidden");
      this.syncHudVisibility();
    }
    renderLeaderboardRows(entries) {
      this.lbTbody.innerHTML = entries.map(
        (entry, i) => `
      <tr class="${entry.isPlayer ? "is-player" : ""}">
        <td>${i + 1}</td>
        <td>${entry.name}</td>
        <td class="num">${entry.streak}</td>
        <td class="num">${entry.avgSteps.toFixed(1)}</td>
        <td class="num">${entry.score.toLocaleString()}</td>
      </tr>`
      ).join("");
    }
  };

  // src/main.ts
  async function bootstrap() {
    document.documentElement.lang = getLang() === "zh" ? "zh-CN" : "en";
    if (document.fonts?.ready) {
      await document.fonts.ready.catch(() => {
      });
    }
    const audio = new GardenAudio();
    const record = await loadPlayerRecord();
    const scene = new GardenScene();
    const ui = new GardenUI({
      onStartGame: () => scene.startNewRun(),
      onBark: () => scene.triggerBark(),
      onReadySkipPeek: () => scene.skipPeek(),
      onNextRound: () => scene.advanceToNextRound(),
      onPlayAgain: () => scene.startNewRun(),
      onToggleMute: () => audio.toggleMute(),
      onSaveNickname: (nickname) => scene.updateNickname(nickname),
      onRequestLeaderboard: () => scene.getLeaderboardEntries(),
      onCloseTutorial: () => audio.play("click"),
      onLanguageChanged: () => audio.play("click")
    });
    ui.setMutedVisual(audio.isMuted());
    scene.initDependencies(audio, ui, record);
    bindRecordAutoSave(() => record);
    const phaserGame = new import_phaser3.default.Game({
      type: import_phaser3.default.AUTO,
      parent: "game-container",
      backgroundColor: "#e9dec7",
      scale: {
        mode: import_phaser3.default.Scale.RESIZE,
        width: window.innerWidth,
        height: window.innerHeight
      },
      render: {
        antialias: true,
        mipmapFilter: "LINEAR_MIPMAP_LINEAR",
        pixelArt: false,
        roundPixels: false
      },
      scene: [scene]
    });
    phaserGame.events.once("ready", () => {
      const canvas = phaserGame.canvas;
      canvas?.addEventListener("webglcontextlost", (e) => {
        e.preventDefault();
      });
    });
    const handle = {
      get state() {
        return scene.getPublicState();
      },
      sim(seconds) {
        scene.stepSimulation(seconds);
      },
      pause() {
        phaserGame.scene.pause("GardenScene");
      },
      resume() {
        phaserGame.scene.resume("GardenScene");
      },
      startGame() {
        scene.startNewRun();
      },
      bark() {
        scene.triggerBark();
      },
      setLang(lang) {
        setLang(lang, true);
      }
    };
    window.game = handle;
  }
  void bootstrap();
})();
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vdG1wL3BmLWJ1aWxkLXBoYXNlci1zaGltLUlNMGpxbC9waGFzZXItZ2xvYmFsLXNoaW0uY2pzIiwgIi4uL3NyYy9tYWluLnRzIiwgIi4uLy4uL29wdC9waWxsb3dmb3J0L3dlYi1raXQvcGxhdGZvcm0udHMiLCAiLi4vLi4vb3B0L3BpbGxvd2ZvcnQvd2ViLWtpdC9hdWRpby50cyIsICIuLi9zcmMvYXVkaW8udHMiLCAiLi4vc3JjL2kxOG4udHMiLCAiLi4vc3JjL3NjZW5lcy9HYXJkZW5TY2VuZS50cyIsICIuLi9zcmMvbW9jaGlDb21wYW5pb24udHMiLCAiLi4vc3JjL3JvdW5kR2VuZXJhdG9yLnRzIiwgIi4uL3NyYy9zdG9yYWdlLnRzIiwgIi4uL3NyYy91aS50cyJdLAogICJzb3VyY2VzQ29udGVudCI6IFsibW9kdWxlLmV4cG9ydHMgPSBnbG9iYWxUaGlzLlBoYXNlcjtcbiIsICJpbXBvcnQgUGhhc2VyIGZyb20gJ3BoYXNlcic7XG5pbXBvcnQgeyBHYXJkZW5BdWRpbyB9IGZyb20gJy4vYXVkaW8nO1xuaW1wb3J0IHsgZ2V0TGFuZywgc2V0TGFuZyB9IGZyb20gJy4vaTE4bic7XG5pbXBvcnQgeyBHYXJkZW5TY2VuZSB9IGZyb20gJy4vc2NlbmVzL0dhcmRlblNjZW5lJztcbmltcG9ydCB7IGJpbmRSZWNvcmRBdXRvU2F2ZSwgbG9hZFBsYXllclJlY29yZCB9IGZyb20gJy4vc3RvcmFnZSc7XG5pbXBvcnQgdHlwZSB7IEdhbWVIYW5kbGUsIFBsYXllclJlY29yZCB9IGZyb20gJy4vdHlwZXMnO1xuaW1wb3J0IHsgR2FyZGVuVUkgfSBmcm9tICcuL3VpJztcblxuYXN5bmMgZnVuY3Rpb24gYm9vdHN0cmFwKCk6IFByb21pc2U8dm9pZD4ge1xuICAvLyBTeW5jIGluaXRpYWwgZGV0ZWN0ZWQgbGFuZ3VhZ2UgKDxodG1sIGxhbmc+ICYgdGl0bGUpXG4gIGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5sYW5nID0gZ2V0TGFuZygpID09PSAnemgnID8gJ3poLUNOJyA6ICdlbic7XG5cbiAgLy8gV2FpdCBmb3IgY3VyYXRlZCBvZmZsaW5lIE9GTCBmb250cyBiZWZvcmUgcmVuZGVyaW5nIGNhbnZhcy9IVUQgdGV4dFxuICBpZiAoZG9jdW1lbnQuZm9udHM/LnJlYWR5KSB7XG4gICAgYXdhaXQgZG9jdW1lbnQuZm9udHMucmVhZHkuY2F0Y2goKCkgPT4ge30pO1xuICB9XG5cbiAgY29uc3QgYXVkaW8gPSBuZXcgR2FyZGVuQXVkaW8oKTtcbiAgY29uc3QgcmVjb3JkOiBQbGF5ZXJSZWNvcmQgPSBhd2FpdCBsb2FkUGxheWVyUmVjb3JkKCk7XG4gIGNvbnN0IHNjZW5lID0gbmV3IEdhcmRlblNjZW5lKCk7XG5cbiAgY29uc3QgdWkgPSBuZXcgR2FyZGVuVUkoe1xuICAgIG9uU3RhcnRHYW1lOiAoKSA9PiBzY2VuZS5zdGFydE5ld1J1bigpLFxuICAgIG9uQmFyazogKCkgPT4gc2NlbmUudHJpZ2dlckJhcmsoKSxcbiAgICBvblJlYWR5U2tpcFBlZWs6ICgpID0+IHNjZW5lLnNraXBQZWVrKCksXG4gICAgb25OZXh0Um91bmQ6ICgpID0+IHNjZW5lLmFkdmFuY2VUb05leHRSb3VuZCgpLFxuICAgIG9uUGxheUFnYWluOiAoKSA9PiBzY2VuZS5zdGFydE5ld1J1bigpLFxuICAgIG9uVG9nZ2xlTXV0ZTogKCkgPT4gYXVkaW8udG9nZ2xlTXV0ZSgpLFxuICAgIG9uU2F2ZU5pY2tuYW1lOiAobmlja25hbWUpID0+IHNjZW5lLnVwZGF0ZU5pY2tuYW1lKG5pY2tuYW1lKSxcbiAgICBvblJlcXVlc3RMZWFkZXJib2FyZDogKCkgPT4gc2NlbmUuZ2V0TGVhZGVyYm9hcmRFbnRyaWVzKCksXG4gICAgb25DbG9zZVR1dG9yaWFsOiAoKSA9PiBhdWRpby5wbGF5KCdjbGljaycpLFxuICAgIG9uTGFuZ3VhZ2VDaGFuZ2VkOiAoKSA9PiBhdWRpby5wbGF5KCdjbGljaycpLFxuICB9KTtcblxuICB1aS5zZXRNdXRlZFZpc3VhbChhdWRpby5pc011dGVkKCkpO1xuICBzY2VuZS5pbml0RGVwZW5kZW5jaWVzKGF1ZGlvLCB1aSwgcmVjb3JkKTtcbiAgYmluZFJlY29yZEF1dG9TYXZlKCgpID0+IHJlY29yZCk7XG5cbiAgY29uc3QgcGhhc2VyR2FtZSA9IG5ldyBQaGFzZXIuR2FtZSh7XG4gICAgdHlwZTogUGhhc2VyLkFVVE8sXG4gICAgcGFyZW50OiAnZ2FtZS1jb250YWluZXInLFxuICAgIGJhY2tncm91bmRDb2xvcjogJyNlOWRlYzcnLFxuICAgIHNjYWxlOiB7XG4gICAgICBtb2RlOiBQaGFzZXIuU2NhbGUuUkVTSVpFLFxuICAgICAgd2lkdGg6IHdpbmRvdy5pbm5lcldpZHRoLFxuICAgICAgaGVpZ2h0OiB3aW5kb3cuaW5uZXJIZWlnaHQsXG4gICAgfSxcbiAgICByZW5kZXI6IHtcbiAgICAgIGFudGlhbGlhczogdHJ1ZSxcbiAgICAgIG1pcG1hcEZpbHRlcjogJ0xJTkVBUl9NSVBNQVBfTElORUFSJyxcbiAgICAgIHBpeGVsQXJ0OiBmYWxzZSxcbiAgICAgIHJvdW5kUGl4ZWxzOiBmYWxzZSxcbiAgICB9LFxuICAgIHNjZW5lOiBbc2NlbmVdLFxuICB9KTtcblxuICAvLyBIYW5kbGUgV2ViR0wgY29udGV4dCBsb3NzIGdyYWNlZnVsbHlcbiAgcGhhc2VyR2FtZS5ldmVudHMub25jZSgncmVhZHknLCAoKSA9PiB7XG4gICAgY29uc3QgY2FudmFzID0gcGhhc2VyR2FtZS5jYW52YXM7XG4gICAgY2FudmFzPy5hZGRFdmVudExpc3RlbmVyKCd3ZWJnbGNvbnRleHRsb3N0JywgKGUpID0+IHtcbiAgICAgIGUucHJldmVudERlZmF1bHQoKTtcbiAgICB9KTtcbiAgfSk7XG5cbiAgLy8gUmVnaXN0ZXIgZGV0ZXJtaW5pc3RpYyB3aW5kb3cuZ2FtZSBoYW5kbGUgZm9yIHBsYXl0ZXN0aW5nICYgaW5zcGVjdGlvblxuICBjb25zdCBoYW5kbGU6IEdhbWVIYW5kbGUgPSB7XG4gICAgZ2V0IHN0YXRlKCkge1xuICAgICAgcmV0dXJuIHNjZW5lLmdldFB1YmxpY1N0YXRlKCk7XG4gICAgfSxcbiAgICBzaW0oc2Vjb25kczogbnVtYmVyKSB7XG4gICAgICBzY2VuZS5zdGVwU2ltdWxhdGlvbihzZWNvbmRzKTtcbiAgICB9LFxuICAgIHBhdXNlKCkge1xuICAgICAgcGhhc2VyR2FtZS5zY2VuZS5wYXVzZSgnR2FyZGVuU2NlbmUnKTtcbiAgICB9LFxuICAgIHJlc3VtZSgpIHtcbiAgICAgIHBoYXNlckdhbWUuc2NlbmUucmVzdW1lKCdHYXJkZW5TY2VuZScpO1xuICAgIH0sXG4gICAgc3RhcnRHYW1lKCkge1xuICAgICAgc2NlbmUuc3RhcnROZXdSdW4oKTtcbiAgICB9LFxuICAgIGJhcmsoKSB7XG4gICAgICBzY2VuZS50cmlnZ2VyQmFyaygpO1xuICAgIH0sXG4gICAgc2V0TGFuZyhsYW5nOiAnemgnIHwgJ2VuJykge1xuICAgICAgc2V0TGFuZyhsYW5nLCB0cnVlKTtcbiAgICB9LFxuICB9O1xuXG4gIHdpbmRvdy5nYW1lID0gaGFuZGxlO1xufVxuXG52b2lkIGJvb3RzdHJhcCgpO1xuIiwgIi8qKlxuICogQGZpbGVvdmVydmlldyBQbGF0Zm9ybSBzdG9yYWdlLCBhdXRvLXNhdmUsIGFuZCB0b3VjaC1nYW1lcGFkIGhlbHBlcnMgZm9yXG4gKiBQaWxsb3dmb3J0IFdlYiBnYW1lcy5cbiAqXG4gKiBXcmFwcyBgd2luZG93LnBpbGxvd2ZvcnQ/LnN0b3JhZ2VgICh3aXRoIGEgc2FmZSBgbG9jYWxTdG9yYWdlYCBmYWxsYmFjayBmb3JcbiAqIGxvY2FsIHBsYXl0ZXN0cyBhbmQgc3RhbmRhbG9uZSBwcmV2aWV3cykgYW5kIGB3aW5kb3cucGlsbG93Zm9ydD8uZ2FtZXBhZGBcbiAqIHNvIGdhbWVzIGRvIG5vdCBuZWVkIHRvIHJlLWltcGxlbWVudCBwZXJzaXN0ZW5jZSBwbHVtYmluZyBvciByZWFkIFNESyBgLmQudHNgXG4gKiBmaWxlcyBvbiBldmVyeSBidWlsZC5cbiAqL1xuXG4vKiogQSB0b3VjaC1nYW1lcGFkIGJ1dHRvbiBzcGVjIG1hdGNoaW5nIGBwaWxsb3dmb3J0L2dhbWVwYWQuZC50c2AuICovXG5leHBvcnQgdHlwZSBHYW1lcGFkQnV0dG9uID0gdHJ1ZSB8IHN0cmluZyB8IHtsYWJlbDogc3RyaW5nOyBrZXk6IHN0cmluZ307XG5cbi8qKiBUb3VjaC1nYW1lcGFkIGNvbnRyb2wgbGF5b3V0IG1hdGNoaW5nIGBwaWxsb3dmb3J0L2dhbWVwYWQuZC50c2AuICovXG5leHBvcnQgaW50ZXJmYWNlIEdhbWVwYWRDb250cm9scyB7XG4gIGRwYWQ/OiB0cnVlIHwgJ2Fycm93cycgfCAnd2FzZCc7XG4gIGE/OiBHYW1lcGFkQnV0dG9uO1xuICBiPzogR2FtZXBhZEJ1dHRvbjtcbiAgeD86IEdhbWVwYWRCdXR0b247XG4gIHk/OiBHYW1lcGFkQnV0dG9uO1xuICBsb29rPzogKGR4OiBudW1iZXIsIGR5OiBudW1iZXIpID0+IHZvaWQ7XG4gIHpvb20/OiB0cnVlO1xufVxuXG4vKiogT3B0aW9ucyBmb3IgcmVnaXN0ZXJBdXRvU2F2ZSgpLCBtYXRjaGluZyBgcGlsbG93Zm9ydC9zdG9yYWdlLmQudHNgLiAqL1xuZXhwb3J0IGludGVyZmFjZSBBdXRvU2F2ZU9wdGlvbnMge1xuICAvKiogUGVyaW9kaWMgc2F2ZSBpbnRlcnZhbCBpbiBtcyAoZGVmYXVsdCAxMDAwMCwgbWluIDEwMDA7IDAgZGlzYWJsZXMpLiAqL1xuICBpbnRlcnZhbE1zPzogbnVtYmVyO1xuICAvKiogV2hlbiBzZXQsIHBlcnNpc3RzIHRoZSBjYWxsYmFjaydzIHJldHVybiB2YWx1ZSB1bmRlciB0aGlzIHNpbmdsZSBrZXkuICovXG4gIGtleT86IHN0cmluZztcbn1cblxuLyoqIENhbGxiYWNrIHBhc3NlZCB0byByZWdpc3RlckF1dG9TYXZlKCkuICovXG5leHBvcnQgdHlwZSBBdXRvU2F2ZUNhbGxiYWNrID0gKFxuICByZWFzb246IHN0cmluZyxcbikgPT5cbiAgfCBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPlxuICB8IHVua25vd25cbiAgfCB2b2lkXG4gIHwgUHJvbWlzZTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB8IHVua25vd24gfCB2b2lkPjtcblxuaW50ZXJmYWNlIFBpbGxvd2ZvcnRTdG9yYWdlIHtcbiAgZ2V0PFQgPSB1bmtub3duPihrZXk6IHN0cmluZywgZGVmYXVsdFZhbHVlPzogVCk6IFByb21pc2U8VCB8IG51bGw+O1xuICBzZXQ8VD4oa2V5OiBzdHJpbmcsIHZhbHVlOiBUKTogUHJvbWlzZTxUPjtcbiAgZGVsZXRlKGtleTogc3RyaW5nKTogUHJvbWlzZTx2b2lkPjtcbiAgb25BdXRvU2F2ZShjYWxsYmFjazogQXV0b1NhdmVDYWxsYmFjaywgb3B0aW9ucz86IEF1dG9TYXZlT3B0aW9ucyk6ICgpID0+IHZvaWQ7XG59XG5cbmludGVyZmFjZSBQaWxsb3dmb3J0R2xvYmFsIHtcbiAgc3RvcmFnZT86IFBpbGxvd2ZvcnRTdG9yYWdlO1xuICBnYW1lcGFkPzoge1xuICAgIHNldENvbnRyb2xzKGNvbnRyb2xzOiBHYW1lcGFkQ29udHJvbHMgfCBudWxsKTogdm9pZDtcbiAgfTtcbn1cblxuLyoqXG4gKiBNYXggdGltZSAobXMpIHRvIHdhaXQgZm9yIHRoZSBwYXJlbnQtZnJhbWUgc3RvcmFnZSBicmlkZ2UgYmVmb3JlIGZhbGxpbmcgYmFja1xuICogdG8gYGxvY2FsU3RvcmFnZWAuIFByZXZlbnRzIDE1cyBmcmVlemVzIHdoZW4gYSBnYW1lIGlzIGVtYmVkZGVkIGluIGFuIGlmcmFtZVxuICogd2l0aG91dCBQaWxsb3dmb3J0J3Mgc3RvcmFnZSBob3N0IChlLmcuIFppcGxpbmUgU3hTIG9yIENyb3dkUGl4KS5cbiAqL1xuY29uc3QgSE9TVF9TVE9SQUdFX1RJTUVPVVRfTVMgPSAyMDAwO1xuXG4vKiogU3RvcmFnZSBpbnN0YW5jZXMgdGhhdCB0aW1lZCBvdXQgd2l0aCBubyBob3N0IHJlc3BvbmRlciAoY2lyY3VpdCBicmVha2VyKS4gKi9cbmNvbnN0IHRpbWVkT3V0U3RvcmFnZXMgPSBuZXcgV2Vha1NldDxQaWxsb3dmb3J0U3RvcmFnZT4oKTtcblxuZnVuY3Rpb24gZ2V0UGlsbG93Zm9ydCgpOiBQaWxsb3dmb3J0R2xvYmFsIHwgdW5kZWZpbmVkIHtcbiAgcmV0dXJuIChnbG9iYWxUaGlzIGFzIHtwaWxsb3dmb3J0PzogUGlsbG93Zm9ydEdsb2JhbH0pLnBpbGxvd2ZvcnQ7XG59XG5cbmZ1bmN0aW9uIGNhbGxIb3N0U3RvcmFnZTxUPihcbiAgc3RvcmFnZTogUGlsbG93Zm9ydFN0b3JhZ2UsXG4gIGZuOiAoKSA9PiBQcm9taXNlPFQ+LFxuKTogUHJvbWlzZTxUPiB7XG4gIGlmICh0aW1lZE91dFN0b3JhZ2VzLmhhcyhzdG9yYWdlKSkge1xuICAgIHJldHVybiBQcm9taXNlLnJlamVjdChuZXcgRXJyb3IoJ0hvc3Qgc3RvcmFnZSB0aW1lZCBvdXQnKSk7XG4gIH1cbiAgcmV0dXJuIG5ldyBQcm9taXNlPFQ+KChyZXNvbHZlLCByZWplY3QpID0+IHtcbiAgICBsZXQgc2V0dGxlZCA9IGZhbHNlO1xuICAgIGNvbnN0IHRpbWVyID0gc2V0VGltZW91dCgoKSA9PiB7XG4gICAgICBpZiAoc2V0dGxlZCkgcmV0dXJuO1xuICAgICAgc2V0dGxlZCA9IHRydWU7XG4gICAgICB0aW1lZE91dFN0b3JhZ2VzLmFkZChzdG9yYWdlKTtcbiAgICAgIGNvbnNvbGUud2FybihcbiAgICAgICAgJ1t3ZWIta2l0XSBob3N0IHN0b3JhZ2UgdGltZWQgb3V0OyBmYWxsaW5nIGJhY2sgdG8gbG9jYWxTdG9yYWdlIGZvciB0aGlzIHNlc3Npb24uJyxcbiAgICAgICk7XG4gICAgICByZWplY3QobmV3IEVycm9yKCdIb3N0IHN0b3JhZ2UgdGltZWQgb3V0JykpO1xuICAgIH0sIEhPU1RfU1RPUkFHRV9USU1FT1VUX01TKTtcblxuICAgIFByb21pc2UucmVzb2x2ZSgpXG4gICAgICAudGhlbihmbilcbiAgICAgIC50aGVuKFxuICAgICAgICAodmFsdWUpID0+IHtcbiAgICAgICAgICBjbGVhclRpbWVvdXQodGltZXIpO1xuICAgICAgICAgIGlmICghc2V0dGxlZCkge1xuICAgICAgICAgICAgc2V0dGxlZCA9IHRydWU7XG4gICAgICAgICAgICByZXNvbHZlKHZhbHVlKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICAgIChlcnIpID0+IHtcbiAgICAgICAgICBjbGVhclRpbWVvdXQodGltZXIpO1xuICAgICAgICAgIGlmICghc2V0dGxlZCkge1xuICAgICAgICAgICAgc2V0dGxlZCA9IHRydWU7XG4gICAgICAgICAgICByZWplY3QoZXJyKTtcbiAgICAgICAgICB9XG4gICAgICAgIH0sXG4gICAgICApO1xuICB9KTtcbn1cblxuZnVuY3Rpb24gcmVhZExvY2FsU3RvcmFnZTxUPihrZXk6IHN0cmluZywgZGVmYXVsdFZhbHVlOiBUKTogVCB7XG4gIHRyeSB7XG4gICAgY29uc3QgcmF3ID0gZ2xvYmFsVGhpcy5sb2NhbFN0b3JhZ2U/LmdldEl0ZW0oa2V5KTtcbiAgICBpZiAocmF3ID09PSBudWxsIHx8IHJhdyA9PT0gdW5kZWZpbmVkKSByZXR1cm4gZGVmYXVsdFZhbHVlO1xuICAgIHJldHVybiBKU09OLnBhcnNlKHJhdykgYXMgVDtcbiAgfSBjYXRjaCB7XG4gICAgcmV0dXJuIGRlZmF1bHRWYWx1ZTtcbiAgfVxufVxuXG5mdW5jdGlvbiB3cml0ZUxvY2FsU3RvcmFnZShrZXk6IHN0cmluZywgdmFsdWU6IHVua25vd24pOiB2b2lkIHtcbiAgdHJ5IHtcbiAgICBpZiAodmFsdWUgPT09IHVuZGVmaW5lZCkge1xuICAgICAgZ2xvYmFsVGhpcy5sb2NhbFN0b3JhZ2U/LnJlbW92ZUl0ZW0oa2V5KTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgY29uc3Qgc2VyaWFsaXplZCA9IEpTT04uc3RyaW5naWZ5KHZhbHVlKTtcbiAgICBpZiAoc2VyaWFsaXplZCAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICBnbG9iYWxUaGlzLmxvY2FsU3RvcmFnZT8uc2V0SXRlbShrZXksIHNlcmlhbGl6ZWQpO1xuICAgIH1cbiAgfSBjYXRjaCB7XG4gICAgLy8gT3BhcXVlIGJsb2I6IGlmcmFtZXMgYW5kIHF1b3RhIGVycm9ycyB0aHJvdzsgaWdub3JlIHNhZmVseS5cbiAgfVxufVxuXG4vKipcbiAqIFJlYWRzIHBlcnNpc3RlZCBKU09OIGZvciBga2V5YCwgZmFsbGluZyBiYWNrIHRvIGBsb2NhbFN0b3JhZ2VgIGFuZCB0aGVuXG4gKiBgZGVmYXVsdFZhbHVlYCB3aGVuIG1pc3Npbmcgb3IgdW5yZWFkYWJsZS5cbiAqL1xuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIGxvYWRTdGF0ZTxUPihrZXk6IHN0cmluZywgZGVmYXVsdFZhbHVlOiBUKTogUHJvbWlzZTxUPiB7XG4gIGNvbnN0IHN0b3JhZ2UgPSBnZXRQaWxsb3dmb3J0KCk/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlPy5nZXQpIHtcbiAgICB0cnkge1xuICAgICAgY29uc3QgdmFsdWUgPSBhd2FpdCBjYWxsSG9zdFN0b3JhZ2Uoc3RvcmFnZSwgKCkgPT5cbiAgICAgICAgc3RvcmFnZS5nZXQ8VD4oa2V5LCBkZWZhdWx0VmFsdWUpLFxuICAgICAgKTtcbiAgICAgIHJldHVybiB2YWx1ZSA9PT0gbnVsbCB8fCB2YWx1ZSA9PT0gdW5kZWZpbmVkID8gZGVmYXVsdFZhbHVlIDogdmFsdWU7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBGYWxsIHRocm91Z2ggdG8gbG9jYWxTdG9yYWdlIGZhbGxiYWNrLlxuICAgIH1cbiAgfVxuICByZXR1cm4gcmVhZExvY2FsU3RvcmFnZShrZXksIGRlZmF1bHRWYWx1ZSk7XG59XG5cbi8qKlxuICogUGVyc2lzdHMgSlNPTi1zZXJpYWxpemFibGUgYHZhbHVlYCB1bmRlciBga2V5YCB2aWEgcGxhdGZvcm0gc3RvcmFnZSwgZmFsbGluZ1xuICogYmFjayB0byBgbG9jYWxTdG9yYWdlYC4gTmV2ZXIgdGhyb3dzIG9uIHN0b3JhZ2UgdW5hdmFpbGFiaWxpdHkuXG4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBzYXZlU3RhdGU8VD4oa2V5OiBzdHJpbmcsIHZhbHVlOiBUKTogUHJvbWlzZTxUPiB7XG4gIGNvbnN0IHN0b3JhZ2UgPSBnZXRQaWxsb3dmb3J0KCk/LnN0b3JhZ2U7XG4gIGlmIChzdG9yYWdlPy5zZXQpIHtcbiAgICB0cnkge1xuICAgICAgcmV0dXJuIGF3YWl0IGNhbGxIb3N0U3RvcmFnZShzdG9yYWdlLCAoKSA9PiBzdG9yYWdlLnNldChrZXksIHZhbHVlKSk7XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBGYWxsIHRocm91Z2ggdG8gbG9jYWxTdG9yYWdlIGZhbGxiYWNrLlxuICAgIH1cbiAgfVxuICB3cml0ZUxvY2FsU3RvcmFnZShrZXksIHZhbHVlKTtcbiAgcmV0dXJuIHZhbHVlO1xufVxuXG4vKiogRGVsZXRlcyBga2V5YCBmcm9tIHBsYXRmb3JtIHN0b3JhZ2UgKG9yIGBsb2NhbFN0b3JhZ2VgIGZhbGxiYWNrKS4gKi9cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBkZWxldGVTdGF0ZShrZXk6IHN0cmluZyk6IFByb21pc2U8dm9pZD4ge1xuICBjb25zdCBzdG9yYWdlID0gZ2V0UGlsbG93Zm9ydCgpPy5zdG9yYWdlO1xuICBpZiAoc3RvcmFnZT8uZGVsZXRlKSB7XG4gICAgdHJ5IHtcbiAgICAgIGF3YWl0IGNhbGxIb3N0U3RvcmFnZShzdG9yYWdlLCAoKSA9PiBzdG9yYWdlLmRlbGV0ZShrZXkpKTtcbiAgICAgIHJldHVybjtcbiAgICB9IGNhdGNoIHtcbiAgICAgIC8vIEZhbGwgdGhyb3VnaCB0byBsb2NhbFN0b3JhZ2UgZmFsbGJhY2suXG4gICAgfVxuICB9XG4gIHRyeSB7XG4gICAgZ2xvYmFsVGhpcy5sb2NhbFN0b3JhZ2U/LnJlbW92ZUl0ZW0oa2V5KTtcbiAgfSBjYXRjaCB7XG4gICAgLy8gSWdub3JlIGluIG9wYXF1ZSBpZnJhbWVzLlxuICB9XG59XG5cbmZ1bmN0aW9uIG1pcnJvckF1dG9TYXZlVG9Mb2NhbFN0b3JhZ2UoXG4gIGRhdGE6IHVua25vd24sXG4gIG9wdGlvbnM6IEF1dG9TYXZlT3B0aW9ucyxcbik6IHZvaWQge1xuICBpZiAoZGF0YSA9PT0gdW5kZWZpbmVkIHx8IGRhdGEgPT09IG51bGwpIHJldHVybjtcbiAgaWYgKG9wdGlvbnMua2V5KSB7XG4gICAgd3JpdGVMb2NhbFN0b3JhZ2Uob3B0aW9ucy5rZXksIGRhdGEpO1xuICB9IGVsc2UgaWYgKHR5cGVvZiBkYXRhID09PSAnb2JqZWN0JyAmJiAhQXJyYXkuaXNBcnJheShkYXRhKSkge1xuICAgIGZvciAoY29uc3QgW2ssIHZdIG9mIE9iamVjdC5lbnRyaWVzKGRhdGEgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4pKSB7XG4gICAgICBpZiAodiAhPT0gdW5kZWZpbmVkKSB3cml0ZUxvY2FsU3RvcmFnZShrLCB2KTtcbiAgICB9XG4gIH1cbn1cblxuYXN5bmMgZnVuY3Rpb24gcGVyc2lzdEF1dG9TYXZlUmVzdWx0KFxuICBkYXRhOiB1bmtub3duLFxuICBvcHRpb25zOiBBdXRvU2F2ZU9wdGlvbnMsXG4pOiBQcm9taXNlPHZvaWQ+IHtcbiAgaWYgKGRhdGEgPT09IHVuZGVmaW5lZCB8fCBkYXRhID09PSBudWxsKSByZXR1cm47XG4gIGlmIChvcHRpb25zLmtleSkge1xuICAgIGF3YWl0IHNhdmVTdGF0ZShvcHRpb25zLmtleSwgZGF0YSk7XG4gIH0gZWxzZSBpZiAodHlwZW9mIGRhdGEgPT09ICdvYmplY3QnICYmICFBcnJheS5pc0FycmF5KGRhdGEpKSB7XG4gICAgYXdhaXQgUHJvbWlzZS5hbGwoXG4gICAgICBPYmplY3QuZW50cmllcyhkYXRhIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+KVxuICAgICAgICAuZmlsdGVyKChbLCB2XSkgPT4gdiAhPT0gdW5kZWZpbmVkKVxuICAgICAgICAubWFwKChbaywgdl0pID0+IHNhdmVTdGF0ZShrLCB2KSksXG4gICAgKTtcbiAgfVxufVxuXG4vKipcbiAqIFJlZ2lzdGVycyBhbiBhdXRvLXNhdmUgY2FsbGJhY2sgdXNpbmcgYHBpbGxvd2ZvcnQuc3RvcmFnZS5vbkF1dG9TYXZlYCB3aGVuXG4gKiBhdmFpbGFibGUsIG9yIGZhbGxzIGJhY2sgdG8gYHZpc2liaWxpdHljaGFuZ2VgLCBgcGFnZWhpZGVgLCBhbmQgYSBwZXJpb2RpY1xuICogdGltZXIgd3JpdGluZyB0aHJvdWdoIGBzYXZlU3RhdGVgLiBSZXR1cm5zIGB1bnN1YnNjcmliZSgpYC5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIHJlZ2lzdGVyQXV0b1NhdmUoXG4gIGNhbGxiYWNrOiBBdXRvU2F2ZUNhbGxiYWNrLFxuICBvcHRpb25zOiBBdXRvU2F2ZU9wdGlvbnMgPSB7fSxcbik6ICgpID0+IHZvaWQge1xuICBjb25zdCBzdG9yYWdlID0gZ2V0UGlsbG93Zm9ydCgpPy5zdG9yYWdlO1xuICBpZiAoc3RvcmFnZT8ub25BdXRvU2F2ZSAmJiAhdGltZWRPdXRTdG9yYWdlcy5oYXMoc3RvcmFnZSkpIHtcbiAgICByZXR1cm4gc3RvcmFnZS5vbkF1dG9TYXZlKGFzeW5jIChyZWFzb24pID0+IHtcbiAgICAgIGNvbnN0IGRhdGEgPSBhd2FpdCBjYWxsYmFjayhyZWFzb24pO1xuICAgICAgaWYgKHRpbWVkT3V0U3RvcmFnZXMuaGFzKHN0b3JhZ2UpKSB7XG4gICAgICAgIGF3YWl0IHBlcnNpc3RBdXRvU2F2ZVJlc3VsdChkYXRhLCBvcHRpb25zKTtcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcbiAgICAgIH1cbiAgICAgIC8vIE1pcnJvciB0byBsb2NhbFN0b3JhZ2UgKGNhdWdodCBuby1vcCBpbiByZWFsIFBpbGxvd2ZvcnQgZ2FtZSBpZnJhbWVzKVxuICAgICAgLy8gc28gaG9zdGxlc3MgaWZyYW1lcyBzdGlsbCBwZXJzaXN0IGlmIG5vIGVhcmxpZXIgcmVhZCB0aW1lZCBvdXQsIHdoaWxlXG4gICAgICAvLyByZXR1cm5pbmcgYGRhdGFgIHByZXNlcnZlcyBzdG9yYWdlLmpzJ3Mgc2V0QmF0Y2ggKyBmbHVzaEltbWVkaWF0ZS5cbiAgICAgIG1pcnJvckF1dG9TYXZlVG9Mb2NhbFN0b3JhZ2UoZGF0YSwgb3B0aW9ucyk7XG4gICAgICByZXR1cm4gZGF0YTtcbiAgICB9LCBvcHRpb25zKTtcbiAgfVxuXG4gIGxldCBkaXNwb3NlZCA9IGZhbHNlO1xuICBjb25zdCBydW4gPSBhc3luYyAocmVhc29uOiBzdHJpbmcpID0+IHtcbiAgICBpZiAoZGlzcG9zZWQpIHJldHVybjtcbiAgICB0cnkge1xuICAgICAgY29uc3QgZGF0YSA9IGF3YWl0IGNhbGxiYWNrKHJlYXNvbik7XG4gICAgICBhd2FpdCBwZXJzaXN0QXV0b1NhdmVSZXN1bHQoZGF0YSwgb3B0aW9ucyk7XG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcbiAgICAgIGNvbnNvbGUuZXJyb3IoJ1t3ZWIta2l0XSBhdXRvLXNhdmU6JywgZXJyb3IpO1xuICAgIH1cbiAgfTtcblxuICBjb25zdCBhYm9ydCA9IG5ldyBBYm9ydENvbnRyb2xsZXIoKTtcbiAgY29uc3QgbGlzdGVuZXJPcHRzID0ge3NpZ25hbDogYWJvcnQuc2lnbmFsfTtcbiAgY29uc3QgZG9jID0gKGdsb2JhbFRoaXMgYXMge2RvY3VtZW50PzogRG9jdW1lbnR9KS5kb2N1bWVudDtcbiAgY29uc3Qgd2luID0gKGdsb2JhbFRoaXMgYXMge3dpbmRvdz86IFdpbmRvd30pLndpbmRvdztcbiAgZG9jPy5hZGRFdmVudExpc3RlbmVyKFxuICAgICd2aXNpYmlsaXR5Y2hhbmdlJyxcbiAgICAoKSA9PiB7XG4gICAgICBpZiAoZG9jPy52aXNpYmlsaXR5U3RhdGUgPT09ICdoaWRkZW4nKSB2b2lkIHJ1bigndmlzaWJpbGl0eWNoYW5nZScpO1xuICAgIH0sXG4gICAgbGlzdGVuZXJPcHRzLFxuICApO1xuICB3aW4/LmFkZEV2ZW50TGlzdGVuZXIoJ3BhZ2VoaWRlJywgKCkgPT4gdm9pZCBydW4oJ3BhZ2VoaWRlJyksIGxpc3RlbmVyT3B0cyk7XG5cbiAgY29uc3QgcmF3SW50ZXJ2YWwgPSBvcHRpb25zLmludGVydmFsTXMgPz8gMTAwMDA7XG4gIGxldCB0aW1lcjogUmV0dXJuVHlwZTx0eXBlb2Ygc2V0SW50ZXJ2YWw+IHwgbnVsbCA9IG51bGw7XG4gIGlmIChOdW1iZXIuaXNGaW5pdGUocmF3SW50ZXJ2YWwpICYmIHJhd0ludGVydmFsID4gMCkge1xuICAgIGNvbnN0IGNsYW1wZWRNcyA9IE1hdGgubWF4KDEwMDAsIHJhd0ludGVydmFsKTtcbiAgICB0aW1lciA9IHNldEludGVydmFsKCgpID0+IHZvaWQgcnVuKCdpbnRlcnZhbCcpLCBjbGFtcGVkTXMpO1xuICB9XG5cbiAgcmV0dXJuICgpID0+IHtcbiAgICBkaXNwb3NlZCA9IHRydWU7XG4gICAgYWJvcnQuYWJvcnQoKTtcbiAgICBpZiAodGltZXIgIT09IG51bGwpIGNsZWFySW50ZXJ2YWwodGltZXIpO1xuICB9O1xufVxuXG4vKipcbiAqIFNob3dzIG9yIHVwZGF0ZXMgdG91Y2ggY29udHJvbHMgb24gcGhvbmVzLCBvciBoaWRlcyB0aGVtIHdoZW4gYG51bGxgLlxuICogU2FmZSBuby1vcCB3aGVuIHRoZSB0b3VjaC1nYW1lcGFkIHNjcmlwdCBpcyBub3QgbG9hZGVkLlxuICovXG5leHBvcnQgZnVuY3Rpb24gc2V0VG91Y2hDb250cm9scyhjb250cm9sczogR2FtZXBhZENvbnRyb2xzIHwgbnVsbCk6IHZvaWQge1xuICB0cnkge1xuICAgIChcbiAgICAgIGdsb2JhbFRoaXMgYXMge3BpbGxvd2ZvcnQ/OiBQaWxsb3dmb3J0R2xvYmFsfVxuICAgICkucGlsbG93Zm9ydD8uZ2FtZXBhZD8uc2V0Q29udHJvbHMoY29udHJvbHMpO1xuICB9IGNhdGNoIHtcbiAgICAvLyBJZ25vcmUgaWYgdG91Y2gtZ2FtZXBhZCBob3N0IHNjcmlwdCBpcyB1bmF2YWlsYWJsZS5cbiAgfVxufVxuIiwgIi8qKlxuICogQGZpbGVvdmVydmlldyBFbmdpbmUtYWdub3N0aWMgV2ViIEF1ZGlvIHBsdW1iaW5nIGZvciBQaWxsb3dmb3J0IFdlYiBnYW1lcy5cbiAqXG4gKiBIYW5kbGVzIGZpcnN0LWdlc3R1cmUgQXVkaW9Db250ZXh0IHVubG9jaywgaWZyYW1lLXNhZmUgYGZldGNoKHN0cmluZylgIGF1ZGlvXG4gKiBsb2FkaW5nLCBsb29waW5nIEJHTSB3aXRoIGNyb3NzZmFkZS9zdG9wLCByYXRlLWxpbWl0ZWQgb25lLXNob3QgU0ZYLCB2b2x1bWVcbiAqIGJ1c2VzLCBhbmQgb3B0aW9uYWwgbXV0ZSBwZXJzaXN0ZW5jZS4gQ29udGFpbnMgbm8gcHJlc2V0IHNvdW5kczsgZXhwb3Nlc1xuICogYGNvbnRleHRgIGFuZCBgc2Z4R2FpbmAvYGJnbUdhaW5gIHNvIGdhbWVzIHdpdGggY3VzdG9tIFdlYiBBdWRpbyBzeW50aHMgY2FuXG4gKiBjb25uZWN0IGludG8gdGhlIHNhbWUgdW5sb2NrZWQsIG11dGUtYXdhcmUgYnVzLlxuICovXG5cbmltcG9ydCB7bG9hZFN0YXRlLCBzYXZlU3RhdGV9IGZyb20gJ0BwaWxsb3dmb3J0L3dlYi1raXQvcGxhdGZvcm0nO1xuXG4vKiogT3B0aW9ucyBmb3IgY3JlYXRlQXVkaW8oKS4gKi9cbmV4cG9ydCBpbnRlcmZhY2UgQXVkaW9PcHRpb25zIHtcbiAgLyoqIEluaXRpYWwgQkdNIGJ1cyBnYWluIGluIFswLCAxXS4gRGVmYXVsdCAwLjUuICovXG4gIGJnbVZvbHVtZT86IG51bWJlcjtcbiAgLyoqIEluaXRpYWwgU0ZYIGJ1cyBnYWluIGluIFswLCAxXS4gRGVmYXVsdCAwLjguICovXG4gIHNmeFZvbHVtZT86IG51bWJlcjtcbiAgLyoqIEluaXRpYWwgbXV0ZSBzdGF0ZSAob3ZlcnJpZGRlbiBpZiBgbXV0ZVN0b3JhZ2VLZXlgIGhhcyBhIHNhdmVkIHZhbHVlKS4gKi9cbiAgbXV0ZWQ/OiBib29sZWFuO1xuICAvKiogV2hlbiBzZXQsIGxvYWRzIGFuZCBwZXJzaXN0cyB0aGUgbXV0ZSBib29sZWFuIHVuZGVyIHRoaXMgc3RvcmFnZSBrZXkuICovXG4gIG11dGVTdG9yYWdlS2V5Pzogc3RyaW5nO1xuICAvKiogRGVmYXVsdCBtaW5pbXVtIG1zIGJldHdlZW4gaWRlbnRpY2FsIFNGWCBwbGF5cy4gRGVmYXVsdCA0MC4gKi9cbiAgZGVmYXVsdFNmeE1pbkdhcE1zPzogbnVtYmVyO1xuICAvKiogVGVzdCBob29rIGZvciBzdXBwbHlpbmcgYSBmYWtlIEF1ZGlvQ29udGV4dC4gKi9cbiAgY3JlYXRlQ29udGV4dD86ICgpID0+IEF1ZGlvQ29udGV4dDtcbiAgLyoqIFRlc3QgaG9vayBmb3IgdGhlIG1vbm90b25pYyBjbG9jayAobXMpLiBEZWZhdWx0cyB0byBgcGVyZm9ybWFuY2Uubm93YC4gKi9cbiAgbm93PzogKCkgPT4gbnVtYmVyO1xufVxuXG4vKiogT3B0aW9ucyBmb3IgcGxheUJnbSgpLiAqL1xuZXhwb3J0IGludGVyZmFjZSBCZ21QbGF5T3B0aW9ucyB7XG4gIGxvb3A/OiBib29sZWFuO1xuICAvKiogUGVyLXRyYWNrIGdhaW4gbXVsdGlwbGllciBpbiBbMCwgMV0uIERlZmF1bHQgMS4gKi9cbiAgdm9sdW1lPzogbnVtYmVyO1xuICAvKiogT3B0aW9uYWwgZmFkZS1pbi9vdXQgZHVyYXRpb24gaW4gbXMuIERlZmF1bHQgMC4gKi9cbiAgZmFkZU1zPzogbnVtYmVyO1xufVxuXG4vKiogT3B0aW9ucyBmb3IgcGxheVNmeCgpLiAqL1xuZXhwb3J0IGludGVyZmFjZSBTZnhQbGF5T3B0aW9ucyB7XG4gIC8qKiBQZXItcGxheSBnYWluIG11bHRpcGxpZXIgaW4gWzAsIDFdLiBEZWZhdWx0IDEuICovXG4gIHZvbHVtZT86IG51bWJlcjtcbiAgLyoqIEJhc2UgcGxheWJhY2sgcmF0ZS4gRGVmYXVsdCAxLiAqL1xuICByYXRlPzogbnVtYmVyO1xuICAvKiogUmFuZG9tIFx1MDBCMSBwbGF5YmFjayByYXRlIHNwcmVhZCAoZS5nLiAwLjA4IFx1MjE5MiBbcmF0ZS0wLjA4LCByYXRlKzAuMDhdKS4gKi9cbiAgaml0dGVyPzogbnVtYmVyO1xuICAvKiogTWluaW11bSBtcyBiZXR3ZWVuIHBsYXlzIG9mIHRoZSBzYW1lIGtleS4gRGVmYXVsdHMgdG8gYGRlZmF1bHRTZnhNaW5HYXBNc2AuICovXG4gIG1pbkdhcE1zPzogbnVtYmVyO1xufVxuXG4vKiogSGFuZGxlIHJldHVybmVkIGJ5IGNyZWF0ZUF1ZGlvKCkuICovXG5leHBvcnQgaW50ZXJmYWNlIEF1ZGlvTWFuYWdlciB7XG4gIC8qKiBVbmxvY2tlZCBBdWRpb0NvbnRleHQgKG51bGwgYmVmb3JlIGZpcnN0IHVubG9jayBvciB3aGVuIHVuc3VwcG9ydGVkKS4gKi9cbiAgcmVhZG9ubHkgY29udGV4dDogQXVkaW9Db250ZXh0IHwgbnVsbDtcbiAgLyoqIEJHTSBnYWluIGJ1cyBmb3IgY3VzdG9tIHJvdXRpbmcuICovXG4gIHJlYWRvbmx5IGJnbUdhaW46IEdhaW5Ob2RlIHwgbnVsbDtcbiAgLyoqIFNGWCBnYWluIGJ1cyBmb3IgY3VzdG9tIFdlYiBBdWRpbyBzeW50aHMuICovXG4gIHJlYWRvbmx5IHNmeEdhaW46IEdhaW5Ob2RlIHwgbnVsbDtcbiAgLyoqIExhemlseSBjcmVhdGVzIGFuZCByZXN1bWVzIHRoZSBBdWRpb0NvbnRleHQ7IHNhZmUgdG8gY2FsbCByZXBlYXRlZGx5LiAqL1xuICB1bmxvY2soKTogUHJvbWlzZTx2b2lkPjtcbiAgLyoqIFByZWxvYWRzIG5hbWVkIGF1ZGlvIFVSTHMgaW4gcGFyYWxsZWw7IG5ldmVyIHJlamVjdHMgb24gbWlzc2luZyBmaWxlcy4gKi9cbiAgbG9hZChcbiAgICB0cmFja3M6IFJlY29yZDxzdHJpbmcsIHN0cmluZyB8IFVSTD4sXG4gICk6IFByb21pc2U8e2xvYWRlZDogc3RyaW5nW107IGZhaWxlZDogc3RyaW5nW119PjtcbiAgLyoqIFBsYXlzIGEgcHJlbG9hZGVkIGtleSBvciBVUkwgYXMgbG9vcGluZyBCR00uICovXG4gIHBsYXlCZ20oa2V5T3JVcmw6IHN0cmluZywgb3B0aW9ucz86IEJnbVBsYXlPcHRpb25zKTogdm9pZDtcbiAgLyoqIFN0b3BzIGFjdGl2ZSBCR00gKHdpdGggb3B0aW9uYWwgZmFkZS1vdXQgaW4gbXMpLiAqL1xuICBzdG9wQmdtKGZhZGVNcz86IG51bWJlcik6IHZvaWQ7XG4gIC8qKiBQbGF5cyBhIHByZWxvYWRlZCBrZXkgb3IgVVJMIGFzIGEgb25lLXNob3QgU0ZYLiAqL1xuICBwbGF5U2Z4KGtleU9yVXJsOiBzdHJpbmcsIG9wdGlvbnM/OiBTZnhQbGF5T3B0aW9ucyk6IHZvaWQ7XG4gIHNldE11dGVkKG11dGVkOiBib29sZWFuKTogdm9pZDtcbiAgdG9nZ2xlTXV0ZSgpOiBib29sZWFuO1xuICBpc011dGVkKCk6IGJvb2xlYW47XG4gIHNldEJnbVZvbHVtZSh2b2x1bWU6IG51bWJlcik6IHZvaWQ7XG4gIHNldFNmeFZvbHVtZSh2b2x1bWU6IG51bWJlcik6IHZvaWQ7XG4gIC8qKiBTdG9wcyBhdWRpbywgcmVtb3ZlcyBnZXN0dXJlIGxpc3RlbmVycywgYW5kIGNsb3NlcyB0aGUgQXVkaW9Db250ZXh0LiAqL1xuICBkaXNwb3NlKCk6IHZvaWQ7XG59XG5cbmZ1bmN0aW9uIGNsYW1wMDEodjogbnVtYmVyKTogbnVtYmVyIHtcbiAgcmV0dXJuIE51bWJlci5pc0Zpbml0ZSh2KSA/IE1hdGgubWluKDEsIE1hdGgubWF4KDAsIHYpKSA6IDA7XG59XG5cbmFzeW5jIGZ1bmN0aW9uIHJlYWRTYXZlZE11dGUoa2V5OiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4gfCBudWxsPiB7XG4gIGNvbnN0IHZhbCA9IGF3YWl0IGxvYWRTdGF0ZTxib29sZWFuIHwgbnVsbD4oa2V5LCBudWxsKTtcbiAgcmV0dXJuIHR5cGVvZiB2YWwgPT09ICdib29sZWFuJyA/IHZhbCA6IG51bGw7XG59XG5cbmZ1bmN0aW9uIHdyaXRlU2F2ZWRNdXRlKGtleTogc3RyaW5nLCBtdXRlZDogYm9vbGVhbik6IHZvaWQge1xuICB2b2lkIHNhdmVTdGF0ZShrZXksIG11dGVkKTtcbn1cblxuLyoqIENyZWF0ZXMgYW4gZW5naW5lLWFnbm9zdGljIFdlYiBBdWRpbyBtYW5hZ2VyIHdpdGggYXV0b21hdGljIGdlc3R1cmUgdW5sb2NrLiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGNyZWF0ZUF1ZGlvKG9wdGlvbnM6IEF1ZGlvT3B0aW9ucyA9IHt9KTogQXVkaW9NYW5hZ2VyIHtcbiAgbGV0IGJnbVZvbHVtZSA9IGNsYW1wMDEob3B0aW9ucy5iZ21Wb2x1bWUgPz8gMC41KTtcbiAgbGV0IHNmeFZvbHVtZSA9IGNsYW1wMDEob3B0aW9ucy5zZnhWb2x1bWUgPz8gMC44KTtcbiAgbGV0IG11dGVkID0gQm9vbGVhbihvcHRpb25zLm11dGVkID8/IGZhbHNlKTtcbiAgY29uc3QgbXV0ZVN0b3JhZ2VLZXkgPSBvcHRpb25zLm11dGVTdG9yYWdlS2V5O1xuICBjb25zdCBkZWZhdWx0U2Z4TWluR2FwTXMgPSBNYXRoLm1heCgwLCBvcHRpb25zLmRlZmF1bHRTZnhNaW5HYXBNcyA/PyA0MCk7XG4gIGNvbnN0IG5vdyA9IG9wdGlvbnMubm93ID8/ICgoKSA9PiBwZXJmb3JtYW5jZS5ub3coKSk7XG5cbiAgbGV0IGN0eDogQXVkaW9Db250ZXh0IHwgbnVsbCA9IG51bGw7XG4gIGxldCBtYXN0ZXJHYWluOiBHYWluTm9kZSB8IG51bGwgPSBudWxsO1xuICBsZXQgYmdtR2FpbjogR2Fpbk5vZGUgfCBudWxsID0gbnVsbDtcbiAgbGV0IHNmeEdhaW46IEdhaW5Ob2RlIHwgbnVsbCA9IG51bGw7XG4gIGxldCBkaXNwb3NlZCA9IGZhbHNlO1xuICBsZXQgbXV0ZUV4cGxpY2l0bHlTZXQgPSBmYWxzZTtcblxuICBjb25zdCByYXdCeXRlcyA9IG5ldyBNYXA8c3RyaW5nLCBBcnJheUJ1ZmZlcj4oKTtcbiAgY29uc3QgZGVjb2RlZCA9IG5ldyBNYXA8c3RyaW5nLCBBdWRpb0J1ZmZlcj4oKTtcbiAgY29uc3QgcGVuZGluZ0xvYWRzID0gbmV3IE1hcDxzdHJpbmcsIFByb21pc2U8dm9pZD4+KCk7XG4gIGNvbnN0IHJlZ2lzdGVyZWRLZXlzID0gbmV3IFNldDxzdHJpbmc+KCk7XG4gIGNvbnN0IHBlbmRpbmdEZWNvZGVzID0gbmV3IE1hcDxzdHJpbmcsIFByb21pc2U8QXVkaW9CdWZmZXIgfCBudWxsPj4oKTtcbiAgY29uc3QgbGFzdFNmeEF0ID0gbmV3IE1hcDxzdHJpbmcsIG51bWJlcj4oKTtcblxuICBsZXQgY3VycmVudEJnbToge1xuICAgIGtleTogc3RyaW5nO1xuICAgIHNvdXJjZTogQXVkaW9CdWZmZXJTb3VyY2VOb2RlO1xuICAgIGdhaW46IEdhaW5Ob2RlO1xuICB9IHwgbnVsbCA9IG51bGw7XG4gIGxldCBwZW5kaW5nQmdtOiB7a2V5OiBzdHJpbmc7IG9wdHM6IEJnbVBsYXlPcHRpb25zfSB8IG51bGwgPSBudWxsO1xuICBsZXQgbG9hZGluZ0JnbUtleTogc3RyaW5nIHwgbnVsbCA9IG51bGw7XG4gIGxldCBiZ21HZW5lcmF0aW9uID0gMDtcblxuICBpZiAobXV0ZVN0b3JhZ2VLZXkpIHtcbiAgICB2b2lkIHJlYWRTYXZlZE11dGUobXV0ZVN0b3JhZ2VLZXkpLnRoZW4oKHNhdmVkKSA9PiB7XG4gICAgICBpZiAoIWRpc3Bvc2VkICYmICFtdXRlRXhwbGljaXRseVNldCAmJiBzYXZlZCAhPT0gbnVsbCkge1xuICAgICAgICBtdXRlZCA9IHNhdmVkO1xuICAgICAgICBzeW5jR2FpbnMoKTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIGZ1bmN0aW9uIHN5bmNHYWlucygpOiB2b2lkIHtcbiAgICBpZiAobWFzdGVyR2FpbikgbWFzdGVyR2Fpbi5nYWluLnZhbHVlID0gbXV0ZWQgPyAwIDogMTtcbiAgICBpZiAoYmdtR2FpbikgYmdtR2Fpbi5nYWluLnZhbHVlID0gYmdtVm9sdW1lO1xuICAgIGlmIChzZnhHYWluKSBzZnhHYWluLmdhaW4udmFsdWUgPSBzZnhWb2x1bWU7XG4gIH1cblxuICBmdW5jdGlvbiBlbnN1cmVDb250ZXh0KCk6IEF1ZGlvQ29udGV4dCB8IG51bGwge1xuICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuIG51bGw7XG4gICAgaWYgKGN0eCkgcmV0dXJuIGN0eDtcbiAgICBjb25zdCBjdG9yID1cbiAgICAgIG9wdGlvbnMuY3JlYXRlQ29udGV4dCA/P1xuICAgICAgKCgpID0+IHtcbiAgICAgICAgY29uc3QgQXVkaW9DdHggPVxuICAgICAgICAgIGdsb2JhbFRoaXMuQXVkaW9Db250ZXh0ID8/XG4gICAgICAgICAgKGdsb2JhbFRoaXMgYXMge3dlYmtpdEF1ZGlvQ29udGV4dD86IHR5cGVvZiBBdWRpb0NvbnRleHR9KVxuICAgICAgICAgICAgLndlYmtpdEF1ZGlvQ29udGV4dDtcbiAgICAgICAgaWYgKCFBdWRpb0N0eCkgdGhyb3cgbmV3IEVycm9yKCdBdWRpb0NvbnRleHQgdW5hdmFpbGFibGUnKTtcbiAgICAgICAgcmV0dXJuIG5ldyBBdWRpb0N0eCgpO1xuICAgICAgfSk7XG4gICAgdHJ5IHtcbiAgICAgIGN0eCA9IGN0b3IoKTtcbiAgICAgIG1hc3RlckdhaW4gPSBjdHguY3JlYXRlR2FpbigpO1xuICAgICAgYmdtR2FpbiA9IGN0eC5jcmVhdGVHYWluKCk7XG4gICAgICBzZnhHYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIGJnbUdhaW4uY29ubmVjdChtYXN0ZXJHYWluKTtcbiAgICAgIHNmeEdhaW4uY29ubmVjdChtYXN0ZXJHYWluKTtcbiAgICAgIG1hc3RlckdhaW4uY29ubmVjdChjdHguZGVzdGluYXRpb24pO1xuICAgICAgc3luY0dhaW5zKCk7XG4gICAgICByZXR1cm4gY3R4O1xuICAgIH0gY2F0Y2gge1xuICAgICAgY3R4ID0gbnVsbDtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgfVxuXG4gIGFzeW5jIGZ1bmN0aW9uIGZldGNoQnl0ZXModXJsOiBzdHJpbmcgfCBVUkwpOiBQcm9taXNlPEFycmF5QnVmZmVyIHwgbnVsbD4ge1xuICAgIHRyeSB7XG4gICAgICAvLyBQbGFpbiBzdHJpbmcgZmV0Y2goKSB3b3JrcyBpbnNpZGUgdGhlIGJsb2I6IHByZXZpZXcgaWZyYW1lIGJyaWRnZS5cbiAgICAgIGNvbnN0IHJlcyA9IGF3YWl0IGZldGNoKFN0cmluZyh1cmwpKTtcbiAgICAgIGlmICghcmVzLm9rKSByZXR1cm4gbnVsbDtcbiAgICAgIHJldHVybiBhd2FpdCByZXMuYXJyYXlCdWZmZXIoKTtcbiAgICB9IGNhdGNoIHtcbiAgICAgIHJldHVybiBudWxsO1xuICAgIH1cbiAgfVxuXG4gIGFzeW5jIGZ1bmN0aW9uIHJlc29sdmVCdWZmZXIoa2V5T3JVcmw6IHN0cmluZyk6IFByb21pc2U8QXVkaW9CdWZmZXIgfCBudWxsPiB7XG4gICAgaWYgKGRpc3Bvc2VkKSByZXR1cm4gbnVsbDtcbiAgICBjb25zdCBjYWNoZWQgPSBkZWNvZGVkLmdldChrZXlPclVybCk7XG4gICAgaWYgKGNhY2hlZCkgcmV0dXJuIGNhY2hlZDtcbiAgICBjb25zdCBpbmZsaWdodCA9IHBlbmRpbmdEZWNvZGVzLmdldChrZXlPclVybCk7XG4gICAgaWYgKGluZmxpZ2h0KSByZXR1cm4gaW5mbGlnaHQ7XG5cbiAgICBjb25zdCB0YXNrID0gKGFzeW5jICgpID0+IHtcbiAgICAgIHRyeSB7XG4gICAgICAgIGNvbnN0IHBlbmRpbmdMb2FkID0gcGVuZGluZ0xvYWRzLmdldChrZXlPclVybCk7XG4gICAgICAgIGlmIChwZW5kaW5nTG9hZCkge1xuICAgICAgICAgIGF3YWl0IHBlbmRpbmdMb2FkO1xuICAgICAgICAgIGlmIChkaXNwb3NlZCkgcmV0dXJuIG51bGw7XG4gICAgICAgICAgY29uc3QgYWZ0ZXJMb2FkID0gZGVjb2RlZC5nZXQoa2V5T3JVcmwpO1xuICAgICAgICAgIGlmIChhZnRlckxvYWQpIHJldHVybiBhZnRlckxvYWQ7XG4gICAgICAgIH1cbiAgICAgICAgY29uc3QgYXVkaW9DdHggPSBlbnN1cmVDb250ZXh0KCk7XG4gICAgICAgIGlmICghYXVkaW9DdHgpIHJldHVybiBudWxsO1xuICAgICAgICBsZXQgYnl0ZXMgPSByYXdCeXRlcy5nZXQoa2V5T3JVcmwpO1xuICAgICAgICBpZiAoIWJ5dGVzKSB7XG4gICAgICAgICAgaWYgKHJlZ2lzdGVyZWRLZXlzLmhhcyhrZXlPclVybCkpIHJldHVybiBudWxsO1xuICAgICAgICAgIGNvbnN0IGZldGNoZWQgPSBhd2FpdCBmZXRjaEJ5dGVzKGtleU9yVXJsKTtcbiAgICAgICAgICBpZiAoIWZldGNoZWQgfHwgZGlzcG9zZWQpIHJldHVybiBudWxsO1xuICAgICAgICAgIGJ5dGVzID0gZmV0Y2hlZDtcbiAgICAgICAgfVxuICAgICAgICAvLyBTbGljZSBzbyBkZWNvZGVBdWRpb0RhdGEgZGV0YWNoaW5nIHRoZSBidWZmZXIgZG9lcyBub3QgY29ycnVwdCBjYWNoZS5cbiAgICAgICAgY29uc3QgYnVmID0gYXdhaXQgYXVkaW9DdHguZGVjb2RlQXVkaW9EYXRhKGJ5dGVzLnNsaWNlKDApKTtcbiAgICAgICAgaWYgKGRpc3Bvc2VkKSByZXR1cm4gbnVsbDtcbiAgICAgICAgcmF3Qnl0ZXMuZGVsZXRlKGtleU9yVXJsKTtcbiAgICAgICAgZGVjb2RlZC5zZXQoa2V5T3JVcmwsIGJ1Zik7XG4gICAgICAgIHJldHVybiBidWY7XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgcmF3Qnl0ZXMuZGVsZXRlKGtleU9yVXJsKTtcbiAgICAgICAgcmV0dXJuIG51bGw7XG4gICAgICB9IGZpbmFsbHkge1xuICAgICAgICBwZW5kaW5nRGVjb2Rlcy5kZWxldGUoa2V5T3JVcmwpO1xuICAgICAgfVxuICAgIH0pKCk7XG4gICAgcGVuZGluZ0RlY29kZXMuc2V0KGtleU9yVXJsLCB0YXNrKTtcbiAgICByZXR1cm4gdGFzaztcbiAgfVxuXG4gIGZ1bmN0aW9uIHN0b3BCZ20oZmFkZU1zID0gMCk6IHZvaWQge1xuICAgIGJnbUdlbmVyYXRpb24rKztcbiAgICBwZW5kaW5nQmdtID0gbnVsbDtcbiAgICBsb2FkaW5nQmdtS2V5ID0gbnVsbDtcbiAgICBpZiAoIWN1cnJlbnRCZ20pIHJldHVybjtcbiAgICBjb25zdCBhY3RpdmUgPSBjdXJyZW50QmdtO1xuICAgIGN1cnJlbnRCZ20gPSBudWxsO1xuICAgIHRyeSB7XG4gICAgICBpZiAoZmFkZU1zID4gMCAmJiBjdHggJiYgYWN0aXZlLmdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSkge1xuICAgICAgICBjb25zdCB0ID0gY3R4LmN1cnJlbnRUaW1lO1xuICAgICAgICBhY3RpdmUuZ2Fpbi5nYWluLmNhbmNlbFNjaGVkdWxlZFZhbHVlcz8uKHQpO1xuICAgICAgICBhY3RpdmUuZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lPy4oYWN0aXZlLmdhaW4uZ2Fpbi52YWx1ZSwgdCk7XG4gICAgICAgIGFjdGl2ZS5nYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUoMCwgdCArIGZhZGVNcyAvIDEwMDApO1xuICAgICAgICBhY3RpdmUuc291cmNlLnN0b3AodCArIGZhZGVNcyAvIDEwMDApO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgYWN0aXZlLnNvdXJjZS5zdG9wKCk7XG4gICAgICB9XG4gICAgfSBjYXRjaCB7XG4gICAgICAvLyBTb3VyY2UgbWF5IGFscmVhZHkgaGF2ZSBlbmRlZC5cbiAgICB9XG4gIH1cblxuICBmdW5jdGlvbiBzdGFydEJnbU5vdyhrZXk6IHN0cmluZywgb3B0czogQmdtUGxheU9wdGlvbnMsIGdlbjogbnVtYmVyKTogdm9pZCB7XG4gICAgbG9hZGluZ0JnbUtleSA9IGtleTtcbiAgICB2b2lkIHJlc29sdmVCdWZmZXIoa2V5KS50aGVuKChidWZmZXIpID0+IHtcbiAgICAgIGlmIChnZW4gPT09IGJnbUdlbmVyYXRpb24gJiYgbG9hZGluZ0JnbUtleSA9PT0ga2V5KSB7XG4gICAgICAgIGxvYWRpbmdCZ21LZXkgPSBudWxsO1xuICAgICAgfVxuICAgICAgaWYgKGRpc3Bvc2VkIHx8IGdlbiAhPT0gYmdtR2VuZXJhdGlvbiB8fCAhYnVmZmVyIHx8ICFjdHggfHwgIWJnbUdhaW4pIHtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgICAgaWYgKGN0eC5zdGF0ZSA9PT0gJ3N1c3BlbmRlZCcpIHtcbiAgICAgICAgcGVuZGluZ0JnbSA9IHtrZXksIG9wdHN9O1xuICAgICAgICByZXR1cm47XG4gICAgICB9XG4gICAgICBjb25zdCBzb3VyY2UgPSBjdHguY3JlYXRlQnVmZmVyU291cmNlKCk7XG4gICAgICBjb25zdCBnYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgIGNvbnN0IHRhcmdldFZvbCA9IGNsYW1wMDEob3B0cy52b2x1bWUgPz8gMSk7XG4gICAgICBzb3VyY2UuYnVmZmVyID0gYnVmZmVyO1xuICAgICAgc291cmNlLmxvb3AgPSBvcHRzLmxvb3AgPz8gdHJ1ZTtcbiAgICAgIHNvdXJjZS5jb25uZWN0KGdhaW4pO1xuICAgICAgZ2Fpbi5jb25uZWN0KGJnbUdhaW4pO1xuICAgICAgY29uc3QgZmFkZU1zID0gTWF0aC5tYXgoMCwgb3B0cy5mYWRlTXMgPz8gMCk7XG4gICAgICBpZiAoZmFkZU1zID4gMCAmJiBnYWluLmdhaW4ubGluZWFyUmFtcFRvVmFsdWVBdFRpbWUpIHtcbiAgICAgICAgY29uc3QgdCA9IGN0eC5jdXJyZW50VGltZTtcbiAgICAgICAgZ2Fpbi5nYWluLnNldFZhbHVlQXRUaW1lPy4oMCwgdCk7XG4gICAgICAgIGdhaW4uZ2Fpbi5saW5lYXJSYW1wVG9WYWx1ZUF0VGltZSh0YXJnZXRWb2wsIHQgKyBmYWRlTXMgLyAxMDAwKTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIGdhaW4uZ2Fpbi52YWx1ZSA9IHRhcmdldFZvbDtcbiAgICAgIH1cbiAgICAgIHNvdXJjZS5vbmVuZGVkID0gKCkgPT4ge1xuICAgICAgICBpZiAoY3VycmVudEJnbT8uc291cmNlID09PSBzb3VyY2UpIHtcbiAgICAgICAgICBjdXJyZW50QmdtID0gbnVsbDtcbiAgICAgICAgfVxuICAgICAgfTtcbiAgICAgIHNvdXJjZS5zdGFydCgpO1xuICAgICAgY3VycmVudEJnbSA9IHtrZXksIHNvdXJjZSwgZ2Fpbn07XG4gICAgfSk7XG4gIH1cblxuICBmdW5jdGlvbiBwbGF5QmdtKGtleU9yVXJsOiBzdHJpbmcsIG9wdHM6IEJnbVBsYXlPcHRpb25zID0ge30pOiB2b2lkIHtcbiAgICBpZiAoZGlzcG9zZWQpIHJldHVybjtcbiAgICBpZiAoY3VycmVudEJnbT8ua2V5ID09PSBrZXlPclVybCB8fCBsb2FkaW5nQmdtS2V5ID09PSBrZXlPclVybCkgcmV0dXJuO1xuICAgIHN0b3BCZ20ob3B0cy5mYWRlTXMgPz8gMCk7XG4gICAgY29uc3QgZ2VuID0gKytiZ21HZW5lcmF0aW9uO1xuICAgIGNvbnN0IGF1ZGlvQ3R4ID0gZW5zdXJlQ29udGV4dCgpO1xuICAgIGlmICghYXVkaW9DdHggfHwgYXVkaW9DdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnKSB7XG4gICAgICBwZW5kaW5nQmdtID0ge2tleToga2V5T3JVcmwsIG9wdHN9O1xuICAgICAgcmV0dXJuO1xuICAgIH1cbiAgICBzdGFydEJnbU5vdyhrZXlPclVybCwgb3B0cywgZ2VuKTtcbiAgfVxuXG4gIGFzeW5jIGZ1bmN0aW9uIHVubG9jaygpOiBQcm9taXNlPHZvaWQ+IHtcbiAgICBpZiAoZGlzcG9zZWQpIHJldHVybjtcbiAgICBjb25zdCBhdWRpb0N0eCA9IGVuc3VyZUNvbnRleHQoKTtcbiAgICBpZiAoIWF1ZGlvQ3R4KSByZXR1cm47XG4gICAgaWYgKGF1ZGlvQ3R4LnN0YXRlID09PSAnc3VzcGVuZGVkJykge1xuICAgICAgdHJ5IHtcbiAgICAgICAgYXdhaXQgYXVkaW9DdHgucmVzdW1lKCk7XG4gICAgICB9IGNhdGNoIHtcbiAgICAgICAgcmV0dXJuO1xuICAgICAgfVxuICAgIH1cbiAgICBpZiAoYXVkaW9DdHguc3RhdGUgPT09ICdydW5uaW5nJykge1xuICAgICAgYWJvcnQuYWJvcnQoKTtcbiAgICAgIGlmIChwZW5kaW5nQmdtICYmICFkaXNwb3NlZCkge1xuICAgICAgICBjb25zdCB7a2V5LCBvcHRzfSA9IHBlbmRpbmdCZ207XG4gICAgICAgIHBlbmRpbmdCZ20gPSBudWxsO1xuICAgICAgICBzdGFydEJnbU5vdyhrZXksIG9wdHMsIGJnbUdlbmVyYXRpb24pO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIGNvbnN0IGFib3J0ID0gbmV3IEFib3J0Q29udHJvbGxlcigpO1xuICBjb25zdCB3aW4gPSAoZ2xvYmFsVGhpcyBhcyB7d2luZG93PzogV2luZG93fSkud2luZG93O1xuICBpZiAod2luPy5hZGRFdmVudExpc3RlbmVyKSB7XG4gICAgY29uc3Qgb25HZXN0dXJlID0gKCkgPT4ge1xuICAgICAgdm9pZCB1bmxvY2soKTtcbiAgICB9O1xuICAgIHdpbi5hZGRFdmVudExpc3RlbmVyKCdwb2ludGVyZG93bicsIG9uR2VzdHVyZSwge3NpZ25hbDogYWJvcnQuc2lnbmFsfSk7XG4gICAgd2luLmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCBvbkdlc3R1cmUsIHtzaWduYWw6IGFib3J0LnNpZ25hbH0pO1xuICB9XG5cbiAgcmV0dXJuIHtcbiAgICBnZXQgY29udGV4dCgpIHtcbiAgICAgIHJldHVybiBjdHg7XG4gICAgfSxcbiAgICBnZXQgYmdtR2FpbigpIHtcbiAgICAgIHJldHVybiBiZ21HYWluO1xuICAgIH0sXG4gICAgZ2V0IHNmeEdhaW4oKSB7XG4gICAgICByZXR1cm4gc2Z4R2FpbjtcbiAgICB9LFxuICAgIHVubG9jayxcbiAgICBhc3luYyBsb2FkKHRyYWNrcykge1xuICAgICAgaWYgKGRpc3Bvc2VkKSByZXR1cm4ge2xvYWRlZDogW10sIGZhaWxlZDogT2JqZWN0LmtleXModHJhY2tzKX07XG4gICAgICBjb25zdCBsb2FkZWQ6IHN0cmluZ1tdID0gW107XG4gICAgICBjb25zdCBmYWlsZWQ6IHN0cmluZ1tdID0gW107XG4gICAgICBhd2FpdCBQcm9taXNlLmFsbChcbiAgICAgICAgT2JqZWN0LmVudHJpZXModHJhY2tzKS5tYXAoKFtrZXksIHVybF0pID0+IHtcbiAgICAgICAgICByZWdpc3RlcmVkS2V5cy5hZGQoa2V5KTtcbiAgICAgICAgICBjb25zdCB0YXNrID0gKGFzeW5jICgpID0+IHtcbiAgICAgICAgICAgIGNvbnN0IGJ5dGVzID0gYXdhaXQgZmV0Y2hCeXRlcyh1cmwpO1xuICAgICAgICAgICAgaWYgKCFieXRlcyB8fCBkaXNwb3NlZCkge1xuICAgICAgICAgICAgICBmYWlsZWQucHVzaChrZXkpO1xuICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICBpZiAoY3R4KSB7XG4gICAgICAgICAgICAgIHRyeSB7XG4gICAgICAgICAgICAgICAgY29uc3QgYnVmID0gYXdhaXQgY3R4LmRlY29kZUF1ZGlvRGF0YShieXRlcy5zbGljZSgwKSk7XG4gICAgICAgICAgICAgICAgaWYgKGRpc3Bvc2VkKSB7XG4gICAgICAgICAgICAgICAgICBmYWlsZWQucHVzaChrZXkpO1xuICAgICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICAgIH1cbiAgICAgICAgICAgICAgICBkZWNvZGVkLnNldChrZXksIGJ1Zik7XG4gICAgICAgICAgICAgICAgbG9hZGVkLnB1c2goa2V5KTtcbiAgICAgICAgICAgICAgICByZXR1cm47XG4gICAgICAgICAgICAgIH0gY2F0Y2gge1xuICAgICAgICAgICAgICAgIGZhaWxlZC5wdXNoKGtleSk7XG4gICAgICAgICAgICAgICAgcmV0dXJuO1xuICAgICAgICAgICAgICB9XG4gICAgICAgICAgICB9XG4gICAgICAgICAgICByYXdCeXRlcy5zZXQoa2V5LCBieXRlcyk7XG4gICAgICAgICAgICBsb2FkZWQucHVzaChrZXkpO1xuICAgICAgICAgIH0pKCk7XG4gICAgICAgICAgY29uc3QgdHJhY2tlZCA9IHRhc2suZmluYWxseSgoKSA9PiB7XG4gICAgICAgICAgICBpZiAocGVuZGluZ0xvYWRzLmdldChrZXkpID09PSB0cmFja2VkKSB7XG4gICAgICAgICAgICAgIHBlbmRpbmdMb2Fkcy5kZWxldGUoa2V5KTtcbiAgICAgICAgICAgIH1cbiAgICAgICAgICB9KTtcbiAgICAgICAgICBwZW5kaW5nTG9hZHMuc2V0KGtleSwgdHJhY2tlZCk7XG4gICAgICAgICAgcmV0dXJuIHRyYWNrZWQ7XG4gICAgICAgIH0pLFxuICAgICAgKTtcbiAgICAgIHJldHVybiB7bG9hZGVkLCBmYWlsZWR9O1xuICAgIH0sXG4gICAgcGxheUJnbSxcbiAgICBzdG9wQmdtLFxuICAgIHBsYXlTZngoa2V5T3JVcmwsIG9wdHMgPSB7fSkge1xuICAgICAgaWYgKGRpc3Bvc2VkIHx8IG11dGVkKSByZXR1cm47XG4gICAgICBjb25zdCBhdWRpb0N0eCA9IGVuc3VyZUNvbnRleHQoKTtcbiAgICAgIGlmICghYXVkaW9DdHggfHwgYXVkaW9DdHguc3RhdGUgPT09ICdzdXNwZW5kZWQnIHx8ICFzZnhHYWluKSByZXR1cm47XG4gICAgICBjb25zdCBtaW5HYXAgPSBvcHRzLm1pbkdhcE1zID8/IGRlZmF1bHRTZnhNaW5HYXBNcztcbiAgICAgIGNvbnN0IHQgPSBub3coKTtcbiAgICAgIGNvbnN0IHByZXYgPSBsYXN0U2Z4QXQuZ2V0KGtleU9yVXJsKTtcbiAgICAgIGlmIChtaW5HYXAgPiAwICYmIHByZXYgIT09IHVuZGVmaW5lZCAmJiB0IC0gcHJldiA8IG1pbkdhcCkgcmV0dXJuO1xuICAgICAgbGFzdFNmeEF0LnNldChrZXlPclVybCwgdCk7XG5cbiAgICAgIHZvaWQgcmVzb2x2ZUJ1ZmZlcihrZXlPclVybCkudGhlbigoYnVmZmVyKSA9PiB7XG4gICAgICAgIGlmIChkaXNwb3NlZCB8fCBtdXRlZCB8fCAhYnVmZmVyIHx8ICFjdHggfHwgIXNmeEdhaW4pIHJldHVybjtcbiAgICAgICAgY29uc3Qgc291cmNlID0gY3R4LmNyZWF0ZUJ1ZmZlclNvdXJjZSgpO1xuICAgICAgICBjb25zdCBnYWluID0gY3R4LmNyZWF0ZUdhaW4oKTtcbiAgICAgICAgc291cmNlLmJ1ZmZlciA9IGJ1ZmZlcjtcbiAgICAgICAgY29uc3QgYmFzZVJhdGUgPSBvcHRzLnJhdGUgPz8gMTtcbiAgICAgICAgY29uc3Qgaml0dGVyID0gb3B0cy5qaXR0ZXIgPz8gMDtcbiAgICAgICAgaWYgKHNvdXJjZS5wbGF5YmFja1JhdGUpIHtcbiAgICAgICAgICBzb3VyY2UucGxheWJhY2tSYXRlLnZhbHVlID1cbiAgICAgICAgICAgIGppdHRlciA+IDBcbiAgICAgICAgICAgICAgPyBNYXRoLm1heCgwLjI1LCBiYXNlUmF0ZSArIChNYXRoLnJhbmRvbSgpICogMiAtIDEpICogaml0dGVyKVxuICAgICAgICAgICAgICA6IGJhc2VSYXRlO1xuICAgICAgICB9XG4gICAgICAgIGdhaW4uZ2Fpbi52YWx1ZSA9IGNsYW1wMDEob3B0cy52b2x1bWUgPz8gMSk7XG4gICAgICAgIHNvdXJjZS5jb25uZWN0KGdhaW4pO1xuICAgICAgICBnYWluLmNvbm5lY3Qoc2Z4R2Fpbik7XG4gICAgICAgIHNvdXJjZS5zdGFydCgpO1xuICAgICAgfSk7XG4gICAgfSxcbiAgICBzZXRNdXRlZChuZXh0KSB7XG4gICAgICBtdXRlRXhwbGljaXRseVNldCA9IHRydWU7XG4gICAgICBtdXRlZCA9IEJvb2xlYW4obmV4dCk7XG4gICAgICBzeW5jR2FpbnMoKTtcbiAgICAgIGlmIChtdXRlU3RvcmFnZUtleSkgd3JpdGVTYXZlZE11dGUobXV0ZVN0b3JhZ2VLZXksIG11dGVkKTtcbiAgICB9LFxuICAgIHRvZ2dsZU11dGUoKSB7XG4gICAgICBtdXRlRXhwbGljaXRseVNldCA9IHRydWU7XG4gICAgICBtdXRlZCA9ICFtdXRlZDtcbiAgICAgIHN5bmNHYWlucygpO1xuICAgICAgaWYgKG11dGVTdG9yYWdlS2V5KSB3cml0ZVNhdmVkTXV0ZShtdXRlU3RvcmFnZUtleSwgbXV0ZWQpO1xuICAgICAgcmV0dXJuIG11dGVkO1xuICAgIH0sXG4gICAgaXNNdXRlZDogKCkgPT4gbXV0ZWQsXG4gICAgc2V0QmdtVm9sdW1lKHZvbHVtZSkge1xuICAgICAgYmdtVm9sdW1lID0gY2xhbXAwMSh2b2x1bWUpO1xuICAgICAgc3luY0dhaW5zKCk7XG4gICAgfSxcbiAgICBzZXRTZnhWb2x1bWUodm9sdW1lKSB7XG4gICAgICBzZnhWb2x1bWUgPSBjbGFtcDAxKHZvbHVtZSk7XG4gICAgICBzeW5jR2FpbnMoKTtcbiAgICB9LFxuICAgIGRpc3Bvc2UoKSB7XG4gICAgICBkaXNwb3NlZCA9IHRydWU7XG4gICAgICBzdG9wQmdtKCk7XG4gICAgICBhYm9ydC5hYm9ydCgpO1xuICAgICAgY29uc3QgdG9DbG9zZSA9IGN0eDtcbiAgICAgIGN0eCA9IG51bGw7XG4gICAgICBtYXN0ZXJHYWluID0gbnVsbDtcbiAgICAgIGJnbUdhaW4gPSBudWxsO1xuICAgICAgc2Z4R2FpbiA9IG51bGw7XG4gICAgICB2b2lkIHRvQ2xvc2U/LmNsb3NlPy4oKS5jYXRjaCgoKSA9PiB7fSk7XG4gICAgfSxcbiAgfTtcbn1cbiIsICJpbXBvcnQgeyBjcmVhdGVBdWRpbywgdHlwZSBBdWRpb01hbmFnZXIgfSBmcm9tICdAcGlsbG93Zm9ydC93ZWIta2l0L2F1ZGlvJztcblxuY29uc3QgU0ZYX1RSQUNLUzogUmVjb3JkPHN0cmluZywgc3RyaW5nPiA9IHtcbiAgYmdtOiAnYXNzZXRzL2F1ZGlvL2JnbV9nYXJkZW4ubXAzJyxcbiAgZmxpcDogJ2Fzc2V0cy9hdWRpby9zZnhfZmxpcC53YXYnLFxuICBtYXRjaDogJ2Fzc2V0cy9hdWRpby9zZnhfbWF0Y2gud2F2JyxcbiAgZ29sZGVuOiAnYXNzZXRzL2F1ZGlvL3NmeF9nb2xkZW4ud2F2JyxcbiAgYmFyazogJ2Fzc2V0cy9hdWRpby9zZnhfYmFyay53YXYnLFxuICBtaXNzOiAnYXNzZXRzL2F1ZGlvL3NmeF9taXNzLndhdicsXG4gIGRlY295OiAnYXNzZXRzL2F1ZGlvL3NmeF9kZWNveS53YXYnLFxuICBzd29vcDogJ2Fzc2V0cy9hdWRpby9zZnhfc3dvb3Aud2F2JyxcbiAgd2luOiAnYXNzZXRzL2F1ZGlvL3NmeF93aW4ud2F2JyxcbiAgY2xpY2s6ICdhc3NldHMvYXVkaW8vc2Z4X2NsaWNrLndhdicsXG59O1xuXG5leHBvcnQgY2xhc3MgR2FyZGVuQXVkaW8ge1xuICBwcml2YXRlIG1hbmFnZXI6IEF1ZGlvTWFuYWdlcjtcbiAgcHJpdmF0ZSBsb2FkZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBsb2FkaW5nUHJvbWlzZTogUHJvbWlzZTx2b2lkPiB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIGJnbVN0YXJ0ZWQgPSBmYWxzZTtcblxuICBjb25zdHJ1Y3RvcigpIHtcbiAgICB0aGlzLm1hbmFnZXIgPSBjcmVhdGVBdWRpbyh7XG4gICAgICBiZ21Wb2x1bWU6IDAuMzQsXG4gICAgICBzZnhWb2x1bWU6IDAuNzIsXG4gICAgICBtdXRlU3RvcmFnZUtleTogJ3NoaWh0enVfZ2FyZGVuX211dGVkJyxcbiAgICAgIGRlZmF1bHRTZnhNaW5HYXBNczogNTUsXG4gICAgfSk7XG4gIH1cblxuICBwdWJsaWMgdW5sb2NrQW5kU3RhcnRCZ20oKTogdm9pZCB7XG4gICAgdGhpcy5tYW5hZ2VyLnVubG9jaygpO1xuICAgIGlmICghdGhpcy5sb2FkZWQgJiYgIXRoaXMubG9hZGluZ1Byb21pc2UpIHtcbiAgICAgIHRoaXMubG9hZGluZ1Byb21pc2UgPSB0aGlzLm1hbmFnZXJcbiAgICAgICAgLmxvYWQoU0ZYX1RSQUNLUylcbiAgICAgICAgLnRoZW4oKCkgPT4ge1xuICAgICAgICAgIHRoaXMubG9hZGVkID0gdHJ1ZTtcbiAgICAgICAgICBpZiAoIXRoaXMuYmdtU3RhcnRlZCkge1xuICAgICAgICAgICAgdGhpcy5iZ21TdGFydGVkID0gdHJ1ZTtcbiAgICAgICAgICAgIHRoaXMubWFuYWdlci5wbGF5QmdtKCdiZ20nLCB7IGxvb3A6IHRydWUsIHZvbHVtZTogMC4zNCwgZmFkZU1zOiA5MDAgfSk7XG4gICAgICAgICAgfVxuICAgICAgICB9KVxuICAgICAgICAuY2F0Y2goKCkgPT4ge1xuICAgICAgICAgIC8vIEdyYWNlZnVsIGZhbGxiYWNrIGlmIGF1ZGlvIGRlY29kaW5nIGZhaWxzIGluIGhlYWRsZXNzIG1vZGVcbiAgICAgICAgfSk7XG4gICAgfSBlbHNlIGlmICh0aGlzLmxvYWRlZCAmJiAhdGhpcy5iZ21TdGFydGVkKSB7XG4gICAgICB0aGlzLmJnbVN0YXJ0ZWQgPSB0cnVlO1xuICAgICAgdGhpcy5tYW5hZ2VyLnBsYXlCZ20oJ2JnbScsIHsgbG9vcDogdHJ1ZSwgdm9sdW1lOiAwLjM0LCBmYWRlTXM6IDYwMCB9KTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgcGxheShrZXk6IGtleW9mIHR5cGVvZiBTRlhfVFJBQ0tTLCByYXRlID0gMS4wKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmxvYWRlZCkgcmV0dXJuO1xuICAgIHRoaXMubWFuYWdlci5wbGF5U2Z4KGtleSwgeyByYXRlLCBqaXR0ZXI6IDAuMDQgfSk7XG4gIH1cblxuICBwdWJsaWMgdG9nZ2xlTXV0ZSgpOiBib29sZWFuIHtcbiAgICB0aGlzLm1hbmFnZXIudW5sb2NrKCk7XG4gICAgY29uc3QgbXV0ZWQgPSB0aGlzLm1hbmFnZXIudG9nZ2xlTXV0ZSgpO1xuICAgIGlmICghbXV0ZWQgJiYgdGhpcy5sb2FkZWQgJiYgIXRoaXMuYmdtU3RhcnRlZCkge1xuICAgICAgdGhpcy5iZ21TdGFydGVkID0gdHJ1ZTtcbiAgICAgIHRoaXMubWFuYWdlci5wbGF5QmdtKCdiZ20nLCB7IGxvb3A6IHRydWUsIHZvbHVtZTogMC4zNCwgZmFkZU1zOiA0MDAgfSk7XG4gICAgfVxuICAgIHJldHVybiBtdXRlZDtcbiAgfVxuXG4gIHB1YmxpYyBpc011dGVkKCk6IGJvb2xlYW4ge1xuICAgIHJldHVybiB0aGlzLm1hbmFnZXIuaXNNdXRlZCgpO1xuICB9XG59XG4iLCAiaW1wb3J0IHR5cGUgeyBJdGVtS2V5LCBQdXp6bGVNb2RlLCBTZXR0aW5nS2V5LCBUd2lzdFRhZyB9IGZyb20gJy4vdHlwZXMnO1xuXG5leHBvcnQgdHlwZSBMYW5nID0gJ3poJyB8ICdlbic7XG5cbmNvbnN0IExBTkdfU1RPUkFHRV9LRVkgPSAnc2hpaHR6dV9nYXJkZW5fbGFuZ192MSc7XG5cbi8qKlxuICogRGVmYXVsdCB0byBTaW1wbGlmaWVkIENoaW5lc2UgKCd6aCcpLlxuICogQXV0b21hdGljYWxseSBzd2l0Y2ggdG8gRW5nbGlzaCAoJ2VuJykgaWYgdGhlIHN5c3RlbS9icm93c2VyIGxhbmd1YWdlIGlzIEVuZ2xpc2guXG4gKiBSZXNwZWN0cyBhIHNhdmVkIG1hbnVhbCB1c2VyIG92ZXJyaWRlIHdoZW4gcHJlc2VudC5cbiAqL1xuZXhwb3J0IGZ1bmN0aW9uIGRldGVjdEluaXRpYWxMYW5nKCk6IExhbmcge1xuICB0cnkge1xuICAgIGNvbnN0IHNhdmVkID0gd2luZG93LmxvY2FsU3RvcmFnZT8uZ2V0SXRlbShMQU5HX1NUT1JBR0VfS0VZKTtcbiAgICBpZiAoc2F2ZWQgPT09ICd6aCcgfHwgc2F2ZWQgPT09ICdlbicpIHtcbiAgICAgIHJldHVybiBzYXZlZDtcbiAgICB9XG4gIH0gY2F0Y2gge1xuICAgIC8vIElnbm9yZSBzdG9yYWdlIGFjY2VzcyBlcnJvcnNcbiAgfVxuXG4gIGNvbnN0IGNhbmRpZGF0ZXM6IHN0cmluZ1tdID0gW107XG4gIGlmICh0eXBlb2YgbmF2aWdhdG9yICE9PSAndW5kZWZpbmVkJykge1xuICAgIGlmIChBcnJheS5pc0FycmF5KG5hdmlnYXRvci5sYW5ndWFnZXMpKSB7XG4gICAgICBjYW5kaWRhdGVzLnB1c2goLi4ubmF2aWdhdG9yLmxhbmd1YWdlcyk7XG4gICAgfVxuICAgIGlmIChuYXZpZ2F0b3IubGFuZ3VhZ2UpIHtcbiAgICAgIGNhbmRpZGF0ZXMucHVzaChuYXZpZ2F0b3IubGFuZ3VhZ2UpO1xuICAgIH1cbiAgfVxuXG4gIGNvbnN0IHByaW1hcnkgPSAoY2FuZGlkYXRlc1swXSB8fCAnJykudG9Mb3dlckNhc2UoKTtcbiAgcmV0dXJuIHByaW1hcnkuc3RhcnRzV2l0aCgnZW4nKSA/ICdlbicgOiAnemgnO1xufVxuXG5sZXQgY3VycmVudExhbmc6IExhbmcgPSBkZXRlY3RJbml0aWFsTGFuZygpO1xuY29uc3QgbGlzdGVuZXJzID0gbmV3IFNldDwobGFuZzogTGFuZykgPT4gdm9pZD4oKTtcblxuZXhwb3J0IGZ1bmN0aW9uIGdldExhbmcoKTogTGFuZyB7XG4gIHJldHVybiBjdXJyZW50TGFuZztcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIHNldExhbmcobGFuZzogTGFuZywgcGVyc2lzdCA9IHRydWUpOiB2b2lkIHtcbiAgaWYgKGxhbmcgIT09ICd6aCcgJiYgbGFuZyAhPT0gJ2VuJykgcmV0dXJuO1xuICBpZiAocGVyc2lzdCkge1xuICAgIHRyeSB7XG4gICAgICB3aW5kb3cubG9jYWxTdG9yYWdlPy5zZXRJdGVtKExBTkdfU1RPUkFHRV9LRVksIGxhbmcpO1xuICAgIH0gY2F0Y2gge1xuICAgICAgLy8gSWdub3JlIHN0b3JhZ2UgYWNjZXNzIGVycm9yc1xuICAgIH1cbiAgfVxuICBpZiAoY3VycmVudExhbmcgPT09IGxhbmcpIHJldHVybjtcbiAgY3VycmVudExhbmcgPSBsYW5nO1xuICBkb2N1bWVudC5kb2N1bWVudEVsZW1lbnQubGFuZyA9IGxhbmcgPT09ICd6aCcgPyAnemgtQ04nIDogJ2VuJztcbiAgZG9jdW1lbnQudGl0bGUgPSB0KCdnYW1lVGl0bGUnKTtcbiAgZm9yIChjb25zdCBjYiBvZiBsaXN0ZW5lcnMpIHtcbiAgICBjYihsYW5nKTtcbiAgfVxufVxuXG5leHBvcnQgZnVuY3Rpb24gdG9nZ2xlTGFuZygpOiBMYW5nIHtcbiAgY29uc3QgbmV4dDogTGFuZyA9IGN1cnJlbnRMYW5nID09PSAnemgnID8gJ2VuJyA6ICd6aCc7XG4gIHNldExhbmcobmV4dCwgdHJ1ZSk7XG4gIHJldHVybiBuZXh0O1xufVxuXG5leHBvcnQgZnVuY3Rpb24gb25MYW5nQ2hhbmdlKGNiOiAobGFuZzogTGFuZykgPT4gdm9pZCk6ICgpID0+IHZvaWQge1xuICBsaXN0ZW5lcnMuYWRkKGNiKTtcbiAgcmV0dXJuICgpID0+IGxpc3RlbmVycy5kZWxldGUoY2IpO1xufVxuXG5leHBvcnQgaW50ZXJmYWNlIFRyYW5zbGF0aW9uVGFibGUge1xuICBnYW1lVGl0bGU6IHN0cmluZztcbiAgdGl0bGVTdWJ0aXRsZTogc3RyaW5nO1xuICBiZXN0U3RyZWFrOiBzdHJpbmc7XG4gIGF2Z1N0ZXBzTGVmdDogc3RyaW5nO1xuICBiZXN0U2NvcmU6IHN0cmluZztcbiAgcGxheUVuZGxlc3M6IHN0cmluZztcbiAgbGVhZGVyYm9hcmQ6IHN0cmluZztcbiAgaG93VG9QbGF5OiBzdHJpbmc7XG4gIGh1ZFJvdW5kOiBzdHJpbmc7XG4gIGh1ZFN0ZXBzTGVmdDogc3RyaW5nO1xuICBodWRTY29yZTogc3RyaW5nO1xuICBodWRTdHJlYWs6IHN0cmluZztcbiAgYnRuUmFua3M6IHN0cmluZztcbiAgYnRuR3VpZGU6IHN0cmluZztcbiAgYnRuU291bmQ6IHN0cmluZztcbiAgYnRuTXV0ZWQ6IHN0cmluZztcbiAgYnRuTGFuZ1RvZ2dsZTogc3RyaW5nO1xuICBidG5MYW5nQXJpYTogc3RyaW5nO1xuICBidG5SZWFkeTogc3RyaW5nO1xuICBidG5CYXJrOiBzdHJpbmc7XG4gIGJ0bkJhcmtVcmdlbnQ6IHN0cmluZztcbiAgc2hvcnRjdXRTcGFjZTogc3RyaW5nO1xuICBob3dUb1RpdGxlOiBzdHJpbmc7XG4gIGhvd1RvU3VidGl0bGU6IHN0cmluZztcbiAgaG93VG9TdGVwMVRpdGxlOiBzdHJpbmc7XG4gIGhvd1RvU3RlcDFCb2R5OiBzdHJpbmc7XG4gIGhvd1RvU3RlcDJUaXRsZTogc3RyaW5nO1xuICBob3dUb1N0ZXAyQm9keTogc3RyaW5nO1xuICBob3dUb1N0ZXAzVGl0bGU6IHN0cmluZztcbiAgaG93VG9TdGVwM0JvZHk6IHN0cmluZztcbiAgaG93VG9TdGVwNFRpdGxlOiBzdHJpbmc7XG4gIGhvd1RvU3RlcDRCb2R5OiBzdHJpbmc7XG4gIGJ0bkNsb3NlSG93VG86IHN0cmluZztcbiAgcmNQb2ludHNMYWJlbDogc3RyaW5nO1xuICByY1N0ZXBzTGFiZWw6IHN0cmluZztcbiAgcmNTdHJlYWtMYWJlbDogc3RyaW5nO1xuICByY1RvdGFsTGFiZWw6IHN0cmluZztcbiAgYnRuTmV4dFJvdW5kOiBzdHJpbmc7XG4gIGdvVGl0bGU6IHN0cmluZztcbiAgZ29TY29yZUxhYmVsOiBzdHJpbmc7XG4gIGdvU3RyZWFrTGFiZWw6IHN0cmluZztcbiAgZ29BdmdTdGVwc0xhYmVsOiBzdHJpbmc7XG4gIGdvQmVzdFN0cmVha0xhYmVsOiBzdHJpbmc7XG4gIGJ0blBsYXlBZ2Fpbjogc3RyaW5nO1xuICBidG5EYWlseUxlYWRlcmJvYXJkOiBzdHJpbmc7XG4gIGxiVGl0bGU6IHN0cmluZztcbiAgbGJEZWZhdWx0U3VidGl0bGU6IHN0cmluZztcbiAgbGJZb3VyTmlja25hbWU6IHN0cmluZztcbiAgbGJTYXZlOiBzdHJpbmc7XG4gIGxiQ29sUGxheWVyOiBzdHJpbmc7XG4gIGxiQ29sU3RyZWFrOiBzdHJpbmc7XG4gIGxiQ29sQXZnU3RlcHM6IHN0cmluZztcbiAgbGJDb2xTY29yZTogc3RyaW5nO1xuICBidG5CYWNrVG9HYXJkZW46IHN0cmluZztcbiAgZGVmYXVsdE5pY2tuYW1lOiBzdHJpbmc7XG4gIHlvdVRhZzogc3RyaW5nO1xuICB0b2FzdE5pY2tuYW1lU2F2ZWQ6IHN0cmluZztcbiAgdG9hc3RGaXJzdFJvdW5kOiBzdHJpbmc7XG4gIHRvYXN0TWlycm9yUGVlazogc3RyaW5nO1xuICB0b2FzdE1pcnJvckZsaXBwZWQ6IHN0cmluZztcbiAgdG9hc3RTaG9wcGluZ1BlZWs6IHN0cmluZztcbiAgdG9hc3RQYWlyc1BlZWs6IHN0cmluZztcbiAgdG9hc3RHb29kQmFyazogc3RyaW5nO1xuICB0b2FzdERlY295U29jazogc3RyaW5nO1xuICB0b2FzdEJyZWV6ZVN3YXA6IHN0cmluZztcbiAgdG9hc3RCaXJkVHJhcDogc3RyaW5nO1xuICB0b2FzdEJ1dHRlcmZseVRyYXA6IHN0cmluZztcbiAgdG9hc3RQZXRNb2NoaTogc3RyaW5nO1xuICBmbG9hdFdvb2Y6IHN0cmluZztcbiAgZmxvYXRXb29mQm9udXM6IHN0cmluZztcbiAgZmxvYXRQcmVzc0Jhcms6IHN0cmluZztcbiAgZmxvYXREZWNveTogc3RyaW5nO1xuICBmbG9hdEdvbGRlbjogc3RyaW5nO1xuICBmbG9hdE5vdE9uTGlzdDogc3RyaW5nO1xuICBwcmFpc2VzOiBzdHJpbmdbXTtcbiAgc2V0dGluZ3M6IFJlY29yZDxTZXR0aW5nS2V5LCBzdHJpbmc+O1xuICBtb2RlczogUmVjb3JkPFB1enpsZU1vZGUsIHN0cmluZz47XG4gIHR3aXN0czogUmVjb3JkPFR3aXN0VGFnLCBzdHJpbmc+O1xuICBpdGVtczogUmVjb3JkPEl0ZW1LZXksIHN0cmluZz47XG59XG5cbmNvbnN0IFpIOiBUcmFuc2xhdGlvblRhYmxlID0ge1xuICBnYW1lVGl0bGU6ICdcdTg5N0ZcdTY1QkRcdTcyQUNcdTg5RTNcdThDMUNcdTgyQjFcdTU2RUQnLFxuICB0aXRsZVN1YnRpdGxlOiAnXHU1NDhDXHU1QzBGXHU4OTdGXHU2NUJEXHU3MkFDXHUzMDBDXHU5RUJCXHU4NUFGXHUzMDBEXHU0RTAwXHU4RDc3XHU2RjJCXHU2QjY1XHU5NjMzXHU1MTQ5XHU1QkEyXHU1Mzg1XHUzMDAxXHU4MkIxXHU1NkVEXHU0RTBFXHU4MkIxXHU1RTAyXHVGRjBDXHU1RjAwXHU1NDJGXHU2RTI5XHU5OUE4XHU3Njg0XHU2NUUwXHU1QzNEXHU4QkIwXHU1RkM2XHU1NUM1XHU2M0EyXHU0RTRCXHU2NUM1XHUzMDAyJyxcbiAgYmVzdFN0cmVhazogJ1x1NjcwMFx1OUFEOFx1OEZERVx1ODBEQycsXG4gIGF2Z1N0ZXBzTGVmdDogJ1x1NUU3M1x1NTc0N1x1NEY1OVx1NkI2NScsXG4gIGJlc3RTY29yZTogJ1x1NjcwMFx1OUFEOFx1NTIwNlx1NjU3MCcsXG4gIHBsYXlFbmRsZXNzOiAnXHU1RjAwXHU1OUNCXHU2NUUwXHU1QzNEXHU2QTIxXHU1RjBGJyxcbiAgbGVhZGVyYm9hcmQ6ICdcdUQ4M0NcdURGQzYgXHU2MzkyXHU4ODRDXHU2OTlDJyxcbiAgaG93VG9QbGF5OiAnPyBcdTczQTlcdTZDRDVcdThCRjRcdTY2MEUnLFxuICBodWRSb3VuZDogJ1x1NTE3M1x1NTM2MScsXG4gIGh1ZFN0ZXBzTGVmdDogJ1x1NTI2OVx1NEY1OVx1NkI2NVx1NjU3MCcsXG4gIGh1ZFNjb3JlOiAnXHU1MjA2XHU2NTcwJyxcbiAgaHVkU3RyZWFrOiAnXHU4RkRFXHU4MERDJyxcbiAgYnRuUmFua3M6ICdcdUQ4M0NcdURGQzYgXHU2MzkyXHU4ODRDJyxcbiAgYnRuR3VpZGU6ICc/IFx1NzNBOVx1NkNENScsXG4gIGJ0blNvdW5kOiAnXHVEODNEXHVERDBBIFx1OTdGM1x1NjU0OCcsXG4gIGJ0bk11dGVkOiAnXHVEODNEXHVERDA3IFx1OTc1OVx1OTdGMycsXG4gIGJ0bkxhbmdUb2dnbGU6ICdcdTRFMkQvRU4nLFxuICBidG5MYW5nQXJpYTogJ1x1NTIwN1x1NjM2Mlx1NEUyRFx1ODJGMVx1NjU4NycsXG4gIGJ0blJlYWR5OiAnXHU4QkIwXHU1OTdEXHU0RTg2XHVGRjAxXHU1RjAwXHU1OUNCXHU1NUM1XHU2M0EyJyxcbiAgYnRuQmFyazogJ1x1RDgzRFx1REMzRSBcdTZDNkFcdTZDNkFcdUZGMDEnLFxuICBidG5CYXJrVXJnZW50OiAnXHVEODNEXHVEQzNFIFx1NkM2QVx1NkM2QVx1OEQ3Nlx1OEQ3MFx1NUI4M1x1RkYwMScsXG4gIHNob3J0Y3V0U3BhY2U6ICcgKFx1N0E3QVx1NjgzQyknLFxuICBob3dUb1RpdGxlOiAnXHU3M0E5XHU2Q0Q1XHU4QkY0XHU2NjBFJyxcbiAgaG93VG9TdWJ0aXRsZTogJ1x1OEY3Qlx1Njc3RVx1NjJBNFx1ODExMVx1NzY4NFx1NkJDRlx1NjVFNVx1OEJCMFx1NUZDNlx1NEUwRVx1ODlDMlx1NUJERlx1NTI5Qlx1NUMwRlx1N0VDM1x1NEU2MCcsXG4gIGhvd1RvU3RlcDFUaXRsZTogJzEuIFx1NTE0OFx1NzcwQlx1NTE4RFx1OEJCMFx1RkYxQScsXG4gIGhvd1RvU3RlcDFCb2R5OiAnXHU2QkNGXHU1MTczXHU1RjAwXHU1OUNCXHU5MEZEXHU0RjFBXHU3N0VEXHU2NjgyXHU1QzU1XHU3OTNBXHU5NjkwXHU4NUNGXHU3Njg0XHU3M0E5XHU1MTc3XHUzMDAxXHU5NkY2XHU5OERGXHUzMDAxXHU4MkIxXHU2NzM1XHU2MjE2XHU2NTcwXHU1QjU3XHU2QzE0XHU1NDczXHU4REIzXHU4RkY5XHVGRjBDXHU5NjhGXHU1NDBFXHU3RkZCXHU5NzYyXHU5NjkwXHU4NUNGXHUzMDAyJyxcbiAgaG93VG9TdGVwMlRpdGxlOiAnMi4gXHU3MEI5XHU1MUZCXHU1NUM1XHU2M0EyXHVGRjFBJyxcbiAgaG93VG9TdGVwMkJvZHk6ICdcdTcwQjlcdTUxRkJcdTRFRkJcdTYxMEZcdTUzNjFcdTcyNDdcdThCQTlcdTlFQkJcdTg1QUZcdTVDMEZcdThERDFcdThGQzdcdTUzQkJcdTdGRkJcdTVGMDBcdTVCODNcdUZGMENcdTU3Mjg8c3Ryb25nPlx1NTI2OVx1NEY1OVx1NkI2NVx1NjU3MDwvc3Ryb25nPlx1ODAxN1x1NUMzRFx1NTI0RFx1NUI4Q1x1NjIxMFx1NzZFRVx1NjgwN1x1RkYwMScsXG4gIGhvd1RvU3RlcDNUaXRsZTogJzMuIFx1NkM2QVx1NkM2QVx1OEQ3Nlx1OEJCRlx1NUJBMlx1RkYxQScsXG4gIGhvd1RvU3RlcDNCb2R5OiAnXHU4QzAzXHU3NkFFXHU3Njg0XHU1QzBGXHU5RTFGXHU2MjE2XHU4Nzc0XHU4Nzc2XHU2NzA5XHU2NUY2XHU0RjFBXHU5OERFXHU2NzY1XHU5NzM4XHU1MzYwXHU1MzYxXHU3MjQ3XHVGRjBDXHU3MEI5XHU1MUZCPHN0cm9uZz5cdTZDNkFcdTZDNkFcdUZGMDE8L3N0cm9uZz5cdUZGMDhcdTYyMTZcdTYzMDk8c3Ryb25nPlx1N0E3QVx1NjgzQ1x1OTUyRTwvc3Ryb25nPlx1RkYwOVx1OEJBOVx1OUVCQlx1ODVBRlx1NTQxM1x1OEREMVx1NUI4M1x1NEVFQ1x1RkYwMScsXG4gIGhvd1RvU3RlcDRUaXRsZTogJzQuIFx1NjVFMFx1NUMzRFx1NUMwRlx1NjBDQVx1NTU5Q1x1RkYxQScsXG4gIGhvd1RvU3RlcDRCb2R5OiAnXHU3NTU5XHU2MTBGPHN0cm9uZz5cdTlFQzRcdTkxRDFcdTk2RjZcdTk4REY8L3N0cm9uZz5cdUZGMDgrMlx1NkI2NVx1NUU3Nlx1NTJBMFx1NTIwNlx1RkYwOVx1MzAwMTxzdHJvbmc+XHU3MDcwXHU1QzE4XHU4MUVEXHU4ODlDXHU1QjUwPC9zdHJvbmc+XHVGRjA4XHU1OTFBXHU2MjYzMVx1NkI2NVx1RkYwOVx1NEVFNVx1NTNDQTxzdHJvbmc+XHU5NTVDXHU1MENGXHU1M0NEXHU4RjZDPC9zdHJvbmc+XHU1M0Q4XHU1MzE2XHVGRjAxJyxcbiAgYnRuQ2xvc2VIb3dUbzogJ1x1NzdFNVx1OTA1M1x1NEU4Nlx1RkYwQ1x1NUYwMFx1NTlDQlx1NzNBOVx1NTQyN1x1RkYwMScsXG4gIHJjUG9pbnRzTGFiZWw6ICdcdTY3MkNcdTUxNzNcdTVGOTdcdTUyMDYnLFxuICByY1N0ZXBzTGFiZWw6ICdcdTUyNjlcdTRGNTlcdTZCNjVcdTY1NzAnLFxuICByY1N0cmVha0xhYmVsOiAnXHU1RjUzXHU1MjREXHU4RkRFXHU4MERDJyxcbiAgcmNUb3RhbExhYmVsOiAnXHU3RDJGXHU4QkExXHU2MDNCXHU1MjA2JyxcbiAgYnRuTmV4dFJvdW5kOiAnXHU0RTBCXHU0RTAwXHU1MTczIFx1MjE5MicsXG4gIGdvVGl0bGU6ICdcdThCRTVcdTYwRUNcdTYxMEZcdTVDMEZcdTYxQTlcdTRFMDBcdTRFMEJcdTU1NjZcdUZGMDEnLFxuICBnb1Njb3JlTGFiZWw6ICdcdTY3MDBcdTdFQzhcdTVGOTdcdTUyMDYnLFxuICBnb1N0cmVha0xhYmVsOiAnXHU2NzJDXHU2QjIxXHU4RkRFXHU4MERDJyxcbiAgZ29BdmdTdGVwc0xhYmVsOiAnXHU1RTczXHU1NzQ3XHU0RjU5XHU2QjY1JyxcbiAgZ29CZXN0U3RyZWFrTGFiZWw6ICdcdTUzODZcdTUzRjJcdTY3MDBcdTlBRDhcdThGREVcdTgwREMnLFxuICBidG5QbGF5QWdhaW46ICdcdTUxOERcdTY3NjVcdTRFMDBcdTVDNDAnLFxuICBidG5EYWlseUxlYWRlcmJvYXJkOiAnXHVEODNDXHVERkM2IFx1NkJDRlx1NjVFNVx1NjM5Mlx1ODg0Q1x1Njk5QycsXG4gIGxiVGl0bGU6ICdcdTZCQ0ZcdTY1RTVcdThGREVcdTgwRENcdTYzOTJcdTg4NENcdTY5OUMnLFxuICBsYkRlZmF1bHRTdWJ0aXRsZTogJ1x1NjMwOVx1OEZERVx1N0VFRFx1OTAxQVx1NTE3M1x1OEJCMFx1NUY1NVx1NEUwRVx1NUU3M1x1NTc0N1x1NTI2OVx1NEY1OVx1NkI2NVx1NjU3MFx1NjM5Mlx1NTQwRCcsXG4gIGxiWW91ck5pY2tuYW1lOiAnXHU0RjYwXHU3Njg0XHU2NjM1XHU3OUYwXHVGRjFBJyxcbiAgbGJTYXZlOiAnXHU0RkREXHU1QjU4JyxcbiAgbGJDb2xQbGF5ZXI6ICdcdTczQTlcdTVCQjYnLFxuICBsYkNvbFN0cmVhazogJ1x1OEZERVx1ODBEQycsXG4gIGxiQ29sQXZnU3RlcHM6ICdcdTVFNzNcdTU3NDdcdTRGNTlcdTZCNjUnLFxuICBsYkNvbFNjb3JlOiAnXHU1MjA2XHU2NTcwJyxcbiAgYnRuQmFja1RvR2FyZGVuOiAnXHU4RkQ0XHU1NkRFXHU4MkIxXHU1NkVEJyxcbiAgZGVmYXVsdE5pY2tuYW1lOiAnXHU4MkIxXHU1NkVEXHU1OTdEXHU1M0NCJyxcbiAgeW91VGFnOiAnXHVGRjA4XHU0RjYwXHVGRjA5JyxcbiAgdG9hc3ROaWNrbmFtZVNhdmVkOiAnXHU2NjM1XHU3OUYwXHU1REYyXHU0RkREXHU1QjU4XHVGRjAxJyxcbiAgdG9hc3RGaXJzdFJvdW5kOiAnXHU1MTQ4XHU4QkIwXHU0RjRGXHU1MzYxXHU3MjQ3XHU0RjREXHU3RjZFXHVGRjBDXHU3MEI5XHU1MUZCXHU4QkE5XHU5RUJCXHU4NUFGXHU1M0JCXHU1NUM1XHU2M0EyXHU5MTREXHU1QkY5XHVGRjBDXHU1QzBGXHU5RTFGXHU5OERFXHU2NzY1XHU2NUY2XHU2MzA5XHUzMDBDXHU2QzZBXHU2QzZBXHVGRjAxXHUzMDBEXHU4RDc2XHU4RDcwXHU1QjgzXHVGRjAxJyxcbiAgdG9hc3RNaXJyb3JQZWVrOiAnXHU5NTVDXHU1MENGXHU1M0NEXHU4RjZDXHVGRjAxXHU0RUQ0XHU3RUM2XHU3NzBCXHU1OTdEXHUyMDE0XHUyMDE0XHU3RkZCXHU5NzYyXHU1NDBFXHU2OENCXHU3NkQ4XHU0RjFBXHU1REU2XHU1M0YzXHU5NTVDXHU1MENGXHVGRjAxJyxcbiAgdG9hc3RNaXJyb3JGbGlwcGVkOiAnXHU2OENCXHU3NkQ4XHU1REYyXHU1REU2XHU1M0YzXHU5NTVDXHU1MENGXHU1M0NEXHU4RjZDXHVGRjAxXHU1RjAwXHU1OUNCXHU1NUM1XHU2M0EyXHU1NDI3XHVGRjAxJyxcbiAgdG9hc3RTaG9wcGluZ1BlZWs6ICdcdTVGRUJcdThCQjBcdTRGNEZcdTlFQkJcdTg1QUZcdTVGQzNcdTYxM0ZcdTUzNTVcdTkxQ0NcdTc2ODRcdTVCOURcdThEMURcdTg1Q0ZcdTU3MjhcdTU0RUFcdTkxQ0NcdUZGMDEnLFxuICB0b2FzdFBhaXJzUGVlazogJ1x1NUZFQlx1OEJCMFx1NEY0Rlx1OTY5MFx1ODVDRlx1NzY4NFx1NzNBOVx1NTE3N1x1MzAwMVx1OTZGNlx1OThERlx1NEUwRVx1ODJCMVx1NjczNVx1NEY0RFx1N0Y2RVx1RkYwMScsXG4gIHRvYXN0R29vZEJhcms6ICdcdTZDNkFcdTVGOTdcdTZGMDJcdTRFQUVcdUZGMDFcdTVDMEZcdThCQkZcdTVCQTJcdTYyOEFcdTUzNjFcdTcyNDdcdTY1M0VcdTRFMEJcdTk4REVcdThENzBcdTU1NjZcdUZGMDEnLFxuICB0b2FzdERlY295U29jazogJ1x1OEUyOVx1NTIzMFx1NzA3MFx1NUMxOFx1ODFFRFx1ODg5Q1x1NUI1MFx1NTU2Nlx1RkYwMVx1OUVCQlx1ODVBRlx1NjI1M1x1NEU4Nlx1NEUyQVx1NTVCN1x1NTY4Rlx1RkYwOFx1NTkxQVx1NjI2MzFcdTZCNjVcdUZGMDlcdTMwMDInLFxuICB0b2FzdEJyZWV6ZVN3YXA6ICdcdTRFMDBcdTk2MzVcdTVGQUVcdTk4Q0VcdTYyQzJcdThGQzdcdUZGMDFcdTRFMjRcdTVGMjBcdTUzNjFcdTcyNDdcdTYwODRcdTYwODRcdTRFOTJcdTYzNjJcdTRFODZcdTRGNERcdTdGNkVcdUZGMDEnLFxuICB0b2FzdEJpcmRUcmFwOiAnXHU0RTAwXHU1M0VBXHU1QzBGXHU5RTFGXHU4NDNEXHU1NzI4XHU1MzYxXHU3MjQ3XHU0RTBBXHU1NTY2XHVGRjAxXHU1RkVCXHU3MEI5XHUzMDBDXHU2QzZBXHU2QzZBXHVGRjAxXHUzMDBEXHU4RDc2XHU4RDcwXHU1QjgzXHVGRjAxJyxcbiAgdG9hc3RCdXR0ZXJmbHlUcmFwOiAnXHU0RTAwXHU1M0VBXHU4Nzc0XHU4Nzc2XHU1MDVDXHU1NzI4XHU1MzYxXHU3MjQ3XHU0RTBBXHU1NTY2XHVGRjAxXHU1RkVCXHU3MEI5XHUzMDBDXHU2QzZBXHU2QzZBXHVGRjAxXHUzMDBEXHU4RDc2XHU4RDcwXHU1QjgzXHVGRjAxJyxcbiAgdG9hc3RQZXRNb2NoaTogJ1x1OUVCQlx1ODVBRlx1NUYwMFx1NUZDM1x1NTczMFx1NjQ0N1x1OEQ3N1x1NEU4Nlx1NUMwRlx1NUMzRVx1NURGNFx1RkYwMVx1MjY2NScsXG4gIGZsb2F0V29vZjogJ1x1NkM2QVx1NkM2QVx1RkYwMScsXG4gIGZsb2F0V29vZkJvbnVzOiAnXHU2QzZBXHU2QzZBXHVGRjAxKzUwJyxcbiAgZmxvYXRQcmVzc0Jhcms6ICdcdTVGRUJcdTYzMDlcdTMwMENcdTZDNkFcdTZDNkFcdUZGMDFcdTMwMERcdThENzZcdThENzBcdTVCODNcdUZGMDEnLFxuICBmbG9hdERlY295OiAnXHU5NjNGXHU1NjhGXHVGRjAxLTEgXHU5ODlEXHU1OTE2XHU2QjY1XHU2NTcwJyxcbiAgZmxvYXRHb2xkZW46ICdcdTlFQzRcdTkxRDFcdTk2RjZcdTk4REZcdUZGMDErMTUwICYgKzJcdTZCNjUnLFxuICBmbG9hdE5vdE9uTGlzdDogJ1x1NEUwRFx1NTcyOFx1NUZDM1x1NjEzRlx1NTM1NVx1OTFDQ1x1RkYwMScsXG4gIHByYWlzZXM6IFsnXHU1NUM1XHU4OUM5XHU4RDg1XHU4RDVFXHVGRjAxJywgJ1x1ODA2QVx1NjYwRVx1NUMwRlx1NzJEN1x1RkYwMScsICdcdThEODVcdTVGM0FcdThCQjBcdTVGQzZcdUZGMDEnLCAnXHU4MkIxXHU1NkVEXHU1MUEwXHU1MTlCXHVGRjAxJywgJ1x1NkUyOVx1OTlBOFx1NTkyN1x1ODBEQ1x1RkYwMSddLFxuICBzZXR0aW5nczoge1xuICAgIGxpdmluZ19yb29tOiAnXHU2RTI5XHU5OUE4XHU1QkEyXHU1Mzg1JyxcbiAgICBzdW5ueV9nYXJkZW46ICdcdTk2MzNcdTUxNDlcdTgyQjFcdTU2RUQnLFxuICAgIGZsb3dlcl9tYXJrZXQ6ICdcdTY2MjVcdTY1RTVcdTgyQjFcdTVFMDInLFxuICB9LFxuICBtb2Rlczoge1xuICAgIHBhaXJzOiAnXHU2QzE0XHU1NDczXHU5MTREXHU1QkY5JyxcbiAgICB0cmFpbDogJ1x1NkMxNFx1NTQ3M1x1OERCM1x1OEZGOScsXG4gICAgc2hvcHBpbmc6ICdcdTgyQjFcdTU2RURcdTVGQzNcdTYxM0ZcdTUzNTUnLFxuICB9LFxuICB0d2lzdHM6IHtcbiAgICBtaXJyb3I6ICdcdTk1NUNcdTUwQ0ZcdTUzQ0RcdThGNkMnLFxuICAgIGRlY295czogJ1x1NUU3Mlx1NjI3MFx1ODg5Q1x1NUI1MCcsXG4gICAgdHJhcHM6ICdcdTYzNjNcdTg2Q0JcdThCQkZcdTVCQTInLFxuICAgIGdvbGRlbjogJ1x1OUVDNFx1OTFEMVx1OTZGNlx1OThERicsXG4gICAgYnJlZXplOiAnXHU1RkFFXHU5OENFXHU2MzYyXHU0RjREJyxcbiAgfSxcbiAgaXRlbXM6IHtcbiAgICBpdGVtX2JvbmU6ICdcdTlBQThcdTU5MzRcdTk5N0NcdTVFNzInLFxuICAgIGl0ZW1fYmFsbDogJ1x1N0Y1MVx1NzQwMycsXG4gICAgaXRlbV9kdWNrOiAnXHU1QzBGXHU5RUM0XHU5RTJEJyxcbiAgICBpdGVtX3lhcm46ICdcdTZCREJcdTdFQkZcdTc0MDMnLFxuICAgIGl0ZW1fc3VuZmxvd2VyOiAnXHU1NDExXHU2NUU1XHU4NDc1JyxcbiAgICBpdGVtX3Jvc2U6ICdcdTgyQjFcdTU2RURcdTczQUJcdTc0NzAnLFxuICAgIGl0ZW1fdGVhY3VwOiAnXHU3ODhFXHU4MkIxXHU4MzM2XHU2NzZGJyxcbiAgICBpdGVtX2dvbGRlbl90cmVhdDogJ1x1OUVDNFx1OTFEMVx1OTZGNlx1OThERicsXG4gICAgaXRlbV9kZWNveTogJ1x1NzA3MFx1NUMxOFx1ODFFRFx1ODg5Q1x1NUI1MCcsXG4gIH0sXG59O1xuXG5jb25zdCBFTjogVHJhbnNsYXRpb25UYWJsZSA9IHtcbiAgZ2FtZVRpdGxlOiAnU2hpaCBUenUgUHV6emxlIEdhcmRlbicsXG4gIHRpdGxlU3VidGl0bGU6ICdFeHBsb3JlIHN1bmxpdCByb29tcywgZ2FyZGVucywgYW5kIGZsb3dlciBtYXJrZXRzIHdpdGggTW9jaGkgaW4gYW4gZW5kbGVzcyBicmFpbi10cmFpbmluZyBtZW1vcnkgYWR2ZW50dXJlLicsXG4gIGJlc3RTdHJlYWs6ICdCZXN0IFN0cmVhaycsXG4gIGF2Z1N0ZXBzTGVmdDogJ0F2ZyBTdGVwcyBMZWZ0JyxcbiAgYmVzdFNjb3JlOiAnQmVzdCBTY29yZScsXG4gIHBsYXlFbmRsZXNzOiAnUGxheSBFbmRsZXNzIE1vZGUnLFxuICBsZWFkZXJib2FyZDogJ1x1RDgzQ1x1REZDNiBMZWFkZXJib2FyZCcsXG4gIGhvd1RvUGxheTogJz8gSG93IHRvIFBsYXknLFxuICBodWRSb3VuZDogJ1JvdW5kJyxcbiAgaHVkU3RlcHNMZWZ0OiAnU3RlcHMgTGVmdCcsXG4gIGh1ZFNjb3JlOiAnU2NvcmUnLFxuICBodWRTdHJlYWs6ICdTdHJlYWsnLFxuICBidG5SYW5rczogJ1x1RDgzQ1x1REZDNiBSYW5rcycsXG4gIGJ0bkd1aWRlOiAnPyBHdWlkZScsXG4gIGJ0blNvdW5kOiAnXHVEODNEXHVERDBBIFNvdW5kJyxcbiAgYnRuTXV0ZWQ6ICdcdUQ4M0RcdUREMDcgTXV0ZWQnLFxuICBidG5MYW5nVG9nZ2xlOiAnXHU0RTJEXHU2NTg3L0VOJyxcbiAgYnRuTGFuZ0FyaWE6ICdTd2l0Y2ggTGFuZ3VhZ2UnLFxuICBidG5SZWFkeTogJ1JlYWR5ISBTdGFydCBTbmlmZmluZycsXG4gIGJ0bkJhcms6ICdcdUQ4M0RcdURDM0UgQmFyayEnLFxuICBidG5CYXJrVXJnZW50OiAnXHVEODNEXHVEQzNFIEJhcmsgdG8gU2hvbyEnLFxuICBzaG9ydGN1dFNwYWNlOiAnIChTcGFjZSknLFxuICBob3dUb1RpdGxlOiAnSG93IHRvIFBsYXknLFxuICBob3dUb1N1YnRpdGxlOiAnQSBnZW50bGUgZGFpbHkgd29ya291dCBmb3IgbWVtb3J5ICYgb2JzZXJ2YXRpb24nLFxuICBob3dUb1N0ZXAxVGl0bGU6ICcxLiBQZWVrICYgUmVtZW1iZXI6JyxcbiAgaG93VG9TdGVwMUJvZHk6ICdFYWNoIHJvdW5kIGJyaWVmbHkgcmV2ZWFscyB0aGUgaGlkZGVuIHRveXMsIHRyZWF0cywgZmxvd2Vycywgb3IgYSBudW1iZXJlZCBzY2VudCB0cmFpbCBiZWZvcmUgZmxpcHBpbmcgb3Zlci4nLFxuICBob3dUb1N0ZXAyVGl0bGU6ICcyLiBUYXAgdG8gU25pZmY6JyxcbiAgaG93VG9TdGVwMkJvZHk6ICdUYXAgYW55IHRpbGUgdG8gc2VuZCBNb2NoaSBvdmVyIHRvIGZsaXAgaXQuIEZpbmlzaCB0aGUgcHV6emxlIGJlZm9yZSB5b3VyIDxzdHJvbmc+U3RlcHMgTGVmdDwvc3Ryb25nPiBydW4gb3V0IScsXG4gIGhvd1RvU3RlcDNUaXRsZTogJzMuIEJhcmsgYXQgVmlzaXRvcnM6JyxcbiAgaG93VG9TdGVwM0JvZHk6ICdQbGF5ZnVsIGJpcmRzIGFuZCBidXR0ZXJmbGllcyBzb21ldGltZXMgc3dvb3AgaW4gdG8gZ3VhcmQgYSB0aWxlLiBQcmVzcyA8c3Ryb25nPkJhcmshPC9zdHJvbmc+IChvciA8c3Ryb25nPlNwYWNlPC9zdHJvbmc+KSBzbyBNb2NoaSBzY2FyZXMgdGhlbSBvZmYgYW5kIGRyb3BzIHRoZSB0aWxlIScsXG4gIGhvd1RvU3RlcDRUaXRsZTogJzQuIEVuZGxlc3MgVHdpc3RzOicsXG4gIGhvd1RvU3RlcDRCb2R5OiAnV2F0Y2ggZm9yIDxzdHJvbmc+R29sZGVuIFRyZWF0czwvc3Ryb25nPiAoKzIgc3RlcHMgJmFtcDsgYm9udXMgcG9pbnRzKSwgPHN0cm9uZz5EZWNveSBTb2Nrczwvc3Ryb25nPiAoLTEgZXh0cmEgc3RlcCksIGFuZCA8c3Ryb25nPk1pcnJvciBUd2lzdHM8L3N0cm9uZz4hJyxcbiAgYnRuQ2xvc2VIb3dUbzogXCJHb3QgSXQsIExldCdzIFBsYXkhXCIsXG4gIHJjUG9pbnRzTGFiZWw6ICdSb3VuZCBQb2ludHMnLFxuICByY1N0ZXBzTGFiZWw6ICdTdGVwcyBSZW1haW5pbmcnLFxuICByY1N0cmVha0xhYmVsOiAnV2luIFN0cmVhaycsXG4gIHJjVG90YWxMYWJlbDogJ1RvdGFsIFNjb3JlJyxcbiAgYnRuTmV4dFJvdW5kOiAnTmV4dCBSb3VuZCBcdTIxOTInLFxuICBnb1RpdGxlOiAnVGltZSBmb3IgYSBDb3p5IE5hcCEnLFxuICBnb1Njb3JlTGFiZWw6ICdGaW5hbCBTY29yZScsXG4gIGdvU3RyZWFrTGFiZWw6ICdSdW4gU3RyZWFrJyxcbiAgZ29BdmdTdGVwc0xhYmVsOiAnQXZnIFN0ZXBzIExlZnQnLFxuICBnb0Jlc3RTdHJlYWtMYWJlbDogJ0Jlc3QgU3RyZWFrJyxcbiAgYnRuUGxheUFnYWluOiAnUGxheSBBZ2FpbicsXG4gIGJ0bkRhaWx5TGVhZGVyYm9hcmQ6ICdcdUQ4M0NcdURGQzYgRGFpbHkgTGVhZGVyYm9hcmQnLFxuICBsYlRpdGxlOiAnRGFpbHkgU3RyZWFrIExlYWRlcmJvYXJkJyxcbiAgbGJEZWZhdWx0U3VidGl0bGU6ICdSYW5rZWQgYnkgY29uc2VjdXRpdmUgd2luIHN0cmVhayAmIGF2Zy4gcmVtYWluaW5nIHN0ZXBzJyxcbiAgbGJZb3VyTmlja25hbWU6ICdZb3VyIE5pY2tuYW1lOicsXG4gIGxiU2F2ZTogJ1NhdmUnLFxuICBsYkNvbFBsYXllcjogJ1BsYXllcicsXG4gIGxiQ29sU3RyZWFrOiAnU3RyZWFrJyxcbiAgbGJDb2xBdmdTdGVwczogJ0F2ZyBTdGVwcycsXG4gIGxiQ29sU2NvcmU6ICdTY29yZScsXG4gIGJ0bkJhY2tUb0dhcmRlbjogJ0JhY2sgdG8gR2FyZGVuJyxcbiAgZGVmYXVsdE5pY2tuYW1lOiAnR2FyZGVuRnJpZW5kJyxcbiAgeW91VGFnOiAnIChZb3UpJyxcbiAgdG9hc3ROaWNrbmFtZVNhdmVkOiAnTmlja25hbWUgc2F2ZWQhJyxcbiAgdG9hc3RGaXJzdFJvdW5kOiAnUGVlayBhdCB0aGUgdGlsZXMsIHRhcCB0byBzbmlmZiBwYWlycywgYW5kIHByZXNzIEJhcmshIGlmIGEgYmlyZCBzd29vcHMgaW4hJyxcbiAgdG9hc3RNaXJyb3JQZWVrOiAnTWlycm9yIFR3aXN0ISBXYXRjaCBjbG9zZWx5IFx1MjAxNCB0aGUgYm9hcmQgd2lsbCBtaXJyb3IhJyxcbiAgdG9hc3RNaXJyb3JGbGlwcGVkOiAnQm9hcmQgbWlycm9yZWQgbGVmdC10by1yaWdodCEgTm93IHN0YXJ0IHNuaWZmaW5nIScsXG4gIHRvYXN0U2hvcHBpbmdQZWVrOiBcIk1lbW9yaXplIHdoZXJlIE1vY2hpJ3Mgd2lzaC1saXN0IGl0ZW1zIGFyZSBoaWRpbmchXCIsXG4gIHRvYXN0UGFpcnNQZWVrOiAnUGVlayBhbmQgcmVtZW1iZXIgdGhlIGhpZGRlbiB0b3lzICYgdHJlYXRzIScsXG4gIHRvYXN0R29vZEJhcms6ICdHb29kIGJhcmshIFZpc2l0b3IgZHJvcHBlZCB0aGUgdGlsZSEnLFxuICB0b2FzdERlY295U29jazogJ0R1c3R5IGRlY295IHNvY2shIE1vY2hpIHNuZWV6ZWQgKC0xIGV4dHJhIHN0ZXApLicsXG4gIHRvYXN0QnJlZXplU3dhcDogJ0dlbnRsZSBCcmVlemUhIFR3byB0aWxlcyBncmFjZWZ1bGx5IHN3YXBwZWQgcGxhY2VzIScsXG4gIHRvYXN0QmlyZFRyYXA6ICdBIGNoZWVyZnVsIHNvbmdiaXJkIGxhbmRlZCBvbiBhIHRpbGUhIFByZXNzIEJhcmshIHRvIHNob28gaXQhJyxcbiAgdG9hc3RCdXR0ZXJmbHlUcmFwOiAnQSBidXR0ZXJmbHkgbGFuZGVkIG9uIGEgdGlsZSEgUHJlc3MgQmFyayEgdG8gc2hvbyBpdCEnLFxuICB0b2FzdFBldE1vY2hpOiAnTW9jaGkgd2FncyBoYXBwaWx5ISBcdTI2NjUnLFxuICBmbG9hdFdvb2Y6ICdXb29mIScsXG4gIGZsb2F0V29vZkJvbnVzOiAnV29vZiEgKzUwJyxcbiAgZmxvYXRQcmVzc0Jhcms6ICdQcmVzcyBCYXJrISB0byBzaG9vIScsXG4gIGZsb2F0RGVjb3k6ICdBY2hvbyEgLTEgRXh0cmEgU3RlcCcsXG4gIGZsb2F0R29sZGVuOiAnR29sZGVuIFRyZWF0ISArMTUwICYgKzIgU3RlcHMnLFxuICBmbG9hdE5vdE9uTGlzdDogJ05vdCBvbiBsaXN0IScsXG4gIHByYWlzZXM6IFsnV29uZGVyZnVsIE5vc2UhJywgJ0NsZXZlciBQdXAhJywgJ0JyaWxsaWFudCBNZW1vcnkhJywgJ0dhcmRlbiBDaGFtcGlvbiEnLCAnQ296eSBWaWN0b3J5ISddLFxuICBzZXR0aW5nczoge1xuICAgIGxpdmluZ19yb29tOiAnTGl2aW5nIFJvb20nLFxuICAgIHN1bm55X2dhcmRlbjogJ1N1bm55IEdhcmRlbicsXG4gICAgZmxvd2VyX21hcmtldDogJ0Zsb3dlciBNYXJrZXQnLFxuICB9LFxuICBtb2Rlczoge1xuICAgIHBhaXJzOiAnU2NlbnQgUGFpcnMnLFxuICAgIHRyYWlsOiAnU2NlbnQgVHJhaWwnLFxuICAgIHNob3BwaW5nOiAnR2FyZGVuIFdpc2ggTGlzdCcsXG4gIH0sXG4gIHR3aXN0czoge1xuICAgIG1pcnJvcjogJ01pcnJvciBUd2lzdCcsXG4gICAgZGVjb3lzOiAnRGVjb3kgU29ja3MnLFxuICAgIHRyYXBzOiAnU3dvb3BpbmcgVmlzaXRvcnMnLFxuICAgIGdvbGRlbjogJ0dvbGRlbiBUcmVhdCcsXG4gICAgYnJlZXplOiAnQnJlZXplIFN3YXAnLFxuICB9LFxuICBpdGVtczoge1xuICAgIGl0ZW1fYm9uZTogJ0JvbmUgQmlzY3VpdCcsXG4gICAgaXRlbV9iYWxsOiAnVGVubmlzIEJhbGwnLFxuICAgIGl0ZW1fZHVjazogJ1J1YmJlciBEdWNrJyxcbiAgICBpdGVtX3lhcm46ICdZYXJuIEJhbGwnLFxuICAgIGl0ZW1fc3VuZmxvd2VyOiAnU3VuZmxvd2VyJyxcbiAgICBpdGVtX3Jvc2U6ICdHYXJkZW4gUm9zZScsXG4gICAgaXRlbV90ZWFjdXA6ICdGbG9yYWwgVGVhY3VwJyxcbiAgICBpdGVtX2dvbGRlbl90cmVhdDogJ0dvbGRlbiBUcmVhdCcsXG4gICAgaXRlbV9kZWNveTogJ0R1c3R5IFNvY2snLFxuICB9LFxufTtcblxuZXhwb3J0IGZ1bmN0aW9uIGdldFRhYmxlKGxhbmc6IExhbmcgPSBjdXJyZW50TGFuZyk6IFRyYW5zbGF0aW9uVGFibGUge1xuICByZXR1cm4gbGFuZyA9PT0gJ3poJyA/IFpIIDogRU47XG59XG5cbmV4cG9ydCBmdW5jdGlvbiB0PEsgZXh0ZW5kcyBrZXlvZiBUcmFuc2xhdGlvblRhYmxlPihrZXk6IEspOiBUcmFuc2xhdGlvblRhYmxlW0tdIHtcbiAgcmV0dXJuIGdldFRhYmxlKClba2V5XTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldFNldHRpbmdMYWJlbChzZXR0aW5nOiBTZXR0aW5nS2V5LCBsYW5nOiBMYW5nID0gY3VycmVudExhbmcpOiBzdHJpbmcge1xuICByZXR1cm4gZ2V0VGFibGUobGFuZykuc2V0dGluZ3Nbc2V0dGluZ107XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRNb2RlTGFiZWwobW9kZTogUHV6emxlTW9kZSwgbGFuZzogTGFuZyA9IGN1cnJlbnRMYW5nKTogc3RyaW5nIHtcbiAgcmV0dXJuIGdldFRhYmxlKGxhbmcpLm1vZGVzW21vZGVdO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2V0SXRlbUxhYmVsKGl0ZW06IEl0ZW1LZXksIGxhbmc6IExhbmcgPSBjdXJyZW50TGFuZyk6IHN0cmluZyB7XG4gIHJldHVybiBnZXRUYWJsZShsYW5nKS5pdGVtc1tpdGVtXTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldFR3aXN0TGFiZWwodHdpc3Q6IFR3aXN0VGFnLCBsYW5nOiBMYW5nID0gY3VycmVudExhbmcpOiBzdHJpbmcge1xuICByZXR1cm4gZ2V0VGFibGUobGFuZykudHdpc3RzW3R3aXN0XTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldE9iamVjdGl2ZVRleHQobW9kZTogUHV6emxlTW9kZSwgdHJhaWxMZW5ndGg6IG51bWJlciwgbGFuZzogTGFuZyA9IGN1cnJlbnRMYW5nKTogc3RyaW5nIHtcbiAgaWYgKGxhbmcgPT09ICd6aCcpIHtcbiAgICBpZiAobW9kZSA9PT0gJ3BhaXJzJykgcmV0dXJuICdcdTYyN0VcdTUxRkFcdTYyNDBcdTY3MDlcdTk2OTBcdTg1Q0ZcdTc2ODRcdTczQTlcdTUxNzdcdTMwMDFcdTk2RjZcdTk4REZcdTRFMEVcdTgyQjFcdTY3MzVcdTkxNERcdTVCRjknO1xuICAgIGlmIChtb2RlID09PSAndHJhaWwnKSByZXR1cm4gYFx1NjMwOVx1OTg3QVx1NUU4Rlx1OEZGRFx1OEUyQVx1OUVCQlx1ODVBRlx1NzY4NFx1NjU3MFx1NUI1N1x1NkMxNFx1NTQ3M1x1OERCM1x1OEZGOSAoMSBcdTUyMzAgJHt0cmFpbExlbmd0aH0pYDtcbiAgICByZXR1cm4gJ1x1NjgzOVx1NjM2RVx1NEUwQVx1NjVCOVx1NUZDM1x1NjEzRlx1NTM1NVx1NTVDNVx1NTFGQVx1OUVCQlx1ODVBRlx1NjBGM1x1ODk4MVx1NzY4NFx1NUI5RFx1OEQxRCc7XG4gIH1cbiAgaWYgKG1vZGUgPT09ICdwYWlycycpIHJldHVybiAnTWF0Y2ggYWxsIGhpZGRlbiBwYWlycyBvZiB0b3lzLCB0cmVhdHMgJiBmbG93ZXJzJztcbiAgaWYgKG1vZGUgPT09ICd0cmFpbCcpIHJldHVybiBgVHJhY2UgTW9jaGkncyBudW1iZXJlZCBzY2VudCB0cmFpbCAoMSB0byAke3RyYWlsTGVuZ3RofSlgO1xuICByZXR1cm4gXCJTbmlmZiBvdXQgTW9jaGkncyB3aXNoLWxpc3QgaXRlbXMgYWJvdmVcIjtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGZvcm1hdFRyYWlsUGVla1RvYXN0KHRyYWlsTGVuZ3RoOiBudW1iZXIsIGxhbmc6IExhbmcgPSBjdXJyZW50TGFuZyk6IHN0cmluZyB7XG4gIHJldHVybiBsYW5nID09PSAnemgnXG4gICAgPyBgXHU4QkIwXHU0RjRGXHU2NTcwXHU1QjU3XHU2QzE0XHU1NDczXHU4REIzXHU4RkY5XHU3Njg0XHU5ODdBXHU1RThGICgxIFx1NTIzMCAke3RyYWlsTGVuZ3RofSlcdUZGMDFgXG4gICAgOiBgTWVtb3JpemUgdGhlIG51bWJlcmVkIHNjZW50IHRyYWlsICgxIHRvICR7dHJhaWxMZW5ndGh9KSFgO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZm9ybWF0TWF0Y2hGbG9hdChwdHM6IG51bWJlciwgbGFuZzogTGFuZyA9IGN1cnJlbnRMYW5nKTogc3RyaW5nIHtcbiAgcmV0dXJuIGxhbmcgPT09ICd6aCcgPyBgXHU5MTREXHU1QkY5XHU2MjEwXHU1MjlGXHVGRjAxKyR7cHRzfWAgOiBgTWF0Y2ghICske3B0c31gO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZm9ybWF0VHJhaWxIaXRGbG9hdChpZHg6IG51bWJlciwgcHRzOiBudW1iZXIsIGxhbmc6IExhbmcgPSBjdXJyZW50TGFuZyk6IHN0cmluZyB7XG4gIHJldHVybiBsYW5nID09PSAnemgnID8gYFx1OERCM1x1OEZGOSAjJHtpZHh9XHVGRjAxKyR7cHRzfWAgOiBgVHJhaWwgIyR7aWR4fSEgKyR7cHRzfWA7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBmb3JtYXRUcmFpbE5lZWRGbG9hdChpZHg6IG51bWJlciwgbGFuZzogTGFuZyA9IGN1cnJlbnRMYW5nKTogc3RyaW5nIHtcbiAgcmV0dXJuIGxhbmcgPT09ICd6aCcgPyBgXHU5NzAwXHU4OTgxXHU4REIzXHU4RkY5ICMke2lkeH1gIDogYE5lZWQgVHJhaWwgIyR7aWR4fWA7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBmb3JtYXRGb3VuZEl0ZW1GbG9hdChpdGVtS2V5OiBJdGVtS2V5LCBwdHM6IG51bWJlciwgbGFuZzogTGFuZyA9IGN1cnJlbnRMYW5nKTogc3RyaW5nIHtcbiAgY29uc3QgbGFiZWwgPSBnZXRJdGVtTGFiZWwoaXRlbUtleSwgbGFuZyk7XG4gIHJldHVybiBsYW5nID09PSAnemgnID8gYFx1NjI3RVx1NTIzMCR7bGFiZWx9XHVGRjAxKyR7cHRzfWAgOiBgRm91bmQgJHtsYWJlbH0hICske3B0c31gO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gZm9ybWF0Um91bmRDbGVhclN1YnRpdGxlKHJvdW5kTnVtYmVyOiBudW1iZXIsIHNldHRpbmc6IFNldHRpbmdLZXksIGxhbmc6IExhbmcgPSBjdXJyZW50TGFuZyk6IHN0cmluZyB7XG4gIGNvbnN0IHNldHRpbmdMYWJlbCA9IGdldFNldHRpbmdMYWJlbChzZXR0aW5nLCBsYW5nKTtcbiAgcmV0dXJuIGxhbmcgPT09ICd6aCdcbiAgICA/IGBcdTdCMkMgJHtyb3VuZE51bWJlcn0gXHU1MTczXHVGRjA4JHtzZXR0aW5nTGFiZWx9XHVGRjA5XHU5MDFBXHU1MTczXHVGRjAxYFxuICAgIDogYFJvdW5kICR7cm91bmROdW1iZXJ9ICgke3NldHRpbmdMYWJlbH0pIENvbXBsZXRlYDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGZvcm1hdFN0cmVha1ZhbHVlKHN0cmVhazogbnVtYmVyLCBsYW5nOiBMYW5nID0gY3VycmVudExhbmcpOiBzdHJpbmcge1xuICByZXR1cm4gbGFuZyA9PT0gJ3poJyA/IGBcdThGREVcdTgwREMgJHtzdHJlYWt9IFx1NTE3M2AgOiBgJHtzdHJlYWt9IGluIGEgcm93YDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGZvcm1hdEdhbWVPdmVyU3VidGl0bGUocm91bmROdW1iZXI6IG51bWJlciwgbGFuZzogTGFuZyA9IGN1cnJlbnRMYW5nKTogc3RyaW5nIHtcbiAgcmV0dXJuIGxhbmcgPT09ICd6aCdcbiAgICA/IGBcdTlFQkJcdTg1QUZcdTU3MjhcdTdCMkMgJHtyb3VuZE51bWJlcn0gXHU1MTczXHU4MDE3XHU1QzNEXHU0RTg2XHU4MDEwXHU1RkMzXHU2QjY1XHU2NTcwXHVGRjBDXHU1MTQ4XHU0RjExXHU2MDZGXHU0RTAwXHU0RTBCXHU1NDI3XHUzMDAyYFxuICAgIDogYE1vY2hpIHJhbiBvdXQgb2YgcGF0aWVuY2Ugc3RlcHMgb24gUm91bmQgJHtyb3VuZE51bWJlcn0uYDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGZvcm1hdFRvZGF5TGVhZGVyYm9hcmRTdWJ0aXRsZShsYW5nOiBMYW5nID0gY3VycmVudExhbmcpOiBzdHJpbmcge1xuICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpO1xuICBpZiAobGFuZyA9PT0gJ3poJykge1xuICAgIGNvbnN0IHkgPSBub3cuZ2V0RnVsbFllYXIoKTtcbiAgICBjb25zdCBtID0gbm93LmdldE1vbnRoKCkgKyAxO1xuICAgIGNvbnN0IGQgPSBub3cuZ2V0RGF0ZSgpO1xuICAgIHJldHVybiBgXHU2QkNGXHU2NUU1XHU0RkYxXHU0RTUwXHU5MEU4IFx1MjAyMiAke3l9XHU1RTc0JHttfVx1NjcwOCR7ZH1cdTY1RTUgXHUyMDIyIFx1NjMwOVx1OEZERVx1ODBEQ1x1NEUwRVx1NUU3M1x1NTc0N1x1NEY1OVx1NkI2NVx1NjM5Mlx1NTQwRGA7XG4gIH1cbiAgY29uc3QgbW9udGhzID0gWydKYW4nLCAnRmViJywgJ01hcicsICdBcHInLCAnTWF5JywgJ0p1bicsICdKdWwnLCAnQXVnJywgJ1NlcCcsICdPY3QnLCAnTm92JywgJ0RlYyddO1xuICByZXR1cm4gYERhaWx5IENsdWIgXHUyMDIyICR7bW9udGhzW25vdy5nZXRNb250aCgpXX0gJHtub3cuZ2V0RGF0ZSgpfSwgJHtub3cuZ2V0RnVsbFllYXIoKX0gXHUyMDIyIFJhbmtlZCBieSBTdHJlYWsgJiBBdmcgU3RlcHMgTGVmdGA7XG59XG4iLCAiaW1wb3J0IFBoYXNlciBmcm9tICdwaGFzZXInO1xuaW1wb3J0IHR5cGUgeyBHYXJkZW5BdWRpbyB9IGZyb20gJy4uL2F1ZGlvJztcbmltcG9ydCB7XG4gIGZvcm1hdEZvdW5kSXRlbUZsb2F0LFxuICBmb3JtYXRNYXRjaEZsb2F0LFxuICBmb3JtYXRUcmFpbEhpdEZsb2F0LFxuICBmb3JtYXRUcmFpbE5lZWRGbG9hdCxcbiAgZm9ybWF0VHJhaWxQZWVrVG9hc3QsXG4gIGdldExhbmcsXG4gIHQsXG59IGZyb20gJy4uL2kxOG4nO1xuaW1wb3J0IHsgTW9jaGlDb21wYW5pb24sIHR5cGUgQm9hcmRCb3VuZHMgfSBmcm9tICcuLi9tb2NoaUNvbXBhbmlvbic7XG5pbXBvcnQgeyBnZW5lcmF0ZVJvdW5kQ29uZmlnIH0gZnJvbSAnLi4vcm91bmRHZW5lcmF0b3InO1xuaW1wb3J0IHsgYnVpbGREYWlseUxlYWRlcmJvYXJkLCBnZXRBdmVyYWdlU3RlcHMsIHNhbml0aXplTmlja25hbWUsIHNhdmVQbGF5ZXJSZWNvcmQgfSBmcm9tICcuLi9zdG9yYWdlJztcbmltcG9ydCB0eXBlIHtcbiAgSXRlbUtleSxcbiAgUGxheWVyUmVjb3JkLFxuICBQdWJsaWNHYW1lU3RhdGUsXG4gIFJvdW5kQ29uZmlnLFxuICBUaWxlU3BlYyxcbn0gZnJvbSAnLi4vdHlwZXMnO1xuaW1wb3J0IHR5cGUgeyBHYXJkZW5VSSB9IGZyb20gJy4uL3VpJztcblxuaW50ZXJmYWNlIFRpbGVWaXN1YWwge1xuICBzcGVjOiBUaWxlU3BlYztcbiAgY29udGFpbmVyOiBQaGFzZXIuR2FtZU9iamVjdHMuQ29udGFpbmVyO1xuICBzaGFkb3c6IFBoYXNlci5HYW1lT2JqZWN0cy5HcmFwaGljcztcbiAgY2FyZEJnOiBQaGFzZXIuR2FtZU9iamVjdHMuR3JhcGhpY3M7XG4gIGJhY2tBcnQ6IFBoYXNlci5HYW1lT2JqZWN0cy5JbWFnZTtcbiAgaWNvbjogUGhhc2VyLkdhbWVPYmplY3RzLkltYWdlO1xuICBiYWRnZUJnOiBQaGFzZXIuR2FtZU9iamVjdHMuR3JhcGhpY3M7XG4gIGJhZGdlVGV4dDogUGhhc2VyLkdhbWVPYmplY3RzLlRleHQ7XG4gIGNoZWNrTWFyazogUGhhc2VyLkdhbWVPYmplY3RzLlRleHQ7XG4gIGlzRmFjZVVwOiBib29sZWFuO1xuICBpc1NvbHZlZDogYm9vbGVhbjtcbiAgaXNHb2xkZW5DbGFpbWVkOiBib29sZWFuO1xuICBiYXNlWDogbnVtYmVyO1xuICBiYXNlWTogbnVtYmVyO1xuICBzaXplOiBudW1iZXI7XG59XG5cbmludGVyZmFjZSBBY3RpdmVUcmFwIHtcbiAgdGlsZUlkOiBudW1iZXI7XG4gIHNwcml0ZTogUGhhc2VyLkdhbWVPYmplY3RzLkltYWdlO1xuICByaW5nOiBQaGFzZXIuR2FtZU9iamVjdHMuR3JhcGhpY3M7XG4gIGtpbmQ6ICd0cmFwX2JpcmQnIHwgJ3RyYXBfYnV0dGVyZmx5JztcbiAgYm9iUGhhc2U6IG51bWJlcjtcbn1cblxuaW50ZXJmYWNlIEFtYmllbnRQZXRhbCB7XG4gIGdmeDogUGhhc2VyLkdhbWVPYmplY3RzLkVsbGlwc2U7XG4gIHZ4OiBudW1iZXI7XG4gIHZ5OiBudW1iZXI7XG4gIHdvYmJsZTogbnVtYmVyO1xufVxuXG5leHBvcnQgY2xhc3MgR2FyZGVuU2NlbmUgZXh0ZW5kcyBQaGFzZXIuU2NlbmUge1xuICBwcml2YXRlIGF1ZGlvITogR2FyZGVuQXVkaW87XG4gIHByaXZhdGUgdWkhOiBHYXJkZW5VSTtcbiAgcHJpdmF0ZSByZWNvcmQhOiBQbGF5ZXJSZWNvcmQ7XG5cbiAgLy8gU2NlbmUgb2JqZWN0c1xuICBwcml2YXRlIGJnSW1hZ2UhOiBQaGFzZXIuR2FtZU9iamVjdHMuSW1hZ2U7XG4gIHByaXZhdGUgYm9hcmRNYXQhOiBQaGFzZXIuR2FtZU9iamVjdHMuR3JhcGhpY3M7XG4gIHByaXZhdGUgbW9jaGkhOiBNb2NoaUNvbXBhbmlvbjtcbiAgcHJpdmF0ZSBtb2NoaUhvbWVYID0gMTQwO1xuICBwcml2YXRlIG1vY2hpSG9tZVkgPSA0MjA7XG4gIHByaXZhdGUgbW9jaGlCYXNlU2NhbGUgPSAwLjM0O1xuICBwcml2YXRlIGJ1dHRlcmZseVRpbWUgPSAwO1xuXG4gIHByaXZhdGUgdGlsZXM6IFRpbGVWaXN1YWxbXSA9IFtdO1xuICBwcml2YXRlIGFjdGl2ZVRyYXA6IEFjdGl2ZVRyYXAgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBwZXRhbHM6IEFtYmllbnRQZXRhbFtdID0gW107XG4gIHByaXZhdGUgdGl0bGVCdXR0ZXJmbHk6IFBoYXNlci5HYW1lT2JqZWN0cy5JbWFnZSB8IG51bGwgPSBudWxsO1xuXG4gIC8vIFJ1biBzdGF0ZVxuICBwcml2YXRlIHNjcmVlbjogUHVibGljR2FtZVN0YXRlWydzY3JlZW4nXSA9ICd0aXRsZSc7XG4gIHByaXZhdGUgcGhhc2U6IFB1YmxpY0dhbWVTdGF0ZVsncGhhc2UnXSA9ICdpZGxlJztcbiAgcHJpdmF0ZSBjdXJyZW50Q29uZmlnOiBSb3VuZENvbmZpZyB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIHJvdW5kTnVtYmVyID0gMTtcbiAgcHJpdmF0ZSBzY29yZSA9IDA7XG4gIHByaXZhdGUgc3RyZWFrID0gMDtcbiAgcHJpdmF0ZSBzdGVwc0xlZnQgPSAxNDtcbiAgcHJpdmF0ZSBydW5Sb3VuZHNDbGVhcmVkID0gMDtcbiAgcHJpdmF0ZSBydW5SZW1haW5pbmdTdGVwc1N1bSA9IDA7XG4gIHByaXZhdGUgZmxpcHNTaW5jZUJyZWV6ZSA9IDA7XG5cbiAgLy8gUHV6emxlIHN0YXRlXG4gIHByaXZhdGUgZmlyc3RGbGlwcGVkVGlsZTogVGlsZVZpc3VhbCB8IG51bGwgPSBudWxsO1xuICBwcml2YXRlIG5leHRUcmFpbEV4cGVjdGVkID0gMTtcbiAgcHJpdmF0ZSBmb3VuZFNob3BwaW5nSXRlbXMgPSBuZXcgU2V0PEl0ZW1LZXk+KCk7XG4gIHByaXZhdGUgbWF0Y2hlZFBhaXJzQ291bnQgPSAwO1xuICBwcml2YXRlIHRvdGFsUGFpcnNDb3VudCA9IDA7XG5cbiAgLy8gVGltZXJzIChkcml2ZW4gaW4gdXBkYXRlKCkgc28gc2ltKHNlY29uZHMpIHdvcmtzIGRldGVybWluaXN0aWNhbGx5ISlcbiAgcHJpdmF0ZSBwZWVrUmVtYWluaW5nTXMgPSAwO1xuICBwcml2YXRlIHJlc29sdmVEZWxheU1zID0gMDtcbiAgcHJpdmF0ZSByZXNvbHZlQWN0aW9uOiAoKCkgPT4gdm9pZCkgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSB0cmFwQ291bnRkb3duTXMgPSA4MDAwO1xuICBwcml2YXRlIGdhbWVwYWRCYXJrV2FzRG93biA9IGZhbHNlO1xuXG4gIC8vIFJlc2l6ZSBoYW5kbGVyIHJlZmVyZW5jZSBmb3IgY2xlYW4gdW5zdWJzY3JpYmVcbiAgcHJpdmF0ZSByZXNpemVIYW5kbGVyPzogKGdhbWVTaXplOiBQaGFzZXIuU3RydWN0cy5TaXplKSA9PiB2b2lkO1xuXG4gIGNvbnN0cnVjdG9yKCkge1xuICAgIHN1cGVyKHsga2V5OiAnR2FyZGVuU2NlbmUnIH0pO1xuICB9XG5cbiAgcHVibGljIGluaXREZXBlbmRlbmNpZXMoYXVkaW86IEdhcmRlbkF1ZGlvLCB1aTogR2FyZGVuVUksIHJlY29yZDogUGxheWVyUmVjb3JkKTogdm9pZCB7XG4gICAgdGhpcy5hdWRpbyA9IGF1ZGlvO1xuICAgIHRoaXMudWkgPSB1aTtcbiAgICB0aGlzLnJlY29yZCA9IHJlY29yZDtcbiAgfVxuXG4gIHB1YmxpYyBwcmVsb2FkKCk6IHZvaWQge1xuICAgIHRoaXMubG9hZC5pbWFnZSgnYmdfbGl2aW5nX3Jvb20nLCAnYXNzZXRzL2JhY2tncm91bmRzL2JnX2xpdmluZ19yb29tLnBuZycpO1xuICAgIHRoaXMubG9hZC5pbWFnZSgnYmdfc3VubnlfZ2FyZGVuJywgJ2Fzc2V0cy9iYWNrZ3JvdW5kcy9iZ19zdW5ueV9nYXJkZW4ucG5nJyk7XG4gICAgdGhpcy5sb2FkLmltYWdlKCdiZ19mbG93ZXJfbWFya2V0JywgJ2Fzc2V0cy9iYWNrZ3JvdW5kcy9iZ19mbG93ZXJfbWFya2V0LnBuZycpO1xuXG4gICAgdGhpcy5sb2FkLnNwcml0ZXNoZWV0KCdzaGloX3R6dScsICdhc3NldHMvc3ByaXRlcy9zaGloX3R6dV9zaGVldF80eDEucG5nJywge1xuICAgICAgZnJhbWVXaWR0aDogNTEyLFxuICAgICAgZnJhbWVIZWlnaHQ6IDUxMixcbiAgICB9KTtcblxuICAgIHRoaXMubG9hZC5pbWFnZSgndHJhcF9iaXJkJywgJ2Fzc2V0cy9zcHJpdGVzL3RyYXBfYmlyZC5wbmcnKTtcbiAgICB0aGlzLmxvYWQuaW1hZ2UoJ3RyYXBfYnV0dGVyZmx5JywgJ2Fzc2V0cy9zcHJpdGVzL3RyYXBfYnV0dGVyZmx5LnBuZycpO1xuXG4gICAgY29uc3QgaXRlbXM6IEl0ZW1LZXlbXSA9IFtcbiAgICAgICdpdGVtX2JvbmUnLFxuICAgICAgJ2l0ZW1fYmFsbCcsXG4gICAgICAnaXRlbV9kdWNrJyxcbiAgICAgICdpdGVtX3lhcm4nLFxuICAgICAgJ2l0ZW1fc3VuZmxvd2VyJyxcbiAgICAgICdpdGVtX3Jvc2UnLFxuICAgICAgJ2l0ZW1fdGVhY3VwJyxcbiAgICAgICdpdGVtX2dvbGRlbl90cmVhdCcsXG4gICAgICAnaXRlbV9kZWNveScsXG4gICAgXTtcbiAgICBmb3IgKGNvbnN0IGtleSBvZiBpdGVtcykge1xuICAgICAgdGhpcy5sb2FkLmltYWdlKGtleSwgYGFzc2V0cy9zcHJpdGVzLyR7a2V5fS5wbmdgKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgY3JlYXRlKCk6IHZvaWQge1xuICAgIC8vIFJlc2V0IHBlci1ydW4gZmxhZ3Mgc2FmZWx5XG4gICAgdGhpcy5zY3JlZW4gPSAndGl0bGUnO1xuICAgIHRoaXMucGhhc2UgPSAnaWRsZSc7XG4gICAgdGhpcy50aWxlcyA9IFtdO1xuICAgIHRoaXMuYWN0aXZlVHJhcCA9IG51bGw7XG4gICAgdGhpcy5maXJzdEZsaXBwZWRUaWxlID0gbnVsbDtcbiAgICB0aGlzLnJlc29sdmVBY3Rpb24gPSBudWxsO1xuICAgIHRoaXMucmVzb2x2ZURlbGF5TXMgPSAwO1xuICAgIHRoaXMucGVla1JlbWFpbmluZ01zID0gMDtcblxuICAgIHRoaXMuZW5zdXJlQ2FyZEJhY2tUZXh0dXJlKCk7XG5cbiAgICAvLyBCYWNrZ3JvdW5kXG4gICAgdGhpcy5iZ0ltYWdlID0gdGhpcy5hZGQuaW1hZ2UoMCwgMCwgJ2JnX3N1bm55X2dhcmRlbicpLnNldE9yaWdpbigwLjUsIDAuNSkuc2V0RGVwdGgoMCk7XG5cbiAgICAvLyBXYXJtIHRyYW5zbHVjZW50IGJvYXJkIG1hdFxuICAgIHRoaXMuYm9hcmRNYXQgPSB0aGlzLmFkZC5ncmFwaGljcygpLnNldERlcHRoKDUpLnNldFZpc2libGUoZmFsc2UpO1xuXG4gICAgLy8gQW1iaWVudCBzdW5saXQgZHJpZnRpbmcgcGV0YWxzXG4gICAgdGhpcy5jcmVhdGVBbWJpZW50UGV0YWxzKCk7XG5cbiAgICAvLyBMaXZlbHkgaW50ZXJhY3RpdmUgU2hpaCBUenUgY29tcGFuaW9uIChcIk1vY2hpXCIpXG4gICAgdGhpcy5tb2NoaSA9IG5ldyBNb2NoaUNvbXBhbmlvbih0aGlzLCAoKSA9PiB7XG4gICAgICB0aGlzLmF1ZGlvLnVubG9ja0FuZFN0YXJ0QmdtKCk7XG4gICAgICB0aGlzLmF1ZGlvLnBsYXkoJ21hdGNoJywgMS4xOCk7XG4gICAgICBpZiAodGhpcy5zY3JlZW4gPT09ICdwbGF5aW5nJykge1xuICAgICAgICB0aGlzLnVpLnNob3dUb2FzdCh0KCd0b2FzdFBldE1vY2hpJyksIDE1MDApO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgLy8gRGVjb3JhdGl2ZSBidXR0ZXJmbHkgb24gdGl0bGUgc2NyZWVuXG4gICAgdGhpcy50aXRsZUJ1dHRlcmZseSA9IHRoaXMuYWRkXG4gICAgICAuaW1hZ2UodGhpcy5zY2FsZS53aWR0aCAqIDAuNzgsIHRoaXMuc2NhbGUuaGVpZ2h0ICogMC4zLCAndHJhcF9idXR0ZXJmbHknKVxuICAgICAgLnNldFNjYWxlKDAuMzIpXG4gICAgICAuc2V0RGVwdGgoMTgpO1xuXG4gICAgLy8gS2V5Ym9hcmQgc2hvcnRjdXRzXG4gICAgdGhpcy5pbnB1dC5rZXlib2FyZD8ub24oJ2tleWRvd24tU1BBQ0UnLCAoZXY6IEtleWJvYXJkRXZlbnQpID0+IHtcbiAgICAgIGlmICh0aGlzLnVpLmlzTW9kYWxPcGVuKCkpIHJldHVybjtcbiAgICAgIGV2LnByZXZlbnREZWZhdWx0KCk7XG4gICAgICBpZiAodGhpcy5zY3JlZW4gPT09ICdwbGF5aW5nJykge1xuICAgICAgICBpZiAodGhpcy5waGFzZSA9PT0gJ3BlZWsnKSB7XG4gICAgICAgICAgdGhpcy5za2lwUGVlaygpO1xuICAgICAgICB9IGVsc2Uge1xuICAgICAgICAgIHRoaXMudHJpZ2dlckJhcmsoKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5pbnB1dC5rZXlib2FyZD8ub24oJ2tleWRvd24tRU5URVInLCAoKSA9PiB7XG4gICAgICBpZiAodGhpcy5zY3JlZW4gPT09ICd0aXRsZScgJiYgIXRoaXMudWkuaXNNb2RhbE9wZW4oKSkge1xuICAgICAgICB0aGlzLnN0YXJ0TmV3UnVuKCk7XG4gICAgICB9XG4gICAgfSk7XG5cbiAgICAvLyBSZXNpemUgbGlzdGVuZXIgd2l0aCBjbGVhbiB0ZWFyZG93blxuICAgIHRoaXMucmVzaXplSGFuZGxlciA9IChnYW1lU2l6ZTogUGhhc2VyLlN0cnVjdHMuU2l6ZSkgPT4ge1xuICAgICAgdGhpcy5sYXlvdXRTY2VuZShnYW1lU2l6ZS53aWR0aCwgZ2FtZVNpemUuaGVpZ2h0KTtcbiAgICB9O1xuICAgIHRoaXMuc2NhbGUub24oJ3Jlc2l6ZScsIHRoaXMucmVzaXplSGFuZGxlcik7XG4gICAgdGhpcy5ldmVudHMub25jZSgnc2h1dGRvd24nLCAoKSA9PiB7XG4gICAgICBpZiAodGhpcy5yZXNpemVIYW5kbGVyKSB7XG4gICAgICAgIHRoaXMuc2NhbGUub2ZmKCdyZXNpemUnLCB0aGlzLnJlc2l6ZUhhbmRsZXIpO1xuICAgICAgfVxuICAgIH0pO1xuXG4gICAgdGhpcy5sYXlvdXRTY2VuZSh0aGlzLnNjYWxlLndpZHRoLCB0aGlzLnNjYWxlLmhlaWdodCk7XG4gICAgdGhpcy51aS5zaG93VGl0bGUodGhpcy5yZWNvcmQpO1xuICB9XG5cbiAgcHJpdmF0ZSBlbnN1cmVDYXJkQmFja1RleHR1cmUoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMudGV4dHVyZXMuZXhpc3RzKCdwYXdfZW1ibGVtJykpIHJldHVybjtcbiAgICBjb25zdCBnID0gdGhpcy5tYWtlLmdyYXBoaWNzKHsgeDogMCwgeTogMCB9KTtcbiAgICBnLmZpbGxTdHlsZSgweGM5YWQ4NCwgMC41NSk7XG4gICAgLy8gTWFpbiBwYXcgcGFkXG4gICAgZy5maWxsRWxsaXBzZSg2NCwgNzYsIDQ2LCAzNik7XG4gICAgLy8gRm91ciB0b2UgYmVhbnNcbiAgICBnLmZpbGxDaXJjbGUoNDAsIDQ4LCAxMSk7XG4gICAgZy5maWxsQ2lyY2xlKDU2LCAzNywgMTEpO1xuICAgIGcuZmlsbENpcmNsZSg3NCwgMzcsIDExKTtcbiAgICBnLmZpbGxDaXJjbGUoOTAsIDQ4LCAxMSk7XG4gICAgZy5nZW5lcmF0ZVRleHR1cmUoJ3Bhd19lbWJsZW0nLCAxMjgsIDEyOCk7XG4gICAgZy5kZXN0cm95KCk7XG4gIH1cblxuICBwcml2YXRlIGNyZWF0ZUFtYmllbnRQZXRhbHMoKTogdm9pZCB7XG4gICAgdGhpcy5wZXRhbHMgPSBbXTtcbiAgICBjb25zdCBjb2xvcnMgPSBbMHhmZmY2ZDYsIDB4ZjhkM2RjLCAweGU4ZjNkNiwgMHhmY2U3YjJdO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMTQ7IGkrKykge1xuICAgICAgY29uc3QgcHggPSBNYXRoLnJhbmRvbSgpICogTWF0aC5tYXgoODAwLCB0aGlzLnNjYWxlLndpZHRoKTtcbiAgICAgIGNvbnN0IHB5ID0gTWF0aC5yYW5kb20oKSAqIE1hdGgubWF4KDYwMCwgdGhpcy5zY2FsZS5oZWlnaHQpO1xuICAgICAgY29uc3QgZ2Z4ID0gdGhpcy5hZGRcbiAgICAgICAgLmVsbGlwc2UocHgsIHB5LCA4ICsgTWF0aC5yYW5kb20oKSAqIDYsIDUgKyBNYXRoLnJhbmRvbSgpICogNCwgY29sb3JzW2kgJSBjb2xvcnMubGVuZ3RoXSwgMC41OClcbiAgICAgICAgLnNldERlcHRoKDMpO1xuICAgICAgdGhpcy5wZXRhbHMucHVzaCh7XG4gICAgICAgIGdmeCxcbiAgICAgICAgdng6IDEwICsgTWF0aC5yYW5kb20oKSAqIDE0LFxuICAgICAgICB2eTogOCArIE1hdGgucmFuZG9tKCkgKiAxMixcbiAgICAgICAgd29iYmxlOiBNYXRoLnJhbmRvbSgpICogTWF0aC5QSSAqIDIsXG4gICAgICB9KTtcbiAgICB9XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tIFBVQkxJQyBBQ1RJT05TIC0tLS0tLS0tLS1cblxuICBwdWJsaWMgc3RhcnROZXdSdW4oKTogdm9pZCB7XG4gICAgdGhpcy5hdWRpby51bmxvY2tBbmRTdGFydEJnbSgpO1xuICAgIHRoaXMuYXVkaW8ucGxheSgnY2xpY2snKTtcblxuICAgIHRoaXMucm91bmROdW1iZXIgPSAxO1xuICAgIHRoaXMuc2NvcmUgPSAwO1xuICAgIHRoaXMuc3RyZWFrID0gMDtcbiAgICB0aGlzLnJ1blJvdW5kc0NsZWFyZWQgPSAwO1xuICAgIHRoaXMucnVuUmVtYWluaW5nU3RlcHNTdW0gPSAwO1xuXG4gICAgaWYgKHRoaXMudGl0bGVCdXR0ZXJmbHkpIHtcbiAgICAgIHRoaXMudGl0bGVCdXR0ZXJmbHkuc2V0VmlzaWJsZShmYWxzZSk7XG4gICAgfVxuXG4gICAgdGhpcy51aS5zaG93R2FtZXBsYXkoKTtcbiAgICB0aGlzLnN0YXJ0Um91bmQoMSk7XG5cbiAgICBpZiAoIXRoaXMucmVjb3JkLmhhc1NlZW5UdXRvcmlhbCkge1xuICAgICAgdGhpcy5yZWNvcmQuaGFzU2VlblR1dG9yaWFsID0gdHJ1ZTtcbiAgICAgIHZvaWQgc2F2ZVBsYXllclJlY29yZCh0aGlzLnJlY29yZCk7XG4gICAgICB0aGlzLnVpLnNob3dUb2FzdCh0KCd0b2FzdEZpcnN0Um91bmQnKSwgNDIwMCk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIGFkdmFuY2VUb05leHRSb3VuZCgpOiB2b2lkIHtcbiAgICB0aGlzLmF1ZGlvLnBsYXkoJ2NsaWNrJyk7XG4gICAgdGhpcy5yb3VuZE51bWJlciArPSAxO1xuICAgIHRoaXMuc3RhcnRSb3VuZCh0aGlzLnJvdW5kTnVtYmVyKTtcbiAgfVxuXG4gIHB1YmxpYyBza2lwUGVlaygpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5zY3JlZW4gIT09ICdwbGF5aW5nJyB8fCB0aGlzLnBoYXNlICE9PSAncGVlaycpIHJldHVybjtcbiAgICB0aGlzLmF1ZGlvLnBsYXkoJ2NsaWNrJyk7XG4gICAgdGhpcy5wZWVrUmVtYWluaW5nTXMgPSAwO1xuICAgIHRoaXMuZmluaXNoUGVla1BoYXNlKCk7XG4gIH1cblxuICBwdWJsaWMgdHJpZ2dlckJhcmsoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5waGFzZSA9PT0gJ3BlZWsnKSByZXR1cm47XG4gICAgdGhpcy5hdWRpby51bmxvY2tBbmRTdGFydEJnbSgpO1xuICAgIHRoaXMuYXVkaW8ucGxheSgnYmFyaycpO1xuXG4gICAgaWYgKHRoaXMuYWN0aXZlVHJhcCkge1xuICAgICAgY29uc3QgdHJhcCA9IHRoaXMuYWN0aXZlVHJhcDtcbiAgICAgIHRoaXMuYWN0aXZlVHJhcCA9IG51bGw7XG4gICAgICB0aGlzLnVpLnVwZGF0ZUJhcmtMYWJlbChmYWxzZSk7XG5cbiAgICAgIC8vIE1vY2hpIGJyYXZlbHkgbHVuZ2VzICYgcHVmZnMgdXAgdG93YXJkIHRoZSB2aXNpdG9yIHdpdGggc291bmQtd2F2ZSByaW5ncyFcbiAgICAgIHRoaXMubW9jaGkucmVhY3RCYXJrKHRyYXAuc3ByaXRlLngsIHRyYXAuc3ByaXRlLnkpO1xuXG4gICAgICAvLyBBd2FyZCBCYXJrIEJvbnVzIGFuZCBzZW5kIHZpc2l0b3IgZmx1dHRlcmluZyBhd2F5IVxuICAgICAgdGhpcy5zY29yZSArPSA1MDtcbiAgICAgIHRoaXMudWkudXBkYXRlSHVkU3RhdHModGhpcy5yb3VuZE51bWJlciwgdGhpcy5zdGVwc0xlZnQsIHRoaXMuc2NvcmUsIHRoaXMuc3RyZWFrKTtcbiAgICAgIHRoaXMuc3Bhd25GbG9hdGluZ1RleHQodHJhcC5zcHJpdGUueCwgdHJhcC5zcHJpdGUueSAtIDI0LCB0KCdmbG9hdFdvb2ZCb251cycpLCAnI2I1NGMyZScpO1xuICAgICAgdGhpcy51aS5zaG93VG9hc3QodCgndG9hc3RHb29kQmFyaycpLCAxODAwKTtcblxuICAgICAgdHJhcC5yaW5nLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMudHdlZW5zLmFkZCh7XG4gICAgICAgIHRhcmdldHM6IHRyYXAuc3ByaXRlLFxuICAgICAgICB4OiB0cmFwLnNwcml0ZS54ICsgKE1hdGgucmFuZG9tKCkgPiAwLjUgPyAzNjAgOiAtMzYwKSxcbiAgICAgICAgeTogLTEyMCxcbiAgICAgICAgYW5nbGU6IDI4LFxuICAgICAgICBhbHBoYTogMCxcbiAgICAgICAgZHVyYXRpb246IDU4MCxcbiAgICAgICAgZWFzZTogJ0JhY2suZWFzZUluJyxcbiAgICAgICAgb25Db21wbGV0ZTogKCkgPT4gdHJhcC5zcHJpdGUuZGVzdHJveSgpLFxuICAgICAgfSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMubW9jaGkucmVhY3RCYXJrKCk7XG4gICAgICBjb25zdCBwb3MgPSB0aGlzLm1vY2hpLmdldFBvc2l0aW9uKCk7XG4gICAgICB0aGlzLnNwYXduRmxvYXRpbmdUZXh0KHBvcy54LCBwb3MueSAtIDc4LCB0KCdmbG9hdFdvb2YnKSwgJyM1ZDgyNTknKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgZ2V0TGVhZGVyYm9hcmRFbnRyaWVzKCkge1xuICAgIGNvbnN0IGxpdmVBdmcgPVxuICAgICAgdGhpcy5ydW5Sb3VuZHNDbGVhcmVkID4gMFxuICAgICAgICA/IE1hdGgucm91bmQoKHRoaXMucnVuUmVtYWluaW5nU3RlcHNTdW0gLyB0aGlzLnJ1blJvdW5kc0NsZWFyZWQpICogMTApIC8gMTBcbiAgICAgICAgOiBnZXRBdmVyYWdlU3RlcHModGhpcy5yZWNvcmQpO1xuICAgIHJldHVybiBidWlsZERhaWx5TGVhZGVyYm9hcmQodGhpcy5yZWNvcmQsIHRoaXMuc3RyZWFrLCB0aGlzLnNjb3JlLCBsaXZlQXZnKTtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGVOaWNrbmFtZShuaWNrbmFtZTogc3RyaW5nKTogdm9pZCB7XG4gICAgdGhpcy5yZWNvcmQubmlja25hbWUgPSBzYW5pdGl6ZU5pY2tuYW1lKG5pY2tuYW1lKTtcbiAgICB2b2lkIHNhdmVQbGF5ZXJSZWNvcmQodGhpcy5yZWNvcmQpO1xuICB9XG5cbiAgcHVibGljIGdldFB1YmxpY1N0YXRlKCk6IFB1YmxpY0dhbWVTdGF0ZSB7XG4gICAgY29uc3QgcG9zID0gdGhpcy5tb2NoaSA/IHRoaXMubW9jaGkuZ2V0UG9zaXRpb24oKSA6IHsgeDogMCwgeTogMCB9O1xuICAgIHJldHVybiB7XG4gICAgICBzY3JlZW46IHRoaXMuc2NyZWVuLFxuICAgICAgcGhhc2U6IHRoaXMucGhhc2UsXG4gICAgICByb3VuZDogdGhpcy5yb3VuZE51bWJlcixcbiAgICAgIHNjb3JlOiB0aGlzLnNjb3JlLFxuICAgICAgbGl2ZXM6IHRoaXMuc3RlcHNMZWZ0LFxuICAgICAgc3RlcHNMZWZ0OiB0aGlzLnN0ZXBzTGVmdCxcbiAgICAgIHN0cmVhazogdGhpcy5zdHJlYWssXG4gICAgICBtb2RlOiB0aGlzLmN1cnJlbnRDb25maWc/Lm1vZGUgPz8gJ3BhaXJzJyxcbiAgICAgIHNldHRpbmc6IHRoaXMuY3VycmVudENvbmZpZz8uc2V0dGluZyA/PyAnc3VubnlfZ2FyZGVuJyxcbiAgICAgIGxhbmc6IGdldExhbmcoKSxcbiAgICAgIGFjdGl2ZVRyYXBUaWxlSWQ6IHRoaXMuYWN0aXZlVHJhcCA/IHRoaXMuYWN0aXZlVHJhcC50aWxlSWQgOiBudWxsLFxuICAgICAgcGxheWVyOiBwb3MsXG4gICAgfTtcbiAgfVxuXG4gIHB1YmxpYyBzdGVwU2ltdWxhdGlvbihzZWNvbmRzOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBzdGVwTXMgPSAxNi42NjY7XG4gICAgY29uc3QgdG90YWxNcyA9IE1hdGgubWF4KDAsIHNlY29uZHMgKiAxMDAwKTtcbiAgICBsZXQgZWxhcHNlZCA9IDA7XG4gICAgd2hpbGUgKGVsYXBzZWQgPCB0b3RhbE1zKSB7XG4gICAgICBjb25zdCBkdCA9IE1hdGgubWluKHN0ZXBNcywgdG90YWxNcyAtIGVsYXBzZWQpO1xuICAgICAgdGhpcy50aWNrTG9naWMoZHQpO1xuICAgICAgZWxhcHNlZCArPSBkdDtcbiAgICB9XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tIFJPVU5EIExJRkVDWUNMRSAtLS0tLS0tLS0tXG5cbiAgcHJpdmF0ZSBzdGFydFJvdW5kKHJvdW5kTnVtOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLmNsZWFyQm9hcmQoKTtcblxuICAgIGNvbnN0IGNvbmZpZyA9IGdlbmVyYXRlUm91bmRDb25maWcocm91bmROdW0pO1xuICAgIHRoaXMuY3VycmVudENvbmZpZyA9IGNvbmZpZztcbiAgICB0aGlzLnNjcmVlbiA9ICdwbGF5aW5nJztcbiAgICB0aGlzLnBoYXNlID0gJ3BlZWsnO1xuICAgIHRoaXMuc3RlcHNMZWZ0ID0gY29uZmlnLnBhdGllbmNlU3RlcHM7XG4gICAgdGhpcy5maXJzdEZsaXBwZWRUaWxlID0gbnVsbDtcbiAgICB0aGlzLm5leHRUcmFpbEV4cGVjdGVkID0gMTtcbiAgICB0aGlzLmZvdW5kU2hvcHBpbmdJdGVtcy5jbGVhcigpO1xuICAgIHRoaXMuZmxpcHNTaW5jZUJyZWV6ZSA9IDA7XG4gICAgdGhpcy5tYXRjaGVkUGFpcnNDb3VudCA9IDA7XG4gICAgdGhpcy50b3RhbFBhaXJzQ291bnQgPVxuICAgICAgY29uZmlnLm1vZGUgPT09ICdwYWlycydcbiAgICAgICAgPyBNYXRoLmZsb29yKGNvbmZpZy50aWxlcy5maWx0ZXIoKHQpID0+ICF0LmlzRGVjb3kgJiYgIXQuaXNHb2xkZW4pLmxlbmd0aCAvIDIpXG4gICAgICAgIDogMDtcbiAgICB0aGlzLnBlZWtSZW1haW5pbmdNcyA9IGNvbmZpZy5wZWVrRHVyYXRpb25NcztcbiAgICB0aGlzLnRyYXBDb3VudGRvd25NcyA9IGNvbmZpZy50cmFwSW50ZXJ2YWxNcztcblxuICAgIC8vIFN3aXRjaCBjb3p5IHdhdGVyY29sb3Igc2V0dGluZ1xuICAgIHRoaXMuYmdJbWFnZS5zZXRUZXh0dXJlKGNvbmZpZy5iZ0tleSk7XG4gICAgdGhpcy5ib2FyZE1hdC5zZXRWaXNpYmxlKHRydWUpO1xuXG4gICAgLy8gQnVpbGQgdGlsZSB2aXN1YWxzXG4gICAgdGhpcy5idWlsZFRpbGVzKGNvbmZpZyk7XG4gICAgdGhpcy5sYXlvdXRTY2VuZSh0aGlzLnNjYWxlLndpZHRoLCB0aGlzLnNjYWxlLmhlaWdodCk7XG4gICAgdGhpcy5tb2NoaS5yZXNldEZvclJvdW5kKCk7XG5cbiAgICAvLyBVcGRhdGUgVUlcbiAgICB0aGlzLnVpLnVwZGF0ZUh1ZFN0YXRzKHRoaXMucm91bmROdW1iZXIsIHRoaXMuc3RlcHNMZWZ0LCB0aGlzLnNjb3JlLCB0aGlzLnN0cmVhayk7XG4gICAgdGhpcy51aS51cGRhdGVSb3VuZEJhbm5lcihjb25maWcsIHRoaXMuZm91bmRTaG9wcGluZ0l0ZW1zKTtcbiAgICB0aGlzLnVpLnNldFBlZWtTdGF0ZSh0cnVlKTtcbiAgICB0aGlzLnVpLnVwZGF0ZUJhcmtMYWJlbChmYWxzZSk7XG5cbiAgICAvLyBSZXZlYWwgYWxsIHRpbGVzIGR1cmluZyBQZWVrIHBoYXNlXG4gICAgZm9yIChjb25zdCB0diBvZiB0aGlzLnRpbGVzKSB7XG4gICAgICB0aGlzLnNldFRpbGVGYWNlKHR2LCB0cnVlLCBmYWxzZSk7XG4gICAgfVxuXG4gICAgaWYgKGNvbmZpZy50d2lzdHMuaW5jbHVkZXMoJ21pcnJvcicpKSB7XG4gICAgICB0aGlzLnVpLnNob3dUb2FzdCh0KCd0b2FzdE1pcnJvclBlZWsnKSwgMjYwMCk7XG4gICAgfSBlbHNlIGlmIChjb25maWcubW9kZSA9PT0gJ3RyYWlsJykge1xuICAgICAgdGhpcy51aS5zaG93VG9hc3QoZm9ybWF0VHJhaWxQZWVrVG9hc3QoY29uZmlnLnRyYWlsTGVuZ3RoKSwgMjQwMCk7XG4gICAgfSBlbHNlIGlmIChjb25maWcubW9kZSA9PT0gJ3Nob3BwaW5nJykge1xuICAgICAgdGhpcy51aS5zaG93VG9hc3QodCgndG9hc3RTaG9wcGluZ1BlZWsnKSwgMjQwMCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMudWkuc2hvd1RvYXN0KHQoJ3RvYXN0UGFpcnNQZWVrJyksIDIyMDApO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgY2xlYXJCb2FyZCgpOiB2b2lkIHtcbiAgICBmb3IgKGNvbnN0IHR2IG9mIHRoaXMudGlsZXMpIHtcbiAgICAgIHR2LmNvbnRhaW5lci5kZXN0cm95KCk7XG4gICAgfVxuICAgIHRoaXMudGlsZXMgPSBbXTtcbiAgICBpZiAodGhpcy5hY3RpdmVUcmFwKSB7XG4gICAgICB0aGlzLmFjdGl2ZVRyYXAuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuYWN0aXZlVHJhcC5yaW5nLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuYWN0aXZlVHJhcCA9IG51bGw7XG4gICAgfVxuICAgIHRoaXMucmVzb2x2ZUFjdGlvbiA9IG51bGw7XG4gICAgdGhpcy5yZXNvbHZlRGVsYXlNcyA9IDA7XG4gIH1cblxuICBwcml2YXRlIGJ1aWxkVGlsZXMoY29uZmlnOiBSb3VuZENvbmZpZyk6IHZvaWQge1xuICAgIGZvciAoY29uc3Qgc3BlYyBvZiBjb25maWcudGlsZXMpIHtcbiAgICAgIGNvbnN0IGNvbnRhaW5lciA9IHRoaXMuYWRkLmNvbnRhaW5lcigwLCAwKS5zZXREZXB0aCgxNSk7XG5cbiAgICAgIGNvbnN0IHNoYWRvdyA9IHRoaXMuYWRkLmdyYXBoaWNzKCk7XG4gICAgICBjb25zdCBjYXJkQmcgPSB0aGlzLmFkZC5ncmFwaGljcygpO1xuICAgICAgY29uc3QgYmFja0FydCA9IHRoaXMuYWRkLmltYWdlKDAsIDAsICdwYXdfZW1ibGVtJykuc2V0T3JpZ2luKDAuNSk7XG4gICAgICBjb25zdCBpY29uID0gdGhpcy5hZGQuaW1hZ2UoMCwgMCwgc3BlYy5pdGVtS2V5KS5zZXRPcmlnaW4oMC41KS5zZXRWaXNpYmxlKGZhbHNlKTtcblxuICAgICAgY29uc3QgYmFkZ2VCZyA9IHRoaXMuYWRkLmdyYXBoaWNzKCkuc2V0VmlzaWJsZShmYWxzZSk7XG4gICAgICBjb25zdCBiYWRnZVRleHQgPSB0aGlzLmFkZFxuICAgICAgICAudGV4dCgwLCAwLCBzcGVjLnRyYWlsSW5kZXggPiAwID8gU3RyaW5nKHNwZWMudHJhaWxJbmRleCkgOiAnJywge1xuICAgICAgICAgIGZvbnRGYW1pbHk6ICdTcGVjdHJhbCwgR2VvcmdpYSwgc2VyaWYnLFxuICAgICAgICAgIGZvbnRTaXplOiAnMjJweCcsXG4gICAgICAgICAgZm9udFN0eWxlOiAnYm9sZCcsXG4gICAgICAgICAgY29sb3I6ICcjZmZmZGY4JyxcbiAgICAgICAgfSlcbiAgICAgICAgLnNldE9yaWdpbigwLjUpXG4gICAgICAgIC5zZXRWaXNpYmxlKGZhbHNlKTtcblxuICAgICAgY29uc3QgY2hlY2tNYXJrID0gdGhpcy5hZGRcbiAgICAgICAgLnRleHQoMCwgMCwgJ1x1MjcxMycsIHtcbiAgICAgICAgICBmb250RmFtaWx5OiAnVmFyZWxhUm91bmQsIHNhbnMtc2VyaWYnLFxuICAgICAgICAgIGZvbnRTaXplOiAnMjRweCcsXG4gICAgICAgICAgZm9udFN0eWxlOiAnYm9sZCcsXG4gICAgICAgICAgY29sb3I6ICcjNDM2MTQwJyxcbiAgICAgICAgfSlcbiAgICAgICAgLnNldE9yaWdpbigwLjUpXG4gICAgICAgIC5zZXRWaXNpYmxlKGZhbHNlKTtcblxuICAgICAgY29udGFpbmVyLmFkZChbc2hhZG93LCBjYXJkQmcsIGJhY2tBcnQsIGljb24sIGJhZGdlQmcsIGJhZGdlVGV4dCwgY2hlY2tNYXJrXSk7XG5cbiAgICAgIGNvbnN0IHR2OiBUaWxlVmlzdWFsID0ge1xuICAgICAgICBzcGVjLFxuICAgICAgICBjb250YWluZXIsXG4gICAgICAgIHNoYWRvdyxcbiAgICAgICAgY2FyZEJnLFxuICAgICAgICBiYWNrQXJ0LFxuICAgICAgICBpY29uLFxuICAgICAgICBiYWRnZUJnLFxuICAgICAgICBiYWRnZVRleHQsXG4gICAgICAgIGNoZWNrTWFyayxcbiAgICAgICAgaXNGYWNlVXA6IGZhbHNlLFxuICAgICAgICBpc1NvbHZlZDogZmFsc2UsXG4gICAgICAgIGlzR29sZGVuQ2xhaW1lZDogZmFsc2UsXG4gICAgICAgIGJhc2VYOiAwLFxuICAgICAgICBiYXNlWTogMCxcbiAgICAgICAgc2l6ZTogMTAwLFxuICAgICAgfTtcblxuICAgICAgY29udGFpbmVyLnNldEludGVyYWN0aXZlKFxuICAgICAgICBuZXcgUGhhc2VyLkdlb20uUmVjdGFuZ2xlKC01MCwgLTUwLCAxMDAsIDEwMCksXG4gICAgICAgIFBoYXNlci5HZW9tLlJlY3RhbmdsZS5Db250YWlucyxcbiAgICAgICk7XG4gICAgICBjb250YWluZXIub24oJ3BvaW50ZXJkb3duJywgKCkgPT4gdGhpcy5vblRpbGVUYXBwZWQodHYpKTtcbiAgICAgIHRoaXMudGlsZXMucHVzaCh0dik7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBmaW5pc2hQZWVrUGhhc2UoKTogdm9pZCB7XG4gICAgaWYgKHRoaXMucGhhc2UgIT09ICdwZWVrJyB8fCAhdGhpcy5jdXJyZW50Q29uZmlnKSByZXR1cm47XG4gICAgdGhpcy5waGFzZSA9ICdhY3RpdmUnO1xuICAgIHRoaXMudWkuc2V0UGVla1N0YXRlKGZhbHNlKTtcblxuICAgIC8vIEZsaXAgYWxsIHRpbGVzIGZhY2UtZG93blxuICAgIGZvciAoY29uc3QgdHYgb2YgdGhpcy50aWxlcykge1xuICAgICAgdGhpcy5zZXRUaWxlRmFjZSh0diwgZmFsc2UsIHRydWUpO1xuICAgIH1cblxuICAgIC8vIE1pcnJvciBUd2lzdDogZ3JhY2VmdWxseSBtaXJyb3IgY29sdW1ucyBsZWZ0LXRvLXJpZ2h0IHNvIHBsYXllcnMgdHJhY2sgdGhlIHNwYXRpYWwgZmxpcCFcbiAgICBpZiAodGhpcy5jdXJyZW50Q29uZmlnLnR3aXN0cy5pbmNsdWRlcygnbWlycm9yJykpIHtcbiAgICAgIGNvbnN0IGNvbHMgPSB0aGlzLmN1cnJlbnRDb25maWcuY29scztcbiAgICAgIGZvciAoY29uc3QgdHYgb2YgdGhpcy50aWxlcykge1xuICAgICAgICB0di5zcGVjLmNvbCA9IGNvbHMgLSAxIC0gdHYuc3BlYy5jb2w7XG4gICAgICB9XG4gICAgICB0aGlzLmxheW91dEJvYXJkVGlsZXModHJ1ZSk7XG4gICAgICB0aGlzLmF1ZGlvLnBsYXkoJ3N3b29wJywgMS4xNSk7XG4gICAgICB0aGlzLnVpLnNob3dUb2FzdCh0KCd0b2FzdE1pcnJvckZsaXBwZWQnKSwgMjMwMCk7XG4gICAgfVxuICB9XG5cbiAgLy8gLS0tLS0tLS0tLSBUSUxFIElOVEVSQUNUSU9OIC0tLS0tLS0tLS1cblxuICBwcml2YXRlIG9uVGlsZVRhcHBlZCh0djogVGlsZVZpc3VhbCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnIHx8IHRoaXMucGhhc2UgIT09ICdhY3RpdmUnKSByZXR1cm47XG4gICAgaWYgKHRoaXMudWkuaXNNb2RhbE9wZW4oKSkgcmV0dXJuO1xuICAgIGlmICh0di5pc0ZhY2VVcCB8fCB0di5pc1NvbHZlZCkgcmV0dXJuO1xuXG4gICAgdGhpcy5hdWRpby51bmxvY2tBbmRTdGFydEJnbSgpO1xuXG4gICAgLy8gQ2hlY2sgaWYgZ3VhcmRlZCBieSBhIHN3b29waW5nIGJpcmQgb3IgYnV0dGVyZmx5XG4gICAgaWYgKHRoaXMuYWN0aXZlVHJhcCAmJiB0aGlzLmFjdGl2ZVRyYXAudGlsZUlkID09PSB0di5zcGVjLmlkKSB7XG4gICAgICB0aGlzLmF1ZGlvLnBsYXkoJ21pc3MnLCAxLjEpO1xuICAgICAgdGhpcy5tb2NoaS5yZWFjdENvbmZ1c2VkKGZhbHNlKTtcbiAgICAgIHRoaXMuc3Bhd25GbG9hdGluZ1RleHQodHYuYmFzZVgsIHR2LmJhc2VZIC0gdHYuc2l6ZSAqIDAuNDUsIHQoJ2Zsb2F0UHJlc3NCYXJrJyksICcjYjU0YzJlJyk7XG4gICAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgICB0YXJnZXRzOiB0aGlzLmFjdGl2ZVRyYXAuc3ByaXRlLFxuICAgICAgICBhbmdsZTogeyBmcm9tOiAtMTIsIHRvOiAxMiB9LFxuICAgICAgICBkdXJhdGlvbjogOTAsXG4gICAgICAgIHlveW86IHRydWUsXG4gICAgICAgIHJlcGVhdDogMixcbiAgICAgIH0pO1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIFNwZW5kIDEgcGF0aWVuY2Ugc3RlcFxuICAgIHRoaXMuc3RlcHNMZWZ0ID0gTWF0aC5tYXgoMCwgdGhpcy5zdGVwc0xlZnQgLSAxKTtcbiAgICB0aGlzLmZsaXBzU2luY2VCcmVlemUgKz0gMTtcbiAgICB0aGlzLnVpLnVwZGF0ZUh1ZFN0YXRzKHRoaXMucm91bmROdW1iZXIsIHRoaXMuc3RlcHNMZWZ0LCB0aGlzLnNjb3JlLCB0aGlzLnN0cmVhayk7XG5cbiAgICAvLyBTZW5kIE1vY2hpIHRyb3R0aW5nIGVhZ2VybHkgcmlnaHQgdXAgYmVzaWRlIHRoZSB0aWxlIHRvIHNuaWZmIVxuICAgIHRoaXMubW9jaGkub25UaWxlVGFwcGVkKHR2LmJhc2VYLCB0di5iYXNlWSwgdHYuc2l6ZSk7XG5cbiAgICAvLyBGbGlwIHRpbGUgZmFjZS11cFxuICAgIHRoaXMuYXVkaW8ucGxheSgnZmxpcCcpO1xuICAgIHRoaXMuc2V0VGlsZUZhY2UodHYsIHRydWUsIHRydWUpO1xuXG4gICAgY29uc3QgY29uZmlnID0gdGhpcy5jdXJyZW50Q29uZmlnITtcblxuICAgIC8vIDEuIEhhbmRsZSBEZWNveSBTb2NrIChjb3N0cyAxIGV4dHJhIHBhdGllbmNlIHN0ZXAhKVxuICAgIGlmICh0di5zcGVjLmlzRGVjb3kpIHtcbiAgICAgIHRoaXMuYXVkaW8ucGxheSgnZGVjb3knKTtcbiAgICAgIHRoaXMuc3RlcHNMZWZ0ID0gTWF0aC5tYXgoMCwgdGhpcy5zdGVwc0xlZnQgLSAxKTtcbiAgICAgIHRoaXMudWkudXBkYXRlSHVkU3RhdHModGhpcy5yb3VuZE51bWJlciwgdGhpcy5zdGVwc0xlZnQsIHRoaXMuc2NvcmUsIHRoaXMuc3RyZWFrKTtcbiAgICAgIHRoaXMubW9jaGkucmVhY3RDb25mdXNlZCh0cnVlKTtcbiAgICAgIHRoaXMuc3Bhd25GbG9hdGluZ1RleHQodHYuYmFzZVgsIHR2LmJhc2VZIC0gMjYsIHQoJ2Zsb2F0RGVjb3knKSwgJyM4YTMyMWEnKTtcbiAgICAgIHRoaXMudWkuc2hvd1RvYXN0KHQoJ3RvYXN0RGVjb3lTb2NrJyksIDE5MDApO1xuXG4gICAgICAvLyBGbGlwIGRlY295IGJhY2sgZG93biBhZnRlciBhIHNob3J0IG1vbWVudCAoYW5kIGFueSBmaXJzdCBwYWlyIGNhcmQgaWYgb3BlbilcbiAgICAgIHRoaXMucGhhc2UgPSAncmVzb2x2aW5nJztcbiAgICAgIHRoaXMucmVzb2x2ZURlbGF5TXMgPSA4MjA7XG4gICAgICB0aGlzLnJlc29sdmVBY3Rpb24gPSAoKSA9PiB7XG4gICAgICAgIHRoaXMuc2V0VGlsZUZhY2UodHYsIGZhbHNlLCB0cnVlKTtcbiAgICAgICAgaWYgKHRoaXMuZmlyc3RGbGlwcGVkVGlsZSAmJiAhdGhpcy5maXJzdEZsaXBwZWRUaWxlLmlzU29sdmVkKSB7XG4gICAgICAgICAgdGhpcy5zZXRUaWxlRmFjZSh0aGlzLmZpcnN0RmxpcHBlZFRpbGUsIGZhbHNlLCB0cnVlKTtcbiAgICAgICAgICB0aGlzLmZpcnN0RmxpcHBlZFRpbGUgPSBudWxsO1xuICAgICAgICB9XG4gICAgICAgIHRoaXMucGhhc2UgPSAnYWN0aXZlJztcbiAgICAgICAgdGhpcy5jaGVja1Bvc3RGbGlwRXZlbnRzKCk7XG4gICAgICB9O1xuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIDIuIEhhbmRsZSBzdGFuZGFsb25lIEdvbGRlbiBUcmVhdCBib251cyAob3V0c2lkZSB0cmFpbCBmaW5hbGUpXG4gICAgaWYgKHR2LnNwZWMuaXNHb2xkZW4gJiYgIXR2LmlzR29sZGVuQ2xhaW1lZCAmJiB0di5zcGVjLnRyYWlsSW5kZXggPT09IDApIHtcbiAgICAgIHR2LmlzR29sZGVuQ2xhaW1lZCA9IHRydWU7XG4gICAgICB0di5pc1NvbHZlZCA9IHRydWU7XG4gICAgICB0aGlzLnJlZHJhd1RpbGVDYXJkKHR2KTtcbiAgICAgIHRoaXMuYXVkaW8ucGxheSgnZ29sZGVuJyk7XG4gICAgICB0aGlzLm1vY2hpLnJlYWN0SGFwcHkodHJ1ZSk7XG4gICAgICB0aGlzLnNjb3JlICs9IDE1MDtcbiAgICAgIHRoaXMuc3RlcHNMZWZ0ICs9IDI7XG4gICAgICB0aGlzLnVpLnVwZGF0ZUh1ZFN0YXRzKHRoaXMucm91bmROdW1iZXIsIHRoaXMuc3RlcHNMZWZ0LCB0aGlzLnNjb3JlLCB0aGlzLnN0cmVhayk7XG4gICAgICB0aGlzLnNwYXduRmxvYXRpbmdUZXh0KHR2LmJhc2VYLCB0di5iYXNlWSAtIDI2LCB0KCdmbG9hdEdvbGRlbicpLCAnI2I1N2IxMCcpO1xuICAgICAgdGhpcy5jaGVja1Bvc3RGbGlwRXZlbnRzKCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgLy8gMy4gTW9kZS1zcGVjaWZpYyBsb2dpY1xuICAgIGlmIChjb25maWcubW9kZSA9PT0gJ3BhaXJzJykge1xuICAgICAgdGhpcy5oYW5kbGVQYWlyc0ZsaXAodHYpO1xuICAgIH0gZWxzZSBpZiAoY29uZmlnLm1vZGUgPT09ICd0cmFpbCcpIHtcbiAgICAgIHRoaXMuaGFuZGxlVHJhaWxGbGlwKHR2KTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5oYW5kbGVTaG9wcGluZ0ZsaXAodHYpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlUGFpcnNGbGlwKHR2OiBUaWxlVmlzdWFsKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmZpcnN0RmxpcHBlZFRpbGUpIHtcbiAgICAgIHRoaXMuZmlyc3RGbGlwcGVkVGlsZSA9IHR2O1xuICAgICAgdGhpcy5jaGVja091dE9mU3RlcHNPbmx5KCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgY29uc3QgZmlyc3QgPSB0aGlzLmZpcnN0RmxpcHBlZFRpbGU7XG4gICAgdGhpcy5maXJzdEZsaXBwZWRUaWxlID0gbnVsbDtcblxuICAgIGlmIChmaXJzdC5zcGVjLml0ZW1LZXkgPT09IHR2LnNwZWMuaXRlbUtleSkge1xuICAgICAgLy8gTWF0Y2ghXG4gICAgICBmaXJzdC5pc1NvbHZlZCA9IHRydWU7XG4gICAgICB0di5pc1NvbHZlZCA9IHRydWU7XG4gICAgICB0aGlzLnJlZHJhd1RpbGVDYXJkKGZpcnN0KTtcbiAgICAgIHRoaXMucmVkcmF3VGlsZUNhcmQodHYpO1xuICAgICAgdGhpcy5tYXRjaGVkUGFpcnNDb3VudCArPSAxO1xuICAgICAgY29uc3QgcHRzID0gNjAgKyAodGhpcy5jdXJyZW50Q29uZmlnPy5kaWZmaWN1bHR5VGllciA/PyAxKSAqIDE1O1xuICAgICAgdGhpcy5zY29yZSArPSBwdHM7XG4gICAgICB0aGlzLmF1ZGlvLnBsYXkoJ21hdGNoJyk7XG4gICAgICB0aGlzLm1vY2hpLnJlYWN0SGFwcHkoZmFsc2UpO1xuICAgICAgdGhpcy51aS51cGRhdGVIdWRTdGF0cyh0aGlzLnJvdW5kTnVtYmVyLCB0aGlzLnN0ZXBzTGVmdCwgdGhpcy5zY29yZSwgdGhpcy5zdHJlYWspO1xuICAgICAgdGhpcy5zcGF3bkZsb2F0aW5nVGV4dCh0di5iYXNlWCwgdHYuYmFzZVkgLSAyNCwgZm9ybWF0TWF0Y2hGbG9hdChwdHMpLCAnIzQzNjE0MCcpO1xuXG4gICAgICBpZiAodGhpcy5tYXRjaGVkUGFpcnNDb3VudCA+PSB0aGlzLnRvdGFsUGFpcnNDb3VudCkge1xuICAgICAgICB0aGlzLmhhbmRsZVJvdW5kV2luKCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLmNoZWNrUG9zdEZsaXBFdmVudHMoKTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgLy8gTWlzbWF0Y2ggXHUyMDE0IGdlbnRseSBmbGlwIGJvdGggYmFjayBkb3duICYgc2hvdyBNb2NoaSdzIGN1cmlvdXMgaGVhZCB0aWx0XG4gICAgICB0aGlzLmF1ZGlvLnBsYXkoJ21pc3MnKTtcbiAgICAgIHRoaXMubW9jaGkucmVhY3RDb25mdXNlZChmYWxzZSk7XG4gICAgICB0aGlzLnBoYXNlID0gJ3Jlc29sdmluZyc7XG4gICAgICB0aGlzLnJlc29sdmVEZWxheU1zID0gNzYwO1xuICAgICAgdGhpcy5yZXNvbHZlQWN0aW9uID0gKCkgPT4ge1xuICAgICAgICB0aGlzLnNldFRpbGVGYWNlKGZpcnN0LCBmYWxzZSwgdHJ1ZSk7XG4gICAgICAgIHRoaXMuc2V0VGlsZUZhY2UodHYsIGZhbHNlLCB0cnVlKTtcbiAgICAgICAgdGhpcy5waGFzZSA9ICdhY3RpdmUnO1xuICAgICAgICB0aGlzLmNoZWNrUG9zdEZsaXBFdmVudHMoKTtcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBoYW5kbGVUcmFpbEZsaXAodHY6IFRpbGVWaXN1YWwpOiB2b2lkIHtcbiAgICBjb25zdCBjb25maWcgPSB0aGlzLmN1cnJlbnRDb25maWchO1xuICAgIGlmICh0di5zcGVjLnRyYWlsSW5kZXggPT09IHRoaXMubmV4dFRyYWlsRXhwZWN0ZWQpIHtcbiAgICAgIHR2LmlzU29sdmVkID0gdHJ1ZTtcbiAgICAgIHRoaXMucmVkcmF3VGlsZUNhcmQodHYpO1xuICAgICAgdGhpcy5uZXh0VHJhaWxFeHBlY3RlZCArPSAxO1xuICAgICAgY29uc3QgcHRzID0gNzAgKyBjb25maWcuZGlmZmljdWx0eVRpZXIgKiAxNTtcbiAgICAgIHRoaXMuc2NvcmUgKz0gcHRzO1xuICAgICAgY29uc3QgaXNGaW5hbGUgPSB0di5zcGVjLnRyYWlsSW5kZXggPT09IGNvbmZpZy50cmFpbExlbmd0aDtcbiAgICAgIHRoaXMuYXVkaW8ucGxheShpc0ZpbmFsZSA/ICdnb2xkZW4nIDogJ21hdGNoJywgMC45NSArIHR2LnNwZWMudHJhaWxJbmRleCAqIDAuMDUpO1xuICAgICAgdGhpcy5tb2NoaS5yZWFjdEhhcHB5KGlzRmluYWxlKTtcbiAgICAgIHRoaXMudWkudXBkYXRlSHVkU3RhdHModGhpcy5yb3VuZE51bWJlciwgdGhpcy5zdGVwc0xlZnQsIHRoaXMuc2NvcmUsIHRoaXMuc3RyZWFrKTtcbiAgICAgIHRoaXMuc3Bhd25GbG9hdGluZ1RleHQodHYuYmFzZVgsIHR2LmJhc2VZIC0gMjQsIGZvcm1hdFRyYWlsSGl0RmxvYXQodHYuc3BlYy50cmFpbEluZGV4LCBwdHMpLCAnIzQzNjE0MCcpO1xuXG4gICAgICBpZiAodGhpcy5uZXh0VHJhaWxFeHBlY3RlZCA+IGNvbmZpZy50cmFpbExlbmd0aCkge1xuICAgICAgICB0aGlzLmhhbmRsZVJvdW5kV2luKCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLmNoZWNrUG9zdEZsaXBFdmVudHMoKTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5hdWRpby5wbGF5KCdtaXNzJyk7XG4gICAgICB0aGlzLm1vY2hpLnJlYWN0Q29uZnVzZWQoZmFsc2UpO1xuICAgICAgdGhpcy5zcGF3bkZsb2F0aW5nVGV4dCh0di5iYXNlWCwgdHYuYmFzZVkgLSAyNCwgZm9ybWF0VHJhaWxOZWVkRmxvYXQodGhpcy5uZXh0VHJhaWxFeHBlY3RlZCksICcjOGEzMjFhJyk7XG4gICAgICB0aGlzLnBoYXNlID0gJ3Jlc29sdmluZyc7XG4gICAgICB0aGlzLnJlc29sdmVEZWxheU1zID0gNzAwO1xuICAgICAgdGhpcy5yZXNvbHZlQWN0aW9uID0gKCkgPT4ge1xuICAgICAgICB0aGlzLnNldFRpbGVGYWNlKHR2LCBmYWxzZSwgdHJ1ZSk7XG4gICAgICAgIHRoaXMucGhhc2UgPSAnYWN0aXZlJztcbiAgICAgICAgdGhpcy5jaGVja1Bvc3RGbGlwRXZlbnRzKCk7XG4gICAgICB9O1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlU2hvcHBpbmdGbGlwKHR2OiBUaWxlVmlzdWFsKTogdm9pZCB7XG4gICAgY29uc3QgY29uZmlnID0gdGhpcy5jdXJyZW50Q29uZmlnITtcbiAgICBpZiAodHYuc3BlYy5pc1Nob3BwaW5nVGFyZ2V0ICYmICF0aGlzLmZvdW5kU2hvcHBpbmdJdGVtcy5oYXModHYuc3BlYy5pdGVtS2V5KSkge1xuICAgICAgdHYuaXNTb2x2ZWQgPSB0cnVlO1xuICAgICAgdGhpcy5mb3VuZFNob3BwaW5nSXRlbXMuYWRkKHR2LnNwZWMuaXRlbUtleSk7XG4gICAgICB0aGlzLnJlZHJhd1RpbGVDYXJkKHR2KTtcbiAgICAgIGNvbnN0IHB0cyA9IDg1ICsgY29uZmlnLmRpZmZpY3VsdHlUaWVyICogMTU7XG4gICAgICB0aGlzLnNjb3JlICs9IHB0cztcbiAgICAgIHRoaXMuYXVkaW8ucGxheSgnbWF0Y2gnKTtcbiAgICAgIHRoaXMubW9jaGkucmVhY3RIYXBweShmYWxzZSk7XG4gICAgICB0aGlzLnVpLnVwZGF0ZUh1ZFN0YXRzKHRoaXMucm91bmROdW1iZXIsIHRoaXMuc3RlcHNMZWZ0LCB0aGlzLnNjb3JlLCB0aGlzLnN0cmVhayk7XG4gICAgICB0aGlzLnVpLnVwZGF0ZVJvdW5kQmFubmVyKGNvbmZpZywgdGhpcy5mb3VuZFNob3BwaW5nSXRlbXMpO1xuICAgICAgdGhpcy5zcGF3bkZsb2F0aW5nVGV4dCh0di5iYXNlWCwgdHYuYmFzZVkgLSAyNCwgZm9ybWF0Rm91bmRJdGVtRmxvYXQodHYuc3BlYy5pdGVtS2V5LCBwdHMpLCAnIzQzNjE0MCcpO1xuXG4gICAgICBpZiAodGhpcy5mb3VuZFNob3BwaW5nSXRlbXMuc2l6ZSA+PSBjb25maWcuc2hvcHBpbmdUYXJnZXRzLmxlbmd0aCkge1xuICAgICAgICB0aGlzLmhhbmRsZVJvdW5kV2luKCk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICB0aGlzLmNoZWNrUG9zdEZsaXBFdmVudHMoKTtcbiAgICAgIH1cbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5hdWRpby5wbGF5KCdtaXNzJyk7XG4gICAgICB0aGlzLm1vY2hpLnJlYWN0Q29uZnVzZWQoZmFsc2UpO1xuICAgICAgdGhpcy5zcGF3bkZsb2F0aW5nVGV4dCh0di5iYXNlWCwgdHYuYmFzZVkgLSAyNCwgdCgnZmxvYXROb3RPbkxpc3QnKSwgJyM4YTMyMWEnKTtcbiAgICAgIHRoaXMucGhhc2UgPSAncmVzb2x2aW5nJztcbiAgICAgIHRoaXMucmVzb2x2ZURlbGF5TXMgPSA2ODA7XG4gICAgICB0aGlzLnJlc29sdmVBY3Rpb24gPSAoKSA9PiB7XG4gICAgICAgIHRoaXMuc2V0VGlsZUZhY2UodHYsIGZhbHNlLCB0cnVlKTtcbiAgICAgICAgdGhpcy5waGFzZSA9ICdhY3RpdmUnO1xuICAgICAgICB0aGlzLmNoZWNrUG9zdEZsaXBFdmVudHMoKTtcbiAgICAgIH07XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBjaGVja091dE9mU3RlcHNPbmx5KCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnN0ZXBzTGVmdCA8PSAwKSB7XG4gICAgICB0aGlzLmhhbmRsZUdhbWVPdmVyKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBjaGVja1Bvc3RGbGlwRXZlbnRzKCk6IHZvaWQge1xuICAgIGlmICh0aGlzLnN0ZXBzTGVmdCA8PSAwKSB7XG4gICAgICB0aGlzLmhhbmRsZUdhbWVPdmVyKCk7XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgLy8gQnJlZXplIFR3aXN0OiBldmVyeSA0IGZsaXBzLCBnZW50bHkgc3dhcCB0d28gZmFjZS1kb3duIHVuc29sdmVkIHRpbGVzIVxuICAgIGlmIChcbiAgICAgIHRoaXMuY3VycmVudENvbmZpZz8udHdpc3RzLmluY2x1ZGVzKCdicmVlemUnKSAmJlxuICAgICAgdGhpcy5mbGlwc1NpbmNlQnJlZXplID49IDQgJiZcbiAgICAgICF0aGlzLmZpcnN0RmxpcHBlZFRpbGVcbiAgICApIHtcbiAgICAgIHRoaXMuZmxpcHNTaW5jZUJyZWV6ZSA9IDA7XG4gICAgICB0aGlzLnRyaWdnZXJCcmVlemVTd2FwKCk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSB0cmlnZ2VyQnJlZXplU3dhcCgpOiB2b2lkIHtcbiAgICBjb25zdCBjYW5kaWRhdGVzID0gdGhpcy50aWxlcy5maWx0ZXIoXG4gICAgICAodCkgPT4gIXQuaXNGYWNlVXAgJiYgIXQuaXNTb2x2ZWQgJiYgKCF0aGlzLmFjdGl2ZVRyYXAgfHwgdGhpcy5hY3RpdmVUcmFwLnRpbGVJZCAhPT0gdC5zcGVjLmlkKSxcbiAgICApO1xuICAgIGlmIChjYW5kaWRhdGVzLmxlbmd0aCA8IDIpIHJldHVybjtcblxuICAgIGNvbnN0IGlkeEEgPSBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiBjYW5kaWRhdGVzLmxlbmd0aCk7XG4gICAgbGV0IGlkeEIgPSBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiAoY2FuZGlkYXRlcy5sZW5ndGggLSAxKSk7XG4gICAgaWYgKGlkeEIgPj0gaWR4QSkgaWR4QiArPSAxO1xuXG4gICAgY29uc3QgYSA9IGNhbmRpZGF0ZXNbaWR4QV07XG4gICAgY29uc3QgYiA9IGNhbmRpZGF0ZXNbaWR4Ql07XG5cbiAgICBjb25zdCB0bXBSb3cgPSBhLnNwZWMucm93O1xuICAgIGNvbnN0IHRtcENvbCA9IGEuc3BlYy5jb2w7XG4gICAgYS5zcGVjLnJvdyA9IGIuc3BlYy5yb3c7XG4gICAgYS5zcGVjLmNvbCA9IGIuc3BlYy5jb2w7XG4gICAgYi5zcGVjLnJvdyA9IHRtcFJvdztcbiAgICBiLnNwZWMuY29sID0gdG1wQ29sO1xuXG4gICAgdGhpcy5sYXlvdXRCb2FyZFRpbGVzKHRydWUpO1xuICAgIHRoaXMuYXVkaW8ucGxheSgnc3dvb3AnLCAxLjI1KTtcbiAgICB0aGlzLnVpLnNob3dUb2FzdCh0KCd0b2FzdEJyZWV6ZVN3YXAnKSwgMjEwMCk7XG4gIH1cblxuICBwcml2YXRlIGhhbmRsZVJvdW5kV2luKCk6IHZvaWQge1xuICAgIGNvbnN0IGNvbmZpZyA9IHRoaXMuY3VycmVudENvbmZpZyE7XG4gICAgdGhpcy5zY3JlZW4gPSAncm91bmRfY2xlYXInO1xuICAgIHRoaXMucGhhc2UgPSAnaWRsZSc7XG5cbiAgICAvLyBDbGVhciBhbnkgcmVtYWluaW5nIHRyYXBcbiAgICBpZiAodGhpcy5hY3RpdmVUcmFwKSB7XG4gICAgICB0aGlzLmFjdGl2ZVRyYXAuc3ByaXRlLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuYWN0aXZlVHJhcC5yaW5nLmRlc3Ryb3koKTtcbiAgICAgIHRoaXMuYWN0aXZlVHJhcCA9IG51bGw7XG4gICAgICB0aGlzLnVpLnVwZGF0ZUJhcmtMYWJlbChmYWxzZSk7XG4gICAgfVxuXG4gICAgdGhpcy5zdHJlYWsgKz0gMTtcbiAgICB0aGlzLnJ1blJvdW5kc0NsZWFyZWQgKz0gMTtcbiAgICB0aGlzLnJ1blJlbWFpbmluZ1N0ZXBzU3VtICs9IHRoaXMuc3RlcHNMZWZ0O1xuXG4gICAgY29uc3Qgcm91bmRQb2ludHMgPVxuICAgICAgMTAwICogY29uZmlnLmRpZmZpY3VsdHlUaWVyICsgdGhpcy5zdGVwc0xlZnQgKiAzNSArIHRoaXMuc3RyZWFrICogNTA7XG4gICAgdGhpcy5zY29yZSArPSByb3VuZFBvaW50cztcblxuICAgIC8vIFVwZGF0ZSBwZXJzaXN0ZW50IGxpZmV0aW1lIHJlY29yZHNcbiAgICB0aGlzLnJlY29yZC5iZXN0U3RyZWFrID0gTWF0aC5tYXgodGhpcy5yZWNvcmQuYmVzdFN0cmVhaywgdGhpcy5zdHJlYWspO1xuICAgIHRoaXMucmVjb3JkLmJlc3RTY29yZSA9IE1hdGgubWF4KHRoaXMucmVjb3JkLmJlc3RTY29yZSwgdGhpcy5zY29yZSk7XG4gICAgdGhpcy5yZWNvcmQudG90YWxSb3VuZHNDbGVhcmVkICs9IDE7XG4gICAgdGhpcy5yZWNvcmQudG90YWxSZW1haW5pbmdTdGVwcyArPSB0aGlzLnN0ZXBzTGVmdDtcbiAgICB2b2lkIHNhdmVQbGF5ZXJSZWNvcmQodGhpcy5yZWNvcmQpO1xuXG4gICAgdGhpcy5hdWRpby5wbGF5KCd3aW4nKTtcbiAgICAvLyBKb3lmdWwgdmljdG9yeSB6b29taWVzIGFyb3VuZCB0aGUgYm9hcmQhXG4gICAgdGhpcy5tb2NoaS5yZWFjdFZpY3Rvcnlab29taWVzKCk7XG4gICAgdGhpcy51aS51cGRhdGVIdWRTdGF0cyh0aGlzLnJvdW5kTnVtYmVyLCB0aGlzLnN0ZXBzTGVmdCwgdGhpcy5zY29yZSwgdGhpcy5zdHJlYWspO1xuXG4gICAgdGhpcy50aW1lLmRlbGF5ZWRDYWxsKDc1MCwgKCkgPT4ge1xuICAgICAgaWYgKHRoaXMuc2NyZWVuID09PSAncm91bmRfY2xlYXInKSB7XG4gICAgICAgIHRoaXMudWkuc2hvd1JvdW5kQ2xlYXIoe1xuICAgICAgICAgIHJvdW5kTnVtYmVyOiB0aGlzLnJvdW5kTnVtYmVyLFxuICAgICAgICAgIHJvdW5kUG9pbnRzLFxuICAgICAgICAgIHJlbWFpbmluZ1N0ZXBzOiB0aGlzLnN0ZXBzTGVmdCxcbiAgICAgICAgICBzdHJlYWs6IHRoaXMuc3RyZWFrLFxuICAgICAgICAgIHRvdGFsU2NvcmU6IHRoaXMuc2NvcmUsXG4gICAgICAgICAgc2V0dGluZzogY29uZmlnLnNldHRpbmcsXG4gICAgICAgICAgc2V0dGluZ0xhYmVsOiBjb25maWcuc2V0dGluZ0xhYmVsLFxuICAgICAgICB9KTtcbiAgICAgIH1cbiAgICB9KTtcbiAgfVxuXG4gIHByaXZhdGUgaGFuZGxlR2FtZU92ZXIoKTogdm9pZCB7XG4gICAgdGhpcy5zY3JlZW4gPSAnZ2FtZW92ZXInO1xuICAgIHRoaXMucGhhc2UgPSAnaWRsZSc7XG4gICAgaWYgKHRoaXMuYWN0aXZlVHJhcCkge1xuICAgICAgdGhpcy5hY3RpdmVUcmFwLnNwcml0ZS5kZXN0cm95KCk7XG4gICAgICB0aGlzLmFjdGl2ZVRyYXAucmluZy5kZXN0cm95KCk7XG4gICAgICB0aGlzLmFjdGl2ZVRyYXAgPSBudWxsO1xuICAgICAgdGhpcy51aS51cGRhdGVCYXJrTGFiZWwoZmFsc2UpO1xuICAgIH1cblxuICAgIHRoaXMucmVjb3JkLmJlc3RTdHJlYWsgPSBNYXRoLm1heCh0aGlzLnJlY29yZC5iZXN0U3RyZWFrLCB0aGlzLnN0cmVhayk7XG4gICAgdGhpcy5yZWNvcmQuYmVzdFNjb3JlID0gTWF0aC5tYXgodGhpcy5yZWNvcmQuYmVzdFNjb3JlLCB0aGlzLnNjb3JlKTtcbiAgICB2b2lkIHNhdmVQbGF5ZXJSZWNvcmQodGhpcy5yZWNvcmQpO1xuXG4gICAgY29uc3QgYXZnU3RlcHMgPVxuICAgICAgdGhpcy5ydW5Sb3VuZHNDbGVhcmVkID4gMFxuICAgICAgICA/IE1hdGgucm91bmQoKHRoaXMucnVuUmVtYWluaW5nU3RlcHNTdW0gLyB0aGlzLnJ1blJvdW5kc0NsZWFyZWQpICogMTApIC8gMTBcbiAgICAgICAgOiAwO1xuXG4gICAgdGhpcy5hdWRpby5wbGF5KCdtaXNzJywgMC44KTtcbiAgICB0aGlzLm1vY2hpLnJlYWN0U2xlZXB5KCk7XG4gICAgdGhpcy51aS5zaG93R2FtZU92ZXIoe1xuICAgICAgcm91bmROdW1iZXI6IHRoaXMucm91bmROdW1iZXIsXG4gICAgICBmaW5hbFNjb3JlOiB0aGlzLnNjb3JlLFxuICAgICAgcnVuU3RyZWFrOiB0aGlzLnN0cmVhayxcbiAgICAgIGF2Z1JlbWFpbmluZ1N0ZXBzOiBhdmdTdGVwcyxcbiAgICAgIGJlc3RTdHJlYWs6IHRoaXMucmVjb3JkLmJlc3RTdHJlYWssXG4gICAgfSk7XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tIFNXT09QSU5HIFRSQVBTIC0tLS0tLS0tLS1cblxuICBwcml2YXRlIHNwYXduVHJhcCgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5hY3RpdmVUcmFwIHx8IHRoaXMuc2NyZWVuICE9PSAncGxheWluZycgfHwgdGhpcy5waGFzZSAhPT0gJ2FjdGl2ZScpIHJldHVybjtcbiAgICBjb25zdCBjYW5kaWRhdGVzID0gdGhpcy50aWxlcy5maWx0ZXIoKHQpID0+ICF0LmlzRmFjZVVwICYmICF0LmlzU29sdmVkKTtcbiAgICBpZiAoY2FuZGlkYXRlcy5sZW5ndGggPT09IDApIHJldHVybjtcblxuICAgIGNvbnN0IHRhcmdldCA9IGNhbmRpZGF0ZXNbTWF0aC5mbG9vcihNYXRoLnJhbmRvbSgpICogY2FuZGlkYXRlcy5sZW5ndGgpXTtcbiAgICBjb25zdCBraW5kOiAndHJhcF9iaXJkJyB8ICd0cmFwX2J1dHRlcmZseScgPVxuICAgICAgTWF0aC5yYW5kb20oKSA+IDAuNSA/ICd0cmFwX2JpcmQnIDogJ3RyYXBfYnV0dGVyZmx5JztcblxuICAgIGNvbnN0IHN0YXJ0WCA9IE1hdGgucmFuZG9tKCkgPiAwLjUgPyAtODAgOiB0aGlzLnNjYWxlLndpZHRoICsgODA7XG4gICAgY29uc3Qgc3RhcnRZID0gLTYwO1xuXG4gICAgY29uc3QgcmluZyA9IHRoaXMuYWRkLmdyYXBoaWNzKCkuc2V0RGVwdGgoMjgpO1xuICAgIHJpbmcubGluZVN0eWxlKDQsIDB4Yzg2NDQ2LCAwLjkpO1xuICAgIHJpbmcuc3Ryb2tlUm91bmRlZFJlY3QoXG4gICAgICB0YXJnZXQuYmFzZVggLSB0YXJnZXQuc2l6ZSAqIDAuNSxcbiAgICAgIHRhcmdldC5iYXNlWSAtIHRhcmdldC5zaXplICogMC41LFxuICAgICAgdGFyZ2V0LnNpemUsXG4gICAgICB0YXJnZXQuc2l6ZSxcbiAgICAgIDE0LFxuICAgICk7XG5cbiAgICBjb25zdCBzcHJpdGUgPSB0aGlzLmFkZFxuICAgICAgLmltYWdlKHN0YXJ0WCwgc3RhcnRZLCBraW5kKVxuICAgICAgLnNldERlcHRoKDMyKVxuICAgICAgLnNldFNjYWxlKCh0YXJnZXQuc2l6ZSAqIDAuNzIpIC8gMjU2KTtcblxuICAgIHRoaXMuYWN0aXZlVHJhcCA9IHtcbiAgICAgIHRpbGVJZDogdGFyZ2V0LnNwZWMuaWQsXG4gICAgICBzcHJpdGUsXG4gICAgICByaW5nLFxuICAgICAga2luZCxcbiAgICAgIGJvYlBoYXNlOiAwLFxuICAgIH07XG5cbiAgICB0aGlzLmF1ZGlvLnBsYXkoJ3N3b29wJyk7XG4gICAgdGhpcy51aS51cGRhdGVCYXJrTGFiZWwodHJ1ZSk7XG4gICAgdGhpcy51aS5zaG93VG9hc3QoXG4gICAgICBraW5kID09PSAndHJhcF9iaXJkJyA/IHQoJ3RvYXN0QmlyZFRyYXAnKSA6IHQoJ3RvYXN0QnV0dGVyZmx5VHJhcCcpLFxuICAgICAgMjYwMCxcbiAgICApO1xuXG4gICAgdGhpcy50d2VlbnMuYWRkKHtcbiAgICAgIHRhcmdldHM6IHNwcml0ZSxcbiAgICAgIHg6IHRhcmdldC5iYXNlWCxcbiAgICAgIHk6IHRhcmdldC5iYXNlWSAtIHRhcmdldC5zaXplICogMC4wOCxcbiAgICAgIGR1cmF0aW9uOiA1ODAsXG4gICAgICBlYXNlOiAnQ3ViaWMuZWFzZU91dCcsXG4gICAgfSk7XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tIFZJU1VBTCBIRUxQRVJTIC0tLS0tLS0tLS1cblxuICBwcml2YXRlIHNldFRpbGVGYWNlKHR2OiBUaWxlVmlzdWFsLCBmYWNlVXA6IGJvb2xlYW4sIGFuaW1hdGVkOiBib29sZWFuKTogdm9pZCB7XG4gICAgdHYuaXNGYWNlVXAgPSBmYWNlVXA7XG4gICAgY29uc3QgYXBwbHlWaXN1YWxzID0gKCkgPT4ge1xuICAgICAgdHYuYmFja0FydC5zZXRWaXNpYmxlKCFmYWNlVXApO1xuICAgICAgdHYuaWNvbi5zZXRWaXNpYmxlKGZhY2VVcCk7XG4gICAgICBjb25zdCBzaG93VHJhaWxCYWRnZSA9IGZhY2VVcCAmJiB0di5zcGVjLnRyYWlsSW5kZXggPiAwO1xuICAgICAgdHYuYmFkZ2VCZy5zZXRWaXNpYmxlKHNob3dUcmFpbEJhZGdlKTtcbiAgICAgIHR2LmJhZGdlVGV4dC5zZXRWaXNpYmxlKHNob3dUcmFpbEJhZGdlKTtcbiAgICAgIHRoaXMucmVkcmF3VGlsZUNhcmQodHYpO1xuICAgIH07XG5cbiAgICBpZiAoIWFuaW1hdGVkKSB7XG4gICAgICBhcHBseVZpc3VhbHMoKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogdHYuY29udGFpbmVyLFxuICAgICAgc2NhbGVYOiAwLjA1LFxuICAgICAgZHVyYXRpb246IDExMCxcbiAgICAgIGVhc2U6ICdRdWFkLmVhc2VJbicsXG4gICAgICBvbkNvbXBsZXRlOiAoKSA9PiB7XG4gICAgICAgIGFwcGx5VmlzdWFscygpO1xuICAgICAgICB0aGlzLnR3ZWVucy5hZGQoe1xuICAgICAgICAgIHRhcmdldHM6IHR2LmNvbnRhaW5lcixcbiAgICAgICAgICBzY2FsZVg6IDEsXG4gICAgICAgICAgZHVyYXRpb246IDEzMCxcbiAgICAgICAgICBlYXNlOiAnUXVhZC5lYXNlT3V0JyxcbiAgICAgICAgfSk7XG4gICAgICB9LFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSByZWRyYXdUaWxlQ2FyZCh0djogVGlsZVZpc3VhbCk6IHZvaWQge1xuICAgIGNvbnN0IHMgPSB0di5zaXplO1xuICAgIGNvbnN0IGhhbGYgPSBzIC8gMjtcbiAgICBjb25zdCByYWRpdXMgPSBNYXRoLm1heCgxMCwgTWF0aC5yb3VuZChzICogMC4xNCkpO1xuXG4gICAgdHYuc2hhZG93LmNsZWFyKCk7XG4gICAgdHYuc2hhZG93LmZpbGxTdHlsZSgweDNjMmExZSwgMC4yKTtcbiAgICB0di5zaGFkb3cuZmlsbFJvdW5kZWRSZWN0KC1oYWxmICsgMywgLWhhbGYgKyA1LCBzLCBzLCByYWRpdXMpO1xuXG4gICAgdHYuY2FyZEJnLmNsZWFyKCk7XG4gICAgaWYgKHR2LmlzU29sdmVkKSB7XG4gICAgICB0di5jYXJkQmcuZmlsbFN0eWxlKDB4ZTZmMmUyLCAwLjk2KTtcbiAgICAgIHR2LmNhcmRCZy5saW5lU3R5bGUoMywgMHg1ZDgyNTksIDEpO1xuICAgIH0gZWxzZSBpZiAodHYuaXNGYWNlVXApIHtcbiAgICAgIGNvbnN0IGZpbGwgPSB0di5zcGVjLmlzR29sZGVuID8gMHhmZmYzYzQgOiB0di5zcGVjLmlzRGVjb3kgPyAweGYyZThmNSA6IDB4ZmZmYWYwO1xuICAgICAgY29uc3QgYm9yZGVyID0gdHYuc3BlYy5pc0dvbGRlbiA/IDB4ZDg5YjJkIDogdHYuc3BlYy5pc0RlY295ID8gMHg4ZTZiOWUgOiAweGM5YjA4YTtcbiAgICAgIHR2LmNhcmRCZy5maWxsU3R5bGUoZmlsbCwgMC45OCk7XG4gICAgICB0di5jYXJkQmcubGluZVN0eWxlKDMsIGJvcmRlciwgMSk7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIENvenkgY3JlYW0gd2F0ZXJjb2xvciBjYXJkIGJhY2tcbiAgICAgIHR2LmNhcmRCZy5maWxsU3R5bGUoMHhmNmVhZDAsIDAuOTcpO1xuICAgICAgdHYuY2FyZEJnLmxpbmVTdHlsZSgzLCAweGI4OTY2OCwgMSk7XG4gICAgfVxuICAgIHR2LmNhcmRCZy5maWxsUm91bmRlZFJlY3QoLWhhbGYsIC1oYWxmLCBzLCBzLCByYWRpdXMpO1xuICAgIHR2LmNhcmRCZy5zdHJva2VSb3VuZGVkUmVjdCgtaGFsZiwgLWhhbGYsIHMsIHMsIHJhZGl1cyk7XG5cbiAgICAvLyBTdWJ0bGUgaW5uZXIgc3RpdGNoZWQgYm9yZGVyIG9uIGZhY2UtZG93biBjYXJkc1xuICAgIGlmICghdHYuaXNGYWNlVXApIHtcbiAgICAgIHR2LmNhcmRCZy5saW5lU3R5bGUoMS41LCAweGQ0YmI5NCwgMC43NSk7XG4gICAgICB0di5jYXJkQmcuc3Ryb2tlUm91bmRlZFJlY3QoLWhhbGYgKyA2LCAtaGFsZiArIDYsIHMgLSAxMiwgcyAtIDEyLCBNYXRoLm1heCg2LCByYWRpdXMgLSA0KSk7XG4gICAgfVxuXG4gICAgdHYuY2hlY2tNYXJrLnNldFZpc2libGUodHYuaXNTb2x2ZWQpO1xuICAgIHR2LmNoZWNrTWFyay5zZXRQb3NpdGlvbihoYWxmIC0gMTYsIC1oYWxmICsgMTYpO1xuXG4gICAgaWYgKHR2LnNwZWMudHJhaWxJbmRleCA+IDApIHtcbiAgICAgIGNvbnN0IGJyID0gTWF0aC5tYXgoMTMsIE1hdGgucm91bmQocyAqIDAuMTYpKTtcbiAgICAgIHR2LmJhZGdlQmcuY2xlYXIoKTtcbiAgICAgIHR2LmJhZGdlQmcuZmlsbFN0eWxlKDB4Yzg2NDQ2LCAwLjk1KTtcbiAgICAgIHR2LmJhZGdlQmcubGluZVN0eWxlKDIsIDB4ZmZmYWYwLCAxKTtcbiAgICAgIHR2LmJhZGdlQmcuZmlsbENpcmNsZSgtaGFsZiArIGJyICsgNCwgLWhhbGYgKyBiciArIDQsIGJyKTtcbiAgICAgIHR2LmJhZGdlQmcuc3Ryb2tlQ2lyY2xlKC1oYWxmICsgYnIgKyA0LCAtaGFsZiArIGJyICsgNCwgYnIpO1xuICAgICAgdHYuYmFkZ2VUZXh0LnNldFBvc2l0aW9uKC1oYWxmICsgYnIgKyA0LCAtaGFsZiArIGJyICsgNCk7XG4gICAgICB0di5iYWRnZVRleHQuc2V0Rm9udFNpemUoYCR7TWF0aC5tYXgoMTUsIE1hdGgucm91bmQocyAqIDAuMjIpKX1weGApO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3Bhd25GbG9hdGluZ1RleHQoeDogbnVtYmVyLCB5OiBudW1iZXIsIHRleHQ6IHN0cmluZywgY29sb3I6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IGxhYmVsID0gdGhpcy5hZGRcbiAgICAgIC50ZXh0KHgsIHksIHRleHQsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ1ZhcmVsYVJvdW5kLCBQaW5nRmFuZyBTQywgTWljcm9zb2Z0IFlhSGVpLCBzYW5zLXNlcmlmJyxcbiAgICAgICAgZm9udFNpemU6ICcyMHB4JyxcbiAgICAgICAgZm9udFN0eWxlOiAnYm9sZCcsXG4gICAgICAgIGNvbG9yLFxuICAgICAgICBzdHJva2U6ICcjZmZmYWYwJyxcbiAgICAgICAgc3Ryb2tlVGhpY2tuZXNzOiA1LFxuICAgICAgfSlcbiAgICAgIC5zZXRPcmlnaW4oMC41KVxuICAgICAgLnNldERlcHRoKDYwKTtcblxuICAgIHRoaXMudHdlZW5zLmFkZCh7XG4gICAgICB0YXJnZXRzOiBsYWJlbCxcbiAgICAgIHk6IHkgLSA0MixcbiAgICAgIGFscGhhOiAwLFxuICAgICAgZHVyYXRpb246IDEwNTAsXG4gICAgICBlYXNlOiAnQ3ViaWMuZWFzZU91dCcsXG4gICAgICBvbkNvbXBsZXRlOiAoKSA9PiBsYWJlbC5kZXN0cm95KCksXG4gICAgfSk7XG4gIH1cblxuICAvLyAtLS0tLS0tLS0tIFJFU1BPTlNJVkUgTEFZT1VUIC0tLS0tLS0tLS1cblxuICBwcml2YXRlIGxheW91dFNjZW5lKHdpZHRoOiBudW1iZXIsIGhlaWdodDogbnVtYmVyKTogdm9pZCB7XG4gICAgaWYgKCF0aGlzLmJnSW1hZ2UpIHJldHVybjtcblxuICAgIC8vIENvdmVyLXNjYWxlIGJhY2tncm91bmQgc21vb3RobHkgd2l0aCB6ZXJvIGxldHRlcmJveGluZ1xuICAgIGNvbnN0IGJnU2NhbGUgPSBNYXRoLm1heCh3aWR0aCAvIDIwNDgsIGhlaWdodCAvIDEwMjQpO1xuICAgIHRoaXMuYmdJbWFnZS5zZXRQb3NpdGlvbih3aWR0aCAvIDIsIGhlaWdodCAvIDIpLnNldFNjYWxlKGJnU2NhbGUpO1xuXG4gICAgY29uc3QgaXNQb3J0cmFpdCA9IGhlaWdodCA+IHdpZHRoO1xuICAgIGNvbnN0IGlzU2hvcnQgPSBoZWlnaHQgPCA0NjA7XG4gICAgY29uc3QgYm90dG9tU2FmZSA9IGlzU2hvcnQgPyA2MiA6IDg0O1xuXG4gICAgdGhpcy5tb2NoaUJhc2VTY2FsZSA9IFBoYXNlci5NYXRoLkNsYW1wKE1hdGgubWluKHdpZHRoLCBoZWlnaHQpIC8gMTM4MCwgMC4yMywgMC40Mik7XG5cbiAgICBpZiAodGhpcy5jdXJyZW50Q29uZmlnICYmIHRoaXMudGlsZXMubGVuZ3RoID4gMCkge1xuICAgICAgdGhpcy5sYXlvdXRCb2FyZFRpbGVzKGZhbHNlKTtcbiAgICB9IGVsc2Uge1xuICAgICAgLy8gU2hvd2Nhc2UgTW9jaGkgcGF0cm9sbGluZyB0aGUgc3VubnkgZ2FyZGVuIGJlbG93LWxlZnQgb24gdGl0bGUgc2NyZWVuXG4gICAgICB0aGlzLm1vY2hpSG9tZVggPSBpc1BvcnRyYWl0ID8gTWF0aC5tYXgoNTgsIHdpZHRoICogMC4xNikgOiB3aWR0aCAqIDAuMTU7XG4gICAgICB0aGlzLm1vY2hpSG9tZVkgPSBpc1BvcnRyYWl0ID8gaGVpZ2h0IC0gYm90dG9tU2FmZSAtIDYgOiBoZWlnaHQgKiAwLjg2O1xuICAgICAgdGhpcy5tb2NoaS5zZXRMYXlvdXQod2lkdGgsIGhlaWdodCwgdGhpcy5tb2NoaUhvbWVYLCB0aGlzLm1vY2hpSG9tZVksIHRoaXMubW9jaGlCYXNlU2NhbGUsIG51bGwsIHRydWUpO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgbGF5b3V0Qm9hcmRUaWxlcyhhbmltYXRlOiBib29sZWFuKTogdm9pZCB7XG4gICAgY29uc3QgY29uZmlnID0gdGhpcy5jdXJyZW50Q29uZmlnO1xuICAgIGlmICghY29uZmlnKSByZXR1cm47XG5cbiAgICBjb25zdCB3aWR0aCA9IHRoaXMuc2NhbGUud2lkdGg7XG4gICAgY29uc3QgaGVpZ2h0ID0gdGhpcy5zY2FsZS5oZWlnaHQ7XG4gICAgY29uc3QgaXNQb3J0cmFpdCA9IGhlaWdodCA+IHdpZHRoO1xuICAgIGNvbnN0IGlzU2hvcnQgPSBoZWlnaHQgPCA0NjA7XG5cbiAgICBjb25zdCB0b3BTYWZlID0gaXNTaG9ydCA/IDcyIDogaXNQb3J0cmFpdCA/IDE0MiA6IDEwODtcbiAgICBjb25zdCBib3R0b21TYWZlID0gaXNTaG9ydCA/IDY2IDogaXNQb3J0cmFpdCA/IDEyNCA6IDg2O1xuICAgIGNvbnN0IHNpZGVTYWZlID0gaXNQb3J0cmFpdCA/IDE2IDogMjg7XG5cbiAgICAvLyBLZWVwIGJvYXJkIGNlbnRlcmVkIG9uIGRlc2t0b3Agd2l0aCByb29tIGZvciBNb2NoaSB0byBwYXRyb2wgYmVzaWRlIGl0cyBlZGdlc1xuICAgIGNvbnN0IG1vY2hpU2lkZVJvb20gPSBpc1BvcnRyYWl0ID8gMCA6IE1hdGgubWluKDE3NSwgd2lkdGggKiAwLjE2KTtcbiAgICBjb25zdCBhdmFpbFcgPSBNYXRoLm1heCgyMjAsIHdpZHRoIC0gc2lkZVNhZmUgKiAyIC0gbW9jaGlTaWRlUm9vbSk7XG4gICAgY29uc3QgYXZhaWxIID0gTWF0aC5tYXgoMTgwLCBoZWlnaHQgLSB0b3BTYWZlIC0gYm90dG9tU2FmZSk7XG5cbiAgICBjb25zdCBnYXAgPSBNYXRoLm1heCg4LCBNYXRoLm1pbigxNiwgTWF0aC5yb3VuZChNYXRoLm1pbihhdmFpbFcsIGF2YWlsSCkgKiAwLjAzKSkpO1xuICAgIGNvbnN0IHRpbGVXID0gKGF2YWlsVyAtIGdhcCAqIChjb25maWcuY29scyAtIDEpKSAvIGNvbmZpZy5jb2xzO1xuICAgIGNvbnN0IHRpbGVIID0gKGF2YWlsSCAtIGdhcCAqIChjb25maWcucm93cyAtIDEpKSAvIGNvbmZpZy5yb3dzO1xuICAgIGNvbnN0IHRpbGVTaXplID0gTWF0aC5mbG9vcihNYXRoLm1pbih0aWxlVywgdGlsZUgsIDEzNikpO1xuXG4gICAgY29uc3QgYm9hcmRXID0gY29uZmlnLmNvbHMgKiB0aWxlU2l6ZSArIChjb25maWcuY29scyAtIDEpICogZ2FwO1xuICAgIGNvbnN0IGJvYXJkSCA9IGNvbmZpZy5yb3dzICogdGlsZVNpemUgKyAoY29uZmlnLnJvd3MgLSAxKSAqIGdhcDtcblxuICAgIC8vIENlbnRlciB0aGUgYm9hcmQgY2xlYW5seSwgbnVkZ2luZyByaWdodCBvbmx5IGlmIG5lZWRlZCBzbyBNb2NoaSBuZXZlciBjbGlwcyBvZmYgdGhlIGxlZnQgZWRnZVxuICAgIGNvbnN0IGRlc2lyZWRPcmlnaW5YID0gKHdpZHRoIC0gYm9hcmRXKSAvIDI7XG4gICAgY29uc3QgbWluT3JpZ2luWCA9IGlzUG9ydHJhaXQgPyBzaWRlU2FmZSA6IE1hdGgubWF4KHNpZGVTYWZlLCBtb2NoaVNpZGVSb29tICsgMTIpO1xuICAgIGNvbnN0IG9yaWdpblggPSBNYXRoLm1heChtaW5PcmlnaW5YLCBkZXNpcmVkT3JpZ2luWCk7XG4gICAgY29uc3Qgb3JpZ2luWSA9IHRvcFNhZmUgKyAoYXZhaWxIIC0gYm9hcmRIKSAvIDI7XG5cbiAgICAvLyBTZWF0IE1vY2hpJ3MgaG9tZSBzcG90IGNvemlseSBiZXNpZGUgdGhlIGxlZnQgZWRnZSBvZiB0aGUgYm9hcmQgb24gbGFuZHNjYXBlLCBvciBib3R0b20tbGVmdCBvbiBwb3J0cmFpdFxuICAgIGlmIChpc1BvcnRyYWl0KSB7XG4gICAgICB0aGlzLm1vY2hpSG9tZVggPSBNYXRoLm1heCg1NCwgd2lkdGggKiAwLjE0KTtcbiAgICAgIHRoaXMubW9jaGlIb21lWSA9IGhlaWdodCAtIDIwO1xuICAgIH0gZWxzZSB7XG4gICAgICB0aGlzLm1vY2hpSG9tZVggPSBNYXRoLm1heCg3Niwgb3JpZ2luWCAtIE1hdGgubWluKDEwNCwgbW9jaGlTaWRlUm9vbSAqIDAuNTYpKTtcbiAgICAgIHRoaXMubW9jaGlIb21lWSA9IG9yaWdpblkgKyBib2FyZEggKiAwLjY4O1xuICAgIH1cblxuICAgIGNvbnN0IGJvdW5kczogQm9hcmRCb3VuZHMgPSB7IHg6IG9yaWdpblgsIHk6IG9yaWdpblksIHdpZHRoOiBib2FyZFcsIGhlaWdodDogYm9hcmRIIH07XG4gICAgdGhpcy5tb2NoaS5zZXRMYXlvdXQod2lkdGgsIGhlaWdodCwgdGhpcy5tb2NoaUhvbWVYLCB0aGlzLm1vY2hpSG9tZVksIHRoaXMubW9jaGlCYXNlU2NhbGUsIGJvdW5kcywgZmFsc2UpO1xuXG4gICAgLy8gRHJhdyB3YXJtIHRyYW5zbHVjZW50IHBhcmNobWVudCBtYXQgYmVoaW5kIHRoZSBncmlkXG4gICAgY29uc3QgcGFkID0gMTQ7XG4gICAgdGhpcy5ib2FyZE1hdC5jbGVhcigpO1xuICAgIHRoaXMuYm9hcmRNYXQuZmlsbFN0eWxlKDB4ZmRmNmU3LCAwLjU0KTtcbiAgICB0aGlzLmJvYXJkTWF0LmxpbmVTdHlsZSgyLjUsIDB4YzliMDhhLCAwLjgyKTtcbiAgICB0aGlzLmJvYXJkTWF0LmZpbGxSb3VuZGVkUmVjdChvcmlnaW5YIC0gcGFkLCBvcmlnaW5ZIC0gcGFkLCBib2FyZFcgKyBwYWQgKiAyLCBib2FyZEggKyBwYWQgKiAyLCAyMik7XG4gICAgdGhpcy5ib2FyZE1hdC5zdHJva2VSb3VuZGVkUmVjdChvcmlnaW5YIC0gcGFkLCBvcmlnaW5ZIC0gcGFkLCBib2FyZFcgKyBwYWQgKiAyLCBib2FyZEggKyBwYWQgKiAyLCAyMik7XG5cbiAgICBmb3IgKGNvbnN0IHR2IG9mIHRoaXMudGlsZXMpIHtcbiAgICAgIGNvbnN0IHR4ID0gb3JpZ2luWCArIHR2LnNwZWMuY29sICogKHRpbGVTaXplICsgZ2FwKSArIHRpbGVTaXplIC8gMjtcbiAgICAgIGNvbnN0IHR5ID0gb3JpZ2luWSArIHR2LnNwZWMucm93ICogKHRpbGVTaXplICsgZ2FwKSArIHRpbGVTaXplIC8gMjtcbiAgICAgIHR2LmJhc2VYID0gdHg7XG4gICAgICB0di5iYXNlWSA9IHR5O1xuICAgICAgdHYuc2l6ZSA9IHRpbGVTaXplO1xuXG4gICAgICB0di5iYWNrQXJ0LnNldFNjYWxlKCh0aWxlU2l6ZSAqIDAuNTYpIC8gMTI4KTtcbiAgICAgIHR2Lmljb24uc2V0U2NhbGUoKHRpbGVTaXplICogMC43MikgLyAyNTYpO1xuICAgICAgLy8gQm9uZSBiaXNjdWl0IGFydHdvcmsgc2l0cyBzbGlnaHRseSBiZWxvdyB2ZXJ0aWNhbCBjZW50ZXIgaW4gaXRzIDI1NngyNTYgdGV4dHVyZVxuICAgICAgdHYuaWNvbi5zZXRZKHR2LnNwZWMuaXRlbUtleSA9PT0gJ2l0ZW1fYm9uZScgPyAtdGlsZVNpemUgKiAwLjEyIDogMCk7XG5cbiAgICAgIC8vIFVwZGF0ZSBoaXQgYXJlYSBjbGVhbmx5XG4gICAgICBjb25zdCBoaXRSZWN0ID0gdHYuY29udGFpbmVyLmlucHV0Py5oaXRBcmVhIGFzIFBoYXNlci5HZW9tLlJlY3RhbmdsZSB8IHVuZGVmaW5lZDtcbiAgICAgIGlmIChoaXRSZWN0KSB7XG4gICAgICAgIGhpdFJlY3Quc2V0VG8oLXRpbGVTaXplIC8gMiwgLXRpbGVTaXplIC8gMiwgdGlsZVNpemUsIHRpbGVTaXplKTtcbiAgICAgIH1cblxuICAgICAgdGhpcy5yZWRyYXdUaWxlQ2FyZCh0dik7XG5cbiAgICAgIGlmIChhbmltYXRlKSB7XG4gICAgICAgIHRoaXMudHdlZW5zLmFkZCh7XG4gICAgICAgICAgdGFyZ2V0czogdHYuY29udGFpbmVyLFxuICAgICAgICAgIHg6IHR4LFxuICAgICAgICAgIHk6IHR5LFxuICAgICAgICAgIGR1cmF0aW9uOiA0MjAsXG4gICAgICAgICAgZWFzZTogJ0N1YmljLmVhc2VJbk91dCcsXG4gICAgICAgIH0pO1xuICAgICAgfSBlbHNlIHtcbiAgICAgICAgdHYuY29udGFpbmVyLnNldFBvc2l0aW9uKHR4LCB0eSk7XG4gICAgICB9XG5cbiAgICAgIC8vIFN5bmMgYWN0aXZlIHRyYXAgaWYgYXR0YWNoZWQgdG8gdGhpcyB0aWxlXG4gICAgICBpZiAodGhpcy5hY3RpdmVUcmFwICYmIHRoaXMuYWN0aXZlVHJhcC50aWxlSWQgPT09IHR2LnNwZWMuaWQpIHtcbiAgICAgICAgdGhpcy5hY3RpdmVUcmFwLnNwcml0ZS5zZXRQb3NpdGlvbih0eCwgdHkgLSB0aWxlU2l6ZSAqIDAuMDgpLnNldFNjYWxlKCh0aWxlU2l6ZSAqIDAuNzIpIC8gMjU2KTtcbiAgICAgICAgdGhpcy5hY3RpdmVUcmFwLnJpbmcuY2xlYXIoKTtcbiAgICAgICAgdGhpcy5hY3RpdmVUcmFwLnJpbmcubGluZVN0eWxlKDQsIDB4Yzg2NDQ2LCAwLjkpO1xuICAgICAgICB0aGlzLmFjdGl2ZVRyYXAucmluZy5zdHJva2VSb3VuZGVkUmVjdCh0eCAtIHRpbGVTaXplIC8gMiwgdHkgLSB0aWxlU2l6ZSAvIDIsIHRpbGVTaXplLCB0aWxlU2l6ZSwgMTQpO1xuICAgICAgfVxuICAgIH1cbiAgfVxuXG4gIC8vIC0tLS0tLS0tLS0gRlJBTUUgVVBEQVRFIC0tLS0tLS0tLS1cblxuICBwdWJsaWMgdXBkYXRlKF90aW1lOiBudW1iZXIsIGRlbHRhOiBudW1iZXIpOiB2b2lkIHtcbiAgICBjb25zdCBkdCA9IE1hdGgubWluKGRlbHRhLCAxMDApO1xuICAgIHRoaXMudGlja0xvZ2ljKGR0KTtcbiAgICB0aGlzLnBvbGxIYXJkd2FyZUdhbWVwYWQoKTtcbiAgfVxuXG4gIHByaXZhdGUgdGlja0xvZ2ljKGR0OiBudW1iZXIpOiB2b2lkIHtcbiAgICAvLyAxLiBBbWJpZW50IGZsb2F0aW5nIHBldGFsc1xuICAgIGNvbnN0IHcgPSB0aGlzLnNjYWxlLndpZHRoO1xuICAgIGNvbnN0IGggPSB0aGlzLnNjYWxlLmhlaWdodDtcbiAgICBmb3IgKGNvbnN0IHAgb2YgdGhpcy5wZXRhbHMpIHtcbiAgICAgIHAud29iYmxlICs9IGR0ICogMC4wMDIyO1xuICAgICAgcC5nZngueCArPSAocC52eCArIE1hdGguc2luKHAud29iYmxlKSAqIDEwKSAqIChkdCAvIDEwMDApO1xuICAgICAgcC5nZngueSArPSBwLnZ5ICogKGR0IC8gMTAwMCk7XG4gICAgICBwLmdmeC5yb3RhdGlvbiArPSBkdCAqIDAuMDAwODtcbiAgICAgIGlmIChwLmdmeC54ID4gdyArIDIwKSBwLmdmeC54ID0gLTIwO1xuICAgICAgaWYgKHAuZ2Z4LnkgPiBoICsgMjApIHtcbiAgICAgICAgcC5nZngueSA9IC0yMDtcbiAgICAgICAgcC5nZngueCA9IE1hdGgucmFuZG9tKCkgKiB3O1xuICAgICAgfVxuICAgIH1cblxuICAgIC8vIDIuIERlY29yYXRpdmUgYnV0dGVyZmx5IG9uIHRpdGxlIHNjcmVlblxuICAgIGlmICh0aGlzLnRpdGxlQnV0dGVyZmx5ICYmIHRoaXMudGl0bGVCdXR0ZXJmbHkudmlzaWJsZSkge1xuICAgICAgdGhpcy5idXR0ZXJmbHlUaW1lICs9IGR0ICogMC4wMDI7XG4gICAgICB0aGlzLnRpdGxlQnV0dGVyZmx5LnggPSB3ICogMC44ICsgTWF0aC5zaW4odGhpcy5idXR0ZXJmbHlUaW1lICogMC43KSAqIDU1O1xuICAgICAgdGhpcy50aXRsZUJ1dHRlcmZseS55ID0gaCAqIDAuMjYgKyBNYXRoLmNvcyh0aGlzLmJ1dHRlcmZseVRpbWUgKiAxLjEpICogMjg7XG4gICAgICB0aGlzLnRpdGxlQnV0dGVyZmx5LnJvdGF0aW9uID0gTWF0aC5zaW4odGhpcy5idXR0ZXJmbHlUaW1lICogMS40KSAqIDAuMTY7XG4gICAgfVxuXG4gICAgLy8gMy4gTGl2ZWx5IFNoaWggVHp1IGNvbXBhbmlvbiB1cGRhdGUgKGlkbGUsIHBhdHJvbCwgc25pZmZpbmcsIGVtb3Rpb25zLCB6b29taWVzISlcbiAgICBpZiAodGhpcy5tb2NoaSkge1xuICAgICAgdGhpcy5tb2NoaS51cGRhdGUoZHQpO1xuICAgIH1cblxuICAgIC8vIDQuIEFjdGl2ZSB0cmFwIGdlbnRsZSBob3ZlciBib2JcbiAgICBpZiAodGhpcy5hY3RpdmVUcmFwKSB7XG4gICAgICB0aGlzLmFjdGl2ZVRyYXAuYm9iUGhhc2UgKz0gZHQgKiAwLjAwNjtcbiAgICAgIHRoaXMuYWN0aXZlVHJhcC5zcHJpdGUuYW5nbGUgPSBNYXRoLnNpbih0aGlzLmFjdGl2ZVRyYXAuYm9iUGhhc2UpICogNjtcbiAgICB9XG5cbiAgICAvLyBQYXVzZSBnYW1lcGxheSB0aW1lcnMgd2hpbGUgYW4gb3ZlcmxheSBtb2RhbCAoSG93LVRvLVBsYXkgLyBMZWFkZXJib2FyZCkgaXMgb3BlblxuICAgIGlmICh0aGlzLnNjcmVlbiAhPT0gJ3BsYXlpbmcnIHx8IHRoaXMudWkuaXNNb2RhbE9wZW4oKSkgcmV0dXJuO1xuXG4gICAgLy8gNS4gUGVlayBjb3VudGRvd25cbiAgICBpZiAodGhpcy5waGFzZSA9PT0gJ3BlZWsnKSB7XG4gICAgICB0aGlzLnBlZWtSZW1haW5pbmdNcyAtPSBkdDtcbiAgICAgIGlmICh0aGlzLnBlZWtSZW1haW5pbmdNcyA8PSAwKSB7XG4gICAgICAgIHRoaXMuZmluaXNoUGVla1BoYXNlKCk7XG4gICAgICB9XG4gICAgICByZXR1cm47XG4gICAgfVxuXG4gICAgLy8gNi4gTWlzbWF0Y2ggcmVzb2x2ZSBkZWxheVxuICAgIGlmICh0aGlzLnBoYXNlID09PSAncmVzb2x2aW5nJykge1xuICAgICAgdGhpcy5yZXNvbHZlRGVsYXlNcyAtPSBkdDtcbiAgICAgIGlmICh0aGlzLnJlc29sdmVEZWxheU1zIDw9IDAgJiYgdGhpcy5yZXNvbHZlQWN0aW9uKSB7XG4gICAgICAgIGNvbnN0IGZuID0gdGhpcy5yZXNvbHZlQWN0aW9uO1xuICAgICAgICB0aGlzLnJlc29sdmVBY3Rpb24gPSBudWxsO1xuICAgICAgICBmbigpO1xuICAgICAgfVxuICAgICAgcmV0dXJuO1xuICAgIH1cblxuICAgIC8vIDcuIFN3b29waW5nIGJpcmQgLyBidXR0ZXJmbHkgdHJhcCBjb3VudGRvd25cbiAgICBpZiAodGhpcy5waGFzZSA9PT0gJ2FjdGl2ZScgJiYgdGhpcy5jdXJyZW50Q29uZmlnPy50d2lzdHMuaW5jbHVkZXMoJ3RyYXBzJykgJiYgIXRoaXMuYWN0aXZlVHJhcCkge1xuICAgICAgdGhpcy50cmFwQ291bnRkb3duTXMgLT0gZHQ7XG4gICAgICBpZiAodGhpcy50cmFwQ291bnRkb3duTXMgPD0gMCkge1xuICAgICAgICB0aGlzLnRyYXBDb3VudGRvd25NcyA9IHRoaXMuY3VycmVudENvbmZpZy50cmFwSW50ZXJ2YWxNcztcbiAgICAgICAgdGhpcy5zcGF3blRyYXAoKTtcbiAgICAgIH1cbiAgICB9XG4gIH1cblxuICBwcml2YXRlIHBvbGxIYXJkd2FyZUdhbWVwYWQoKTogdm9pZCB7XG4gICAgY29uc3QgcGFkcyA9IG5hdmlnYXRvci5nZXRHYW1lcGFkcz8uKCk7XG4gICAgaWYgKCFwYWRzKSByZXR1cm47XG4gICAgZm9yIChjb25zdCBwYWQgb2YgcGFkcykge1xuICAgICAgaWYgKCFwYWQpIGNvbnRpbnVlO1xuICAgICAgY29uc3QgYmFya1ByZXNzZWQgPSBCb29sZWFuKHBhZC5idXR0b25zWzBdPy5wcmVzc2VkIHx8IHBhZC5idXR0b25zWzJdPy5wcmVzc2VkKTtcbiAgICAgIGlmIChiYXJrUHJlc3NlZCAmJiAhdGhpcy5nYW1lcGFkQmFya1dhc0Rvd24pIHtcbiAgICAgICAgaWYgKHRoaXMuc2NyZWVuID09PSAndGl0bGUnICYmICF0aGlzLnVpLmlzTW9kYWxPcGVuKCkpIHtcbiAgICAgICAgICB0aGlzLnN0YXJ0TmV3UnVuKCk7XG4gICAgICAgIH0gZWxzZSBpZiAodGhpcy5zY3JlZW4gPT09ICdwbGF5aW5nJykge1xuICAgICAgICAgIHRoaXMudHJpZ2dlckJhcmsoKTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgdGhpcy5nYW1lcGFkQmFya1dhc0Rvd24gPSBiYXJrUHJlc3NlZDtcbiAgICAgIGJyZWFrO1xuICAgIH1cbiAgfVxufVxuIiwgImltcG9ydCBQaGFzZXIgZnJvbSAncGhhc2VyJztcblxuZXhwb3J0IGludGVyZmFjZSBCb2FyZEJvdW5kcyB7XG4gIHg6IG51bWJlcjtcbiAgeTogbnVtYmVyO1xuICB3aWR0aDogbnVtYmVyO1xuICBoZWlnaHQ6IG51bWJlcjtcbn1cblxudHlwZSBNb2NoaVN0YXRlID1cbiAgfCAnaWRsZSdcbiAgfCAncGF0cm9sJ1xuICB8ICd0cm90X3RvX3RpbGUnXG4gIHwgJ3NuaWZmaW5nJ1xuICB8ICdoYXBweSdcbiAgfCAnY29uZnVzZWQnXG4gIHwgJ2JhcmtpbmcnXG4gIHwgJ3pvb21pZXMnXG4gIHwgJ25hcCc7XG5cbi8qKlxuICogTGl2ZWx5LCBleHByZXNzaXZlIFNoaWggVHp1IGNvbXBhbmlvbiAoXCJNb2NoaVwiKSBjb250cm9sbGVyLlxuICogRHJpdmVzIGJyZWF0aGluZywgdGFpbC13YWdnaW5nLCBoZWFkLXRpbHRzLCBwZXJpbWV0ZXIgcGF0cm9sbGluZyxcbiAqIGVhZ2VyIHRpbGUtc25pZmZpbmcgcnVucywgZW1vdGlvbmFsIHBhcnRpY2xlIGJ1cnN0cywgYmFyayBsdW5nZXMsXG4gKiB2aWN0b3J5IHpvb21pZXMsIGFuZCBpbnRlcmFjdGl2ZSBwZXR0aW5nLlxuICpcbiAqIEFsbCB0aW1pbmcgcnVucyB0aHJvdWdoIGB1cGRhdGUoZHRNcylgIHNvIGRldGVybWluaXN0aWMgYHNpbShzZWNvbmRzKWAgd29ya3MgY2xlYW5seS5cbiAqL1xuZXhwb3J0IGNsYXNzIE1vY2hpQ29tcGFuaW9uIHtcbiAgcHJpdmF0ZSBzY2VuZTogUGhhc2VyLlNjZW5lO1xuICBwcml2YXRlIHNwcml0ZTogUGhhc2VyLkdhbWVPYmplY3RzLlNwcml0ZTtcbiAgcHJpdmF0ZSBzaGFkb3c6IFBoYXNlci5HYW1lT2JqZWN0cy5FbGxpcHNlO1xuICBwcml2YXRlIG9uUGV0Q2FsbGJhY2s/OiAoKSA9PiB2b2lkO1xuXG4gIC8vIFBvc2l0aW9uICYgc2l6aW5nXG4gIHByaXZhdGUgeCA9IDE0MDtcbiAgcHJpdmF0ZSBncm91bmRZID0gNDIwO1xuICBwcml2YXRlIGhvbWVYID0gMTQwO1xuICBwcml2YXRlIGhvbWVZID0gNDIwO1xuICBwcml2YXRlIGJhc2VTY2FsZSA9IDAuMzQ7XG4gIHByaXZhdGUgaG9wT2Zmc2V0WSA9IDA7XG5cbiAgLy8gQm9hcmQgLyB2aWV3cG9ydCBib3VuZHMgZm9yIHNtYXJ0IHBhdHJvbGxpbmcgJiB6b29taWVzXG4gIHByaXZhdGUgdmlld3BvcnRXID0gMTI4MDtcbiAgcHJpdmF0ZSB2aWV3cG9ydEggPSA3MjA7XG4gIHByaXZhdGUgYm9hcmRCb3VuZHM6IEJvYXJkQm91bmRzIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgaXNUaXRsZU1vZGUgPSB0cnVlO1xuXG4gIC8vIFN0YXRlIG1hY2hpbmVcbiAgcHJpdmF0ZSBzdGF0ZTogTW9jaGlTdGF0ZSA9ICdpZGxlJztcbiAgcHJpdmF0ZSBzdGF0ZVRpbWVNcyA9IDA7XG4gIHByaXZhdGUgc3RhdGVEdXJhdGlvbk1zID0gMDtcbiAgcHJpdmF0ZSB0b3RhbFRpbWVNcyA9IDA7XG5cbiAgLy8gTW92ZW1lbnQgdGFyZ2V0XG4gIHByaXZhdGUgc3RhcnRYID0gMTQwO1xuICBwcml2YXRlIHN0YXJ0WSA9IDQyMDtcbiAgcHJpdmF0ZSB0YXJnZXRYID0gMTQwO1xuICBwcml2YXRlIHRhcmdldFkgPSA0MjA7XG4gIHByaXZhdGUgbW92ZUR1cmF0aW9uTXMgPSA3MDA7XG4gIHByaXZhdGUgbW92ZUVsYXBzZWRNcyA9IDA7XG4gIHByaXZhdGUgZmFjaW5nUmlnaHQgPSB0cnVlO1xuICBwcml2YXRlIGFmdGVyTW92ZVN0YXRlOiBNb2NoaVN0YXRlID0gJ2lkbGUnO1xuICBwcml2YXRlIHNuaWZmRm9jdXNYID0gMDtcblxuICAvLyBJZGxlIHRpbWVyc1xuICBwcml2YXRlIHBhdHJvbENvb2xkb3duTXMgPSA5MDA7XG4gIHByaXZhdGUgd2FnVGltZXJNcyA9IDYwMDtcbiAgcHJpdmF0ZSBkdXN0Q29vbGRvd25NcyA9IDA7XG4gIHByaXZhdGUgc2xlZXB5Q29vbGRvd25NcyA9IDA7XG5cbiAgLy8gWm9vbWllcyB3YXlwb2ludHNcbiAgcHJpdmF0ZSB6b29taWVXYXlwb2ludHM6IEFycmF5PHsgeDogbnVtYmVyOyB5OiBudW1iZXIgfT4gPSBbXTtcbiAgcHJpdmF0ZSB6b29taWVJbmRleCA9IDA7XG5cbiAgLy8gRW1vdGlvbiBmbGFnc1xuICBwcml2YXRlIGlzRGVjb3lSZWFjdGlvbiA9IGZhbHNlO1xuICBwcml2YXRlIGlzQmlnSGFwcHkgPSBmYWxzZTtcblxuICBjb25zdHJ1Y3RvcihzY2VuZTogUGhhc2VyLlNjZW5lLCBvblBldD86ICgpID0+IHZvaWQpIHtcbiAgICB0aGlzLnNjZW5lID0gc2NlbmU7XG4gICAgdGhpcy5vblBldENhbGxiYWNrID0gb25QZXQ7XG5cbiAgICB0aGlzLnNoYWRvdyA9IHNjZW5lLmFkZC5lbGxpcHNlKDAsIDAsIDkwLCAyNiwgMHgzYzJhMWUsIDAuMjIpLnNldERlcHRoKDM5KTtcbiAgICB0aGlzLnNwcml0ZSA9IHNjZW5lLmFkZC5zcHJpdGUoMCwgMCwgJ3NoaWhfdHp1JywgMCkuc2V0T3JpZ2luKDAuNSwgMC44Nikuc2V0RGVwdGgoNDIpO1xuXG4gICAgLy8gTGV0IHBsYXllcnMgcGV0IE1vY2hpIGRpcmVjdGx5IGZvciBqb3lmdWwgZW1vdGlvbmFsIGZlZWRiYWNrIVxuICAgIHRoaXMuc3ByaXRlLnNldEludGVyYWN0aXZlKHsgdXNlSGFuZEN1cnNvcjogdHJ1ZSB9KTtcbiAgICB0aGlzLnNwcml0ZS5vbigncG9pbnRlcmRvd24nLCAoX3B0cjogUGhhc2VyLklucHV0LlBvaW50ZXIsIF9seDogbnVtYmVyLCBfbHk6IG51bWJlciwgZXY6IFBoYXNlci5UeXBlcy5JbnB1dC5FdmVudERhdGEpID0+IHtcbiAgICAgIGV2LnN0b3BQcm9wYWdhdGlvbigpO1xuICAgICAgdGhpcy5yZWFjdFBldHRlZCgpO1xuICAgICAgdGhpcy5vblBldENhbGxiYWNrPy4oKTtcbiAgICB9KTtcbiAgfVxuXG4gIHB1YmxpYyBnZXRQb3NpdGlvbigpOiB7IHg6IG51bWJlcjsgeTogbnVtYmVyIH0ge1xuICAgIHJldHVybiB7IHg6IE1hdGgucm91bmQodGhpcy54KSwgeTogTWF0aC5yb3VuZCh0aGlzLmdyb3VuZFkgLSB0aGlzLmhvcE9mZnNldFkpIH07XG4gIH1cblxuICBwdWJsaWMgc2V0TGF5b3V0KFxuICAgIHZpZXdwb3J0VzogbnVtYmVyLFxuICAgIHZpZXdwb3J0SDogbnVtYmVyLFxuICAgIGhvbWVYOiBudW1iZXIsXG4gICAgaG9tZVk6IG51bWJlcixcbiAgICBiYXNlU2NhbGU6IG51bWJlcixcbiAgICBib2FyZEJvdW5kczogQm9hcmRCb3VuZHMgfCBudWxsLFxuICAgIGlzVGl0bGVNb2RlOiBib29sZWFuLFxuICApOiB2b2lkIHtcbiAgICBjb25zdCBmaXJzdFBsYWNlID0gdGhpcy50b3RhbFRpbWVNcyA9PT0gMDtcbiAgICB0aGlzLnZpZXdwb3J0VyA9IHZpZXdwb3J0VztcbiAgICB0aGlzLnZpZXdwb3J0SCA9IHZpZXdwb3J0SDtcbiAgICB0aGlzLmhvbWVYID0gaG9tZVg7XG4gICAgdGhpcy5ob21lWSA9IGhvbWVZO1xuICAgIHRoaXMuYmFzZVNjYWxlID0gYmFzZVNjYWxlO1xuICAgIHRoaXMuYm9hcmRCb3VuZHMgPSBib2FyZEJvdW5kcztcbiAgICB0aGlzLmlzVGl0bGVNb2RlID0gaXNUaXRsZU1vZGU7XG5cbiAgICBpZiAoZmlyc3RQbGFjZSB8fCB0aGlzLnN0YXRlID09PSAnbmFwJykge1xuICAgICAgdGhpcy54ID0gaG9tZVg7XG4gICAgICB0aGlzLmdyb3VuZFkgPSBob21lWTtcbiAgICAgIHRoaXMudGFyZ2V0WCA9IGhvbWVYO1xuICAgICAgdGhpcy50YXJnZXRZID0gaG9tZVk7XG4gICAgfSBlbHNlIHtcbiAgICAgIC8vIEtlZXAgTW9jaGkgc21vb3RobHkgd2l0aGluIHRoZSBuZXcgdmlld3BvcnQgYm91bmRzXG4gICAgICBjb25zdCBtYXJnaW5YID0gTWF0aC5tYXgoNDYsIDEzMCAqIGJhc2VTY2FsZSk7XG4gICAgICBjb25zdCBtYXJnaW5Ub3AgPSAxMDA7XG4gICAgICBjb25zdCBtYXJnaW5Cb3QgPSAyODtcbiAgICAgIHRoaXMueCA9IFBoYXNlci5NYXRoLkNsYW1wKHRoaXMueCwgbWFyZ2luWCwgTWF0aC5tYXgobWFyZ2luWCwgdmlld3BvcnRXIC0gbWFyZ2luWCkpO1xuICAgICAgdGhpcy5ncm91bmRZID0gUGhhc2VyLk1hdGguQ2xhbXAodGhpcy5ncm91bmRZLCBtYXJnaW5Ub3AsIE1hdGgubWF4KG1hcmdpblRvcCwgdmlld3BvcnRIIC0gbWFyZ2luQm90KSk7XG4gICAgfVxuXG4gICAgdGhpcy5hcHBseVZpc3VhbHMoMSwgMSwgMCk7XG4gIH1cblxuICBwdWJsaWMgcmVzZXRGb3JSb3VuZCgpOiB2b2lkIHtcbiAgICB0aGlzLnN0YXRlID0gJ2lkbGUnO1xuICAgIHRoaXMuc3RhdGVUaW1lTXMgPSAwO1xuICAgIHRoaXMuaG9wT2Zmc2V0WSA9IDA7XG4gICAgdGhpcy5wYXRyb2xDb29sZG93bk1zID0gMTUwMDtcbiAgICB0aGlzLmZhY2luZ1JpZ2h0ID0gdGhpcy5ib2FyZEJvdW5kcyA/IHRoaXMueCA8IHRoaXMuYm9hcmRCb3VuZHMueCArIHRoaXMuYm9hcmRCb3VuZHMud2lkdGggLyAyIDogdHJ1ZTtcbiAgICAvLyBHZW50bHkgdHJvdCB0byBob21lIGlmIGZhciBhd2F5IGZyb20gYm9hcmRcbiAgICBjb25zdCBkaXN0ID0gUGhhc2VyLk1hdGguRGlzdGFuY2UuQmV0d2Vlbih0aGlzLngsIHRoaXMuZ3JvdW5kWSwgdGhpcy5ob21lWCwgdGhpcy5ob21lWSk7XG4gICAgaWYgKGRpc3QgPiA2MCkge1xuICAgICAgdGhpcy5iZWdpbk1vdmUodGhpcy5ob21lWCwgdGhpcy5ob21lWSwgJ2lkbGUnLCA0MjApO1xuICAgIH1cbiAgfVxuXG4gIC8qKlxuICAgKiBXaGVuIHRoZSBwbGF5ZXIgdGFwcyBhIHRpbGUsIE1vY2hpIGVhZ2VybHkgdHJvdHMvaG9wcyByaWdodCB1cCBiZXNpZGUgaXQgYW5kIHNuaWZmcyFcbiAgICovXG4gIHB1YmxpYyBvblRpbGVUYXBwZWQodGlsZVg6IG51bWJlciwgdGlsZVk6IG51bWJlciwgdGlsZVNpemU6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IHNwb3QgPSB0aGlzLnBpY2tTdGFuZE9mZlNwb3QodGlsZVgsIHRpbGVZLCB0aWxlU2l6ZSk7XG4gICAgdGhpcy5zbmlmZkZvY3VzWCA9IHRpbGVYO1xuICAgIHRoaXMuYmVnaW5Nb3ZlKHNwb3QueCwgc3BvdC55LCAnc25pZmZpbmcnLCAzNjApO1xuICAgIHRoaXMuc3RhdGUgPSAndHJvdF90b190aWxlJztcbiAgICB0aGlzLnNwYXduUGF3RHVzdCh0aGlzLngsIHRoaXMuZ3JvdW5kWSk7XG4gIH1cblxuICAvKipcbiAgICogTWF0Y2gsIHRyYWlsIHN0ZXAsIGdvbGRlbiB0cmVhdCwgb3IgcGV0dGluZyFcbiAgICovXG4gIHB1YmxpYyByZWFjdEhhcHB5KGlzQmlnID0gZmFsc2UpOiB2b2lkIHtcbiAgICB0aGlzLnN0YXRlID0gJ2hhcHB5JztcbiAgICB0aGlzLnN0YXRlVGltZU1zID0gMDtcbiAgICB0aGlzLnN0YXRlRHVyYXRpb25NcyA9IGlzQmlnID8gMTE1MCA6IDgyMDtcbiAgICB0aGlzLmlzQmlnSGFwcHkgPSBpc0JpZztcbiAgICB0aGlzLnBhdHJvbENvb2xkb3duTXMgPSAzNDAwO1xuICAgIHRoaXMuc3Bhd25FbW90aW9uQnVyc3QoJ2hhcHB5JywgaXNCaWcgPyA2IDogNCk7XG4gIH1cblxuICAvKipcbiAgICogRGlyZWN0IGNsaWNrL3RhcCBvbiBNb2NoaSFcbiAgICovXG4gIHB1YmxpYyByZWFjdFBldHRlZCgpOiB2b2lkIHtcbiAgICBpZiAodGhpcy5zdGF0ZSA9PT0gJ3pvb21pZXMnKSByZXR1cm47XG4gICAgdGhpcy5zdGF0ZSA9ICdoYXBweSc7XG4gICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgdGhpcy5zdGF0ZUR1cmF0aW9uTXMgPSA5MDA7XG4gICAgdGhpcy5pc0JpZ0hhcHB5ID0gdHJ1ZTtcbiAgICB0aGlzLnBhdHJvbENvb2xkb3duTXMgPSAzMDAwO1xuICAgIHRoaXMuc3Bhd25FbW90aW9uQnVyc3QoJ3BldCcsIDUpO1xuICB9XG5cbiAgLyoqXG4gICAqIE1pc21hdGNoIG9yIERlY295IFNvY2sgc25lZXplIVxuICAgKi9cbiAgcHVibGljIHJlYWN0Q29uZnVzZWQoaXNEZWNveTogYm9vbGVhbik6IHZvaWQge1xuICAgIHRoaXMuc3RhdGUgPSAnY29uZnVzZWQnO1xuICAgIHRoaXMuc3RhdGVUaW1lTXMgPSAwO1xuICAgIHRoaXMuc3RhdGVEdXJhdGlvbk1zID0gaXNEZWNveSA/IDk1MCA6IDc4MDtcbiAgICB0aGlzLmlzRGVjb3lSZWFjdGlvbiA9IGlzRGVjb3k7XG4gICAgdGhpcy5wYXRyb2xDb29sZG93bk1zID0gMzIwMDtcblxuICAgIGlmIChpc0RlY295KSB7XG4gICAgICAvLyBMaXR0bGUgY29tZWRpYyByZWNvaWwgaG9wIGJhY2t3YXJkcyBvbiBzbmVlemUhXG4gICAgICBjb25zdCByZWNvaWxEaXIgPSB0aGlzLmZhY2luZ1JpZ2h0ID8gLTEgOiAxO1xuICAgICAgY29uc3QgbWFyZ2luWCA9IE1hdGgubWF4KDQ2LCAxMjAgKiB0aGlzLmJhc2VTY2FsZSk7XG4gICAgICB0aGlzLnggPSBQaGFzZXIuTWF0aC5DbGFtcCh0aGlzLnggKyByZWNvaWxEaXIgKiAxOCwgbWFyZ2luWCwgdGhpcy52aWV3cG9ydFcgLSBtYXJnaW5YKTtcbiAgICAgIHRoaXMuc3Bhd25FbW90aW9uQnVyc3QoJ2RlY295JywgNCk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuc3Bhd25FbW90aW9uQnVyc3QoJ21pc3MnLCAyKTtcbiAgICB9XG4gIH1cblxuICAvKipcbiAgICogQnJhdmUgYmFyayB3aXRoIHB1ZmYtdXAgYm91bmNlICYgd2F0ZXJjb2xvciBzb3VuZC13YXZlIHJpbmdzIVxuICAgKi9cbiAgcHVibGljIHJlYWN0QmFyayh0cmFwWD86IG51bWJlciwgdHJhcFk/OiBudW1iZXIpOiB2b2lkIHtcbiAgICBpZiAodHJhcFggIT09IHVuZGVmaW5lZCAmJiB0cmFwWSAhPT0gdW5kZWZpbmVkKSB7XG4gICAgICB0aGlzLmZhY2luZ1JpZ2h0ID0gdHJhcFggPj0gdGhpcy54O1xuICAgICAgLy8gTHVuZ2UgYnJhdmVseSBhIHNob3J0IGhvcCB0b3dhcmQgdGhlIHN3b29waW5nIHZpc2l0b3JcbiAgICAgIGNvbnN0IGR4ID0gdHJhcFggLSB0aGlzLng7XG4gICAgICBjb25zdCBkeSA9IHRyYXBZIC0gdGhpcy5ncm91bmRZO1xuICAgICAgY29uc3QgZGlzdCA9IE1hdGguaHlwb3QoZHgsIGR5KSB8fCAxO1xuICAgICAgY29uc3QgbHVuZ2UgPSBNYXRoLm1pbig1NCwgZGlzdCAqIDAuMyk7XG4gICAgICBjb25zdCBtYXJnaW5YID0gTWF0aC5tYXgoNDYsIDEyMCAqIHRoaXMuYmFzZVNjYWxlKTtcbiAgICAgIHRoaXMueCA9IFBoYXNlci5NYXRoLkNsYW1wKHRoaXMueCArIChkeCAvIGRpc3QpICogbHVuZ2UsIG1hcmdpblgsIHRoaXMudmlld3BvcnRXIC0gbWFyZ2luWCk7XG4gICAgICB0aGlzLmdyb3VuZFkgPSBQaGFzZXIuTWF0aC5DbGFtcCh0aGlzLmdyb3VuZFkgKyAoZHkgLyBkaXN0KSAqIGx1bmdlICogMC42LCAxMTAsIHRoaXMudmlld3BvcnRIIC0gMzYpO1xuICAgIH1cblxuICAgIHRoaXMuc3RhdGUgPSAnYmFya2luZyc7XG4gICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgdGhpcy5zdGF0ZUR1cmF0aW9uTXMgPSA3MDA7XG4gICAgdGhpcy5wYXRyb2xDb29sZG93bk1zID0gMzIwMDtcblxuICAgIC8vIEV4cGFuZGluZyB3YXRlcmNvbG9yIGJhcmsgc291bmQtd2F2ZSByaW5ncyBmcm9tIE1vY2hpJ3Mgc25vdXRcbiAgICBjb25zdCBzbm91dFggPSB0aGlzLnggKyAodGhpcy5mYWNpbmdSaWdodCA/IDI2IDogLTI2KSAqICh0aGlzLmJhc2VTY2FsZSAvIDAuMzQpO1xuICAgIGNvbnN0IHNub3V0WSA9IHRoaXMuZ3JvdW5kWSAtIDQ2ICogKHRoaXMuYmFzZVNjYWxlIC8gMC4zNCk7XG4gICAgZm9yIChsZXQgaSA9IDA7IGkgPCAyOyBpKyspIHtcbiAgICAgIGNvbnN0IHJpbmcgPSB0aGlzLnNjZW5lLmFkZC5jaXJjbGUoc25vdXRYLCBzbm91dFksIDIwLCAweGQ4OWIyZCwgMCkuc2V0RGVwdGgoNDUpO1xuICAgICAgcmluZy5zZXRTdHJva2VTdHlsZSg0LCAweGM4NjQ0NiwgMC44NSk7XG4gICAgICB0aGlzLnNjZW5lLnR3ZWVucy5hZGQoe1xuICAgICAgICB0YXJnZXRzOiByaW5nLFxuICAgICAgICByYWRpdXM6IDE2NSArIGkgKiA1MixcbiAgICAgICAgYWxwaGE6IDAsXG4gICAgICAgIGRlbGF5OiBpICogOTAsXG4gICAgICAgIGR1cmF0aW9uOiA0NTAsXG4gICAgICAgIGVhc2U6ICdDdWJpYy5lYXNlT3V0JyxcbiAgICAgICAgb25Db21wbGV0ZTogKCkgPT4gcmluZy5kZXN0cm95KCksXG4gICAgICB9KTtcbiAgICB9XG5cbiAgICAvLyBCcmF2ZSBleGNsYW1hdGlvbiBtYXJrIGFib3ZlIGhlYWRcbiAgICB0aGlzLnNwYXduRW1vdGlvbkljb24oJyEnLCAnI2M4NjQ0NicsIC0xMCk7XG4gIH1cblxuICAvKipcbiAgICogSm95ZnVsIHZpY3Rvcnkgem9vbWllcyBhcm91bmQgdGhlIHBlcmltZXRlciBvZiB0aGUgYm9hcmQhXG4gICAqL1xuICBwdWJsaWMgcmVhY3RWaWN0b3J5Wm9vbWllcygpOiB2b2lkIHtcbiAgICB0aGlzLnpvb21pZVdheXBvaW50cyA9IHRoaXMuYnVpbGRQZXJpbWV0ZXJXYXlwb2ludHModHJ1ZSk7XG4gICAgaWYgKHRoaXMuem9vbWllV2F5cG9pbnRzLmxlbmd0aCA8IDIpIHtcbiAgICAgIHRoaXMucmVhY3RIYXBweSh0cnVlKTtcbiAgICAgIHJldHVybjtcbiAgICB9XG4gICAgdGhpcy56b29taWVJbmRleCA9IDA7XG4gICAgdGhpcy5zdGF0ZSA9ICd6b29taWVzJztcbiAgICB0aGlzLnN0YXRlVGltZU1zID0gMDtcbiAgICB0aGlzLnN0YXRlRHVyYXRpb25NcyA9IDQyMDA7XG4gICAgY29uc3QgZmlyc3QgPSB0aGlzLnpvb21pZVdheXBvaW50c1swXTtcbiAgICB0aGlzLnN0YXJ0WCA9IHRoaXMueDtcbiAgICB0aGlzLnN0YXJ0WSA9IHRoaXMuZ3JvdW5kWTtcbiAgICB0aGlzLnRhcmdldFggPSBmaXJzdC54O1xuICAgIHRoaXMudGFyZ2V0WSA9IGZpcnN0Lnk7XG4gICAgdGhpcy5tb3ZlRWxhcHNlZE1zID0gMDtcbiAgICB0aGlzLm1vdmVEdXJhdGlvbk1zID0gMzgwO1xuICAgIHRoaXMuZmFjaW5nUmlnaHQgPSB0aGlzLnRhcmdldFggPj0gdGhpcy54O1xuICAgIHRoaXMuc3Bhd25FbW90aW9uQnVyc3QoJ2hhcHB5JywgNik7XG4gIH1cblxuICAvKipcbiAgICogQ296eSBzbGVlcHkgbmFwIG9uIGdhbWUgb3Zlci5cbiAgICovXG4gIHB1YmxpYyByZWFjdFNsZWVweSgpOiB2b2lkIHtcbiAgICB0aGlzLnN0YXRlID0gJ25hcCc7XG4gICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICB0aGlzLnNsZWVweUNvb2xkb3duTXMgPSA0MDA7XG4gIH1cblxuICBwdWJsaWMgdXBkYXRlKGR0TXM6IG51bWJlcik6IHZvaWQge1xuICAgIHRoaXMudG90YWxUaW1lTXMgKz0gZHRNcztcbiAgICB0aGlzLnN0YXRlVGltZU1zICs9IGR0TXM7XG5cbiAgICBpZiAodGhpcy5kdXN0Q29vbGRvd25NcyA+IDApIHRoaXMuZHVzdENvb2xkb3duTXMgLT0gZHRNcztcblxuICAgIGxldCBzY2FsZVhNdWx0ID0gMTtcbiAgICBsZXQgc2NhbGVZTXVsdCA9IDE7XG4gICAgbGV0IGFuZ2xlRGVnID0gMDtcblxuICAgIHN3aXRjaCAodGhpcy5zdGF0ZSkge1xuICAgICAgY2FzZSAnaWRsZSc6IHtcbiAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICAgICAgLy8gR2VudGxlIGJyZWF0aGluZyArIGNvenkgYm9iXG4gICAgICAgIGNvbnN0IGJyZWF0aCA9IE1hdGguc2luKHRoaXMudG90YWxUaW1lTXMgKiAwLjAwMzYpO1xuICAgICAgICBzY2FsZVlNdWx0ID0gMSArIGJyZWF0aCAqIDAuMDMyO1xuICAgICAgICBzY2FsZVhNdWx0ID0gMSAtIGJyZWF0aCAqIDAuMDE4O1xuXG4gICAgICAgIC8vIFBlcmlvZGljIHBsYXlmdWwgaGVhZC10aWx0ICYgdGFpbC13YWcgd2lnZ2xlXG4gICAgICAgIGNvbnN0IHRpbHRDeWNsZSA9IE1hdGguc2luKHRoaXMudG90YWxUaW1lTXMgKiAwLjAwMTcpO1xuICAgICAgICBpZiAoTWF0aC5hYnModGlsdEN5Y2xlKSA+IDAuNzIpIHtcbiAgICAgICAgICBhbmdsZURlZyA9IE1hdGguc2lnbih0aWx0Q3ljbGUpICogKE1hdGguYWJzKHRpbHRDeWNsZSkgLSAwLjcyKSAqIDI0O1xuICAgICAgICB9XG4gICAgICAgIC8vIFN1YnRsZSBoYXBweSB0YWlsLXdhZyBzd2F5XG4gICAgICAgIHRoaXMud2FnVGltZXJNcyArPSBkdE1zO1xuICAgICAgICBpZiAodGhpcy53YWdUaW1lck1zID4gMTgwMCkge1xuICAgICAgICAgIGNvbnN0IHdhZ1BoYXNlID0gKHRoaXMud2FnVGltZXJNcyAtIDE4MDApICogMC4wMjg7XG4gICAgICAgICAgaWYgKHdhZ1BoYXNlIDwgTWF0aC5QSSAqIDQpIHtcbiAgICAgICAgICAgIGFuZ2xlRGVnICs9IE1hdGguc2luKHdhZ1BoYXNlKSAqIDQuNTtcbiAgICAgICAgICAgIHNjYWxlWE11bHQgKz0gTWF0aC5zaW4od2FnUGhhc2UgKiAyKSAqIDAuMDI1O1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICB0aGlzLndhZ1RpbWVyTXMgPSAwO1xuICAgICAgICAgIH1cbiAgICAgICAgfVxuXG4gICAgICAgIC8vIEZyYW1lIDAgKGN1dGUgZnJvbnQgc2l0KSB3aXRoIG9jY2FzaW9uYWwgY3VyaW91cyBzbmlmZiBnbGFuY2VcbiAgICAgICAgdGhpcy5zcHJpdGUuc2V0RnJhbWUoMCk7XG5cbiAgICAgICAgLy8gQXV0b25vbW91cyBwYXRyb2wgYXJvdW5kIHRoZSBlZGdlcyBvZiB0aGUgZ2FyZGVuIC8gYm9hcmQhXG4gICAgICAgIHRoaXMucGF0cm9sQ29vbGRvd25NcyAtPSBkdE1zO1xuICAgICAgICBpZiAodGhpcy5wYXRyb2xDb29sZG93bk1zIDw9IDApIHtcbiAgICAgICAgICB0aGlzLnN0YXJ0UmFuZG9tUGF0cm9sKCk7XG4gICAgICAgIH1cbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG5cbiAgICAgIGNhc2UgJ3BhdHJvbCc6XG4gICAgICBjYXNlICd0cm90X3RvX3RpbGUnOiB7XG4gICAgICAgIHRoaXMubW92ZUVsYXBzZWRNcyArPSBkdE1zO1xuICAgICAgICBjb25zdCB0ID0gTWF0aC5taW4oMSwgdGhpcy5tb3ZlRWxhcHNlZE1zIC8gTWF0aC5tYXgoMSwgdGhpcy5tb3ZlRHVyYXRpb25NcykpO1xuICAgICAgICBjb25zdCBlYXNlZCA9IFBoYXNlci5NYXRoLkVhc2luZy5TaW5lLkluT3V0KHQpO1xuXG4gICAgICAgIHRoaXMueCA9IFBoYXNlci5NYXRoLkxpbmVhcih0aGlzLnN0YXJ0WCwgdGhpcy50YXJnZXRYLCBlYXNlZCk7XG4gICAgICAgIHRoaXMuZ3JvdW5kWSA9IFBoYXNlci5NYXRoLkxpbmVhcih0aGlzLnN0YXJ0WSwgdGhpcy50YXJnZXRZLCBlYXNlZCk7XG5cbiAgICAgICAgLy8gQm91bmN5IHRyb3R0aW5nIGdhaXQhXG4gICAgICAgIGNvbnN0IHN0ZXBzID0gdGhpcy5zdGF0ZSA9PT0gJ3Ryb3RfdG9fdGlsZScgPyAzIDogTWF0aC5tYXgoMiwgTWF0aC5yb3VuZCh0aGlzLm1vdmVEdXJhdGlvbk1zIC8gMjQwKSk7XG4gICAgICAgIGNvbnN0IGdhaXRQaGFzZSA9IHQgKiBzdGVwcyAqIE1hdGguUEk7XG4gICAgICAgIHRoaXMuaG9wT2Zmc2V0WSA9IE1hdGguYWJzKE1hdGguc2luKGdhaXRQaGFzZSkpICogKHRoaXMuc3RhdGUgPT09ICd0cm90X3RvX3RpbGUnID8gMTYgOiAxMik7XG4gICAgICAgIGNvbnN0IGZyYW1lVG9nZ2xlID0gTWF0aC5mbG9vcih0ICogc3RlcHMgKiAyKSAlIDIgPT09IDA7XG4gICAgICAgIHRoaXMuc3ByaXRlLnNldEZyYW1lKGZyYW1lVG9nZ2xlID8gMiA6IDMpO1xuXG4gICAgICAgIC8vIFNxdWFzaCAmIHN0cmV0Y2ggd2l0aCBlYWNoIHRyb3QgYm91bmNlXG4gICAgICAgIGNvbnN0IGJvdW5jZVN0cmV0Y2ggPSBNYXRoLmFicyhNYXRoLnNpbihnYWl0UGhhc2UpKTtcbiAgICAgICAgc2NhbGVZTXVsdCA9IDAuOTUgKyBib3VuY2VTdHJldGNoICogMC4xO1xuICAgICAgICBzY2FsZVhNdWx0ID0gMS4wNSAtIGJvdW5jZVN0cmV0Y2ggKiAwLjA3O1xuICAgICAgICBhbmdsZURlZyA9ICh0aGlzLmZhY2luZ1JpZ2h0ID8gMSA6IC0xKSAqIE1hdGguc2luKGdhaXRQaGFzZSkgKiA0O1xuXG4gICAgICAgIC8vIEN1dGUgcGF3IGR1c3QgcHVmZnMgd2hpbGUgdHJvdHRpbmdcbiAgICAgICAgaWYgKHRoaXMuZHVzdENvb2xkb3duTXMgPD0gMCAmJiB0IDwgMC45KSB7XG4gICAgICAgICAgdGhpcy5zcGF3blBhd0R1c3QodGhpcy54LCB0aGlzLmdyb3VuZFkpO1xuICAgICAgICAgIHRoaXMuZHVzdENvb2xkb3duTXMgPSB0aGlzLnN0YXRlID09PSAndHJvdF90b190aWxlJyA/IDExMCA6IDE3MDtcbiAgICAgICAgfVxuXG4gICAgICAgIGlmICh0ID49IDEpIHtcbiAgICAgICAgICB0aGlzLmhvcE9mZnNldFkgPSAwO1xuICAgICAgICAgIGlmICh0aGlzLmFmdGVyTW92ZVN0YXRlID09PSAnc25pZmZpbmcnKSB7XG4gICAgICAgICAgICB0aGlzLnN0YXRlID0gJ3NuaWZmaW5nJztcbiAgICAgICAgICAgIHRoaXMuc3RhdGVUaW1lTXMgPSAwO1xuICAgICAgICAgICAgdGhpcy5zdGF0ZUR1cmF0aW9uTXMgPSA2ODA7XG4gICAgICAgICAgICB0aGlzLmZhY2luZ1JpZ2h0ID0gdGhpcy5zbmlmZkZvY3VzWCA+PSB0aGlzLng7XG4gICAgICAgICAgICB0aGlzLnNwYXduU2NlbnRQdWZmcygpO1xuICAgICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgICB0aGlzLnN0YXRlID0gJ2lkbGUnO1xuICAgICAgICAgICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgICAgICAgICB0aGlzLnBhdHJvbENvb2xkb3duTXMgPSB0aGlzLmlzVGl0bGVNb2RlXG4gICAgICAgICAgICAgID8gMjIwMCArIE1hdGgucmFuZG9tKCkgKiAxODAwXG4gICAgICAgICAgICAgIDogMzIwMCArIE1hdGgucmFuZG9tKCkgKiAyMjAwO1xuICAgICAgICAgICAgLy8gRmFjZSBpbndhcmQgdG93YXJkIHRoZSBib2FyZCBvciBjZW50ZXIgYWZ0ZXIgcGF0cm9sbGluZ1xuICAgICAgICAgICAgY29uc3QgY2VudGVyWCA9IHRoaXMuYm9hcmRCb3VuZHNcbiAgICAgICAgICAgICAgPyB0aGlzLmJvYXJkQm91bmRzLnggKyB0aGlzLmJvYXJkQm91bmRzLndpZHRoIC8gMlxuICAgICAgICAgICAgICA6IHRoaXMudmlld3BvcnRXIC8gMjtcbiAgICAgICAgICAgIHRoaXMuZmFjaW5nUmlnaHQgPSBjZW50ZXJYID49IHRoaXMueDtcbiAgICAgICAgICB9XG4gICAgICAgIH1cbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG5cbiAgICAgIGNhc2UgJ3NuaWZmaW5nJzoge1xuICAgICAgICB0aGlzLnNwcml0ZS5zZXRGcmFtZSgxKTtcbiAgICAgICAgLy8gRXhjaXRlZCBkb3VibGUtc25pZmYgbm9zZSB3aWdnbGUhXG4gICAgICAgIGNvbnN0IHNuaWZmT3NjID0gTWF0aC5zaW4odGhpcy5zdGF0ZVRpbWVNcyAqIDAuMDMyKTtcbiAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gTWF0aC5tYXgoMCwgc25pZmZPc2MgKiA0KTtcbiAgICAgICAgc2NhbGVYTXVsdCA9IDEgKyBzbmlmZk9zYyAqIDAuMDU7XG4gICAgICAgIHNjYWxlWU11bHQgPSAxIC0gc25pZmZPc2MgKiAwLjA0O1xuICAgICAgICBhbmdsZURlZyA9ICh0aGlzLmZhY2luZ1JpZ2h0ID8gMSA6IC0xKSAqICgzICsgc25pZmZPc2MgKiA0KTtcblxuICAgICAgICBpZiAodGhpcy5zdGF0ZVRpbWVNcyA+PSB0aGlzLnN0YXRlRHVyYXRpb25Ncykge1xuICAgICAgICAgIHRoaXMuc3RhdGUgPSAnaWRsZSc7XG4gICAgICAgICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICAgICAgICB0aGlzLnBhdHJvbENvb2xkb3duTXMgPSAzNDAwICsgTWF0aC5yYW5kb20oKSAqIDE4MDA7XG4gICAgICAgIH1cbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG5cbiAgICAgIGNhc2UgJ2hhcHB5Jzoge1xuICAgICAgICBjb25zdCBwID0gTWF0aC5taW4oMSwgdGhpcy5zdGF0ZVRpbWVNcyAvIE1hdGgubWF4KDEsIHRoaXMuc3RhdGVEdXJhdGlvbk1zKSk7XG4gICAgICAgIGNvbnN0IGhvcHMgPSB0aGlzLmlzQmlnSGFwcHkgPyAzIDogMjtcbiAgICAgICAgY29uc3QgYXJjID0gTWF0aC5hYnMoTWF0aC5zaW4ocCAqIGhvcHMgKiBNYXRoLlBJKSk7XG4gICAgICAgIHRoaXMuaG9wT2Zmc2V0WSA9IGFyYyAqICh0aGlzLmlzQmlnSGFwcHkgPyAzMCA6IDIyKTtcbiAgICAgICAgdGhpcy5zcHJpdGUuc2V0RnJhbWUoYXJjID4gMC4zNSA/IDMgOiAyKTtcblxuICAgICAgICAvLyBKb3lmdWwgc3Bpbi1mbGlwIG9uIGJpZyBjZWxlYnJhdGlvbiBvciBnZW50bGUgd2FnIHdvYmJsZVxuICAgICAgICBpZiAodGhpcy5pc0JpZ0hhcHB5ICYmIHAgPiAwLjI1ICYmIHAgPCAwLjcyKSB7XG4gICAgICAgICAgc2NhbGVYTXVsdCA9IE1hdGguY29zKChwIC0gMC4yNSkgLyAwLjQ3ICogTWF0aC5QSSAqIDIpO1xuICAgICAgICAgIGlmIChNYXRoLmFicyhzY2FsZVhNdWx0KSA8IDAuMTgpIHNjYWxlWE11bHQgPSBNYXRoLnNpZ24oc2NhbGVYTXVsdCB8fCAxKSAqIDAuMTg7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgc2NhbGVYTXVsdCA9IDEgLSBhcmMgKiAwLjA2O1xuICAgICAgICB9XG4gICAgICAgIHNjYWxlWU11bHQgPSAwLjk0ICsgYXJjICogMC4xNDtcbiAgICAgICAgYW5nbGVEZWcgPSBNYXRoLnNpbihwICogaG9wcyAqIE1hdGguUEkgKiAyKSAqIDg7XG5cbiAgICAgICAgaWYgKHAgPj0gMSkge1xuICAgICAgICAgIHRoaXMuc3RhdGUgPSAnaWRsZSc7XG4gICAgICAgICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICAgICAgfVxuICAgICAgICBicmVhaztcbiAgICAgIH1cblxuICAgICAgY2FzZSAnY29uZnVzZWQnOiB7XG4gICAgICAgIGNvbnN0IHAgPSBNYXRoLm1pbigxLCB0aGlzLnN0YXRlVGltZU1zIC8gTWF0aC5tYXgoMSwgdGhpcy5zdGF0ZUR1cmF0aW9uTXMpKTtcbiAgICAgICAgdGhpcy5zcHJpdGUuc2V0RnJhbWUodGhpcy5pc0RlY295UmVhY3Rpb24gJiYgcCA8IDAuMzUgPyAxIDogMCk7XG5cbiAgICAgICAgaWYgKHRoaXMuaXNEZWNveVJlYWN0aW9uKSB7XG4gICAgICAgICAgLy8gU25lZXplIHNoaXZlciFcbiAgICAgICAgICBjb25zdCBzaGl2ZXIgPSBNYXRoLnNpbihwICogTWF0aC5QSSAqIDEwKSAqICgxIC0gcCk7XG4gICAgICAgICAgYW5nbGVEZWcgPSBzaGl2ZXIgKiAxNDtcbiAgICAgICAgICB0aGlzLmhvcE9mZnNldFkgPSBwIDwgMC4yNSA/IE1hdGguc2luKChwIC8gMC4yNSkgKiBNYXRoLlBJKSAqIDE0IDogMDtcbiAgICAgICAgICBzY2FsZVhNdWx0ID0gMSArIE1hdGguYWJzKHNoaXZlcikgKiAwLjA4O1xuICAgICAgICAgIHNjYWxlWU11bHQgPSAxIC0gTWF0aC5hYnMoc2hpdmVyKSAqIDAuMDY7XG4gICAgICAgIH0gZWxzZSB7XG4gICAgICAgICAgLy8gQ3V0ZSBjdXJpb3VzIGhlYWQgdGlsdCArIGdlbnRsZSBzaGFrZVxuICAgICAgICAgIGNvbnN0IHRpbHQgPSBNYXRoLnNpbihwICogTWF0aC5QSSk7XG4gICAgICAgICAgYW5nbGVEZWcgPSAodGhpcy5mYWNpbmdSaWdodCA/IDEgOiAtMSkgKiB0aWx0ICogMTQgKyBNYXRoLnNpbihwICogTWF0aC5QSSAqIDYpICogMyAqICgxIC0gcCk7XG4gICAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICAgICAgICBzY2FsZVlNdWx0ID0gMSAtIHRpbHQgKiAwLjAzO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHAgPj0gMSkge1xuICAgICAgICAgIHRoaXMuc3RhdGUgPSAnaWRsZSc7XG4gICAgICAgICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICAgICAgfVxuICAgICAgICBicmVhaztcbiAgICAgIH1cblxuICAgICAgY2FzZSAnYmFya2luZyc6IHtcbiAgICAgICAgY29uc3QgcCA9IE1hdGgubWluKDEsIHRoaXMuc3RhdGVUaW1lTXMgLyBNYXRoLm1heCgxLCB0aGlzLnN0YXRlRHVyYXRpb25NcykpO1xuICAgICAgICB0aGlzLnNwcml0ZS5zZXRGcmFtZSgyKTtcblxuICAgICAgICAvLyBQdWZmLXVwIGJyYXZlIGJvdW5jZSFcbiAgICAgICAgY29uc3QgcG9wID0gTWF0aC5zaW4oTWF0aC5taW4oMSwgcCAqIDIuMikgKiBNYXRoLlBJKTtcbiAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gcG9wICogMjA7XG4gICAgICAgIHNjYWxlWE11bHQgPSAxICsgcG9wICogMC4xNjtcbiAgICAgICAgc2NhbGVZTXVsdCA9IDEgKyBwb3AgKiAwLjE2O1xuICAgICAgICBhbmdsZURlZyA9ICh0aGlzLmZhY2luZ1JpZ2h0ID8gLTEgOiAxKSAqIHBvcCAqIDc7XG5cbiAgICAgICAgaWYgKHAgPj0gMSkge1xuICAgICAgICAgIHRoaXMuc3RhdGUgPSAnaWRsZSc7XG4gICAgICAgICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICAgICAgfVxuICAgICAgICBicmVhaztcbiAgICAgIH1cblxuICAgICAgY2FzZSAnem9vbWllcyc6IHtcbiAgICAgICAgdGhpcy5tb3ZlRWxhcHNlZE1zICs9IGR0TXM7XG4gICAgICAgIGNvbnN0IHNlZ1QgPSBNYXRoLm1pbigxLCB0aGlzLm1vdmVFbGFwc2VkTXMgLyBNYXRoLm1heCgxLCB0aGlzLm1vdmVEdXJhdGlvbk1zKSk7XG4gICAgICAgIGNvbnN0IGVhc2VkID0gUGhhc2VyLk1hdGguRWFzaW5nLlNpbmUuSW5PdXQoc2VnVCk7XG5cbiAgICAgICAgdGhpcy54ID0gUGhhc2VyLk1hdGguTGluZWFyKHRoaXMuc3RhcnRYLCB0aGlzLnRhcmdldFgsIGVhc2VkKTtcbiAgICAgICAgdGhpcy5ncm91bmRZID0gUGhhc2VyLk1hdGguTGluZWFyKHRoaXMuc3RhcnRZLCB0aGlzLnRhcmdldFksIGVhc2VkKTtcblxuICAgICAgICBjb25zdCBib3VuY2UgPSBNYXRoLmFicyhNYXRoLnNpbihzZWdUICogTWF0aC5QSSAqIDIpKTtcbiAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gYm91bmNlICogMjI7XG4gICAgICAgIHRoaXMuc3ByaXRlLnNldEZyYW1lKGJvdW5jZSA+IDAuNDUgPyAzIDogMik7XG4gICAgICAgIHNjYWxlWU11bHQgPSAwLjk0ICsgYm91bmNlICogMC4xNDtcbiAgICAgICAgc2NhbGVYTXVsdCA9IDEuMDYgLSBib3VuY2UgKiAwLjA4O1xuICAgICAgICBhbmdsZURlZyA9ICh0aGlzLmZhY2luZ1JpZ2h0ID8gMSA6IC0xKSAqIE1hdGguc2luKHNlZ1QgKiBNYXRoLlBJICogMikgKiA5O1xuXG4gICAgICAgIGlmICh0aGlzLmR1c3RDb29sZG93bk1zIDw9IDApIHtcbiAgICAgICAgICB0aGlzLnNwYXduWm9vbWllU3BhcmtsZSh0aGlzLngsIHRoaXMuZ3JvdW5kWSAtIDEyKTtcbiAgICAgICAgICB0aGlzLmR1c3RDb29sZG93bk1zID0gMTMwO1xuICAgICAgICB9XG5cbiAgICAgICAgaWYgKHNlZ1QgPj0gMSkge1xuICAgICAgICAgIHRoaXMuem9vbWllSW5kZXggPSAodGhpcy56b29taWVJbmRleCArIDEpICUgdGhpcy56b29taWVXYXlwb2ludHMubGVuZ3RoO1xuICAgICAgICAgIGNvbnN0IG5leHRQdCA9IHRoaXMuem9vbWllV2F5cG9pbnRzW3RoaXMuem9vbWllSW5kZXhdO1xuICAgICAgICAgIHRoaXMuc3RhcnRYID0gdGhpcy54O1xuICAgICAgICAgIHRoaXMuc3RhcnRZID0gdGhpcy5ncm91bmRZO1xuICAgICAgICAgIHRoaXMudGFyZ2V0WCA9IG5leHRQdC54O1xuICAgICAgICAgIHRoaXMudGFyZ2V0WSA9IG5leHRQdC55O1xuICAgICAgICAgIHRoaXMubW92ZUVsYXBzZWRNcyA9IDA7XG4gICAgICAgICAgY29uc3Qgc2VnRGlzdCA9IFBoYXNlci5NYXRoLkRpc3RhbmNlLkJldHdlZW4odGhpcy5zdGFydFgsIHRoaXMuc3RhcnRZLCB0aGlzLnRhcmdldFgsIHRoaXMudGFyZ2V0WSk7XG4gICAgICAgICAgdGhpcy5tb3ZlRHVyYXRpb25NcyA9IFBoYXNlci5NYXRoLkNsYW1wKHNlZ0Rpc3QgKiAxLjE1LCAyODAsIDU2MCk7XG4gICAgICAgICAgdGhpcy5mYWNpbmdSaWdodCA9IHRoaXMudGFyZ2V0WCA+PSB0aGlzLng7XG4gICAgICAgIH1cblxuICAgICAgICBpZiAodGhpcy5zdGF0ZVRpbWVNcyA+PSB0aGlzLnN0YXRlRHVyYXRpb25Ncykge1xuICAgICAgICAgIHRoaXMuc3RhdGUgPSAnaWRsZSc7XG4gICAgICAgICAgdGhpcy5zdGF0ZVRpbWVNcyA9IDA7XG4gICAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICAgICAgfVxuICAgICAgICBicmVhaztcbiAgICAgIH1cblxuICAgICAgY2FzZSAnbmFwJzoge1xuICAgICAgICB0aGlzLnNwcml0ZS5zZXRGcmFtZSgwKTtcbiAgICAgICAgdGhpcy5ob3BPZmZzZXRZID0gMDtcbiAgICAgICAgY29uc3Qgc2xvd0JyZWF0aCA9IE1hdGguc2luKHRoaXMudG90YWxUaW1lTXMgKiAwLjAwMjIpO1xuICAgICAgICBzY2FsZVlNdWx0ID0gMC45NiArIHNsb3dCcmVhdGggKiAwLjAzO1xuICAgICAgICBzY2FsZVhNdWx0ID0gMS4wNCAtIHNsb3dCcmVhdGggKiAwLjAyO1xuICAgICAgICBhbmdsZURlZyA9IHNsb3dCcmVhdGggKiAyLjU7XG5cbiAgICAgICAgdGhpcy5zbGVlcHlDb29sZG93bk1zIC09IGR0TXM7XG4gICAgICAgIGlmICh0aGlzLnNsZWVweUNvb2xkb3duTXMgPD0gMCkge1xuICAgICAgICAgIHRoaXMuc2xlZXB5Q29vbGRvd25NcyA9IDExNTA7XG4gICAgICAgICAgdGhpcy5zcGF3bkVtb3Rpb25JY29uKE1hdGgucmFuZG9tKCkgPiAwLjUgPyAneicgOiAnWicsICcjNmI1MjQwJywgOCk7XG4gICAgICAgIH1cbiAgICAgICAgYnJlYWs7XG4gICAgICB9XG4gICAgfVxuXG4gICAgdGhpcy5hcHBseVZpc3VhbHMoc2NhbGVYTXVsdCwgc2NhbGVZTXVsdCwgYW5nbGVEZWcpO1xuICB9XG5cbiAgcHJpdmF0ZSBhcHBseVZpc3VhbHMoc2NhbGVYTXVsdDogbnVtYmVyLCBzY2FsZVlNdWx0OiBudW1iZXIsIGFuZ2xlRGVnOiBudW1iZXIpOiB2b2lkIHtcbiAgICAvLyBGcmFtZXMgMSwgMiwgMyBuYXRpdmVseSBmYWNlIExFRlQsIHNvIGZsaXBYID0gdHJ1ZSBmYWNlcyBSSUdIVC5cbiAgICAvLyBGcmFtZSAwIGlzIGZyb250LWZhY2luZywga2VlcCBmbGlwWCA9IGZhbHNlIHNvIHRoZSByZWQgYm93IHN0YXlzIGJhbGFuY2VkLlxuICAgIGNvbnN0IGZyYW1lSW5kZXggPSBOdW1iZXIodGhpcy5zcHJpdGUuZnJhbWUubmFtZSk7XG4gICAgdGhpcy5zcHJpdGUuc2V0RmxpcFgoZnJhbWVJbmRleCAhPT0gMCAmJiB0aGlzLmZhY2luZ1JpZ2h0KTtcblxuICAgIHRoaXMuc3ByaXRlLnNldFBvc2l0aW9uKHRoaXMueCwgdGhpcy5ncm91bmRZIC0gdGhpcy5ob3BPZmZzZXRZKTtcbiAgICB0aGlzLnNwcml0ZS5zZXRTY2FsZSh0aGlzLmJhc2VTY2FsZSAqIHNjYWxlWE11bHQsIHRoaXMuYmFzZVNjYWxlICogc2NhbGVZTXVsdCk7XG4gICAgdGhpcy5zcHJpdGUuc2V0QW5nbGUoYW5nbGVEZWcpO1xuXG4gICAgLy8gU2hhZG93IHN0YXlzIG9uIHRoZSBncm91bmQgYW5kIHNvZnRseSBzaHJpbmtzIHdoZW4gTW9jaGkgbGVhcHMgdXB3YXJkXG4gICAgY29uc3QgYWlyUmF0aW8gPSBQaGFzZXIuTWF0aC5DbGFtcCgxIC0gdGhpcy5ob3BPZmZzZXRZIC8gNzUsIDAuNTUsIDEpO1xuICAgIHRoaXMuc2hhZG93XG4gICAgICAuc2V0UG9zaXRpb24odGhpcy54LCB0aGlzLmdyb3VuZFkgLSA1KVxuICAgICAgLnNldERpc3BsYXlTaXplKDIyMCAqIHRoaXMuYmFzZVNjYWxlICogYWlyUmF0aW8sIDU0ICogdGhpcy5iYXNlU2NhbGUgKiBhaXJSYXRpbylcbiAgICAgIC5zZXRBbHBoYSgwLjIyICogYWlyUmF0aW8pO1xuICB9XG5cbiAgcHJpdmF0ZSBiZWdpbk1vdmUodHg6IG51bWJlciwgdHk6IG51bWJlciwgbmV4dFN0YXRlOiBNb2NoaVN0YXRlLCBzcGVlZEZhY3RvciA9IDYwMCk6IHZvaWQge1xuICAgIHRoaXMuc3RhcnRYID0gdGhpcy54O1xuICAgIHRoaXMuc3RhcnRZID0gdGhpcy5ncm91bmRZO1xuICAgIHRoaXMudGFyZ2V0WCA9IHR4O1xuICAgIHRoaXMudGFyZ2V0WSA9IHR5O1xuICAgIHRoaXMubW92ZUVsYXBzZWRNcyA9IDA7XG4gICAgY29uc3QgZGlzdCA9IFBoYXNlci5NYXRoLkRpc3RhbmNlLkJldHdlZW4odGhpcy54LCB0aGlzLmdyb3VuZFksIHR4LCB0eSk7XG4gICAgdGhpcy5tb3ZlRHVyYXRpb25NcyA9IFBoYXNlci5NYXRoLkNsYW1wKChkaXN0IC8gc3BlZWRGYWN0b3IpICogMTAwMCwgMjYwLCAxMjAwKTtcbiAgICB0aGlzLmZhY2luZ1JpZ2h0ID0gdHggPj0gdGhpcy54O1xuICAgIHRoaXMuYWZ0ZXJNb3ZlU3RhdGUgPSBuZXh0U3RhdGU7XG4gICAgdGhpcy5zdGF0ZSA9ICdwYXRyb2wnO1xuICAgIHRoaXMuc3RhdGVUaW1lTXMgPSAwO1xuICB9XG5cbiAgcHJpdmF0ZSBzdGFydFJhbmRvbVBhdHJvbCgpOiB2b2lkIHtcbiAgICBjb25zdCB3YXlwb2ludHMgPSB0aGlzLmJ1aWxkUGVyaW1ldGVyV2F5cG9pbnRzKGZhbHNlKTtcbiAgICBpZiAod2F5cG9pbnRzLmxlbmd0aCA9PT0gMCkge1xuICAgICAgdGhpcy5wYXRyb2xDb29sZG93bk1zID0gMzAwMDtcbiAgICAgIHJldHVybjtcbiAgICB9XG5cbiAgICAvLyBQcmVmZXIgYSB3YXlwb2ludCBhdCBsZWFzdCA2MHB4IGF3YXkgZnJvbSBjdXJyZW50IHBvc2l0aW9uXG4gICAgY29uc3QgZmFyT25lcyA9IHdheXBvaW50cy5maWx0ZXIoXG4gICAgICAocHQpID0+IFBoYXNlci5NYXRoLkRpc3RhbmNlLkJldHdlZW4odGhpcy54LCB0aGlzLmdyb3VuZFksIHB0LngsIHB0LnkpID4gNjUsXG4gICAgKTtcbiAgICBjb25zdCBwb29sID0gZmFyT25lcy5sZW5ndGggPiAwID8gZmFyT25lcyA6IHdheXBvaW50cztcbiAgICBjb25zdCBjaG9zZW4gPSBwb29sW01hdGguZmxvb3IoTWF0aC5yYW5kb20oKSAqIHBvb2wubGVuZ3RoKV07XG4gICAgdGhpcy5iZWdpbk1vdmUoY2hvc2VuLngsIGNob3Nlbi55LCAnaWRsZScsIHRoaXMuaXNUaXRsZU1vZGUgPyAyMjAgOiAyNTApO1xuICB9XG5cbiAgcHJpdmF0ZSBidWlsZFBlcmltZXRlcldheXBvaW50cyhmb3Jab29taWVzOiBib29sZWFuKTogQXJyYXk8eyB4OiBudW1iZXI7IHk6IG51bWJlciB9PiB7XG4gICAgY29uc3QgdyA9IHRoaXMudmlld3BvcnRXO1xuICAgIGNvbnN0IGggPSB0aGlzLnZpZXdwb3J0SDtcbiAgICBjb25zdCBtYXJnaW5YID0gTWF0aC5tYXgoNTIsIDEzMCAqIHRoaXMuYmFzZVNjYWxlKTtcbiAgICBjb25zdCBtYXJnaW5Cb3QgPSBNYXRoLm1heCgyNCwgaCA8IDQ2MCA/IDIyIDogMzApO1xuXG4gICAgaWYgKHRoaXMuaXNUaXRsZU1vZGUgfHwgIXRoaXMuYm9hcmRCb3VuZHMpIHtcbiAgICAgIC8vIFN0cm9sbCB3YXJtbHkgYWxvbmcgdGhlIGxvd2VyIGdhcmRlbiBtZWFkb3cgb24gdGhlIHRpdGxlIHNjcmVlblxuICAgICAgY29uc3QgeUxvdyA9IGggLSBtYXJnaW5Cb3Q7XG4gICAgICBjb25zdCB5TWlkID0gTWF0aC5tYXgoaCAqIDAuNzIsIHlMb3cgLSA2OCk7XG4gICAgICByZXR1cm4gW1xuICAgICAgICB7IHg6IE1hdGgubWF4KG1hcmdpblgsIHcgKiAwLjE0KSwgeTogeUxvdyB9LFxuICAgICAgICB7IHg6IHcgKiAwLjMyLCB5OiB5TWlkIH0sXG4gICAgICAgIHsgeDogdyAqIDAuNjgsIHk6IHlNaWQgfSxcbiAgICAgICAgeyB4OiBNYXRoLm1pbih3IC0gbWFyZ2luWCwgdyAqIDAuODYpLCB5OiB5TG93IH0sXG4gICAgICBdO1xuICAgIH1cblxuICAgIGNvbnN0IGIgPSB0aGlzLmJvYXJkQm91bmRzO1xuICAgIGNvbnN0IG9mZnNldCA9IE1hdGgubWF4KDQ0LCAxMzUgKiB0aGlzLmJhc2VTY2FsZSk7XG4gICAgY29uc3QgbGVmdFggPSBNYXRoLm1heChtYXJnaW5YLCBiLnggLSBvZmZzZXQpO1xuICAgIGNvbnN0IHJpZ2h0WCA9IE1hdGgubWluKHcgLSBtYXJnaW5YLCBiLnggKyBiLndpZHRoICsgb2Zmc2V0KTtcbiAgICBjb25zdCB0b3BZID0gTWF0aC5tYXgoMTIyLCBiLnkgKyAxOCk7XG4gICAgY29uc3QgbWlkWSA9IGIueSArIGIuaGVpZ2h0ICogMC41NTtcbiAgICBjb25zdCBib3RZID0gTWF0aC5taW4oaCAtIG1hcmdpbkJvdCwgYi55ICsgYi5oZWlnaHQgKyBNYXRoLm1pbig1NCwgb2Zmc2V0ICogMC43KSk7XG5cbiAgICBjb25zdCBpc1BvcnRyYWl0ID0gaCA+IHc7XG4gICAgaWYgKGlzUG9ydHJhaXQpIHtcbiAgICAgIHJldHVybiBbXG4gICAgICAgIHsgeDogTWF0aC5tYXgobWFyZ2luWCwgdyAqIDAuMTYpLCB5OiBoIC0gbWFyZ2luQm90IH0sXG4gICAgICAgIHsgeDogdyAqIDAuMzQsIHk6IE1hdGgubWluKGggLSBtYXJnaW5Cb3QsIGIueSArIGIuaGVpZ2h0ICsgNTIpIH0sXG4gICAgICAgIHsgeDogdyAqIDAuNjYsIHk6IE1hdGgubWluKGggLSBtYXJnaW5Cb3QsIGIueSArIGIuaGVpZ2h0ICsgNTIpIH0sXG4gICAgICAgIHsgeDogTWF0aC5taW4odyAtIG1hcmdpblgsIHcgKiAwLjg0KSwgeTogaCAtIG1hcmdpbkJvdCB9LFxuICAgICAgXTtcbiAgICB9XG5cbiAgICBpZiAoZm9yWm9vbWllcykge1xuICAgICAgcmV0dXJuIFtcbiAgICAgICAgeyB4OiBsZWZ0WCwgeTogYm90WSB9LFxuICAgICAgICB7IHg6IGxlZnRYLCB5OiB0b3BZIH0sXG4gICAgICAgIHsgeDogYi54ICsgYi53aWR0aCAqIDAuNSwgeTogTWF0aC5tYXgoMTE1LCBiLnkgLSAxMikgfSxcbiAgICAgICAgeyB4OiByaWdodFgsIHk6IHRvcFkgfSxcbiAgICAgICAgeyB4OiByaWdodFgsIHk6IGJvdFkgfSxcbiAgICAgICAgeyB4OiBiLnggKyBiLndpZHRoICogMC41LCB5OiBib3RZICsgOCB9LFxuICAgICAgXTtcbiAgICB9XG5cbiAgICByZXR1cm4gW1xuICAgICAgeyB4OiBsZWZ0WCwgeTogdG9wWSArIDIwIH0sXG4gICAgICB7IHg6IGxlZnRYLCB5OiBtaWRZIH0sXG4gICAgICB7IHg6IGxlZnRYLCB5OiBib3RZIH0sXG4gICAgICB7IHg6IHJpZ2h0WCwgeTogbWlkWSB9LFxuICAgICAgeyB4OiByaWdodFgsIHk6IGJvdFkgfSxcbiAgICAgIHsgeDogcmlnaHRYLCB5OiB0b3BZICsgMjAgfSxcbiAgICBdO1xuICB9XG5cbiAgLyoqXG4gICAqIFBpY2tzIGEgY296eSBzcG90IHJpZ2h0IG5lYXIgdGhlIHRhcHBlZCB0aWxlIHNvIE1vY2hpIHZpc2libHkgdHJvdHMgb3ZlciB0byBpbnNwZWN0IGl0XG4gICAqIHdpdGhvdXQgY292ZXJpbmcgdGhlIHRpbGUncyByZXZlYWxlZCBpbGx1c3RyYXRpb24uXG4gICAqL1xuICBwcml2YXRlIHBpY2tTdGFuZE9mZlNwb3QodGlsZVg6IG51bWJlciwgdGlsZVk6IG51bWJlciwgdGlsZVNpemU6IG51bWJlcik6IHsgeDogbnVtYmVyOyB5OiBudW1iZXIgfSB7XG4gICAgY29uc3QgdyA9IHRoaXMudmlld3BvcnRXO1xuICAgIGNvbnN0IGggPSB0aGlzLnZpZXdwb3J0SDtcbiAgICBjb25zdCBtYXJnaW5YID0gTWF0aC5tYXgoNDgsIDEyMCAqIHRoaXMuYmFzZVNjYWxlKTtcbiAgICBjb25zdCBtYXJnaW5Ub3AgPSAxMTU7XG4gICAgY29uc3QgbWFyZ2luQm90ID0gMjY7XG5cbiAgICAvLyBPbiBwb3J0cmFpdCwgdHJvdCBhbG9uZyB0aGUgYm90dG9tIG5lYXIgdGhlIHRhcHBlZCBjb2x1bW5cbiAgICBpZiAoaCA+IHcpIHtcbiAgICAgIGNvbnN0IHR4ID0gUGhhc2VyLk1hdGguQ2xhbXAodGlsZVgsIG1hcmdpblgsIHcgLSBtYXJnaW5YKTtcbiAgICAgIGNvbnN0IHR5ID0gUGhhc2VyLk1hdGguQ2xhbXAoXG4gICAgICAgIHRoaXMuYm9hcmRCb3VuZHMgPyB0aGlzLmJvYXJkQm91bmRzLnkgKyB0aGlzLmJvYXJkQm91bmRzLmhlaWdodCArIDQ2IDogaCAtIDM0LFxuICAgICAgICBtYXJnaW5Ub3AsXG4gICAgICAgIGggLSBtYXJnaW5Cb3QsXG4gICAgICApO1xuICAgICAgcmV0dXJuIHsgeDogdHgsIHk6IHR5IH07XG4gICAgfVxuXG4gICAgLy8gT24gbGFuZHNjYXBlLCBydW4gdG93YXJkIHRoZSBuZWFyZXN0IHNpZGUgZWRnZSBvZiB0aGUgYm9hcmQgYWxpZ25lZCB3aXRoIHRoZSB0aWxlJ3Mgcm93LFxuICAgIC8vIG9yIHJpZ2h0IGJlc2lkZSB0aGUgdGlsZSdzIG91dGVyIGVkZ2Ugc28gTW9jaGkgZmVlbHMgYWN0aXZlbHkgZW5nYWdlZCB3aXRoIHRoZSBib2FyZCFcbiAgICBjb25zdCBzdGFuZERpc3QgPSB0aWxlU2l6ZSAqIDAuNzIgKyAyOCAqICh0aGlzLmJhc2VTY2FsZSAvIDAuMzQpO1xuICAgIGNvbnN0IGJvYXJkQ2VudGVyID0gdGhpcy5ib2FyZEJvdW5kcyA/IHRoaXMuYm9hcmRCb3VuZHMueCArIHRoaXMuYm9hcmRCb3VuZHMud2lkdGggLyAyIDogdyAvIDI7XG4gICAgY29uc3QgZ29MZWZ0ID0gdGlsZVggPD0gYm9hcmRDZW50ZXI7XG5cbiAgICBsZXQgdGFyZ2V0WCA9IGdvTGVmdCA/IHRpbGVYIC0gc3RhbmREaXN0IDogdGlsZVggKyBzdGFuZERpc3Q7XG4gICAgLy8gS2VlcCBNb2NoaSBvdXRzaWRlIHRoZSBib2FyZCBtYXQgaWYgcG9zc2libGUgc28gY2FyZHMgc3RheSBjcmlzcCBhbmQgdW5vYnN0cnVjdGVkXG4gICAgaWYgKHRoaXMuYm9hcmRCb3VuZHMpIHtcbiAgICAgIGNvbnN0IG91dGVyUGFkID0gTWF0aC5tYXgoMzYsIDk1ICogdGhpcy5iYXNlU2NhbGUpO1xuICAgICAgaWYgKGdvTGVmdCkge1xuICAgICAgICB0YXJnZXRYID0gTWF0aC5taW4odGFyZ2V0WCwgdGhpcy5ib2FyZEJvdW5kcy54IC0gb3V0ZXJQYWQgKiAwLjU1KTtcbiAgICAgIH0gZWxzZSB7XG4gICAgICAgIHRhcmdldFggPSBNYXRoLm1heCh0YXJnZXRYLCB0aGlzLmJvYXJkQm91bmRzLnggKyB0aGlzLmJvYXJkQm91bmRzLndpZHRoICsgb3V0ZXJQYWQgKiAwLjU1KTtcbiAgICAgIH1cbiAgICB9XG5cbiAgICByZXR1cm4ge1xuICAgICAgeDogUGhhc2VyLk1hdGguQ2xhbXAodGFyZ2V0WCwgbWFyZ2luWCwgdyAtIG1hcmdpblgpLFxuICAgICAgeTogUGhhc2VyLk1hdGguQ2xhbXAodGlsZVkgKyB0aWxlU2l6ZSAqIDAuMjIsIG1hcmdpblRvcCwgaCAtIG1hcmdpbkJvdCksXG4gICAgfTtcbiAgfVxuXG4gIC8vIC0tLS0tLS0tLS0gUEFSVElDTEUgJiBFTU9USU9OIFZJU1VBTFMgLS0tLS0tLS0tLVxuXG4gIHByaXZhdGUgc3Bhd25QYXdEdXN0KHg6IG51bWJlciwgeTogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgcHVmZiA9IHRoaXMuc2NlbmUuYWRkLmNpcmNsZShcbiAgICAgIHggKyAoTWF0aC5yYW5kb20oKSAtIDAuNSkgKiAxNCxcbiAgICAgIHkgLSA2LFxuICAgICAgNSArIE1hdGgucmFuZG9tKCkgKiA0LFxuICAgICAgMHhmNWU1YzQsXG4gICAgICAwLjc1LFxuICAgICkuc2V0RGVwdGgoMzgpO1xuICAgIHRoaXMuc2NlbmUudHdlZW5zLmFkZCh7XG4gICAgICB0YXJnZXRzOiBwdWZmLFxuICAgICAgeTogeSAtIDE4LFxuICAgICAgc2NhbGU6IDEuNyxcbiAgICAgIGFscGhhOiAwLFxuICAgICAgZHVyYXRpb246IDM2MCxcbiAgICAgIGVhc2U6ICdRdWFkLmVhc2VPdXQnLFxuICAgICAgb25Db21wbGV0ZTogKCkgPT4gcHVmZi5kZXN0cm95KCksXG4gICAgfSk7XG4gIH1cblxuICBwcml2YXRlIHNwYXduWm9vbWllU3BhcmtsZSh4OiBudW1iZXIsIHk6IG51bWJlcik6IHZvaWQge1xuICAgIGNvbnN0IHN5bWJvbHMgPSBbJ1x1MjcyNicsICdcdTI2NjUnLCAnXHUyNzNGJ107XG4gICAgY29uc3QgY29sb3JzID0gWycjZDg5YjJkJywgJyNkOTZiN2MnLCAnIzZiOTQ2NyddO1xuICAgIGNvbnN0IGlkeCA9IE1hdGguZmxvb3IoTWF0aC5yYW5kb20oKSAqIHN5bWJvbHMubGVuZ3RoKTtcbiAgICBjb25zdCB0eHQgPSB0aGlzLnNjZW5lLmFkZC50ZXh0KHgsIHksIHN5bWJvbHNbaWR4XSwge1xuICAgICAgZm9udEZhbWlseTogJ1ZhcmVsYVJvdW5kLCBzYW5zLXNlcmlmJyxcbiAgICAgIGZvbnRTaXplOiAnMThweCcsXG4gICAgICBjb2xvcjogY29sb3JzW2lkeF0sXG4gICAgICBzdHJva2U6ICcjZmZmYWYwJyxcbiAgICAgIHN0cm9rZVRoaWNrbmVzczogMyxcbiAgICB9KS5zZXRPcmlnaW4oMC41KS5zZXREZXB0aCg0Nik7XG5cbiAgICB0aGlzLnNjZW5lLnR3ZWVucy5hZGQoe1xuICAgICAgdGFyZ2V0czogdHh0LFxuICAgICAgeTogeSAtIDI4LFxuICAgICAgeDogeCArIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDI2LFxuICAgICAgYWxwaGE6IDAsXG4gICAgICBzY2FsZTogMS4yNSxcbiAgICAgIGR1cmF0aW9uOiA1NTAsXG4gICAgICBlYXNlOiAnQ3ViaWMuZWFzZU91dCcsXG4gICAgICBvbkNvbXBsZXRlOiAoKSA9PiB0eHQuZGVzdHJveSgpLFxuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBzcGF3blNjZW50UHVmZnMoKTogdm9pZCB7XG4gICAgY29uc3QgZGlyID0gdGhpcy5mYWNpbmdSaWdodCA/IDEgOiAtMTtcbiAgICBjb25zdCBub3NlWCA9IHRoaXMueCArIGRpciAqIDMyICogKHRoaXMuYmFzZVNjYWxlIC8gMC4zNCk7XG4gICAgY29uc3Qgbm9zZVkgPSB0aGlzLmdyb3VuZFkgLSAyNCAqICh0aGlzLmJhc2VTY2FsZSAvIDAuMzQpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgMzsgaSsrKSB7XG4gICAgICBjb25zdCBkb3QgPSB0aGlzLnNjZW5lLmFkZC5jaXJjbGUoXG4gICAgICAgIG5vc2VYICsgZGlyICogaSAqIDYsXG4gICAgICAgIG5vc2VZICsgKE1hdGgucmFuZG9tKCkgLSAwLjUpICogOCxcbiAgICAgICAgNCArIChpICUgMikgKiAyLFxuICAgICAgICAweGY2ZDU3YSxcbiAgICAgICAgMC44NSxcbiAgICAgICkuc2V0RGVwdGgoNDUpO1xuICAgICAgdGhpcy5zY2VuZS50d2VlbnMuYWRkKHtcbiAgICAgICAgdGFyZ2V0czogZG90LFxuICAgICAgICB4OiBub3NlWCArIGRpciAqICgyMiArIGkgKiAxMCksXG4gICAgICAgIHk6IG5vc2VZIC0gMTggLSBpICogNixcbiAgICAgICAgc2NhbGU6IDEuNCxcbiAgICAgICAgYWxwaGE6IDAsXG4gICAgICAgIGRlbGF5OiBpICogODUsXG4gICAgICAgIGR1cmF0aW9uOiA0MjAsXG4gICAgICAgIGVhc2U6ICdTaW5lLmVhc2VPdXQnLFxuICAgICAgICBvbkNvbXBsZXRlOiAoKSA9PiBkb3QuZGVzdHJveSgpLFxuICAgICAgfSk7XG4gICAgfVxuICB9XG5cbiAgcHJpdmF0ZSBzcGF3bkVtb3Rpb25CdXJzdChraW5kOiAnaGFwcHknIHwgJ3BldCcgfCAnbWlzcycgfCAnZGVjb3knLCBjb3VudDogbnVtYmVyKTogdm9pZCB7XG4gICAgY29uc3QgaGVhZFkgPSB0aGlzLmdyb3VuZFkgLSA3NiAqICh0aGlzLmJhc2VTY2FsZSAvIDAuMzQpO1xuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgY291bnQ7IGkrKykge1xuICAgICAgbGV0IGdseXBoID0gJ1x1MjY2NSc7XG4gICAgICBsZXQgY29sb3IgPSAnI2Q5NmI3Yyc7XG4gICAgICBpZiAoa2luZCA9PT0gJ2hhcHB5Jykge1xuICAgICAgICBnbHlwaCA9IGkgJSAyID09PSAwID8gJ1x1MjY2NScgOiAnXHUyNzI2JztcbiAgICAgICAgY29sb3IgPSBpICUgMiA9PT0gMCA/ICcjZDk2YjdjJyA6ICcjZDg5YjJkJztcbiAgICAgIH0gZWxzZSBpZiAoa2luZCA9PT0gJ3BldCcpIHtcbiAgICAgICAgZ2x5cGggPSAnXHUyNjY1JztcbiAgICAgICAgY29sb3IgPSBpICUgMiA9PT0gMCA/ICcjZTA2YzdmJyA6ICcjZjI5OGE3JztcbiAgICAgIH0gZWxzZSBpZiAoa2luZCA9PT0gJ21pc3MnKSB7XG4gICAgICAgIGdseXBoID0gaSA9PT0gMCA/ICc/JyA6ICdcdTAwQjcnO1xuICAgICAgICBjb2xvciA9ICcjOGE1YTNhJztcbiAgICAgIH0gZWxzZSBpZiAoa2luZCA9PT0gJ2RlY295Jykge1xuICAgICAgICBnbHlwaCA9IGkgJSAyID09PSAwID8gJ1x1RDgzRFx1RENBNicgOiAnXHVEODNEXHVEQ0E4JztcbiAgICAgICAgY29sb3IgPSAnIzZiN2U5Nic7XG4gICAgICB9XG5cbiAgICAgIGNvbnN0IHNwcmVhZFggPSAoaSAtIChjb3VudCAtIDEpIC8gMikgKiAyNCArIChNYXRoLnJhbmRvbSgpIC0gMC41KSAqIDEwO1xuICAgICAgY29uc3QgdHh0ID0gdGhpcy5zY2VuZS5hZGQudGV4dCh0aGlzLnggKyBzcHJlYWRYICogMC40LCBoZWFkWSwgZ2x5cGgsIHtcbiAgICAgICAgZm9udEZhbWlseTogJ1ZhcmVsYVJvdW5kLCBzYW5zLXNlcmlmJyxcbiAgICAgICAgZm9udFNpemU6IGtpbmQgPT09ICdtaXNzJyA/ICcyNHB4JyA6ICcyMHB4JyxcbiAgICAgICAgZm9udFN0eWxlOiAnYm9sZCcsXG4gICAgICAgIGNvbG9yLFxuICAgICAgICBzdHJva2U6ICcjZmZmYWYwJyxcbiAgICAgICAgc3Ryb2tlVGhpY2tuZXNzOiA0LFxuICAgICAgfSkuc2V0T3JpZ2luKDAuNSkuc2V0RGVwdGgoNTIpO1xuXG4gICAgICB0aGlzLnNjZW5lLnR3ZWVucy5hZGQoe1xuICAgICAgICB0YXJnZXRzOiB0eHQsXG4gICAgICAgIHg6IHRoaXMueCArIHNwcmVhZFgsXG4gICAgICAgIHk6IGhlYWRZIC0gMzggLSBNYXRoLnJhbmRvbSgpICogMTgsXG4gICAgICAgIGFscGhhOiAwLFxuICAgICAgICBzY2FsZTogeyBmcm9tOiAwLjcsIHRvOiAxLjI1IH0sXG4gICAgICAgIGRlbGF5OiBpICogNjUsXG4gICAgICAgIGR1cmF0aW9uOiA3NjAsXG4gICAgICAgIGVhc2U6ICdDdWJpYy5lYXNlT3V0JyxcbiAgICAgICAgb25Db21wbGV0ZTogKCkgPT4gdHh0LmRlc3Ryb3koKSxcbiAgICAgIH0pO1xuICAgIH1cbiAgfVxuXG4gIHByaXZhdGUgc3Bhd25FbW90aW9uSWNvbihnbHlwaDogc3RyaW5nLCBjb2xvcjogc3RyaW5nLCBvZmZzZXRYID0gMCk6IHZvaWQge1xuICAgIGNvbnN0IGhlYWRZID0gdGhpcy5ncm91bmRZIC0gODIgKiAodGhpcy5iYXNlU2NhbGUgLyAwLjM0KTtcbiAgICBjb25zdCB0eHQgPSB0aGlzLnNjZW5lLmFkZC50ZXh0KHRoaXMueCArIG9mZnNldFgsIGhlYWRZLCBnbHlwaCwge1xuICAgICAgZm9udEZhbWlseTogJ1NwZWN0cmFsLCBHZW9yZ2lhLCBzZXJpZicsXG4gICAgICBmb250U2l6ZTogJzI2cHgnLFxuICAgICAgZm9udFN0eWxlOiAnYm9sZCcsXG4gICAgICBjb2xvcixcbiAgICAgIHN0cm9rZTogJyNmZmZhZjAnLFxuICAgICAgc3Ryb2tlVGhpY2tuZXNzOiA1LFxuICAgIH0pLnNldE9yaWdpbigwLjUpLnNldERlcHRoKDU1KTtcblxuICAgIHRoaXMuc2NlbmUudHdlZW5zLmFkZCh7XG4gICAgICB0YXJnZXRzOiB0eHQsXG4gICAgICB5OiBoZWFkWSAtIDM0LFxuICAgICAgYWxwaGE6IDAsXG4gICAgICBzY2FsZTogeyBmcm9tOiAwLjcsIHRvOiAxLjIgfSxcbiAgICAgIGR1cmF0aW9uOiA3MjAsXG4gICAgICBlYXNlOiAnQmFjay5lYXNlT3V0JyxcbiAgICAgIG9uQ29tcGxldGU6ICgpID0+IHR4dC5kZXN0cm95KCksXG4gICAgfSk7XG4gIH1cbn1cbiIsICJpbXBvcnQgeyBnZXRNb2RlTGFiZWwsIGdldE9iamVjdGl2ZVRleHQsIGdldFNldHRpbmdMYWJlbCB9IGZyb20gJy4vaTE4bic7XG5pbXBvcnQgdHlwZSB7IEl0ZW1LZXksIEl0ZW1NZXRhLCBQdXp6bGVNb2RlLCBSb3VuZENvbmZpZywgU2V0dGluZ0tleSwgVGlsZVNwZWMsIFR3aXN0VGFnIH0gZnJvbSAnLi90eXBlcyc7XG5cbmV4cG9ydCBjb25zdCBTVEFOREFSRF9JVEVNUzogSXRlbU1ldGFbXSA9IFtcbiAgeyBrZXk6ICdpdGVtX2JvbmUnLCBsYWJlbDogJ0JvbmUgQmlzY3VpdCcgfSxcbiAgeyBrZXk6ICdpdGVtX2JhbGwnLCBsYWJlbDogJ1Rlbm5pcyBCYWxsJyB9LFxuICB7IGtleTogJ2l0ZW1fZHVjaycsIGxhYmVsOiAnUnViYmVyIER1Y2snIH0sXG4gIHsga2V5OiAnaXRlbV95YXJuJywgbGFiZWw6ICdZYXJuIEJhbGwnIH0sXG4gIHsga2V5OiAnaXRlbV9zdW5mbG93ZXInLCBsYWJlbDogJ1N1bmZsb3dlcicgfSxcbiAgeyBrZXk6ICdpdGVtX3Jvc2UnLCBsYWJlbDogJ0dhcmRlbiBSb3NlJyB9LFxuICB7IGtleTogJ2l0ZW1fdGVhY3VwJywgbGFiZWw6ICdGbG9yYWwgVGVhY3VwJyB9LFxuXTtcblxuZXhwb3J0IGNvbnN0IElURU1fTEFCRUxTOiBSZWNvcmQ8SXRlbUtleSwgc3RyaW5nPiA9IHtcbiAgaXRlbV9ib25lOiAnQm9uZSBCaXNjdWl0JyxcbiAgaXRlbV9iYWxsOiAnVGVubmlzIEJhbGwnLFxuICBpdGVtX2R1Y2s6ICdSdWJiZXIgRHVjaycsXG4gIGl0ZW1feWFybjogJ1lhcm4gQmFsbCcsXG4gIGl0ZW1fc3VuZmxvd2VyOiAnU3VuZmxvd2VyJyxcbiAgaXRlbV9yb3NlOiAnR2FyZGVuIFJvc2UnLFxuICBpdGVtX3RlYWN1cDogJ0Zsb3JhbCBUZWFjdXAnLFxuICBpdGVtX2dvbGRlbl90cmVhdDogJ0dvbGRlbiBUcmVhdCcsXG4gIGl0ZW1fZGVjb3k6ICdEdXN0eSBTb2NrJyxcbn07XG5cbmludGVyZmFjZSBTZXR0aW5nRGVmIHtcbiAga2V5OiBTZXR0aW5nS2V5O1xuICBiZ0tleTogc3RyaW5nO1xufVxuXG5jb25zdCBTRVRUSU5HUzogU2V0dGluZ0RlZltdID0gW1xuICB7IGtleTogJ2xpdmluZ19yb29tJywgYmdLZXk6ICdiZ19saXZpbmdfcm9vbScgfSxcbiAgeyBrZXk6ICdzdW5ueV9nYXJkZW4nLCBiZ0tleTogJ2JnX3N1bm55X2dhcmRlbicgfSxcbiAgeyBrZXk6ICdmbG93ZXJfbWFya2V0JywgYmdLZXk6ICdiZ19mbG93ZXJfbWFya2V0JyB9LFxuXTtcblxuZnVuY3Rpb24gc2h1ZmZsZTxUPihhcnI6IFRbXSk6IFRbXSB7XG4gIGNvbnN0IGNvcHkgPSBbLi4uYXJyXTtcbiAgZm9yIChsZXQgaSA9IGNvcHkubGVuZ3RoIC0gMTsgaSA+IDA7IGktLSkge1xuICAgIGNvbnN0IGogPSBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiAoaSArIDEpKTtcbiAgICBbY29weVtpXSwgY29weVtqXV0gPSBbY29weVtqXSwgY29weVtpXV07XG4gIH1cbiAgcmV0dXJuIGNvcHk7XG59XG5cbmZ1bmN0aW9uIHBpY2tNb2RlRm9yUm91bmQocm91bmROdW1iZXI6IG51bWJlcik6IFB1enpsZU1vZGUge1xuICBpZiAocm91bmROdW1iZXIgPT09IDEpIHJldHVybiAncGFpcnMnO1xuICBpZiAocm91bmROdW1iZXIgPT09IDIpIHJldHVybiAncGFpcnMnO1xuICBpZiAocm91bmROdW1iZXIgPT09IDMpIHJldHVybiAndHJhaWwnO1xuICBpZiAocm91bmROdW1iZXIgPT09IDQpIHJldHVybiAnc2hvcHBpbmcnO1xuICBjb25zdCBjeWNsZTogUHV6emxlTW9kZVtdID0gWydwYWlycycsICd0cmFpbCcsICdzaG9wcGluZyddO1xuICAvLyBSb3RhdGUgbW9kZXMgd2l0aCBzbGlnaHQgdmFyaWV0eSBzbyBjb25zZWN1dGl2ZSByb3VuZHMgYWx3YXlzIGZlZWwgZnJlc2hcbiAgcmV0dXJuIGN5Y2xlWyhyb3VuZE51bWJlciAtIDEgKyBNYXRoLmZsb29yKHJvdW5kTnVtYmVyIC8gNCkpICUgY3ljbGUubGVuZ3RoXTtcbn1cblxuZnVuY3Rpb24gZ2V0R3JpZERpbWVuc2lvbnMocm91bmROdW1iZXI6IG51bWJlcik6IHsgcm93czogbnVtYmVyOyBjb2xzOiBudW1iZXIgfSB7XG4gIGlmIChyb3VuZE51bWJlciA9PT0gMSkgcmV0dXJuIHsgcm93czogMywgY29sczogMyB9OyAvLyA5IHRpbGVzIFx1MjAxNCB3YXJtLCB3ZWxjb21pbmcgc3RhcnQhXG4gIGlmIChyb3VuZE51bWJlciA8PSA0KSByZXR1cm4geyByb3dzOiAzLCBjb2xzOiA0IH07IC8vIDEyIHRpbGVzXG4gIGlmIChyb3VuZE51bWJlciA8PSA4KSByZXR1cm4geyByb3dzOiA0LCBjb2xzOiA0IH07IC8vIDE2IHRpbGVzXG4gIHJldHVybiB7IHJvd3M6IDQsIGNvbHM6IDUgfTsgLy8gMjAgdGlsZXMgbWF4IHNvIGV2ZXJ5IHRpbGUgc3RheXMgbGFyZ2UgJiByZWFkYWJsZVxufVxuXG5leHBvcnQgZnVuY3Rpb24gZ2VuZXJhdGVSb3VuZENvbmZpZyhyb3VuZE51bWJlcjogbnVtYmVyKTogUm91bmRDb25maWcge1xuICBjb25zdCBzZXR0aW5nRGVmID0gU0VUVElOR1NbKHJvdW5kTnVtYmVyIC0gMSkgJSBTRVRUSU5HUy5sZW5ndGhdO1xuICBjb25zdCBkaWZmaWN1bHR5VGllciA9IE1hdGgubWluKDEwLCAxICsgTWF0aC5mbG9vcigocm91bmROdW1iZXIgLSAxKSAvIDIpKTtcbiAgY29uc3QgbW9kZSA9IHBpY2tNb2RlRm9yUm91bmQocm91bmROdW1iZXIpO1xuICBjb25zdCB7IHJvd3MsIGNvbHMgfSA9IGdldEdyaWREaW1lbnNpb25zKHJvdW5kTnVtYmVyKTtcbiAgY29uc3QgdG90YWxUaWxlcyA9IHJvd3MgKiBjb2xzO1xuXG4gIC8vIEFzc2VtYmxlIHJvdGF0aW5nIHR3aXN0cyBmb3IgSW5maW5pdHkgR2FtZSB2YXJpZXR5XG4gIGNvbnN0IHR3aXN0czogVHdpc3RUYWdbXSA9IFtdO1xuICBpZiAocm91bmROdW1iZXIgPT09IDEgfHwgcm91bmROdW1iZXIgJSAyID09PSAxKSB7XG4gICAgdHdpc3RzLnB1c2goJ2dvbGRlbicpO1xuICB9XG4gIGlmIChyb3VuZE51bWJlciA+PSAyKSB7XG4gICAgdHdpc3RzLnB1c2goJ3RyYXBzJyk7XG4gIH1cbiAgaWYgKHJvdW5kTnVtYmVyID49IDIgJiYgKHJvdW5kTnVtYmVyICUgMiA9PT0gMCB8fCByb3VuZE51bWJlciA+PSA1KSkge1xuICAgIHR3aXN0cy5wdXNoKCdkZWNveXMnKTtcbiAgfVxuICBpZiAocm91bmROdW1iZXIgPj0gMyAmJiAocm91bmROdW1iZXIgPT09IDQgfHwgcm91bmROdW1iZXIgJSAzID09PSAxKSkge1xuICAgIHR3aXN0cy5wdXNoKCdtaXJyb3InKTtcbiAgfVxuICBpZiAocm91bmROdW1iZXIgPj0gNiAmJiByb3VuZE51bWJlciAlIDMgPT09IDApIHtcbiAgICB0d2lzdHMucHVzaCgnYnJlZXplJyk7XG4gIH1cblxuICBjb25zdCBoYXNHb2xkZW4gPSB0d2lzdHMuaW5jbHVkZXMoJ2dvbGRlbicpO1xuICBjb25zdCBkZWNveUNvdW50ID0gdHdpc3RzLmluY2x1ZGVzKCdkZWNveXMnKVxuICAgID8gTWF0aC5taW4oMywgMSArIE1hdGguZmxvb3IoKHJvdW5kTnVtYmVyIC0gMikgLyAzKSlcbiAgICA6IDA7XG5cbiAgbGV0IHRpbGVzOiBUaWxlU3BlY1tdID0gW107XG4gIGxldCBzaG9wcGluZ1RhcmdldHM6IEl0ZW1LZXlbXSA9IFtdO1xuICBsZXQgdHJhaWxMZW5ndGggPSAwO1xuICBsZXQgcGF0aWVuY2VTdGVwcyA9IDE0O1xuICBsZXQgcGVla0R1cmF0aW9uTXMgPSAzNDAwO1xuXG4gIGNvbnN0IHNodWZmbGVkSXRlbXMgPSBzaHVmZmxlKFNUQU5EQVJEX0lURU1TLm1hcCgoaSkgPT4gaS5rZXkpKTtcblxuICBpZiAobW9kZSA9PT0gJ3BhaXJzJykge1xuXG4gICAgLy8gRmlsbCBzbG90cyB3aXRoIHBhaXJzICsgb3B0aW9uYWwgZ29sZGVuICsgZGVjb3lzXG4gICAgY29uc3Qgc3BlY2lhbFNsb3RzID0gKGhhc0dvbGRlbiA/IDEgOiAwKSArIGRlY295Q291bnQ7XG4gICAgY29uc3QgcGFpckNvdW50ID0gTWF0aC5tYXgoMywgTWF0aC5mbG9vcigodG90YWxUaWxlcyAtIHNwZWNpYWxTbG90cykgLyAyKSk7XG4gICAgY29uc3Qgc2xvdExpc3Q6IEFycmF5PHsgaXRlbUtleTogSXRlbUtleTsgaXNEZWNveTogYm9vbGVhbjsgaXNHb2xkZW46IGJvb2xlYW4gfT4gPSBbXTtcblxuICAgIGZvciAobGV0IHAgPSAwOyBwIDwgcGFpckNvdW50OyBwKyspIHtcbiAgICAgIGNvbnN0IGl0ZW0gPSBzaHVmZmxlZEl0ZW1zW3AgJSBzaHVmZmxlZEl0ZW1zLmxlbmd0aF07XG4gICAgICBzbG90TGlzdC5wdXNoKHsgaXRlbUtleTogaXRlbSwgaXNEZWNveTogZmFsc2UsIGlzR29sZGVuOiBmYWxzZSB9KTtcbiAgICAgIHNsb3RMaXN0LnB1c2goeyBpdGVtS2V5OiBpdGVtLCBpc0RlY295OiBmYWxzZSwgaXNHb2xkZW46IGZhbHNlIH0pO1xuICAgIH1cbiAgICBpZiAoaGFzR29sZGVuICYmIHNsb3RMaXN0Lmxlbmd0aCA8IHRvdGFsVGlsZXMpIHtcbiAgICAgIHNsb3RMaXN0LnB1c2goeyBpdGVtS2V5OiAnaXRlbV9nb2xkZW5fdHJlYXQnLCBpc0RlY295OiBmYWxzZSwgaXNHb2xkZW46IHRydWUgfSk7XG4gICAgfVxuICAgIHdoaWxlIChzbG90TGlzdC5sZW5ndGggPCB0b3RhbFRpbGVzKSB7XG4gICAgICBzbG90TGlzdC5wdXNoKHsgaXRlbUtleTogJ2l0ZW1fZGVjb3knLCBpc0RlY295OiB0cnVlLCBpc0dvbGRlbjogZmFsc2UgfSk7XG4gICAgfVxuXG4gICAgY29uc3QgcGxhY2VkID0gc2h1ZmZsZShzbG90TGlzdCk7XG4gICAgdGlsZXMgPSBwbGFjZWQubWFwKChlbnRyeSwgaWR4KSA9PiAoe1xuICAgICAgaWQ6IGlkeCxcbiAgICAgIHJvdzogTWF0aC5mbG9vcihpZHggLyBjb2xzKSxcbiAgICAgIGNvbDogaWR4ICUgY29scyxcbiAgICAgIGl0ZW1LZXk6IGVudHJ5Lml0ZW1LZXksXG4gICAgICBpc0RlY295OiBlbnRyeS5pc0RlY295LFxuICAgICAgaXNHb2xkZW46IGVudHJ5LmlzR29sZGVuLFxuICAgICAgdHJhaWxJbmRleDogMCxcbiAgICAgIGlzU2hvcHBpbmdUYXJnZXQ6IGZhbHNlLFxuICAgIH0pKTtcblxuICAgIC8vIEdlbmVyb3VzIHBhdGllbmNlIGJ1ZGdldDogMiBmbGlwcyBwZXIgcGFpciArIGNvbWZvcnRhYmxlIG1hcmdpblxuICAgIHBhdGllbmNlU3RlcHMgPSBwYWlyQ291bnQgKiAyICsgTWF0aC5tYXgoNSwgOCAtIE1hdGguZmxvb3IoZGlmZmljdWx0eVRpZXIgLyAzKSk7XG4gICAgcGVla0R1cmF0aW9uTXMgPSBNYXRoLm1pbig0ODAwLCAyOTAwICsgcGFpckNvdW50ICogMjYwKTtcbiAgfSBlbHNlIGlmIChtb2RlID09PSAndHJhaWwnKSB7XG4gICAgdHJhaWxMZW5ndGggPSBNYXRoLm1pbig3LCA0ICsgTWF0aC5mbG9vcihkaWZmaWN1bHR5VGllciAvIDIpKTtcblxuICAgIC8vIEJ1aWxkIGEgY29ubmVjdGVkIG5laWdoYm9yIHBhdGggb24gdGhlIGdyaWQgc28gaXQgZmVlbHMgbGlrZSBhIHRydWUgc2NlbnQgdHJhaWwhXG4gICAgY29uc3QgcGF0aEluZGljZXM6IG51bWJlcltdID0gW107XG4gICAgY29uc3Qgc3RhcnRJZHggPSBNYXRoLmZsb29yKE1hdGgucmFuZG9tKCkgKiB0b3RhbFRpbGVzKTtcbiAgICBwYXRoSW5kaWNlcy5wdXNoKHN0YXJ0SWR4KTtcblxuICAgIGZvciAobGV0IHN0ZXAgPSAxOyBzdGVwIDwgdHJhaWxMZW5ndGg7IHN0ZXArKykge1xuICAgICAgY29uc3QgcHJldiA9IHBhdGhJbmRpY2VzW3BhdGhJbmRpY2VzLmxlbmd0aCAtIDFdO1xuICAgICAgY29uc3QgcHIgPSBNYXRoLmZsb29yKHByZXYgLyBjb2xzKTtcbiAgICAgIGNvbnN0IHBjID0gcHJldiAlIGNvbHM7XG4gICAgICBjb25zdCBuZWlnaGJvcnM6IG51bWJlcltdID0gW107XG4gICAgICBmb3IgKGNvbnN0IFtkciwgZGNdIG9mIFtbLTEsIDBdLCBbMSwgMF0sIFswLCAtMV0sIFswLCAxXV0pIHtcbiAgICAgICAgY29uc3QgbnIgPSBwciArIGRyO1xuICAgICAgICBjb25zdCBuYyA9IHBjICsgZGM7XG4gICAgICAgIGlmIChuciA+PSAwICYmIG5yIDwgcm93cyAmJiBuYyA+PSAwICYmIG5jIDwgY29scykge1xuICAgICAgICAgIGNvbnN0IG5JZHggPSBuciAqIGNvbHMgKyBuYztcbiAgICAgICAgICBpZiAoIXBhdGhJbmRpY2VzLmluY2x1ZGVzKG5JZHgpKSBuZWlnaGJvcnMucHVzaChuSWR4KTtcbiAgICAgICAgfVxuICAgICAgfVxuICAgICAgaWYgKG5laWdoYm9ycy5sZW5ndGggPiAwKSB7XG4gICAgICAgIHBhdGhJbmRpY2VzLnB1c2gobmVpZ2hib3JzW01hdGguZmxvb3IoTWF0aC5yYW5kb20oKSAqIG5laWdoYm9ycy5sZW5ndGgpXSk7XG4gICAgICB9IGVsc2Uge1xuICAgICAgICAvLyBGYWxsYmFjayB0byBhbnkgdW52aXNpdGVkIHRpbGUgaWYgYm94ZWQgaW5cbiAgICAgICAgY29uc3QgcmVtYWluaW5nID0gQXJyYXkuZnJvbSh7IGxlbmd0aDogdG90YWxUaWxlcyB9LCAoXywgaSkgPT4gaSkuZmlsdGVyKFxuICAgICAgICAgIChpKSA9PiAhcGF0aEluZGljZXMuaW5jbHVkZXMoaSksXG4gICAgICAgICk7XG4gICAgICAgIGlmIChyZW1haW5pbmcubGVuZ3RoID4gMCkge1xuICAgICAgICAgIHBhdGhJbmRpY2VzLnB1c2gocmVtYWluaW5nW01hdGguZmxvb3IoTWF0aC5yYW5kb20oKSAqIHJlbWFpbmluZy5sZW5ndGgpXSk7XG4gICAgICAgIH1cbiAgICAgIH1cbiAgICB9XG4gICAgdHJhaWxMZW5ndGggPSBwYXRoSW5kaWNlcy5sZW5ndGg7XG5cbiAgICBjb25zdCB0cmFpbE1hcCA9IG5ldyBNYXA8bnVtYmVyLCBudW1iZXI+KCk7XG4gICAgcGF0aEluZGljZXMuZm9yRWFjaCgodGlsZUlkeCwgaSkgPT4gdHJhaWxNYXAuc2V0KHRpbGVJZHgsIGkgKyAxKSk7XG5cbiAgICBjb25zdCBub25UcmFpbEluZGljZXMgPSBzaHVmZmxlKFxuICAgICAgQXJyYXkuZnJvbSh7IGxlbmd0aDogdG90YWxUaWxlcyB9LCAoXywgaSkgPT4gaSkuZmlsdGVyKChpKSA9PiAhdHJhaWxNYXAuaGFzKGkpKSxcbiAgICApO1xuICAgIGNvbnN0IGRlY295U2V0ID0gbmV3IFNldDxudW1iZXI+KG5vblRyYWlsSW5kaWNlcy5zbGljZSgwLCBNYXRoLm1pbihkZWNveUNvdW50LCBub25UcmFpbEluZGljZXMubGVuZ3RoKSkpO1xuICAgIGNvbnN0IGdvbGRlbklkeCA9XG4gICAgICBoYXNHb2xkZW4gJiYgbm9uVHJhaWxJbmRpY2VzLmxlbmd0aCA+IGRlY295U2V0LnNpemUgPyBub25UcmFpbEluZGljZXNbZGVjb3lTZXQuc2l6ZV0gOiAtMTtcblxuICAgIHRpbGVzID0gQXJyYXkuZnJvbSh7IGxlbmd0aDogdG90YWxUaWxlcyB9LCAoXywgaWR4KSA9PiB7XG4gICAgICBjb25zdCB0U3RlcCA9IHRyYWlsTWFwLmdldChpZHgpID8/IDA7XG4gICAgICBjb25zdCBpc0RlY295ID0gZGVjb3lTZXQuaGFzKGlkeCk7XG4gICAgICBjb25zdCBpc0dvbGRlbiA9IGlkeCA9PT0gZ29sZGVuSWR4O1xuICAgICAgbGV0IGl0ZW1LZXk6IEl0ZW1LZXkgPSBzaHVmZmxlZEl0ZW1zW2lkeCAlIHNodWZmbGVkSXRlbXMubGVuZ3RoXTtcbiAgICAgIGlmICh0U3RlcCA9PT0gdHJhaWxMZW5ndGgpIHtcbiAgICAgICAgaXRlbUtleSA9ICdpdGVtX2dvbGRlbl90cmVhdCc7XG4gICAgICB9IGVsc2UgaWYgKHRTdGVwID4gMCkge1xuICAgICAgICBpdGVtS2V5ID0gc2h1ZmZsZWRJdGVtc1sodFN0ZXAgLSAxKSAlIHNodWZmbGVkSXRlbXMubGVuZ3RoXTtcbiAgICAgIH0gZWxzZSBpZiAoaXNEZWNveSkge1xuICAgICAgICBpdGVtS2V5ID0gJ2l0ZW1fZGVjb3knO1xuICAgICAgfSBlbHNlIGlmIChpc0dvbGRlbikge1xuICAgICAgICBpdGVtS2V5ID0gJ2l0ZW1fZ29sZGVuX3RyZWF0JztcbiAgICAgIH1cbiAgICAgIHJldHVybiB7XG4gICAgICAgIGlkOiBpZHgsXG4gICAgICAgIHJvdzogTWF0aC5mbG9vcihpZHggLyBjb2xzKSxcbiAgICAgICAgY29sOiBpZHggJSBjb2xzLFxuICAgICAgICBpdGVtS2V5LFxuICAgICAgICBpc0RlY295LFxuICAgICAgICBpc0dvbGRlbixcbiAgICAgICAgdHJhaWxJbmRleDogdFN0ZXAsXG4gICAgICAgIGlzU2hvcHBpbmdUYXJnZXQ6IGZhbHNlLFxuICAgICAgfTtcbiAgICB9KTtcblxuICAgIHBhdGllbmNlU3RlcHMgPSB0cmFpbExlbmd0aCArIE1hdGgubWF4KDUsIDcgLSBNYXRoLmZsb29yKGRpZmZpY3VsdHlUaWVyIC8gNCkpO1xuICAgIHBlZWtEdXJhdGlvbk1zID0gTWF0aC5taW4oNTIwMCwgMzIwMCArIHRyYWlsTGVuZ3RoICogMzIwKTtcbiAgfSBlbHNlIHtcbiAgICAvLyAnc2hvcHBpbmcnIFx1MjAxNCBDb3p5IFRhcmdldCBIdW50XG4gICAgY29uc3QgdGFyZ2V0Q291bnQgPSBNYXRoLm1pbig1LCAzICsgTWF0aC5mbG9vcihkaWZmaWN1bHR5VGllciAvIDMpKTtcbiAgICBzaG9wcGluZ1RhcmdldHMgPSBzaHVmZmxlZEl0ZW1zLnNsaWNlKDAsIHRhcmdldENvdW50KTtcblxuICAgIGNvbnN0IGZpbGxlckl0ZW1zID0gc2h1ZmZsZWRJdGVtcy5zbGljZSh0YXJnZXRDb3VudCk7XG4gICAgY29uc3Qgc2xvdExpc3Q6IEFycmF5PHsgaXRlbUtleTogSXRlbUtleTsgaXNEZWNveTogYm9vbGVhbjsgaXNHb2xkZW46IGJvb2xlYW47IGlzVGFyZ2V0OiBib29sZWFuIH0+ID0gW107XG5cbiAgICBmb3IgKGNvbnN0IHRhcmdldCBvZiBzaG9wcGluZ1RhcmdldHMpIHtcbiAgICAgIHNsb3RMaXN0LnB1c2goeyBpdGVtS2V5OiB0YXJnZXQsIGlzRGVjb3k6IGZhbHNlLCBpc0dvbGRlbjogZmFsc2UsIGlzVGFyZ2V0OiB0cnVlIH0pO1xuICAgIH1cbiAgICBpZiAoaGFzR29sZGVuICYmIHNsb3RMaXN0Lmxlbmd0aCA8IHRvdGFsVGlsZXMpIHtcbiAgICAgIHNsb3RMaXN0LnB1c2goeyBpdGVtS2V5OiAnaXRlbV9nb2xkZW5fdHJlYXQnLCBpc0RlY295OiBmYWxzZSwgaXNHb2xkZW46IHRydWUsIGlzVGFyZ2V0OiBmYWxzZSB9KTtcbiAgICB9XG4gICAgZm9yIChsZXQgZCA9IDA7IGQgPCBkZWNveUNvdW50ICYmIHNsb3RMaXN0Lmxlbmd0aCA8IHRvdGFsVGlsZXM7IGQrKykge1xuICAgICAgc2xvdExpc3QucHVzaCh7IGl0ZW1LZXk6ICdpdGVtX2RlY295JywgaXNEZWNveTogdHJ1ZSwgaXNHb2xkZW46IGZhbHNlLCBpc1RhcmdldDogZmFsc2UgfSk7XG4gICAgfVxuICAgIGxldCBmSWR4ID0gMDtcbiAgICB3aGlsZSAoc2xvdExpc3QubGVuZ3RoIDwgdG90YWxUaWxlcykge1xuICAgICAgY29uc3QgZmlsbGVyID0gZmlsbGVySXRlbXMubGVuZ3RoID4gMCA/IGZpbGxlckl0ZW1zW2ZJZHggJSBmaWxsZXJJdGVtcy5sZW5ndGhdIDogJ2l0ZW1fdGVhY3VwJztcbiAgICAgIHNsb3RMaXN0LnB1c2goeyBpdGVtS2V5OiBmaWxsZXIsIGlzRGVjb3k6IGZhbHNlLCBpc0dvbGRlbjogZmFsc2UsIGlzVGFyZ2V0OiBmYWxzZSB9KTtcbiAgICAgIGZJZHgrKztcbiAgICB9XG5cbiAgICBjb25zdCBwbGFjZWQgPSBzaHVmZmxlKHNsb3RMaXN0KTtcbiAgICB0aWxlcyA9IHBsYWNlZC5tYXAoKGVudHJ5LCBpZHgpID0+ICh7XG4gICAgICBpZDogaWR4LFxuICAgICAgcm93OiBNYXRoLmZsb29yKGlkeCAvIGNvbHMpLFxuICAgICAgY29sOiBpZHggJSBjb2xzLFxuICAgICAgaXRlbUtleTogZW50cnkuaXRlbUtleSxcbiAgICAgIGlzRGVjb3k6IGVudHJ5LmlzRGVjb3ksXG4gICAgICBpc0dvbGRlbjogZW50cnkuaXNHb2xkZW4sXG4gICAgICB0cmFpbEluZGV4OiAwLFxuICAgICAgaXNTaG9wcGluZ1RhcmdldDogZW50cnkuaXNUYXJnZXQsXG4gICAgfSkpO1xuXG4gICAgcGF0aWVuY2VTdGVwcyA9IHRhcmdldENvdW50ICsgTWF0aC5tYXgoNiwgOCAtIE1hdGguZmxvb3IoZGlmZmljdWx0eVRpZXIgLyA0KSk7XG4gICAgcGVla0R1cmF0aW9uTXMgPSBNYXRoLm1pbig1MDAwLCAzMjAwICsgdGFyZ2V0Q291bnQgKiAzNTApO1xuICB9XG5cbiAgY29uc3QgdHJhcEludGVydmFsTXMgPSBNYXRoLm1heCg2NTAwLCAxMjUwMCAtIGRpZmZpY3VsdHlUaWVyICogNjAwKTtcblxuICByZXR1cm4ge1xuICAgIHJvdW5kTnVtYmVyLFxuICAgIGRpZmZpY3VsdHlUaWVyLFxuICAgIHNldHRpbmc6IHNldHRpbmdEZWYua2V5LFxuICAgIHNldHRpbmdMYWJlbDogZ2V0U2V0dGluZ0xhYmVsKHNldHRpbmdEZWYua2V5KSxcbiAgICBiZ0tleTogc2V0dGluZ0RlZi5iZ0tleSxcbiAgICBtb2RlLFxuICAgIG1vZGVMYWJlbDogZ2V0TW9kZUxhYmVsKG1vZGUpLFxuICAgIG9iamVjdGl2ZVRleHQ6IGdldE9iamVjdGl2ZVRleHQobW9kZSwgdHJhaWxMZW5ndGgpLFxuICAgIHJvd3MsXG4gICAgY29scyxcbiAgICBwYXRpZW5jZVN0ZXBzLFxuICAgIHBlZWtEdXJhdGlvbk1zLFxuICAgIHR3aXN0cyxcbiAgICB0aWxlcyxcbiAgICBzaG9wcGluZ1RhcmdldHMsXG4gICAgdHJhaWxMZW5ndGgsXG4gICAgdHJhcEludGVydmFsTXMsXG4gIH07XG59XG4iLCAiaW1wb3J0IHsgbG9hZFN0YXRlLCBzYXZlU3RhdGUsIHJlZ2lzdGVyQXV0b1NhdmUgfSBmcm9tICdAcGlsbG93Zm9ydC93ZWIta2l0L3BsYXRmb3JtJztcbmltcG9ydCB7IGZvcm1hdFRvZGF5TGVhZGVyYm9hcmRTdWJ0aXRsZSwgZ2V0TGFuZywgdCB9IGZyb20gJy4vaTE4bic7XG5pbXBvcnQgdHlwZSB7IExlYWRlcmJvYXJkRW50cnksIFBsYXllclJlY29yZCB9IGZyb20gJy4vdHlwZXMnO1xuXG5jb25zdCBSRUNPUkRfS0VZID0gJ3NoaWh0enVfZ2FyZGVuX3JlY29yZF92MSc7XG5cbmV4cG9ydCBjb25zdCBERUZBVUxUX1JFQ09SRDogUGxheWVyUmVjb3JkID0ge1xuICBzY2hlbWFWZXJzaW9uOiAxLFxuICBuaWNrbmFtZTogJycsXG4gIGJlc3RTdHJlYWs6IDAsXG4gIGJlc3RTY29yZTogMCxcbiAgdG90YWxSb3VuZHNDbGVhcmVkOiAwLFxuICB0b3RhbFJlbWFpbmluZ1N0ZXBzOiAwLFxuICBoYXNTZWVuVHV0b3JpYWw6IGZhbHNlLFxufTtcblxuY29uc3QgUklWQUxfUk9TVEVSX0VOID0gW1xuICAnTWFyZ2FyZXQgSC4nLFxuICAnQXJ0aHVyIEIuJyxcbiAgJ0V2ZWx5biBLLicsXG4gICdIYXJvbGQgVy4nLFxuICAnQmVhdHJpY2UgTS4nLFxuICAnV2FsdGVyIEMuJyxcbiAgJ0Rvcm90aHkgUC4nLFxuICAnR2VvcmdlIFIuJyxcbiAgJ0NsYXJhIFMuJyxcbiAgJ1N0YW5sZXkgVC4nLFxuXTtcblxuY29uc3QgUklWQUxfUk9TVEVSX1pIID0gW1xuICAnXHU2Nzk3XHU5NjNGXHU1OUU4JyxcbiAgJ1x1OTY0OFx1NTNENFx1NTNENCcsXG4gICdcdTU0NjhcdTU5NzZcdTU5NzYnLFxuICAnXHU4MkNGXHU1QzBGXHU2RUUxJyxcbiAgJ1x1OTg3RVx1NzIzN1x1NzIzNycsXG4gICdcdTZDODhcdTZFMDVcdTc5QkUnLFxuICAnXHU5NjQ2XHU2RjJCXHU2RjJCJyxcbiAgJ1x1NzY3RFx1ODMzNlx1NTQxQicsXG4gICdcdTU1MTBcdTVDMEZcdTZBNTgnLFxuICAnXHU4QkI4XHU3N0U1XHU3OUNCJyxcbl07XG5cbmV4cG9ydCBmdW5jdGlvbiBzYW5pdGl6ZU5pY2tuYW1lKHJhdzogdW5rbm93bik6IHN0cmluZyB7XG4gIGlmICh0eXBlb2YgcmF3ICE9PSAnc3RyaW5nJykgcmV0dXJuICcnO1xuICBjb25zdCBjbGVhbmVkID0gcmF3LnJlcGxhY2UoL1teXFxwe0x9XFxwe059IF8uLV0vZ3UsICcnKS50cmltKCkuc2xpY2UoMCwgMTQpO1xuICByZXR1cm4gY2xlYW5lZDtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldERpc3BsYXlOaWNrbmFtZShyZWNvcmQ6IFBsYXllclJlY29yZCk6IHN0cmluZyB7XG4gIGNvbnN0IGNsZWFuID0gc2FuaXRpemVOaWNrbmFtZShyZWNvcmQubmlja25hbWUpO1xuICByZXR1cm4gY2xlYW4ubGVuZ3RoID4gMCA/IGNsZWFuIDogdCgnZGVmYXVsdE5pY2tuYW1lJyk7XG59XG5cbmV4cG9ydCBhc3luYyBmdW5jdGlvbiBsb2FkUGxheWVyUmVjb3JkKCk6IFByb21pc2U8UGxheWVyUmVjb3JkPiB7XG4gIGNvbnN0IHJhdyA9IGF3YWl0IGxvYWRTdGF0ZTxQYXJ0aWFsPFBsYXllclJlY29yZD4gfCBudWxsPihSRUNPUkRfS0VZLCBudWxsKTtcbiAgaWYgKCFyYXcgfHwgdHlwZW9mIHJhdyAhPT0gJ29iamVjdCcpIHtcbiAgICByZXR1cm4geyAuLi5ERUZBVUxUX1JFQ09SRCB9O1xuICB9XG4gIGNvbnN0IGNsZWFuZWROaWNrID0gc2FuaXRpemVOaWNrbmFtZShyYXcubmlja25hbWUpO1xuICByZXR1cm4ge1xuICAgIHNjaGVtYVZlcnNpb246IDEsXG4gICAgLy8gS2VlcCBsZWdhY3kgZGVmYXVsdCAnR2FyZGVuRnJpZW5kJyBhZGFwdGFibGUgdG8gY3VycmVudCBsYW5ndWFnZSB1bmxlc3MgY3VzdG9taXplZFxuICAgIG5pY2tuYW1lOiBjbGVhbmVkTmljayA9PT0gJ0dhcmRlbkZyaWVuZCcgPyAnJyA6IGNsZWFuZWROaWNrLFxuICAgIGJlc3RTdHJlYWs6IE51bWJlci5pc0Zpbml0ZShyYXcuYmVzdFN0cmVhaykgJiYgKHJhdy5iZXN0U3RyZWFrIGFzIG51bWJlcikgPj0gMCA/IE1hdGguZmxvb3IocmF3LmJlc3RTdHJlYWsgYXMgbnVtYmVyKSA6IDAsXG4gICAgYmVzdFNjb3JlOiBOdW1iZXIuaXNGaW5pdGUocmF3LmJlc3RTY29yZSkgJiYgKHJhdy5iZXN0U2NvcmUgYXMgbnVtYmVyKSA+PSAwID8gTWF0aC5mbG9vcihyYXcuYmVzdFNjb3JlIGFzIG51bWJlcikgOiAwLFxuICAgIHRvdGFsUm91bmRzQ2xlYXJlZDogTnVtYmVyLmlzRmluaXRlKHJhdy50b3RhbFJvdW5kc0NsZWFyZWQpICYmIChyYXcudG90YWxSb3VuZHNDbGVhcmVkIGFzIG51bWJlcikgPj0gMCA/IE1hdGguZmxvb3IocmF3LnRvdGFsUm91bmRzQ2xlYXJlZCBhcyBudW1iZXIpIDogMCxcbiAgICB0b3RhbFJlbWFpbmluZ1N0ZXBzOiBOdW1iZXIuaXNGaW5pdGUocmF3LnRvdGFsUmVtYWluaW5nU3RlcHMpICYmIChyYXcudG90YWxSZW1haW5pbmdTdGVwcyBhcyBudW1iZXIpID49IDAgPyBNYXRoLmZsb29yKHJhdy50b3RhbFJlbWFpbmluZ1N0ZXBzIGFzIG51bWJlcikgOiAwLFxuICAgIGhhc1NlZW5UdXRvcmlhbDogQm9vbGVhbihyYXcuaGFzU2VlblR1dG9yaWFsKSxcbiAgfTtcbn1cblxuZXhwb3J0IGFzeW5jIGZ1bmN0aW9uIHNhdmVQbGF5ZXJSZWNvcmQocmVjb3JkOiBQbGF5ZXJSZWNvcmQpOiBQcm9taXNlPHZvaWQ+IHtcbiAgYXdhaXQgc2F2ZVN0YXRlKFJFQ09SRF9LRVksIHtcbiAgICAuLi5yZWNvcmQsXG4gICAgbmlja25hbWU6IHNhbml0aXplTmlja25hbWUocmVjb3JkLm5pY2tuYW1lKSxcbiAgfSk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBiaW5kUmVjb3JkQXV0b1NhdmUoZ2V0UmVjb3JkOiAoKSA9PiBQbGF5ZXJSZWNvcmQpOiAoKSA9PiB2b2lkIHtcbiAgcmV0dXJuIHJlZ2lzdGVyQXV0b1NhdmUoXG4gICAgKCkgPT4gKHsgW1JFQ09SRF9LRVldOiBnZXRSZWNvcmQoKSB9KSxcbiAgICB7IGludGVydmFsTXM6IDEyMDAwIH0sXG4gICk7XG59XG5cbmV4cG9ydCBmdW5jdGlvbiBnZXRBdmVyYWdlU3RlcHMocmVjb3JkOiBQbGF5ZXJSZWNvcmQpOiBudW1iZXIge1xuICBpZiAocmVjb3JkLnRvdGFsUm91bmRzQ2xlYXJlZCA8PSAwKSByZXR1cm4gMDtcbiAgcmV0dXJuIE1hdGgucm91bmQoKHJlY29yZC50b3RhbFJlbWFpbmluZ1N0ZXBzIC8gcmVjb3JkLnRvdGFsUm91bmRzQ2xlYXJlZCkgKiAxMCkgLyAxMDtcbn1cblxuLyoqIERldGVybWluaXN0aWMgZGFpbHkgUFJORyBzbyB0b2RheSdzIHJpdmFsIGJvYXJkIGlzIHN0YWJsZSBhbGwgZGF5ICovXG5mdW5jdGlvbiBtdWxiZXJyeTMyKHNlZWQ6IG51bWJlcik6ICgpID0+IG51bWJlciB7XG4gIGxldCBhID0gc2VlZCA+Pj4gMDtcbiAgcmV0dXJuICgpID0+IHtcbiAgICBhIHw9IDA7XG4gICAgYSA9IChhICsgMHg2ZDJiNzlmNSkgfCAwO1xuICAgIGxldCB0ID0gTWF0aC5pbXVsKGEgXiAoYSA+Pj4gMTUpLCAxIHwgYSk7XG4gICAgdCA9ICh0ICsgTWF0aC5pbXVsKHQgXiAodCA+Pj4gNyksIDYxIHwgdCkpIF4gdDtcbiAgICByZXR1cm4gKCh0IF4gKHQgPj4+IDE0KSkgPj4+IDApIC8gNDI5NDk2NzI5NjtcbiAgfTtcbn1cblxuZXhwb3J0IGZ1bmN0aW9uIGdldFRvZGF5TGFiZWwoKTogc3RyaW5nIHtcbiAgcmV0dXJuIGZvcm1hdFRvZGF5TGVhZGVyYm9hcmRTdWJ0aXRsZSgpO1xufVxuXG5leHBvcnQgZnVuY3Rpb24gYnVpbGREYWlseUxlYWRlcmJvYXJkKFxuICByZWNvcmQ6IFBsYXllclJlY29yZCxcbiAgbGl2ZVN0cmVhazogbnVtYmVyLFxuICBsaXZlU2NvcmU6IG51bWJlcixcbiAgbGl2ZUF2Z1N0ZXBzOiBudW1iZXIsXG4pOiBMZWFkZXJib2FyZEVudHJ5W10ge1xuICBjb25zdCBub3cgPSBuZXcgRGF0ZSgpO1xuICBjb25zdCBkYXlTZWVkID0gbm93LmdldEZ1bGxZZWFyKCkgKiAxMDAwMCArIChub3cuZ2V0TW9udGgoKSArIDEpICogMTAwICsgbm93LmdldERhdGUoKTtcbiAgY29uc3QgcmFuZCA9IG11bGJlcnJ5MzIoZGF5U2VlZCk7XG4gIGNvbnN0IHJvc3RlciA9IGdldExhbmcoKSA9PT0gJ3poJyA/IFJJVkFMX1JPU1RFUl9aSCA6IFJJVkFMX1JPU1RFUl9FTjtcblxuICBjb25zdCBlbnRyaWVzOiBMZWFkZXJib2FyZEVudHJ5W10gPSByb3N0ZXIubWFwKChuYW1lLCBpZHgpID0+IHtcbiAgICAvLyBTcHJlYWQgc3RyZWFrcyByZWFsaXN0aWNhbGx5IGZyb20gMiB0byAxMSBzbyBwbGF5ZXJzIHF1aWNrbHkgY2xpbWIgdGhlIGNoYXJ0IVxuICAgIGNvbnN0IGJhc2VTdHJlYWsgPSBNYXRoLm1heCgxLCAxMCAtIGlkeCArIE1hdGguZmxvb3IoKHJhbmQoKSAtIDAuMzUpICogMykpO1xuICAgIGNvbnN0IGF2Z1N0ZXBzID0gTWF0aC5yb3VuZCgoMi40ICsgcmFuZCgpICogNS4yKSAqIDEwKSAvIDEwO1xuICAgIGNvbnN0IHNjb3JlID0gTWF0aC5yb3VuZChiYXNlU3RyZWFrICogKDI4MCArIGF2Z1N0ZXBzICogMzggKyByYW5kKCkgKiA5MCkpO1xuICAgIHJldHVybiB7IG5hbWUsIHN0cmVhazogYmFzZVN0cmVhaywgYXZnU3RlcHMsIHNjb3JlIH07XG4gIH0pO1xuXG4gIGNvbnN0IHBsYXllckJlc3RTdHJlYWsgPSBNYXRoLm1heChyZWNvcmQuYmVzdFN0cmVhaywgbGl2ZVN0cmVhayk7XG4gIGNvbnN0IHBsYXllckJlc3RTY29yZSA9IE1hdGgubWF4KHJlY29yZC5iZXN0U2NvcmUsIGxpdmVTY29yZSk7XG4gIGNvbnN0IHBsYXllckF2ZyA9IGxpdmVBdmdTdGVwcyA+IDAgPyBsaXZlQXZnU3RlcHMgOiBnZXRBdmVyYWdlU3RlcHMocmVjb3JkKTtcblxuICBlbnRyaWVzLnB1c2goe1xuICAgIG5hbWU6IGAke2dldERpc3BsYXlOaWNrbmFtZShyZWNvcmQpfSR7dCgneW91VGFnJyl9YCxcbiAgICBzdHJlYWs6IHBsYXllckJlc3RTdHJlYWssXG4gICAgYXZnU3RlcHM6IHBsYXllckF2ZyxcbiAgICBzY29yZTogcGxheWVyQmVzdFNjb3JlLFxuICAgIGlzUGxheWVyOiB0cnVlLFxuICB9KTtcblxuICBlbnRyaWVzLnNvcnQoKGEsIGIpID0+IHtcbiAgICBpZiAoYi5zdHJlYWsgIT09IGEuc3RyZWFrKSByZXR1cm4gYi5zdHJlYWsgLSBhLnN0cmVhaztcbiAgICBpZiAoYi5hdmdTdGVwcyAhPT0gYS5hdmdTdGVwcykgcmV0dXJuIGIuYXZnU3RlcHMgLSBhLmF2Z1N0ZXBzO1xuICAgIHJldHVybiBiLnNjb3JlIC0gYS5zY29yZTtcbiAgfSk7XG5cbiAgcmV0dXJuIGVudHJpZXM7XG59XG4iLCAiaW1wb3J0IHtcbiAgZm9ybWF0R2FtZU92ZXJTdWJ0aXRsZSxcbiAgZm9ybWF0Um91bmRDbGVhclN1YnRpdGxlLFxuICBmb3JtYXRTdHJlYWtWYWx1ZSxcbiAgZ2V0SXRlbUxhYmVsLFxuICBnZXRNb2RlTGFiZWwsXG4gIGdldE9iamVjdGl2ZVRleHQsXG4gIGdldFNldHRpbmdMYWJlbCxcbiAgZ2V0VHdpc3RMYWJlbCxcbiAgb25MYW5nQ2hhbmdlLFxuICB0LFxuICB0b2dnbGVMYW5nLFxufSBmcm9tICcuL2kxOG4nO1xuaW1wb3J0IHsgZ2V0QXZlcmFnZVN0ZXBzLCBnZXRUb2RheUxhYmVsLCBzYW5pdGl6ZU5pY2tuYW1lIH0gZnJvbSAnLi9zdG9yYWdlJztcbmltcG9ydCB0eXBlIHtcbiAgR2FtZU92ZXJEYXRhLFxuICBJdGVtS2V5LFxuICBMZWFkZXJib2FyZEVudHJ5LFxuICBQbGF5ZXJSZWNvcmQsXG4gIFJvdW5kQ29uZmlnLFxuICBSb3VuZFN1bW1hcnlEYXRhLFxufSBmcm9tICcuL3R5cGVzJztcblxuZXhwb3J0IGludGVyZmFjZSBVSUNhbGxiYWNrcyB7XG4gIG9uU3RhcnRHYW1lOiAoKSA9PiB2b2lkO1xuICBvbkJhcms6ICgpID0+IHZvaWQ7XG4gIG9uUmVhZHlTa2lwUGVlazogKCkgPT4gdm9pZDtcbiAgb25OZXh0Um91bmQ6ICgpID0+IHZvaWQ7XG4gIG9uUGxheUFnYWluOiAoKSA9PiB2b2lkO1xuICBvblRvZ2dsZU11dGU6ICgpID0+IGJvb2xlYW47XG4gIG9uU2F2ZU5pY2tuYW1lOiAobmlja25hbWU6IHN0cmluZykgPT4gdm9pZDtcbiAgb25SZXF1ZXN0TGVhZGVyYm9hcmQ6ICgpID0+IExlYWRlcmJvYXJkRW50cnlbXTtcbiAgb25DbG9zZVR1dG9yaWFsOiAoKSA9PiB2b2lkO1xuICBvbkxhbmd1YWdlQ2hhbmdlZD86ICgpID0+IHZvaWQ7XG59XG5cbmV4cG9ydCBjbGFzcyBHYXJkZW5VSSB7XG4gIHByaXZhdGUgY2I6IFVJQ2FsbGJhY2tzO1xuICBwcml2YXRlIGlzQ29hcnNlUG9pbnRlcjogYm9vbGVhbjtcbiAgcHJpdmF0ZSB0b2FzdFRpbWVyOiBudW1iZXIgfCBudWxsID0gbnVsbDtcbiAgcHJpdmF0ZSBsYXN0TXV0ZWQgPSBmYWxzZTtcbiAgcHJpdmF0ZSBsYXN0VHJhcEFjdGl2ZSA9IGZhbHNlO1xuICBwcml2YXRlIGxhc3RDb25maWc6IFJvdW5kQ29uZmlnIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgbGFzdEZvdW5kU2hvcHBpbmcgPSBuZXcgU2V0PEl0ZW1LZXk+KCk7XG4gIHByaXZhdGUgbGFzdFJvdW5kQ2xlYXJEYXRhOiBSb3VuZFN1bW1hcnlEYXRhIHwgbnVsbCA9IG51bGw7XG4gIHByaXZhdGUgbGFzdEdhbWVPdmVyRGF0YTogR2FtZU92ZXJEYXRhIHwgbnVsbCA9IG51bGw7XG5cbiAgLy8gRWxlbWVudHNcbiAgcHJpdmF0ZSB0aXRsZU92ZXJsYXkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndGl0bGUtb3ZlcmxheScpITtcbiAgcHJpdmF0ZSBodWRUb3AgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLXRvcCcpITtcbiAgcHJpdmF0ZSBodWRCb3R0b20gPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaHVkLWJvdHRvbScpITtcbiAgcHJpdmF0ZSBtb2RhbEhvd3RvID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ21vZGFsLWhvd3RvJykhO1xuICBwcml2YXRlIG1vZGFsUm91bmRDbGVhciA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdtb2RhbC1yb3VuZC1jbGVhcicpITtcbiAgcHJpdmF0ZSBtb2RhbEdhbWVPdmVyID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ21vZGFsLWdhbWVvdmVyJykhO1xuICBwcml2YXRlIG1vZGFsTGVhZGVyYm9hcmQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbW9kYWwtbGVhZGVyYm9hcmQnKSE7XG5cbiAgcHJpdmF0ZSB2YWxSb3VuZCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd2YWwtcm91bmQnKSE7XG4gIHByaXZhdGUgdmFsU3RlcHMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndmFsLXN0ZXBzJykhO1xuICBwcml2YXRlIHBpbGxTdGVwcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdwaWxsLXN0ZXBzJykhO1xuICBwcml2YXRlIHZhbFNjb3JlID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3ZhbC1zY29yZScpITtcbiAgcHJpdmF0ZSB2YWxTdHJlYWsgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndmFsLXN0cmVhaycpITtcbiAgcHJpdmF0ZSB2YWxTZXR0aW5nID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ3ZhbC1zZXR0aW5nJykhO1xuICBwcml2YXRlIHZhbE9iamVjdGl2ZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd2YWwtb2JqZWN0aXZlJykhO1xuICBwcml2YXRlIHZhbFRhcmdldHMgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndmFsLXRhcmdldHMnKSE7XG5cbiAgcHJpdmF0ZSBidG5TdGFydCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tc3RhcnQnKSBhcyBIVE1MQnV0dG9uRWxlbWVudDtcbiAgcHJpdmF0ZSBidG5CYXJrID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1iYXJrJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIHByaXZhdGUgYnRuUmVhZHkgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXJlYWR5JykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQ7XG4gIHByaXZhdGUgYnRuTXV0ZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tbXV0ZScpIGFzIEhUTUxCdXR0b25FbGVtZW50O1xuICBwcml2YXRlIGJ0bkxhbmdIdWQgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWxhbmctaHVkJykgYXMgSFRNTEJ1dHRvbkVsZW1lbnQgfCBudWxsO1xuICBwcml2YXRlIGJ0bkxhbmdUaXRsZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tbGFuZy10aXRsZScpIGFzIEhUTUxCdXR0b25FbGVtZW50IHwgbnVsbDtcbiAgcHJpdmF0ZSBzdGF0dXNUb2FzdCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdzdGF0dXMtdG9hc3QnKSE7XG5cbiAgcHJpdmF0ZSB0aXRsZUJlc3RTdHJlYWsgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndGl0bGUtYmVzdC1zdHJlYWsnKSE7XG4gIHByaXZhdGUgdGl0bGVBdmdTdGVwcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCd0aXRsZS1hdmctc3RlcHMnKSE7XG4gIHByaXZhdGUgdGl0bGVCZXN0U2NvcmUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgndGl0bGUtYmVzdC1zY29yZScpITtcblxuICBwcml2YXRlIHJjVGl0bGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgncmMtdGl0bGUnKSE7XG4gIHByaXZhdGUgcmNTdWJ0aXRsZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyYy1zdWJ0aXRsZScpITtcbiAgcHJpdmF0ZSByY1BvaW50cyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyYy1wb2ludHMnKSE7XG4gIHByaXZhdGUgcmNTdGVwcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyYy1zdGVwcycpITtcbiAgcHJpdmF0ZSByY1N0cmVhayA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyYy1zdHJlYWsnKSE7XG4gIHByaXZhdGUgcmNUb3RhbCA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdyYy10b3RhbCcpITtcblxuICBwcml2YXRlIGdvU3VidGl0bGUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnZ28tc3VidGl0bGUnKSE7XG4gIHByaXZhdGUgZ29TY29yZSA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdnby1zY29yZScpITtcbiAgcHJpdmF0ZSBnb1N0cmVhayA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdnby1zdHJlYWsnKSE7XG4gIHByaXZhdGUgZ29BdmdTdGVwcyA9IGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdnby1hdmctc3RlcHMnKSE7XG4gIHByaXZhdGUgZ29CZXN0U3RyZWFrID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2dvLWJlc3Qtc3RyZWFrJykhO1xuXG4gIHByaXZhdGUgbGJEYXRlTGFiZWwgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnbGItZGF0ZS1sYWJlbCcpITtcbiAgcHJpdmF0ZSBsYlRib2R5ID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2xiLXRib2R5JykhO1xuICBwcml2YXRlIGlucHV0Tmlja25hbWUgPSBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnaW5wdXQtbmlja25hbWUnKSBhcyBIVE1MSW5wdXRFbGVtZW50O1xuXG4gIHByaXZhdGUgaW5HYW1lcGxheSA9IGZhbHNlO1xuXG4gIGNvbnN0cnVjdG9yKGNhbGxiYWNrczogVUlDYWxsYmFja3MpIHtcbiAgICB0aGlzLmNiID0gY2FsbGJhY2tzO1xuICAgIHRoaXMuaXNDb2Fyc2VQb2ludGVyID0gd2luZG93Lm1hdGNoTWVkaWE/LignKHBvaW50ZXI6IGNvYXJzZSknKS5tYXRjaGVzID8/IGZhbHNlO1xuICAgIHRoaXMuYmluZEV2ZW50cygpO1xuICAgIHRoaXMuYXBwbHlTdGF0aWNUcmFuc2xhdGlvbnMoKTtcbiAgICB0aGlzLnVwZGF0ZUJhcmtMYWJlbChmYWxzZSk7XG5cbiAgICBvbkxhbmdDaGFuZ2UoKCkgPT4ge1xuICAgICAgdGhpcy5hcHBseVN0YXRpY1RyYW5zbGF0aW9ucygpO1xuICAgICAgdGhpcy5zZXRNdXRlZFZpc3VhbCh0aGlzLmxhc3RNdXRlZCk7XG4gICAgICB0aGlzLnVwZGF0ZUJhcmtMYWJlbCh0aGlzLmxhc3RUcmFwQWN0aXZlKTtcbiAgICAgIGlmICh0aGlzLmxhc3RDb25maWcpIHtcbiAgICAgICAgdGhpcy51cGRhdGVSb3VuZEJhbm5lcih0aGlzLmxhc3RDb25maWcsIHRoaXMubGFzdEZvdW5kU2hvcHBpbmcpO1xuICAgICAgfVxuICAgICAgaWYgKHRoaXMubGFzdFJvdW5kQ2xlYXJEYXRhICYmICF0aGlzLm1vZGFsUm91bmRDbGVhci5jbGFzc0xpc3QuY29udGFpbnMoJ2hpZGRlbicpKSB7XG4gICAgICAgIHRoaXMuc2hvd1JvdW5kQ2xlYXIodGhpcy5sYXN0Um91bmRDbGVhckRhdGEpO1xuICAgICAgfVxuICAgICAgaWYgKHRoaXMubGFzdEdhbWVPdmVyRGF0YSAmJiAhdGhpcy5tb2RhbEdhbWVPdmVyLmNsYXNzTGlzdC5jb250YWlucygnaGlkZGVuJykpIHtcbiAgICAgICAgdGhpcy5zaG93R2FtZU92ZXIodGhpcy5sYXN0R2FtZU92ZXJEYXRhKTtcbiAgICAgIH1cbiAgICAgIGlmICghdGhpcy5tb2RhbExlYWRlcmJvYXJkLmNsYXNzTGlzdC5jb250YWlucygnaGlkZGVuJykpIHtcbiAgICAgICAgdGhpcy5sYkRhdGVMYWJlbC50ZXh0Q29udGVudCA9IGdldFRvZGF5TGFiZWwoKTtcbiAgICAgICAgdGhpcy5yZW5kZXJMZWFkZXJib2FyZFJvd3ModGhpcy5jYi5vblJlcXVlc3RMZWFkZXJib2FyZCgpKTtcbiAgICAgIH1cbiAgICAgIHRoaXMuY2Iub25MYW5ndWFnZUNoYW5nZWQ/LigpO1xuICAgIH0pO1xuICB9XG5cbiAgcHJpdmF0ZSBzZXRUZXh0KGlkOiBzdHJpbmcsIHRleHQ6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IGVsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpO1xuICAgIGlmIChlbCkgZWwudGV4dENvbnRlbnQgPSB0ZXh0O1xuICB9XG5cbiAgcHJpdmF0ZSBzZXRIdG1sKGlkOiBzdHJpbmcsIGh0bWw6IHN0cmluZyk6IHZvaWQge1xuICAgIGNvbnN0IGVsID0gZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoaWQpO1xuICAgIGlmIChlbCkgZWwuaW5uZXJIVE1MID0gaHRtbDtcbiAgfVxuXG4gIHB1YmxpYyBhcHBseVN0YXRpY1RyYW5zbGF0aW9ucygpOiB2b2lkIHtcbiAgICBkb2N1bWVudC50aXRsZSA9IHQoJ2dhbWVUaXRsZScpO1xuICAgIGRvY3VtZW50LmRvY3VtZW50RWxlbWVudC5sYW5nID0gZG9jdW1lbnQuZG9jdW1lbnRFbGVtZW50LmxhbmcgfHwgJ3poLUNOJztcblxuICAgIC8vIFRpdGxlIHNjcmVlblxuICAgIHRoaXMuc2V0VGV4dCgndGl0bGUtaGVhZGluZycsIHQoJ2dhbWVUaXRsZScpKTtcbiAgICB0aGlzLnNldFRleHQoJ3RpdGxlLXN1YnRpdGxlJywgdCgndGl0bGVTdWJ0aXRsZScpKTtcbiAgICB0aGlzLnNldFRleHQoJ2xhYmVsLXRpdGxlLWJlc3Qtc3RyZWFrJywgdCgnYmVzdFN0cmVhaycpKTtcbiAgICB0aGlzLnNldFRleHQoJ2xhYmVsLXRpdGxlLWF2Zy1zdGVwcycsIHQoJ2F2Z1N0ZXBzTGVmdCcpKTtcbiAgICB0aGlzLnNldFRleHQoJ2xhYmVsLXRpdGxlLWJlc3Qtc2NvcmUnLCB0KCdiZXN0U2NvcmUnKSk7XG4gICAgdGhpcy5idG5TdGFydC50ZXh0Q29udGVudCA9IHQoJ3BsYXlFbmRsZXNzJyk7XG4gICAgdGhpcy5zZXRUZXh0KCdidG4tdGl0bGUtcmFua3MnLCB0KCdsZWFkZXJib2FyZCcpKTtcbiAgICB0aGlzLnNldFRleHQoJ2J0bi10aXRsZS1ob3d0bycsIHQoJ2hvd1RvUGxheScpKTtcblxuICAgIC8vIFRvcCBIVURcbiAgICB0aGlzLnNldFRleHQoJ2xhYmVsLWh1ZC1yb3VuZCcsIHQoJ2h1ZFJvdW5kJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnbGFiZWwtaHVkLXN0ZXBzJywgdCgnaHVkU3RlcHNMZWZ0JykpO1xuICAgIHRoaXMuc2V0VGV4dCgnbGFiZWwtaHVkLXNjb3JlJywgdCgnaHVkU2NvcmUnKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdsYWJlbC1odWQtc3RyZWFrJywgdCgnaHVkU3RyZWFrJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnYnRuLWxlYWRlcmJvYXJkJywgdCgnYnRuUmFua3MnKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdidG4taG93dG8nLCB0KCdidG5HdWlkZScpKTtcbiAgICB0aGlzLmJ0blJlYWR5LnRleHRDb250ZW50ID0gdCgnYnRuUmVhZHknKTtcblxuICAgIC8vIExhbmd1YWdlIHRvZ2dsZSBidXR0b25zXG4gICAgY29uc3QgbGFuZ0xhYmVsID0gYFx1RDgzQ1x1REYxMCAke3QoJ2J0bkxhbmdUb2dnbGUnKX1gO1xuICAgIGlmICh0aGlzLmJ0bkxhbmdIdWQpIHtcbiAgICAgIHRoaXMuYnRuTGFuZ0h1ZC50ZXh0Q29udGVudCA9IGxhbmdMYWJlbDtcbiAgICAgIHRoaXMuYnRuTGFuZ0h1ZC50aXRsZSA9IHQoJ2J0bkxhbmdBcmlhJyk7XG4gICAgICB0aGlzLmJ0bkxhbmdIdWQuc2V0QXR0cmlidXRlKCdhcmlhLWxhYmVsJywgdCgnYnRuTGFuZ0FyaWEnKSk7XG4gICAgfVxuICAgIGlmICh0aGlzLmJ0bkxhbmdUaXRsZSkge1xuICAgICAgdGhpcy5idG5MYW5nVGl0bGUudGV4dENvbnRlbnQgPSBsYW5nTGFiZWw7XG4gICAgICB0aGlzLmJ0bkxhbmdUaXRsZS50aXRsZSA9IHQoJ2J0bkxhbmdBcmlhJyk7XG4gICAgICB0aGlzLmJ0bkxhbmdUaXRsZS5zZXRBdHRyaWJ1dGUoJ2FyaWEtbGFiZWwnLCB0KCdidG5MYW5nQXJpYScpKTtcbiAgICB9XG5cbiAgICAvLyBIb3ctdG8tcGxheSBtb2RhbFxuICAgIHRoaXMuc2V0VGV4dCgnaG93dG8tdGl0bGUnLCB0KCdob3dUb1RpdGxlJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnaG93dG8tc3VidGl0bGUnLCB0KCdob3dUb1N1YnRpdGxlJykpO1xuICAgIHRoaXMuc2V0SHRtbCgnaG93dG8tc3RlcC0xJywgYDxzdHJvbmc+JHt0KCdob3dUb1N0ZXAxVGl0bGUnKX08L3N0cm9uZz4gJHt0KCdob3dUb1N0ZXAxQm9keScpfWApO1xuICAgIHRoaXMuc2V0SHRtbCgnaG93dG8tc3RlcC0yJywgYDxzdHJvbmc+JHt0KCdob3dUb1N0ZXAyVGl0bGUnKX08L3N0cm9uZz4gJHt0KCdob3dUb1N0ZXAyQm9keScpfWApO1xuICAgIHRoaXMuc2V0SHRtbCgnaG93dG8tc3RlcC0zJywgYDxzdHJvbmc+JHt0KCdob3dUb1N0ZXAzVGl0bGUnKX08L3N0cm9uZz4gJHt0KCdob3dUb1N0ZXAzQm9keScpfWApO1xuICAgIHRoaXMuc2V0SHRtbCgnaG93dG8tc3RlcC00JywgYDxzdHJvbmc+JHt0KCdob3dUb1N0ZXA0VGl0bGUnKX08L3N0cm9uZz4gJHt0KCdob3dUb1N0ZXA0Qm9keScpfWApO1xuICAgIHRoaXMuc2V0VGV4dCgnYnRuLWNsb3NlLWhvd3RvJywgdCgnYnRuQ2xvc2VIb3dUbycpKTtcblxuICAgIC8vIFJvdW5kIGNsZWFyIG1vZGFsXG4gICAgdGhpcy5zZXRUZXh0KCdsYWJlbC1yYy1wb2ludHMnLCB0KCdyY1BvaW50c0xhYmVsJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnbGFiZWwtcmMtc3RlcHMnLCB0KCdyY1N0ZXBzTGFiZWwnKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdsYWJlbC1yYy1zdHJlYWsnLCB0KCdyY1N0cmVha0xhYmVsJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnbGFiZWwtcmMtdG90YWwnLCB0KCdyY1RvdGFsTGFiZWwnKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdidG4tbmV4dC1yb3VuZCcsIHQoJ2J0bk5leHRSb3VuZCcpKTtcbiAgICB0aGlzLnNldFRleHQoJ2J0bi1yYy1yYW5rcycsIHQoJ2J0blJhbmtzJykpO1xuXG4gICAgLy8gR2FtZSBvdmVyIG1vZGFsXG4gICAgdGhpcy5zZXRUZXh0KCdnby10aXRsZScsIHQoJ2dvVGl0bGUnKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdsYWJlbC1nby1zY29yZScsIHQoJ2dvU2NvcmVMYWJlbCcpKTtcbiAgICB0aGlzLnNldFRleHQoJ2xhYmVsLWdvLXN0cmVhaycsIHQoJ2dvU3RyZWFrTGFiZWwnKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdsYWJlbC1nby1hdmctc3RlcHMnLCB0KCdnb0F2Z1N0ZXBzTGFiZWwnKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdsYWJlbC1nby1iZXN0LXN0cmVhaycsIHQoJ2dvQmVzdFN0cmVha0xhYmVsJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnYnRuLXBsYXktYWdhaW4nLCB0KCdidG5QbGF5QWdhaW4nKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdidG4tZ28tcmFua3MnLCB0KCdidG5EYWlseUxlYWRlcmJvYXJkJykpO1xuXG4gICAgLy8gTGVhZGVyYm9hcmQgbW9kYWxcbiAgICB0aGlzLnNldFRleHQoJ2xiLXRpdGxlJywgdCgnbGJUaXRsZScpKTtcbiAgICB0aGlzLnNldFRleHQoJ2xhYmVsLW5pY2tuYW1lJywgdCgnbGJZb3VyTmlja25hbWUnKSk7XG4gICAgdGhpcy5pbnB1dE5pY2tuYW1lLnBsYWNlaG9sZGVyID0gdCgnZGVmYXVsdE5pY2tuYW1lJyk7XG4gICAgdGhpcy5zZXRUZXh0KCdidG4tc2F2ZS1uaWNrJywgdCgnbGJTYXZlJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnbGItY29sLXBsYXllcicsIHQoJ2xiQ29sUGxheWVyJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnbGItY29sLXN0cmVhaycsIHQoJ2xiQ29sU3RyZWFrJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnbGItY29sLWF2Zy1zdGVwcycsIHQoJ2xiQ29sQXZnU3RlcHMnKSk7XG4gICAgdGhpcy5zZXRUZXh0KCdsYi1jb2wtc2NvcmUnLCB0KCdsYkNvbFNjb3JlJykpO1xuICAgIHRoaXMuc2V0VGV4dCgnYnRuLWNsb3NlLWxiJywgdCgnYnRuQmFja1RvR2FyZGVuJykpO1xuICB9XG5cbiAgcHJpdmF0ZSBiaW5kRXZlbnRzKCk6IHZvaWQge1xuICAgIHRoaXMuYnRuU3RhcnQuYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB0aGlzLmNiLm9uU3RhcnRHYW1lKCkpO1xuXG4gICAgY29uc3QgaGFuZGxlTGFuZ1RvZ2dsZSA9ICgpID0+IHtcbiAgICAgIHRvZ2dsZUxhbmcoKTtcbiAgICB9O1xuICAgIHRoaXMuYnRuTGFuZ0h1ZD8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBoYW5kbGVMYW5nVG9nZ2xlKTtcbiAgICB0aGlzLmJ0bkxhbmdUaXRsZT8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCBoYW5kbGVMYW5nVG9nZ2xlKTtcblxuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tdGl0bGUtcmFua3MnKT8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB0aGlzLm9wZW5MZWFkZXJib2FyZCgpKTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXRpdGxlLWhvd3RvJyk/LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4gdGhpcy5vcGVuSG93VG8oKSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLWxlYWRlcmJvYXJkJyk/LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4gdGhpcy5vcGVuTGVhZGVyYm9hcmQoKSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1ob3d0bycpPy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHRoaXMub3Blbkhvd1RvKCkpO1xuICAgIHRoaXMuYnRuTXV0ZS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIGNvbnN0IG11dGVkID0gdGhpcy5jYi5vblRvZ2dsZU11dGUoKTtcbiAgICAgIHRoaXMuc2V0TXV0ZWRWaXN1YWwobXV0ZWQpO1xuICAgIH0pO1xuXG4gICAgdGhpcy5idG5CYXJrLmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4gdGhpcy5jYi5vbkJhcmsoKSk7XG4gICAgdGhpcy5idG5SZWFkeS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHRoaXMuY2Iub25SZWFkeVNraXBQZWVrKCkpO1xuXG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1jbG9zZS1ob3d0bycpPy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMubW9kYWxIb3d0by5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICAgIHRoaXMuc3luY0h1ZFZpc2liaWxpdHkoKTtcbiAgICAgIHRoaXMuY2Iub25DbG9zZVR1dG9yaWFsKCk7XG4gICAgfSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLW5leHQtcm91bmQnKT8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLm1vZGFsUm91bmRDbGVhci5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICAgIHRoaXMuc3luY0h1ZFZpc2liaWxpdHkoKTtcbiAgICAgIHRoaXMuY2Iub25OZXh0Um91bmQoKTtcbiAgICB9KTtcbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXJjLXJhbmtzJyk/LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4gdGhpcy5vcGVuTGVhZGVyYm9hcmQoKSk7XG5cbiAgICBkb2N1bWVudC5nZXRFbGVtZW50QnlJZCgnYnRuLXBsYXktYWdhaW4nKT8uYWRkRXZlbnRMaXN0ZW5lcignY2xpY2snLCAoKSA9PiB7XG4gICAgICB0aGlzLm1vZGFsR2FtZU92ZXIuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgICB0aGlzLnN5bmNIdWRWaXNpYmlsaXR5KCk7XG4gICAgICB0aGlzLmNiLm9uUGxheUFnYWluKCk7XG4gICAgfSk7XG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1nby1yYW5rcycpPy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHRoaXMub3BlbkxlYWRlcmJvYXJkKCkpO1xuXG4gICAgZG9jdW1lbnQuZ2V0RWxlbWVudEJ5SWQoJ2J0bi1jbG9zZS1sYicpPy5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcbiAgICAgIHRoaXMubW9kYWxMZWFkZXJib2FyZC5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICAgIHRoaXMuc3luY0h1ZFZpc2liaWxpdHkoKTtcbiAgICB9KTtcblxuICAgIGNvbnN0IHNhdmVOaWNrID0gKCkgPT4ge1xuICAgICAgY29uc3QgdmFsID0gdGhpcy5pbnB1dE5pY2tuYW1lLnZhbHVlLnRyaW0oKTtcbiAgICAgIHRoaXMuY2Iub25TYXZlTmlja25hbWUodmFsKTtcbiAgICAgIHRoaXMucmVuZGVyTGVhZGVyYm9hcmRSb3dzKHRoaXMuY2Iub25SZXF1ZXN0TGVhZGVyYm9hcmQoKSk7XG4gICAgICB0aGlzLnNob3dUb2FzdCh0KCd0b2FzdE5pY2tuYW1lU2F2ZWQnKSwgMTYwMCk7XG4gICAgfTtcblxuICAgIGRvY3VtZW50LmdldEVsZW1lbnRCeUlkKCdidG4tc2F2ZS1uaWNrJyk/LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgc2F2ZU5pY2spO1xuXG4gICAgdGhpcy5pbnB1dE5pY2tuYW1lLmFkZEV2ZW50TGlzdGVuZXIoJ2tleWRvd24nLCAoZSkgPT4ge1xuICAgICAgZS5zdG9wUHJvcGFnYXRpb24oKTtcbiAgICAgIGlmIChlLmtleSA9PT0gJ0VudGVyJykge1xuICAgICAgICBzYXZlTmljaygpO1xuICAgICAgfVxuICAgIH0pO1xuICB9XG5cbiAgcHVibGljIHNldE11dGVkVmlzdWFsKG11dGVkOiBib29sZWFuKTogdm9pZCB7XG4gICAgdGhpcy5sYXN0TXV0ZWQgPSBtdXRlZDtcbiAgICB0aGlzLmJ0bk11dGUudGV4dENvbnRlbnQgPSBtdXRlZCA/IHQoJ2J0bk11dGVkJykgOiB0KCdidG5Tb3VuZCcpO1xuICB9XG5cbiAgcHVibGljIHN5bmNUaXRsZVN0YXRzKHJlY29yZDogUGxheWVyUmVjb3JkKTogdm9pZCB7XG4gICAgdGhpcy50aXRsZUJlc3RTdHJlYWsudGV4dENvbnRlbnQgPSBTdHJpbmcocmVjb3JkLmJlc3RTdHJlYWspO1xuICAgIHRoaXMudGl0bGVBdmdTdGVwcy50ZXh0Q29udGVudCA9IGdldEF2ZXJhZ2VTdGVwcyhyZWNvcmQpLnRvRml4ZWQoMSk7XG4gICAgdGhpcy50aXRsZUJlc3RTY29yZS50ZXh0Q29udGVudCA9IHJlY29yZC5iZXN0U2NvcmUudG9Mb2NhbGVTdHJpbmcoKTtcbiAgICB0aGlzLmlucHV0Tmlja25hbWUudmFsdWUgPSBzYW5pdGl6ZU5pY2tuYW1lKHJlY29yZC5uaWNrbmFtZSk7XG4gIH1cblxuICBwcml2YXRlIHN5bmNIdWRWaXNpYmlsaXR5KCk6IHZvaWQge1xuICAgIGNvbnN0IHNob3dIdWQgPSB0aGlzLmluR2FtZXBsYXkgJiYgIXRoaXMuaXNNb2RhbE9wZW4oKTtcbiAgICB0aGlzLmh1ZFRvcC5jbGFzc0xpc3QudG9nZ2xlKCdoaWRkZW4nLCAhc2hvd0h1ZCk7XG4gICAgdGhpcy5odWRCb3R0b20uY2xhc3NMaXN0LnRvZ2dsZSgnaGlkZGVuJywgIXNob3dIdWQpO1xuICB9XG5cbiAgcHVibGljIHNob3dUaXRsZShyZWNvcmQ6IFBsYXllclJlY29yZCk6IHZvaWQge1xuICAgIHRoaXMuaW5HYW1lcGxheSA9IGZhbHNlO1xuICAgIHRoaXMuc3luY1RpdGxlU3RhdHMocmVjb3JkKTtcbiAgICB0aGlzLnRpdGxlT3ZlcmxheS5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICB0aGlzLm1vZGFsUm91bmRDbGVhci5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB0aGlzLm1vZGFsR2FtZU92ZXIuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgdGhpcy5zeW5jSHVkVmlzaWJpbGl0eSgpO1xuICB9XG5cbiAgcHVibGljIHNob3dHYW1lcGxheSgpOiB2b2lkIHtcbiAgICB0aGlzLmluR2FtZXBsYXkgPSB0cnVlO1xuICAgIHRoaXMudGl0bGVPdmVybGF5LmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgIHRoaXMubW9kYWxSb3VuZENsZWFyLmNsYXNzTGlzdC5hZGQoJ2hpZGRlbicpO1xuICAgIHRoaXMubW9kYWxHYW1lT3Zlci5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICB0aGlzLnN5bmNIdWRWaXNpYmlsaXR5KCk7XG4gIH1cblxuICBwdWJsaWMgb3Blbkhvd1RvKCk6IHZvaWQge1xuICAgIHRoaXMubW9kYWxIb3d0by5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICB0aGlzLnN5bmNIdWRWaXNpYmlsaXR5KCk7XG4gIH1cblxuICBwdWJsaWMgaXNNb2RhbE9wZW4oKTogYm9vbGVhbiB7XG4gICAgcmV0dXJuIChcbiAgICAgICF0aGlzLm1vZGFsSG93dG8uY2xhc3NMaXN0LmNvbnRhaW5zKCdoaWRkZW4nKSB8fFxuICAgICAgIXRoaXMubW9kYWxMZWFkZXJib2FyZC5jbGFzc0xpc3QuY29udGFpbnMoJ2hpZGRlbicpIHx8XG4gICAgICAhdGhpcy5tb2RhbFJvdW5kQ2xlYXIuY2xhc3NMaXN0LmNvbnRhaW5zKCdoaWRkZW4nKSB8fFxuICAgICAgIXRoaXMubW9kYWxHYW1lT3Zlci5jbGFzc0xpc3QuY29udGFpbnMoJ2hpZGRlbicpXG4gICAgKTtcbiAgfVxuXG4gIHB1YmxpYyB1cGRhdGVIdWRTdGF0cyhyb3VuZDogbnVtYmVyLCBzdGVwc0xlZnQ6IG51bWJlciwgc2NvcmU6IG51bWJlciwgc3RyZWFrOiBudW1iZXIpOiB2b2lkIHtcbiAgICB0aGlzLnZhbFJvdW5kLnRleHRDb250ZW50ID0gU3RyaW5nKHJvdW5kKTtcbiAgICB0aGlzLnZhbFN0ZXBzLnRleHRDb250ZW50ID0gU3RyaW5nKE1hdGgubWF4KDAsIHN0ZXBzTGVmdCkpO1xuICAgIHRoaXMudmFsU2NvcmUudGV4dENvbnRlbnQgPSBzY29yZS50b0xvY2FsZVN0cmluZygpO1xuICAgIHRoaXMudmFsU3RyZWFrLnRleHRDb250ZW50ID0gU3RyaW5nKHN0cmVhayk7XG4gICAgaWYgKHN0ZXBzTGVmdCA8PSAzKSB7XG4gICAgICB0aGlzLnBpbGxTdGVwcy5jbGFzc0xpc3QuYWRkKCdzdGVwcy1sb3cnKTtcbiAgICB9IGVsc2Uge1xuICAgICAgdGhpcy5waWxsU3RlcHMuY2xhc3NMaXN0LnJlbW92ZSgnc3RlcHMtbG93Jyk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHVwZGF0ZVJvdW5kQmFubmVyKGNvbmZpZzogUm91bmRDb25maWcsIGZvdW5kU2hvcHBpbmdJdGVtczogU2V0PEl0ZW1LZXk+KTogdm9pZCB7XG4gICAgdGhpcy5sYXN0Q29uZmlnID0gY29uZmlnO1xuICAgIHRoaXMubGFzdEZvdW5kU2hvcHBpbmcgPSBuZXcgU2V0KGZvdW5kU2hvcHBpbmdJdGVtcyk7XG5cbiAgICBjb25zdCBzZXR0aW5nTGFiZWwgPSBnZXRTZXR0aW5nTGFiZWwoY29uZmlnLnNldHRpbmcpO1xuICAgIGNvbnN0IG1vZGVMYWJlbCA9IGdldE1vZGVMYWJlbChjb25maWcubW9kZSk7XG4gICAgY29uc3Qgb2JqZWN0aXZlVGV4dCA9IGdldE9iamVjdGl2ZVRleHQoY29uZmlnLm1vZGUsIGNvbmZpZy50cmFpbExlbmd0aCk7XG5cbiAgICB0aGlzLnZhbFNldHRpbmcudGV4dENvbnRlbnQgPSBgJHtzZXR0aW5nTGFiZWx9IFx1MjAyMiAke21vZGVMYWJlbH1gO1xuXG4gICAgY29uc3QgY2hpcHM6IHN0cmluZ1tdID0gW107XG4gICAgaWYgKGNvbmZpZy50d2lzdHMuaW5jbHVkZXMoJ21pcnJvcicpKSB7XG4gICAgICBjaGlwcy5wdXNoKGA8c3BhbiBjbGFzcz1cInR3aXN0LWNoaXAgYWxlcnRcIj4ke2dldFR3aXN0TGFiZWwoJ21pcnJvcicpfTwvc3Bhbj5gKTtcbiAgICB9XG4gICAgaWYgKGNvbmZpZy50d2lzdHMuaW5jbHVkZXMoJ2RlY295cycpKSB7XG4gICAgICBjaGlwcy5wdXNoKGA8c3BhbiBjbGFzcz1cInR3aXN0LWNoaXBcIj4ke2dldFR3aXN0TGFiZWwoJ2RlY295cycpfTwvc3Bhbj5gKTtcbiAgICB9XG4gICAgaWYgKGNvbmZpZy50d2lzdHMuaW5jbHVkZXMoJ3RyYXBzJykpIHtcbiAgICAgIGNoaXBzLnB1c2goYDxzcGFuIGNsYXNzPVwidHdpc3QtY2hpcFwiPiR7Z2V0VHdpc3RMYWJlbCgndHJhcHMnKX08L3NwYW4+YCk7XG4gICAgfVxuICAgIGlmIChjb25maWcudHdpc3RzLmluY2x1ZGVzKCdicmVlemUnKSkge1xuICAgICAgY2hpcHMucHVzaChgPHNwYW4gY2xhc3M9XCJ0d2lzdC1jaGlwXCI+JHtnZXRUd2lzdExhYmVsKCdicmVlemUnKX08L3NwYW4+YCk7XG4gICAgfVxuXG4gICAgdGhpcy52YWxPYmplY3RpdmUuaW5uZXJIVE1MID0gYCR7b2JqZWN0aXZlVGV4dH0ke2NoaXBzLmxlbmd0aCA/ICcgJyArIGNoaXBzLmpvaW4oJyAnKSA6ICcnfWA7XG5cbiAgICBpZiAoY29uZmlnLm1vZGUgPT09ICdzaG9wcGluZycgJiYgY29uZmlnLnNob3BwaW5nVGFyZ2V0cy5sZW5ndGggPiAwKSB7XG4gICAgICB0aGlzLnZhbFRhcmdldHMuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgICB0aGlzLnZhbFRhcmdldHMuaW5uZXJIVE1MID0gY29uZmlnLnNob3BwaW5nVGFyZ2V0c1xuICAgICAgICAubWFwKChrZXkpID0+IHtcbiAgICAgICAgICBjb25zdCBmb3VuZCA9IGZvdW5kU2hvcHBpbmdJdGVtcy5oYXMoa2V5KTtcbiAgICAgICAgICByZXR1cm4gYDxzcGFuIGNsYXNzPVwidGFyZ2V0LWJhZGdlJHtmb3VuZCA/ICcgZm91bmQnIDogJyd9XCI+PGltZyBzcmM9XCJhc3NldHMvc3ByaXRlcy8ke2tleX0ucG5nXCIgYWx0PVwiXCIgLz4ke2dldEl0ZW1MYWJlbChrZXkpfTwvc3Bhbj5gO1xuICAgICAgICB9KVxuICAgICAgICAuam9pbignJyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMudmFsVGFyZ2V0cy5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICAgIHRoaXMudmFsVGFyZ2V0cy5pbm5lckhUTUwgPSAnJztcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgc2V0UGVla1N0YXRlKGlzUGVla2luZzogYm9vbGVhbik6IHZvaWQge1xuICAgIGlmIChpc1BlZWtpbmcpIHtcbiAgICAgIHRoaXMuYnRuUmVhZHkuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgICB0aGlzLmJ0bkJhcmsuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuYnRuUmVhZHkuY2xhc3NMaXN0LmFkZCgnaGlkZGVuJyk7XG4gICAgICB0aGlzLmJ0bkJhcmsuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgfVxuICB9XG5cbiAgcHVibGljIHVwZGF0ZUJhcmtMYWJlbCh0cmFwQWN0aXZlOiBib29sZWFuKTogdm9pZCB7XG4gICAgdGhpcy5sYXN0VHJhcEFjdGl2ZSA9IHRyYXBBY3RpdmU7XG4gICAgY29uc3Qgc2hvcnRjdXQgPSB0aGlzLmlzQ29hcnNlUG9pbnRlciA/ICcnIDogdCgnc2hvcnRjdXRTcGFjZScpO1xuICAgIGlmICh0cmFwQWN0aXZlKSB7XG4gICAgICB0aGlzLmJ0bkJhcmsudGV4dENvbnRlbnQgPSBgJHt0KCdidG5CYXJrVXJnZW50Jyl9JHtzaG9ydGN1dH1gO1xuICAgICAgdGhpcy5idG5CYXJrLmNsYXNzTGlzdC5hZGQoJ2JhcmstdXJnZW50Jyk7XG4gICAgfSBlbHNlIHtcbiAgICAgIHRoaXMuYnRuQmFyay50ZXh0Q29udGVudCA9IGAke3QoJ2J0bkJhcmsnKX0ke3Nob3J0Y3V0fWA7XG4gICAgICB0aGlzLmJ0bkJhcmsuY2xhc3NMaXN0LnJlbW92ZSgnYmFyay11cmdlbnQnKTtcbiAgICB9XG4gIH1cblxuICBwdWJsaWMgc2hvd1RvYXN0KG1lc3NhZ2U6IHN0cmluZywgZHVyYXRpb25NcyA9IDIyMDApOiB2b2lkIHtcbiAgICB0aGlzLnN0YXR1c1RvYXN0LnRleHRDb250ZW50ID0gbWVzc2FnZTtcbiAgICB0aGlzLnN0YXR1c1RvYXN0LmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIGlmICh0aGlzLnRvYXN0VGltZXIgIT09IG51bGwpIHtcbiAgICAgIHdpbmRvdy5jbGVhclRpbWVvdXQodGhpcy50b2FzdFRpbWVyKTtcbiAgICB9XG4gICAgdGhpcy50b2FzdFRpbWVyID0gd2luZG93LnNldFRpbWVvdXQoKCkgPT4ge1xuICAgICAgdGhpcy5zdGF0dXNUb2FzdC5jbGFzc0xpc3QuYWRkKCdoaWRkZW4nKTtcbiAgICAgIHRoaXMudG9hc3RUaW1lciA9IG51bGw7XG4gICAgfSwgZHVyYXRpb25Ncyk7XG4gIH1cblxuICBwdWJsaWMgc2hvd1JvdW5kQ2xlYXIoZGF0YTogUm91bmRTdW1tYXJ5RGF0YSk6IHZvaWQge1xuICAgIHRoaXMubGFzdFJvdW5kQ2xlYXJEYXRhID0gZGF0YTtcbiAgICBjb25zdCBwcmFpc2VzID0gdCgncHJhaXNlcycpO1xuICAgIHRoaXMucmNUaXRsZS50ZXh0Q29udGVudCA9IHByYWlzZXNbKGRhdGEucm91bmROdW1iZXIgLSAxKSAlIHByYWlzZXMubGVuZ3RoXTtcbiAgICB0aGlzLnJjU3VidGl0bGUudGV4dENvbnRlbnQgPSBmb3JtYXRSb3VuZENsZWFyU3VidGl0bGUoZGF0YS5yb3VuZE51bWJlciwgZGF0YS5zZXR0aW5nKTtcbiAgICB0aGlzLnJjUG9pbnRzLnRleHRDb250ZW50ID0gYCske2RhdGEucm91bmRQb2ludHMudG9Mb2NhbGVTdHJpbmcoKX1gO1xuICAgIHRoaXMucmNTdGVwcy50ZXh0Q29udGVudCA9IFN0cmluZyhkYXRhLnJlbWFpbmluZ1N0ZXBzKTtcbiAgICB0aGlzLnJjU3RyZWFrLnRleHRDb250ZW50ID0gZm9ybWF0U3RyZWFrVmFsdWUoZGF0YS5zdHJlYWspO1xuICAgIHRoaXMucmNUb3RhbC50ZXh0Q29udGVudCA9IGRhdGEudG90YWxTY29yZS50b0xvY2FsZVN0cmluZygpO1xuICAgIHRoaXMubW9kYWxSb3VuZENsZWFyLmNsYXNzTGlzdC5yZW1vdmUoJ2hpZGRlbicpO1xuICAgIHRoaXMuc3luY0h1ZFZpc2liaWxpdHkoKTtcbiAgfVxuXG4gIHB1YmxpYyBzaG93R2FtZU92ZXIoZGF0YTogR2FtZU92ZXJEYXRhKTogdm9pZCB7XG4gICAgdGhpcy5sYXN0R2FtZU92ZXJEYXRhID0gZGF0YTtcbiAgICB0aGlzLmdvU3VidGl0bGUudGV4dENvbnRlbnQgPSBmb3JtYXRHYW1lT3ZlclN1YnRpdGxlKGRhdGEucm91bmROdW1iZXIpO1xuICAgIHRoaXMuZ29TY29yZS50ZXh0Q29udGVudCA9IGRhdGEuZmluYWxTY29yZS50b0xvY2FsZVN0cmluZygpO1xuICAgIHRoaXMuZ29TdHJlYWsudGV4dENvbnRlbnQgPSBTdHJpbmcoZGF0YS5ydW5TdHJlYWspO1xuICAgIHRoaXMuZ29BdmdTdGVwcy50ZXh0Q29udGVudCA9IGRhdGEuYXZnUmVtYWluaW5nU3RlcHMudG9GaXhlZCgxKTtcbiAgICB0aGlzLmdvQmVzdFN0cmVhay50ZXh0Q29udGVudCA9IFN0cmluZyhkYXRhLmJlc3RTdHJlYWspO1xuICAgIHRoaXMubW9kYWxHYW1lT3Zlci5jbGFzc0xpc3QucmVtb3ZlKCdoaWRkZW4nKTtcbiAgICB0aGlzLnN5bmNIdWRWaXNpYmlsaXR5KCk7XG4gIH1cblxuICBwdWJsaWMgb3BlbkxlYWRlcmJvYXJkKCk6IHZvaWQge1xuICAgIHRoaXMubGJEYXRlTGFiZWwudGV4dENvbnRlbnQgPSBnZXRUb2RheUxhYmVsKCk7XG4gICAgY29uc3QgZW50cmllcyA9IHRoaXMuY2Iub25SZXF1ZXN0TGVhZGVyYm9hcmQoKTtcbiAgICB0aGlzLnJlbmRlckxlYWRlcmJvYXJkUm93cyhlbnRyaWVzKTtcbiAgICB0aGlzLm1vZGFsTGVhZGVyYm9hcmQuY2xhc3NMaXN0LnJlbW92ZSgnaGlkZGVuJyk7XG4gICAgdGhpcy5zeW5jSHVkVmlzaWJpbGl0eSgpO1xuICB9XG5cbiAgcHJpdmF0ZSByZW5kZXJMZWFkZXJib2FyZFJvd3MoZW50cmllczogTGVhZGVyYm9hcmRFbnRyeVtdKTogdm9pZCB7XG4gICAgdGhpcy5sYlRib2R5LmlubmVySFRNTCA9IGVudHJpZXNcbiAgICAgIC5tYXAoXG4gICAgICAgIChlbnRyeSwgaSkgPT4gYFxuICAgICAgPHRyIGNsYXNzPVwiJHtlbnRyeS5pc1BsYXllciA/ICdpcy1wbGF5ZXInIDogJyd9XCI+XG4gICAgICAgIDx0ZD4ke2kgKyAxfTwvdGQ+XG4gICAgICAgIDx0ZD4ke2VudHJ5Lm5hbWV9PC90ZD5cbiAgICAgICAgPHRkIGNsYXNzPVwibnVtXCI+JHtlbnRyeS5zdHJlYWt9PC90ZD5cbiAgICAgICAgPHRkIGNsYXNzPVwibnVtXCI+JHtlbnRyeS5hdmdTdGVwcy50b0ZpeGVkKDEpfTwvdGQ+XG4gICAgICAgIDx0ZCBjbGFzcz1cIm51bVwiPiR7ZW50cnkuc2NvcmUudG9Mb2NhbGVTdHJpbmcoKX08L3RkPlxuICAgICAgPC90cj5gLFxuICAgICAgKVxuICAgICAgLmpvaW4oJycpO1xuICB9XG59XG4iXSwKICAibWFwcGluZ3MiOiAiOzs7Ozs7Ozs7Ozs7Ozs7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QUFBLE1BQ2pCLE9BQU87QUFBQSxRQUNMLE1BQU0sZUFBQUEsUUFBTyxNQUFNO0FBQUEsUUFDbkIsT0FBTyxPQUFPO0FBQUEsUUFDZCxRQUFRLE9BQU87QUFBQSxNQUNqQjtBQUFBLE1BQ0EsUUFBUTtBQUFBLFFBQ04sV0FBVztBQUFBLFFBQ1gsY0FBYztBQUFBLFFBQ2QsVUFBVTtBQUFBLFFBQ1YsYUFBYTtBQUFBLE1BQ2Y7QUFBQSxNQUNBLE9BQU8sQ0FBQyxLQUFLO0FBQUEsSUFDZixDQUFDO0FBR0QsZUFBVyxPQUFPLEtBQUssU0FBUyxNQUFNO0FBQ3BDLFlBQU0sU0FBUyxXQUFXO0FBQzFCLGNBQVEsaUJBQWlCLG9CQUFvQixDQUFDLE1BQU07QUFDbEQsVUFBRSxlQUFlO0FBQUEsTUFDbkIsQ0FBQztBQUFBLElBQ0gsQ0FBQztBQUdELFVBQU0sU0FBcUI7QUFBQSxNQUN6QixJQUFJLFFBQVE7QUFDVixlQUFPLE1BQU0sZUFBZTtBQUFBLE1BQzlCO0FBQUEsTUFDQSxJQUFJLFNBQWlCO0FBQ25CLGNBQU0sZUFBZSxPQUFPO0FBQUEsTUFDOUI7QUFBQSxNQUNBLFFBQVE7QUFDTixtQkFBVyxNQUFNLE1BQU0sYUFBYTtBQUFBLE1BQ3RDO0FBQUEsTUFDQSxTQUFTO0FBQ1AsbUJBQVcsTUFBTSxPQUFPLGFBQWE7QUFBQSxNQUN2QztBQUFBLE1BQ0EsWUFBWTtBQUNWLGNBQU0sWUFBWTtBQUFBLE1BQ3BCO0FBQUEsTUFDQSxPQUFPO0FBQ0wsY0FBTSxZQUFZO0FBQUEsTUFDcEI7QUFBQSxNQUNBLFFBQVEsTUFBbUI7QUFDekIsZ0JBQVEsTUFBTSxJQUFJO0FBQUEsTUFDcEI7QUFBQSxJQUNGO0FBRUEsV0FBTyxPQUFPO0FBQUEsRUFDaEI7QUFFQSxPQUFLLFVBQVU7IiwKICAibmFtZXMiOiBbImltcG9ydF9waGFzZXIiLCAidCIsICJpbXBvcnRfcGhhc2VyIiwgIlBoYXNlciIsICJ0IiwgInQiLCAiUGhhc2VyIiwgInQiLCAiUGhhc2VyIl0KfQo=
