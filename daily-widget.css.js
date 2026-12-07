(function (global) {
  'use strict';

  const bgUrl = global.AERO_BG_DATA_URI ? 'url("' + global.AERO_BG_DATA_URI + '")' : 'none';
  const calmBgUrl = global.AERO_WORKSPACE_BG_DATA_URI ? 'url("' + global.AERO_WORKSPACE_BG_DATA_URI + '")' : 'none';

  global.AERO_DAILY_CSS = `
/* Aero Daily Tracker — Toolbar & Daily Block Widget Styles */

div[data-injected-ui*="aero-study-streaks"] {
  display: flex;
  align-items: center;
  position: relative;
}

#aero-study-streaks-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: color 0.14s ease, filter 0.14s ease, transform 0.14s ease;
}

#aero-study-streaks-btn > * {
  pointer-events: none;
}

#aero-study-streaks-btn:hover {
  color: #38bdf8;
  filter: drop-shadow(0 0 6px rgba(56, 189, 248, 0.55));
}

#aero-study-streaks-btn:active {
  transform: translateY(0.5px);
}

/* Daily Card Container */
.aero-daily-card {
  position: relative;
  margin: 6px 0 8px 0;
  padding: 12px 14px 11px 14px;
  border-radius: 16px;
  border: 1px solid rgba(155, 238, 255, 0.65);
  background:
    linear-gradient(180deg, rgba(226, 247, 255, 0.42) 0%, rgba(235, 252, 255, 0.28) 54%, rgba(215, 250, 224, 0.34) 100%),
    ${bgUrl};
  background-size: cover;
  background-position: center 62%;
  background-repeat: no-repeat;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.92),
    0 10px 26px -8px rgba(14, 116, 178, 0.32),
    0 2px 6px rgba(14, 165, 233, 0.16);
  color: #062e49;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  line-height: 1.35;
  white-space: normal !important;
  box-sizing: border-box;
  overflow: hidden;
  width: 100%;
  max-width: 780px;
}

.aero-daily-card *,
.aero-daily-card *::before,
.aero-daily-card *::after {
  box-sizing: border-box;
  white-space: normal;
}

.aero-daily-card::before {
  content: "";
  position: absolute;
  top: 0;
  left: 8px;
  right: 8px;
  height: 24px;
  border-radius: 12px 12px 26px 26px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.66) 0%, rgba(255, 255, 255, 0.05) 100%);
  pointer-events: none;
}

.aero-daily-card button > * {
  pointer-events: none;
}

html[data-theme="dark"] .aero-daily-card,
.dark-theme .aero-daily-card {
  border-color: rgba(125, 232, 255, 0.46);
  background:
    linear-gradient(180deg, rgba(6, 28, 50, 0.56) 0%, rgba(6, 30, 52, 0.44) 55%, rgba(6, 38, 34, 0.48) 100%),
    ${bgUrl};
  background-size: cover;
  background-position: center 62%;
  background-repeat: no-repeat;
  box-shadow:
    inset 0 1px 0 rgba(210, 245, 255, 0.34),
    0 12px 30px -8px rgba(0, 0, 0, 0.6);
  color: #effaff;
}

html[data-theme="dark"] .aero-daily-card::before,
.dark-theme .aero-daily-card::before {
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.02) 100%);
}

/* Card Header */
.aero-daily-head {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.aero-daily-title-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.aero-daily-orb {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: linear-gradient(180deg, #98fbff 0%, #14b8e6 55%, #076aa8 100%);
  border: 1px solid rgba(255, 255, 255, 0.9);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.85), 0 2px 6px rgba(14, 165, 233, 0.35);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  flex-shrink: 0;
}

.aero-daily-title {
  font-size: 13.5px;
  font-weight: 800;
  letter-spacing: -0.01em;
  color: #042b47;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.72);
  white-space: nowrap;
}

.aero-daily-date {
  font-size: 11.5px;
  font-weight: 600;
  color: #09496e;
  background: rgba(255, 255, 255, 0.68);
  backdrop-filter: blur(8px) saturate(135%);
  border: 1px solid rgba(155, 232, 255, 0.65);
  padding: 2px 9px;
  border-radius: 999px;
  white-space: nowrap;
}

.aero-daily-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}

.aero-daily-summary {
  font-size: 11.5px;
  font-weight: 700;
  color: #064d68;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.76), rgba(214, 248, 255, 0.62));
  backdrop-filter: blur(8px) saturate(135%);
  border: 1px solid rgba(140, 224, 255, 0.65);
  border-radius: 999px;
  padding: 2px 9px;
  white-space: nowrap;
}

.aero-open-streaks-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 25px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(14, 165, 233, 0.55);
  background: linear-gradient(180deg, #ffffff 0%, #c0efff 52%, #7dd3fc 100%);
  color: #06486e;
  font-size: 11.5px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 1px 4px rgba(14, 165, 233, 0.25);
  transition: filter 0.12s ease, transform 0.12s ease;
}

.aero-open-streaks-btn:hover {
  filter: brightness(1.04);
}

html[data-theme="dark"] .aero-daily-title,
.dark-theme .aero-daily-title {
  color: #f0faff;
  text-shadow: 0 1px 4px rgba(4, 22, 40, 0.85);
}

html[data-theme="dark"] .aero-daily-date,
.dark-theme .aero-daily-date {
  color: #dff7ff;
  background: rgba(8, 34, 58, 0.58);
  border-color: rgba(125, 232, 255, 0.42);
}

html[data-theme="dark"] .aero-daily-summary,
.dark-theme .aero-daily-summary {
  color: #ccfff7;
  background: rgba(8, 38, 60, 0.62);
  border-color: rgba(110, 242, 230, 0.42);
}

html[data-theme="dark"] .aero-open-streaks-btn,
.dark-theme .aero-open-streaks-btn {
  border-color: rgba(125, 240, 238, 0.55);
  background: linear-gradient(180deg, rgba(56, 189, 248, 0.88) 0%, rgba(14, 116, 178, 0.9) 55%, rgba(7, 74, 122, 0.94) 100%);
  color: #ffffff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.48), 0 2px 6px rgba(0, 0, 0, 0.35);
}

/* Rows List */
.aero-daily-list {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 5px;
  max-height: 410px;
  overflow-y: auto;
  padding-right: 2px;
}

.aero-daily-list::-webkit-scrollbar {
  width: 6px;
}

.aero-daily-list::-webkit-scrollbar-thumb {
  background: rgba(14, 165, 233, 0.42);
  border-radius: 999px;
}

.aero-daily-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 36px;
  padding: 5px 8px;
  border-radius: 11px;
  border: 1px solid rgba(175, 235, 255, 0.66);
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.72) 0%, rgba(232, 249, 255, 0.56) 100%);
  backdrop-filter: blur(8px) saturate(135%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88), 0 1px 4px rgba(14, 116, 178, 0.12);
  transition: border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease;
}

.aero-daily-row:hover {
  border-color: rgba(14, 165, 233, 0.75);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.95), 0 2px 10px rgba(14, 165, 233, 0.22);
}

.aero-daily-row.is-done {
  border-color: rgba(20, 184, 166, 0.65);
  background: linear-gradient(180deg, rgba(226, 255, 246, 0.80) 0%, rgba(196, 250, 234, 0.66) 100%);
}

html[data-theme="dark"] .aero-daily-row,
.dark-theme .aero-daily-row {
  border-color: rgba(125, 224, 255, 0.34);
  background: linear-gradient(180deg, rgba(10, 38, 64, 0.56) 0%, rgba(8, 30, 52, 0.62) 100%);
  box-shadow: inset 0 1px 0 rgba(210, 245, 255, 0.16), 0 2px 6px rgba(0, 0, 0, 0.22);
}

html[data-theme="dark"] .aero-daily-row.is-done,
.dark-theme .aero-daily-row.is-done {
  border-color: rgba(74, 222, 188, 0.55);
  background: linear-gradient(180deg, rgba(10, 92, 82, 0.64) 0%, rgba(8, 68, 64, 0.70) 100%);
}

.aero-row-left {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  flex: 1 1 auto;
}

/* Checkbox button */
.aero-check-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 7px;
  border: 1.5px solid rgba(14, 165, 233, 0.62);
  background: linear-gradient(180deg, #ffffff 0%, #dff4ff 100%);
  box-shadow: inset 0 1px 2px rgba(14, 116, 178, 0.14), 0 1px 2px rgba(255, 255, 255, 0.7);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  flex-shrink: 0;
  transition: transform 0.12s ease, box-shadow 0.15s ease, background 0.15s ease;
}

.aero-check-btn:hover {
  border-color: #0284c7;
  transform: scale(1.05);
}

.aero-check-btn.is-done {
  border-color: #0d9488;
  background: linear-gradient(180deg, #6ef7df 0%, #14b8a6 52%, #0f766e 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.75), 0 0 10px rgba(20, 184, 166, 0.45);
}

.aero-check-mark {
  color: #ffffff;
  font-size: 13px;
  font-weight: 800;
  line-height: 1;
  text-shadow: 0 1px 1px rgba(0, 60, 50, 0.45);
}

html[data-theme="dark"] .aero-check-btn:not(.is-done),
.dark-theme .aero-check-btn:not(.is-done) {
  border-color: rgba(125, 232, 255, 0.55);
  background: linear-gradient(180deg, rgba(22, 64, 96, 0.88) 0%, rgba(12, 39, 60, 0.92) 100%);
}

/* Topic Name Button */
.aero-topic-btn {
  border: none;
  background: transparent;
  padding: 2px 6px;
  margin: 0;
  border-radius: 7px;
  color: #052f4b;
  font-size: 13px;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 240px;
  transition: background 0.12s ease, color 0.12s ease;
}

.aero-topic-btn > span {
  white-space: nowrap;
}

.aero-topic-btn:hover {
  background: rgba(56, 189, 248, 0.24);
  color: #0369a1;
}

html[data-theme="dark"] .aero-topic-btn,
.dark-theme .aero-topic-btn {
  color: #f0faff;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.45);
}

html[data-theme="dark"] .aero-topic-btn:hover,
.dark-theme .aero-topic-btn:hover {
  background: rgba(56, 189, 248, 0.26);
  color: #9ffcf0;
}

/* "Çalışıldı." Glossy Pill */
.aero-done-badge {
  position: relative;
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.01em;
  color: #03473e;
  border: 1px solid rgba(13, 148, 136, 0.48);
  background: linear-gradient(180deg, #d7fff6 0%, #7efce4 50%, #3ee6cc 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.9), 0 1px 4px rgba(20, 184, 166, 0.28);
  white-space: nowrap;
  flex-shrink: 0;
}

html[data-theme="dark"] .aero-done-badge,
.dark-theme .aero-done-badge {
  color: #032d28;
  border-color: rgba(153, 246, 228, 0.7);
  background: linear-gradient(180deg, #b8fff2 0%, #5eead4 52%, #2dd4bf 100%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.8), 0 0 10px rgba(45, 212, 191, 0.35);
}

.aero-archived-tag {
  font-size: 10px;
  font-weight: 600;
  padding: 1px 6px;
  border-radius: 999px;
  background: rgba(148, 163, 184, 0.25);
  color: #334155;
  white-space: nowrap;
  flex-shrink: 0;
}

html[data-theme="dark"] .aero-archived-tag,
.dark-theme .aero-archived-tag {
  color: #e2e8f0;
}

/* Row Right Controls */
.aero-row-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.aero-mini-streak {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 8px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  white-space: nowrap;
  color: #075985;
  background: linear-gradient(180deg, rgba(244, 253, 255, 0.9), rgba(190, 238, 255, 0.78));
  border: 1px solid rgba(56, 189, 248, 0.48);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85);
}

.aero-mini-streak.is-zero {
  opacity: 0.72;
}

html[data-theme="dark"] .aero-mini-streak,
.dark-theme .aero-mini-streak {
  color: #bdf7ff;
  background: rgba(12, 52, 82, 0.68);
  border-color: rgba(110, 224, 255, 0.42);
}

.aero-qty-group {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 4px;
  border-radius: 999px;
  border: 1px solid rgba(56, 189, 248, 0.44);
  background: rgba(255, 255, 255, 0.68);
  backdrop-filter: blur(6px);
}

html[data-theme="dark"] .aero-qty-group,
.dark-theme .aero-qty-group {
  border-color: rgba(110, 220, 255, 0.34);
  background: rgba(8, 30, 50, 0.65);
}

.aero-step-btn {
  width: 21px;
  height: 21px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid rgba(56, 189, 248, 0.5);
  background: linear-gradient(180deg, #ffffff 0%, #cceeff 100%);
  color: #075985;
  font-size: 13px;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.aero-step-btn:hover {
  filter: brightness(0.97);
  border-color: #0284c7;
}

html[data-theme="dark"] .aero-step-btn,
.dark-theme .aero-step-btn {
  border-color: rgba(110, 220, 255, 0.4);
  background: linear-gradient(180deg, #1d5880 0%, #0f3654 100%);
  color: #e2f8ff;
}

.aero-amount-input {
  width: 46px;
  height: 21px;
  padding: 0 4px;
  border: none;
  background: transparent;
  color: #083350;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
  outline: none;
}

.aero-amount-input::-webkit-outer-spin-button,
.aero-amount-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

html[data-theme="dark"] .aero-amount-input,
.dark-theme .aero-amount-input {
  color: #f0faff;
}

.aero-unit-text {
  font-size: 11px;
  font-weight: 600;
  color: #0369a1;
  padding-right: 3px;
  white-space: nowrap;
}

html[data-theme="dark"] .aero-unit-text,
.dark-theme .aero-unit-text {
  color: #93e5ff;
}

.aero-remove-btn {
  width: 22px;
  height: 22px;
  padding: 0;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: #64748b;
  font-size: 14px;
  font-weight: 700;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  opacity: 0.55;
  transition: opacity 0.14s ease, background 0.14s ease, color 0.14s ease;
}

html[data-theme="dark"] .aero-remove-btn,
.dark-theme .aero-remove-btn {
  color: #bae6fd;
}

.aero-daily-row:hover .aero-remove-btn {
  opacity: 1;
}

.aero-remove-btn:hover {
  background: rgba(244, 63, 94, 0.16);
  border-color: rgba(244, 63, 94, 0.42);
  color: #e11d48;
  opacity: 1;
}

/* Inline Quick-Add Row */
.aero-inline-add {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 9px;
  padding-top: 8px;
  border-top: 1px dashed rgba(255, 255, 255, 0.45);
  flex-wrap: wrap;
}

.aero-inline-input {
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(125, 224, 255, 0.55);
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(8px);
  color: #083350;
  font-size: 12px;
  font-weight: 500;
  outline: none;
  box-shadow: inset 0 1px 2px rgba(14, 116, 178, 0.1);
}

.aero-inline-input:focus {
  border-color: #0284c7;
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.28);
}

.aero-inline-name {
  flex: 1 1 180px;
  min-width: 140px;
}

.aero-inline-unit {
  width: 66px;
  text-align: center;
}

html[data-theme="dark"] .aero-inline-input,
.dark-theme .aero-inline-input {
  background: rgba(8, 30, 50, 0.66);
  border-color: rgba(125, 224, 255, 0.42);
  color: #effaff;
}

html[data-theme="dark"] .aero-inline-input::placeholder,
.dark-theme .aero-inline-input::placeholder {
  color: rgba(186, 230, 253, 0.72);
}

.aero-inline-add-btn {
  height: 28px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid rgba(2, 132, 199, 0.55);
  background: linear-gradient(180deg, #8ff8ff 0%, #22bde8 50%, #0284c7 100%);
  color: #ffffff;
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  text-shadow: 0 1px 1px rgba(0, 56, 94, 0.45);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 2px 6px rgba(2, 132, 199, 0.3);
  cursor: pointer;
}

.aero-inline-add-btn:hover {
  filter: brightness(1.06);
}

.aero-inline-add-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}

.aero-limit-pill {
  font-size: 11px;
  font-weight: 700;
  color: #0e608d;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(6px);
  border: 1px solid rgba(125, 224, 255, 0.45);
  white-space: nowrap;
}

html[data-theme="dark"] .aero-limit-pill,
.dark-theme .aero-limit-pill {
  color: #c4f3ff;
  background: rgba(8, 34, 58, 0.68);
}

.aero-empty-note {
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.66);
  backdrop-filter: blur(8px);
  color: #0e5a82;
  font-size: 12.5px;
  text-align: center;
}

html[data-theme="dark"] .aero-empty-note,
.dark-theme .aero-empty-note {
  background: rgba(10, 34, 56, 0.66);
  color: #d8f4ff;
}
`;

  global.AERO_WORKSPACE_BG_CSS = `
/* Aero Daily Tracker — Calm, Low-Glare Frutiger Aero Logseq Workspace Background */

html[data-theme="dark"] body,
body.dark-theme,
html.dark body {
  background-image:
    linear-gradient(180deg, rgba(8, 22, 30, 0.34) 0%, rgba(10, 26, 34, 0.24) 55%, rgba(8, 24, 26, 0.30) 100%),
    ${calmBgUrl} !important;
  background-size: cover !important;
  background-position: center bottom !important;
  background-attachment: fixed !important;
  background-repeat: no-repeat !important;
}

html[data-theme="light"] body,
body.light-theme,
html.light body {
  background-image:
    linear-gradient(180deg, rgba(232, 246, 250, 0.54) 0%, rgba(238, 249, 252, 0.44) 56%, rgba(226, 244, 234, 0.50) 100%),
    ${calmBgUrl} !important;
  background-size: cover !important;
  background-position: center bottom !important;
  background-attachment: fixed !important;
  background-repeat: no-repeat !important;
}

#root,
#app-container,
#main-container,
#main-content-container,
.cp__sidebar-main-content {
  background-color: transparent !important;
  background-image: none !important;
}

html[data-theme="dark"] #head.cp__header,
html[data-theme="dark"] .cp__header,
body.dark-theme #head.cp__header,
body.dark-theme .cp__header {
  background-color: rgba(10, 26, 35, 0.46) !important;
  backdrop-filter: blur(8px);
}

html[data-theme="light"] #head.cp__header,
html[data-theme="light"] .cp__header,
body.light-theme #head.cp__header,
body.light-theme .cp__header {
  background-color: rgba(235, 248, 252, 0.56) !important;
  backdrop-filter: blur(8px);
}

html[data-theme="dark"] .left-sidebar-inner,
html[data-theme="dark"] .cp__sidebar-left-layout::before,
html[data-theme="dark"] .cp__right-sidebar-inner,
body.dark-theme .left-sidebar-inner,
body.dark-theme .cp__sidebar-left-layout::before,
body.dark-theme .cp__right-sidebar-inner {
  background-color: rgba(9, 24, 33, 0.62) !important;
  backdrop-filter: blur(10px);
}

html[data-theme="dark"] .left-sidebar-inner .create,
body.dark-theme .left-sidebar-inner .create {
  background-image: linear-gradient(transparent, rgba(9, 24, 33, 0.85)) !important;
}

html[data-theme="dark"] .cp__right-sidebar .sidebar-item,
body.dark-theme .cp__right-sidebar .sidebar-item {
  background-color: rgba(12, 33, 44, 0.54) !important;
}

html[data-theme="light"] .left-sidebar-inner,
html[data-theme="light"] .cp__sidebar-left-layout::before,
html[data-theme="light"] .cp__right-sidebar-inner,
body.light-theme .left-sidebar-inner,
body.light-theme .cp__sidebar-left-layout::before,
body.light-theme .cp__right-sidebar-inner {
  background-color: rgba(236, 248, 252, 0.66) !important;
  backdrop-filter: blur(10px);
}

html[data-theme="light"] .left-sidebar-inner .create,
body.light-theme .left-sidebar-inner .create {
  background-image: linear-gradient(transparent, rgba(236, 248, 252, 0.88)) !important;
}

html[data-theme="light"] .cp__right-sidebar .sidebar-item,
body.light-theme .cp__right-sidebar .sidebar-item {
  background-color: rgba(246, 252, 255, 0.66) !important;
}

html[data-theme="dark"] .ls-block textarea,
html[data-theme="dark"] .block-editor textarea,
body.dark-theme .ls-block textarea,
body.dark-theme .block-editor textarea {
  background-color: rgba(7, 22, 31, 0.34) !important;
  border-radius: 6px;
}

html[data-theme="light"] .ls-block textarea,
html[data-theme="light"] .block-editor textarea,
body.light-theme .ls-block textarea,
body.light-theme .block-editor textarea {
  background-color: rgba(255, 255, 255, 0.48) !important;
  border-radius: 6px;
}
`;
})(typeof window !== 'undefined' ? window : globalThis);
