(function (global) {
  'use strict';

  const STORAGE_FILE = 'aero-daily-data.json';
  const MAX_ACTIVE_TOPICS = 30;
  const DATA_VERSION = 1;
  const SAFE_ID_RE = /^[A-Za-z0-9_-]{1,64}$/;
  const RESERVED_IDS = new Set(['__proto__', 'constructor', 'prototype', '__ALL__']);
  const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);

  const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const MONTHS_FULL = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const DAYS_SHORT_MON = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
  const DAYS_FULL_SUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function isValidDateKey(dateKey) {
    if (typeof dateKey !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
      return false;
    }
    const parts = dateKey.split('-').map(Number);
    const y = parts[0];
    const m = parts[1];
    const d = parts[2];
    if (m < 1 || m > 12 || d < 1 || d > 31) return false;
    const dt = new Date(y, m - 1, d);
    return (
      dt.getFullYear() === y &&
      dt.getMonth() === m - 1 &&
      dt.getDate() === d
    );
  }

  function toDateKey(input) {
    if (typeof input === 'string' && isValidDateKey(input)) {
      return input;
    }
    const d = input instanceof Date
      ? input
      : (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input) ? new Date() : new Date(input || Date.now()));
    if (Number.isNaN(d.getTime())) {
      const now = new Date();
      return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
    }
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function fromDateKey(dateKey) {
    const parts = String(dateKey).split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
  }

  function subtractMonths(dateObj, months) {
    const firstOfTarget = new Date(dateObj.getFullYear(), dateObj.getMonth() - months, 1);
    const lastDayOfTarget = new Date(firstOfTarget.getFullYear(), firstOfTarget.getMonth() + 1, 0).getDate();
    return new Date(
      firstOfTarget.getFullYear(),
      firstOfTarget.getMonth(),
      Math.min(dateObj.getDate(), lastDayOfTarget)
    );
  }

  function addDays(dateKey, deltaDays) {
    const d = fromDateKey(dateKey);
    d.setDate(d.getDate() + deltaDays);
    return toDateKey(d);
  }

  function diffDays(dateKeyA, dateKeyB) {
    const a = fromDateKey(dateKeyA);
    const b = fromDateKey(dateKeyB);
    const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate());
    const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round((utcB - utcA) / 86400000);
  }

  function journalDayToDateKey(journalDay) {
    const s = String(journalDay || '').trim();
    if (!/^\d{8}$/.test(s)) return null;
    const candidate = `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
    return isValidDateKey(candidate) ? candidate : null;
  }

  function dateKeyToJournalDay(dateKey) {
    if (!isValidDateKey(dateKey)) return null;
    return Number(dateKey.replace(/-/g, ''));
  }

  function formatTurkishDate(dateKey) {
    const d = fromDateKey(dateKey);
    const day = d.getDate();
    const month = MONTHS_FULL[d.getMonth()] || '';
    const year = d.getFullYear();
    const weekday = DAYS_FULL_SUN[d.getDay()] || '';
    return `${day} ${month} ${year}, ${weekday}`;
  }

  function formatTurkishShortDate(dateKey) {
    const d = fromDateKey(dateKey);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()] || ''} ${d.getFullYear()}`;
  }

  function normalizeTr(str) {
    return String(str || '')
      .replace(/İ/g, 'i')
      .replace(/I/g, 'ı')
      .toLocaleLowerCase('tr-TR')
      .trim()
      .replace(/\s+/g, ' ');
  }

  function foldAscii(str) {
    return normalizeTr(str)
      .replace(/ç/g, 'c')
      .replace(/ğ/g, 'g')
      .replace(/ı/g, 'i')
      .replace(/ö/g, 'o')
      .replace(/ş/g, 's')
      .replace(/ü/g, 'u')
      .replace(/â/g, 'a')
      .replace(/î/g, 'i')
      .replace(/û/g, 'u');
  }

  function matchesQuery(name, query) {
    const q = normalizeTr(query);
    if (!q) return true;
    const n = normalizeTr(name);
    if (n.includes(q)) return true;
    return foldAscii(n).includes(foldAscii(q));
  }

  function sanitizeUnit(rawUnit) {
    return String(rawUnit || '').trim().slice(0, 16);
  }

  function formatAmountNum(n) {
    const rounded = Math.round((Number(n) || 0) * 100) / 100;
    if (Number.isInteger(rounded)) return String(rounded);
    return rounded.toFixed(2).replace(/\.?0+$/, '');
  }

  function buildUnitBreakdown(mapObj, preferredUnit) {
    const entries = [];
    Object.keys(mapObj).forEach((u) => {
      const amt = Math.round((Number(mapObj[u]) || 0) * 100) / 100;
      if (amt > 0) {
        entries.push({ unit: u, amount: amt });
      }
    });
    if (preferredUnit) {
      entries.sort((a, b) => {
        if (a.unit === preferredUnit && b.unit !== preferredUnit) return -1;
        if (b.unit === preferredUnit && a.unit !== preferredUnit) return 1;
        return 0;
      });
    }
    return entries;
  }

  function formatUnitBreakdown(byUnit, fallbackUnit) {
    if (!Array.isArray(byUnit) || byUnit.length === 0) {
      return `0 ${fallbackUnit || 'dk'}`;
    }
    return byUnit.map((item) => `${formatAmountNum(item.amount)} ${item.unit}`).join(' + ');
  }

  function defaultStepForUnit(unit) {
    const u = normalizeTr(unit);
    if (!u || u === 'dk' || u === 'dakika' || u === 'min') return 15;
    return 1;
  }

  function makeId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function createDefaultData() {
    const today = toDateKey(new Date());
    return {
      version: DATA_VERSION,
      savedAt: 0,
      settings: {
        autoInsertDaily: false,
        defaultRangeMonths: 6,
        workspaceAeroBg: true
      },
      topics: [
        { id: 't_algo', name: 'Algoritma Analizi', unit: 'dk', step: 15, active: true, order: 0, createdAt: today },
        { id: 't_dsp', name: 'Sayısal İşaret İşleme', unit: 'dk', step: 15, active: true, order: 1, createdAt: today },
        { id: 't_linalg', name: 'Linear Algebra', unit: 'dk', step: 15, active: true, order: 2, createdAt: today }
      ],
      logs: {}
    };
  }

  function sanitizeAmount(rawValue) {
    if (rawValue === null || rawValue === undefined || typeof rawValue === 'boolean') {
      return null;
    }
    const str = String(rawValue).trim().replace(',', '.');
    if (str === '') return 0;
    const num = Number(str);
    if (!Number.isFinite(num)) return null;
    if (num <= 0) return 0;
    return Math.round(num * 100) / 100;
  }

  function validateAndNormalizeData(raw, opts) {
    const strictImport = Boolean(opts && opts.strictImport);
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
    }
    if (strictImport) {
      if (Number(raw.version) !== DATA_VERSION) return null;
      if (!raw.settings || typeof raw.settings !== 'object' || Array.isArray(raw.settings)) return null;
      if (!Array.isArray(raw.topics)) return null;
      if (!raw.logs || typeof raw.logs !== 'object' || Array.isArray(raw.logs)) return null;
    }
    const base = createDefaultData();
    const rawSettings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    const rangeMonths = [3, 6, 12].includes(Number(rawSettings.defaultRangeMonths))
      ? Number(rawSettings.defaultRangeMonths)
      : base.settings.defaultRangeMonths;

    const settings = {
      autoInsertDaily: rawSettings.autoInsertDaily === true,
      defaultRangeMonths: rangeMonths,
      workspaceAeroBg: rawSettings.workspaceAeroBg !== false
    };

    const topics = [];
    const seenIds = new Set();
    const idMap = new Map(); // original id -> safe id
    let activeCount = 0;

    if (Array.isArray(raw.topics)) {
      raw.topics.forEach((t, idx) => {
        if (!t || typeof t !== 'object') return;
        const name = String(t.name || '').trim().replace(/\s+/g, ' ');
        if (!name) return;
        // Security: only accept safe ids (blocks "__proto__", "constructor" etc.);
        // unsafe ids are remapped so their history is preserved under a new safe id.
        const originalId = String(t.id || '').trim();
        let id = SAFE_ID_RE.test(originalId) && !RESERVED_IDS.has(originalId) ? originalId : makeId('t');
        while (seenIds.has(id)) {
          id = makeId('t');
        }
        seenIds.add(id);
        if (originalId && !idMap.has(originalId)) {
          idMap.set(originalId, id);
        }

        const unit = String(t.unit || 'dk').trim().slice(0, 16) || 'dk';
        const parsedStep = Number(t.step);
        const step = Number.isFinite(parsedStep) && parsedStep > 0
          ? Math.round(parsedStep * 100) / 100
          : defaultStepForUnit(unit);

        let active = t.active !== false;
        if (active) {
          if (activeCount >= MAX_ACTIVE_TOPICS) {
            active = false;
          } else {
            activeCount += 1;
          }
        }

        topics.push({
          id,
          name: name.slice(0, 80),
          unit,
          step,
          active,
          order: Number.isFinite(Number(t.order)) ? Number(t.order) : idx,
          createdAt: isValidDateKey(String(t.createdAt || ''))
            ? t.createdAt
            : toDateKey(new Date())
        });
      });
    } else {
      return null;
    }

    const topicById = new Map();
    topics.forEach((t) => topicById.set(t.id, t));

    const logs = {};
    if (raw.logs && typeof raw.logs === 'object' && !Array.isArray(raw.logs)) {
      Object.keys(raw.logs).forEach((dateKey) => {
        if (!isValidDateKey(dateKey)) return;
        const dayObj = raw.logs[dateKey];
        if (!dayObj || typeof dayObj !== 'object' || Array.isArray(dayObj)) return;
        const cleanDay = {};
        Object.keys(dayObj).forEach((rawTopicId) => {
          const topicId = idMap.get(rawTopicId);
          if (!topicId) return;
          const entry = dayObj[rawTopicId];
          if (!entry || typeof entry !== 'object') return;
          const amount = sanitizeAmount(entry.amount);
          const safeAmount = amount === null ? 0 : amount;
          const done = Boolean(entry.done) || safeAmount > 0;
          if (!done && safeAmount <= 0) return;
          // Compact record (no per-entry timestamp) to keep the data file small
          const record = { done: true, amount: safeAmount };
          const topicObj = topicById.get(topicId);
          const entryUnit = sanitizeUnit(entry.unit);
          if (entryUnit && (!topicObj || entryUnit !== topicObj.unit)) {
            record.unit = entryUnit;
          }
          cleanDay[topicId] = record;
        });
        if (Object.keys(cleanDay).length > 0) {
          logs[dateKey] = cleanDay;
        }
      });
    }

    return {
      version: DATA_VERSION,
      savedAt: Number.isFinite(Number(raw.savedAt)) ? Number(raw.savedAt) : 0,
      settings,
      topics,
      logs
    };
  }

  const SAVE_DEBOUNCE_MS = 300;

  let state = createDefaultData();
  let currentGraphKey = 'default';
  let saveQueue = Promise.resolve({ ok: true, target: 'init', localBackupOk: false });
  let graphGeneration = 0; // bumped on every load() (graph switch) to invalidate stale writes
  let pendingFlushTimer = null;
  let pendingFlushArgs = null; // { gen, graphKey, localOk } captured at save() time
  let lastPersistStatus = { ok: true, target: 'init', localBackupOk: false };
  const persistListeners = new Set();

  function hashGraphKey(input) {
    const str = String(input || 'default');
    let h1 = 0x811c9dc5;
    let h2 = 0x01000193;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 ^= ch;
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= ch + i;
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0'));
  }

  function getLocalStorageKey(graphKey) {
    return `aero-daily-tracker-v2:${hashGraphKey(graphKey || currentGraphKey)}`;
  }

  function getScopedFileStorageName(graphKey) {
    return `aero-daily-data-${hashGraphKey(graphKey || currentGraphKey)}.json`;
  }

  async function readCurrentGraphId() {
    try {
      if (global.logseq && global.logseq.App && typeof global.logseq.App.getCurrentGraph === 'function') {
        const g = await global.logseq.App.getCurrentGraph();
        // Prefer full path / url over display name so two graphs with the same name stay isolated
        if (g && (g.path || g.url || g.name)) {
          return String(g.path || g.url || g.name);
        }
      }
    } catch (_) {
      // Ignore outside Logseq or before graph ready
    }
    return 'default';
  }

  async function resolveGraphKey() {
    currentGraphKey = await readCurrentGraphId();
    return currentGraphKey;
  }

  function notifyPersistStatus(status) {
    lastPersistStatus = status;
    persistListeners.forEach((fn) => {
      try {
        fn(status);
      } catch (_) {}
    });
  }

  function onPersistStatus(fn) {
    if (typeof fn !== 'function') return () => {};
    persistListeners.add(fn);
    return () => persistListeners.delete(fn);
  }

  function getLastPersistStatus() {
    return { ...lastPersistStatus };
  }

  function getSandboxStorage() {
    try {
      if (global.logseq && global.logseq.Assets && typeof global.logseq.Assets.makeSandboxStorage === 'function') {
        return global.logseq.Assets.makeSandboxStorage();
      }
    } catch (_) {
      // ignore
    }
    return null;
  }

  function getFileStorage() {
    try {
      if (global.logseq && global.logseq.FileStorage) {
        return global.logseq.FileStorage;
      }
    } catch (_) {
      // ignore
    }
    return null;
  }

  function readLocalBackup(graphKey) {
    try {
      if (!global.localStorage) return null;
      return global.localStorage.getItem(getLocalStorageKey(graphKey));
    } catch (_) {
      return null;
    }
  }

  function writeLocalBackup(jsonStr, graphKey) {
    try {
      if (!global.localStorage) return false;
      global.localStorage.setItem(getLocalStorageKey(graphKey), jsonStr);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function readStorage(storageObj, key) {
    // ok=false means the storage itself is unavailable/failed (not merely empty)
    if (!storageObj || typeof storageObj.getItem !== 'function') return { ok: false, text: null };
    try {
      const val = await storageObj.getItem(key);
      const text = typeof val === 'string' && val.trim().length > 0 ? val : null;
      return { ok: true, text };
    } catch (_) {
      return { ok: false, text: null };
    }
  }

  async function tryWriteText(storageObj, key, text) {
    if (!storageObj || typeof storageObj.setItem !== 'function') return false;
    try {
      await storageObj.setItem(key, text);
      return true;
    } catch (_) {
      return false;
    }
  }

  function normalizeOrders() {
    const active = getActiveTopics();
    active.forEach((t, idx) => {
      t.order = idx;
    });
  }

  async function load() {
    // A (re)load means a graph switch or startup: invalidate every pending write of the
    // previous graph. Its latest state is already in that graph's localStorage backup
    // (written synchronously by save()), so nothing is lost; it will be picked up as the
    // newest copy (savedAt) the next time that graph is opened.
    graphGeneration += 1;
    if (pendingFlushTimer) {
      clearTimeout(pendingFlushTimer);
      pendingFlushTimer = null;
    }
    pendingFlushArgs = null;
    await saveQueue.catch(() => {}); // in-flight write re-validates the graph by itself
    await resolveGraphKey();
    const myGen = graphGeneration;

    const candidates = [];
    const sandbox = await readStorage(getSandboxStorage(), STORAGE_FILE);
    if (sandbox.ok && sandbox.text) {
      candidates.push({ text: sandbox.text, source: 'sandbox' });
    }
    // Always check the graph-scoped FileStorage backup as well: sandbox may be
    // readable while writes previously fell back to FileStorage (never read any
    // unscoped shared filename across graphs).
    const fsr = await readStorage(getFileStorage(), getScopedFileStorageName(currentGraphKey));
    if (fsr.ok && fsr.text) {
      candidates.push({ text: fsr.text, source: 'file' });
    }
    const localText = readLocalBackup(currentGraphKey);
    if (localText) {
      candidates.push({ text: localText, source: 'local' });
    }

    // Newest copy wins (sandbox > file > local on equal savedAt)
    let best = null;
    candidates.forEach((c) => {
      let parsed = null;
      try {
        parsed = validateAndNormalizeData(JSON.parse(c.text));
      } catch (_) {
        parsed = null;
      }
      if (!parsed) return;
      if (!best || parsed.savedAt > best.data.savedAt) {
        best = { data: parsed, source: c.source };
      }
    });

    if (myGen !== graphGeneration) {
      return state; // superseded by a newer load()
    }

    if (best) {
      state = best.data;
      normalizeOrders();
      const jsonStr = JSON.stringify(state);
      const localOk = writeLocalBackup(jsonStr, currentGraphKey);
      if (best.source === 'local') {
        await persistNow(myGen, currentGraphKey, localOk);
      } else if (best.source === 'file') {
        const healedSandbox = await tryWriteText(getSandboxStorage(), STORAGE_FILE, jsonStr);
        lastPersistStatus = {
          ok: true,
          target: healedSandbox ? 'sandbox' : 'file',
          localBackupOk: localOk
        };
      } else {
        lastPersistStatus = { ok: true, target: 'sandbox', localBackupOk: localOk };
      }
    } else {
      state = createDefaultData();
      save();
      await flush();
    }

    return state;
  }

  async function persistNow(gen, graphKey, localOk) {
    if (gen !== graphGeneration) {
      return { ok: false, target: 'stale', localBackupOk: Boolean(localOk) };
    }
    // Re-check the host graph right before writing: the graph may have switched
    // before our onCurrentGraphChanged handler ran.
    const hostGraph = await readCurrentGraphId();
    if (hostGraph !== graphKey || gen !== graphGeneration) {
      return { ok: false, target: 'stale', localBackupOk: Boolean(localOk) };
    }
    const jsonStr = JSON.stringify(state); // compact: ~40% smaller than pretty-printed
    const sandboxOk = await tryWriteText(getSandboxStorage(), STORAGE_FILE, jsonStr);
    if (sandboxOk) {
      const res = { ok: true, target: 'sandbox', localBackupOk: Boolean(localOk) };
      notifyPersistStatus(res);
      return res;
    }
    const fileOk = await tryWriteText(getFileStorage(), getScopedFileStorageName(graphKey), jsonStr);
    if (fileOk) {
      const res = { ok: true, target: 'file', localBackupOk: Boolean(localOk) };
      notifyPersistStatus(res);
      return res;
    }
    const failRes = {
      ok: false,
      target: localOk ? 'local-only' : 'none',
      localBackupOk: Boolean(localOk)
    };
    notifyPersistStatus(failRes);
    return failRes;
  }

  function startFlush() {
    if (pendingFlushTimer) {
      clearTimeout(pendingFlushTimer);
      pendingFlushTimer = null;
    }
    if (!pendingFlushArgs) return saveQueue;
    const { gen, graphKey, localOk } = pendingFlushArgs;
    pendingFlushArgs = null;
    saveQueue = saveQueue
      .catch(() => ({ ok: false, target: 'none', localBackupOk: false }))
      .then(() => persistNow(gen, graphKey, localOk))
      .catch(() => {
        const failRes = { ok: false, target: localOk ? 'local-only' : 'none', localBackupOk: Boolean(localOk) };
        notifyPersistStatus(failRes);
        return failRes;
      });
    return saveQueue;
  }

  // Cheap & synchronous for the UI: localStorage backup is written immediately,
  // the data file is written once after SAVE_DEBOUNCE_MS of inactivity.
  function save() {
    const now = Date.now();
    const prevSavedAt = Number.isFinite(Number(state.savedAt)) ? Number(state.savedAt) : 0;
    state.savedAt = now > prevSavedAt ? now : prevSavedAt + 1;
    const localOk = writeLocalBackup(JSON.stringify(state), currentGraphKey);
    pendingFlushArgs = { gen: graphGeneration, graphKey: currentGraphKey, localOk };
    if (pendingFlushTimer) clearTimeout(pendingFlushTimer);
    pendingFlushTimer = setTimeout(startFlush, SAVE_DEBOUNCE_MS);
    return Promise.resolve({ localBackupOk: localOk });
  }

  // Forces any pending debounced write to disk now (e.g. before unload or after import).
  function flush() {
    return Promise.resolve(startFlush()).catch(() => ({ ok: false, target: 'none', localBackupOk: false }));
  }

  function getState() {
    return state;
  }

  function getSettings() {
    return { ...state.settings };
  }

  function updateSettings(partial) {
    if (!partial || typeof partial !== 'object') return getSettings();
    if (typeof partial.autoInsertDaily === 'boolean') {
      state.settings.autoInsertDaily = partial.autoInsertDaily;
    }
    if (typeof partial.workspaceAeroBg === 'boolean') {
      state.settings.workspaceAeroBg = partial.workspaceAeroBg;
    }
    if ([3, 6, 12].includes(Number(partial.defaultRangeMonths))) {
      state.settings.defaultRangeMonths = Number(partial.defaultRangeMonths);
    }
    return getSettings();
  }

  function getActiveTopics() {
    return state.topics
      .filter((t) => t.active)
      .slice()
      .sort((a, b) => (a.order - b.order) || a.name.localeCompare(b.name, 'tr'));
  }

  function getArchivedTopics() {
    return state.topics
      .filter((t) => !t.active)
      .slice()
      .sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  }

  function getAllTopics() {
    return getActiveTopics().concat(getArchivedTopics());
  }

  function getTopicById(topicId) {
    return state.topics.find((t) => t.id === topicId) || null;
  }

  function preserveHistoricalLogUnits(topicId, oldUnit, newUnit) {
    if (!oldUnit || !newUnit || oldUnit === newUnit) return;
    Object.keys(state.logs).forEach((dateKey) => {
      const dayObj = hasOwn(state.logs, dateKey) ? state.logs[dateKey] : null;
      if (!dayObj || !hasOwn(dayObj, topicId)) return;
      const entry = dayObj[topicId];
      if (!entry || typeof entry !== 'object') return;
      const existingUnit = sanitizeUnit(entry.unit);
      if (!existingUnit) {
        entry.unit = oldUnit;
      } else if (existingUnit === newUnit) {
        delete entry.unit;
      }
    });
  }

  function addTopic({ name, unit, step } = {}) {
    const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      return { ok: false, error: 'Konsept adı boş olamaz.' };
    }

    const activeTopics = getActiveTopics();
    const normName = normalizeTr(cleanName);

    const existingActive = activeTopics.find((t) => normalizeTr(t.name) === normName);
    if (existingActive) {
      return { ok: false, error: `"${existingActive.name}" zaten aktif listede mevcut.` };
    }

    if (activeTopics.length >= MAX_ACTIVE_TOPICS) {
      return { ok: false, error: `En fazla ${MAX_ACTIVE_TOPICS} aktif konsept eklenebilir.` };
    }

    const cleanUnit = sanitizeUnit(unit) || 'dk';
    const parsedStep = Number(step);
    const cleanStep = Number.isFinite(parsedStep) && parsedStep > 0
      ? Math.round(parsedStep * 100) / 100
      : defaultStepForUnit(cleanUnit);

    const archivedMatch = state.topics.find((t) => !t.active && normalizeTr(t.name) === normName);
    if (archivedMatch) {
      const prevUnit = archivedMatch.unit;
      archivedMatch.name = cleanName.slice(0, 80);
      archivedMatch.unit = cleanUnit;
      archivedMatch.step = cleanStep;
      archivedMatch.active = true;
      archivedMatch.order = activeTopics.length;
      preserveHistoricalLogUnits(archivedMatch.id, prevUnit, cleanUnit);
      normalizeOrders();
      return { ok: true, restored: true, topic: { ...archivedMatch } };
    }

    const topic = {
      id: makeId('t'),
      name: cleanName.slice(0, 80),
      unit: cleanUnit,
      step: cleanStep,
      active: true,
      order: activeTopics.length,
      createdAt: toDateKey(new Date())
    };
    state.topics.push(topic);
    normalizeOrders();
    return { ok: true, restored: false, topic: { ...topic } };
  }

  function updateTopic(topicId, { name, unit, step } = {}) {
    const topic = getTopicById(topicId);
    if (!topic) {
      return { ok: false, error: 'Konsept bulunamadı.' };
    }
    if (name !== undefined) {
      const cleanName = String(name || '').trim().replace(/\s+/g, ' ');
      if (!cleanName) {
        return { ok: false, error: 'Konsept adı boş olamaz.' };
      }
      const normName = normalizeTr(cleanName);
      const conflict = state.topics.find((t) => t.id !== topicId && normalizeTr(t.name) === normName);
      if (conflict) {
        return { ok: false, error: `"${conflict.name}" adında başka bir konsept zaten var.` };
      }
      topic.name = cleanName.slice(0, 80);
    }
    if (unit !== undefined) {
      const prevUnit = topic.unit;
      const nextUnit = sanitizeUnit(unit) || 'dk';
      topic.unit = nextUnit;
      preserveHistoricalLogUnits(topic.id, prevUnit, nextUnit);
    }
    if (step !== undefined) {
      const parsedStep = Number(step);
      if (Number.isFinite(parsedStep) && parsedStep > 0) {
        topic.step = Math.round(parsedStep * 100) / 100;
      }
    }
    return { ok: true, topic: { ...topic } };
  }

  function archiveTopic(topicId) {
    const topic = getTopicById(topicId);
    if (!topic) return { ok: false, error: 'Konsept bulunamadı.' };
    topic.active = false;
    normalizeOrders();
    return { ok: true, topic: { ...topic } };
  }

  function restoreTopic(topicId) {
    const topic = getTopicById(topicId);
    if (!topic) return { ok: false, error: 'Konsept bulunamadı.' };
    if (topic.active) return { ok: true, topic: { ...topic } };
    const activeTopics = getActiveTopics();
    if (activeTopics.length >= MAX_ACTIVE_TOPICS) {
      return { ok: false, error: `En fazla ${MAX_ACTIVE_TOPICS} aktif konsept olabilir.` };
    }
    topic.active = true;
    topic.order = activeTopics.length;
    normalizeOrders();
    return { ok: true, topic: { ...topic } };
  }

  function deleteTopicPermanently(topicId) {
    const idx = state.topics.findIndex((t) => t.id === topicId);
    if (idx === -1) return { ok: false, error: 'Konsept bulunamadı.' };
    state.topics.splice(idx, 1);
    Object.keys(state.logs).forEach((dateKey) => {
      if (hasOwn(state.logs, dateKey) && hasOwn(state.logs[dateKey], topicId)) {
        delete state.logs[dateKey][topicId];
        if (Object.keys(state.logs[dateKey]).length === 0) {
          delete state.logs[dateKey];
        }
      }
    });
    normalizeOrders();
    return { ok: true };
  }

  function moveTopic(topicId, direction) {
    const active = getActiveTopics();
    const idx = active.findIndex((t) => t.id === topicId);
    if (idx === -1) return false;
    const delta = direction === 'up' || direction === -1 ? -1 : 1;
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= active.length) return false;
    const swap = active[targetIdx];
    active[targetIdx] = active[idx];
    active[idx] = swap;
    active.forEach((t, i) => {
      t.order = i;
    });
    return true;
  }

  function getEntry(dateKey, topicId) {
    const topic = getTopicById(topicId);
    const defaultUnit = topic ? topic.unit : 'dk';
    if (!isValidDateKey(dateKey)) return { done: false, amount: 0, unit: defaultUnit };
    const dayObj = hasOwn(state.logs, dateKey) ? state.logs[dateKey] : null;
    const entry = dayObj && hasOwn(dayObj, topicId) ? dayObj[topicId] : null;
    if (!entry) return { done: false, amount: 0, unit: defaultUnit };
    const amount = Number.isFinite(Number(entry.amount)) ? Number(entry.amount) : 0;
    const done = Boolean(entry.done) || amount > 0;
    const unit = sanitizeUnit(entry.unit) || defaultUnit;
    return { done, amount, unit };
  }

  function setEntryInternal(dateKey, topicId, done, amount) {
    const topic = getTopicById(topicId);
    const fallbackUnit = topic ? topic.unit : 'dk';
    if (!isValidDateKey(dateKey)) return { done: false, amount: 0, unit: fallbackUnit };
    // Security: only write logs for real, known topics (no arbitrary/prototype keys)
    if (!SAFE_ID_RE.test(String(topicId)) || !topic) return { done: false, amount: 0, unit: fallbackUnit };
    if (!done && amount <= 0) {
      if (hasOwn(state.logs, dateKey)) {
        delete state.logs[dateKey][topicId];
        if (Object.keys(state.logs[dateKey]).length === 0) {
          delete state.logs[dateKey];
        }
      }
      return { done: false, amount: 0, unit: topic.unit };
    }
    if (!hasOwn(state.logs, dateKey)) state.logs[dateKey] = {};
    const existing = hasOwn(state.logs[dateKey], topicId) ? state.logs[dateKey][topicId] : null;
    const existingUnit = existing ? sanitizeUnit(existing.unit) : '';
    const resolvedUnit = existingUnit || topic.unit;
    const record = {
      done: Boolean(done) || amount > 0,
      amount: Math.max(0, amount)
    };
    if (resolvedUnit !== topic.unit) {
      record.unit = resolvedUnit;
    }
    state.logs[dateKey][topicId] = record;
    return { ...record, unit: resolvedUnit };
  }

  function isStudiedOn(dateKey, topicId) {
    const e = getEntry(dateKey, topicId);
    return e.done || e.amount > 0;
  }

  // Lightweight O(streak length) current streak — used by Daily rows & pills
  // instead of building a full heatmap per topic.
  function getCurrentStreak(topicId) {
    const todayKey = toDateKey(new Date());
    const studied = topicId === '__ALL__'
      ? (k) => getDaySummaryForAll(k).studied
      : (k) => isStudiedOn(k, topicId);
    let cursor = todayKey;
    if (!studied(cursor)) {
      cursor = addDays(todayKey, -1);
      if (!studied(cursor)) return 0;
    }
    let count = 0;
    while (studied(cursor)) {
      count += 1;
      cursor = addDays(cursor, -1);
    }
    return count;
  }

  // Lightweight totals (no heatmap) — used by the archived list
  function getTopicTotals(topicId) {
    const topic = getTopicById(topicId);
    const preferredUnit = topic ? topic.unit : 'dk';
    const todayKey = toDateKey(new Date());
    let totalDays = 0;
    let totalAmount = 0;
    const byUnitMap = {};
    Object.keys(state.logs).forEach((dateKey) => {
      if (!isValidDateKey(dateKey) || dateKey > todayKey) return;
      const e = getEntry(dateKey, topicId);
      if (e.done || e.amount > 0) {
        totalDays += 1;
        totalAmount += e.amount;
        if (e.amount > 0) {
          byUnitMap[e.unit] = (byUnitMap[e.unit] || 0) + e.amount;
        }
      }
    });
    const byUnit = buildUnitBreakdown(byUnitMap, preferredUnit);
    return {
      totalDays,
      totalAmount: Math.round(totalAmount * 100) / 100,
      byUnit,
      amountLabel: formatUnitBreakdown(byUnit, preferredUnit)
    };
  }

  function toggleDone(dateKey, topicId) {
    const current = getEntry(dateKey, topicId);
    if (current.done) {
      return setEntryInternal(dateKey, topicId, false, 0);
    }
    return setEntryInternal(dateKey, topicId, true, current.amount);
  }

  function setAmount(dateKey, topicId, rawValue) {
    const current = getEntry(dateKey, topicId);
    const amount = sanitizeAmount(rawValue);
    if (amount === null) return current;
    const done = amount > 0 ? true : current.done;
    return setEntryInternal(dateKey, topicId, done, amount);
  }

  function stepAmount(dateKey, topicId, delta) {
    const current = getEntry(dateKey, topicId);
    const numDelta = Number(delta) || 0;
    const nextAmount = Math.max(0, Math.round((current.amount + numDelta) * 100) / 100);
    const done = nextAmount > 0 ? true : current.done;
    return setEntryInternal(dateKey, topicId, done, nextAmount);
  }

  function getTopicsForDate(dateKey) {
    const active = getActiveTopics().map((t) => ({ ...t, isArchivedOnDate: false }));
    const activeSet = new Set(active.map((t) => t.id));
    const dayLogs = hasOwn(state.logs, dateKey) ? state.logs[dateKey] : null;
    if (!dayLogs) return active;

    Object.keys(dayLogs).forEach((topicId) => {
      if (activeSet.has(topicId)) return;
      const entry = dayLogs[topicId];
      if (!entry || (!entry.done && !(entry.amount > 0))) return;
      const topic = getTopicById(topicId);
      if (topic) {
        active.push({ ...topic, isArchivedOnDate: true });
      }
    });
    return active;
  }

  function computeStreaksFromSortedDates(sortedDates, todayKey) {
    if (!sortedDates.length) {
      return { currentStreak: 0, longestStreak: 0 };
    }
    let longest = 1;
    let run = 1;
    for (let i = 1; i < sortedDates.length; i++) {
      if (diffDays(sortedDates[i - 1], sortedDates[i]) === 1) {
        run += 1;
        if (run > longest) longest = run;
      } else {
        run = 1;
      }
    }

    const dateSet = new Set(sortedDates);
    let cursor = todayKey;
    if (!dateSet.has(cursor)) {
      const yesterday = addDays(todayKey, -1);
      if (dateSet.has(yesterday)) {
        cursor = yesterday;
      } else {
        return { currentStreak: 0, longestStreak: longest };
      }
    }

    let current = 0;
    while (dateSet.has(cursor)) {
      current += 1;
      cursor = addDays(cursor, -1);
    }

    return { currentStreak: current, longestStreak: longest };
  }

  function computeReferenceMax(values) {
    const positives = values.filter((v) => v > 0).sort((a, b) => a - b);
    if (positives.length === 0) return { refMax: 0, allEqual: false };
    if (positives[0] === positives[positives.length - 1]) {
      return { refMax: positives[0], allEqual: true };
    }
    const idx = Math.floor(0.9 * (positives.length - 1));
    return { refMax: positives[idx], allEqual: false };
  }

  function computeIntensityLevel(studied, metric, refInfo) {
    if (!studied) return 0;
    if (metric <= 0 || refInfo.refMax <= 0) return 1;
    if (refInfo.allEqual) return 3;
    const ratio = Math.min(1, metric / refInfo.refMax);
    if (ratio <= 0.25) return 1;
    if (ratio <= 0.50) return 2;
    if (ratio <= 0.75) return 3;
    return 4;
  }

  function getDaySummaryForAll(dateKey) {
    const dayObj = hasOwn(state.logs, dateKey) ? state.logs[dateKey] : null;
    if (!dayObj) return { studied: false, count: 0, amount: 0 };
    let count = 0;
    let amount = 0;
    Object.keys(dayObj).forEach((tid) => {
      const e = dayObj[tid];
      if (!e) return;
      const amt = Number(e.amount) || 0;
      if (e.done || amt > 0) {
        count += 1;
        amount += amt;
      }
    });
    return {
      studied: count > 0,
      count,
      amount: Math.round(amount * 100) / 100
    };
  }

  function getTopicStats(topicId, rangeMonths) {
    const months = [3, 6, 12].includes(Number(rangeMonths))
      ? Number(rangeMonths)
      : state.settings.defaultRangeMonths;

    const isAll = topicId === '__ALL__';
    const topic = isAll ? null : getTopicById(topicId);
    const preferredUnit = isAll ? 'konsept' : (topic ? topic.unit : 'dk');
    const today = new Date();
    const todayKey = toDateKey(today);

    const rangeStartDate = subtractMonths(today, months);
    const rangeStartKey = toDateKey(rangeStartDate);
    const monOffset = (rangeStartDate.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    const gridStartDate = new Date(
      rangeStartDate.getFullYear(),
      rangeStartDate.getMonth(),
      rangeStartDate.getDate() - monOffset
    );
    const startKey = toDateKey(gridStartDate);

    const studiedDates = [];
    const positiveMetrics = [];
    const positiveMetricsByUnit = {};
    const totalByUnitMap = {};
    let totalAmount = 0;
    let totalSessions = 0;

    Object.keys(state.logs).forEach((dateKey) => {
      if (!isValidDateKey(dateKey) || dateKey > todayKey) return;
      if (isAll) {
        const s = getDaySummaryForAll(dateKey);
        if (s.studied) {
          studiedDates.push(dateKey);
          totalSessions += s.count;
          totalAmount += s.amount;
          positiveMetrics.push(s.count);
        }
      } else if (topic) {
        const e = getEntry(dateKey, topicId);
        if (e.done || e.amount > 0) {
          studiedDates.push(dateKey);
          totalSessions += 1;
          totalAmount += e.amount;
          if (e.amount > 0) {
            positiveMetrics.push(e.amount);
            totalByUnitMap[e.unit] = (totalByUnitMap[e.unit] || 0) + e.amount;
            if (!hasOwn(positiveMetricsByUnit, e.unit)) positiveMetricsByUnit[e.unit] = [];
            positiveMetricsByUnit[e.unit].push(e.amount);
          }
        }
      }
    });

    studiedDates.sort();
    const { currentStreak, longestStreak } = computeStreaksFromSortedDates(studiedDates, todayKey);
    const refInfo = computeReferenceMax(positiveMetrics);
    const refByUnit = {};
    Object.keys(positiveMetricsByUnit).forEach((u) => {
      refByUnit[u] = computeReferenceMax(positiveMetricsByUnit[u]);
    });

    const weeks = [];
    const monthLabels = [];
    let rangeAmount = 0;
    let rangeDays = 0;
    const rangeByUnitMap = {};
    let cursor = startKey;
    let lastLabeledCol = -3;

    while (cursor <= todayKey) {
      const week = [];
      let labelForCol = '';
      for (let row = 0; row < 7; row++) {
        const cellDateKey = addDays(cursor, row);
        const d = fromDateKey(cellDateKey);
        const isOutsideBefore = cellDateKey < rangeStartKey;
        const isFuture = cellDateKey > todayKey;
        if (!isOutsideBefore && !isFuture && d.getDate() === 1) {
          const colIdx = weeks.length;
          if (colIdx - lastLabeledCol >= 2) {
            labelForCol = MONTHS_SHORT[d.getMonth()] || '';
            lastLabeledCol = colIdx;
          }
        }
        if (isFuture || isOutsideBefore) {
          week.push({
            dateKey: cellDateKey,
            future: isFuture,
            outsideRange: isOutsideBefore,
            done: false,
            amount: 0,
            count: 0,
            unit: preferredUnit,
            level: -1,
            dateLabel: formatTurkishDate(cellDateKey)
          });
        } else if (isAll) {
          const s = getDaySummaryForAll(cellDateKey);
          if (s.studied) {
            rangeDays += 1;
            rangeAmount += s.count;
          }
          week.push({
            dateKey: cellDateKey,
            future: false,
            outsideRange: false,
            done: s.studied,
            amount: s.amount,
            count: s.count,
            unit: 'konsept',
            level: computeIntensityLevel(s.studied, s.count, refInfo),
            dateLabel: formatTurkishDate(cellDateKey)
          });
        } else if (topic) {
          const e = getEntry(cellDateKey, topicId);
          const studied = e.done || e.amount > 0;
          if (studied) {
            rangeDays += 1;
            rangeAmount += e.amount;
            if (e.amount > 0) {
              rangeByUnitMap[e.unit] = (rangeByUnitMap[e.unit] || 0) + e.amount;
            }
          }
          const cellRef = hasOwn(refByUnit, e.unit) ? refByUnit[e.unit] : refInfo;
          week.push({
            dateKey: cellDateKey,
            future: false,
            outsideRange: false,
            done: studied,
            amount: e.amount,
            count: studied ? 1 : 0,
            unit: e.unit,
            level: computeIntensityLevel(studied, e.amount, cellRef),
            dateLabel: formatTurkishDate(cellDateKey)
          });
        } else {
          week.push({
            dateKey: cellDateKey,
            future: false,
            outsideRange: false,
            done: false,
            amount: 0,
            count: 0,
            unit: preferredUnit,
            level: 0,
            dateLabel: formatTurkishDate(cellDateKey)
          });
        }
      }

      if (weeks.length === 0 && !labelForCol) {
        const firstVisibleDay = rangeStartDate;
        // Only label col 0 if next month doesn't immediately start on col 1
        const nextWeekStart = fromDateKey(addDays(cursor, 7));
        if (firstVisibleDay.getMonth() === nextWeekStart.getMonth()) {
          labelForCol = MONTHS_SHORT[firstVisibleDay.getMonth()] || '';
          lastLabeledCol = 0;
        }
      }

      weeks.push(week);
      monthLabels.push(labelForCol);
      cursor = addDays(cursor, 7);
    }

    const totalByUnit = buildUnitBreakdown(totalByUnitMap, preferredUnit);
    const rangeByUnit = buildUnitBreakdown(rangeByUnitMap, preferredUnit);
    const totalAmountLabel = isAll
      ? `${totalSessions} kayıt`
      : formatUnitBreakdown(totalByUnit, preferredUnit);
    const rangeAmountLabel = isAll
      ? `${rangeAmount} çalışma kaydı`
      : formatUnitBreakdown(rangeByUnit, preferredUnit);

    return {
      isAll,
      topic: topic ? { ...topic } : null,
      unitLabel: preferredUnit,
      todayKey,
      rangeStartKey,
      rangeMonths: months,
      currentStreak,
      longestStreak,
      totalDays: studiedDates.length,
      totalAmount: Math.round(totalAmount * 100) / 100,
      totalByUnit,
      totalAmountLabel,
      totalSessions,
      rangeDays,
      rangeAmount: Math.round(rangeAmount * 100) / 100,
      rangeByUnit,
      rangeAmountLabel,
      refMax: refInfo.refMax,
      weeks,
      monthLabels
    };
  }

  function countDataStats(dataObj) {
    const topics = Array.isArray(dataObj && dataObj.topics) ? dataObj.topics : [];
    const activeTopicsCount = topics.filter((t) => t.active).length;
    const archivedTopicsCount = topics.length - activeTopicsCount;
    const logs = (dataObj && dataObj.logs && typeof dataObj.logs === 'object') ? dataObj.logs : {};
    const logDays = Object.keys(logs);
    let logEntriesCount = 0;
    logDays.forEach((dk) => {
      const dayObj = logs[dk];
      if (dayObj && typeof dayObj === 'object') {
        logEntriesCount += Object.keys(dayObj).length;
      }
    });
    return {
      topicsCount: topics.length,
      activeTopicsCount,
      archivedTopicsCount,
      logDaysCount: logDays.length,
      logEntriesCount
    };
  }

  function exportJson() {
    return JSON.stringify(state, null, 2);
  }

  function previewImport(jsonText) {
    let parsedRaw;
    try {
      parsedRaw = JSON.parse(String(jsonText || ''));
    } catch (_) {
      return { ok: false, error: 'Geçersiz JSON dosyası.' };
    }
    const validated = validateAndNormalizeData(parsedRaw, { strictImport: true });
    if (!validated) {
      return {
        ok: false,
        error: 'Eksik veya geçersiz yedek dosyası (version, settings, topics ve logs alanları zorunludur).'
      };
    }
    return {
      ok: true,
      incoming: countDataStats(validated),
      current: countDataStats(state)
    };
  }

  function importJson(jsonText) {
    let parsedRaw;
    try {
      parsedRaw = JSON.parse(String(jsonText || ''));
    } catch (_) {
      return { ok: false, error: 'Geçersiz JSON dosyası.' };
    }
    const validated = validateAndNormalizeData(parsedRaw, { strictImport: true });
    if (!validated) {
      return {
        ok: false,
        error: 'Eksik veya geçersiz yedek dosyası (version, settings, topics ve logs alanları zorunludur).'
      };
    }
    state = validated;
    normalizeOrders();
    return { ok: true, ...countDataStats(state) };
  }

  global.AeroStore = {
    MAX_ACTIVE_TOPICS,
    MONTHS_SHORT,
    MONTHS_FULL,
    DAYS_SHORT_MON,
    isValidDateKey,
    toDateKey,
    fromDateKey,
    addDays,
    diffDays,
    journalDayToDateKey,
    dateKeyToJournalDay,
    formatTurkishDate,
    formatTurkishShortDate,
    normalizeTr,
    matchesQuery,
    defaultStepForUnit,
    load,
    save,
    flush,
    onPersistStatus,
    getLastPersistStatus,
    getState,
    getSettings,
    updateSettings,
    getActiveTopics,
    getArchivedTopics,
    getAllTopics,
    getTopicById,
    addTopic,
    updateTopic,
    archiveTopic,
    restoreTopic,
    deleteTopicPermanently,
    moveTopic,
    getEntry,
    toggleDone,
    setAmount,
    stepAmount,
    getTopicsForDate,
    getCurrentStreak,
    getTopicTotals,
    getTopicStats,
    exportJson,
    previewImport,
    importJson
  };
})(typeof window !== 'undefined' ? window : globalThis);
