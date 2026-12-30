// =========================================================================
// app.js (打刻でGO Luckyスロット v1.3.5 共通版)
// URLパス自動判定（lucky-slot-nara: NARA_系維持 / その他: DAKOKU_DE_GO_系統一＋旧DAKOKUGO_自動引継）
// v1.3.4：⑤当選者管理モーダルに色付き空セル（済）を表示 / 純粋な🚨リスト無行はB列（未⇒確）非表示
// v1.3.5：自動高速打刻モード（スロットOFF）専用の2段階音（パターン2→3）・リミッター付き音量ブースト・結果別バイブ（案A）を追加
// =========================================================================

const APP_PROFILE = (function() {
  if (window.DAKOKU_DE_GO_PROFILE) return window.DAKOKU_DE_GO_PROFILE;
  const isNara = /lucky-slot-nara/i.test(String(window.location.pathname || '') + ' ' + String(window.location.href || ''));
  return {
    isNara: isNara,
    brandName: '打刻でGO Luckyスロット',
    defaultTitle: isNara ? 'Pokémon GO 奈良 打刻Web Luckyスロット' : '打刻でGO Luckyスロット',
    defaultHeaderBg: isNara ? '#1e3a8a' : '#27272a',
    defaultAppLabel: isNara ? '打刻Webアプリ' : '打刻でGO',
    defaultSharedLabel: isNara ? '新規共有アプリ' : '打刻でGO',
    namePlaceholder: isNara ? '例：わっち用 / 水曜駅前 / 予備1' : '例：メイン端末 / 駅前会場 / 予備1',
    keys: {
      theme: 'DAKOKU_DE_GO_THEME_MODE_V1',
      sounds: isNara ? 'NARA_SLOT_SOUNDS_FINAL_V2' : 'DAKOKU_DE_GO_SLOT_SOUNDS_FINAL_V2',
      reelStyle: isNara ? 'NARA_SLOT_REEL_STYLE_FINAL_V1' : 'DAKOKU_DE_GO_SLOT_REEL_STYLE_FINAL_V1',
      legacyGasUrl: isNara ? 'NARA_LUCKY_SLOT_GAS_URL_V1' : 'DAKOKU_DE_GO_LUCKY_SLOT_GAS_URL_V1',
      appRegistry: isNara ? 'NARA_LUCKY_SLOT_APPS_V2' : 'DAKOKU_DE_GO_LUCKY_SLOT_APPS_V2',
      activeAppId: isNara ? 'NARA_LUCKY_SLOT_ACTIVE_APP_ID_V2' : 'DAKOKU_DE_GO_LUCKY_SLOT_ACTIVE_APP_ID_V2',
      cameraFacing: isNara ? 'NARA_LUCKY_SLOT_CAM_FACING_V1' : 'DAKOKU_DE_GO_LUCKY_SLOT_CAM_FACING_V1'
    },
    legacyKeys: {
      theme: 'DAKOKUGO_THEME_MODE_V1',
      sounds: isNara ? '' : 'DAKOKUGO_SLOT_SOUNDS_FINAL_V2',
      reelStyle: isNara ? '' : 'DAKOKUGO_SLOT_REEL_STYLE_FINAL_V1',
      legacyGasUrl: isNara ? '' : 'DAKOKUGO_LUCKY_SLOT_GAS_URL_V1',
      appRegistry: isNara ? '' : 'DAKOKUGO_LUCKY_SLOT_APPS_V2',
      activeAppId: isNara ? '' : 'DAKOKUGO_LUCKY_SLOT_ACTIVE_APP_ID_V2',
      cameraFacing: isNara ? '' : 'DAKOKUGO_LUCKY_SLOT_CAM_FACING_V1'
    }
  };
})();

// =========================================================================
// ★バージョン番号・初期タイトル設定（ここを書き換えるだけで画面全体に反映）
// =========================================================================
const APP_VERSION = 'v1.3.5';
const DEFAULT_APP_TITLE = APP_PROFILE.defaultTitle || '打刻でGO Luckyスロット';
const DEFAULT_HEADER_BG = APP_PROFILE.defaultHeaderBg || '#27272a';

const LOCAL_SOUND_KEY = APP_PROFILE.keys.sounds;
const LOCAL_REEL_STYLE_KEY = APP_PROFILE.keys.reelStyle;
const LOCAL_THEME_KEY = APP_PROFILE.keys.theme;

const OLD_LOCAL_SOUND_KEY = (APP_PROFILE.legacyKeys && APP_PROFILE.legacyKeys.sounds) || '';
const OLD_LOCAL_REEL_STYLE_KEY = (APP_PROFILE.legacyKeys && APP_PROFILE.legacyKeys.reelStyle) || '';
const OLD_LOCAL_THEME_KEY = (APP_PROFILE.legacyKeys && APP_PROFILE.legacyKeys.theme) || '';

const DEFAULT_SOUNDS = { spin: 'basic', ok: 'basic', win: 'basic', fanfare: 'basic', buzzer: 'basic' };

// ③-B：自動同期は5分おきに軽量化（他端末の打刻をすぐ見たい時は「🔄 一覧更新」を押す）
const AUTO_POLL_INTERVAL_MS = 5 * 60 * 1000;

// 新規チームカラー記録用パステル背景色（Code.gs と完全一致）
const TEAM_COLOR_HEX = {
  blue: '#d0e8ff',
  red: '#ffd6dc',
  yellow: '#fff4c2',
  clear: ''
};
const TEAM_COLOR_LABELS = {
  blue: '🟦 青（Blue）',
  red: '🟥 赤（Red）',
  yellow: '🟨 黄（Yellow）',
  clear: '未設定'
};

// 旧キー（DAKOKUGO_...）から新キー（DAKOKU_DE_GO_...）への安全な自動引き継ぎ読込（旧データは残す）
function readAppStorageWithMigration(primaryKey, oldKey) {
  try {
    const cur = localStorage.getItem(primaryKey);
    if (cur !== null) return cur;
    if (oldKey) {
      const legacyVal = localStorage.getItem(oldKey);
      if (legacyVal !== null) {
        try { localStorage.setItem(primaryKey, legacyVal); } catch (e2) {}
        return legacyVal;
      }
    }
  } catch (e) {}
  return null;
}

// v1.3.4：C列に「🚨リスト無」以外の通知（当選者シートのヒット項目）があるか判定
function hasWinnerNotifText(notifStr) {
  const lines = String(notifStr || '')
    .split(/\r?\n/)
    .map(s => s.trim())
    .filter(Boolean);
  return lines.some(line => line !== '🚨リスト無');
}

// v1.3.5：自動高速打刻モード（スロットOFF）専用 結果別バイブレーション（案A）
function triggerFastModeVibrate(kind) {
  if (!navigator.vibrate) return;
  try {
    if (kind === 'ok') {
      navigator.vibrate(70);
    } else if (kind === 'alert') {
      navigator.vibrate([90, 80, 90]);
    } else if (kind === 'error') {
      navigator.vibrate(250);
    }
  } catch (e) {}
}

let state = {
  rows: [],
  settings: null,
  destUrls: {},
  hash: '',
  ssName: '',
  pityStreak: 0,
  firstStampDisplay: '',
  registeredInfo: null
};
let activeSounds = loadLocalSounds();
let activeReelStyle = loadLocalReelStyle();
let activeThemeMode = loadLocalThemeMode();
let currentReelSymbols = ['7', '7', '7'];

// ③-A：表示中タブ追跡 ＆ 裏タブ描画省略フラグ
let currentPage = 'scan'; // 'scan' | 'list'
let dirtyTables = { scan: true, list: true };

let isManualKb = false;
let pollTimer = null;
let scanTimer = null;
let lastScanStr = '';
let lastScanTime = 0;
let isMuted = false;
let isBusyOverlayVisible = false;
let isSubmittingScan = false;
let isRefreshingCache = false;
let isRefreshingList = false;
let isSlotInputLocked = false; // スロット回転中＋結果表示後ロック時間の一括ロックフラグ
let screenRotationMode = 'normal'; // 'normal' | 'face'（2段階切替・起動時は通常）
let logSearchQuery = ''; // 当日打刻ログの検索キーワード
window.isDropdownActive = false;

// 新規（未登録）チームカラー記録パネル用
let recentTeamRowNum = null;
let recentTeamName = '';
let recentTeamColorKey = 'clear';
let isUpdatingTeamColor = false;

// 共有AudioContext＆高速モード専用ブースト出力ノード＆タイマー管理
let sharedAudioCtx = null;
let fastBoostInputNode = null;
let spinSoundTimer = null;
let spinTickStep = 0;
let testSpinTimeout = null;
let alertSoundTimer = null;
let toastTimer = null;
let slotCooldownTimer = null;
let pityFlashTimer = null;

// 🚨 永続フラッシュ＆完全スキャンロック（0.5秒以上間隔2回タップ解除用）
let isAlertFlashing = false;
let isAlertLocked = false;
let alertTapCount = 0;
let alertFirstTapTime = 0;
let lastLockWarnTime = 0;

// スロット演出用（3リール順番停止＆即停止対応）
let reelIntervals = [null, null, null];
let stopTimers = [null, null, null];
let isSpinning = false;
let pendingSlotContext = null;
let forceStopRequested = false;
let slotFinalized = false;
const REEL_POOL = ['7', '🌸', 'BAR', '🔔', '🍇', '🍒'];

// スロット履歴モーダル用（閲覧専用）
let lastSlotHistoryData = null;
let slotHistorySortMode = 'wins'; // 'wins'（回数順） | 'recent'（新しい順） | 'order'（登録順）

// 当選者シート整理用
let lastWinnerData = null;
let winnerViewMode = 'table';
let winnerCellStore = {};
let winnerColHeaderStore = {};

window.onload = function() {
  applyThemeModeUi();
  if (typeof initDeviceLayer === 'function') initDeviceLayer();
  initAudioUnlockListeners();
  initScanListeners();
  initFocusGuardListeners();
  renderAllReels(currentReelSymbols);
  renderSlotPowerState();
  applyScreenRotationUi();
  hideRecentTeamColorPanel();

  const initialName = (typeof getActiveAppDisplayName === 'function' && getActiveAppDisplayName())
    ? getActiveAppDisplayName()
    : DEFAULT_APP_TITLE;
  updateHeaderTitleUi(initialName);
  renderSettingsVersionFoot();

  if (typeof getGasApiUrl === 'function' && getGasApiUrl()) {
    refreshAllAppCaches({ silent: false, isBoot: true });
  } else if (typeof openGasUrlModal === 'function') {
    openGasUrlModal();
  }

  startPolling();
  setTimeout(() => focusScanInput(), 150);
};

// =========================================================================
// 数値ガード（時間設定・天井人数用）
// =========================================================================
function clampSettingNumber(val, minVal, maxVal, defVal) {
  const n = parseFloat(val);
  if (isNaN(n)) return defVal;
  if (n < minVal) return minVal;
  if (n > maxVal) return maxVal;
  return n;
}

function getConfiguredSlotDelayMs() {
  if (!state.settings) return 0;
  return Math.round(clampSettingNumber(state.settings.slotDelayMs, 0, 5000, 0));
}

function getConfiguredSlotCooldownMs() {
  if (!state.settings) return 1000;
  return Math.round(clampSettingNumber(state.settings.slotCooldownMs, 300, 5000, 1000));
}

// =========================================================================
// ① A列（Status）項目別カラー判定（色違=マゼンタ / Event=青 / 両方=オレンジ / 取消=グレー）
// =========================================================================
function getStatusColorClass(statusVal, isTextMode) {
  const st = String(statusVal || '').trim();
  if (!st) return '';
  const prefix = isTextMode ? 'st-text-' : 'st-';
  if (st === '取消') return prefix + 'cancel';

  const fLabel = (state.settings && state.settings.fLabel) || '色違';
  const gLabel = (state.settings && state.settings.gLabel) || 'Event';
  const hasF = !!(fLabel && st.indexOf(fLabel) !== -1);
  const hasG = !!(gLabel && st.indexOf(gLabel) !== -1);

  if (hasF && hasG) return prefix + 'fg';
  if (hasF) return prefix + 'f';
  if (hasG) return prefix + 'g';
  return '';
}

// =========================================================================
// 新規チームカラー記録ヘルパー（打刻直後パネル ＆ ②ログ修正モーダル共通）
// =========================================================================
function getTeamKeyFromBg(bgColor) {
  const s = String(bgColor || '').trim().toLowerCase();
  if (s === TEAM_COLOR_HEX.blue) return 'blue';
  if (s === TEAM_COLOR_HEX.red) return 'red';
  if (s === TEAM_COLOR_HEX.yellow) return 'yellow';
  return 'clear';
}

function renderRecentTeamColorPanel() {
  const panel = document.getElementById('team-color-panel');
  if (!panel) return;

  if (!recentTeamRowNum) {
    panel.style.display = 'none';
    return;
  }

  panel.style.display = 'block';
  const targetEl = document.getElementById('team-color-target');
  const stateEl = document.getElementById('team-color-state');
  if (targetEl) {
    targetEl.innerText = `🎨 新規チーム色（${recentTeamName || ('行' + recentTeamRowNum)}）`;
  }
  if (stateEl) {
    stateEl.innerText = isUpdatingTeamColor ? '⏳ 保存中...' : (TEAM_COLOR_LABELS[recentTeamColorKey] || '未設定');
  }

  ['blue', 'red', 'yellow', 'clear'].forEach(key => {
    const btn = document.getElementById('tbtn-' + key);
    if (!btn) return;
    btn.disabled = !!isUpdatingTeamColor;
    const selected = (key !== 'clear' && recentTeamColorKey === key);
    btn.classList.toggle('is-selected', selected);
  });
}

function showRecentTeamColorPanel(rowNum, formattedName, colorKey) {
  recentTeamRowNum = Number(rowNum) || null;
  recentTeamName = String(formattedName || '');
  recentTeamColorKey = colorKey || 'clear';
  isUpdatingTeamColor = false;
  renderRecentTeamColorPanel();
}

function hideRecentTeamColorPanel() {
  recentTeamRowNum = null;
  recentTeamName = '';
  recentTeamColorKey = 'clear';
  isUpdatingTeamColor = false;
  renderRecentTeamColorPanel();
}

function syncRecentTeamPanelWithRows(rows) {
  if (!recentTeamRowNum) return;
  const list = Array.isArray(rows) ? rows : [];
  const matched = list.find(r => Number(r.rowNum) === Number(recentTeamRowNum));
  if (!matched || matched.a === '取消' || !matched.isRed) {
    hideRecentTeamColorPanel();
    return;
  }
  recentTeamName = matched.d || recentTeamName;
  if (!isUpdatingTeamColor) {
    recentTeamColorKey = getTeamKeyFromBg(matched.bgColor);
  }
  renderRecentTeamColorPanel();
}

function selectRecentTeamColor(teamKey) {
  if (!recentTeamRowNum) return;
  if (isUpdatingTeamColor || isSubmittingScan) return;

  const targetRow = recentTeamRowNum;
  const prevKey = recentTeamColorKey;
  recentTeamColorKey = teamKey;
  isUpdatingTeamColor = true;
  renderRecentTeamColorPanel();

  callGasApi('setRowTeamColor', [targetRow, teamKey])
    .then(function(dash) {
      isUpdatingTeamColor = false;
      if (dash) {
        applyDashboard(dash);
      } else {
        renderRecentTeamColorPanel();
      }
      const msg = (teamKey === 'clear')
        ? '⬜ D列のチーム色を解除しました'
        : `✅ チーム色を記録しました（${TEAM_COLOR_LABELS[teamKey]}）`;
      showToast(msg);
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
    })
    .catch(function(err) {
      isUpdatingTeamColor = false;
      recentTeamColorKey = prevKey;
      renderRecentTeamColorPanel();
      const msg = String((err && err.message) ? err.message : err);
      if (msg.indexOf('未対応のアクション') !== -1) {
        alert('接続先のGASが旧バージョンのため、チーム色記録に未対応です。\nGAS側の「Code.gs」を最新版へ更新し、新バージョンでデプロイしてください。');
      } else {
        showToast('⚠️ チーム色の記録に失敗: ' + msg);
      }
    });
}

function setEditRowTeamColor(rowNum, teamKey) {
  showBusy('🎨 チーム色を更新中です...');
  callGasApi('setRowTeamColor', [rowNum, teamKey])
    .then(function(dash) {
      hideBusy();
      applyDashboard(dash);
      openLogEditModal();
      const msg = (teamKey === 'clear')
        ? `⬜ 行${rowNum}のチーム色を解除しました`
        : `✅ 行${rowNum}に ${TEAM_COLOR_LABELS[teamKey]} を記録しました`;
      showToast(msg);
    })
    .catch(function(err) {
      hideBusy();
      const msg = String((err && err.message) ? err.message : err);
      if (msg.indexOf('未対応のアクション') !== -1) {
        alert('接続先のGASが旧バージョンのため、チーム色記録に未対応です。\nGAS側の「Code.gs」を最新版へ更新し、新バージョンでデプロイしてください。');
      } else {
        alert(msg);
      }
    });
}

// =========================================================================
// 画面回転切替（通常 ⇔ 対面モードの2段階）
// =========================================================================
function applyScreenRotationUi() {
  const isFace = (screenRotationMode === 'face');
  document.body.classList.toggle('flip-face', isFace);

  const btn = document.getElementById('rotate-btn');
  if (btn) {
    btn.classList.toggle('mode-face', isFace);
  }

  if (typeof updateCameraStatusUi === 'function') {
    updateCameraStatusUi();
  }
}

function cycleScreenRotation() {
  if (screenRotationMode === 'normal') {
    screenRotationMode = 'face';
    applyScreenRotationUi();
    showToast('🔁 対面モードON（スロット・確認枠・カメラ上帯を180°反転）');
  } else {
    screenRotationMode = 'normal';
    applyScreenRotationUi();
    showToast('🔁 通常表示に戻しました');
  }
  if (!isAlertLocked) setTimeout(() => focusScanInput(), 60);
}

// =========================================================================
// 🌙 ナイトモード（ダークモード）切替 ＆ 端末ごと記憶
// =========================================================================
function loadLocalThemeMode() {
  const val = readAppStorageWithMigration(LOCAL_THEME_KEY, OLD_LOCAL_THEME_KEY);
  return (val === 'dark') ? 'dark' : 'light';
}

function applyThemeModeUi() {
  const isDark = (activeThemeMode === 'dark');
  document.documentElement.classList.toggle('dark-mode', isDark);

  const btn = document.getElementById('theme-btn');
  if (btn) {
    btn.innerText = isDark ? '☀️' : '🌙';
    btn.classList.toggle('is-dark', isDark);
    btn.title = isDark ? 'ライトモードへ切替' : 'ナイトモードへ切替';
  }
}

function toggleThemeMode() {
  activeThemeMode = (activeThemeMode === 'dark') ? 'light' : 'dark';
  try { localStorage.setItem(LOCAL_THEME_KEY, activeThemeMode); } catch (e) {}
  applyThemeModeUi();
  showToast(activeThemeMode === 'dark' ? '🌙 ナイトモードONにしました' : '☀️ ライトモードに戻しました');
  if (!isAlertLocked) setTimeout(() => focusScanInput(), 60);
}

// =========================================================================
// 6時間キャッシュ一括最新化（起動時・アプリ切替時・手動ボタン共通）
// =========================================================================
function setCacheRefreshButtonsUi(loading) {
  ['cache-refresh-btn-1', 'cache-refresh-btn-2'].forEach(id => {
    const b = document.getElementById(id);
    if (!b) return;
    b.disabled = !!loading;
    b.innerText = loading ? '⏳ 更新中' : '🔄 名簿更新';
  });
  const hero = document.getElementById('cache-refresh-hero-btn');
  if (hero) {
    hero.disabled = !!loading;
    hero.innerText = loading ? '⏳ キャッシュ更新中...' : '🔄 キャッシュ更新（名簿・当選者・設定）';
  }
}

function refreshAllAppCaches(options) {
  const opts = options || {};
  if (typeof getGasApiUrl === 'function' && !getGasApiUrl()) return Promise.resolve(false);
  if (isRefreshingCache) return Promise.resolve(false);

  isRefreshingCache = true;
  setCacheRefreshButtonsUi(true);
  syncAllInputLockStates();

  return callGasApi('refreshAllCaches', [])
    .then(function(res) {
      isRefreshingCache = false;
      setCacheRefreshButtonsUi(false);
      syncAllInputLockStates();

      if (res && res.dashboard) {
        applyDashboard(res.dashboard);
      }

      const memCnt = (res && typeof res.memberCount === 'number') ? res.memberCount : 0;
      const winCnt = (res && typeof res.winnerCount === 'number') ? res.winnerCount : 0;
      const updatedAt = (res && res.updatedAt) ? res.updatedAt : '';
      const noteEl = document.getElementById('cache-status-note');
      if (noteEl) {
        noteEl.innerText = `✅ 最終キャッシュ更新：${updatedAt}（名簿 ${memCnt}件 / 当選者 ${winCnt}件・最大6時間保持 / 自動同期は5分おき）`;
      }
      if (!opts.silent) {
        const prefix = opts.isBoot ? '✅ 最新化完了' : '🔄 キャッシュ更新完了';
        showToast(`${prefix}（名簿${memCnt}件 / 当選者${winCnt}件）`);
      }
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
      return true;
    })
    .catch(function(err) {
      isRefreshingCache = false;
      setCacheRefreshButtonsUi(false);
      syncAllInputLockStates();

      const msg = String((err && err.message) ? err.message : err);
      // 旧バージョンのGASへ接続している場合は通常のダッシュボード読込へ自動フォールバック
      if (msg.indexOf('未対応のアクション') !== -1) {
        fetchDashboard(true);
        if (!opts.silent && !opts.isBoot) {
          showToast('⚠️ 接続先GASが旧版のため通常読込を実行しました（GAS側を更新してください）');
        }
        return false;
      }

      if (!opts.silent) {
        showToast('⚠️ 最新化に失敗: ' + msg);
      }
      return false;
    });
}

function triggerManualCacheRefresh() {
  if (typeof getGasApiUrl === 'function' && !getGasApiUrl()) {
    showToast('🔌 先にGAS接続先URLを設定してください');
    if (typeof openGasUrlModal === 'function') openGasUrlModal();
    return;
  }
  if (isAlertLocked) {
    notifyLockedScanAttempt();
    return;
  }
  if (isSubmittingScan || isSlotInputLocked || isSpinning) {
    showToast('⏳ 打刻・スロット演出が終わってから押してください');
    return;
  }
  if (isRefreshingCache) return;

  showToast('🔄 名簿・当選者・設定を最新化中...');
  refreshAllAppCaches({ silent: false, isBoot: false });
}

// =========================================================================
// ヘッダータイトル ＆ バージョン表記制御
// =========================================================================
function updateHeaderTitleUi(baseTitle) {
  const cleanTitle = String(baseTitle || '').trim() || DEFAULT_APP_TITLE;
  const ver = String(APP_VERSION || '').trim();
  const fullText = ver ? (cleanTitle + ' ' + ver) : cleanTitle;

  const titleEl = document.getElementById('header-ss-name');
  if (titleEl) titleEl.innerText = fullText;
  document.title = fullText;
}

function renderSettingsVersionFoot() {
  const foot = document.getElementById('settings-app-version');
  if (!foot) return;
  const ver = String(APP_VERSION || '').trim();
  if (ver) {
    foot.innerText = 'App Version: ' + ver;
    foot.style.display = 'block';
  } else {
    foot.innerText = '';
    foot.style.display = 'none';
  }
}

// =========================================================================
// スロットON/OFF状態判定 ＆ ヘッダー背景色連動
// =========================================================================
function isSlotFeatureEnabled() {
  if (!state.settings) return true;
  return state.settings.slotEnabled !== false;
}

function isLightHexColor(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || '').trim());
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6;
}

function applyHeaderColor(hexColor) {
  const header = document.getElementById('top-header');
  if (!header) return;
  const color = /^#[0-9a-fA-F]{6}$/.test(String(hexColor || '')) ? hexColor : DEFAULT_HEADER_BG;
  header.style.backgroundColor = color;
  header.classList.toggle('light-bg', isLightHexColor(color));
}

function syncAllInputLockStates() {
  const blocked = isAlertLocked || isSubmittingScan || isSlotInputLocked || isRefreshingCache;
  const inp = document.getElementById('scan-input');
  const sendBtn = document.getElementById('send-btn');

  if (inp && !isAlertLocked) {
    inp.disabled = blocked;
  }
  if (sendBtn && !isAlertLocked) {
    sendBtn.disabled = blocked;
  }
  if (typeof updateCameraStatusUi === 'function') {
    updateCameraStatusUi();
  }
}

function renderSlotPowerState() {
  const enabled = isSlotFeatureEnabled();
  const card = document.getElementById('slot-card');
  const reelsWrap = document.getElementById('slot-reels-wrap');
  const btn = document.getElementById('slot-power-btn');
  const badge = document.getElementById('slot-mode-badge');

  if (card) card.classList.toggle('slot-disabled-card', !enabled);
  if (reelsWrap) reelsWrap.style.display = enabled ? 'block' : 'none';
  if (btn) {
    btn.innerText = enabled ? '🎰 スロットON' : '⚡ スロットOFF';
    btn.className = 'slot-power-btn' + (enabled ? '' : ' is-off');
  }
  if (badge) {
    if (!enabled) {
      badge.innerText = '⚡ 自動高速打刻モード（スロットOFF）';
    } else {
      const modeTxt = (state.settings && state.settings.slotMode === 'fair') ? '⚖️ 満遍なく当選モード' : '🎲 通常モード';
      badge.innerText = '🎰 ' + modeTxt;
    }
  }
  if (typeof updateCameraStatusUi === 'function') {
    updateCameraStatusUi();
  }
}

function toggleSlotPower() {
  if (!state.settings) {
    showToast('⏳ データを読み込み中です');
    return;
  }
  if (isSpinning || isSubmittingScan || isSlotInputLocked || isRefreshingCache) {
    showToast('⏳ 打刻・演出の完了後に切り替えてください');
    return;
  }
  const nextEnabled = !isSlotFeatureEnabled();
  const msg = nextEnabled
    ? '🎰 スロット抽選を ON に切り替えますか？'
    : '⚡ スロットを OFF にして「自動高速打刻モード」に切り替えますか？';
  if (!confirm(msg)) return;

  const payload = Object.assign({}, state.settings, { slotEnabled: nextEnabled });
  showBusy('⏳ モード切替中...');
  callGasApi('saveSettings', [payload])
    .then(function(dash) {
      hideBusy();
      applyDashboard(dash);
      showToast(nextEnabled ? '🎰 スロットONに切り替えました' : '⚡ スロットOFF（自動高速打刻モード）にしました');
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
    })
    .catch(function(err) {
      hideBusy();
      alert(err.message || err);
    });
}

// =========================================================================
// ローカル設定・リール描画 ＆ 🎯天井リールフラッシュ制御
// =========================================================================
function loadLocalSounds() {
  try {
    const raw = readAppStorageWithMigration(LOCAL_SOUND_KEY, OLD_LOCAL_SOUND_KEY);
    if (raw) return Object.assign({}, DEFAULT_SOUNDS, JSON.parse(raw));
  } catch (e) {}
  return Object.assign({}, DEFAULT_SOUNDS);
}

function saveLocalSounds(sndObj) {
  activeSounds = Object.assign({}, DEFAULT_SOUNDS, sndObj || {});
  try { localStorage.setItem(LOCAL_SOUND_KEY, JSON.stringify(activeSounds)); } catch (e) {}
}

function loadLocalReelStyle() {
  const v = readAppStorageWithMigration(LOCAL_REEL_STYLE_KEY, OLD_LOCAL_REEL_STYLE_KEY);
  if (v === 'modern' || v === 'legacy') return v;
  return 'legacy';
}

function saveLocalReelStyle(styleVal) {
  activeReelStyle = (styleVal === 'modern') ? 'modern' : 'legacy';
  try { localStorage.setItem(LOCAL_REEL_STYLE_KEY, activeReelStyle); } catch (e) {}
  renderAllReels(currentReelSymbols);
}

function normalizeReelToken(sym) {
  const s = String(sym || '');
  if (s === '7' || s === '7️⃣') return '7';
  if (s === 'BAR' || s === '💳') return 'BAR';
  return s;
}

function setReelCell(idx, rawSym) {
  const el = document.getElementById('reel-' + idx);
  if (!el) return;
  const token = normalizeReelToken(rawSym);
  currentReelSymbols[idx] = token;

  if (activeReelStyle === 'legacy') {
    if (token === '7') {
      el.className = 'reel legacy-base legacy-7';
      el.innerText = '7';
    } else if (token === 'BAR') {
      el.className = 'reel legacy-base legacy-bar';
      el.innerText = 'BAR';
    } else {
      el.className = 'reel legacy-base';
      el.innerText = token;
    }
  } else {
    el.className = 'reel';
    if (token === '7') el.innerText = '7️⃣';
    else if (token === 'BAR') el.innerText = '💳';
    else el.innerText = token;
  }
}

function renderAllReels(symbols) {
  for (let i = 0; i < 3; i++) {
    setReelCell(i, symbols[i] !== undefined ? symbols[i] : '7');
  }
}

function startPityFlash() {
  clearPityFlash();
  const card = document.getElementById('slot-card');
  if (card) card.classList.add('pity-flash');
  for (let i = 0; i < 3; i++) {
    const r = document.getElementById('reel-' + i);
    if (r) r.classList.add('pity-flash-reel');
  }
  pityFlashTimer = setTimeout(() => {
    clearPityFlash();
  }, 3800);
}

function clearPityFlash() {
  if (pityFlashTimer) {
    clearTimeout(pityFlashTimer);
    pityFlashTimer = null;
  }
  const card = document.getElementById('slot-card');
  if (card) card.classList.remove('pity-flash');
  for (let i = 0; i < 3; i++) {
    const r = document.getElementById('reel-' + i);
    if (r) r.classList.remove('pity-flash-reel');
  }
}

function getAudioCtx() {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new AudioCtx();
    fastBoostInputNode = null;
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

// v1.3.5：高速モード専用 音割れ防止リミッター付きブースト出力ノード
function getFastBoostDestination(ctx) {
  if (!ctx) return null;
  if (fastBoostInputNode) return fastBoostInputNode;
  try {
    const preGain = ctx.createGain();
    preGain.gain.value = 2.4;

    if (typeof ctx.createDynamicsCompressor === 'function') {
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -6;
      limiter.knee.value = 6;
      limiter.ratio.value = 12;
      limiter.attack.value = 0.002;
      limiter.release.value = 0.08;
      preGain.connect(limiter);
      limiter.connect(ctx.destination);
    } else {
      preGain.connect(ctx.destination);
    }

    fastBoostInputNode = preGain;
    return fastBoostInputNode;
  } catch (e) {
    return ctx.destination;
  }
}

function initAudioUnlockListeners() {
  const unlock = () => { getAudioCtx(); };
  document.addEventListener('touchstart', unlock, { passive: true });
  document.addEventListener('click', unlock, { passive: true });
  document.addEventListener('keydown', unlock, { passive: true });
}

function showBusy(msg) {
  isBusyOverlayVisible = true;
  document.getElementById('busy-msg').innerText = msg || '⏳ 処理中です...';
  document.getElementById('busy-overlay').style.display = 'flex';
}

function hideBusy() {
  isBusyOverlayVisible = false;
  document.getElementById('busy-overlay').style.display = 'none';
}

function showToast(msg) {
  const t = document.getElementById('toast');
  t.innerText = msg;
  t.className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = ''; }, 3000);
}

function isAnyModalOpen() {
  return ['modal-gas-url', 'modal-full', 'modal-slot-history', 'modal-settings', 'modal-log-edit', 'modal-winner'].some(mid => {
    const el = document.getElementById(mid);
    return el && el.style.display === 'flex';
  });
}

function openModal(id) {
  document.getElementById(id).style.display = 'flex';
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  if (id === 'modal-settings') {
    clearTimeout(testSpinTimeout);
    stopSpinSoundLoop();
  }
  document.getElementById(id).style.display = 'none';
  if (!isAnyModalOpen()) {
    document.body.style.overflow = '';
    if (!isAlertLocked) {
      focusScanInput();
      setTimeout(() => focusScanInput(), 60);
    }
  }
}

// ③-A：タブ切替時のみ裏タブの表を1回描画
function switchPage(page) {
  const nextPage = (page === 'list') ? 'list' : 'scan';
  if (nextPage !== 'scan' && typeof stopCameraQr === 'function' && typeof qrIsRunning !== 'undefined' && qrIsRunning) {
    stopCameraQr();
  }
  currentPage = nextPage;
  document.getElementById('page-scan').style.display = (currentPage === 'scan') ? 'block' : 'none';
  document.getElementById('page-list').style.display = (currentPage === 'list') ? 'block' : 'none';
  document.getElementById('nav-scan').className = 'nav-btn' + (currentPage === 'scan' ? ' active' : '');
  document.getElementById('nav-list').className = 'nav-btn' + (currentPage === 'list' ? ' active' : '');

  if (dirtyTables[currentPage]) {
    renderTables(currentPage);
  }

  if (currentPage === 'scan' && !isAlertLocked && !isManualKb) {
    focusScanInput();
    setTimeout(() => focusScanInput(), 60);
  }
}

// =========================================================================
// 当日打刻ログ検索（全角/半角・大文字/小文字・ひらがな/カタカナ不問・部分一致）
// =========================================================================
function isLogSearchInputFocused() {
  const act = document.activeElement;
  return !!(act && (act.id === 'log-search-scan' || act.id === 'log-search-list'));
}

function normalizeSearchText(str) {
  let s = String(str || '');
  if (typeof s.normalize === 'function') {
    s = s.normalize('NFKC');
  } else {
    s = s.replace(/\u3000/g, ' ').replace(/[！-～]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
  }
  return s
    .replace(/[\u30a1-\u30f6]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .toLowerCase()
    .trim();
}

function matchesLogSearch(row, normTokens) {
  if (!normTokens || normTokens.length === 0) return true;
  const haystack = normalizeSearchText([row.d, row.e, row.c, row.a, row.h].join(' '));
  const compactHay = haystack.replace(/\s+/g, '');
  for (let i = 0; i < normTokens.length; i++) {
    const tk = normTokens[i];
    if (haystack.indexOf(tk) === -1 && compactHay.indexOf(tk) === -1) {
      return false;
    }
  }
  return true;
}

function onLogSearchInput(val, source) {
  logSearchQuery = String(val || '');
  const otherId = (source === 'scan') ? 'log-search-list' : 'log-search-scan';
  const otherEl = document.getElementById(otherId);
  if (otherEl && otherEl.value !== logSearchQuery) {
    otherEl.value = logSearchQuery;
  }
  dirtyTables.scan = true;
  dirtyTables.list = true;
  renderTables(currentPage);
}

function clearLogSearch(source) {
  logSearchQuery = '';
  const scanSearch = document.getElementById('log-search-scan');
  const listSearch = document.getElementById('log-search-list');
  if (scanSearch) { scanSearch.value = ''; scanSearch.blur(); }
  if (listSearch) { listSearch.value = ''; listSearch.blur(); }
  dirtyTables.scan = true;
  dirtyTables.list = true;
  renderTables(currentPage);
  if (source === 'scan' && !isAlertLocked && !isManualKb) {
    setTimeout(() => focusScanInput(), 40);
  }
}

function updateLogSearchUi(hitCount, totalCount) {
  const isFiltering = (normalizeSearchText(logSearchQuery) !== '');
  const hasRawText = (logSearchQuery !== '');
  const countText = isFiltering ? `${hitCount}/${totalCount}件` : '';

  ['1', '2'].forEach(idx => {
    const bar = document.getElementById('log-search-bar-' + idx);
    const cnt = document.getElementById('log-search-count-' + idx);
    const clr = document.getElementById('log-search-clear-' + idx);
    if (bar) bar.classList.toggle('is-filtering', isFiltering);
    if (cnt) cnt.innerText = countText;
    if (clr) clr.style.display = hasRawText ? 'inline-block' : 'none';
  });
}

// =========================================================================
// カーソルフォーカス制御（通常時自動復帰・スクロール抑止・ロック中は完全禁止）
// =========================================================================
function focusScanInput(forceForManual) {
  if (isAlertLocked || isSubmittingScan || isSlotInputLocked || isRefreshingCache) return;
  if (isAnyModalOpen()) return;
  if (isBusyOverlayVisible) return;
  if (window.isDropdownActive) return;
  if (isLogSearchInputFocused()) return;

  const scanPage = document.getElementById('page-scan');
  if (!scanPage || scanPage.style.display === 'none') return;
  if (isManualKb && !forceForManual) return;

  const el = document.getElementById('scan-input');
  if (!el || el.disabled || el.readOnly) return;

  el.setAttribute('inputmode', isManualKb ? 'text' : 'none');

  const savedY = window.pageYOffset || document.documentElement.scrollTop || 0;
  try {
    el.focus({ preventScroll: true });
  } catch (e) {
    el.focus();
  }

  const afterY = window.pageYOffset || document.documentElement.scrollTop || 0;
  if (Math.abs(afterY - savedY) > 1) {
    window.scrollTo(0, savedY);
  }
}

function notifyLockedScanAttempt() {
  const now = Date.now();
  if (now - lastLockWarnTime > 900) {
    lastLockWarnTime = now;
    const isFast = !isSlotFeatureEnabled();
    playTone('alert', null, isFast);
    if (isFast) triggerFastModeVibrate('alert');
    showToast('🔒 🚨重要通知の確認待ち！枠を0.5秒以上あけて2回タップで解除');
  }
}

function initFocusGuardListeners() {
  const blockWhenLocked = function(e) {
    if (!isAlertLocked) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    const inp = document.getElementById('scan-input');
    if (inp) { inp.value = ''; inp.blur(); }
    if (document.activeElement && document.activeElement !== document.body && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    if (e.type === 'keydown' || e.type === 'paste') {
      notifyLockedScanAttempt();
    }
  };
  window.addEventListener('keydown', blockWhenLocked, true);
  window.addEventListener('keypress', blockWhenLocked, true);
  window.addEventListener('keyup', blockWhenLocked, true);
  window.addEventListener('paste', blockWhenLocked, true);

  document.addEventListener('click', function(e) {
    if (isAlertLocked || isSubmittingScan || isSlotInputLocked || isRefreshingCache || isAnyModalOpen() || isBusyOverlayVisible || window.isDropdownActive || isManualKb) return;
    const scanPage = document.getElementById('page-scan');
    if (!scanPage || scanPage.style.display === 'none') return;
    const target = e.target;
    if (!target) return;
    if (target.closest && target.closest('input, select, option, button, textarea, a, label, #recent-card, #team-color-panel, #qr-reader-panel, .log-search-bar')) return;
    focusScanInput();
  });
}

function toggleKeyboardMode() {
  if (isAlertLocked) {
    notifyLockedScanAttempt();
    return;
  }
  isManualKb = !isManualKb;
  const btn = document.getElementById('kb-toggle');
  const inp = document.getElementById('scan-input');
  btn.className = 'kb-btn' + (isManualKb ? ' on' : '');
  btn.innerText = isManualKb ? '⌨️ON' : '⌨️OFF';
  inp.setAttribute('inputmode', isManualKb ? 'text' : 'none');
  inp.placeholder = isManualKb ? '手動入力モード（Enterか送信を押す）' : 'スキャナー待機中（QR読取 / 会員番号）';
  focusScanInput(true);
}

function initScanListeners() {
  const inp = document.getElementById('scan-input');

  inp.addEventListener('focus', function() {
    if (isAlertLocked) { inp.value = ''; inp.blur(); }
  });

  inp.addEventListener('keydown', function(e) {
    if (isAlertLocked) {
      e.preventDefault();
      inp.value = '';
      inp.blur();
      notifyLockedScanAttempt();
      return;
    }
    if (isSubmittingScan || isSlotInputLocked || isRefreshingCache) {
      e.preventDefault();
      inp.value = '';
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      clearTimeout(scanTimer);
      if (isManualKb) {
        submitScan(inp.value);
      } else {
        scanTimer = setTimeout(() => submitScan(inp.value), 100);
      }
    }
  });

  inp.addEventListener('input', function() {
    if (isAlertLocked) {
      clearTimeout(scanTimer);
      inp.value = '';
      inp.blur();
      notifyLockedScanAttempt();
      return;
    }
    if (isSubmittingScan || isSlotInputLocked || isRefreshingCache) {
      clearTimeout(scanTimer);
      inp.value = '';
      return;
    }
    if (isManualKb) return;
    clearTimeout(scanTimer);
    const val = inp.value || '';
    if (!val.trim()) return;

    const hasUrlComplete = /pokemon-go\.onelink\.me.*DlId=\d{12}/i.test(val);
    const hasAtId = /[@＠][^\s]{2,}/.test(val);
    const is12Digits = /^\s*\d[\d\s]{10,}\d\s*$/.test(val) && val.replace(/\s+/g, '').length === 12;
    const isMemberCode = /^[A-Za-z]{1,3}\d{3,6}$/.test(val.trim());

    if (hasUrlComplete || hasAtId) {
      scanTimer = setTimeout(() => submitScan(inp.value), 250);
    } else if (is12Digits) {
      scanTimer = setTimeout(() => submitScan(inp.value), 300);
    } else if (isMemberCode) {
      scanTimer = setTimeout(() => submitScan(inp.value), 400);
    } else if (val.length >= 16) {
      scanTimer = setTimeout(() => submitScan(inp.value), 900);
    }
  });
}

function submitScanManual() {
  if (isAlertLocked) {
    notifyLockedScanAttempt();
    return;
  }
  const inp = document.getElementById('scan-input');
  submitScan(inp.value);
}

// =========================================================================
// 🚨 ロック発動・解除制御（物理スキャナー・カメラQR・NFCすべて連動ロック）
// =========================================================================
function engageAlertLock() {
  isAlertFlashing = true;
  isAlertLocked = true;
  alertTapCount = 0;
  alertFirstTapTime = 0;
  clearTimeout(scanTimer);

  const scanBox = document.getElementById('scan-box');
  const inp = document.getElementById('scan-input');
  const kbBtn = document.getElementById('kb-toggle');
  const sendBtn = document.getElementById('send-btn');

  if (scanBox) scanBox.classList.add('alert-locked');
  if (inp) {
    inp.value = '';
    inp.readOnly = true;
    inp.disabled = true;
    inp.placeholder = '🔒 🚨重要通知の確認待ち（下の枠を2回タップで解除）';
    inp.blur();
  }
  if (kbBtn) kbBtn.disabled = true;
  if (sendBtn) sendBtn.disabled = true;
  ['log-search-scan', 'log-search-list'].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.disabled = true; el.blur(); }
  });
  if (typeof setDeviceToolsLocked === 'function') setDeviceToolsLocked(true);
  if (typeof updateCameraStatusUi === 'function') updateCameraStatusUi();

  if (document.activeElement && typeof document.activeElement.blur === 'function') {
    document.activeElement.blur();
  }
}

function clearAlertFlashState() {
  isAlertFlashing = false;
  isAlertLocked = false;
  alertTapCount = 0;
  alertFirstTapTime = 0;
  clearTimeout(alertSoundTimer);

  const card = document.getElementById('recent-card');
  if (card) card.classList.remove('alert-flash');

  const scanBox = document.getElementById('scan-box');
  const inp = document.getElementById('scan-input');
  const kbBtn = document.getElementById('kb-toggle');
  const sendBtn = document.getElementById('send-btn');

  if (scanBox) scanBox.classList.remove('alert-locked');
  if (inp) {
    inp.disabled = false;
    inp.readOnly = false;
    inp.value = '';
    inp.setAttribute('inputmode', isManualKb ? 'text' : 'none');
    inp.placeholder = isManualKb ? '手動入力モード（Enterか送信を押す）' : 'スキャナー待機中（QR読取 / 会員番号）';
  }
  if (kbBtn) kbBtn.disabled = false;
  if (sendBtn) sendBtn.disabled = false;
  ['log-search-scan', 'log-search-list'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.disabled = false;
  });
  if (typeof setDeviceToolsLocked === 'function') setDeviceToolsLocked(false);
  syncAllInputLockStates();
}

function handleAlertCardTap() {
  if (!isAlertFlashing && !isAlertLocked) return;
  getAudioCtx();
  const now = Date.now();
  const hintEl = document.getElementById('alert-tap-hint');

  if (alertTapCount === 0) {
    alertTapCount = 1;
    alertFirstTapTime = now;
    hintEl.innerText = '✅ 1回目確認！0.5秒以上あけてもう一度タップで解除';
    return;
  }

  const elapsed = now - alertFirstTapTime;
  if (elapsed < 500) {
    hintEl.innerText = '⚠️ 速すぎます！0.5秒以上あけてもう一度タップしてください';
    return;
  }

  clearAlertFlashState();
  showToast('✅ 🚨重要通知を確認・ロック解除しました');
  focusScanInput();
  setTimeout(() => focusScanInput(), 50);
}

// =========================================================================
// ② タイムアウト・通信エラー直後の「裏記録」自動確認ヘルパー
// =========================================================================
function buildScanCheckKeys(rawStr) {
  const s = String(rawStr || '').trim()
    .replace(/\u3000/g, ' ')
    .replace(/[！-～]/g, ch => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
  const keys = [];
  const add = (v) => {
    const k = String(v || '').trim().toLowerCase();
    if (k && keys.indexOf(k) === -1) keys.push(k);
  };
  add(s);
  const digits = s.replace(/[-\s]+/g, '');
  if (/^\d{12}$/.test(digits)) add(digits);
  const dl = s.match(/DlId(?:%3D|=)(\d{12})/i) || s.match(/(\d{12})/);
  if (dl) add(dl[1]);
  if (s.indexOf('@') !== -1) {
    const afterAt = s.split('@').pop().trim();
    if (afterAt) {
      add(afterAt);
      add('@' + afterAt);
    }
  }
  return keys;
}

function findRowMatchingScan(rows, rawClean, prevMaxRowNum) {
  const list = Array.isArray(rows) ? rows : [];
  const keys = buildScanCheckKeys(rawClean);
  if (keys.length === 0) return null;

  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i];
    if (!r || r.a === '取消') continue;
    if (Number(r.rowNum) <= Number(prevMaxRowNum)) break;

    const eKeys = buildScanCheckKeys(r.e);
    const dKeys = buildScanCheckKeys(r.d);
    const allRowKeys = eKeys.concat(dKeys);
    for (let k = 0; k < keys.length; k++) {
      if (allRowKeys.indexOf(keys[k]) !== -1) {
        return r;
      }
    }
  }
  return null;
}

function verifyTimedOutScanInHistory(rawClean, prevMaxRowNum) {
  if (typeof getGasApiUrl === 'function' && !getGasApiUrl()) return;

  callGasApi('getDashboardState', [''], null, { timeoutMs: 15000 })
    .then(function(dash) {
      if (!dash || dash.unchanged) return;
      applyDashboard(dash);

      // 次のスキャンがすでに始まっている場合は画面を上書きしない
      if (isSubmittingScan || isSpinning) return;

      const matched = findRowMatchingScan(dash.rows, rawClean, prevMaxRowNum);
      const card = document.getElementById('recent-card');
      const nameEl = document.getElementById('recent-name');
      const notifEl = document.getElementById('recent-notif');
      const hintEl = document.getElementById('alert-tap-hint');
      const isFast = !isSlotFeatureEnabled();

      if (matched) {
        // 裏で記録完了していた！（再スキャンによる重複事故を防止）
        const hasAlert = !!(matched.c && String(matched.c).indexOf('🚨') !== -1);
        const hasWinner = hasWinnerNotifText(matched.c);
        const slotNote = matched.h ? `\n🎰 スロット結果：${matched.h}` : '';

        nameEl.innerText = matched.d || rawClean;
        nameEl.className = 'recent-name' + (matched.isRed ? ' red' : '');

        if (matched.isRed) {
          showRecentTeamColorPanel(matched.rowNum, matched.d, getTeamKeyFromBg(matched.bgColor));
        } else {
          hideRecentTeamColorPanel();
        }

        if (hasAlert) {
          card.className = 'recent-card unreg alert-flash';
          notifEl.innerText = matched.c + slotNote + '\n（✅ 裏で記録済み・再スキャン不要）';
          hintEl.innerText = '🔒 🚨確認後、枠を0.5秒以上あけて2回タップでロック解除';
          engageAlertLock();
          playTone('alert', null, isFast);
          if (isFast) triggerFastModeVibrate('alert');
        } else if (matched.c || matched.h) {
          card.className = 'recent-card win';
          notifEl.innerText = (matched.c ? (matched.c + '\n') : '') + '✅ 裏で記録完了していました（再スキャン不要）' + slotNote;
          playTone(isFast ? 'fastDone' : 'ok', null, isFast);
          if (isFast) triggerFastModeVibrate(hasWinner ? 'alert' : 'ok');
        } else {
          card.className = 'recent-card';
          notifEl.innerText = '✅ 裏で記録完了していました（再スキャン不要）';
          playTone(isFast ? 'fastDone' : 'ok', null, isFast);
          if (isFast) triggerFastModeVibrate('ok');
        }

        if (matched.h) {
          const slotMsgEl = document.getElementById('slot-msg');
          if (slotMsgEl) slotMsgEl.innerText = '✅ 裏で記録済み（スロット: ' + matched.h + '）';
        }
        showToast('✅ 裏で記録完了していました（再スキャン不要）');
        if (typeof showCameraTopError === 'function') {
          showCameraTopError('✅ 記録済みでした（再スキャン不要）', 3000);
        }
      } else {
        // 未記録だった（安全に再スキャンを案内）
        card.className = 'recent-card dup';
        nameEl.innerText = '⚠️ 通信タイムアウト（未記録）';
        nameEl.className = 'recent-name red';
        notifEl.innerText = '履歴に記録されていません。\nもう一度スキャンしてください。';
        showToast('⚠️ 未記録でした。もう一度スキャンしてください');
        if (typeof showCameraTopError === 'function') {
          showCameraTopError('⚠️ 未記録です。もう一度スキャンしてください', 3200);
        }
      }
    })
    .catch(function() {
      if (isSubmittingScan || isSpinning) return;
      const notifEl = document.getElementById('recent-notif');
      if (notifEl) {
        notifEl.innerText = '履歴自動確認も失敗しました。\n電波確認後「🔄 一覧更新」で確認してください。';
      }
    });
}

// =========================================================================
// 打刻送信（②15秒タイムアウト＋直後履歴照合 / ③-C 1行差分返却＆旧GAS両対応）
// =========================================================================
function submitScan(rawVal) {
  clearTimeout(scanTimer);
  const inp = document.getElementById('scan-input');

  if (typeof getGasApiUrl === 'function' && !getGasApiUrl()) {
    if (inp) inp.value = '';
    showToast('🔌 先にGAS接続先URLを設定してください');
    if (typeof openGasUrlModal === 'function') openGasUrlModal();
    return;
  }

  if (isAlertLocked) {
    if (inp) { inp.value = ''; inp.blur(); }
    notifyLockedScanAttempt();
    return;
  }

  if (isSubmittingScan || isSlotInputLocked || isRefreshingCache) {
    if (inp) inp.value = '';
    showToast(isRefreshingCache ? '🔄 キャッシュ更新中です。少しお待ちください' : '⏳ 前の打刻・演出中です。完了までお待ちください');
    return;
  }

  clearTimeout(alertSoundTimer);
  const clean = String(rawVal || '').replace(/[\u0000-\u001F\u007F-\u009F\u200B-\u200D\uFEFF]/g, '').trim();
  if (inp) inp.value = '';
  if (!clean) return;

  const now = Date.now();
  if (clean === lastScanStr && (now - lastScanTime) < 2500) {
    showToast('⚠️ 連続読み取りをブロックしました');
    if (typeof showCameraTopError === 'function') showCameraTopError('⚠️ 連続読み取りをブロックしました', 2200);
    focusScanInput();
    return;
  }
  lastScanStr = clean;
  lastScanTime = now;

  if (typeof clearCameraTopError === 'function') clearCameraTopError();

  // 次のスキャン開始時は前の新規3色パネルを一旦閉じて誤爆防止
  hideRecentTeamColorPanel();

  const prevMaxRowNum = (state.rows || []).reduce((mx, r) => Math.max(mx, Number(r.rowNum) || 0), 0);

  isSubmittingScan = true;
  syncAllInputLockStates();

  getAudioCtx();

  const slotEnabledNow = isSlotFeatureEnabled();
  if (slotEnabledNow) {
    startSlotSpin();
  } else {
    clearPityFlash();
    // v1.3.5：自動高速打刻モード（スロットOFF）時は読取直後にパターン2（ブースト適用・バイブなし）を鳴らす
    playTone('fastRead', null, true);
  }

  document.getElementById('recent-card').className = 'recent-card';
  document.getElementById('recent-name').innerText = '照合中...';
  document.getElementById('recent-name').className = 'recent-name';
  document.getElementById('recent-notif').innerText = '';

  // ③-C：{ deltaOnly: true } を渡す（v1.3 GASなら追加1行のみ返却／旧GASは従来どおり全行返却）
  callGasApi('addScanData', [clean, { deltaOnly: true }])
    .then(function(res) {
      isSubmittingScan = false;

      if (!res || res.ignored) {
        if (slotEnabledNow) stopSlotImmediate(['🌸', '7', '🌸'], '待機中...');
        syncAllInputLockStates();
        focusScanInput();
        return;
      }
      if (!res.ok) {
        const errMsg = res.error || '登録できませんでした';
        // 送信エラー時は連続ブロック即解除
        lastScanStr = '';
        lastScanTime = 0;
        if (typeof resetDeviceScanDedup === 'function') resetDeviceScanDedup();

        const isFastErr = !slotEnabledNow;
        if (slotEnabledNow) stopSlotImmediate(['❌', '❌', '❌'], errMsg);
        playTone('error', null, isFastErr);
        if (isFastErr) triggerFastModeVibrate('error');
        showToast('⚠️ ' + errMsg);
        if (typeof showCameraTopError === 'function') showCameraTopError('⚠️ ' + errMsg, 3200);
        syncAllInputLockStates();
        focusScanInput();
        return;
      }

      const hasAlertNotif = !!(res.notif && String(res.notif).indexOf('🚨') !== -1);
      const hasWinnerNotif = hasWinnerNotifText(res.notif);
      updateRecentCard(res, hasAlertNotif);

      if (res.isDuplicate && typeof showCameraTopError === 'function') {
        showCameraTopError('⚠️ すでに打刻済みです（重複）', 2800);
      }

      // ③-C：新GAS（追加1行のみ）と旧GAS（全行dashboard）の両対応
      if (res.addedRow) {
        applyDeltaScanRow(res);
      } else if (res.dashboard) {
        applyDashboard(res.dashboard);
      }

      // スロットOFF（またはスロット無効レスポンス）の場合：即座に高速モード完了音＋結果別バイブを鳴らして次の受付へ
      if (!isSlotFeatureEnabled() || (res.slotResult && res.slotResult.slotDisabled)) {
        clearAllSlotTimers();
        stopSpinSoundLoop();
        clearPityFlash();
        isSpinning = false;
        isSlotInputLocked = false;
        syncAllInputLockStates();

        if (res.isDuplicate) {
          playTone('buzzer', null, true);
          triggerFastModeVibrate('error');
        } else {
          playTone('fastDone', null, true);
          triggerFastModeVibrate((hasAlertNotif || hasWinnerNotif) ? 'alert' : 'ok');
        }

        if (hasAlertNotif) {
          clearTimeout(alertSoundTimer);
          alertSoundTimer = setTimeout(() => {
            if (isAlertFlashing || isAlertLocked) playTone('alert', null, true);
          }, 360);
        } else if (!isAlertLocked) {
          focusScanInput();
        }
        return;
      }

      // スロットON時：演出中＋設定された結果表示後ロック時間の一括ロックを開始
      isSlotInputLocked = true;
      syncAllInputLockStates();
      setupSequentialReelStop(res.slotResult, hasAlertNotif);
    })
    .catch(function(err) {
      isSubmittingScan = false;
      isSlotInputLocked = false;

      // ② エラー時は2.5秒の連続読み取りブロックを即解除（すぐ再スキャン可能に）
      lastScanStr = '';
      lastScanTime = 0;
      if (typeof resetDeviceScanDedup === 'function') resetDeviceScanDedup();

      const isTimeout = !!(err && err.isTimeout);
      const errMsg = (err && err.message) ? err.message : String(err);
      const isFastErr = !slotEnabledNow;

      if (slotEnabledNow) {
        stopSlotImmediate(
          ['⚠️', '⚠️', '⚠️'],
          isTimeout ? '⏱️ タイムアウト（履歴確認中...）' : '⚠️ 通信エラー（履歴確認中...）'
        );
      }
      playTone('error', null, isFastErr);
      if (isFastErr) triggerFastModeVibrate('error');

      const card = document.getElementById('recent-card');
      const nameEl = document.getElementById('recent-name');
      const notifEl = document.getElementById('recent-notif');
      if (card) card.className = 'recent-card dup';
      if (nameEl) {
        nameEl.innerText = isTimeout ? '⏱️ 通信タイムアウト' : '⚠️ 通信エラー';
        nameEl.className = 'recent-name red';
      }
      if (notifEl) {
        notifEl.innerText = '最新履歴に記録されたか自動確認中です...\n履歴に名前が無ければ再スキャンしてください。';
      }

      showToast(isTimeout ? '⏱️ 通信タイムアウト：履歴を確認中...' : ('⚠️ ' + errMsg));
      if (typeof showCameraTopError === 'function') {
        showCameraTopError(isTimeout ? '⏱️ タイムアウト：履歴確認中...' : '⚠️ 通信エラー：履歴確認中...', 3400);
      }

      syncAllInputLockStates();
      if (!isAlertLocked) focusScanInput();

      // ② 直後に最新履歴を1回自動取得して「裏で記録済みか」を判定（重複誤爆を防止）
      verifyTimedOutScanInHistory(clean, prevMaxRowNum);
    });
}

function updateRecentCard(res, hasAlertNotif) {
  const card = document.getElementById('recent-card');
  const nameEl = document.getElementById('recent-name');
  const notifEl = document.getElementById('recent-notif');
  const hintEl = document.getElementById('alert-tap-hint');

  nameEl.innerText = res.formattedName || '';
  nameEl.className = 'recent-name' + (res.isFound ? '' : ' red');

  if (res.isDuplicate) {
    card.className = 'recent-card dup';
    notifEl.innerText = '⚠️重複（再来場）';
    hideRecentTeamColorPanel();
    return;
  }

  // 名簿未登録（新規）のときだけ確認枠の外に3色ボタンを表示
  const isUnregistered = (!res.isFound && res.rowNum);
  if (isUnregistered) {
    showRecentTeamColorPanel(res.rowNum, res.formattedName, 'clear');
  } else {
    hideRecentTeamColorPanel();
  }

  if (hasAlertNotif) {
    card.className = 'recent-card unreg alert-flash';
    notifEl.innerText = res.notif;
    hintEl.innerText = '🔒 🚨確認後、枠を0.5秒以上あけて2回タップでロック解除';
    engageAlertLock();
    return;
  }

  if (res.notif) {
    card.className = 'recent-card win';
    notifEl.innerText = res.notif;
  } else {
    card.className = 'recent-card';
    notifEl.innerText = '次回もお待ちしています✨';
  }
}

// =========================================================================
// スロット演出（3リール順番停止＋演出ディレイ＋即停止＋🎯天井フラッシュ＋設定クールダウン）
// =========================================================================
function clearAllSlotTimers() {
  for (let i = 0; i < 3; i++) {
    if (reelIntervals[i]) { clearInterval(reelIntervals[i]); reelIntervals[i] = null; }
    if (stopTimers[i]) { clearTimeout(stopTimers[i]); stopTimers[i] = null; }
  }
  if (slotCooldownTimer) {
    clearTimeout(slotCooldownTimer);
    slotCooldownTimer = null;
  }
}

function buildTargetSymbolsForSlot(slot) {
  if (!slot) return ['7', '🌸', 'BAR'];
  if (slot.isDuplicate) {
    const pool = (slot.penaltyMode === 'skull') ? ['💀'] : ['💀', '💩'];
    const icon = pool[Math.floor(Math.random() * pool.length)];
    return [icon, icon, icon];
  }
  if (slot.won) {
    const tok = normalizeReelToken(slot.symbol || '7');
    return [tok, tok, tok];
  }
  let a = REEL_POOL[Math.floor(Math.random() * REEL_POOL.length)];
  let b = REEL_POOL[Math.floor(Math.random() * REEL_POOL.length)];
  let c = REEL_POOL[Math.floor(Math.random() * REEL_POOL.length)];
  if (a === b && b === c) {
    c = REEL_POOL[(REEL_POOL.indexOf(c) + 1) % REEL_POOL.length];
  }
  return [a, b, c];
}

function getResultSoundDurationMs(type) {
  const style = activeSounds[type] || 'basic';
  if (type === 'fanfare') {
    if (style === 'legacy') return 950;
    if (style === 'funny') return 1100;
    if (style === 'retro') return 1050;
    if (style === 'casino') return 950;
    return 1120;
  }
  if (type === 'win') {
    if (style === 'legacy') return 950;
    if (style === 'funny') return 700;
    if (style === 'retro') return 650;
    if (style === 'casino') return 580;
    return 520;
  }
  if (type === 'buzzer') {
    if (style === 'legacy') return 400;
    if (style === 'retro') return 800;
    if (style === 'casino') return 700;
    return 640;
  }
  if (style === 'legacy') return 350;
  if (style === 'retro') return 310;
  if (style === 'funny') return 240;
  return 200;
}

function startSpinSoundLoop(overrideStyle) {
  stopSpinSoundLoop();
  const style = overrideStyle || activeSounds.spin || 'basic';
  const intervalMs = (style === 'legacy') ? 100 : (style === 'casino' ? 65 : (style === 'funny' ? 115 : 85));
  spinTickStep = 0;
  playTone('spin', style);
  spinSoundTimer = setInterval(() => {
    playTone('spin', style);
  }, intervalMs);
}

function stopSpinSoundLoop() {
  if (spinSoundTimer) {
    clearInterval(spinSoundTimer);
    spinSoundTimer = null;
  }
}

function startSlotSpin() {
  if (isAlertLocked) return;
  clearAllSlotTimers();
  stopSpinSoundLoop();
  clearPityFlash();
  pendingSlotContext = null;
  forceStopRequested = false;
  slotFinalized = false;
  isSpinning = true;

  document.getElementById('slot-msg').innerText = '抽選中...（枠タップで即停止）';
  startSpinSoundLoop();

  for (let i = 0; i < 3; i++) {
    reelIntervals[i] = setInterval(() => {
      const sym = REEL_POOL[Math.floor(Math.random() * REEL_POOL.length)];
      setReelCell(i, sym);
    }, 70);
  }
}

function setupSequentialReelStop(slot, hasAlertNotif) {
  const targetSymbols = buildTargetSymbolsForSlot(slot);
  pendingSlotContext = { slot: slot, hasAlertNotif: hasAlertNotif, targetSymbols: targetSymbols };
  slotFinalized = false;

  if (forceStopRequested) {
    executeImmediateFinish();
    return;
  }

  const delayMs = getConfiguredSlotDelayMs();
  const cooldownMs = getConfiguredSlotCooldownMs();

  stopTimers[0] = setTimeout(() => { stopSingleReel(0); }, delayMs);
  stopTimers[1] = setTimeout(() => { stopSingleReel(1); }, delayMs + 250);
  stopTimers[2] = setTimeout(() => {
    stopSingleReel(2);
    finalizeSlotResult(cooldownMs);
  }, delayMs + 500);
}

function stopSingleReel(idx) {
  if (!isSpinning || !pendingSlotContext || slotFinalized) return;
  if (reelIntervals[idx]) {
    clearInterval(reelIntervals[idx]);
    reelIntervals[idx] = null;
  }
  setReelCell(idx, pendingSlotContext.targetSymbols[idx]);
  playTone('reelStop', activeSounds.ok || 'basic');
}

function executeImmediateFinish() {
  if (!pendingSlotContext || slotFinalized) return;
  clearAllSlotTimers();
  stopSpinSoundLoop();
  for (let i = 0; i < 3; i++) {
    setReelCell(i, pendingSlotContext.targetSymbols[i]);
  }
  playTone('reelStop', activeSounds.ok || 'basic');
  // 即停止タップ時は最大0.45秒（設定値が0.45秒未満なら設定値優先）ですぐ次の受付へ復帰
  finalizeSlotResult(Math.min(450, getConfiguredSlotCooldownMs()));
}

function forceStopSlot() {
  getAudioCtx();
  if (!isSpinning) {
    if (!isAlertLocked) focusScanInput();
    return;
  }
  if (pendingSlotContext) {
    executeImmediateFinish();
  } else {
    forceStopRequested = true;
    document.getElementById('slot-msg').innerText = '結果受信中（受信次第すぐ停止します）...';
  }
  if (!isAlertLocked) focusScanInput();
}

function stopSlotImmediate(icons, msg) {
  clearAllSlotTimers();
  stopSpinSoundLoop();
  clearPityFlash();
  pendingSlotContext = null;
  forceStopRequested = false;
  slotFinalized = true;
  isSpinning = false;
  isSlotInputLocked = false;
  renderAllReels(icons);
  document.getElementById('slot-msg').innerText = msg;
  syncAllInputLockStates();
}

function finalizeSlotResult(cooldownMs) {
  if (slotFinalized) return;
  slotFinalized = true;

  const ctx = pendingSlotContext;
  clearAllSlotTimers();
  stopSpinSoundLoop();
  pendingSlotContext = null;
  forceStopRequested = false;
  isSpinning = false;

  if (!ctx || !ctx.slot) {
    isSlotInputLocked = false;
    syncAllInputLockStates();
    return;
  }
  const slot = ctx.slot;
  const hasAlertNotif = ctx.hasAlertNotif;

  let playedType = 'ok';
  if (slot.isDuplicate) {
    document.getElementById('slot-msg').innerText = '⚠️ 重複スキャンです！';
    playedType = 'buzzer';
    playTone('buzzer');
  } else if (slot.won) {
    document.getElementById('slot-msg').innerText = slot.displayMsg || slot.logText || '🎉 当たり！';
    if (slot.isPity) {
      playedType = 'fanfare';
      playTone('fanfare');
      launchConfetti();
      startPityFlash();
    } else if (slot.isJackpot) {
      playedType = 'fanfare';
      playTone('fanfare');
      launchConfetti();
    } else {
      playedType = 'win';
      playTone('win');
    }
  } else {
    document.getElementById('slot-msg').innerText = 'ご参加ありがとうございます✨';
    playedType = 'ok';
    playTone('ok');
  }

  if (hasAlertNotif) {
    clearTimeout(alertSoundTimer);
    const waitMs = getResultSoundDurationMs(playedType) + 500;
    alertSoundTimer = setTimeout(() => {
      if (isAlertFlashing || isAlertLocked) {
        playTone('alert');
      }
    }, waitMs);
  }

  // 結果表示後の入力ロック解除タイマー（設定値：0.3〜5.0秒 / 即停止時は最大0.45秒）
  const lockWait = (typeof cooldownMs === 'number' && cooldownMs >= 0) ? cooldownMs : getConfiguredSlotCooldownMs();
  isSlotInputLocked = true;
  syncAllInputLockStates();

  slotCooldownTimer = setTimeout(() => {
    slotCooldownTimer = null;
    isSlotInputLocked = false;
    syncAllInputLockStates();
    if (!isAlertLocked) focusScanInput();
  }, lockWait);
}

function toggleMute() {
  isMuted = !isMuted;
  if (isMuted) stopSpinSoundLoop();
  document.getElementById('mute-btn').innerText = isMuted ? '🔇 消音' : '🔊 音ON';
  if (!isAlertLocked) setTimeout(() => focusScanInput(), 30);
}

function applySoundPreset(presetStyle) {
  ['spin', 'ok', 'win', 'fanfare', 'buzzer'].forEach(k => {
    const sel = document.getElementById('snd-' + k);
    if (sel) sel.value = presetStyle;
  });
  const label = (presetStyle === 'legacy') ? '🕰️ 旧バージョンプリセット' : '🎵 ベーシック';
  showToast(label + ' を全項目にセットしました（「設定を保存」で確定）');
}

function previewSoundRow(type) {
  if (isMuted) {
    showToast('🔇 現在「消音」です。メイン画面で「音ON」にしてください');
    return;
  }
  const sel = document.getElementById('snd-' + type);
  const chosenStyle = sel ? sel.value : 'basic';
  clearTimeout(testSpinTimeout);
  stopSpinSoundLoop();

  if (type === 'spin') {
    startSpinSoundLoop(chosenStyle);
    testSpinTimeout = setTimeout(() => { stopSpinSoundLoop(); }, 1000);
  } else if (type === 'ok' && chosenStyle === 'legacy') {
    playTone('reelStop', 'legacy');
    setTimeout(() => { playTone('ok', 'legacy'); }, 160);
  } else {
    playTone(type, chosenStyle);
  }
}

function playTone(type, overrideStyle, useBoost) {
  if (isMuted) return;
  try {
    const ctx = getAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const style = overrideStyle || activeSounds[type] || 'basic';
    const outNode = useBoost ? (getFastBoostDestination(ctx) || ctx.destination) : ctx.destination;

    function beep(freq, start, dur, wave, vol, endGain) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave || 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const v = (vol !== undefined) ? vol : 0.18;
      const eg = (endGain !== undefined) ? endGain : 0.001;
      gain.gain.setValueAtTime(v, start);
      gain.gain.exponentialRampToValueAtTime(eg, start + dur);
      osc.connect(gain);
      gain.connect(outNode);
      osc.start(start);
      osc.stop(start + dur);
    }

    function slide(fStart, fEnd, start, dur, wave, vol) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = wave || 'sine';
      osc.frequency.setValueAtTime(fStart, start);
      osc.frequency.exponentialRampToValueAtTime(Math.max(fEnd, 20), start + dur);
      const v = (vol !== undefined) ? vol : 0.18;
      gain.gain.setValueAtTime(v, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(outNode);
      osc.start(start);
      osc.stop(start + dur);
    }

    function boing(baseFreq, start, dur, vol) {
      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(baseFreq, start);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.45, start + dur);
      lfo.frequency.setValueAtTime(18, start);
      lfoGain.gain.setValueAtTime(baseFreq * 0.28, start);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);
      gain.gain.setValueAtTime(vol || 0.22, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);
      osc.connect(gain);
      gain.connect(outNode);
      lfo.start(start); osc.start(start);
      lfo.stop(start + dur); osc.stop(start + dur);
    }

    // v1.3.5：自動高速打刻モード専用 パターン2（QR読取直後：軽快な2連ビープ「ピピッ」）
    if (type === 'fastRead') {
      beep(1320, now, 0.045, 'triangle', 0.26);
      beep(1760, now + 0.055, 0.06, 'triangle', 0.28);
      return;
    }

    // v1.3.5：自動高速打刻モード専用 パターン3（記録完了：爽やか上昇チャイム「ピロリン♪」）
    if (type === 'fastDone') {
      beep(880, now, 0.06, 'sine', 0.26);
      beep(1175, now + 0.065, 0.065, 'sine', 0.28);
      beep(1568, now + 0.135, 0.15, 'triangle', 0.30);
      return;
    }

    if (type === 'alert') {
      beep(1320, now, 0.09, 'square', 0.16);
      beep(988, now + 0.10, 0.09, 'square', 0.16);
      beep(1320, now + 0.24, 0.09, 'square', 0.16);
      beep(988, now + 0.34, 0.12, 'square', 0.16);
      return;
    }

    if (type === 'reelStop') {
      if (style === 'legacy') beep(300, now, 0.08, 'triangle', 0.30, 0.001);
      else if (style === 'casino') slide(170, 70, now, 0.06, 'triangle', 0.22);
      else if (style === 'retro') beep(740, now, 0.045, 'square', 0.10);
      else if (style === 'funny') slide(280, 180, now, 0.06, 'triangle', 0.15);
      else beep(340, now, 0.06, 'triangle', 0.18);
      return;
    }

    if (type === 'spin') {
      if (style === 'legacy') {
        beep(600, now, 0.04, 'square', 0.05, 0.0001);
      } else if (style === 'funny') {
        const pops = [[260, 560], [340, 720], [220, 480], [390, 820]];
        const p = pops[spinTickStep % pops.length];
        spinTickStep++;
        slide(p[0], p[1], now, 0.08, 'sine', 0.14);
      } else if (style === 'retro') {
        const notes = [523, 659, 784, 1046];
        const f = notes[spinTickStep % notes.length];
        spinTickStep++;
        beep(f, now, 0.04, 'square', 0.08);
      } else if (style === 'casino') {
        const f = (spinTickStep % 2 === 0) ? 1250 : 950;
        spinTickStep++;
        slide(f, 260, now, 0.032, 'sawtooth', 0.09);
      } else {
        const notes = [587, 659, 784, 659];
        const f = notes[spinTickStep % notes.length];
        spinTickStep++;
        beep(f, now, 0.045, 'triangle', 0.11);
      }
      return;
    }

    if (type === 'ok') {
      if (style === 'legacy') {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sine'; osc2.type = 'sine';
        osc1.frequency.setValueAtTime(880, now);
        osc2.frequency.setValueAtTime(1760, now);
        gain.gain.setValueAtTime(0.20, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc1.connect(gain); osc2.connect(gain); gain.connect(outNode);
        osc1.start(now); osc2.start(now);
        osc1.stop(now + 0.35); osc2.stop(now + 0.35);
      } else if (style === 'funny') {
        slide(330, 145, now, 0.13, 'sawtooth', 0.15);
        slide(190, 260, now + 0.12, 0.08, 'triangle', 0.12);
      } else if (style === 'retro') {
        beep(988, now, 0.07, 'square', 0.12);
        beep(1319, now + 0.07, 0.22, 'square', 0.12);
      } else if (style === 'casino') {
        slide(160, 65, now, 0.07, 'triangle', 0.24);
        slide(1700, 400, now, 0.035, 'square', 0.11);
      } else {
        beep(587, now, 0.06, 'sine', 0.15);
        beep(880, now + 0.06, 0.11, 'sine', 0.17);
      }
      return;
    }

    if (type === 'win') {
      if (style === 'legacy') {
        const notes = [
          { freq: 523.25, time: 0.00, dur: 0.15 },
          { freq: 659.25, time: 0.15, dur: 0.15 },
          { freq: 783.99, time: 0.30, dur: 0.15 },
          { freq: 1046.50, time: 0.45, dur: 0.50 }
        ];
        notes.forEach(n => beep(n.freq, now + n.time, n.dur, 'triangle', 0.40, 0.01));
      } else if (style === 'funny') {
        beep(523, now, 0.08, 'sawtooth', 0.13);
        beep(659, now + 0.09, 0.08, 'sawtooth', 0.13);
        beep(784, now + 0.18, 0.16, 'sawtooth', 0.15);
        boing(340, now + 0.34, 0.34, 0.22);
      } else if (style === 'retro') {
        [523, 659, 784, 1046, 784, 1046].forEach((f, idx) => {
          beep(f, now + idx * 0.07, (idx === 5 ? 0.24 : 0.065), 'square', 0.12);
        });
      } else if (style === 'casino') {
        slide(750, 2400, now, 0.16, 'sine', 0.22);
        slide(900, 2600, now + 0.17, 0.18, 'sine', 0.22);
        beep(2093, now + 0.36, 0.18, 'triangle', 0.18);
      } else {
        beep(659, now, 0.10, 'triangle', 0.20);
        beep(784, now + 0.10, 0.10, 'triangle', 0.20);
        beep(1046, now + 0.20, 0.28, 'triangle', 0.22);
      }
      return;
    }

    if (type === 'fanfare') {
      if (style === 'legacy') {
        const notes = [
          { freq: 523.25, time: 0.00, dur: 0.15 },
          { freq: 659.25, time: 0.15, dur: 0.15 },
          { freq: 783.99, time: 0.30, dur: 0.15 },
          { freq: 1046.50, time: 0.45, dur: 0.50 }
        ];
        notes.forEach(n => beep(n.freq, now + n.time, n.dur, 'triangle', 0.40, 0.01));
      } else if (style === 'funny') {
        beep(523, now, 0.08, 'sawtooth', 0.14);
        beep(523, now + 0.09, 0.08, 'sawtooth', 0.14);
        beep(659, now + 0.18, 0.09, 'sawtooth', 0.15);
        beep(784, now + 0.28, 0.18, 'sawtooth', 0.16);
        boing(280, now + 0.46, 0.28, 0.22);
        boing(420, now + 0.72, 0.36, 0.24);
      } else if (style === 'retro') {
        const notes = [
          [523, 0.00, 0.08], [659, 0.08, 0.08], [784, 0.16, 0.08],
          [1046, 0.24, 0.14], [784, 0.39, 0.08], [880, 0.47, 0.08],
          [988, 0.55, 0.08], [1046, 0.63, 0.38]
        ];
        notes.forEach(n => beep(n[0], now + n[1], n[2], 'square', 0.12));
      } else if (style === 'casino') {
        slide(700, 2500, now, 0.16, 'sine', 0.24);
        slide(700, 2600, now + 0.17, 0.18, 'sine', 0.24);
        for (let i = 0; i < 7; i++) {
          const f = (i % 2 === 0) ? 2093 : 2637;
          beep(f, now + 0.38 + i * 0.065, 0.09, 'triangle', 0.18);
        }
      } else {
        beep(523, now, 0.11, 'triangle', 0.22);
        beep(659, now + 0.11, 0.11, 'triangle', 0.22);
        beep(784, now + 0.22, 0.11, 'triangle', 0.22);
        beep(1046, now + 0.33, 0.18, 'triangle', 0.24);
        beep(784, now + 0.52, 0.11, 'triangle', 0.22);
        beep(1046, now + 0.64, 0.45, 'triangle', 0.25);
      }
      return;
    }

    if (type === 'buzzer') {
      if (style === 'legacy') {
        const osc1 = ctx.createOscillator();
        const osc2 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = 'sawtooth'; osc2.type = 'sawtooth';
        osc1.frequency.setValueAtTime(150, now);
        osc2.frequency.setValueAtTime(156, now);
        gain.gain.setValueAtTime(0.30, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.40);
        osc1.connect(gain); osc2.connect(gain); gain.connect(outNode);
        osc1.start(now); osc2.start(now);
        osc1.stop(now + 0.40); osc2.stop(now + 0.40);
      } else if (style === 'funny') {
        const osc = ctx.createOscillator();
        const lfo = ctx.createOscillator();
        const lfoGain = ctx.createGain();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(145, now);
        osc.frequency.exponentialRampToValueAtTime(62, now + 0.58);
        lfo.frequency.setValueAtTime(28, now);
        lfoGain.gain.setValueAtTime(26, now);
        lfo.connect(lfoGain); lfoGain.connect(osc.frequency);
        gain.gain.setValueAtTime(0.24, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
        osc.connect(gain); gain.connect(outNode);
        lfo.start(now); osc.start(now);
        lfo.stop(now + 0.62); osc.stop(now + 0.62);
      } else if (style === 'retro') {
        [440, 415, 392, 349, 293].forEach((f, idx) => {
          beep(f, now + idx * 0.11, (idx === 4 ? 0.35 : 0.10), 'square', 0.13);
        });
      } else if (style === 'casino') {
        slide(620, 980, now, 0.16, 'sawtooth', 0.14);
        slide(980, 620, now + 0.16, 0.16, 'sawtooth', 0.14);
        slide(620, 980, now + 0.32, 0.16, 'sawtooth', 0.14);
        slide(980, 520, now + 0.48, 0.20, 'sawtooth', 0.14);
      } else {
        beep(185, now, 0.20, 'sawtooth', 0.18);
        beep(145, now + 0.22, 0.32, 'sawtooth', 0.18);
      }
      return;
    }

    beep(330, now, 0.10, 'square', 0.12);
    beep(240, now + 0.12, 0.16, 'square', 0.12);
  } catch (e) {}
}

// 紙吹雪演出（対面モード時は相手目線で上から下へ自然に舞い落ちる向きに自動反転）
function launchConfetti() {
  const canvas = document.getElementById('confetti-canvas');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const isFace = (screenRotationMode === 'face');
  const pieces = [];
  const colors = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#facc15'];
  for (let i = 0; i < 90; i++) {
    const speedY = 3 + Math.random() * 5;
    pieces.push({
      x: Math.random() * canvas.width,
      y: isFace ? (canvas.height + 20 + Math.random() * 200) : (-20 - Math.random() * 200),
      w: 8 + Math.random() * 6,
      h: 6 + Math.random() * 6,
      vx: (Math.random() - 0.5) * 4,
      vy: isFace ? -speedY : speedY,
      c: colors[i % colors.length]
    });
  }
  let frames = 0;
  function step() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    pieces.forEach(p => {
      p.x += p.vx; p.y += p.vy;
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x, p.y, p.w, p.h);
    });
    if (++frames < 95) requestAnimationFrame(step);
    else ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  step();
}

// =========================================================================
// ③-B：5分おき自動同期 ＆ 「🔄 一覧更新」ボタン ＆ ③-C 1行差分反映
// =========================================================================
function startPolling() {
  clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (window.isDropdownActive || isSubmittingScan || isSlotInputLocked || isRefreshingCache || isRefreshingList || isUpdatingTeamColor) return;
    if (typeof getGasApiUrl === 'function' && !getGasApiUrl()) return;
    fetchDashboard(false);
  }, AUTO_POLL_INTERVAL_MS);
}

function setListRefreshButtonsUi(loading) {
  ['list-refresh-btn-1', 'list-refresh-btn-2'].forEach(id => {
    const b = document.getElementById(id);
    if (!b) return;
    b.disabled = !!loading;
    b.innerText = loading ? '⏳ 更新中...' : '🔄 一覧更新';
  });
}

function triggerListRefresh() {
  if (typeof getGasApiUrl === 'function' && !getGasApiUrl()) {
    showToast('🔌 先にGAS接続先URLを設定してください');
    if (typeof openGasUrlModal === 'function') openGasUrlModal();
    return;
  }
  if (isAlertLocked) {
    notifyLockedScanAttempt();
    return;
  }
  if (isSubmittingScan || isSlotInputLocked || isSpinning) {
    showToast('⏳ 打刻・スロット演出が終わってから押してください');
    return;
  }
  if (isRefreshingList || isRefreshingCache) return;

  isRefreshingList = true;
  setListRefreshButtonsUi(true);

  callGasApi('getDashboardState', [''])
    .then(function(res) {
      isRefreshingList = false;
      setListRefreshButtonsUi(false);
      if (res && !res.unchanged) {
        applyDashboard(res);
      }
      const activeCount = (state.rows || []).filter(r => r.a !== '取消').length;
      showToast(`✅ 一覧を最新化しました（打刻: ${activeCount}件）`);
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 40);
    })
    .catch(function(err) {
      isRefreshingList = false;
      setListRefreshButtonsUi(false);
      showToast('⚠️ 一覧更新に失敗: ' + ((err && err.message) ? err.message : err));
    });
}

function fetchDashboard(force) {
  if (typeof getGasApiUrl === 'function' && !getGasApiUrl()) return;
  const hashToSend = force ? '' : (state.hash || '');
  callGasApi('getDashboardState', [hashToSend])
    .then(function(res) {
      if (!res || res.unchanged) return;
      if (window.isDropdownActive) return;
      applyDashboard(res);
    })
    .catch(function(err) {
      if (force) {
        showToast('⚠️ データ取得失敗: ' + (err.message || err));
      }
    });
}

// ③-C：打刻レスポンスの追加1行だけを高速反映（全行描き直しゼロ）
function applyDeltaScanRow(res) {
  const added = res.addedRow;
  if (!added) return;

  if (!Array.isArray(state.rows)) state.rows = [];
  const existIdx = state.rows.findIndex(r => Number(r.rowNum) === Number(added.rowNum));
  if (existIdx !== -1) {
    state.rows[existIdx] = added;
  } else {
    state.rows.push(added);
  }

  // 次の自動同期・一覧更新でサーバー側と確実に同期できるようハッシュをクリア
  state.hash = '';
  if (typeof res.pityStreak === 'number') state.pityStreak = res.pityStreak;
  if (res.firstStampDisplay) state.firstStampDisplay = res.firstStampDisplay;
  if (res.ssName) state.ssName = res.ssName;

  const activeCount = (state.rows || []).filter(r => r.a !== '取消').length;
  document.getElementById('count-pill-1').innerText = '打刻: ' + activeCount + '件';
  document.getElementById('count-pill-2').innerText = '打刻: ' + activeCount + '件';
  renderTransferStatusNote(activeCount);
  syncRecentTeamPanelWithRows(state.rows);

  // 裏タブ（list）は描画を省略し、タブ切替時まで保留
  dirtyTables.list = true;

  const isFiltering = (normalizeSearchText(logSearchQuery) !== '');
  const scanTbody = document.getElementById('scan-tbody');
  if (currentPage === 'scan' && !isFiltering && scanTbody && existIdx === -1) {
    // すでにテーブル描画済みなら先頭に1行だけポンと挿し込む（超軽量）
    const hasEmptyMsg = (scanTbody.children.length === 1 && scanTbody.querySelector('td[colspan]'));
    if (hasEmptyMsg) {
      scanTbody.innerHTML = buildLogTableRowHtml(added);
    } else {
      scanTbody.insertAdjacentHTML('afterbegin', buildLogTableRowHtml(added));
    }
    dirtyTables.scan = false;
    updateLogSearchUi(state.rows.length, state.rows.length);
  } else {
    dirtyTables.scan = true;
    renderTables(currentPage);
  }
}

function applyDashboard(data) {
  const winY = window.scrollY;
  const scanWrap = document.getElementById('scan-table-wrap');
  const listWrap = document.getElementById('list-table-wrap');
  const scanScrollTop = scanWrap ? scanWrap.scrollTop : 0;
  const scanScrollLeft = scanWrap ? scanWrap.scrollLeft : 0;
  const listScrollTop = listWrap ? listWrap.scrollTop : 0;
  const listScrollLeft = listWrap ? listWrap.scrollLeft : 0;

  state = data;

  if (data.settings && data.settings.sounds) saveLocalSounds(data.settings.sounds);
  if (data.settings && data.settings.reelStyle) saveLocalReelStyle(data.settings.reelStyle);

  const hlColor = (data.settings && data.settings.highlightColor) ? data.settings.highlightColor : '#fff9b1';
  if (typeof syncActiveAppMeta === 'function') {
    syncActiveAppMeta(data.ssName || '', hlColor);
  }

  const dispName = (typeof getActiveAppDisplayName === 'function' && getActiveAppDisplayName())
    ? getActiveAppDisplayName()
    : (data.ssName || DEFAULT_APP_TITLE);
  updateHeaderTitleUi(dispName);

  // ホスト専用：確認済み背景色とヘッダー色を自動連動
  applyHeaderColor(hlColor);

  // スロットON/OFF表示＆モード表示を反映
  renderSlotPowerState();

  const activeCount = (data.rows || []).filter(r => r.a !== '取消').length;
  document.getElementById('count-pill-1').innerText = '打刻: ' + activeCount + '件';
  document.getElementById('count-pill-2').innerText = '打刻: ' + activeCount + '件';

  updateFGTableHeaders();

  // ③-A：両タブを要再描画にし、今開いているタブだけを描画（裏タブは切替時まで省略）
  dirtyTables.scan = true;
  dirtyTables.list = true;
  renderTables(currentPage);

  renderDestLinks();
  renderCustomLinks();
  renderTransferStatusNote(activeCount);
  syncRecentTeamPanelWithRows(data.rows);

  if (currentPage === 'scan' && scanWrap) {
    scanWrap.scrollTop = scanScrollTop;
    scanWrap.scrollLeft = scanScrollLeft;
  }
  if (currentPage === 'list' && listWrap) {
    listWrap.scrollTop = listScrollTop;
    listWrap.scrollLeft = listScrollLeft;
  }
  window.scrollTo(0, winY);
}

function updateFGTableHeaders() {
  const fLabel = (state.settings && state.settings.fLabel) || '色違';
  const gLabel = (state.settings && state.settings.gLabel) || 'Event';
  ['th-f-1', 'th-f-2', 'th-f-3'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerText = 'F:' + fLabel;
  });
  ['th-g-1', 'th-g-2', 'th-g-3'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.innerText = 'G:' + gLabel;
  });
}

function renderTransferStatusNote(activeCount) {
  const noteEl = document.getElementById('transfer-status-note');
  if (!noteEl) return;

  const reg = state.registeredInfo;
  if (reg && reg.registeredAt) {
    const c = reg.counts || { d: 0, f: 0, g: 0 };
    const unregPart = (typeof c.unreg === 'number' && c.unreg > 0) ? ` / リスト無:${c.unreg}` : '';
    noteEl.className = 'transfer-status-note is-done';
    noteEl.innerText = `✅ 登録済み（${reg.registeredAt}）｜日時: ${reg.eventDateTime || ''}｜参加:${c.d} / 表彰:${c.f} / イベント:${c.g}${unregPart}`;
    noteEl.style.display = 'block';
    return;
  }

  if (activeCount > 0 && state.firstStampDisplay) {
    noteEl.className = 'transfer-status-note';
    noteEl.innerText = `📅 登録予定日時（1人目打刻）：${state.firstStampDisplay} ｜ 備考：${state.ssName || ''}`;
    noteEl.style.display = 'block';
    return;
  }

  noteEl.style.display = 'none';
}

function getStatusOptionsHtml(currentVal) {
  const f = (state.settings && state.settings.fLabel) || '色違';
  const g = (state.settings && state.settings.gLabel) || 'Event';
  const opts = ['', f, g, f + '/' + g, '取消'];
  return opts.map(v => {
    const label = v === '' ? '--選択--' : v;
    const sel = (v === currentVal) ? ' selected' : '';
    return `<option value="${escapeHtml(v)}"${sel}>${escapeHtml(label)}</option>`;
  }).join('');
}

// E列表示ヘルパー（URLならタップ可能な「Linkを開く」、通常文字はそのまま表示）
function formatColECellHtml(rawE, truncatePlain) {
  const str = String(rawE || '').trim();
  if (/^https?:\/\//i.test(str)) {
    const safeHref = escapeHtml(str);
    return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer" style="color:#2563eb; font-weight:800; text-decoration:underline;">Linkを開く</a>`;
  }
  const disp = (truncatePlain && str.length > 28) ? (str.substring(0, 28) + '…') : str;
  return escapeHtml(disp);
}

// 1行分のHTML生成（① A列カラー適用・③-C 先頭1行挿し込みと共通利用）
function buildLogTableRowHtml(r) {
  const trCls = (r.a === '取消') ? ' class="row-canceled"' : '';
  const dCls = r.isRed ? ' class="td-red"' : '';
  const dBgStyle = (r.bgColor && r.a !== '取消') ? ` style="background:${escapeHtml(r.bgColor)};"` : '';
  // v1.3.4：当選者シートのヒット項目がある行だけ B列（未⇒確）を表示（純粋な🚨リスト無のみは空欄）
  const hasWinnerNotif = hasWinnerNotifText(r.c);
  const nCls = 'td-notif' + ((r.c.indexOf('🚨') !== -1 || r.c.indexOf('⚠️') !== -1) ? ' alert' : '');
  const stColorCls = getStatusColorClass(r.a, false);
  const stSelClass = 'st-sel' + (stColorCls ? (' ' + stColorCls) : '');
  const stSelect = `<select class="${stSelClass}" onfocus="window.isDropdownActive=true;" onblur="window.isDropdownActive=false; setTimeout(()=>{ if(!window.isDropdownActive && !isAlertLocked) focusScanInput(); }, 350);" onchange="window.isDropdownActive=false; onChangeStatus(${r.rowNum}, this.value, this)">${getStatusOptionsHtml(r.a)}</select>`;

  // 「確」ボタンはチームカラーとの誤認防止のため緑（.done-btn.ok）で固定
  let doneHtml = '';
  if (hasWinnerNotif) {
    const isConfirmed = (r.b === '確');
    doneHtml = `<button type="button" class="done-btn${isConfirmed ? ' ok' : ''}" onclick="onToggleDone(${r.rowNum})">${escapeHtml(r.b || '未')}</button>`;
  }

  return `<tr${trCls}>
    <td>${stSelect}</td>
    <td style="text-align:center;">${doneHtml}</td>
    <td class="${nCls}">${escapeHtml(r.c)}</td>
    <td${dCls}${dBgStyle}>${escapeHtml(r.d)}</td>
    <td class="td-stamping" title="${escapeHtml(r.e)}">${formatColECellHtml(r.e, true)}</td>
    <td class="td-center">${escapeHtml(r.f)}</td>
    <td class="td-center">${escapeHtml(r.g)}</td>
    <td class="td-center">${escapeHtml(r.h)}</td>
  </tr>`;
}

// ③-A：開いているタブの表だけを描画（一覧は全件表示のまま）
function renderTables(targetPage) {
  const page = targetPage || currentPage;
  const revRows = (state.rows || []).slice().reverse();
  const normQuery = normalizeSearchText(logSearchQuery);
  const normTokens = normQuery ? normQuery.split(/\s+/).filter(Boolean) : [];
  const filteredRows = normTokens.length > 0
    ? revRows.filter(r => matchesLogSearch(r, normTokens))
    : revRows;

  updateLogSearchUi(filteredRows.length, revRows.length);

  let rowsHtml = '';
  if (normTokens.length > 0 && filteredRows.length === 0) {
    rowsHtml = `<tr><td colspan="8" style="text-align:center; padding:16px; color:#64748b; font-weight:800; white-space:normal;">「${escapeHtml(logSearchQuery.trim())}」に一致する当日ログはありません</td></tr>`;
  } else {
    const parts = [];
    for (let i = 0; i < filteredRows.length; i++) {
      parts.push(buildLogTableRowHtml(filteredRows[i]));
    }
    rowsHtml = parts.join('');
  }

  if (page === 'scan') {
    const scanTbody = document.getElementById('scan-tbody');
    if (scanTbody) scanTbody.innerHTML = rowsHtml;
    dirtyTables.scan = false;
  } else {
    const listTbody = document.getElementById('list-tbody');
    if (listTbody) listTbody.innerHTML = rowsHtml;
    dirtyTables.list = false;
  }
}

function renderDestLinks() {
  const u = state.destUrls || {};
  const setHref = (id, url) => {
    const a = document.getElementById(id);
    if (!a) return;
    if (url) { a.href = url; a.style.opacity = '1'; a.onclick = null; }
    else { a.href = '#'; a.style.opacity = '0.5'; a.onclick = () => { alert('登録先シートIDが未設定です。'); return false; }; }
  };
  setHref('link-dest-d', u.d);
  setHref('link-dest-f', u.f);
  setHref('link-dest-g', u.g);
}

function renderCustomLinks() {
  const area = document.getElementById('custom-links-area');
  const row = document.getElementById('custom-links-row');
  const links = (state.settings && state.settings.customLinks) ? state.settings.customLinks : [];
  const active = links.filter(l => l && l.url && l.url.trim() !== '');
  if (active.length === 0) {
    area.style.display = 'none';
    return;
  }
  area.style.display = 'block';
  row.style.gridTemplateColumns = `repeat(${active.length}, 1fr)`;
  row.innerHTML = active.map((l, idx) => {
    const title = l.name || ('リンク' + (idx + 1));
    return `<a class="custom-link-btn" href="${escapeHtml(l.url)}" target="_blank" rel="noopener">${escapeHtml(title)}</a>`;
  }).join('');
}

function onChangeStatus(rowNum, val, selectEl) {
  if (selectEl) {
    const cls = getStatusColorClass(val, false);
    selectEl.className = 'st-sel' + (cls ? (' ' + cls) : '');
  }
  showBusy('⏳ ステータス更新中...');
  callGasApi('updateRowStatus', [rowNum, val])
    .then(function(dash) {
      hideBusy();
      applyDashboard(dash);
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
    })
    .catch(function(err) {
      hideBusy();
      alert(err.message || err);
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
    });
}

function onToggleDone(rowNum) {
  showBusy('⏳ 確認フラグ更新中...');
  callGasApi('toggleRowDone', [rowNum])
    .then(function(dash) {
      hideBusy();
      applyDashboard(dash);
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
    })
    .catch(function(err) {
      hideBusy();
      alert(err.message || err);
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
    });
}

function copyColumnData(col) {
  let list = [];
  if (col === 'D') list = (state.rows || []).filter(r => r.a !== '取消' && r.d).map(r => r.d).reverse();
  else if (col === 'E') list = (state.rows || []).filter(r => r.e).map(r => r.e).reverse();

  if (list.length === 0) {
    showToast(col + '列にコピー対象のデータがありません');
    return;
  }
  const text = list.join('\n');
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      showToast('✅ ' + col + '列（' + list.length + '件）をコピーしました');
    }).catch(() => fallbackCopyCol(text, col, list.length));
  } else {
    fallbackCopyCol(text, col, list.length);
  }
}

function fallbackCopyCol(text, col, len) {
  const ta = document.createElement('textarea');
  ta.value = text; document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); } catch (e) {}
  document.body.removeChild(ta);
  showToast('✅ ' + col + '列（' + len + '件）をコピーしました');
}

// =========================================================================
// モーダル1：全列参照 ＆ モーダル1-B：スロット履歴参照（閲覧専用） ＆ モーダル2：設定
// =========================================================================
function openFullLogModal() {
  const rev = (state.rows || []).slice().reverse();
  document.getElementById('full-tbody').innerHTML = rev.map(r => {
    const dBgStyle = (r.bgColor && r.a !== '取消') ? ` style="background:${escapeHtml(r.bgColor)};"` : '';
    const stTxtCls = getStatusColorClass(r.a, true);
    const colBDisp = hasWinnerNotifText(r.c) ? r.b : '';
    return `<tr>
      <td>${r.rowNum}</td><td class="${stTxtCls}">${escapeHtml(r.a)}</td><td>${escapeHtml(colBDisp)}</td>
      <td class="td-notif${(r.c.indexOf('🚨') !== -1 || r.c.indexOf('⚠️') !== -1) ? ' alert' : ''}">${escapeHtml(r.c)}</td>
      <td class="${r.isRed ? 'td-red' : ''}"${dBgStyle}>${escapeHtml(r.d)}</td>
      <td title="${escapeHtml(r.e)}">${formatColECellHtml(r.e, false)}</td>
      <td class="td-center">${escapeHtml(r.f)}</td>
      <td class="td-center">${escapeHtml(r.g)}</td>
      <td class="td-center">${escapeHtml(r.h)}</td>
    </tr>`;
  }).join('');
  openModal('modal-full');
}

function openSlotHistoryModal() {
  slotHistorySortMode = 'wins'; // 初期表示は回数順
  updateSlotHistorySortButtons();
  document.getElementById('slot-hist-summary').innerText = '⏳ スロット履歴を読み込み中...';
  document.getElementById('slot-hist-limit-note').innerText = '';
  document.getElementById('slot-hist-tbody').innerHTML =
    '<tr><td colspan="3" style="text-align:center; padding:18px; color:#64748b; font-weight:bold;">⏳ 読み込み中...</td></tr>';
  openModal('modal-slot-history');

  callGasApi('getSlotHistory', [])
    .then(function(data) {
      lastSlotHistoryData = data || { items: [], fairLimit: 0, slotMode: 'normal' };
      renderSlotHistoryModal();
    })
    .catch(function(err) {
      const msg = String((err && err.message) ? err.message : err);
      document.getElementById('slot-hist-summary').innerText = '⚠️ 履歴を取得できませんでした';
      document.getElementById('slot-hist-limit-note').innerText = '';
      if (msg.indexOf('未対応のアクション') !== -1) {
        document.getElementById('slot-hist-tbody').innerHTML =
          '<tr><td colspan="3" style="white-space:normal; padding:16px; color:#dc2626; font-weight:bold; line-height:1.5;">この接続先のGASが旧バージョンのため、スロット履歴取得に未対応です。<br>GAS側の「Code.gs」を最新版へ更新し、新バージョンでデプロイしてください。</td></tr>';
      } else {
        document.getElementById('slot-hist-tbody').innerHTML =
          `<tr><td colspan="3" style="white-space:normal; padding:16px; color:#dc2626; font-weight:bold;">エラー: ${escapeHtml(msg)}</td></tr>`;
      }
    });
}

function updateSlotHistorySortButtons() {
  const map = {
    wins: 'hist-sort-wins',
    recent: 'hist-sort-recent',
    order: 'hist-sort-order'
  };
  Object.keys(map).forEach(k => {
    const btn = document.getElementById(map[k]);
    if (btn) btn.className = 'hist-sort-btn' + (slotHistorySortMode === k ? ' active' : '');
  });
}

function setSlotHistorySort(mode) {
  if (mode !== 'wins' && mode !== 'recent' && mode !== 'order') return;
  slotHistorySortMode = mode;
  updateSlotHistorySortButtons();
  if (lastSlotHistoryData) {
    renderSlotHistoryModal();
  }
}

function renderSlotHistoryModal() {
  const data = lastSlotHistoryData || { items: [], fairLimit: 0, slotMode: 'normal' };
  const items = Array.isArray(data.items) ? data.items.slice() : [];
  const limit = Number(data.fairLimit) || 0;

  const totalCount = items.length;
  const reachedCount = (limit > 0) ? items.filter(it => (Number(it.wins) || 0) >= limit).length : 0;

  const summaryEl = document.getElementById('slot-hist-summary');
  const noteEl = document.getElementById('slot-hist-limit-note');
  if (limit > 0) {
    summaryEl.innerText = `計 ${totalCount}名（うち上限到達 ${reachedCount}名）`;
    noteEl.innerText = `現在の上限設定: ${limit}回まで`;
  } else {
    summaryEl.innerText = `計 ${totalCount}名`;
    noteEl.innerText = '現在の上限設定: 上限なし';
  }

  if (items.length === 0) {
    document.getElementById('slot-hist-tbody').innerHTML =
      '<tr><td colspan="3" style="text-align:center; padding:20px; color:#64748b; font-weight:bold;">まだスロット履歴がありません</td></tr>';
    return;
  }

  if (slotHistorySortMode === 'wins') {
    items.sort((a, b) => {
      const diff = (Number(b.wins) || 0) - (Number(a.wins) || 0);
      if (diff !== 0) return diff;
      const cmpTime = String(b.lastAt || '').localeCompare(String(a.lastAt || ''));
      if (cmpTime !== 0) return cmpTime;
      return (Number(b.order) || 0) - (Number(a.order) || 0);
    });
  } else if (slotHistorySortMode === 'recent') {
    items.sort((a, b) => {
      const cmpTime = String(b.lastAt || '').localeCompare(String(a.lastAt || ''));
      if (cmpTime !== 0) return cmpTime;
      return (Number(b.order) || 0) - (Number(a.order) || 0);
    });
  } else {
    items.sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));
  }

  document.getElementById('slot-hist-tbody').innerHTML = items.map(it => {
    const wins = Number(it.wins) || 0;
    const isReached = (limit > 0 && wins >= limit);
    const trCls = isReached ? ' class="hist-row-reached"' : '';
    const winCls = 'hist-wins-cell' + (isReached ? ' hist-wins-reached' : '');
    const winDisp = isReached ? `${wins}回 (上限)` : `${wins}回`;
    return `<tr${trCls}>
      <td style="font-weight:800;">${escapeHtml(it.name)}</td>
      <td class="${winCls}">${escapeHtml(winDisp)}</td>
      <td class="hist-time-cell" style="font-size:0.76rem; color:#475569;">${escapeHtml(it.lastAt)}</td>
    </tr>`;
  }).join('');
}

function syncColorInputs(from) {
  const picker = document.getElementById('set-hl-picker');
  const hex = document.getElementById('set-hl-hex');
  const preview = document.getElementById('set-hl-preview');
  let activeHex = picker.value;
  if (from === 'picker') {
    hex.value = picker.value.toLowerCase();
    activeHex = picker.value;
  } else {
    let v = String(hex.value || '').trim();
    if (/^[0-9a-fA-F]{6}$/.test(v)) v = '#' + v;
    if (/^#[0-9a-fA-F]{6}$/.test(v)) {
      picker.value = v.toLowerCase();
      activeHex = v.toLowerCase();
    }
  }
  preview.style.background = activeHex;
  preview.style.color = isLightHexColor(activeHex) ? '#0f172a' : '#ffffff';
}

function openSettingsModal() {
  const s = state.settings;
  if (!s) {
    showToast('⏳ データを読み込み中です。GAS接続を確認してください');
    return;
  }

  const hl = s.highlightColor || '#fff9b1';
  document.getElementById('set-hl-picker').value = hl;
  document.getElementById('set-hl-hex').value = hl;
  const preview = document.getElementById('set-hl-preview');
  preview.style.background = hl;
  preview.style.color = isLightHexColor(hl) ? '#0f172a' : '#ffffff';

  document.getElementById('set-slotEnabled').value = (s.slotEnabled === false) ? 'false' : 'true';
  document.getElementById('set-reelStyle').value = s.reelStyle || activeReelStyle || 'legacy';

  const snd = s.sounds ? Object.assign({}, DEFAULT_SOUNDS, s.sounds) : activeSounds;
  document.getElementById('snd-spin').value = snd.spin || 'basic';
  document.getElementById('snd-ok').value = snd.ok || 'basic';
  document.getElementById('snd-win').value = snd.win || 'basic';
  document.getElementById('snd-fanfare').value = snd.fanfare || 'basic';
  document.getElementById('snd-buzzer').value = snd.buzzer || 'basic';

  document.getElementById('set-slotMode').value = s.slotMode;
  document.getElementById('p-n-seven').value = s.normalProb.seven;
  document.getElementById('p-n-sakura').value = s.normalProb.sakura;
  document.getElementById('p-n-bar').value = s.normalProb.bar;
  document.getElementById('p-n-bell').value = s.normalProb.bell;
  document.getElementById('p-n-grape').value = s.normalProb.grape;
  document.getElementById('p-n-cherry').value = s.normalProb.cherry;
  document.getElementById('p-f-seven').value = s.fairProb.seven;
  document.getElementById('p-f-sakura').value = s.fairProb.sakura;
  document.getElementById('p-f-bar').value = s.fairProb.bar;
  document.getElementById('p-f-bell').value = s.fairProb.bell;
  document.getElementById('p-f-grape').value = s.fairProb.grape;
  document.getElementById('p-f-cherry').value = s.fairProb.cherry;
  document.getElementById('set-pityCount').value = (typeof s.pityCount === 'number') ? s.pityCount : 0;
  document.getElementById('set-fairLimit').value = String(s.fairLimit);
  document.getElementById('set-jackpotTarget').value = s.jackpotTarget;
  document.getElementById('set-penaltyMode').value = s.penaltyMode;

  // 時間・スピード設定（秒単位）
  const delaySec = Math.round((getConfiguredSlotDelayMs() / 1000) * 10) / 10;
  const cooldownSec = Math.round((getConfiguredSlotCooldownMs() / 1000) * 10) / 10;
  document.getElementById('set-slotDelaySec').value = delaySec;
  document.getElementById('set-slotCooldownSec').value = cooldownSec;

  document.getElementById('set-fLabel').value = s.fLabel;
  document.getElementById('set-gLabel').value = s.gLabel;

  for (let i = 1; i <= 4; i++) {
    const lk = (s.customLinks && s.customLinks[i - 1]) ? s.customLinks[i - 1] : { name: '', url: '' };
    document.getElementById('cl-name-' + i).value = lk.name || '';
    document.getElementById('cl-url-' + i).value = lk.url || '';
  }

  renderSettingsVersionFoot();
  openModal('modal-settings');
}

function saveSettingsFromModal() {
  const soundsPayload = {
    spin: document.getElementById('snd-spin').value,
    ok: document.getElementById('snd-ok').value,
    win: document.getElementById('snd-win').value,
    fanfare: document.getElementById('snd-fanfare').value,
    buzzer: document.getElementById('snd-buzzer').value
  };
  saveLocalSounds(soundsPayload);

  const chosenReelStyle = document.getElementById('set-reelStyle').value === 'modern' ? 'modern' : 'legacy';
  saveLocalReelStyle(chosenReelStyle);

  const customLinks = [];
  for (let i = 1; i <= 4; i++) {
    customLinks.push({
      slot: i,
      name: document.getElementById('cl-name-' + i).value,
      url: document.getElementById('cl-url-' + i).value
    });
  }

  let hlHex = String(document.getElementById('set-hl-hex').value || '').trim();
  if (!/^#?[0-9a-fA-F]{6}$/.test(hlHex)) {
    hlHex = document.getElementById('set-hl-picker').value || '#fff9b1';
  }
  if (hlHex.charAt(0) !== '#') hlHex = '#' + hlHex;

  // 時間・スピード設定 ＆ 天井人数（下限〜上限ガード適用）
  const clampedPityCount = Math.round(clampSettingNumber(document.getElementById('set-pityCount').value, 0, 100, 0));
  const clampedDelaySec = clampSettingNumber(document.getElementById('set-slotDelaySec').value, 0, 5, 0);
  const clampedCooldownSec = clampSettingNumber(document.getElementById('set-slotCooldownSec').value, 0.3, 5, 1.0);
  const keepPauseSec = (state.settings && typeof state.settings.pauseSeconds === 'number') ? state.settings.pauseSeconds : 15;

  const payload = {
    highlightColor: hlHex.toLowerCase(),
    slotEnabled: document.getElementById('set-slotEnabled').value !== 'false',
    reelStyle: chosenReelStyle,
    slotMode: document.getElementById('set-slotMode').value,
    normalProb: {
      seven: document.getElementById('p-n-seven').value,
      sakura: document.getElementById('p-n-sakura').value,
      bar: document.getElementById('p-n-bar').value,
      bell: document.getElementById('p-n-bell').value,
      grape: document.getElementById('p-n-grape').value,
      cherry: document.getElementById('p-n-cherry').value
    },
    fairProb: {
      seven: document.getElementById('p-f-seven').value,
      sakura: document.getElementById('p-f-sakura').value,
      bar: document.getElementById('p-f-bar').value,
      bell: document.getElementById('p-f-bell').value,
      grape: document.getElementById('p-f-grape').value,
      cherry: document.getElementById('p-f-cherry').value
    },
    pityCount: clampedPityCount,
    fairLimit: document.getElementById('set-fairLimit').value,
    jackpotTarget: document.getElementById('set-jackpotTarget').value,
    penaltyMode: document.getElementById('set-penaltyMode').value,
    slotDelayMs: Math.round(clampedDelaySec * 1000),
    slotCooldownMs: Math.round(clampedCooldownSec * 1000),
    pauseSeconds: keepPauseSec,
    fLabel: document.getElementById('set-fLabel').value,
    gLabel: document.getElementById('set-gLabel').value,
    customLinks: customLinks,
    sounds: soundsPayload
  };

  closeModal('modal-settings');
  showBusy('⏳ 設定を保存中です...');
  callGasApi('saveSettings', [payload])
    .then(function(dash) {
      hideBusy();
      applyDashboard(dash);
      showToast('✅ 設定を保存しました');
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
    })
    .catch(function(err) {
      hideBusy();
      alert(err.message || err);
      if (!isAlertLocked) setTimeout(() => focusScanInput(), 50);
    });
}

function confirmResetSlotHistory() {
  if (!confirm('スロット履歴（満遍なく当選のカウント）と天井カウントをすべてリセットしますか？')) return;
  showBusy('⏳ リセット中...');
  callGasApi('resetSlotHistory', [])
    .then(function(res) { hideBusy(); showToast('✅ ' + res.message); })
    .catch(function(err) { hideBusy(); alert(err.message || err); });
}

// =========================================================================
// 締め作業 ①〜⑥ ＆ 最新順タブ手動再同期
// =========================================================================
function runPreBackup() {
  if (!confirm('① ログを修正する前の生データを「修正前BK」としてGoogleドライブへ保存しますか？')) return;
  showBusy('💾 修正前BKを保存中です...');
  callGasApi('savePreBackup', [])
    .then(function(res) { hideBusy(); alert('✅ ' + res.message); })
    .catch(function(err) { hideBusy(); alert('BK保存エラー: ' + (err.message || err)); });
}

function openLogEditModal() {
  const rev = (state.rows || []).slice().reverse();
  const wrap = document.getElementById('log-edit-list');
  if (rev.length === 0) {
    wrap.innerHTML = '<div style="text-align:center; color:#64748b; padding:20px;">打刻データがありません</div>';
  } else {
    wrap.innerHTML = rev.map(r => {
      const isCanceled = (r.a === '取消');
      const isUnregActive = (!isCanceled && !!r.isRed);
      const teamKey = getTeamKeyFromBg(r.bgColor);
      const hasColor = (!isCanceled && !!r.bgColor);
      const cardCls = 'edit-log-card' + (isUnregActive ? ' is-unreg' : '');
      const cardBgStyle = hasColor ? ` style="background:${escapeHtml(r.bgColor)};"` : '';
      const missingBadgeHtml = (isUnregActive && !hasColor)
        ? '<span class="edit-color-missing-badge">⚠️色未選択</span>'
        : '';

      // チーム色ボタンは未登録行のみ表示（登録済み行には非表示／万が一色が付いている場合のみ解除可能に表示）
      const showTeamButtons = !isCanceled && (r.isRed || !!r.bgColor);
      const teamRowHtml = !showTeamButtons ? '' : `
        <div class="edit-team-row">
          <span class="edit-team-label">🎨 チーム色：</span>
          <button type="button" class="edit-team-btn team-blue${teamKey === 'blue' ? ' is-selected' : ''}" onclick="setEditRowTeamColor(${r.rowNum}, 'blue')">🟦 青</button>
          <button type="button" class="edit-team-btn team-red${teamKey === 'red' ? ' is-selected' : ''}" onclick="setEditRowTeamColor(${r.rowNum}, 'red')">🟥 赤</button>
          <button type="button" class="edit-team-btn team-yellow${teamKey === 'yellow' ? ' is-selected' : ''}" onclick="setEditRowTeamColor(${r.rowNum}, 'yellow')">🟨 黄</button>
          <button type="button" class="edit-team-btn team-clear" onclick="setEditRowTeamColor(${r.rowNum}, 'clear')">⬜ 解除</button>
        </div>`;

      return `
      <div class="${cardCls}"${cardBgStyle}>
        <div class="edit-card-head">
          <div class="edit-card-title">行${r.rowNum}：<span class="${r.isRed ? 'td-red' : ''}">${escapeHtml(r.d)}</span></div>
          ${missingBadgeHtml}
        </div>
        <div style="display:flex; gap:5px;">
          <input type="text" id="edit-e-${r.rowNum}" value="${escapeHtml(r.e)}" style="flex:1; padding:6px; font-size:0.82rem; border:1px solid #94a3b8; border-radius:6px; background:#ffffff;">
          <button type="button" class="mini-btn" onclick="saveEditedRow(${r.rowNum})">修正</button>
          <button type="button" class="mini-btn" style="background:#fee2e2; color:#dc2626; border-color:#fca5a5;" onclick="removeLogRow(${r.rowNum})">削除</button>
        </div>
        ${teamRowHtml}
      </div>`;
    }).join('');
  }
  openModal('modal-log-edit');
}

function saveEditedRow(rowNum) {
  const val = document.getElementById('edit-e-' + rowNum).value;
  showBusy('⏳ 再照合・更新中です...');
  callGasApi('updateLogEntry', [rowNum, val])
    .then(function(dash) {
      hideBusy();
      applyDashboard(dash);
      openLogEditModal();
      showToast('✅ 行' + rowNum + 'を修正・再照合しました');
    })
    .catch(function(err) { hideBusy(); alert(err.message || err); });
}

function removeLogRow(rowNum) {
  if (!confirm('行' + rowNum + 'を完全に削除しますか？')) return;
  showBusy('⏳ 削除中です...');
  callGasApi('deleteLogRow', [rowNum])
    .then(function(dash) {
      hideBusy();
      applyDashboard(dash);
      openLogEditModal();
      showToast('🗑️ 行' + rowNum + 'を削除しました');
    })
    .catch(function(err) { hideBusy(); alert(err.message || err); });
}

function runTransferAndPostBackup() {
  const rows = state.rows || [];
  const fKey = (state.settings && state.settings.fLabel) || '色違';
  const gKey = (state.settings && state.settings.gLabel) || 'Event';

  const validRows = rows.filter(r => r.a !== '取消' && (r.d || r.e));
  if (validRows.length === 0) {
    showToast('⚠️ 登録対象の打刻データがありません');
    return;
  }

  const cntD = validRows.length;
  const cntColored = validRows.filter(r => !!r.bgColor).length;
  const cntUnreg = validRows.filter(r => !!r.isRed).length;
  const cntF = validRows.filter(r => r.f === '⭕️' || (fKey && String(r.a || '').indexOf(fKey) !== -1)).length;
  const cntG = validRows.filter(r => r.g === '⭕️' || (gKey && String(r.a || '').indexOf(gKey) !== -1)).length;
  const dtDisp = state.firstStampDisplay || '現在時刻（分止め）';
  const remarkDisp = state.ssName || '（シート名自動取得）';
  const colorNote = cntColored > 0 ? `（うちチーム色付：${cntColored}件）` : '';
  const unregNote = cntUnreg > 0 ? `\n・🚨リスト無タブ転記予定：${cntUnreg}件` : '';

  const confirmMsg =
    '③ 以下の内容で各シート（fixAllExistingData ＆ 最新順タブ）へ登録し、\n' +
    'Googleドライブへ「修正後BK」を保存しますか？\n\n' +
    '📅 記録日時：' + dtDisp + '\n' +
    '📝 備考（F列）：' + remarkDisp + '\n' +
    '・参加回数：' + cntD + '件' + colorNote + '\n' +
    '・表彰回数（' + fKey + '）：' + cntF + '件\n' +
    '・イベント（' + gKey + '）：' + cntG + '件' +
    unregNote;

  if (!confirm(confirmMsg)) return;

  executeTransferRequest(false);
}

function executeTransferRequest(forceFlag) {
  showBusy('📂 fixAllExistingData 登録 ＆ 最新順タブ更新 ＆ 修正後BK保存中...');
  callGasApi('executeTransferAndPostBackup', [!!forceFlag])
    .then(function(res) {
      hideBusy();
      if (res && res.alreadyRegistered) {
        const retryForce = confirm(
          '⚠️ ' + res.message + '\n\n' +
          'それでも強制的に再登録しますか？\n（※通常は「キャンセル」を押してください）'
        );
        if (retryForce) {
          executeTransferRequest(true);
        }
        return;
      }
      if (res && res.dashboard) {
        applyDashboard(res.dashboard);
      }
      alert('✅ ' + (res ? res.message : '登録が完了しました'));
    })
    .catch(function(err) {
      hideBusy();
      alert('登録・BKエラー: ' + (err.message || err));
    });
}

function runSyncLatestViewSheets() {
  if (typeof getGasApiUrl === 'function' && !getGasApiUrl()) {
    showToast('🔌 先にGAS接続先URLを設定してください');
    if (typeof openGasUrlModal === 'function') openGasUrlModal();
    return;
  }
  const ok = confirm(
    '参加回数・表彰回数・イベントの3シートすべてで、\n' +
    '原本（fixAllExistingData）から「最新順」タブを再同期しますか？\n\n' +
    '※原本を手修正したあとや、初回に過去分をまとめて反映したいときに使用します。'
  );
  if (!ok) return;

  const btn = document.getElementById('sync-latest-btn');
  if (btn) btn.disabled = true;
  showBusy('🔄 3シートの「最新順」タブを再同期中です...');

  callGasApi('syncLatestViewSheets', [])
    .then(function(res) {
      hideBusy();
      if (btn) btn.disabled = false;
      alert('✅ ' + (res && res.message ? res.message : '最新順タブを再同期しました'));
    })
    .catch(function(err) {
      hideBusy();
      if (btn) btn.disabled = false;
      const msg = String((err && err.message) ? err.message : err);
      if (msg.indexOf('未対応のアクション') !== -1) {
        alert('接続先のGASが旧バージョンのため、「最新順」タブの再同期に未対応です。\nGAS側の「Code.gs」を更新し、新バージョンでデプロイしてください。');
      } else {
        alert('再同期エラー: ' + msg);
      }
    });
}

function colNumToLetter(n) {
  let s = '';
  while (n > 0) {
    let rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// =========================================================================
// ⑤ 当選者管理シート（v1.3.4：色付き空セルも（済）として表示・残件数カウント・誤削除ガード）
// =========================================================================
function openWinnerModal() {
  openModal('modal-winner');
  document.getElementById('winner-stats-badge').innerText = '⏳ 読み込み中...';
  document.getElementById('winner-jump-bar').innerHTML = '';
  document.getElementById('winner-editor-body').innerHTML = '<div style="padding:20px; text-align:center; font-weight:bold;">⏳ 当選者シート全体を読み込んでいます...</div>';
  callGasApi('getWinnerSheetForEditor', [])
    .then(function(data) {
      lastWinnerData = data;
      renderWinnerEditor(data);
    })
    .catch(function(err) {
      document.getElementById('winner-stats-badge').innerText = '⚠️ エラー';
      document.getElementById('winner-editor-body').innerText = 'エラー: ' + (err.message || err);
    });
}

function toggleWinnerViewMode() {
  winnerViewMode = (winnerViewMode === 'table') ? 'card' : 'table';
  document.getElementById('winner-view-toggle').innerText =
    (winnerViewMode === 'table') ? '🗂️ カード表示に切替' : '📊 表形式に戻す';
  if (lastWinnerData) renderWinnerEditor(lastWinnerData);
}

function jumpToWinnerCol(colNum) {
  const el = document.getElementById('w-col-anchor-' + colNum);
  if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' });
}

function renderWinnerEditor(data) {
  if (data && data.ssUrl) document.getElementById('winner-ss-direct').href = data.ssUrl;
  const body = document.getElementById('winner-editor-body');
  const jumpBar = document.getElementById('winner-jump-bar');
  const statsEl = document.getElementById('winner-stats-badge');
  const rawCols = (data && data.columns) ? data.columns : [];

  const activeCols = rawCols.filter(c => {
    const hasCustomHeader = c.header && !/^列\d+$/.test(c.header);
    return hasCustomHeader || (c.items && c.items.length > 0);
  });

  if (activeCols.length === 0) {
    statsEl.innerText = '全 0列';
    jumpBar.innerHTML = '';
    body.innerHTML = '<div style="padding:20px; text-align:center; color:#64748b;">表示できるデータがありません。</div>';
    return;
  }

  winnerCellStore = {};
  winnerColHeaderStore = {};
  const rowSet = new Set();
  let remainingTotal = 0;
  let clearedTotal = 0;
  const colMaxRow = {};
  const colRemainingCount = {};

  activeCols.forEach(col => {
    winnerColHeaderStore[col.col] = col.header;
    let maxR = 1;
    let remCnt = 0;
    (col.items || []).forEach(it => {
      const key = it.row + '_' + it.col;
      winnerCellStore[key] = it;
      rowSet.add(it.row);
      const isCleared = (!it.value || !!it.isEmptyColored);
      if (isCleared) {
        clearedTotal++;
      } else {
        remCnt++;
        remainingTotal++;
      }
      if (it.row > maxR) maxR = it.row;
    });
    colMaxRow[col.col] = maxR;
    colRemainingCount[col.col] = remCnt;
  });

  const sortedRows = Array.from(rowSet).sort((a, b) => a - b);
  statsEl.innerText = clearedTotal > 0
    ? `全 ${activeCols.length}列 ／ 残 ${remainingTotal}件（済 ${clearedTotal}件）`
    : `全 ${activeCols.length}列 ／ 残 ${remainingTotal}件`;

  jumpBar.innerHTML = activeCols.map(col => {
    const letter = colNumToLetter(col.col);
    const remCnt = colRemainingCount[col.col] || 0;
    return `<button type="button" class="jump-pill" onclick="jumpToWinnerCol(${col.col})">${letter}: ${escapeHtml(col.header)} (${remCnt})</button>`;
  }).join('');

  if (winnerViewMode === 'table') {
    let html = '<table class="winner-grid-table"><thead><tr><th class="col-row-num">行</th>';
    activeCols.forEach(col => {
      const letter = colNumToLetter(col.col);
      const remCnt = colRemainingCount[col.col] || 0;
      html += `<th id="w-col-anchor-${col.col}"><div style="font-size:0.68rem; color:#93c5fd;">${letter}列 (残${remCnt}件)</div><div>${escapeHtml(col.header)}</div></th>`;
    });
    html += '</tr></thead><tbody>';

    sortedRows.forEach(rNum => {
      html += `<tr><td class="col-row-num">${rNum}</td>`;
      activeCols.forEach(col => {
        const key = rNum + '_' + col.col;
        const it = winnerCellStore[key];
        if (it) {
          const isCleared = (!it.value || !!it.isEmptyColored);
          if (isCleared) {
            const bgColor = escapeHtml(it.bgColor || '#ffffff');
            const mutedColor = isLightHexColor(it.bgColor) ? 'rgba(15,23,42,0.52)' : 'rgba(255,255,255,0.78)';
            html += `<td style="background:${bgColor};"><div class="w-cell-inner">
              <span class="w-cell-txt" style="color:${mutedColor}; font-weight:700; font-size:0.75rem;">（済）</span>
            </div></td>`;
          } else {
            const bgStyle = it.highlighted ? ` style="background:${escapeHtml(it.bgColor)};"` : '';
            html += `<td${bgStyle}><div class="w-cell-inner">
              <span class="w-cell-txt">${it.highlighted ? '✅ ' : ''}${escapeHtml(it.value)}</span>
              <span class="w-cell-acts">
                <button type="button" class="w-mini-act del" onclick="deleteWinnerByKey('${key}')" title="済分を削除">🗑️</button>
              </span></div></td>`;
          }
        } else {
          html += `<td style="background:#fafafa;"></td>`;
        }
      });
      html += '</tr>';
    });

    html += `<tr><td class="col-row-num">＋</td>`;
    activeCols.forEach(col => {
      const nextRow = (colMaxRow[col.col] || 1) + 1;
      html += `<td><button type="button" class="w-add-cell-btn" onclick="addWinnerToCol(${nextRow}, ${col.col})">＋ ${colNumToLetter(col.col)}列に追加</button></td>`;
    });
    html += '</tr></tbody></table>';
    body.innerHTML = html;
  } else {
    body.innerHTML = '<div style="padding:8px;">' + activeCols.map(col => {
      const letter = colNumToLetter(col.col);
      const nextRow = (colMaxRow[col.col] || 1) + 1;
      const remCnt = colRemainingCount[col.col] || 0;
      const itemsHtml = col.items.length === 0
        ? '<div style="font-size:0.78rem; color:#94a3b8; margin-bottom:4px;">（対象なし）</div>'
        : col.items.map(it => {
            const key = it.row + '_' + it.col;
            const isCleared = (!it.value || !!it.isEmptyColored);
            if (isCleared) {
              const bgVal = escapeHtml(it.bgColor || '#ffffff');
              const mutedColor = isLightHexColor(it.bgColor) ? 'rgba(15,23,42,0.55)' : 'rgba(255,255,255,0.8)';
              return `<div class="w-card-item is-highlighted" style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:5px 6px; margin-bottom:4px; border-radius:6px; border:1px solid #cbd5e1; background:${bgVal};">
                <span class="w-card-item-txt" style="font-size:0.78rem; font-weight:700; color:${mutedColor} !important;">行${it.row}：（済）</span>
              </div>`;
            }
            const bgVal = it.highlighted ? escapeHtml(it.bgColor) : '#ffffff';
            return `<div class="w-card-item${it.highlighted ? ' is-highlighted' : ''}" style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:5px 6px; margin-bottom:4px; border-radius:6px; border:1px solid #cbd5e1; background:${bgVal};">
              <span class="w-card-item-txt" style="font-size:0.84rem; font-weight:bold; word-break:break-all; color:#0f172a;">${it.highlighted ? '✅ ' : ''}${escapeHtml(it.value)}</span>
              <div style="display:flex; gap:4px; flex-shrink:0;">
                <button type="button" class="w-mini-act del" onclick="deleteWinnerByKey('${key}')">削除</button>
              </div></div>`;
          }).join('');
      return `<div id="w-col-anchor-${col.col}" class="w-card-group" style="margin-bottom:10px; padding:8px; background:#f8fafc; border-radius:8px; border:1px solid #cbd5e1;">
        <div class="w-card-head" style="font-weight:900; font-size:0.86rem; color:#1e3a8a; margin-bottom:6px;">${letter}列：${escapeHtml(col.header)}（残${remCnt}件）</div>
        ${itemsHtml}
        <button type="button" class="w-add-cell-btn" style="margin-top:4px;" onclick="addWinnerToCol(${nextRow}, ${col.col})">＋ この列に追加</button>
      </div>`;
    }).join('') + '</div>';
  }
}

function deleteWinnerByKey(key) {
  const it = winnerCellStore[key];
  if (!it || !it.value || it.isEmptyColored) return;

  if (!it.highlighted) {
    // 未確認（色なし）セルの誤削除防止ガード（強い警告＋念押し2段階確認）
    const warn1 = confirm(
      '⚠️ 警告：このセルはまだ「確認済み（色付き）」になっていません！\n\n' +
      '対象：「' + it.value + '」\n\n' +
      '未渡しの当選者を誤って削除してしまう可能性があります。\n' +
      '本当に削除しますか？（通常はキャンセルを押してください）'
    );
    if (!warn1) return;

    const warn2 = confirm(
      '⚠️ 最終確認（未確認セルの削除）\n\n' +
      '「' + it.value + '」を当選者管理シートから削除してよろしいですか？'
    );
    if (!warn2) return;
  } else {
    const ok = confirm(
      '✅ 確認済みの「' + it.value + '」を削除しますか？\n' +
      '（※セルの文字だけ消去し、確認済みの背景色はそのまま残ります）'
    );
    if (!ok) return;
  }

  saveWinnerCellUpdate(it.row, it.col, '', '🗑️ 削除しました');
}

function addWinnerToCol(row, col) {
  const headerName = winnerColHeaderStore[col] || ('列' + col);
  const val = prompt('「' + headerName + '」に追加するIDまたは名前を入力してください:', '');
  if (val === null || !val.trim()) return;
  saveWinnerCellUpdate(row, col, val.trim(), '✅ 追加しました');
}

function saveWinnerCellUpdate(row, col, newValue, toastMsg) {
  showBusy('⏳ 当選者シートを更新中...');
  callGasApi('updateWinnerSheetCell', [row, col, newValue])
    .then(function(data) {
      hideBusy();
      lastWinnerData = data;
      renderWinnerEditor(data);
      showToast(toastMsg);
    })
    .catch(function(err) { hideBusy(); alert(err.message || err); });
}

function runResetTodayLog() {
  if (!confirm('⑥ 本日の打刻ログをすべて初期化します。\n①前BK・③データ登録＆後BK・⑤当選者整理は終わっていますか？')) return;
  if (!confirm('本当によろしいですか？2行目以降のデータがすべて消去されます。')) return;
  showBusy('🗑️ 打刻ログを初期化中です...');
  callGasApi('resetTodayLog', [])
    .then(function(dash) {
      hideBusy();
      clearAlertFlashState();
      clearPityFlash();
      hideRecentTeamColorPanel();
      logSearchQuery = '';
      const s1 = document.getElementById('log-search-scan');
      const s2 = document.getElementById('log-search-list');
      if (s1) s1.value = '';
      if (s2) s2.value = '';
      applyDashboard(dash);
      document.getElementById('recent-name').innerText = '待機中...';
      document.getElementById('recent-notif').innerText = '';
      document.getElementById('recent-card').className = 'recent-card';
      showToast('✅ 本日の打刻ログ・天井カウント・キャッシュを初期化しました');
    })
    .catch(function(err) { hideBusy(); alert(err.message || err); });
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
