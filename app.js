(function () {
  'use strict';

  const activeSlots = new Map(); // slot -> { slot, dateKey, uuid }
  const inlineDrafts = Object.create(null); // dateKey -> { name, unit }

  const uiState = {
    activeTab: 'streaks', // 'streaks' | 'topics'
    selectedTopicId: null, // topic id or '__ALL__'
    rangeMonths: 6,
    searchQuery: '',
    selectedDayKey: null,
    editingTopicId: null,
    confirmDeleteTopicId: null
  };

  let ensuringPromise = null;
  let bannerTimer = null;
  let preferredDateFormat = 'MMM do, yyyy';
  let pendingImportText = null;
  let lastPersistErrorNotified = false;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatNumber(num) {
    const n = Number(num) || 0;
    if (Number.isInteger(n)) return String(n);
    return String(Math.round(n * 100) / 100);
  }

  function ensureValidSelectedTopic() {
    const all = AeroStore.getAllTopics();
    if (uiState.selectedTopicId === '__ALL__') return;
    if (uiState.selectedTopicId && AeroStore.getTopicById(uiState.selectedTopicId)) {
      return;
    }
    const active = AeroStore.getActiveTopics();
    if (active.length > 0) {
      uiState.selectedTopicId = active[0].id;
    } else if (all.length > 0) {
      uiState.selectedTopicId = all[0].id;
    } else {
      uiState.selectedTopicId = '__ALL__';
    }
  }

  async function refreshPreferredDateFormat() {
    try {
      const cfg = await logseq.App.getUserConfigs();
      if (cfg && cfg.preferredDateFormat) {
        preferredDateFormat = cfg.preferredDateFormat;
      }
    } catch (_) {
      // keep default
    }
  }

  function getOrdinalSuffix(day) {
    if (day >= 11 && day <= 13) return day + 'th';
    switch (day % 10) {
      case 1: return day + 'st';
      case 2: return day + 'nd';
      case 3: return day + 'rd';
      default: return day + 'th';
    }
  }

  function formatLogseqJournalTitle(dateKey, fmt) {
    const EN_MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const EN_MONTHS_FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const EN_DAYS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const EN_DAYS_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const d = AeroStore.fromDateKey(dateKey);
    const yyyy = String(d.getFullYear());
    const yy = yyyy.slice(-2);
    const mIdx = d.getMonth();
    const M = String(mIdx + 1);
    const MM = M.padStart(2, '0');
    const day = d.getDate();
    const dd = String(day).padStart(2, '0');
    const dow = d.getDay();

    const pattern = String(fmt || 'MMM do, yyyy');
    return pattern.replace(/yyyy|yy|MMMM|MMM|MM|M|dd|do|d|EEEE|EEE|EE|E/g, (tok) => {
      switch (tok) {
        case 'yyyy': return yyyy;
        case 'yy': return yy;
        case 'MMMM': return EN_MONTHS_FULL[mIdx];
        case 'MMM': return EN_MONTHS_SHORT[mIdx];
        case 'MM': return MM;
        case 'M': return M;
        case 'dd': return dd;
        case 'do': return getOrdinalSuffix(day);
        case 'd': return String(day);
        case 'EEEE': return EN_DAYS_FULL[dow];
        case 'EEE':
        case 'EE':
        case 'E': return EN_DAYS_SHORT[dow];
        default: return tok;
      }
    });
  }

  function buildDailyTemplate(dateKey) {
    const topics = AeroStore.getTopicsForDate(dateKey);
    const activeCount = AeroStore.getActiveTopics().length;
    const draft = inlineDrafts[dateKey] || { name: '', unit: 'dk' };

    let doneCount = 0;
    const rowsHtml = topics.map((topic) => {
      const entry = AeroStore.getEntry(dateKey, topic.id);
      const isDone = entry.done || entry.amount > 0;
      if (isDone) doneCount += 1;
      const streak = AeroStore.getCurrentStreak(topic.id);
      const amountVal = entry.amount > 0 ? formatNumber(entry.amount) : '';

      return `
        <div class="aero-daily-row ${isDone ? 'is-done' : ''}">
          <div class="aero-row-left">
            <button
              type="button"
              class="aero-check-btn ${isDone ? 'is-done' : ''}"
              data-on-click="toggleTopic"
              data-date="${escapeHtml(dateKey)}"
              data-topic-id="${escapeHtml(topic.id)}"
              title="${isDone ? 'Çalışıldı işaretini kaldır' : 'Çalışıldı olarak işaretle'}"
            >
              ${isDone ? '<span class="aero-check-mark">✓</span>' : ''}
            </button>
            <button
              type="button"
              class="aero-topic-btn"
              data-on-click="openTopicStreak"
              data-topic-id="${escapeHtml(topic.id)}"
              data-rect
              title="${escapeHtml(topic.name)} çalışma serisini aç"
            >
              <span>${escapeHtml(topic.name)}</span>
            </button>
            ${isDone ? '<span class="aero-done-badge">Çalışıldı.</span>' : ''}
            ${topic.isArchivedOnDate ? '<span class="aero-archived-tag">arşiv</span>' : ''}
          </div>
          <div class="aero-row-right">
            <span class="aero-mini-streak ${streak === 0 ? 'is-zero' : ''}" title="Güncel seri">✦ ${streak}g</span>
            <div class="aero-qty-group">
              <button
                type="button"
                class="aero-step-btn"
                data-on-click="stepTopicAmount"
                data-date="${escapeHtml(dateKey)}"
                data-topic-id="${escapeHtml(topic.id)}"
                data-delta="${escapeHtml(String(-topic.step))}"
                title="-${escapeHtml(String(topic.step))} ${escapeHtml(topic.unit)}"
              ><span>−</span></button>
              <input
                type="number"
                class="aero-amount-input"
                min="0"
                step="any"
                placeholder="0"
                value="${escapeHtml(amountVal)}"
                data-on-change="changeTopicAmount"
                data-date="${escapeHtml(dateKey)}"
                data-topic-id="${escapeHtml(topic.id)}"
              />
              <span class="aero-unit-text">${escapeHtml(entry.unit || topic.unit)}</span>
              <button
                type="button"
                class="aero-step-btn"
                data-on-click="stepTopicAmount"
                data-date="${escapeHtml(dateKey)}"
                data-topic-id="${escapeHtml(topic.id)}"
                data-delta="${escapeHtml(String(topic.step))}"
                title="+${escapeHtml(String(topic.step))} ${escapeHtml(topic.unit)}"
              ><span>+</span></button>
            </div>
            ${!topic.isArchivedOnDate ? `
              <button
                type="button"
                class="aero-remove-btn"
                data-on-click="archiveTopicFromDaily"
                data-topic-id="${escapeHtml(topic.id)}"
                title="Bu konsepti günlük listeden çıkar (geçmiş serisi korunur)"
              ><span>×</span></button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    const limitReached = activeCount >= AeroStore.MAX_ACTIVE_TOPICS;

    return `
      <div class="aero-daily-card">
        <div class="aero-daily-head">
          <div class="aero-daily-title-wrap">
            <span class="aero-daily-orb">✦</span>
            <span class="aero-daily-title">Günlük Çalışma Takibi</span>
            <span class="aero-daily-date">${escapeHtml(AeroStore.formatTurkishDate(dateKey))}</span>
          </div>
          <div class="aero-daily-actions">
            <span class="aero-daily-summary">${doneCount} / ${topics.length} Çalışıldı</span>
            <button
              type="button"
              class="aero-open-streaks-btn"
              data-on-click="openStreakMenu"
              data-rect
              title="Frutiger Aero Seri Takvimini Aç"
            >
              <span>Seriler &amp; Ara</span>
            </button>
          </div>
        </div>

        <div class="aero-daily-list">
          ${topics.length > 0 ? rowsHtml : '<div class="aero-empty-note">Henüz aktif konsept yok. Aşağıdan hemen ekleyebilirsin.</div>'}
        </div>

        <div class="aero-inline-add">
          <input
            type="text"
            class="aero-inline-input aero-inline-name"
            placeholder="${limitReached ? '30/30 sınırına ulaşıldı' : 'Yeni konsept ekle (örn: Algoritma Analizi)...'}"
            value="${escapeHtml(draft.name || '')}"
            data-on-input="onDraftNameInput"
            data-date="${escapeHtml(dateKey)}"
            ${limitReached ? 'disabled' : ''}
          />
          <input
            type="text"
            class="aero-inline-input aero-inline-unit"
            placeholder="dk"
            value="${escapeHtml(draft.unit || 'dk')}"
            data-on-input="onDraftUnitInput"
            data-date="${escapeHtml(dateKey)}"
            ${limitReached ? 'disabled' : ''}
          />
          <button
            type="button"
            class="aero-inline-add-btn"
            data-on-click="addTopicFromDaily"
            data-date="${escapeHtml(dateKey)}"
            ${limitReached ? 'disabled' : ''}
          ><span>+ Ekle</span></button>
          <span class="aero-limit-pill">${activeCount}/${AeroStore.MAX_ACTIVE_TOPICS}</span>
        </div>
      </div>
    `.replace(/>\s+</g, '><').trim();
  }

  function renderDailySlot(slot, dateKey) {
    const template = buildDailyTemplate(dateKey);
    logseq.provideUI({
      key: slot,
      slot,
      reset: false,
      template
    });
  }

  async function refreshAllDailySlots() {
    const entries = Array.from(activeSlots.entries());
    if (entries.length === 0) return;
    const checks = await Promise.all(
      entries.map(async ([slot, info]) => {
        let rect = null;
        try {
          rect = await logseq.App.queryElementRect(`#${slot}`);
        } catch (_) {
          rect = null;
        }
        return { slot, info, alive: Boolean(rect) };
      })
    );
    checks.forEach(({ slot, info, alive }) => {
      if (!alive) {
        activeSlots.delete(slot);
        return;
      }
      renderDailySlot(slot, info.dateKey);
    });
  }

  function treeContainsAeroMacro(blocks, targetDateKey) {
    if (!Array.isArray(blocks)) return false;
    const macroRe = /\{\{\s*renderer\s+:?aero-daily(?:\s*,\s*([^}\r\n]*))?\s*\}\}/gi;
    for (const blk of blocks) {
      if (blk && typeof blk.content === 'string') {
        macroRe.lastIndex = 0;
        let m;
        while ((m = macroRe.exec(blk.content)) !== null) {
          const argDate = String(m[1] || '').trim();
          if (!targetDateKey || !argDate || argDate === targetDateKey) {
            return true;
          }
        }
      }
      if (blk && Array.isArray(blk.children) && treeContainsAeroMacro(blk.children, targetDateKey)) {
        return true;
      }
    }
    return false;
  }

  async function findJournalPageByDay(journalDayInt) {
    try {
      const res = await logseq.DB.datascriptQuery(`
        [:find (pull ?p [:block/uuid :block/name :block/original-name :block/journal-day])
         :where
         [?p :block/journal? true]
         [?p :block/journal-day ${Number(journalDayInt)}]]
      `);
      const list = (res || []).flat().filter(Boolean);
      return list[0] || null;
    } catch (err) {
      console.warn('[AeroDaily] journal query failed:', err);
      return null;
    }
  }

  async function ensureTodayDailyWidget() {
    if (ensuringPromise) return ensuringPromise;
    ensuringPromise = (async () => {
      try {
        const todayKey = AeroStore.toDateKey(new Date());
        const todayInt = AeroStore.dateKeyToJournalDay(todayKey);
        let pageObj = await findJournalPageByDay(todayInt);
        let pageName = pageObj ? (pageObj['original-name'] || pageObj.originalName || pageObj.name) : null;

        if (!pageName) {
          await refreshPreferredDateFormat();
          pageName = formatLogseqJournalTitle(todayKey, preferredDateFormat);
          await logseq.Editor.createPage(pageName, {}, { journal: true, redirect: false });
        }

        const blocks = await logseq.Editor.getPageBlocksTree(pageName);
        if (treeContainsAeroMacro(blocks, todayKey)) {
          return { ok: true, alreadyExists: true, pageName };
        }

        const macroText = `{{renderer :aero-daily, ${todayKey}}}`;
        if (
          Array.isArray(blocks) &&
          blocks.length === 1 &&
          !(blocks[0].content || '').trim() &&
          (!blocks[0].children || blocks[0].children.length === 0)
        ) {
          await logseq.Editor.updateBlock(blocks[0].uuid, macroText);
          await logseq.Editor.insertBlock(blocks[0].uuid, '', { sibling: true, before: false });
        } else if (Array.isArray(blocks) && blocks.length > 0) {
          await logseq.Editor.prependBlockInPage(pageName, macroText);
        } else {
          await logseq.Editor.appendBlockInPage(pageName, macroText);
        }

        return { ok: true, inserted: true, pageName };
      } catch (err) {
        console.error('[AeroDaily] ensureTodayDailyWidget error:', err);
        return { ok: false, error: err && err.message };
      } finally {
        ensuringPromise = null;
      }
    })();
    return ensuringPromise;
  }

  async function navigateToDailyDate(dateKey) {
    try {
      const jDay = AeroStore.dateKeyToJournalDay(dateKey);
      let pageObj = jDay ? await findJournalPageByDay(jDay) : null;
      let pageName = pageObj ? (pageObj['original-name'] || pageObj.originalName || pageObj.name) : null;
      if (!pageName) {
        await refreshPreferredDateFormat();
        pageName = formatLogseqJournalTitle(dateKey, preferredDateFormat);
        await logseq.Editor.createPage(pageName, {}, { journal: true, redirect: false });
      }
      logseq.hideMainUI();
      await logseq.App.pushState('page', { name: pageName });
    } catch (err) {
      showUiBanner('Günlük sayfası açılamadı: ' + (err && err.message ? err.message : 'Bilinmeyen hata'), true);
    }
  }

  // ===== MAIN UI DOM & RENDERING =====

  const dom = {};

  function cacheDom() {
    dom.backdrop = document.getElementById('aero-backdrop');
    dom.popover = document.getElementById('aero-popover');
    dom.tabBtnStreaks = document.getElementById('tab-btn-streaks');
    dom.tabBtnTopics = document.getElementById('tab-btn-topics');
    dom.tabTopicsCount = document.getElementById('tab-topics-count');
    dom.btnInsertToday = document.getElementById('btn-insert-today');
    dom.btnCloseUi = document.getElementById('btn-close-ui');
    dom.banner = document.getElementById('aero-ui-banner');

    dom.panelStreaks = document.getElementById('panel-streaks');
    dom.panelTopics = document.getElementById('panel-topics');

    dom.searchInput = document.getElementById('topic-search-input');
    dom.btnClearSearch = document.getElementById('btn-clear-search');
    dom.topicPills = document.getElementById('topic-pills');
    dom.selectedTopicName = document.getElementById('selected-topic-name');
    dom.selectedTopicUnit = document.getElementById('selected-topic-unit');
    dom.btnRestoreSelected = document.getElementById('btn-restore-selected');
    dom.rangeButtons = Array.from(document.querySelectorAll('.aero-range-btn'));

    dom.statCurrentStreak = document.getElementById('stat-current-streak');
    dom.statLongestStreak = document.getElementById('stat-longest-streak');
    dom.statTotalAmount = document.getElementById('stat-total-amount');
    dom.statTotalDays = document.getElementById('stat-total-days');

    dom.heatmapStage = document.getElementById('heatmap-stage');
    dom.heatmapRangeSummary = document.getElementById('heatmap-range-summary');
    dom.tooltip = document.getElementById('aero-tooltip');

    dom.dayEditorBar = document.getElementById('day-editor-bar');
    dom.dayEditorDate = document.getElementById('day-editor-date');
    dom.dayEditorStatus = document.getElementById('day-editor-status');
    dom.btnDayToggle = document.getElementById('btn-day-toggle');
    dom.dayAmountWrap = document.getElementById('day-amount-wrap');
    dom.btnDayMinus = document.getElementById('btn-day-minus');
    dom.inputDayAmount = document.getElementById('input-day-amount');
    dom.dayEditorUnit = document.getElementById('day-editor-unit');
    dom.btnDayPlus = document.getElementById('btn-day-plus');
    dom.btnGotoDaily = document.getElementById('btn-goto-daily');

    dom.capacityLabel = document.getElementById('capacity-label');
    dom.capacityFill = document.getElementById('capacity-fill');
    dom.formAddTopic = document.getElementById('form-add-topic');
    dom.newTopicName = document.getElementById('new-topic-name');
    dom.newTopicUnit = document.getElementById('new-topic-unit');
    dom.newTopicStep = document.getElementById('new-topic-step');
    dom.btnAddTopic = document.getElementById('btn-add-topic');
    dom.presetChips = Array.from(document.querySelectorAll('.aero-preset-chip'));
    dom.activeTopicsList = document.getElementById('active-topics-list');
    dom.archivedCount = document.getElementById('archived-count');
    dom.archivedTopicsList = document.getElementById('archived-topics-list');
    dom.chkWorkspaceBg = document.getElementById('chk-workspace-bg');
    dom.importConfirmBox = document.getElementById('import-confirm-box');
    dom.importConfirmText = document.getElementById('import-confirm-text');
    dom.btnConfirmImport = document.getElementById('btn-confirm-import');
    dom.btnCancelImport = document.getElementById('btn-cancel-import');
    dom.btnExportJson = document.getElementById('btn-export-json');
    dom.btnImportJson = document.getElementById('btn-import-json');
    dom.inputImportFile = document.getElementById('input-import-file');
  }

  function showUiBanner(text, isError) {
    if (!dom.banner) return;
    dom.banner.textContent = text;
    dom.banner.classList.toggle('is-error', Boolean(isError));
    dom.banner.hidden = false;
    if (bannerTimer) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      dom.banner.hidden = true;
    }, 3200);
  }

  function positionPopover(rect) {
    if (!dom.popover) return;
    const vw = window.innerWidth || 1200;
    const vh = window.innerHeight || 800;
    const width = Math.min(840, vw - 32);
    dom.popover.style.width = `${width}px`;

    let top = 48;
    let right = 16;
    if (rect && typeof rect.top === 'number') {
      const anchorBottom = typeof rect.bottom === 'number' && rect.bottom > 0 ? rect.bottom : rect.top + 28;
      top = Math.max(8, Math.min(anchorBottom + 8, vh - 300));
      if (typeof rect.right === 'number' && rect.right > 0) {
        right = Math.max(16, Math.min(vw - width - 16, vw - rect.right));
      }
    }

    dom.popover.style.top = `${top}px`;
    dom.popover.style.right = `${right}px`;
    dom.popover.style.left = 'auto';
    dom.popover.style.maxHeight = `${Math.max(360, vh - top - 20)}px`;
  }

  function hideTooltip() {
    if (dom.tooltip) dom.tooltip.hidden = true;
  }

  function showTooltipForCell(cellEl, cellData, unitLabel, isAll) {
    if (!dom.tooltip || !cellData || cellData.future) return;
    dom.tooltip.innerHTML = '';

    const dateSpan = document.createElement('span');
    dateSpan.className = 'aero-tooltip-date';
    dateSpan.textContent = cellData.dateLabel;

    const infoSpan = document.createElement('span');
    if (!cellData.done) {
      infoSpan.textContent = 'Çalışılmadı';
    } else if (isAll) {
      infoSpan.textContent = `Çalışıldı. · ${cellData.count} konsept${cellData.amount > 0 ? ` (${formatNumber(cellData.amount)} birim)` : ''}`;
    } else if (cellData.amount > 0) {
      infoSpan.textContent = `Çalışıldı. · ${formatNumber(cellData.amount)} ${cellData.unit || unitLabel}`;
    } else {
      infoSpan.textContent = 'Çalışıldı.';
    }

    dom.tooltip.appendChild(dateSpan);
    dom.tooltip.appendChild(infoSpan);
    dom.tooltip.hidden = false;

    const r = cellEl.getBoundingClientRect();
    const tw = dom.tooltip.offsetWidth || 160;
    const th = dom.tooltip.offsetHeight || 42;
    let left = r.left + r.width / 2 - tw / 2;
    left = Math.max(8, Math.min(window.innerWidth - tw - 8, left));
    let top = r.top - th - 8;
    if (top < 8) top = r.bottom + 8;

    dom.tooltip.style.left = `${left}px`;
    dom.tooltip.style.top = `${top}px`;
  }

  function getFilteredTopicsForPills() {
    const active = AeroStore.getActiveTopics();
    const archived = AeroStore.getArchivedTopics();
    const q = uiState.searchQuery.trim();
    if (!q) {
      return active;
    }
    // When searching, match active topics first, plus matching archived topics
    return active.concat(archived).filter((t) => AeroStore.matchesQuery(t.name, q));
  }

  function renderPills() {
    const q = uiState.searchQuery.trim();
    dom.btnClearSearch.hidden = q.length === 0;

    const filtered = getFilteredTopicsForPills();
    dom.topicPills.innerHTML = '';

    const addPill = (id, label, streak, isArchived) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'aero-topic-pill';
      if (uiState.selectedTopicId === id) btn.classList.add('is-selected');
      if (isArchived) btn.classList.add('is-archived');
      btn.dataset.topicId = id;

      const nameSpan = document.createElement('span');
      nameSpan.textContent = label;
      btn.appendChild(nameSpan);

      if (streak > 0) {
        const sSpan = document.createElement('span');
        sSpan.className = 'aero-pill-streak';
        sSpan.textContent = `✦${streak}`;
        btn.appendChild(sSpan);
      }

      btn.addEventListener('click', () => {
        uiState.selectedTopicId = id;
        renderMainUI();
      });
      dom.topicPills.appendChild(btn);
    };

    if (!q || AeroStore.matchesQuery('Tüm Konseptler Genel Bakış', q)) {
      addPill('__ALL__', 'Tüm Konseptler', AeroStore.getCurrentStreak('__ALL__'), false);
    }

    filtered.forEach((topic) => {
      const streak = AeroStore.getCurrentStreak(topic.id);
      const label = topic.active ? topic.name : `${topic.name} (arşiv)`;
      addPill(topic.id, label, streak, !topic.active);
    });

    if (filtered.length === 0 && q) {
      const empty = document.createElement('span');
      empty.className = 'aero-no-match';
      empty.textContent = `"${q}" ile eşleşen konsept bulunamadı.`;
      dom.topicPills.appendChild(empty);
    }
  }

  function renderHeatmapAndStats() {
    ensureValidSelectedTopic();
    const stats = AeroStore.getTopicStats(uiState.selectedTopicId, uiState.rangeMonths);

    if (stats.isAll) {
      dom.selectedTopicName.textContent = 'Tüm Konseptler (Genel Seri)';
      dom.selectedTopicUnit.textContent = 'karma';
      dom.btnRestoreSelected.hidden = true;
    } else if (stats.topic) {
      dom.selectedTopicName.textContent = stats.topic.name;
      dom.selectedTopicUnit.textContent = stats.topic.unit;
      dom.btnRestoreSelected.hidden = stats.topic.active;
    }

    dom.rangeButtons.forEach((btn) => {
      btn.classList.toggle('is-active', Number(btn.dataset.range) === uiState.rangeMonths);
    });

    dom.statCurrentStreak.textContent = `${stats.currentStreak} gün`;
    dom.statLongestStreak.textContent = `${stats.longestStreak} gün`;
    dom.statTotalAmount.innerHTML = stats.isAll
      ? `<span class="aero-stat-label">Toplam Oturum</span><span class="aero-stat-value">${stats.totalSessions} kayıt</span>`
      : `<span class="aero-stat-label">Toplam Miktar</span><span class="aero-stat-value">${escapeHtml(stats.totalAmountLabel)}</span>`;
    dom.statTotalDays.textContent = `${stats.totalDays} gün`;

    dom.heatmapRangeSummary.textContent = stats.isAll
      ? `Son ${stats.rangeMonths} ayda ${stats.rangeDays} aktif gün · ${stats.rangeAmount} çalışma kaydı`
      : `Son ${stats.rangeMonths} ayda ${stats.rangeDays} gün · ${stats.rangeAmountLabel}`;

    const cellSize = uiState.rangeMonths >= 12 ? 12 : (uiState.rangeMonths <= 3 ? 19 : 16);
    const cellGap = uiState.rangeMonths >= 12 ? 3 : (uiState.rangeMonths <= 3 ? 5 : 4.5);

    dom.heatmapStage.style.setProperty('--cell-size', `${cellSize}px`);
    dom.heatmapStage.style.setProperty('--cell-gap', `${cellGap}px`);
    dom.heatmapStage.innerHTML = '';
    hideTooltip();

    const dayAxis = document.createElement('div');
    dayAxis.className = 'aero-day-axis';
    AeroStore.DAYS_SHORT_MON.forEach((label, idx) => {
      const d = document.createElement('span');
      d.className = 'aero-day-label';
      d.textContent = idx === 0 || idx === 2 || idx === 4 ? label : '';
      dayAxis.appendChild(d);
    });

    const weeksWrap = document.createElement('div');
    weeksWrap.className = 'aero-weeks-wrap';

    const weeksGrid = document.createElement('div');
    weeksGrid.className = 'aero-weeks-grid';

    const monthRow = document.createElement('div');
    monthRow.className = 'aero-month-row';

    stats.weeks.forEach((week, colIdx) => {
      const col = document.createElement('div');
      col.className = 'aero-week-col';

      week.forEach((cell) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'aero-cell';
        if (cell.future || cell.outsideRange) {
          btn.classList.add('is-future');
          if (cell.outsideRange) btn.classList.add('is-outside-range');
          btn.disabled = true;
          btn.tabIndex = -1;
        } else {
          btn.classList.add(`level-${cell.level}`);
          if (uiState.selectedDayKey === cell.dateKey) {
            btn.classList.add('is-selected-day');
          }
          btn.addEventListener('mouseenter', () => {
            showTooltipForCell(btn, cell, stats.unitLabel, stats.isAll);
          });
          btn.addEventListener('mouseleave', hideTooltip);
          btn.addEventListener('click', () => {
            uiState.selectedDayKey = cell.dateKey;
            renderHeatmapAndStats();
            renderDayEditor();
          });
        }
        col.appendChild(btn);
      });

      weeksGrid.appendChild(col);

      const mSlot = document.createElement('span');
      mSlot.className = 'aero-month-slot';
      mSlot.textContent = stats.monthLabels[colIdx] || '';
      monthRow.appendChild(mSlot);
    });

    weeksWrap.appendChild(weeksGrid);
    weeksWrap.appendChild(monthRow);
    dom.heatmapStage.appendChild(dayAxis);
    dom.heatmapStage.appendChild(weeksWrap);

    renderDayEditor();
  }

  function renderDayEditor() {
    if (!uiState.selectedDayKey) {
      dom.dayEditorBar.hidden = true;
      return;
    }

    const dateKey = uiState.selectedDayKey;
    dom.dayEditorBar.hidden = false;
    dom.dayEditorDate.textContent = AeroStore.formatTurkishDate(dateKey);

    if (uiState.selectedTopicId === '__ALL__') {
      const active = AeroStore.getActiveTopics();
      let doneToday = 0;
      active.forEach((t) => {
        const e = AeroStore.getEntry(dateKey, t.id);
        if (e.done || e.amount > 0) doneToday += 1;
      });
      dom.dayEditorStatus.hidden = doneToday === 0;
      dom.dayEditorStatus.textContent = `${doneToday} konsept çalışıldı`;
      dom.btnDayToggle.hidden = true;
      dom.dayAmountWrap.hidden = true;
      return;
    }

    const topic = AeroStore.getTopicById(uiState.selectedTopicId);
    if (!topic) {
      dom.dayEditorBar.hidden = true;
      return;
    }

    const entry = AeroStore.getEntry(dateKey, topic.id);
    const isDone = entry.done || entry.amount > 0;

    dom.btnDayToggle.hidden = false;
    dom.dayAmountWrap.hidden = false;
    dom.dayEditorStatus.hidden = !isDone;
    dom.dayEditorStatus.textContent = 'Çalışıldı.';
    dom.btnDayToggle.textContent = isDone ? 'İşareti Kaldır' : 'Çalışıldı İşaretle';
    dom.inputDayAmount.value = entry.amount > 0 ? formatNumber(entry.amount) : '';
    dom.inputDayAmount.placeholder = '0';
    dom.dayEditorUnit.textContent = entry.unit || topic.unit;
  }

  function renderTopicsTab() {
    const active = AeroStore.getActiveTopics();
    const archived = AeroStore.getArchivedTopics();
    const settings = AeroStore.getSettings();

    if (dom.chkWorkspaceBg) {
      dom.chkWorkspaceBg.checked = settings.workspaceAeroBg !== false;
    }

    dom.capacityLabel.textContent = `${active.length} / ${AeroStore.MAX_ACTIVE_TOPICS} aktif`;
    const pct = Math.min(100, Math.round((active.length / AeroStore.MAX_ACTIVE_TOPICS) * 100));
    dom.capacityFill.style.width = `${pct}%`;

    const atLimit = active.length >= AeroStore.MAX_ACTIVE_TOPICS;
    dom.btnAddTopic.disabled = atLimit;
    dom.newTopicName.disabled = atLimit;
    dom.newTopicName.placeholder = atLimit
      ? 'Maksimum 30 konsept sınırına ulaşıldı'
      : 'Konsept adı (örn: Algoritma Analizi)';

    // Active list
    dom.activeTopicsList.innerHTML = '';
    if (active.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'aero-muted';
      empty.textContent = 'Henüz aktif konsept yok. Yukarıdaki formdan yeni bir konsept ekleyebilirsin.';
      dom.activeTopicsList.appendChild(empty);
    } else {
      active.forEach((topic, index) => {
        const row = document.createElement('div');
        row.className = 'aero-manage-row';

        if (uiState.editingTopicId === topic.id) {
          const main = document.createElement('div');
          main.className = 'aero-manage-main';

          const nameIn = document.createElement('input');
          nameIn.type = 'text';
          nameIn.className = 'aero-edit-inline-input';
          nameIn.style.flex = '1 1 160px';
          nameIn.value = topic.name;
          nameIn.maxLength = 80;

          const unitIn = document.createElement('input');
          unitIn.type = 'text';
          unitIn.className = 'aero-edit-inline-input is-sm';
          unitIn.value = topic.unit;
          unitIn.maxLength = 16;

          const stepIn = document.createElement('input');
          stepIn.type = 'number';
          stepIn.className = 'aero-edit-inline-input is-sm';
          stepIn.value = String(topic.step);
          stepIn.min = '0.5';
          stepIn.step = 'any';

          main.appendChild(nameIn);
          main.appendChild(unitIn);
          main.appendChild(stepIn);

          const actions = document.createElement('div');
          actions.className = 'aero-manage-actions';

          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = 'aero-mini-glass-btn is-teal';
          saveBtn.textContent = 'Kaydet';
          saveBtn.addEventListener('click', async () => {
            const res = AeroStore.updateTopic(topic.id, {
              name: nameIn.value,
              unit: unitIn.value,
              step: Number(stepIn.value)
            });
            if (!res.ok) {
              showUiBanner(res.error, true);
              return;
            }
            uiState.editingTopicId = null;
            await AeroStore.save();
            renderMainUI();
            refreshAllDailySlots();
          });

          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'aero-mini-glass-btn';
          cancelBtn.textContent = 'İptal';
          cancelBtn.addEventListener('click', () => {
            uiState.editingTopicId = null;
            renderTopicsTab();
          });

          actions.appendChild(saveBtn);
          actions.appendChild(cancelBtn);
          row.appendChild(main);
          row.appendChild(actions);
        } else {
          const streak = AeroStore.getCurrentStreak(topic.id);
          const main = document.createElement('div');
          main.className = 'aero-manage-main';

          const ord = document.createElement('span');
          ord.className = 'aero-manage-order';
          ord.textContent = `${index + 1}.`;

          const name = document.createElement('span');
          name.className = 'aero-manage-name';
          name.textContent = topic.name;

          const meta = document.createElement('span');
          meta.className = 'aero-manage-meta';
          meta.textContent = `${topic.unit} (+${topic.step}) · ✦ ${streak}g`;

          main.appendChild(ord);
          main.appendChild(name);
          main.appendChild(meta);

          const actions = document.createElement('div');
          actions.className = 'aero-manage-actions';

          const upBtn = document.createElement('button');
          upBtn.type = 'button';
          upBtn.className = 'aero-mini-glass-btn';
          upBtn.textContent = '↑';
          upBtn.title = 'Yukarı taşı';
          upBtn.disabled = index === 0;
          upBtn.addEventListener('click', async () => {
            if (AeroStore.moveTopic(topic.id, 'up')) {
              await AeroStore.save();
              renderMainUI();
              refreshAllDailySlots();
            }
          });

          const downBtn = document.createElement('button');
          downBtn.type = 'button';
          downBtn.className = 'aero-mini-glass-btn';
          downBtn.textContent = '↓';
          downBtn.title = 'Aşağı taşı';
          downBtn.disabled = index === active.length - 1;
          downBtn.addEventListener('click', async () => {
            if (AeroStore.moveTopic(topic.id, 'down')) {
              await AeroStore.save();
              renderMainUI();
              refreshAllDailySlots();
            }
          });

          const streakBtn = document.createElement('button');
          streakBtn.type = 'button';
          streakBtn.className = 'aero-mini-glass-btn';
          streakBtn.textContent = 'Seri';
          streakBtn.addEventListener('click', () => {
            uiState.selectedTopicId = topic.id;
            uiState.activeTab = 'streaks';
            renderMainUI();
          });

          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'aero-mini-glass-btn';
          editBtn.textContent = 'Düzenle';
          editBtn.addEventListener('click', () => {
            uiState.editingTopicId = topic.id;
            renderTopicsTab();
          });

          const archiveBtn = document.createElement('button');
          archiveBtn.type = 'button';
          archiveBtn.className = 'aero-mini-glass-btn is-danger';
          archiveBtn.textContent = 'Çıkar';
          archiveBtn.title = 'Günlük listeden çıkar (serisi arşivde korunur)';
          archiveBtn.addEventListener('click', async () => {
            AeroStore.archiveTopic(topic.id);
            await AeroStore.save();
            showUiBanner(`"${topic.name}" günlük listeden çıkarıldı (geçmiş serisi arşivlendi).`);
            renderMainUI();
            refreshAllDailySlots();
          });

          actions.appendChild(upBtn);
          actions.appendChild(downBtn);
          actions.appendChild(streakBtn);
          actions.appendChild(editBtn);
          actions.appendChild(archiveBtn);

          row.appendChild(main);
          row.appendChild(actions);
        }

        dom.activeTopicsList.appendChild(row);
      });
    }

    // Archived list
    dom.archivedCount.textContent = String(archived.length);
    dom.archivedTopicsList.innerHTML = '';
    if (archived.length === 0) {
      const none = document.createElement('div');
      none.className = 'aero-muted';
      none.textContent = 'Arşivlenmiş konsept yok.';
      dom.archivedTopicsList.appendChild(none);
    } else {
      archived.forEach((topic) => {
        const row = document.createElement('div');
        row.className = 'aero-manage-row';

        const main = document.createElement('div');
        main.className = 'aero-manage-main';

        const name = document.createElement('span');
        name.className = 'aero-manage-name';
        name.textContent = topic.name;

        const totals = AeroStore.getTopicTotals(topic.id);
        const meta = document.createElement('span');
        meta.className = 'aero-manage-meta';
        meta.textContent = `${totals.totalDays} gün · ${totals.amountLabel}`;

        main.appendChild(name);
        main.appendChild(meta);

        const actions = document.createElement('div');
        actions.className = 'aero-manage-actions';

        const viewBtn = document.createElement('button');
        viewBtn.type = 'button';
        viewBtn.className = 'aero-mini-glass-btn';
        viewBtn.textContent = 'Seri';
        viewBtn.addEventListener('click', () => {
          uiState.selectedTopicId = topic.id;
          uiState.activeTab = 'streaks';
          renderMainUI();
        });

        const restoreBtn = document.createElement('button');
        restoreBtn.type = 'button';
        restoreBtn.className = 'aero-mini-glass-btn is-teal';
        restoreBtn.textContent = 'Geri Aktif Et';
        restoreBtn.addEventListener('click', async () => {
          const res = AeroStore.restoreTopic(topic.id);
          if (!res.ok) {
            showUiBanner(res.error, true);
            return;
          }
          await AeroStore.save();
          showUiBanner(`"${topic.name}" tekrar aktif edildi.`);
          renderMainUI();
          refreshAllDailySlots();
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'aero-mini-glass-btn is-danger';
        const armed = uiState.confirmDeleteTopicId === topic.id;
        delBtn.textContent = armed ? 'Emin misin? Sil' : 'Kalıcı Sil';
        delBtn.addEventListener('click', async () => {
          if (uiState.confirmDeleteTopicId !== topic.id) {
            uiState.confirmDeleteTopicId = topic.id;
            renderTopicsTab();
            return;
          }
          uiState.confirmDeleteTopicId = null;
          AeroStore.deleteTopicPermanently(topic.id);
          if (uiState.selectedTopicId === topic.id) {
            uiState.selectedTopicId = null;
          }
          await AeroStore.save();
          showUiBanner(`"${topic.name}" ve geçmiş kayıtları kalıcı olarak silindi.`);
          renderMainUI();
          refreshAllDailySlots();
        });

        actions.appendChild(viewBtn);
        actions.appendChild(restoreBtn);
        actions.appendChild(delBtn);

        row.appendChild(main);
        row.appendChild(actions);
        dom.archivedTopicsList.appendChild(row);
      });
    }
  }

  function renderMainUI() {
    const activeCount = AeroStore.getActiveTopics().length;
    dom.tabTopicsCount.textContent = `${activeCount}/${AeroStore.MAX_ACTIVE_TOPICS}`;

    const isStreaks = uiState.activeTab === 'streaks';
    dom.tabBtnStreaks.classList.toggle('is-active', isStreaks);
    dom.tabBtnTopics.classList.toggle('is-active', !isStreaks);
    dom.panelStreaks.hidden = !isStreaks;
    dom.panelTopics.hidden = isStreaks;

    if (isStreaks) {
      renderPills();
      renderHeatmapAndStats();
    } else {
      renderTopicsTab();
    }
  }

  function bindMainUiEvents() {
    dom.backdrop.addEventListener('click', () => logseq.hideMainUI());
    dom.btnCloseUi.addEventListener('click', () => logseq.hideMainUI());

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && logseq.isMainUIVisible) {
        logseq.hideMainUI();
      }
    });

    dom.tabBtnStreaks.addEventListener('click', () => {
      uiState.activeTab = 'streaks';
      uiState.confirmDeleteTopicId = null;
      renderMainUI();
    });

    dom.tabBtnTopics.addEventListener('click', () => {
      uiState.activeTab = 'topics';
      uiState.confirmDeleteTopicId = null;
      renderMainUI();
    });

    dom.btnInsertToday.addEventListener('click', async () => {
      const res = await ensureTodayDailyWidget();
      if (res.ok && res.alreadyExists) {
        showUiBanner('Bugünün Daily sayfasında takip kartı zaten mevcut.');
      } else if (res.ok) {
        showUiBanner('Takip kartı bugünün Daily sayfasına eklendi.');
      } else {
        showUiBanner('Bugünün Daily sayfasına eklenemedi.', true);
      }
    });

    dom.searchInput.addEventListener('input', () => {
      uiState.searchQuery = dom.searchInput.value;
      const matches = getFilteredTopicsForPills();
      if (uiState.searchQuery.trim() && matches.length > 0) {
        const stillVisible = matches.some((m) => m.id === uiState.selectedTopicId);
        if (!stillVisible) {
          uiState.selectedTopicId = matches[0].id;
        }
      }
      renderPills();
      renderHeatmapAndStats();
    });

    dom.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const matches = getFilteredTopicsForPills();
        if (matches.length > 0) {
          uiState.selectedTopicId = matches[0].id;
          renderPills();
          renderHeatmapAndStats();
        }
      }
    });

    dom.btnClearSearch.addEventListener('click', () => {
      uiState.searchQuery = '';
      dom.searchInput.value = '';
      renderPills();
      renderHeatmapAndStats();
      dom.searchInput.focus();
    });

    dom.btnRestoreSelected.addEventListener('click', async () => {
      if (!uiState.selectedTopicId || uiState.selectedTopicId === '__ALL__') return;
      const res = AeroStore.restoreTopic(uiState.selectedTopicId);
      if (!res.ok) {
        showUiBanner(res.error, true);
        return;
      }
      await AeroStore.save();
      showUiBanner('Konsept tekrar aktif edildi.');
      renderMainUI();
      refreshAllDailySlots();
    });

    dom.rangeButtons.forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = Number(btn.dataset.range);
        if (![3, 6, 12].includes(r)) return;
        uiState.rangeMonths = r;
        AeroStore.updateSettings({ defaultRangeMonths: r });
        await AeroStore.save();
        renderHeatmapAndStats();
      });
    });

    dom.btnDayToggle.addEventListener('click', async () => {
      if (!uiState.selectedDayKey || !uiState.selectedTopicId || uiState.selectedTopicId === '__ALL__') return;
      AeroStore.toggleDone(uiState.selectedDayKey, uiState.selectedTopicId);
      await AeroStore.save();
      renderMainUI();
      refreshAllDailySlots();
    });

    dom.btnDayMinus.addEventListener('click', async () => {
      if (!uiState.selectedDayKey || !uiState.selectedTopicId || uiState.selectedTopicId === '__ALL__') return;
      const topic = AeroStore.getTopicById(uiState.selectedTopicId);
      if (!topic) return;
      AeroStore.stepAmount(uiState.selectedDayKey, topic.id, -topic.step);
      await AeroStore.save();
      renderMainUI();
      refreshAllDailySlots();
    });

    dom.btnDayPlus.addEventListener('click', async () => {
      if (!uiState.selectedDayKey || !uiState.selectedTopicId || uiState.selectedTopicId === '__ALL__') return;
      const topic = AeroStore.getTopicById(uiState.selectedTopicId);
      if (!topic) return;
      AeroStore.stepAmount(uiState.selectedDayKey, topic.id, topic.step);
      await AeroStore.save();
      renderMainUI();
      refreshAllDailySlots();
    });

    dom.inputDayAmount.addEventListener('change', async () => {
      if (!uiState.selectedDayKey || !uiState.selectedTopicId || uiState.selectedTopicId === '__ALL__') return;
      AeroStore.setAmount(uiState.selectedDayKey, uiState.selectedTopicId, dom.inputDayAmount.value);
      await AeroStore.save();
      renderMainUI();
      refreshAllDailySlots();
    });

    dom.btnGotoDaily.addEventListener('click', () => {
      if (uiState.selectedDayKey) {
        navigateToDailyDate(uiState.selectedDayKey);
      }
    });

    dom.presetChips.forEach((chip) => {
      chip.addEventListener('click', () => {
        dom.newTopicUnit.value = chip.dataset.unit || 'dk';
        dom.newTopicStep.value = chip.dataset.step || '1';
      });
    });

    dom.formAddTopic.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = AeroStore.addTopic({
        name: dom.newTopicName.value,
        unit: dom.newTopicUnit.value,
        step: Number(dom.newTopicStep.value)
      });
      if (!res.ok) {
        showUiBanner(res.error, true);
        return;
      }
      dom.newTopicName.value = '';
      await AeroStore.save();
      uiState.selectedTopicId = res.topic.id;
      showUiBanner(
        res.restored
          ? `"${res.topic.name}" arşivden geçmiş serisiyle geri eklendi.`
          : `"${res.topic.name}" günlük listeye eklendi.`
      );
      renderMainUI();
      refreshAllDailySlots();
    });

    if (dom.chkWorkspaceBg) {
      dom.chkWorkspaceBg.addEventListener('change', async () => {
        const enabled = dom.chkWorkspaceBg.checked;
        AeroStore.updateSettings({ workspaceAeroBg: enabled });
        applyWorkspaceBg(enabled);
        await AeroStore.save();
        showUiBanner(
          enabled
            ? 'Sakin Frutiger Aero Logseq arka planı açıldı.'
            : 'Logseq arka planı varsayılan temaya döndürüldü.'
        );
      });
    }

    dom.btnExportJson.addEventListener('click', () => {
      const json = AeroStore.exportJson();
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aero-daily-yedek-${AeroStore.toDateKey(new Date())}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showUiBanner('Çalışma geçmişi JSON olarak dışa aktarıldı.');
    });

    dom.btnImportJson.addEventListener('click', () => {
      clearPendingImport();
      dom.inputImportFile.value = '';
      dom.inputImportFile.click();
    });

    if (dom.btnCancelImport) {
      dom.btnCancelImport.addEventListener('click', () => {
        clearPendingImport();
        showUiBanner('İçe aktarma iptal edildi.');
      });
    }

    if (dom.btnConfirmImport) {
      dom.btnConfirmImport.addEventListener('click', async () => {
        if (!pendingImportText) return;
        const textToImport = pendingImportText;
        clearPendingImport();
        const res = AeroStore.importJson(textToImport);
        if (!res.ok) {
          showUiBanner(res.error, true);
          return;
        }
        AeroStore.save();
        const flushRes = await AeroStore.flush();
        const importedSettings = AeroStore.getSettings();
        uiState.rangeMonths = importedSettings.defaultRangeMonths;
        applyWorkspaceBg(importedSettings.workspaceAeroBg);
        uiState.selectedTopicId = null;
        ensureValidSelectedTopic();
        renderMainUI();
        refreshAllDailySlots();

        if (flushRes && flushRes.ok) {
          showUiBanner(
            `Yedek başarıyla yüklendi (${res.topicsCount} konsept, ${res.logEntriesCount} günlük kayıt).`
          );
        } else if (flushRes && flushRes.target === 'local-only') {
          showUiBanner(
            `Yedek yüklendi (${res.topicsCount} konsept), ancak graph dosyasına yazılamadı — yalnızca yerel önbellekte tutuldu.`,
            true
          );
        } else {
          showUiBanner(
            'Yedek belleğe yüklendi ancak diske ve yerel önbelleğe kaydedilemedi!',
            true
          );
        }
      });
    }

    dom.inputImportFile.addEventListener('change', async () => {
      const file = dom.inputImportFile.files && dom.inputImportFile.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const preview = AeroStore.previewImport(text);
        if (!preview.ok) {
          clearPendingImport();
          showUiBanner(preview.error, true);
          return;
        }
        pendingImportText = text;
        const inc = preview.incoming;
        const cur = preview.current;
        if (dom.importConfirmText && dom.importConfirmBox) {
          dom.importConfirmText.textContent =
            `Yedek önizlemesi: ${inc.topicsCount} konsept (${inc.activeTopicsCount} aktif, ${inc.archivedTopicsCount} arşiv) ve ` +
            `${inc.logEntriesCount} günlük kayıt (${inc.logDaysCount} gün) yüklenecek. ` +
            `Mevcut ${cur.topicsCount} konsept / ${cur.logEntriesCount} kayıt üzerine yazılır.`;
          dom.importConfirmBox.hidden = false;
        }
      } catch (_) {
        clearPendingImport();
        showUiBanner('Dosya okunamadı.', true);
      }
    });
  }

  function clearPendingImport() {
    pendingImportText = null;
    if (dom.importConfirmBox) dom.importConfirmBox.hidden = true;
    if (dom.importConfirmText) dom.importConfirmText.textContent = '';
  }

  // ===== LOGSEQ USER MODEL (CALLED FROM DAILY WIDGET & TOOLBAR) =====

  async function openMainMenuWithRect(rect, focusSearch) {
    positionPopover(rect);
    renderMainUI();
    logseq.showMainUI({ autoFocus: true });
    if (focusSearch && dom.searchInput) {
      setTimeout(() => {
        try {
          dom.searchInput.focus();
          dom.searchInput.select();
        } catch (_) {}
      }, 40);
    }
  }

  const userModel = {
    async openStreakMenu(e) {
      let rect = e && e.rect ? e.rect : null;
      if (!rect) {
        try {
          rect = await logseq.App.queryElementRect('#aero-study-streaks-btn');
        } catch (_) {}
      }
      uiState.activeTab = 'streaks';
      await openMainMenuWithRect(rect, true);
    },

    async openTopicStreak(e) {
      const topicId = e && e.dataset ? e.dataset.topicId : null;
      if (topicId) {
        uiState.selectedTopicId = topicId;
        uiState.searchQuery = '';
        if (dom.searchInput) dom.searchInput.value = '';
      }
      uiState.activeTab = 'streaks';
      let rect = null;
      try {
        rect = await logseq.App.queryElementRect('#aero-study-streaks-btn');
      } catch (_) {}
      if (!rect && e && e.rect) rect = e.rect;
      await openMainMenuWithRect(rect, false);
    },

    async toggleTopic(e) {
      const ds = (e && e.dataset) || {};
      if (!AeroStore.isValidDateKey(ds.date) || !ds.topicId) return;
      AeroStore.toggleDone(ds.date, ds.topicId);
      await AeroStore.save();
      await refreshAllDailySlots();
      if (logseq.isMainUIVisible) renderMainUI();
    },

    async stepTopicAmount(e) {
      const ds = (e && e.dataset) || {};
      if (!AeroStore.isValidDateKey(ds.date) || !ds.topicId) return;
      const delta = Number(ds.delta) || 0;
      AeroStore.stepAmount(ds.date, ds.topicId, delta);
      await AeroStore.save();
      await refreshAllDailySlots();
      if (logseq.isMainUIVisible) renderMainUI();
    },

    async changeTopicAmount(e) {
      const ds = (e && e.dataset) || {};
      if (!AeroStore.isValidDateKey(ds.date) || !ds.topicId) return;
      AeroStore.setAmount(ds.date, ds.topicId, e.value);
      await AeroStore.save();
      await refreshAllDailySlots();
      if (logseq.isMainUIVisible) renderMainUI();
    },

    async archiveTopicFromDaily(e) {
      const ds = (e && e.dataset) || {};
      if (!ds.topicId) return;
      const topic = AeroStore.getTopicById(ds.topicId);
      AeroStore.archiveTopic(ds.topicId);
      await AeroStore.save();
      await refreshAllDailySlots();
      if (logseq.isMainUIVisible) renderMainUI();
      if (topic) {
        logseq.UI.showMsg(`"${topic.name}" günlük listeden çıkarıldı (geçmiş serisi korundu).`, 'info');
      }
    },

    onDraftNameInput(e) {
      const ds = (e && e.dataset) || {};
      if (!ds.date) return;
      if (!inlineDrafts[ds.date]) inlineDrafts[ds.date] = { name: '', unit: 'dk' };
      inlineDrafts[ds.date].name = e.value || '';
    },

    onDraftUnitInput(e) {
      const ds = (e && e.dataset) || {};
      if (!ds.date) return;
      if (!inlineDrafts[ds.date]) inlineDrafts[ds.date] = { name: '', unit: 'dk' };
      inlineDrafts[ds.date].unit = e.value || '';
    },

    async addTopicFromDaily(e) {
      const ds = (e && e.dataset) || {};
      const dateKey = ds.date || AeroStore.toDateKey(new Date());
      const draft = inlineDrafts[dateKey] || { name: '', unit: 'dk' };
      const res = AeroStore.addTopic({
        name: draft.name,
        unit: draft.unit || 'dk'
      });
      if (!res.ok) {
        logseq.UI.showMsg(res.error, 'warning');
        return;
      }
      inlineDrafts[dateKey] = { name: '', unit: draft.unit || 'dk' };
      await AeroStore.save();
      await refreshAllDailySlots();
      if (logseq.isMainUIVisible) renderMainUI();
      logseq.UI.showMsg(
        res.restored
          ? `"${res.topic.name}" geçmiş serisiyle geri eklendi.`
          : `"${res.topic.name}" günlük listeye eklendi.`,
        'success'
      );
    }
  };

  // ===== BOOTSTRAP =====

  function applyWorkspaceBg(enabled) {
    const css = enabled && window.AERO_WORKSPACE_BG_CSS
      ? window.AERO_WORKSPACE_BG_CSS
      : '/* aero-workspace-bg disabled */';
    logseq.provideStyle({ key: 'aero-workspace-bg', style: css });
  }

  async function main() {
    cacheDom();
    bindMainUiEvents();

    logseq.setMainUIInlineStyle({
      position: 'fixed',
      zIndex: 999,
      top: '0',
      left: '0',
      width: '100vw',
      height: '100vh'
    });

    logseq.provideStyle({ key: 'aero-daily-widget', style: window.AERO_DAILY_CSS });
    logseq.provideModel(userModel);

    AeroStore.onPersistStatus((status) => {
      if (!status || status.target === 'stale') return;
      if (status.ok) {
        lastPersistErrorNotified = false;
        return;
      }
      if (!lastPersistErrorNotified) {
        lastPersistErrorNotified = true;
        const msg = status.target === 'local-only'
          ? 'Aero Daily: Değişiklikler graph dosyasına yazılamadı (yalnızca yerel önbellekte tutuldu).'
          : 'Aero Daily: Değişiklikler kaydedilemedi!';
        if (logseq.isMainUIVisible) {
          showUiBanner(msg, true);
        } else {
          try { logseq.UI.showMsg(msg, 'warning'); } catch (_) {}
        }
      }
    });

    await AeroStore.load();
    await refreshPreferredDateFormat();
    const loadedSettings = AeroStore.getSettings();
    uiState.rangeMonths = loadedSettings.defaultRangeMonths;
    uiState.selectedDayKey = AeroStore.toDateKey(new Date());
    applyWorkspaceBg(loadedSettings.workspaceAeroBg);
    ensureValidSelectedTopic();

    // Right-top toolbar button next to calendar/settings (matches journals-calendar icon style)
    logseq.App.registerUIItem('toolbar', {
      key: 'aero-study-streaks',
      template: `<a class="button" id="aero-study-streaks-btn" data-on-click="openStreakMenu" data-rect title="Aero Çalışma Serileri"><i class="ti ti-calendar-stats"></i></a>`
    });

    // Slash command to manually insert tracker block in any daily/journal page
    logseq.Editor.registerSlashCommand('Aero Daily Takip', async () => {
      let dateKey = AeroStore.toDateKey(new Date());
      try {
        const blk = await logseq.Editor.getCurrentBlock();
        if (blk && blk.page && blk.page.id) {
          const page = await logseq.Editor.getPage(blk.page.id);
          const jDay = page && (page.journalDay || page['journal-day']);
          const resolved = AeroStore.journalDayToDateKey(jDay);
          if (resolved) dateKey = resolved;
        }
      } catch (_) {}
      await logseq.Editor.insertAtEditingCursor(`{{renderer :aero-daily, ${dateKey}}}`);
    });

    // Render {{renderer :aero-daily, YYYY-MM-DD}} blocks inside journal pages
    logseq.App.onMacroRendererSlotted(async ({ slot, payload }) => {
      try {
        const args = payload && Array.isArray(payload.arguments) ? payload.arguments : [];
        const rawType = String(args[0] || '').trim().toLowerCase();
        if (rawType !== ':aero-daily' && rawType !== 'aero-daily') return;

        let dateKey = String(args[1] || '').trim();
        if (!AeroStore.isValidDateKey(dateKey)) {
          dateKey = null;
          try {
            const blk = payload && payload.uuid ? await logseq.Editor.getBlock(payload.uuid) : null;
            if (blk && blk.page && blk.page.id) {
              const page = await logseq.Editor.getPage(blk.page.id);
              const jDay = page && (page.journalDay || page['journal-day']);
              dateKey = AeroStore.journalDayToDateKey(jDay);
            }
          } catch (_) {}
        }
        if (!AeroStore.isValidDateKey(dateKey)) dateKey = AeroStore.toDateKey(new Date());

        activeSlots.set(slot, { slot, dateKey, uuid: payload && payload.uuid });
        renderDailySlot(slot, dateKey);
      } catch (err) {
        console.error('[AeroDaily] onMacroRendererSlotted error:', err);
      }
    });

    logseq.App.onCurrentGraphChanged(async () => {
      activeSlots.clear();
      clearPendingImport();
      lastPersistErrorNotified = false;
      await AeroStore.load();
      await refreshPreferredDateFormat();
      uiState.selectedTopicId = null;
      uiState.selectedDayKey = AeroStore.toDateKey(new Date());
      applyWorkspaceBg(AeroStore.getSettings().workspaceAeroBg);
      ensureValidSelectedTopic();
      if (logseq.isMainUIVisible) renderMainUI();
    });

    if (typeof logseq.beforeunload === 'function') {
      logseq.beforeunload(() => AeroStore.flush());
    }
    window.addEventListener('pagehide', () => {
      AeroStore.flush();
    });

    logseq.on('ui:visible:changed', ({ visible }) => {
      if (visible) {
        if (!uiState.selectedDayKey) {
          uiState.selectedDayKey = AeroStore.toDateKey(new Date());
        }
        ensureValidSelectedTopic();
        renderMainUI();
      } else {
        clearPendingImport();
        hideTooltip();
      }
    });
  }

  logseq.ready(main).catch((err) => {
    console.error('[AeroDaily] ready error:', err);
  });
})();
