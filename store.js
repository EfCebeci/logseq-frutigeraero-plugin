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

  function toDateKey(input) {
    if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input)) {
      return input;
    }
    const d = input instanceof Date ? input : new Date(input || Date.now());
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }

  function fromDateKey(dateKey) {
    const parts = String(dateKey).split('-').map(Number);
    return new Date(parts[0], (parts[1] || 1) - 1, parts[2] || 1);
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
    return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
  }

  function dateKeyToJournalDay(dateKey) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(dateKey || ''))) return null;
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

  function validateAndNormalizeData(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return null;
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
          createdAt: /^\d{4}-\d{2}-\d{2}$/.test(String(t.createdAt || ''))
            ? t.createdAt
            : toDateKey(new Date())
        });
      });
    } else {
      return null;
    }

    const logs = {};
    if (raw.logs && typeof raw.logs === 'object' && !Array.isArray(raw.logs)) {
      Object.keys(raw.logs).forEach((dateKey) => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return;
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
          cleanDay[topicId] = { done: true, amount: safeAmount };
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
  let saveQueue = Promise.resolve();
  let graphGeneration = 0; // bumped on every load() (graph switch) to invalidate stale writes
  let pendingFlushTimer = null;
  let pendingFlushArgs = null; // { gen, graphKey } captured at save() time

  function getLocalStorageKey() {
    return `aero-daily-tracker-v1:${currentGraphKey}`;
  }

  async function readCurrentGraphName() {
    try {
      if (global.logseq && global.logseq.App && typeof global.logseq.App.getCurrentGraph === 'function') {
        const g = await global.logseq.App.getCurrentGraph();
        if (g && (g.name || g.path || g.url)) {
          return String(g.name || g.path || g.url);
        }
      }
    } catch (_) {
      // Ignore outside Logseq or before graph ready
    }
    return 'default';
  }

  async function resolveGraphKey() {
    currentGraphKey = await readCurrentGraphName();
    return currentGraphKey;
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

  function readLocalBackup() {
    try {
      if (!global.localStorage) return null;
      return global.localStorage.getItem(getLocalStorageKey());
    } catch (_) {
      return null;
    }
  }

  function writeLocalBackup(jsonStr) {
    try {
      if (!global.localStorage) return;
      global.localStorage.setItem(getLocalStorageKey(), jsonStr);
    } catch (_) {
      // ignore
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
      candidates.push({ text: sandbox.text, fromFile: true });
    }
    if (!sandbox.ok) {
      // Plugin-global FileStorage is NOT graph-scoped: only use it when the graph
      // sandbox storage is unavailable, otherwise another graph's data could leak in.
      const fsr = await readStorage(getFileStorage(), STORAGE_FILE);
      if (fsr.ok && fsr.text) candidates.push({ text: fsr.text, fromFile: true });
    }
    const localText = readLocalBackup();
    if (localText) {
      candidates.push({ text: localText, fromFile: false });
    }

    // Newest copy wins (file wins ties, so legacy data without savedAt prefers the file)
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
        best = { data: parsed, fromFile: c.fromFile };
      }
    });

    if (myGen !== graphGeneration) {
      return state; // superseded by a newer load()
    }

    if (best) {
      state = best.data;
      normalizeOrders();
      writeLocalBackup(JSON.stringify(state));
      if (!best.fromFile) {
        await persistNow(myGen, currentGraphKey);
      }
    } else {
      state = createDefaultData();
      save();
      await flush();
    }

    return state;
  }

  async function persistNow(gen, graphKey) {
    if (gen !== graphGeneration) return false;
    // Re-check the host graph right before writing: the graph may have switched
    // before our onCurrentGraphChanged handler ran.
    const hostGraph = await readCurrentGraphName();
    if (hostGraph !== graphKey || gen !== graphGeneration) return false;
    const jsonStr = JSON.stringify(state); // compact: ~40% smaller than pretty-printed
    const sandboxOk = await tryWriteText(getSandboxStorage(), STORAGE_FILE, jsonStr);
    if (!sandboxOk) {
      await tryWriteText(getFileStorage(), STORAGE_FILE, jsonStr);
    }
    return true;
  }

  function startFlush() {
    if (pendingFlushTimer) {
      clearTimeout(pendingFlushTimer);
      pendingFlushTimer = null;
    }
    if (!pendingFlushArgs) return saveQueue;
    const { gen, graphKey } = pendingFlushArgs;
    pendingFlushArgs = null;
    saveQueue = saveQueue
      .catch(() => {})
      .then(() => persistNow(gen, graphKey))
      .catch(() => false);
    return saveQueue;
  }

  // Cheap & synchronous for the UI: localStorage backup is written immediately,
  // the data file is written once after SAVE_DEBOUNCE_MS of inactivity.
  function save() {
    state.savedAt = Date.now();
    writeLocalBackup(JSON.stringify(state));
    pendingFlushArgs = { gen: graphGeneration, graphKey: currentGraphKey };
    if (pendingFlushTimer) clearTimeout(pendingFlushTimer);
    pendingFlushTimer = setTimeout(startFlush, SAVE_DEBOUNCE_MS);
    return Promise.resolve();
  }

  // Forces any pending debounced write to disk now (e.g. before unload).
  function flush() {
    return Promise.resolve(startFlush()).catch(() => {});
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

    const cleanUnit = String(unit || '').trim().slice(0, 16) || 'dk';
    const parsedStep = Number(step);
    const cleanStep = Number.isFinite(parsedStep) && parsedStep > 0
      ? Math.round(parsedStep * 100) / 100
      : defaultStepForUnit(cleanUnit);

    const archivedMatch = state.topics.find((t) => !t.active && normalizeTr(t.name) === normName);
    if (archivedMatch) {
      archivedMatch.name = cleanName.slice(0, 80);
      archivedMatch.unit = cleanUnit;
      archivedMatch.step = cleanStep;
      archivedMatch.active = true;
      archivedMatch.order = activeTopics.length;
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
      topic.unit = String(unit || '').trim().slice(0, 16) || 'dk';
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
    const dayObj = hasOwn(state.logs, dateKey) ? state.logs[dateKey] : null;
    const entry = dayObj && hasOwn(dayObj, topicId) ? dayObj[topicId] : null;
    if (!entry) return { done: false, amount: 0 };
    const amount = Number.isFinite(Number(entry.amount)) ? Number(entry.amount) : 0;
    const done = Boolean(entry.done) || amount > 0;
    return { done, amount };
  }

  function setEntryInternal(dateKey, topicId, done, amount) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return { done: false, amount: 0 };
    // Security: only write logs for real, known topics (no arbitrary/prototype keys)
    if (!SAFE_ID_RE.test(String(topicId)) || !getTopicById(topicId)) return { done: false, amount: 0 };
    if (!done && amount <= 0) {
      if (hasOwn(state.logs, dateKey)) {
        delete state.logs[dateKey][topicId];
        if (Object.keys(state.logs[dateKey]).length === 0) {
          delete state.logs[dateKey];
        }
      }
      return { done: false, amount: 0 };
    }
    if (!hasOwn(state.logs, dateKey)) state.logs[dateKey] = {};
    const record = {
      done: Boolean(done) || amount > 0,
      amount: Math.max(0, amount)
    };
    state.logs[dateKey][topicId] = record;
    return { ...record };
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
    const todayKey = toDateKey(new Date());
    let totalDays = 0;
    let totalAmount = 0;
    Object.keys(state.logs).forEach((dateKey) => {
      if (dateKey > todayKey) return;
      const e = getEntry(dateKey, topicId);
      if (e.done || e.amount > 0) {
        totalDays += 1;
        totalAmount += e.amount;
      }
    });
    return { totalDays, totalAmount: Math.round(totalAmount * 100) / 100 };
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
    const today = new Date();
    const todayKey = toDateKey(today);

    const rawStart = new Date(today.getFullYear(), today.getMonth() - months, today.getDate());
    const monOffset = (rawStart.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6
    rawStart.setDate(rawStart.getDate() - monOffset);
    const startKey = toDateKey(rawStart);

    const studiedDates = [];
    const positiveMetrics = [];
    let totalAmount = 0;
    let totalSessions = 0;

    Object.keys(state.logs).forEach((dateKey) => {
      if (dateKey > todayKey) return;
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
          if (e.amount > 0) positiveMetrics.push(e.amount);
        }
      }
    });

    studiedDates.sort();
    const { currentStreak, longestStreak } = computeStreaksFromSortedDates(studiedDates, todayKey);
    const refInfo = computeReferenceMax(positiveMetrics);

    const weeks = [];
    const monthLabels = [];
    let rangeAmount = 0;
    let rangeDays = 0;
    let cursor = startKey;
    let lastLabeledCol = -3;

    while (cursor <= todayKey) {
      const week = [];
      let labelForCol = '';
      for (let row = 0; row < 7; row++) {
        const cellDateKey = addDays(cursor, row);
        const d = fromDateKey(cellDateKey);
        if (d.getDate() === 1 && cellDateKey <= todayKey) {
          const colIdx = weeks.length;
          if (colIdx - lastLabeledCol >= 2) {
            labelForCol = MONTHS_SHORT[d.getMonth()] || '';
            lastLabeledCol = colIdx;
          }
        }
        if (cellDateKey > todayKey) {
          week.push({
            dateKey: cellDateKey,
            future: true,
            done: false,
            amount: 0,
            count: 0,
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
            done: s.studied,
            amount: s.amount,
            count: s.count,
            level: computeIntensityLevel(s.studied, s.count, refInfo),
            dateLabel: formatTurkishDate(cellDateKey)
          });
        } else if (topic) {
          const e = getEntry(cellDateKey, topicId);
          const studied = e.done || e.amount > 0;
          if (studied) {
            rangeDays += 1;
            rangeAmount += e.amount;
          }
          week.push({
            dateKey: cellDateKey,
            future: false,
            done: studied,
            amount: e.amount,
            count: studied ? 1 : 0,
            level: computeIntensityLevel(studied, e.amount, refInfo),
            dateLabel: formatTurkishDate(cellDateKey)
          });
        } else {
          week.push({
            dateKey: cellDateKey,
            future: false,
            done: false,
            amount: 0,
            count: 0,
            level: 0,
            dateLabel: formatTurkishDate(cellDateKey)
          });
        }
      }

      if (weeks.length === 0 && !labelForCol) {
        const firstDay = fromDateKey(cursor);
        // Only label col 0 if next month doesn't immediately start on col 1
        const nextWeekStart = fromDateKey(addDays(cursor, 7));
        if (firstDay.getMonth() === nextWeekStart.getMonth()) {
          labelForCol = MONTHS_SHORT[firstDay.getMonth()] || '';
          lastLabeledCol = 0;
        }
      }

      weeks.push(week);
      monthLabels.push(labelForCol);
      cursor = addDays(cursor, 7);
    }

    return {
      isAll,
      topic: topic ? { ...topic } : null,
      unitLabel: isAll ? 'konsept' : (topic ? topic.unit : 'dk'),
      todayKey,
      rangeMonths: months,
      currentStreak,
      longestStreak,
      totalDays: studiedDates.length,
      totalAmount: Math.round(totalAmount * 100) / 100,
      totalSessions,
      rangeDays,
      rangeAmount: Math.round(rangeAmount * 100) / 100,
      refMax: refInfo.refMax,
      weeks,
      monthLabels
    };
  }

  function exportJson() {
    return JSON.stringify(state, null, 2);
  }

  function importJson(jsonText) {
    let parsedRaw;
    try {
      parsedRaw = JSON.parse(String(jsonText || ''));
    } catch (_) {
      return { ok: false, error: 'Geçersiz JSON dosyası.' };
    }
    const validated = validateAndNormalizeData(parsedRaw);
    if (!validated) {
      return { ok: false, error: 'JSON yapısı Aero Daily Tracker formatıyla uyuşmuyor.' };
    }
    state = validated;
    normalizeOrders();
    return { ok: true, topicsCount: state.topics.length };
  }

  global.AeroStore = {
    MAX_ACTIVE_TOPICS,
    MONTHS_SHORT,
    MONTHS_FULL,
    DAYS_SHORT_MON,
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
    importJson
  };
})(typeof window !== 'undefined' ? window : globalThis);
