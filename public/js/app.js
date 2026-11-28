/**
 * RUST TACTICAL COMPANION — CORE FRONTEND APPLICATION
 * Handles Squad SSE Sync, Base & Trade Hub (RustMaps + Rust+), Monument Keycard/Fuse Guide,
 * Raid & Sulfur Combo Optimizer, Live Audio Timers, 6-Gene Crossbreeding Solver,
 * and BattleMetrics 24h Server Pop Intelligence.
 */

(function () {
  'use strict';

  const DATA = window.RUST_DATA;
  const BASE_DOC_TITLE = document.title;

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeCssColor(color, fallback = '#38bdf8') {
    const s = String(color || '').trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(s)) return s;
    if (/^(?:rgb|hsl)a?\(\s*[\d.%\s,]+\)$/i.test(s)) return s;
    if (/^[a-zA-Z]{3,20}$/.test(s)) return s;
    return fallback;
  }

  const cleanupCallbacks = [];
  window.addEventListener('beforeunload', () => {
    cleanupCallbacks.forEach((fn) => {
      try {
        fn();
      } catch (_) {}
    });
  });

  function flashButtonFeedback(btn, label = '✅ Started!', durationMs = 1200) {
    if (!btn) return;
    if (!btn.dataset.origLabel) {
      btn.dataset.origLabel = btn.textContent;
    }
    if (btn._flashTimer) {
      clearTimeout(btn._flashTimer);
    }
    btn.textContent = label;
    btn.classList.add('btn-flash-ok');
    btn._flashTimer = setTimeout(() => {
      if (btn.isConnected && btn.dataset.origLabel) {
        btn.textContent = btn.dataset.origLabel;
      }
      btn.classList.remove('btn-flash-ok');
      delete btn.dataset.origLabel;
      btn._flashTimer = null;
    }, durationMs);
  }

  async function copyTextToClipboard(text) {
    const str = String(text ?? '');
    if (!str) return false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(str);
        return true;
      }
    } catch (_) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = str;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  // =========================================================================
  // APPLICATION STATE & SQUAD REAL-TIME SYNC
  // =========================================================================
  const LOCAL_STORAGE_KEY = 'rust_tactical_companion_state_v1';
  const PIN_STORAGE_KEY = 'rust_tactical_companion_pin';
  const ACTIVE_TAB_KEY = 'rust_tactical_active_tab';

  const DEFAULT_DISCORD_CONFIG = {
    botToken: '',
    channelId: '',
    dmUserId: '',
    notifyOnComplete: true,
    notifyOn60s: false
  };

  const DEFAULT_RUSTPLUS_SHOP_CONFIG = {
    ip: '',
    port: '28082',
    serverId: '',
    playerId: '',
    playerToken: '',
    serverName: '',
    authToken: '',
    steamId: '',
    pairedServers: [],
    lastHistoryNotificationId: 0,
    useProxy: false,
    autoPoll: false,
    chatBotEnabled: true,
    chatBotAllowSwitchControl: true,
    discordAlertEvents: true,
    autoEventTimers: true,
    smartAutomation: {
      duskAutoSwitchIds: [],
      alarmDefenseSwitchIds: [],
      offlineAutoSwitchIds: [],
      switchGroups: []
    },
    lastPolledAt: 0,
    lastStatus: '',
    mapSize: 4250
  };

  const DEFAULT_WIPE_PROGRESSION = {
    wipeGoal: 'solo_duo_snowball',
    completedStepIds: [],
    notes: '',
    updatedAt: 0
  };

  const DEFAULT_AI_COACH_CONFIG = {
    model: 'gemini-3.8-flash',
    intervalSec: 12,
    voiceAlerts: false,
    hasApiKey: false,
    keySource: 'none',
    keyHint: ''
  };

  const DEFAULT_RUSTPLUS_TELEMETRY = {
    serverInfo: null,
    time: null,
    mapMeta: null,
    liveEvents: [],
    teamMembers: [],
    recentDeaths: [],
    mapNotes: [],
    teamChat: [],
    smartDevices: [],
    vendingMachines: [],
    activityLog: []
  };

  const DEFAULT_SQUAD_KEYCARDS = {
    green: false,
    blue: false,
    red: false,
    fuses: 0
  };

  const DEFAULT_RAID_STASH = {
    sulfur: 0,
    sulfur_ore: 0,
    gunpowder: 0,
    explosives: 0,
    c4: 0,
    rocket: 0,
    explo_ammo: 0,
    satchel: 0,
    beancan: 0,
    hv_rocket: 0,
    incen_rocket: 0,
    molotov: 0,
    charcoal: 0,
    lgf: 0
  };

  let appState = {
    squadName: 'RUST SQUAD ALPHA',
    activeTimers: [],
    raidQueue: [
      { targetId: 'sheet_metal_door', qty: 2, mode: 'combo' },
      { targetId: 'garage_door', qty: 3, mode: 'combo' },
      { targetId: 'stone_wall', qty: 1, mode: 'combo' }
    ],
    raidStash: { ...DEFAULT_RAID_STASH },
    discordWebhookUrl: '',
    discordConfig: { ...DEFAULT_DISCORD_CONFIG },
    squadPins: [],
    conveyorFilters: [],
    squadKeycards: { ...DEFAULT_SQUAD_KEYCARDS },
    rustPlusShopConfig: { ...DEFAULT_RUSTPLUS_SHOP_CONFIG },
    rustPlusTelemetry: { ...DEFAULT_RUSTPLUS_TELEMETRY },
    savedClones: [
      { id: 'c1', crop: 'Hemp', genes: 'YGYWGG' },
      { id: 'c2', crop: 'Hemp', genes: 'GGYYXW' },
      { id: 'c3', crop: 'Hemp', genes: 'GWYYYG' },
      { id: 'c4', crop: 'Hemp', genes: 'XGGGYY' },
      { id: 'c5', crop: 'Blue Berry', genes: 'GGGYYY' }
    ],
    battlemetrics: {
      serverId: '',
      serverName: '',
      watchlist: [],
      autoPoll: true,
      liveOnlineMatches: {},
      onlinePlayersCount: 0,
      lastCheckedAt: 0,
      recentEvents: []
    },
    wipeProgression: { ...DEFAULT_WIPE_PROGRESSION },
    marketSubscriptions: [],
    marketAlerts: [],
    aiCoachConfig: { ...DEFAULT_AI_COACH_CONFIG },
    aiLatestAdvice: null,
    aiAdviceHistory: []
  };

  let isServerConnected = false;
  let audioEnabled = true;
  let selectedRaidCategory = 'All';
  let selectedRaidWb = 'All';
  let raidTargetSearch = '';
  let selectedRaidTargetId = 'garage_door';
  let selectedMonumentFilter = 'all';
  let selectedMonumentId = 'launch_site';
  let selectedCloneCropFilter = 'Hemp';

  // Load local fallback first
  try {
    const saved = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (saved) {
      const parsedSaved = JSON.parse(saved);
      if (parsedSaved && typeof parsedSaved === 'object') {
        appState = {
          ...appState,
          ...parsedSaved,
          activeTimers: Array.isArray(parsedSaved.activeTimers) ? parsedSaved.activeTimers : appState.activeTimers,
          raidQueue: Array.isArray(parsedSaved.raidQueue) ? parsedSaved.raidQueue : appState.raidQueue,
          savedClones: Array.isArray(parsedSaved.savedClones) ? parsedSaved.savedClones : appState.savedClones,
          squadPins: Array.isArray(parsedSaved.squadPins) ? parsedSaved.squadPins : appState.squadPins,
          raidStash: { ...DEFAULT_RAID_STASH, ...(parsedSaved.raidStash || {}) },
          discordConfig: { ...DEFAULT_DISCORD_CONFIG, ...(parsedSaved.discordConfig || {}) },
          squadKeycards: { ...DEFAULT_SQUAD_KEYCARDS, ...(parsedSaved.squadKeycards || {}) },
          conveyorFilters: Array.isArray(parsedSaved.conveyorFilters) ? parsedSaved.conveyorFilters : [],
          battlemetrics:
            parsedSaved.battlemetrics && typeof parsedSaved.battlemetrics === 'object'
              ? {
                  serverId: '',
                  serverName: '',
                  watchlist: [],
                  autoPoll: true,
                  liveOnlineMatches: {},
                  onlinePlayersCount: 0,
                  lastCheckedAt: 0,
                  recentEvents: [],
                  ...parsedSaved.battlemetrics
                }
              : appState.battlemetrics,
          rustPlusShopConfig: {
            ...DEFAULT_RUSTPLUS_SHOP_CONFIG,
            ...(parsedSaved.rustPlusShopConfig || {}),
            smartAutomation: {
              ...DEFAULT_RUSTPLUS_SHOP_CONFIG.smartAutomation,
              ...(parsedSaved.rustPlusShopConfig?.smartAutomation || {})
            }
          },
          wipeProgression: {
            ...DEFAULT_WIPE_PROGRESSION,
            ...(parsedSaved.wipeProgression && typeof parsedSaved.wipeProgression === 'object' ? parsedSaved.wipeProgression : {}),
            completedStepIds: Array.isArray(parsedSaved.wipeProgression?.completedStepIds) ? parsedSaved.wipeProgression.completedStepIds : []
          },
          marketSubscriptions: Array.isArray(parsedSaved.marketSubscriptions) ? parsedSaved.marketSubscriptions : [],
          marketAlerts: Array.isArray(parsedSaved.marketAlerts) ? parsedSaved.marketAlerts : [],
          aiCoachConfig: { ...DEFAULT_AI_COACH_CONFIG, ...(parsedSaved.aiCoachConfig || {}) },
          aiLatestAdvice: parsedSaved.aiLatestAdvice || null,
          aiAdviceHistory: Array.isArray(parsedSaved.aiAdviceHistory) ? parsedSaved.aiAdviceHistory : []
        };
      }
    }
  } catch (_) {}

  function saveLocalFallback() {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(appState));
    } catch (_) {}
  }

  function getSquadPin() {
    return localStorage.getItem(PIN_STORAGE_KEY) || '';
  }

  let lastSyncedStateJson = '';
  let lastNotifiedMarketAlertId = '';
  let lastNotifiedAiAdviceTs = 0;
  let lastNotifiedBmEventId = '';

  async function syncStateToServer(includeRustPlus = false) {
    saveLocalFallback();
    if (!isServerConnected) return;
    try {
      const {
        aiCoachConfig: _ac,
        aiLatestAdvice: _al,
        aiAdviceHistory: _ah,
        rustPlusTelemetry: _rt,
        rustPlusShopConfig: _rc,
        ...coreRest
      } = appState;
      const payloadObj = includeRustPlus
        ? { ...coreRest, rustPlusTelemetry: _rt, rustPlusShopConfig: _rc, _syncRustPlus: true }
        : coreRest;
      const payloadJson = JSON.stringify(payloadObj);
      lastSyncedStateJson = payloadJson;
      const res = await fetch('/api/state', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Squad-Pin': getSquadPin()
        },
        body: payloadJson
      });
      if (res.status === 403) {
        alert('Squad PIN required or invalid! Click "⚙️ SQUAD / PIN" in the top bar to enter your Squad PIN.');
      }
    } catch (_) {}
  }

  function initSquadSSE() {
    if (window.location.protocol === 'file:') {
      updateSyncBadge(false, 'LOCAL BROWSER MODE');
      return;
    }

    let firstHydrate = true;
    try {
      const es = new EventSource('/api/events');
      cleanupCallbacks.push(() => es.close());
      es.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.state && typeof msg.state === 'object') {
            const { updatedAt, ...remoteClean } = msg.state;
            let localClean = null;
            if (lastSyncedStateJson) {
              try {
                const { updatedAt: _u, ...rest } = JSON.parse(lastSyncedStateJson);
                localClean = JSON.stringify(rest);
              } catch (_) {}
            }
            const isEcho = !firstHydrate && localClean && localClean === JSON.stringify(remoteClean);
            appState = {
              ...appState,
              ...msg.state,
              activeTimers: Array.isArray(msg.state.activeTimers) ? msg.state.activeTimers : (Array.isArray(appState.activeTimers) ? appState.activeTimers : []),
              raidQueue: Array.isArray(msg.state.raidQueue) ? msg.state.raidQueue : (Array.isArray(appState.raidQueue) ? appState.raidQueue : []),
              savedClones: Array.isArray(msg.state.savedClones) ? msg.state.savedClones : (Array.isArray(appState.savedClones) ? appState.savedClones : []),
              raidStash: { ...DEFAULT_RAID_STASH, ...(appState.raidStash || {}), ...(msg.state.raidStash || {}) },
              discordConfig: { ...DEFAULT_DISCORD_CONFIG, ...(appState.discordConfig || {}), ...(msg.state.discordConfig || {}) },
              squadKeycards: { ...DEFAULT_SQUAD_KEYCARDS, ...(appState.squadKeycards || {}), ...(msg.state.squadKeycards || {}) },
              battlemetrics:
                msg.state.battlemetrics && typeof msg.state.battlemetrics === 'object'
                  ? {
                      serverId: '',
                      serverName: '',
                      watchlist: [],
                      autoPoll: true,
                      liveOnlineMatches: {},
                      onlinePlayersCount: 0,
                      lastCheckedAt: 0,
                      recentEvents: [],
                      ...(appState.battlemetrics || {}),
                      ...msg.state.battlemetrics
                    }
                  : (appState.battlemetrics || {
                      serverId: '',
                      serverName: '',
                      watchlist: [],
                      autoPoll: true,
                      liveOnlineMatches: {},
                      onlinePlayersCount: 0,
                      lastCheckedAt: 0,
                      recentEvents: []
                    }),
              rustPlusShopConfig: {
                ...DEFAULT_RUSTPLUS_SHOP_CONFIG,
                ...(appState.rustPlusShopConfig || {}),
                ...(msg.state.rustPlusShopConfig || {}),
                smartAutomation: {
                  ...DEFAULT_RUSTPLUS_SHOP_CONFIG.smartAutomation,
                  ...(appState.rustPlusShopConfig?.smartAutomation || {}),
                  ...(msg.state.rustPlusShopConfig?.smartAutomation || {})
                }
              },
              rustPlusTelemetry: { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), ...(msg.state.rustPlusTelemetry || {}) },
              squadPins: Array.isArray(msg.state.squadPins) ? msg.state.squadPins : (appState.squadPins || []),
              conveyorFilters: Array.isArray(msg.state.conveyorFilters) ? msg.state.conveyorFilters : (appState.conveyorFilters || []),
              wipeProgression: {
                ...DEFAULT_WIPE_PROGRESSION,
                ...(appState.wipeProgression || {}),
                ...(msg.state.wipeProgression && typeof msg.state.wipeProgression === 'object' ? msg.state.wipeProgression : {}),
                completedStepIds: Array.isArray(msg.state.wipeProgression?.completedStepIds)
                  ? msg.state.wipeProgression.completedStepIds
                  : (appState.wipeProgression?.completedStepIds || [])
              },
              marketSubscriptions: Array.isArray(msg.state.marketSubscriptions) ? msg.state.marketSubscriptions : (appState.marketSubscriptions || []),
              marketAlerts: Array.isArray(msg.state.marketAlerts) ? msg.state.marketAlerts : (appState.marketAlerts || []),
              aiCoachConfig: { ...DEFAULT_AI_COACH_CONFIG, ...(appState.aiCoachConfig || {}), ...(msg.state.aiCoachConfig || {}) },
              aiLatestAdvice: msg.state.aiLatestAdvice !== undefined ? msg.state.aiLatestAdvice : appState.aiLatestAdvice,
              aiAdviceHistory: Array.isArray(msg.state.aiAdviceHistory) ? msg.state.aiAdviceHistory : (appState.aiAdviceHistory || [])
            };
            saveLocalFallback();
            const topAlert = appState.marketAlerts?.[0];
            const latestAdv = appState.aiLatestAdvice;
            const topBmEvt = appState.battlemetrics?.recentEvents?.[0];
            if (firstHydrate) {
              seedTimerAlertSets(appState.activeTimers, { seedSub60: true, seedDone: true });
              if (topAlert?.id) lastNotifiedMarketAlertId = topAlert.id;
              if (latestAdv?.analyzedAt) lastNotifiedAiAdviceTs = latestAdv.analyzedAt;
              if (topBmEvt?.id) lastNotifiedBmEventId = topBmEvt.id;
              firstHydrate = false;
            } else {
              if (topAlert?.id && topAlert.id !== lastNotifiedMarketAlertId) {
                lastNotifiedMarketAlertId = topAlert.id;
                playAlertSound('complete');
                showTacticalToast(`💰 Deal: ${topAlert.quantity}x ${topAlert.itemName} for ${topAlert.costPerItem} ${topAlert.currencyName} [${topAlert.grid}]`, 'ok', 4200);
              }
              if (topBmEvt?.id && topBmEvt.id !== lastNotifiedBmEventId) {
                lastNotifiedBmEventId = topBmEvt.id;
                if (topBmEvt.status === 'online') {
                  playAlertSound('warning');
                  showTacticalToast(`🔴 RIVAL ONLINE: ${topBmEvt.rival} (${(topBmEvt.matchedNames || []).join(', ')})`, 'err', 4500);
                } else {
                  playAlertSound('complete');
                  showTacticalToast(`🟢 RIVAL OFFLINE: ${topBmEvt.rival}`, 'ok', 3500);
                }
              }
              if (latestAdv?.analyzedAt && latestAdv.analyzedAt > lastNotifiedAiAdviceTs) {
                lastNotifiedAiAdviceTs = latestAdv.analyzedAt;
                if (latestAdv.threatLevel === 'danger') {
                  playAlertSound('warning');
                  showTacticalToast(`🚨 AI Coach: ${latestAdv.headline}`, 'err', 4200);
                }
                if (appState.aiCoachConfig?.voiceAlerts && latestAdv.callout) {
                  speakAiCallout(latestAdv.callout);
                }
              }
            }
            if (!isEcho) {
              renderAll();
            }
          }
          isServerConnected = true;
          updateSyncBadge(true, 'LIVE SQUAD SYNC');
        } catch (_) {}
      };
      es.onerror = () => {
        isServerConnected = false;
        updateSyncBadge(false, 'LOCAL FALLBACK');
      };
    } catch (_) {
      updateSyncBadge(false, 'LOCAL MODE');
    }
  }

  function updateSyncBadge(online, text) {
    const badge = document.getElementById('syncStatusBadge');
    const label = document.getElementById('syncStatusText');
    if (!badge || !label) return;
    badge.classList.toggle('offline', !online);
    label.textContent = text;
  }

  // =========================================================================
  // WEB AUDIO API SYNTHESIZER (NO EXTERNAL MP3 FILES REQUIRED)
  // =========================================================================
  let audioCtx = null;

  function playAlertSound(type = 'complete') {
    if (!audioEnabled) return;
    try {
      if (!audioCtx) {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextClass();
      }
      if (audioCtx.state === 'suspended') {
        audioCtx.resume();
      }

      const now = audioCtx.currentTime;
      const notes = type === 'urgent' ? [587.33, 880] : [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type === 'urgent' ? 'sawtooth' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.16, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.25);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.26);
      });
    } catch (_) {}
  }

  // =========================================================================
  // NAVIGATION & HEADER CONTROLS
  // =========================================================================
  function switchAppTab(targetId) {
    if (!targetId || !document.getElementById(targetId)?.classList.contains('tab-panel')) return;
    const tabs = document.querySelectorAll('.nav-tab');
    const panels = document.querySelectorAll('.tab-panel');
    tabs.forEach((t) => t.classList.toggle('active', t.getAttribute('data-tab') === targetId));
    panels.forEach((p) => p.classList.toggle('active', p.id === targetId));
    try {
      localStorage.setItem(ACTIVE_TAB_KEY, targetId);
    } catch (_) {}
  }

  function initNavigation() {
    const tabs = document.querySelectorAll('.nav-tab');
    tabs.forEach((tab) => {
      tab.addEventListener('click', () => {
        switchAppTab(tab.getAttribute('data-tab'));
      });
    });

    try {
      const savedTab = localStorage.getItem(ACTIVE_TAB_KEY);
      if (savedTab && document.getElementById(savedTab)?.classList.contains('tab-panel')) {
        switchAppTab(savedTab);
      }
    } catch (_) {}

    // Readable / High-Contrast scale toggle
    const READABLE_KEY = 'rust_companion_readable';
    const readableBtn = document.getElementById('readableToggleBtn');
    const syncReadableUi = (on) => {
      document.body.classList.toggle('ui-readable', Boolean(on));
      if (readableBtn) {
        readableBtn.textContent = on ? '👁️ Aa+ ON' : '👁️ Aa+';
        readableBtn.style.borderColor = on ? '#38bdf8' : '';
        readableBtn.style.color = on ? '#bae6fd' : '';
      }
    };
    try {
      syncReadableUi(localStorage.getItem(READABLE_KEY) === '1');
    } catch (_) {}
    readableBtn?.addEventListener('click', () => {
      const next = !document.body.classList.contains('ui-readable');
      syncReadableUi(next);
      try {
        localStorage.setItem(READABLE_KEY, next ? '1' : '0');
      } catch (_) {}
    });

    // Audio toggle
    const audioBtn = document.getElementById('audioToggleBtn');
    audioBtn?.addEventListener('click', () => {
      audioEnabled = !audioEnabled;
      audioBtn.textContent = audioEnabled ? '🔔 AUDIO: ON' : '🔕 AUDIO: OFF';
      if (audioEnabled) playAlertSound('urgent');
    });

    // Settings & Discord Bot Alert Modal
    const modal = document.getElementById('settingsModal');
    const readDiscordFormIntoState = () => {
      appState.squadName = document.getElementById('settingSquadName')?.value.trim() || 'RUST SQUAD ALPHA';
      appState.discordWebhookUrl = document.getElementById('settingDiscordWebhook')?.value.trim() || '';
      appState.discordConfig = {
        botToken: document.getElementById('settingDiscordBotToken')?.value.trim() || '',
        channelId: document.getElementById('settingDiscordChannelId')?.value.trim() || '',
        dmUserId: document.getElementById('settingDiscordDmUserId')?.value.trim() || '',
        notifyOnComplete: Boolean(document.getElementById('settingDiscordOnComplete')?.checked ?? true),
        notifyOn60s: Boolean(document.getElementById('settingDiscordOn60s')?.checked ?? false)
      };
    };

    document.getElementById('openSettingsBtn')?.addEventListener('click', openSquadSettingsModal);
    document.getElementById('openDiscordBotModalBtn')?.addEventListener('click', openSquadSettingsModal);

    document.getElementById('closeSettingsModalBtn')?.addEventListener('click', () => {
      modal?.classList.remove('open');
    });

    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.classList.remove('open');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal?.classList.contains('open')) {
        modal.classList.remove('open');
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && /^[1-7]$/.test(e.key)) {
        const targetTab = tabs[Number(e.key) - 1]?.getAttribute('data-tab');
        if (targetTab) {
          e.preventDefault();
          switchAppTab(targetTab);
        }
      }
    });

    document.getElementById('openOverlayHudBtn')?.addEventListener('click', openWebHudOverlay);

    document.getElementById('saveAiConfigBtn')?.addEventListener('click', async () => {
      const keyInput = document.getElementById('settingGeminiApiKey');
      const modelSel = document.getElementById('settingGeminiModel');
      const statusEl = document.getElementById('settingGeminiStatus');
      const payload = {
        model: modelSel?.value || 'gemini-3.8-flash',
        ...(keyInput && keyInput.value.trim() ? { geminiApiKey: keyInput.value.trim() } : {})
      };
      try {
        const res = await fetch('/api/ai/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
          body: JSON.stringify(payload)
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.aiCoachConfig) {
          appState.aiCoachConfig = { ...DEFAULT_AI_COACH_CONFIG, ...data.aiCoachConfig };
          if (keyInput) keyInput.value = '';
          if (statusEl) {
            statusEl.style.color = '#86efac';
            statusEl.textContent = data.aiCoachConfig.hasApiKey
              ? `✅ Key saved (${data.aiCoachConfig.keySource} ${data.aiCoachConfig.keyHint})`
              : 'Model updated (no server key)';
          }
          renderAiWatcherPanel();
          showTacticalToast('🤖 Gemini AI Coach config saved!', 'ok');
        } else {
          if (statusEl) {
            statusEl.style.color = '#fca5a5';
            statusEl.textContent = `⚠️ ${data.error || 'Could not save AI config'}`;
          }
        }
      } catch (err) {
        if (statusEl) {
          statusEl.style.color = '#fca5a5';
          statusEl.textContent = `⚠️ ${err.message}`;
        }
      }
    });

    document.getElementById('clearAiKeyBtn')?.addEventListener('click', async () => {
      const statusEl = document.getElementById('settingGeminiStatus');
      try {
        const res = await fetch('/api/ai/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
          body: JSON.stringify({ clearKey: true })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.aiCoachConfig) {
          appState.aiCoachConfig = { ...DEFAULT_AI_COACH_CONFIG, ...data.aiCoachConfig };
          if (statusEl) {
            statusEl.style.color = '#fde68a';
            statusEl.textContent = data.aiCoachConfig.hasApiKey
              ? `Using env key (${data.aiCoachConfig.keyHint})`
              : 'Cleared — no key saved';
          }
          renderAiWatcherPanel();
        }
      } catch (_) {}
    });

    document.getElementById('testDiscordWebhookBtn')?.addEventListener('click', async () => {
      const statusEl = document.getElementById('discordTestStatusMsg');
      readDiscordFormIntoState();
      if (!hasDiscordAlertTarget()) {
        if (statusEl) {
          statusEl.style.color = '#fca5a5';
          statusEl.textContent = '⚠️ Enter a Discord Bot Token (+ Channel ID or DM User ID) or a Webhook URL first.';
        }
        return;
      }
      if (statusEl) {
        statusEl.style.color = '#93c5fd';
        statusEl.textContent = '⏳ Sending test alert to Discord...';
      }
      await syncStateToServer();
      syncDiscordAlertBadge();
      const res = await sendDiscordAlert(
        '🔔 Rust Tactical Companion Connected!',
        `Squad **${appState.squadName}** monument, Heavy Fuse & crate timer alerts are now active.`,
        0x22c55e
      );
      if (statusEl) {
        if (res?.ok) {
          statusEl.style.color = '#4ade80';
          statusEl.textContent = `✅ Discord test sent via ${(res.sentVia || ['Discord']).join(' + ')}!`;
        } else {
          statusEl.style.color = '#fca5a5';
          statusEl.textContent = `⚠️ ${res?.error || 'Could not reach Discord'}`;
        }
      }
    });

    document.getElementById('saveSettingsBtn')?.addEventListener('click', () => {
      readDiscordFormIntoState();
      try {
        localStorage.setItem(PIN_STORAGE_KEY, document.getElementById('settingSquadPin')?.value || '');
      } catch (_) {}
      syncStateToServer();
      syncDiscordAlertBadge();
      renderAll();
      modal?.classList.remove('open');
    });
  }

  function hasDiscordAlertTarget() {
    const wh = String(appState.discordWebhookUrl || '').trim();
    const cfg = appState.discordConfig || {};
    const bot = String(cfg.botToken || '').trim();
    const chan = String(cfg.channelId || '').trim();
    const dm = String(cfg.dmUserId || '').trim();
    return wh.startsWith('https://discord') || Boolean(bot && (chan || dm));
  }

  function syncDiscordAlertBadge() {
    const btn = document.getElementById('openDiscordBotModalBtn');
    if (!btn) return;
    if (hasDiscordAlertTarget()) {
      const cfg = appState.discordConfig || {};
      const modes = [];
      if (cfg.botToken && cfg.dmUserId) modes.push('DM');
      if (cfg.botToken && cfg.channelId) modes.push('Channel');
      if (appState.discordWebhookUrl && String(appState.discordWebhookUrl).startsWith('https://discord')) modes.push('Webhook');
      btn.textContent = `🤖 Discord: ON (${modes.join('+') || 'Linked'})`;
      btn.style.borderColor = '#22c55e';
      btn.style.color = '#86efac';
    } else {
      btn.textContent = '🤖 Discord Alerts';
      btn.style.borderColor = '#5865F2';
      btn.style.color = '#a5b4fc';
    }
  }

  function openSquadSettingsModal() {
    const modal = document.getElementById('settingsModal');
    if (!modal) return;
    const cfg = { ...DEFAULT_DISCORD_CONFIG, ...(appState.discordConfig || {}) };
    const nameEl = document.getElementById('settingSquadName');
    if (nameEl) nameEl.value = appState.squadName || '';
    const pinEl = document.getElementById('settingSquadPin');
    if (pinEl) pinEl.value = getSquadPin();
    const whEl = document.getElementById('settingDiscordWebhook');
    if (whEl) whEl.value = appState.discordWebhookUrl || '';
    const botEl = document.getElementById('settingDiscordBotToken');
    if (botEl) botEl.value = cfg.botToken || '';
    const chanEl = document.getElementById('settingDiscordChannelId');
    if (chanEl) chanEl.value = cfg.channelId || '';
    const dmEl = document.getElementById('settingDiscordDmUserId');
    if (dmEl) dmEl.value = cfg.dmUserId || '';
    const onDoneEl = document.getElementById('settingDiscordOnComplete');
    if (onDoneEl) onDoneEl.checked = cfg.notifyOnComplete !== false;
    const on60El = document.getElementById('settingDiscordOn60s');
    if (on60El) on60El.checked = Boolean(cfg.notifyOn60s);
    const statusEl = document.getElementById('discordTestStatusMsg');
    if (statusEl) statusEl.textContent = '';
    const aiCfg = { ...DEFAULT_AI_COACH_CONFIG, ...(appState.aiCoachConfig || {}) };
    const aiModelEl = document.getElementById('settingGeminiModel');
    if (aiModelEl) aiModelEl.value = aiCfg.model || 'gemini-3.8-flash';
    const aiKeyEl = document.getElementById('settingGeminiApiKey');
    if (aiKeyEl) aiKeyEl.value = '';
    const aiStatEl = document.getElementById('settingGeminiStatus');
    if (aiStatEl) {
      if (aiCfg.hasApiKey) {
        aiStatEl.style.color = '#86efac';
        aiStatEl.textContent = `✅ Active (${aiCfg.keySource} ${aiCfg.keyHint})`;
      } else {
        aiStatEl.style.color = 'var(--text-secondary)';
        aiStatEl.textContent = 'Not set on server (or use Launch-Rust-Overlay.bat)';
      }
    }
    modal.classList.add('open');
  }

  function showTacticalToast(message, variant = 'ok', ms = 2600) {
    const rack = document.getElementById('tacticalToastRack');
    if (!rack) return;
    const toast = document.createElement('div');
    toast.className = `tactical-toast ${variant}`;
    toast.textContent = String(message || '');
    rack.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, ms);
  }

  function initQuickJumpPalette() {
    const modal = document.getElementById('quickJumpModal');
    const inp = document.getElementById('quickJumpInput');
    const resEl = document.getElementById('quickJumpResults');
    const openBtn = document.getElementById('openQuickJumpBtn');
    const closeBtn = document.getElementById('closeQuickJumpBtn');
    if (!modal || !inp || !resEl) return;

    const buildEntries = (q) => {
      const term = String(q || '').trim().toLowerCase();
      const entries = [
        { label: '📍 Tactical Map Hub (RustMaps Overlay & Pins)', tag: 'TAB', action: () => { switchAppTab('tab-basefinder'); } },
        { label: '📡 Rust+ Live Map, Team Chat & Smart Switches', tag: 'SUBTAB', action: () => { switchAppTab('tab-basefinder'); document.querySelector('.bf-subtab-btn[data-bf-sub="rustplus"]')?.click(); } },
        { label: '🏛️ Monument Guide, Keycards & NPC Cheese', tag: 'TAB', action: () => { switchAppTab('tab-map'); } },
        { label: '💥 Raid Calculator & Sulfur Planner', tag: 'TAB', action: () => { switchAppTab('tab-raid'); } },
        { label: '♻️ Component Recycler & Decay Calculator', tag: 'TAB', action: () => { switchAppTab('tab-recycler'); document.querySelector('.rc-subtab-btn[data-rc-sub="main"]')?.click(); } },
        { label: '⚡ Base Electricity & Battery Planner', tag: 'SUBTAB', action: () => { switchAppTab('tab-recycler'); document.querySelector('.rc-subtab-btn[data-rc-sub="elec"]')?.click(); } },
        { label: '📦 Industrial Conveyor Filters & Shift+Paste JSON', tag: 'SUBTAB', action: () => { switchAppTab('tab-recycler'); document.querySelector('.rc-subtab-btn[data-rc-sub="conveyor"]')?.click(); } },
        { label: '🧱 Base Cost & TC Upkeep Calculator', tag: 'SUBTAB', action: () => { switchAppTab('tab-recycler'); document.querySelector('.rc-subtab-btn[data-rc-sub="upkeep"]')?.click(); } },
        { label: '🌱 Genetics Solver, Compost & Berry Teas', tag: 'TAB', action: () => { switchAppTab('tab-genetics'); } },
        { label: '⏱️ Squad Timers & Event Countdown Alarms', tag: 'TAB', action: () => { switchAppTab('tab-timers'); } },
        { label: '🤖 Live AI In-Game Watcher & Wipe Progression', tag: 'TAB', action: () => { switchAppTab('tab-ai'); } },
        { label: '👁️ BattleMetrics Rival & Neighbor Watchlist', tag: 'RUST++', action: () => { switchAppTab('tab-ai'); document.getElementById('bmAddRivalInput')?.focus(); } },
        { label: '💰 Live Market Subscriptions & Deal Alerts', tag: 'RUST++', action: () => { switchAppTab('tab-basefinder'); document.querySelector('.bf-subtab-btn[data-bf-sub="shops"]')?.click(); const bx = document.getElementById('rpMarketSubsBox'); if (bx) bx.open = true; } },
        { label: '🖥️ Launch Always-On-Top Web HUD Overlay', tag: 'HUD', action: () => { openWebHudOverlay(); } }
      ];
      (DATA.monuments || []).forEach((m) => {
        entries.push({
          label: `🏛️ ${m.name}${m.npcCheese ? ' (NPC Cheese)' : ''}`,
          tag: 'MONUMENT',
          action: () => {
            selectedMonumentId = m.id;
            switchAppTab('tab-map');
            renderMonumentAtlas();
          }
        });
      });
      (DATA.raidTargets || []).forEach((rt) => {
        entries.push({
          label: `💣 ${rt.name} (${rt.hp} HP)`,
          tag: 'RAID TARGET',
          action: () => {
            selectedRaidTargetId = rt.id;
            switchAppTab('tab-raid');
            renderRaidTargets();
            renderSelectedTargetInspector();
          }
        });
      });
      (DATA.conveyorItemsCatalog || []).forEach((it) => {
        entries.push({
          label: `📦 ${it.name} [${it.shortname}] — Add to Conveyor Filter`,
          tag: it.tier ? `T${it.tier} PIPE` : 'PIPE ITEM',
          action: () => {
            switchAppTab('tab-recycler');
            document.querySelector('.rc-subtab-btn[data-rc-sub="conveyor"]')?.click();
            toggleConveyorQuickSlot({ item: it.name, shortname: it.shortname, min: it.defaultMin || 0, max: it.defaultMax || 0, buf: it.defaultBuf || 0 });
            showTacticalToast(`Added/toggled ${it.name} in Conveyor Filter`);
          }
        });
      });
      const filtered = term ? entries.filter((e) => e.label.toLowerCase().includes(term) || e.tag.toLowerCase().includes(term)) : entries.slice(0, 12);
      return filtered.slice(0, 14);
    };

    const renderJumpResults = () => {
      const items = buildEntries(inp.value);
      resEl.innerHTML = items.length
        ? items.map((it, idx) => `
            <button type="button" class="quick-jump-item ${idx === 0 ? 'active' : ''}" data-jidx="${idx}">
              <span>${escapeHtml(it.label)}</span>
              <span class="quick-jump-tag">${escapeHtml(it.tag)}</span>
            </button>`).join('')
        : `<div style="padding:12px; text-align:center; color:var(--text-muted); font-size:12px;">No matching Rust tool, monument, raid target, or item.</div>`;
      resEl.querySelectorAll('.quick-jump-item').forEach((btn, idx) => {
        btn.addEventListener('click', () => {
          modal.classList.remove('open');
          items[idx]?.action();
        });
      });
    };

    const openJump = () => {
      modal.classList.add('open');
      inp.value = '';
      renderJumpResults();
      setTimeout(() => inp.focus(), 20);
    };
    openBtn?.addEventListener('click', openJump);
    closeBtn?.addEventListener('click', () => modal.classList.remove('open'));
    modal.addEventListener('click', (e) => { if (e.target === modal) modal.classList.remove('open'); });
    inp.addEventListener('input', renderJumpResults);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        resEl.querySelector('.quick-jump-item')?.click();
      }
    });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openJump();
      } else if (e.key === 'Escape' && modal.classList.contains('open')) {
        modal.classList.remove('open');
      }
    });
  }

  async function sendDiscordAlert(title, description, color = 0xcd412b, extraOpts = {}) {
    const cfg = { ...DEFAULT_DISCORD_CONFIG, ...(appState.discordConfig || {}) };
    const webhookUrl = extraOpts.webhookUrl ?? appState.discordWebhookUrl ?? '';
    const botToken = extraOpts.botToken ?? cfg.botToken ?? '';
    const channelId = extraOpts.channelId ?? cfg.channelId ?? '';
    const dmUserId = extraOpts.dmUserId ?? cfg.dmUserId ?? '';
    try {
      if (isServerConnected) {
        const res = await fetch('/api/discord', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Squad-Pin': getSquadPin()
          },
          body: JSON.stringify({ webhookUrl, botToken, channelId, dmUserId, title, description, color })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          return { ok: true, sentVia: data.sentVia || ['Discord'] };
        }
        if (data.error) {
          return { ok: false, error: data.error };
        }
      }
      if (webhookUrl && webhookUrl.startsWith('https://discord')) {
        const direct = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: `Rust Tactical Companion [${appState.squadName}]`,
            embeds: [{ title, description, color, timestamp: new Date().toISOString() }]
          })
        });
        return { ok: direct.ok, sentVia: direct.ok ? ['Webhook'] : [], error: direct.ok ? '' : `Webhook HTTP ${direct.status}` };
      }
    } catch (err) {
      return { ok: false, error: err.message };
    }
    if (!extraOpts.silent) {
      const msg = 'Configure a Discord Bot Token (+ Channel ID / DM User ID) or Webhook URL in Settings first.';
      const statusEl = document.getElementById('discordTestStatusMsg');
      if (statusEl) {
        statusEl.style.color = '#fca5a5';
        statusEl.textContent = `⚠️ ${msg}`;
      }
      return { ok: false, error: msg };
    }
    return { ok: false, error: 'Discord unconfigured' };
  }

  // =========================================================================
  // MODULE 1: RAID CALCULATOR & SULFUR SAVER COMBO ENGINE
  // =========================================================================
  const MELEE_TOOL_IDS = new Set(['pickaxe', 'jackhammer', 'salvaged_sword']);
  const WB_RANK = { T1: 1, T2: 2, T3: 3 };

  function isRealRaidTool(toolId) {
    return Boolean(toolId) && !MELEE_TOOL_IDS.has(toolId);
  }

  function toolFitsWb(toolId, maxWb) {
    if (!maxWb || maxWb === 'All') return true;
    const tool = DATA.raidTools[toolId];
    if (!tool) return false;
    return (WB_RANK[tool.wb] || 3) <= (WB_RANK[maxWb] || 3);
  }

  function formatRaidTime(seconds) {
    const s = Math.max(1, Math.round(seconds || 0));
    if (s < 60) return `~${s}s`;
    const mins = Math.floor(s / 60);
    const rem = s % 60;
    return rem ? `~${mins}m ${rem}s` : `~${mins}m`;
  }

  function getFilteredMethods(target, maxWb) {
    return (target.methods || [])
      .map((m, idx) => ({ ...m, _origIdx: idx }))
      .filter((m) => isRealRaidTool(m.toolId) && toolFitsWb(m.toolId, maxWb))
      .sort((a, b) => (a.sulfur || 0) - (b.sulfur || 0) || (a.timeSec || 999) - (b.timeSec || 999));
  }

  function getFilteredCombos(target, maxWb) {
    return (target.combos || [])
      .map((c, idx) => ({ ...c, _origIdx: idx }))
      .filter((c) => (c.items || []).every((it) => isRealRaidTool(it.toolId) && toolFitsWb(it.toolId, maxWb)))
      .sort((a, b) => (a.sulfur || 0) - (b.sulfur || 0) || (a.timeSec || 999) - (b.timeSec || 999));
  }

  function getBestEntryForTarget(target, maxWb) {
    const combos = getFilteredCombos(target, maxWb);
    const methods = getFilteredMethods(target, maxWb);
    const candidates = [
      ...combos.map((c) => ({ sulfur: c.sulfur || 0, lgf: c.lgf || 0, isFire: (c.sulfur || 0) === 0, isCombo: true, saved: c.savedSulfur || 0 })),
      ...methods.map((m) => ({ sulfur: m.sulfur || 0, lgf: m.lgf || 0, isFire: (m.sulfur || 0) === 0, isCombo: false, saved: 0 }))
    ];
    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.sulfur - b.sulfur || a.lgf - b.lgf);
    return candidates[0];
  }

  function renderRaidTargets() {
    const grid = document.getElementById('raidTargetGrid');
    if (!grid) return;

    const query = raidTargetSearch.trim().toLowerCase();
    const filtered = DATA.raidTargets.filter((t) => {
      const catOk = selectedRaidCategory === 'All' || t.category === selectedRaidCategory;
      if (!catOk) return false;
      if (!query) return true;
      return (
        t.name.toLowerCase().includes(query) ||
        t.tier.toLowerCase().includes(query) ||
        t.category.toLowerCase().includes(query)
      );
    });

    if (filtered.length === 0) {
      grid.innerHTML =
        '<div class="text-muted text-sm" style="grid-column:1/-1; padding:12px;">No targets match your filter. Clear search or switch category.</div>';
      renderSelectedTargetInspector();
      return;
    }

    if (!filtered.some((t) => t.id === selectedRaidTargetId)) {
      selectedRaidTargetId = filtered[0].id;
    }

    grid.innerHTML = filtered
      .map((t) => {
        const best = getBestEntryForTarget(t, selectedRaidWb);
        const isSelected = t.id === selectedRaidTargetId;
        let bestText = 'Higher WB needed';
        let fireClass = '';
        if (best) {
          if (best.isFire) {
            bestText = `🔥 0 Sulfur (${best.lgf || 50} LGF Fire)`;
            fireClass = ' is-fire';
          } else {
            bestText = `⚡ Best: ${best.sulfur.toLocaleString()} Sulfur`;
          }
        }
        return `
          <div class="target-card ${isSelected ? 'selected' : ''}" data-target-id="${t.id}">
            <div class="target-card-top">
              <span class="target-tier-tag">${t.tier}</span>
              <span class="target-hp">${t.hp} HP</span>
            </div>
            <div class="target-name">${t.name}</div>
            <div class="target-best-sulfur${fireClass}">${bestText}</div>
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('.target-card').forEach((card) => {
      card.addEventListener('click', () => {
        selectedRaidTargetId = card.getAttribute('data-target-id');
        renderRaidTargets();
        renderSelectedTargetInspector();
      });
    });

    renderSelectedTargetInspector();
  }

  function renderSelectedTargetInspector() {
    const container = document.getElementById('selectedTargetInspector');
    if (!container) return;

    const target = DATA.raidTargets.find((t) => t.id === selectedRaidTargetId) || DATA.raidTargets[0];
    if (!target) return;

    const combos = getFilteredCombos(target, selectedRaidWb);
    const methods = getFilteredMethods(target, selectedRaidWb);
    const activeWbLabel = selectedRaidWb === 'All' ? 'All Tiers' : `Max ${selectedRaidWb}`;

    const combosHtml =
      combos.length > 0
        ? combos
            .map((c) => {
              const itemsText = (c.items || [])
                .map((it) => {
                  const tool = DATA.raidTools[it.toolId] || { shortName: it.toolId, name: it.toolId };
                  return `${it.qty}x ${tool.shortName || tool.name}`;
                })
                .join(' + ');
              const lgfNote = c.lgf ? `<span>LGF: <strong style="color:#fb923c">${c.lgf}</strong></span>` : '';
              return `
                <div class="combo-card">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                    <span class="combo-badge">${c.badge}</span>
                    ${c.savedSulfur > 0 ? `<span class="combo-save-pill">Saves ${c.savedSulfur.toLocaleString()} Sulfur</span>` : ''}
                  </div>
                  <div class="combo-title">${c.label}</div>
                  <div class="text-xs" style="color:#cbd5e1; font-family:var(--font-mono);">${itemsText}</div>
                  <div class="combo-stats">
                    <span>Sulfur: <strong style="color:var(--sulfur-yellow)">${c.sulfur.toLocaleString()}</strong></span>
                    <span>Charcoal: <strong>${(c.charcoal || 0).toLocaleString()}</strong></span>
                    ${lgfNote}
                    <span>Time: <strong>${formatRaidTime(c.timeSec)}</strong></span>
                  </div>
                  <div class="text-xs text-muted">${c.notes || ''}</div>
                  <div style="margin-top:auto; padding-top:6px;">
                    <button class="btn btn-sm btn-primary add-target-combo-btn" data-target="${target.id}" data-combo-idx="${c._origIdx}">
                      + Add Combo to Raid Plan
                    </button>
                  </div>
                </div>
              `;
            })
            .join('')
        : `<div class="text-xs text-muted" style="padding:10px; background:var(--bg-card); border-radius:6px; border:1px solid var(--border-subtle);">No mixed combos available at ${activeWbLabel} for ${target.name} — switch Workbench filter to All/T3 or use pure methods below.</div>`;

    const lowestSulfur = methods.length > 0 ? methods[0].sulfur : Infinity;
    const maxSulfur = methods.length > 0 ? Math.max(...methods.map((x) => Number(x.sulfur) || 0), 1) : 1;
    const methodsRows =
      methods.length > 0
        ? methods
            .map((m) => {
              const tool = DATA.raidTools[m.toolId] || { name: m.toolId, wb: '-' };
              const isCheapest = (m.sulfur || 0) === lowestSulfur;
              const methodSulfur = Number(m.sulfur) || 0;
              const barPct = methodSulfur <= 0 ? 0 : Math.max(4, Math.min(100, Math.round((methodSulfur / maxSulfur) * 100)));
              return `
                <tr class="${isCheapest ? 'method-best-row' : ''}">
                  <td style="font-weight:700; color:#fff;">${m.qty}x ${escapeHtml(tool.name)}</td>
                  <td style="color:${m.sulfur === 0 ? '#4ade80' : 'var(--sulfur-yellow)'}; font-weight:700;">
                    <div>${m.sulfur === 0 ? `0 Sulfur (${m.lgf || 0} LGF)` : m.sulfur.toLocaleString()}</div>
                    <div class="raid-cost-bar-track" title="${barPct}% of max sulfur method (${maxSulfur.toLocaleString()} S)">
                      <div class="raid-cost-bar-fill ${isCheapest ? 'is-best' : ''}" style="width:${barPct}%"></div>
                    </div>
                  </td>
                  <td>${formatRaidTime(m.timeSec)}</td>
                  <td><span class="target-tier-tag">${escapeHtml(tool.wb)}</span></td>
                  <td class="text-xs text-muted" style="font-family:var(--font-body)">${escapeHtml(m.notes || '')}</td>
                  <td>
                    <button class="btn btn-sm add-single-method-btn" data-target="${escapeHtml(target.id)}" data-method-idx="${m._origIdx}">
                      + Add
                    </button>
                  </td>
                </tr>
              `;
            })
            .join('')
        : `<tr><td colspan="6" class="text-xs text-muted">No practical boom/fire tools at ${escapeHtml(activeWbLabel)}. Try T2/T3.</td></tr>`;

    const softSideHtml = target.softSideNote
      ? `<div class="soft-side-callout"><strong>ℹ️ Eco / Soft-Side Note (Unranked):</strong> ${target.softSideNote}</div>`
      : '';

    container.innerHTML = `
      <div style="border-top:1px solid var(--border-subtle); padding-top:16px; margin-top:4px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
          <div>
            <h3 style="font-family:var(--font-display); font-size:18px; text-transform:uppercase; color:#fff;">
              ${target.name} <span class="text-green">(${target.hp} HP)</span>
            </h3>
            <span class="text-xs text-muted">${target.category} • Material: ${target.tier} • Filter: ${activeWbLabel}</span>
          </div>
          <button class="btn btn-sulfur btn-sm" id="addOptimalTargetBtn" data-target="${target.id}">
            ⚡ Add Optimal to Squad Plan
          </button>
        </div>

        <h4 class="text-xs text-muted" style="margin-bottom:8px; letter-spacing:0.06em;">RECOMMENDED SULFUR-SAVING COMBOS</h4>
        <div class="combo-grid">${combosHtml}</div>

        <h4 class="text-xs text-muted" style="margin-bottom:8px; letter-spacing:0.06em;">PURE SINGLE-TOOL COMPARISON</h4>
        <div style="overflow-x:auto;">
          <table class="data-table">
            <thead>
              <tr>
                <th>Boom / Fire Tool</th>
                <th>Sulfur</th>
                <th>Time</th>
                <th>WB</th>
                <th>Tactical Note</th>
                <th></th>
              </tr>
            </thead>
            <tbody>${methodsRows}</tbody>
          </table>
        </div>
        ${softSideHtml}
      </div>
    `;

    container.querySelector('#addOptimalTargetBtn')?.addEventListener('click', () => {
      addRaidQueueItem(target.id, 1, 'combo');
    });

    container.querySelectorAll('.add-target-combo-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cIdx = Number(btn.getAttribute('data-combo-idx'));
        addRaidQueueItem(target.id, 1, `combo:${cIdx}`);
      });
    });

    container.querySelectorAll('.add-single-method-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mIdx = Number(btn.getAttribute('data-method-idx'));
        addRaidQueueItem(target.id, 1, `method:${mIdx}`);
      });
    });
  }

  function addRaidQueueItem(targetId, qty, mode) {
    const cleanQty = Math.max(1, Math.min(99, Number(qty) || 1));
    const existing = appState.raidQueue.find((item) => item.targetId === targetId && item.mode === mode);
    if (existing) {
      existing.qty += cleanQty;
    } else {
      appState.raidQueue.push({ targetId, qty: cleanQty, mode });
    }
    renderRaidPlanner();
    renderRaidStashReadiness();
    syncStateToServer();
  }

  function changeRaidQueueQty(idx, delta) {
    const item = appState.raidQueue[idx];
    if (!item) return;
    const next = (Number(item.qty) || 1) + delta;
    if (next <= 0) {
      appState.raidQueue.splice(idx, 1);
    } else {
      item.qty = Math.min(99, next);
    }
    renderRaidPlanner();
    renderRaidStashReadiness();
    syncStateToServer();
  }

  function resolveQueueItemLoadout(item) {
    const target = DATA.raidTargets.find((t) => t.id === item.targetId);
    if (!target) return null;

    const qty = Math.max(1, Number(item.qty) || 1);
    const mode = item.mode || 'combo';
    const validMethods = getFilteredMethods(target, 'All');
    const validCombos = getFilteredCombos(target, 'All');

    let sulfur = 0;
    let charcoal = 0;
    let lgf = 0;
    let metal = 0;
    let pipes = 0;
    let techTrash = 0;
    let timeSec = 0;
    let chosenLabel = '';
    const toolCounts = {};

    const applyMethod = (m) => {
      const tool = DATA.raidTools[m.toolId] || { name: m.toolId };
      sulfur = m.sulfur || 0;
      charcoal = m.charcoal || 0;
      lgf = m.lgf || 0;
      metal = m.metal || 0;
      pipes = m.pipes || 0;
      techTrash = m.techTrash || 0;
      timeSec = m.timeSec || 20;
      chosenLabel = `${m.qty}x ${tool.shortName || tool.name}`;
      toolCounts[m.toolId] = m.qty;
    };

    const applyCombo = (c) => {
      sulfur = c.sulfur || 0;
      charcoal = c.charcoal || 0;
      lgf = c.lgf || 0;
      timeSec = c.timeSec || 20;
      chosenLabel = c.label;
      (c.items || []).forEach((it) => {
        const tool = DATA.raidTools[it.toolId] || {};
        toolCounts[it.toolId] = (toolCounts[it.toolId] || 0) + it.qty;
        metal += (tool.metal || 0) * it.qty;
        pipes += (tool.pipes || 0) * it.qty;
        techTrash += (tool.techTrash || 0) * it.qty;
      });
    };

    if (mode.startsWith('combo:')) {
      const idx = Number(mode.split(':')[1]);
      const c = (target.combos || [])[idx] || validCombos[0];
      if (c) applyCombo(c);
    } else if (mode.startsWith('method:')) {
      const idx = Number(mode.split(':')[1]);
      const m = (target.methods || [])[idx] || validMethods[0];
      if (m) applyMethod(m);
    } else if (mode === 'explo_only') {
      const explo = validMethods.find((m) => m.toolId === 'explo_ammo');
      if (explo) applyMethod(explo);
      else if (validMethods[0]) applyMethod(validMethods[0]);
    } else if (mode === 'cheapest_single') {
      if (validMethods[0]) applyMethod(validMethods[0]);
    } else if (mode === 'fastest') {
      const sortedFast = [...validMethods].sort((a, b) => (a.timeSec || 999) - (b.timeSec || 999));
      if (sortedFast[0]) applyMethod(sortedFast[0]);
    } else if (mode === 't1') {
      const t1Combo = validCombos.find((c) =>
        (c.items || []).every((it) => (WB_RANK[(DATA.raidTools[it.toolId] || {}).wb] || 3) <= 2)
      );
      const t1Method =
        validMethods.find((m) => ['molotov', 'satchel', 'beancan', 'flamethrower', 'hv_rocket'].includes(m.toolId)) ||
        validMethods[0];
      if (t1Combo && (!t1Method || t1Combo.sulfur <= t1Method.sulfur)) {
        applyCombo(t1Combo);
      } else if (t1Method) {
        applyMethod(t1Method);
      }
    } else {
      // 'combo' default: pick lowest sulfur between best combo and cheapest single boom/fire
      const bestCombo = validCombos[0];
      const bestMethod = validMethods[0];
      if (bestCombo && (!bestMethod || bestCombo.sulfur <= bestMethod.sulfur + 25)) {
        applyCombo(bestCombo);
      } else if (bestMethod) {
        applyMethod(bestMethod);
      }
    }

    const scaledToolCounts = {};
    Object.entries(toolCounts).forEach(([id, count]) => {
      scaledToolCounts[id] = count * qty;
    });

    return {
      target,
      chosenLabel,
      totalSulfur: sulfur * qty,
      totalCharcoal: charcoal * qty,
      totalLgf: lgf * qty,
      totalMetal: metal * qty,
      totalPipes: pipes * qty,
      totalTechTrash: techTrash * qty,
      totalTimeSec: timeSec * qty,
      toolCounts: scaledToolCounts
    };
  }

  let raidFurnaceCount = 2;

  function formatDurationCompact(totalSec) {
    const s = Math.max(0, Math.round(Number(totalSec) || 0));
    if (s <= 0) return '0s';
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${rem}s`;
    return `${rem}s`;
  }

  function renderRaidCraftChain(shoppingListArg) {
    const craftChainBox = document.getElementById('raidCraftChainBox');
    if (!craftChainBox) return;
    if (!appState.raidQueue || appState.raidQueue.length === 0) {
      craftChainBox.innerHTML = '';
      return;
    }

    const shoppingList = shoppingListArg || getQueuedShoppingRequirements().reqTools || {};
    const RAID_CRAFT_RECIPES = {
      c4: { explosives: 20, gpDirect: 0, craftSec: 7.5 },
      rocket: { explosives: 10, gpDirect: 150, craftSec: 2.5 },
      explo_ammo: { explosives: 0, gpDirect: 10, craftSec: 0.375 },
      satchel: { explosives: 0, gpDirect: 240, craftSec: 3.75 },
      beancan: { explosives: 0, gpDirect: 60, craftSec: 3.75 },
      hv_rocket: { explosives: 0, gpDirect: 100, craftSec: 2.5 },
      incen_rocket: { explosives: 1, gpDirect: 250, craftSec: 2.5 },
      f1_grenade: { explosives: 0, gpDirect: 30, craftSec: 3.75 }
    };
    const CRAFT_BOOM_STASH_KEYS = new Set([
      'c4',
      'rocket',
      'explo_ammo',
      'satchel',
      'beancan',
      'hv_rocket',
      'incen_rocket'
    ]);
    const parseWbRank = (wbStr) => {
      const s = String(wbStr || '').toUpperCase();
      if (s.includes('T3')) return 3;
      if (s.includes('T2')) return 2;
      if (s.includes('T1')) return 1;
      return 0;
    };
    const stash = appState.raidStash || DEFAULT_RAID_STASH;
    const useMixingTable = Boolean(document.getElementById('raidMixingTableCb')?.checked ?? true);

    let maxQueuedWbRank = 0;
    let maxNetWbRank = 0;
    let netExplosives = 0;
    let netDirectGp = 0;
    let netSulfur = 0;
    let netLgf = 0;
    let netMetal = 0;
    let netPipes = 0;
    let netTechTrash = 0;
    let netBoomCraftSec = 0;
    const netBoomPills = [];

    Object.entries(shoppingList).forEach(([toolId, count]) => {
      const grossQty = Math.max(0, Math.round(Number(count) || 0));
      if (grossQty <= 0) return;
      const tool = DATA.raidTools[toolId] || { shortName: toolId, name: toolId, color: '#eab308' };
      maxQueuedWbRank = Math.max(maxQueuedWbRank, parseWbRank(tool.wb));

      const craftedInStash = CRAFT_BOOM_STASH_KEYS.has(toolId)
        ? Math.max(0, Math.floor(Number(stash[toolId]) || 0))
        : 0;
      const netQty = Math.max(0, grossQty - craftedInStash);
      if (netQty <= 0) return;

      maxNetWbRank = Math.max(maxNetWbRank, parseWbRank(tool.wb));
      const recipe = RAID_CRAFT_RECIPES[toolId] || { explosives: 0, gpDirect: 0, craftSec: 2.5 };
      netExplosives += (recipe.explosives || 0) * netQty;
      netDirectGp += (recipe.gpDirect || 0) * netQty;
      netBoomCraftSec += (recipe.craftSec || 2.5) * netQty;
      netSulfur += (tool.sulfur || 0) * netQty;
      netLgf += (tool.lgf || 0) * netQty;
      netMetal += (tool.metal || 0) * netQty;
      netPipes += (tool.pipes || 0) * netQty;
      netTechTrash += (tool.techTrash || 0) * netQty;

      netBoomPills.push(
        `<span style="display:inline-flex; align-items:center; gap:4px; padding:2px 8px; border-radius:4px; background:rgba(15,23,42,0.85); border:1px solid ${safeCssColor(tool.color, '#eab308')}; color:#fff; font-family:var(--font-mono); font-size:11px; font-weight:700;">${netQty}× ${escapeHtml(tool.shortName || tool.name)}</span>`
      );
    });

    const netGp = netExplosives * 50 + netDirectGp;
    const handCharcoal = netGp * 3;
    const mixCharcoal = netGp * 2;
    const netCharcoal = useMixingTable ? mixCharcoal : handCharcoal;
    const charcoalSaved = useMixingTable ? handCharcoal - mixCharcoal : 0;
    const queuedWbTier = maxQueuedWbRank >= 3 ? 'T3' : maxQueuedWbRank === 2 ? 'T2' : maxQueuedWbRank === 1 ? 'T1' : 'T1';
    const netWbTier = maxNetWbRank >= 3 ? 'T3' : maxNetWbRank === 2 ? 'T2' : maxNetWbRank === 1 ? 'T1' : 'Ready';

    const fCount = Math.max(1, Number(raidFurnaceCount) || 2);
    const smeltedInStash = Math.max(0, Math.floor(Number(stash.sulfur) || 0));
    const sulfurToSmelt = Math.max(0, netSulfur - smeltedInStash);
    const largeMin = sulfurToSmelt / (120 * fCount);
    const elecMin = sulfurToSmelt / (40 * fCount);
    const smallMin = sulfurToSmelt / (24 * fCount);
    const woodForFurnace = Math.ceil(sulfurToSmelt * 1.25);
    const woodCharcoalYield = Math.round(sulfurToSmelt * 0.9375);
    const charDiff = netCharcoal - woodCharcoalYield;
    const extraWoodForChar = charDiff > 0 ? Math.ceil(charDiff / 0.75) : 0;
    const gpBatches = Math.ceil(netGp / 10);
    const gpSec = gpBatches * (useMixingTable ? 1.0 : 0.5);
    const explSec = netExplosives * 1.25;
    const totalCraftSec = gpSec + explSec + netBoomCraftSec;
    const fPresets = [1, 2, 3, 6]
      .map(
        (n) =>
          `<button type="button" class="filter-pill raid-furnace-cnt-btn ${fCount === n ? 'active' : ''}" data-fcnt="${n}" style="padding:1px 7px; font-size:10.5px;">${n}×</button>`
      )
      .join('');

    craftChainBox.innerHTML = `
      <div class="craft-chain-card">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
          <div style="font-family:var(--font-display); font-weight:700; color:var(--sulfur-yellow); letter-spacing:0.04em;">
            ⚒️ NET CRAFT CHAIN ${netBoomPills.length === 0 ? '— ALL CRAFTED!' : ''}
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; font-family:var(--font-mono); font-size:11px;">
            <span style="padding:2px 7px; border-radius:4px; background:rgba(56,189,248,0.14); border:1px solid rgba(56,189,248,0.4); color:#bae6fd;">
              Bench: <strong>${escapeHtml(queuedWbTier)}</strong>${netBoomPills.length > 0 && netWbTier !== queuedWbTier ? ` (Net: ${escapeHtml(netWbTier)})` : ''}
            </span>
            <span style="padding:2px 7px; border-radius:4px; background:${useMixingTable ? 'rgba(34,197,94,0.14)' : 'rgba(251,146,60,0.14)'}; border:1px solid ${useMixingTable ? 'rgba(34,197,94,0.4)' : 'rgba(251,146,60,0.4)'}; color:${useMixingTable ? '#86efac' : '#fdba74'};">
              ${useMixingTable ? '🧪 Mixing Table 1.0× GP' : '🛠️ Hand Craft 1.5× GP'}
            </span>
          </div>
        </div>
        ${
          netBoomPills.length > 0
            ? `<div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:10px;">
                 <span style="font-size:11px; color:var(--text-muted); font-family:var(--font-mono);">Still to craft:</span>
                 ${netBoomPills.join('')}
               </div>
               <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(150px, 1fr)); gap:8px; font-family:var(--font-mono); font-size:11.5px; color:#e2e8f0;">
                 <div>Explosives: <strong style="color:#84cc16;">${netExplosives.toLocaleString()}</strong></div>
                 <div>Gunpowder: <strong style="color:#cbd5e1;">${netGp.toLocaleString()}</strong></div>
                 <div>Sulfur: <strong style="color:var(--sulfur-yellow);">${netSulfur.toLocaleString()}</strong></div>
                 <div>Charcoal: <strong style="color:#f8fafc;">${netCharcoal.toLocaleString()}</strong>${charcoalSaved > 0 ? ` <span style="color:#4ade80; font-size:10.5px;">(−${charcoalSaved.toLocaleString()} saved)</span>` : ''}</div>
                 <div>LGF / Metal: <strong>${netLgf.toLocaleString()}</strong> / <strong>${netMetal.toLocaleString()}</strong></div>
                 <div>Pipes / Tech: <strong>${netPipes}</strong> / <strong>${netTechTrash}</strong></div>
               </div>
               <div class="raid-smelt-planner">
                 <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                   <span style="font-size:11px; font-family:var(--font-mono); font-weight:700; color:#93c5fd;">🔥 SMELTING &amp; T3 CRAFT-TIME PLANNER (${sulfurToSmelt.toLocaleString()} Sulfur ore to smelt)</span>
                   <div style="display:flex; align-items:center; gap:5px; font-size:10.5px; color:var(--text-muted);">
                     <span>Furnaces:</span>
                     ${fPresets}
                   </div>
                 </div>
                 <div class="raid-smelt-grid">
                   <div class="raid-smelt-cell">
                     <strong style="color:#fdba74;">🔥 ${fCount}× Large Furnace</strong><br/>
                     Time: <strong style="color:#fff;">${formatDurationCompact(largeMin * 60)}</strong><br/>
                     Wood: <strong>${woodForFurnace.toLocaleString()}</strong> → yields ${woodCharcoalYield.toLocaleString()} Char
                   </div>
                   <div class="raid-smelt-cell">
                     <strong style="color:#38bdf8;">⚡ ${fCount}× Electric Furnace</strong><br/>
                     Time: <strong style="color:#fff;">${formatDurationCompact(elecMin * 60)}</strong> (${fCount * 3} RW)<br/>
                     <span style="color:#fca5a5;">0 Wood / 0 Charcoal produced!</span>
                   </div>
                   <div class="raid-smelt-cell">
                     <strong style="color:#cbd5e1;">🪨 ${fCount}× Small Furnace</strong><br/>
                     Time: <strong style="color:#fff;">${formatDurationCompact(smallMin * 60)}</strong><br/>
                     Charcoal Balance: ${charDiff > 0 ? `<span style="color:#fbbf24;">−${charDiff.toLocaleString()} (+${extraWoodForChar.toLocaleString()} wood)</span>` : `<span style="color:#4ade80;">+${Math.abs(charDiff).toLocaleString()} surplus</span>`}
                   </div>
                   <div class="raid-smelt-cell">
                     <strong style="color:#c4b5fd;">⏱️ Est. Bench Craft Time</strong><br/>
                     Total: <strong style="color:#fff;">${formatDurationCompact(totalCraftSec)}</strong><br/>
                     GP ${formatDurationCompact(gpSec)} • Expl ${formatDurationCompact(explSec)} • Boom ${formatDurationCompact(netBoomCraftSec)}
                   </div>
                 </div>
               </div>`
            : `<div style="font-size:11.5px; color:#4ade80; font-family:var(--font-mono);">
                 ✅ Already-crafted boom in your Stash covers 100% of the queued targets (0 Explosives / 0 GP / 0 Sulfur remaining to craft).
               </div>`
        }
      </div>
    `;

    craftChainBox.querySelectorAll('.raid-furnace-cnt-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        raidFurnaceCount = Math.max(1, parseInt(btn.getAttribute('data-fcnt'), 10) || 2);
        renderRaidCraftChain(shoppingList);
      });
    });
  }

  function renderRaidPlanner() {
    const queueContainer = document.getElementById('raidQueueContainer');
    const summaryContainer = document.getElementById('raidTotalSummary');
    const nodeContainer = document.getElementById('sulfurNodeBreakdown');
    if (!queueContainer || !summaryContainer || !nodeContainer) return;

    if (!appState.raidQueue || appState.raidQueue.length === 0) {
      queueContainer.innerHTML =
        '<div class="text-muted text-sm" style="padding:14px; text-align:center; border:1px dashed var(--border-subtle); border-radius:6px;">No targets queued. Click any structure on the left or use + Add above.</div>';
      summaryContainer.innerHTML = '';
      nodeContainer.innerHTML = '';
      renderRaidCraftChain({});
      if (typeof renderRaidStashReadiness === 'function') renderRaidStashReadiness();
      return;
    }

    let grandSulfur = 0;
    let grandCharcoal = 0;
    let grandLgf = 0;
    let grandMetal = 0;
    let grandPipes = 0;
    let grandTechTrash = 0;
    let grandTimeSec = 0;
    const shoppingList = {};

    const rowsHtml = appState.raidQueue
      .map((item, idx) => {
        const res = resolveQueueItemLoadout(item);
        if (!res) return '';

        grandSulfur += res.totalSulfur;
        grandCharcoal += res.totalCharcoal;
        grandLgf += res.totalLgf;
        grandMetal += res.totalMetal;
        grandPipes += res.totalPipes;
        grandTechTrash += res.totalTechTrash;
        grandTimeSec += res.totalTimeSec;

        Object.entries(res.toolCounts).forEach(([tId, count]) => {
          shoppingList[tId] = (shoppingList[tId] || 0) + count;
        });

        const cleanQty = Math.max(1, Number(item.qty) || 1);
        const modeOptions = [
          { value: 'combo', label: '⚡ Optimal' },
          { value: 'explo_only', label: '🔫 Explo Ammo' },
          { value: 'cheapest_single', label: '💰 Cheapest Single' },
          { value: 'fastest', label: '⏱️ Fastest' },
          { value: 't1', label: '🔧 Max T1/T2' }
        ];
        const currentMode = String(item.mode || 'combo');
        const hasStdMode = modeOptions.some((o) => o.value === currentMode);
        const modeSelectHtml = `
          <select class="select queue-mode-select" data-idx="${idx}" aria-label="Loadout mode">
            ${!hasStdMode ? `<option value="${escapeHtml(currentMode)}" selected>📌 ${escapeHtml(res.chosenLabel || currentMode)}</option>` : ''}
            ${modeOptions.map((o) => `<option value="${o.value}" ${o.value === currentMode ? 'selected' : ''}>${escapeHtml(o.label)}</option>`).join('')}
          </select>
        `;
        return `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; padding:10px 12px; background:var(--bg-card); border:1px solid var(--border-subtle); border-radius:6px;">
            <div style="min-width:0; flex:1;">
              <div style="font-weight:700; color:#fff; font-size:14px; display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <span>${escapeHtml(res.target.name)}</span>
                <span class="queue-qty-stepper">
                  <button class="queue-qty-btn raid-qty-dec" data-idx="${idx}" title="Decrease quantity">-</button>
                  <span class="queue-qty-num">${cleanQty}x</span>
                  <button class="queue-qty-btn raid-qty-inc" data-idx="${idx}" title="Increase quantity">+</button>
                </span>
                ${modeSelectHtml}
              </div>
              <div class="text-xs text-muted" style="margin-top:3px;">
                Loadout: <span style="color:var(--sulfur-yellow)">${escapeHtml(res.chosenLabel)}</span>
                • ${formatRaidTime(res.totalTimeSec)}
              </div>
            </div>
            <div style="display:flex; align-items:center; gap:10px; flex-shrink:0;">
              <div style="text-align:right; font-family:var(--font-mono);">
                <div style="color:${res.totalSulfur === 0 ? '#4ade80' : 'var(--sulfur-yellow)'}; font-weight:700; font-size:13px;">
                  ${res.totalSulfur === 0 ? `${res.totalLgf} LGF` : `${res.totalSulfur.toLocaleString()} S`}
                </div>
                <div class="text-xs text-muted">${res.totalCharcoal.toLocaleString()} Char</div>
              </div>
              <button class="btn btn-sm btn-danger remove-raid-queue-btn" data-idx="${idx}" title="Remove">✕</button>
            </div>
          </div>
        `;
      })
      .join('');

    queueContainer.innerHTML = rowsHtml;

    queueContainer.querySelectorAll('.queue-mode-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        const idx = Number(sel.getAttribute('data-idx'));
        const qItem = appState.raidQueue[idx];
        if (!qItem) return;
        qItem.mode = sel.value || 'combo';
        renderRaidPlanner();
        renderRaidStashReadiness();
        syncStateToServer();
      });
    });
    queueContainer.querySelectorAll('.raid-qty-dec').forEach((btn) => {
      btn.addEventListener('click', () => changeRaidQueueQty(Number(btn.getAttribute('data-idx')), -1));
    });
    queueContainer.querySelectorAll('.raid-qty-inc').forEach((btn) => {
      btn.addEventListener('click', () => changeRaidQueueQty(Number(btn.getAttribute('data-idx')), 1));
    });
    queueContainer.querySelectorAll('.remove-raid-queue-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-idx'));
        appState.raidQueue.splice(idx, 1);
        renderRaidPlanner();
    renderRaidStashReadiness();
        syncStateToServer();
      });
    });

    const shoppingPills = Object.entries(shoppingList)
      .filter(([, count]) => count > 0)
      .map(([toolId, count]) => {
        const tool = DATA.raidTools[toolId] || { shortName: toolId, name: toolId, color: '#eab308' };
        return `<span style="display:inline-flex; align-items:center; gap:6px; padding:6px 12px; background:var(--bg-card); border:1px solid ${tool.color || '#eab308'}; border-radius:5px; font-family:var(--font-mono); font-weight:700; color:#fff;">
          ${count}x ${tool.shortName || tool.name}
        </span>`;
      })
      .join('');

    summaryContainer.innerHTML = `
      <div style="margin-bottom:14px;">
        <div class="text-xs text-muted" style="margin-bottom:6px; letter-spacing:0.05em;">EXPLOSIVES &amp; FIRE SHOPPING LIST (${formatRaidTime(grandTimeSec)} EST. BREACH)</div>
        <div style="display:flex; flex-wrap:wrap; gap:8px;">${shoppingPills}</div>
      </div>

      <div class="resource-grid">
        <div class="resource-box highlight-sulfur">
          <div class="resource-val text-sulfur">${grandSulfur.toLocaleString()}</div>
          <div class="resource-label">Total Sulfur</div>
        </div>
        <div class="resource-box">
          <div class="resource-val">${grandCharcoal.toLocaleString()}</div>
          <div class="resource-label">Charcoal</div>
        </div>
        <div class="resource-box">
          <div class="resource-val">${grandLgf.toLocaleString()}</div>
          <div class="resource-label">Low Grade</div>
        </div>
        <div class="resource-box">
          <div class="resource-val">${grandMetal.toLocaleString()}</div>
          <div class="resource-label">Metal Frags</div>
        </div>
        <div class="resource-box">
          <div class="resource-val">${grandPipes} / ${grandTechTrash}</div>
          <div class="resource-label">Pipes / Tech</div>
        </div>
      </div>
    `;

    // Farming & Furnace Breakdown (1 Sulfur Node = 300 Sulfur Ore = 300 Smelted Sulfur; Basic +20% = 360; Adv +35% = 405; Pure +50% = 450)
    const nodesNormal = Math.ceil(grandSulfur / 300);
    const nodesBasicTea = Math.ceil(grandSulfur / 360);
    const nodesAdvTea = Math.ceil(grandSulfur / 405);
    const nodesPureTea = Math.ceil(grandSulfur / 450);
    const gpNeeded = Math.floor(grandSulfur * 0.45);
    const electricFurnaces = Math.max(1, Math.min(18, Math.ceil(grandSulfur / 1800)));
    const cookMins = grandSulfur > 0 ? Math.max(1, Math.ceil((grandSulfur / (electricFurnaces * 60)))) : 0;

    nodeContainer.innerHTML = `
      <div style="margin-top:14px; padding:12px; background:rgba(234,179,8,0.06); border:1px solid rgba(234,179,8,0.25); border-radius:6px;">
        <div class="text-xs" style="color:var(--sulfur-yellow); font-weight:700; margin-bottom:6px; letter-spacing:0.05em;">⛏️ FARMING &amp; SMELTING LOGISTICS</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(175px, 1fr)); gap:8px; font-family:var(--font-mono); font-size:12px;">
          <div>No Tea (300/node): <strong style="color:#fff">${nodesNormal} Sulfur Nodes</strong></div>
          <div>Basic Ore Tea +20% (360): <strong style="color:#93c5fd">${nodesBasicTea} Nodes</strong></div>
          <div>Adv. Ore Tea +35% (405): <strong style="color:#c084fc">${nodesAdvTea} Nodes</strong></div>
          <div>Pure Ore Tea +50% (450): <strong class="text-green">${nodesPureTea} Sulfur Nodes</strong></div>
          <div>Smelt (~${electricFurnaces} Elec. Furnaces): <strong>${grandSulfur > 0 ? `~${cookMins}m` : '0m'}</strong></div>
          <div>Est. Gunpowder Batch: <strong>~${gpNeeded.toLocaleString()} GP</strong></div>
        </div>
      </div>
    `;

    renderRaidCraftChain(shoppingList);

    if (typeof renderRaidStashReadiness === 'function') renderRaidStashReadiness();
  }

  function solveCustomRemainingHp() {
    const targetId = document.getElementById('customHpTargetSelect')?.value || 'sheet_metal_door';
    const remainingHpRaw = Number(document.getElementById('customHpInput')?.value) || 0;
    const resultEl = document.getElementById('customHpResult');
    if (!resultEl) return;

    const target = DATA.raidTargets.find((t) => t.id === targetId);
    if (!target) return;

    const remainingHp = Math.min(target.hp, Math.max(1, remainingHpRaw));
    const ratio = remainingHp / target.hp;
    const validMethods = getFilteredMethods(target, 'All');

    // Pure single boom/fire tool finishes (NO melee tools!)
    const unitOptions = validMethods
      .filter((m) => Number(m.qty) > 0)
      .map((m) => {
        const tool = DATA.raidTools[m.toolId] || { name: m.toolId, sulfur: 0, lgf: 0, wb: '-' };
        const dmgPerUnit = target.hp / m.qty;
        const unitsNeeded = Math.max(1, Math.ceil(remainingHp / dmgPerUnit));
        const totalSulfur = unitsNeeded * (tool.sulfur || 0);
        const totalLgf = unitsNeeded * (m.toolId === 'flamethrower' ? 1 : m.toolId === 'molotov' ? 50 : (tool.lgf || 0));
        const totalTime = Math.max(2, Math.round(unitsNeeded * ((m.timeSec || 20) / m.qty)));
        return {
          toolId: m.toolId,
          toolName: tool.shortName || tool.name,
          wb: tool.wb,
          unitsNeeded,
          totalSulfur,
          totalLgf,
          totalTime
        };
      })
      .sort((a, b) => a.totalSulfur - b.totalSulfur || a.totalLgf - b.totalLgf || a.totalTime - b.totalTime);

    // Compute best mixed explosive sulfur-saver: 1..N heavy boom + fast finish boom/fire
    let bestMix = null;
    const heavyTools = ['c4', 'rocket', 'satchel'];
    const finishTools = ['explo_ammo', 'beancan', 'molotov'];

    heavyTools.forEach((hId) => {
      const hMethod = validMethods.find((m) => m.toolId === hId && Number(m.qty) > 0);
      if (!hMethod) return;
      const hDmg = target.hp / hMethod.qty;
      const hTool = DATA.raidTools[hId];
      if (!hTool || hDmg <= 0) return;
      const maxHeavy = Math.floor(remainingHp / hDmg);

      for (let hCount = 1; hCount <= maxHeavy; hCount++) {
        const hpLeft = remainingHp - hCount * hDmg;
        if (hpLeft <= 0.1) continue;
        finishTools.forEach((fId) => {
          const fMethod = validMethods.find((m) => m.toolId === fId && Number(m.qty) > 0);
          if (!fMethod) return;
          const fDmg = target.hp / fMethod.qty;
          const fTool = DATA.raidTools[fId];
          if (!fTool || fDmg <= 0) return;
          const fCount = Math.ceil(hpLeft / fDmg);
          const mixSulfur = hCount * (hTool.sulfur || 0) + fCount * (fTool.sulfur || 0);
          const mixTime = Math.round(
            hCount * ((hMethod.timeSec || 15) / hMethod.qty) + fCount * ((fMethod.timeSec || 15) / fMethod.qty)
          );
          if (!bestMix || mixSulfur < bestMix.sulfur || (mixSulfur === bestMix.sulfur && mixTime < bestMix.time)) {
            bestMix = {
              label: `${hCount}x ${hTool.shortName || hTool.name} + ${fCount}x ${fTool.shortName || fTool.name}`,
              sulfur: mixSulfur,
              time: mixTime
            };
          }
        });
      }
    });

    const bestPure = unitOptions[0];
    const showMixHighlight = bestMix && (!bestPure || bestMix.sulfur < bestPure.totalSulfur);

    const rowsHtml = unitOptions
      .map(
        (opt, i) => `
      <tr class="${i === 0 && !showMixHighlight ? 'method-best-row' : ''}">
        <td style="font-weight:700; color:#fff;">${opt.unitsNeeded}x ${opt.toolName}</td>
        <td style="color:${opt.totalSulfur === 0 ? '#4ade80' : 'var(--sulfur-yellow)'}; font-weight:700;">
          ${opt.totalSulfur === 0 ? `0 Sulfur (${opt.totalLgf} LGF)` : `${opt.totalSulfur.toLocaleString()} Sulfur`}
        </td>
        <td>${formatRaidTime(opt.totalTime)}</td>
        <td><span class="target-tier-tag">${opt.wb}</span></td>
      </tr>
    `
      )
      .join('');

    resultEl.innerHTML = `
      <div style="padding:12px; background:rgba(34,197,94,0.08); border:1px solid rgba(34,197,94,0.3); border-radius:6px;">
        <div style="font-family:var(--font-display); font-weight:700; color:#4ade80; margin-bottom:8px;">
          ⚡ Optimal Finish for ${target.name} @ ${remainingHp} / ${target.hp} HP (${Math.round(ratio * 100)}% HP):
        </div>
        ${
          showMixHighlight
            ? `<div style="margin-bottom:10px; padding:8px 10px; background:rgba(234,179,8,0.14); border:1px solid var(--sulfur-yellow); border-radius:4px; font-family:var(--font-mono); font-size:12px;">
                 🔥 <strong>BEST MIXED SULFUR-SAVER:</strong> ${bestMix.label} →
                 <strong style="color:var(--sulfur-yellow)">${bestMix.sulfur.toLocaleString()} Sulfur</strong> (${formatRaidTime(bestMix.time)})
               </div>`
            : ''
        }
        <table class="data-table">
          <thead><tr><th>Single Tool Finish</th><th>Sulfur</th><th>Time</th><th>WB</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>
    `;
  }

  function initRaidModule() {
    const quickTargetSelect = document.getElementById('quickAddTargetSelect');
    const customTargetSelect = document.getElementById('customHpTargetSelect');

    if (quickTargetSelect) {
      quickTargetSelect.innerHTML = DATA.raidTargets
        .map((t) => `<option value="${t.id}">${t.name} (${t.hp} HP)</option>`)
        .join('');
    }
    if (customTargetSelect) {
      customTargetSelect.innerHTML = DATA.raidTargets
        .map((t) => `<option value="${t.id}" ${t.id === 'sheet_metal_door' ? 'selected' : ''}>${t.name} (${t.hp} HP)</option>`)
        .join('');
    }

    document.querySelectorAll('#raidCategoryPills .filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('#raidCategoryPills .filter-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        selectedRaidCategory = pill.getAttribute('data-cat');
        renderRaidTargets();
      });
    });

    document.querySelectorAll('#raidWbPills .filter-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        document.querySelectorAll('#raidWbPills .filter-pill').forEach((p) => p.classList.remove('active'));
        pill.classList.add('active');
        selectedRaidWb = pill.getAttribute('data-wb') || 'All';
        renderRaidTargets();
      });
    });

    document.getElementById('raidTargetSearch')?.addEventListener('input', (e) => {
      raidTargetSearch = e.target.value || '';
      renderRaidTargets();
    });

    document.getElementById('quickAddRaidBtn')?.addEventListener('click', () => {
      const tId = document.getElementById('quickAddTargetSelect')?.value;
      const qty = Number(document.getElementById('quickAddQtyInput')?.value) || 1;
      const mode = document.getElementById('quickAddModeSelect')?.value || 'combo';
      if (tId) addRaidQueueItem(tId, qty, mode);
    });

    document.querySelectorAll('.raid-tpl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = btn.getAttribute('data-tpl');
        const templates = {
          stone_2x2: [
            { targetId: 'stone_wall', qty: 1, mode: 'combo' },
            { targetId: 'sheet_metal_door', qty: 2, mode: 'combo' }
          ],
          doors_heavy: [
            { targetId: 'garage_door', qty: 2, mode: 'combo' },
            { targetId: 'armored_door', qty: 1, mode: 'combo' }
          ],
          compound_push: [
            { targetId: 'high_ext_stone', qty: 1, mode: 'combo' },
            { targetId: 'auto_turret', qty: 2, mode: 'combo' },
            { targetId: 'garage_door', qty: 2, mode: 'combo' }
          ],
          silent_2x2: [
            { targetId: 'sheet_metal_door', qty: 2, mode: 'explo_only' },
            { targetId: 'garage_door', qty: 1, mode: 'explo_only' }
          ]
        };
        if (!templates[tpl]) return;
        appState.raidQueue = templates[tpl].map((x) => ({ ...x }));
        renderRaidPlanner();
        renderRaidStashReadiness();
        syncStateToServer();
        showTacticalToast(`Loaded "${btn.textContent.trim()}" raid template`);
      });
    });

    document.getElementById('clearRaidQueueBtn')?.addEventListener('click', () => {
      appState.raidQueue = [];
      renderRaidPlanner();
    renderRaidStashReadiness();
      syncStateToServer();
    });

    document.getElementById('discordRaidPlanBtn')?.addEventListener('click', () => {
      if (!appState.raidQueue || appState.raidQueue.length === 0) return;
      let totalS = 0;
      let totalChar = 0;
      let totalLgf = 0;
      const totalsMap = {};
      const lines = appState.raidQueue
        .map((item) => {
          const res = resolveQueueItemLoadout(item);
          if (!res) return '';
          totalS += res.totalSulfur;
          totalChar += res.totalCharcoal;
          totalLgf += res.totalLgf;
          Object.entries(res.toolCounts).forEach(([tId, c]) => {
            totalsMap[tId] = (totalsMap[tId] || 0) + c;
          });
          return `• **${item.qty}x ${res.target.name}** → ${res.chosenLabel} (${res.totalSulfur === 0 ? `${res.totalLgf} LGF` : `**${res.totalSulfur.toLocaleString()} Sulfur**`})`;
        })
        .filter(Boolean);

      const carryList = Object.entries(totalsMap)
        .filter(([, c]) => c > 0)
        .map(([tId, c]) => `${c}x ${(DATA.raidTools[tId] || {}).shortName || tId}`)
        .join(' + ');

      const discordMsg =
        `💣 **RAID PLAN — ${appState.squadName}**\n` +
        `${lines.join('\n')}\n` +
        `🎒 **Carry:** ${carryList}\n` +
        `💛 **Total:** **${totalS.toLocaleString()} Sulfur** (${Math.ceil(totalS / 300)} Nodes | ${Math.ceil(totalS / 450)} w/ Pure Ore Tea) • ${totalChar.toLocaleString()} Charcoal${totalLgf ? ` • ${totalLgf} LGF` : ''}`;

      navigator.clipboard?.writeText(discordMsg).catch(() => {});
      const btn = document.getElementById('discordRaidPlanBtn');
      if (btn) {
        const orig = btn.textContent;
        btn.textContent = '✓ Copied Discord Plan!';
        setTimeout(() => {
          btn.textContent = orig;
        }, 1800);
      }
    });

    document.getElementById('solveCustomHpBtn')?.addEventListener('click', solveCustomRemainingHp);
    document.getElementById('customHpTargetSelect')?.addEventListener('change', (e) => {
      const target = DATA.raidTargets.find((t) => t.id === e.target.value);
      const hpInput = document.getElementById('customHpInput');
      if (target && hpInput) {
        hpInput.max = target.hp;
        if (Number(hpInput.value) > target.hp) {
          hpInput.value = Math.max(1, Math.round(target.hp * 0.4));
        }
      }
      solveCustomRemainingHp();
    });
    solveCustomRemainingHp();
  }
  // =========================================================================
  // MODULE 1B: STASH & BOOM LIVE WINDOW/OCR SCANNER + READINESS ENGINE
  // =========================================================================
  const STASH_ITEM_META = {
    sulfur: { name: 'Sulfur', short: 'Sulf', color: '#facc15', sulfurEq: 1 },
    sulfur_ore: { name: 'Sulfur Ore', short: 'Ore', color: '#d97706', sulfurEq: 1 },
    gunpowder: { name: 'Gun Powder', short: 'GP', color: '#94a3b8', sulfurEq: 2 },
    explosives: { name: 'Explosives', short: 'Exp', color: '#84cc16', sulfurEq: 110 },
    c4: { name: 'C4', short: 'C4', color: '#f87171', sulfurEq: 2200 },
    rocket: { name: 'Rocket', short: 'Rkt', color: '#fb923c', sulfurEq: 1400 },
    explo_ammo: { name: 'Explosive 5.56', short: '5.56', color: '#60a5fa', sulfurEq: 25 },
    satchel: { name: 'Satchel Charge', short: 'Sat', color: '#a78bfa', sulfurEq: 480 },
    beancan: { name: 'Beancan Grenade', short: 'Bean', color: '#cbd5e1', sulfurEq: 120 },
    hv_rocket: { name: 'HV Rocket', short: 'HV', color: '#38bdf8', sulfurEq: 200 },
    incen_rocket: { name: 'Incen Rocket', short: 'Inc', color: '#f97316', sulfurEq: 610 },
    molotov: { name: 'Molotov', short: 'Mol', color: '#4ade80', sulfurEq: 0 },
    charcoal: { name: 'Charcoal', short: 'Char', color: '#64748b', sulfurEq: 0 },
    lgf: { name: 'Low Grade Fuel', short: 'LGF', color: '#f59e0b', sulfurEq: 0 }
  };

  const RAID_BOX_GRID_STORAGE_KEY = 'rust_companion_raid_box_grids_v1';
  let raidOcrWorkerPromise = null;
  let raidScannerImg = null;
  let raidScannerCropRect = null;
  let raidBoxGridRect = null;
  let raidDragMode = 'box'; // 'box' | 'inspect'
  let raidLiveStream = null;
  let raidLiveTimer = null;
  let raidLiveBusy = false;
  let raidLiveAutoLoadedGrid = false;
  let raidScannerZoomToBox = false;
  let raidGridFromPreset = false;
  let raidDragLockedViewRect = null;
  let raidLastLiveSig = '';
  let raidPrevBoxCanvas = null;
  let raidLastBoxSlot = null;
  let raidLastBoxSlotTags = []; // [{ row, col, key, qty }]
  let raidScannedHistory = [];

  async function ensureRaidOcrWorker(setStatus) {
    if (!raidOcrWorkerPromise) {
      raidOcrWorkerPromise = (async () => {
        setStatus('⏳ Loading in-browser Raid Stash OCR engine (first run downloads ~2MB)...');
        await loadScriptOnce('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
        if (!window.Tesseract) throw new Error('Tesseract failed to initialize.');
        const worker = await window.Tesseract.createWorker('eng');
        return worker;
      })().catch((err) => {
        raidOcrWorkerPromise = null;
        throw err;
      });
    }
    return raidOcrWorkerPromise;
  }

  function getRaidBoxGridDims() {
    const val = document.getElementById('raidScannerBoxLayoutSelect')?.value || '8x6';
    if (val === '6x4') return { rows: 4, cols: 6 };
    if (val === '6x1') return { rows: 1, cols: 6 };
    const [rStr, cStr] = val.split('x');
    return {
      rows: Math.max(1, parseInt(rStr, 10) || 8),
      cols: Math.max(1, parseInt(cStr, 10) || 6)
    };
  }

  /** Detect full-game widescreen frames (16:9 / 16:10 / 21:9) vs tight chest crops. */
  function isWidescreenGameFrame(dims) {
    if (!dims || !dims.w || !dims.h) return false;
    const aspect = dims.w / Math.max(1, dims.h);
    return dims.w >= 720 ? aspect >= 1.45 : aspect >= 1.58;
  }

  function getSavedRaidBoxGrids() {
    try {
      const raw = localStorage.getItem(RAID_BOX_GRID_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function saveRaidBoxGridNorm(layoutVal, rect, dims) {
    if (!layoutVal || !rect || !dims || !dims.w || !dims.h) return;
    if (rect.w < 20 || rect.h < 20) return;
    try {
      const saved = getSavedRaidBoxGrids();
      saved[layoutVal] = {
        rx: Math.max(0, Math.min(0.95, rect.x / dims.w)),
        ry: Math.max(0, Math.min(0.95, rect.y / dims.h)),
        rw: Math.max(0.04, Math.min(1, rect.w / dims.w)),
        rh: Math.max(0.04, Math.min(1, rect.h / dims.h))
      };
      localStorage.setItem(RAID_BOX_GRID_STORAGE_KEY, JSON.stringify(saved));
    } catch (_) {}
  }

  function clearSavedRaidBoxGridNorm(layoutVal) {
    if (!layoutVal) return;
    try {
      const saved = getSavedRaidBoxGrids();
      if (saved && Object.prototype.hasOwnProperty.call(saved, layoutVal)) {
        delete saved[layoutVal];
        localStorage.setItem(RAID_BOX_GRID_STORAGE_KEY, JSON.stringify(saved));
      }
    } catch (_) {}
  }

  /** Compute standard Rust 16:9 (height-scaled, horizontally centered) container bounds. */
  function computeRustDefaultBoxRect(dims, layoutVal) {
    const W = dims.w;
    const H = dims.h;
    const cell = H * 0.06315;
    const rightX = W * 0.5 + H * 0.1975;
    const bottomY = H * 0.8833;
    let raw;
    if (layoutVal === '6x1') {
      raw = { x: W * 0.5 - H * 0.211, y: H * 0.920, w: H * 0.394, h: H * 0.066 };
    } else {
      const rows = layoutVal === '5x6' ? 5 : layoutVal === '6x4' ? 4 : 8;
      const w = 6 * cell;
      const h = rows * cell;
      raw = { x: rightX, y: bottomY - h, w, h };
    }
    const w = Math.min(W, Math.max(24, raw.w));
    const h = Math.min(H, Math.max(24, raw.h));
    const x = Math.max(0, Math.min(W - w, raw.x));
    const y = Math.max(0, Math.min(H - h, raw.y));
    return { x, y, w, h };
  }

  /** Pre-load saved custom normalized grid (or standard Rust preset) onto canvas dims. */
  function applyPreloadedRaidBoxGrid(dims, opts = {}) {
    if (!dims || !dims.w || !dims.h) return null;
    const layoutVal = document.getElementById('raidScannerBoxLayoutSelect')?.value || '8x6';
    if (!opts.forcePreset) {
      const g = getSavedRaidBoxGrids()[layoutVal];
      if (g && g.rw >= 0.04 && g.rh >= 0.04 && g.rw <= 0.96 && g.rh <= 0.96) {
        const w = Math.max(24, Math.min(dims.w, g.rw * dims.w));
        const h = Math.max(24, Math.min(dims.h, g.rh * dims.h));
        raidBoxGridRect = {
          x: Math.max(0, Math.min(dims.w - w, g.rx * dims.w)),
          y: Math.max(0, Math.min(dims.h - h, g.ry * dims.h)),
          w,
          h
        };
        raidGridFromPreset = false;
        return { source: 'saved', layout: layoutVal };
      }
    }
    if (isWidescreenGameFrame(dims) || opts.isLive) {
      raidBoxGridRect = computeRustDefaultBoxRect(dims, layoutVal);
      raidGridFromPreset = true;
      return { source: 'preset', layout: layoutVal };
    }
    if (opts.forcePreset) {
      raidBoxGridRect = { x: 0, y: 0, w: dims.w, h: dims.h };
      raidGridFromPreset = true;
      return { source: 'preset', layout: layoutVal };
    }
    raidGridFromPreset = false;
    return null;
  }

  /** Compute active preview viewport in source pixels (zooms tightly into box when enabled). */
  function getRaidScannerViewRect(dims) {
    if (!dims || !dims.w || !dims.h) return { x: 0, y: 0, w: 0, h: 0, zoomed: false };
    if (raidDragLockedViewRect) return raidDragLockedViewRect;
    const box = raidBoxGridRect;
    const canZoom =
      box &&
      box.w >= 24 &&
      box.h >= 24 &&
      (box.w < dims.w * 0.72 || box.h < dims.h * 0.72);
    if (!raidScannerZoomToBox || !canZoom) {
      return { x: 0, y: 0, w: dims.w, h: dims.h, zoomed: false };
    }
    const padX = Math.max(20, Math.round(box.w * 0.16));
    const padTop = Math.max(24, Math.round(box.h * 0.14));
    const padBot = Math.max(16, Math.round(box.h * 0.08));
    const x0 = Math.max(0, Math.floor(box.x - padX));
    const y0 = Math.max(0, Math.floor(box.y - padTop));
    const x1 = Math.min(dims.w, Math.ceil(box.x + box.w + padX));
    const y1 = Math.min(dims.h, Math.ceil(box.y + box.h + padBot));
    return {
      x: x0,
      y: y0,
      w: Math.max(24, x1 - x0),
      h: Math.max(24, y1 - y0),
      zoomed: true
    };
  }

  /** Snap preset/rough container bounds locally to Rust dark slot-divider seams. */
  function snapRaidBoxGridToSlotSeams(srcCanvas, roughBox, rows, cols) {
    if (!srcCanvas || !roughBox || roughBox.w < 40 || roughBox.h < 40 || cols < 2) {
      return { rect: roughBox, snapped: false };
    }
    const W = srcCanvas.width;
    const H = srcCanvas.height;
    const cw = roughBox.w / cols;
    const ch = roughBox.h / rows;
    const maxShiftX = Math.max(4, Math.round(cw * 0.28));
    const maxShiftY = rows >= 2 ? Math.max(4, Math.round(ch * 0.28)) : 0;
    const padX = maxShiftX + 6;
    const padY = maxShiftY + 6;
    const sx0 = Math.max(0, Math.floor(roughBox.x - padX));
    const sy0 = Math.max(0, Math.floor(roughBox.y - padY));
    const sx1 = Math.min(W, Math.ceil(roughBox.x + roughBox.w + padX));
    const sy1 = Math.min(H, Math.ceil(roughBox.y + roughBox.h + padY));
    const rw = sx1 - sx0;
    const rh = sy1 - sy0;
    if (rw < 16 || rh < 16) return { rect: roughBox, snapped: false };

    const data = srcCanvas.getContext('2d', { willReadFrequently: true }).getImageData(sx0, sy0, rw, rh).data;
    const luma = new Float32Array(rw * rh);
    for (let i = 0; i < rw * rh; i++) {
      luma[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    }

    const scoreAxisShift = (isX, lineCount, baseCoord, stepPx, ortho0, ortho1) => {
      let score = 0;
      for (let k = 0; k <= lineCount; k++) {
        const pos = Math.round(baseCoord + k * stepPx - (isX ? sx0 : sy0));
        if (pos < 2 || pos >= (isX ? rw : rh) - 2) continue;
        let seamDark = 0;
        let samples = 0;
        for (let t = ortho0; t <= ortho1; t += 2) {
          const cur = isX ? luma[t * rw + pos] : luma[pos * rw + t];
          const prev = isX ? luma[t * rw + pos - 2] : luma[(pos - 2) * rw + t];
          const next = isX ? luma[t * rw + pos + 2] : luma[(pos + 2) * rw + t];
          const trough = (prev + next) * 0.5 - cur;
          if (trough > 2) seamDark += Math.min(18, trough);
          samples++;
        }
        score += seamDark / Math.max(1, samples);
      }
      return score / (lineCount + 1);
    };

    const bestAxisShift = (isX, lineCount, baseCoord, stepPx, ortho0, ortho1, maxShift) => {
      const baseScore = scoreAxisShift(isX, lineCount, baseCoord, stepPx, ortho0, ortho1);
      let bestDelta = 0;
      let bestScore = baseScore;
      for (let d = -maxShift; d <= maxShift; d++) {
        const s = scoreAxisShift(isX, lineCount, baseCoord + d, stepPx, ortho0, ortho1);
        if (s > bestScore) {
          bestScore = s;
          bestDelta = d;
        }
      }
      const delta = bestScore >= 2.2 && bestScore >= baseScore * 1.15 ? bestDelta : 0;
      return delta;
    };

    const y0 = Math.max(2, Math.round(roughBox.y - sy0));
    const y1 = Math.min(rh - 3, Math.round(roughBox.y + roughBox.h - sy0));
    const dx = bestAxisShift(true, cols, roughBox.x, cw, y0, y1, maxShiftX);

    const x0 = Math.max(2, Math.round(roughBox.x + dx - sx0));
    const x1 = Math.min(rw - 3, Math.round(roughBox.x + dx + roughBox.w - sx0));
    const dy = maxShiftY > 0 ? bestAxisShift(false, rows, roughBox.y, ch, x0, x1, maxShiftY) : 0;

    if (dx === 0 && dy === 0) return { rect: roughBox, snapped: false };
    return {
      snapped: true,
      rect: {
        x: Math.max(0, Math.min(W - roughBox.w, roughBox.x + dx)),
        y: Math.max(0, Math.min(H - roughBox.h, roughBox.y + dy)),
        w: roughBox.w,
        h: roughBox.h
      }
    };
  }

  function syncStashInputsFromState() {
    const stash = appState.raidStash || DEFAULT_RAID_STASH;
    document.querySelectorAll('#raidStashInputs input[data-stash-key]').forEach((inp) => {
      const k = inp.getAttribute('data-stash-key');
      if (document.activeElement !== inp) {
        inp.value = Math.max(0, Math.floor(Number(stash[k]) || 0));
      }
    });
  }

  function getStashTotals() {
    const raw = appState.raidStash || DEFAULT_RAID_STASH;
    const s = {};
    Object.keys(DEFAULT_RAID_STASH).forEach((k) => {
      s[k] = Math.max(0, Math.floor(Number(raw[k]) || 0));
    });
    const smeltedCraftPool = s.sulfur + s.gunpowder * 2 + s.explosives * 110;
    const withOreCraftPool = smeltedCraftPool + s.sulfur_ore;
    const craftedBoomSulfur =
      s.c4 * 2200 +
      s.rocket * 1400 +
      s.explo_ammo * 25 +
      s.satchel * 480 +
      s.beancan * 120 +
      s.hv_rocket * 200 +
      s.incen_rocket * 610;

    return {
      stash: s,
      smeltedCraftPool,
      withOreCraftPool,
      craftedBoomSulfur,
      totalReadySulfurEq: smeltedCraftPool + craftedBoomSulfur,
      totalWithOreSulfurEq: withOreCraftPool + craftedBoomSulfur
    };
  }

  function getQueuedShoppingRequirements() {
    const queue = appState.raidQueue || [];
    const reqTools = {};
    let planSulfur = 0;
    let planCharcoal = 0;
    let planLgf = 0;

    queue.forEach((item) => {
      const res = resolveQueueItemLoadout(item);
      if (!res) return;
      planSulfur += res.totalSulfur;
      planCharcoal += res.totalCharcoal;
      planLgf += res.totalLgf;
      Object.entries(res.toolCounts).forEach(([tId, count]) => {
        if (count > 0) reqTools[tId] = (reqTools[tId] || 0) + count;
      });
    });

    return { reqTools, planSulfur, planCharcoal, planLgf };
  }

  function renderRaidStashReadiness() {
    syncStashInputsFromState();
    const readinessEl = document.getElementById('raidStashReadiness');
    const affordEl = document.getElementById('raidAffordabilityGrid');
    if (!readinessEl || !affordEl) return;

    const includeUncooked = Boolean(document.getElementById('raidIncludeUncookedCb')?.checked ?? true);
    const useMixingTable = Boolean(document.getElementById('raidMixingTableCb')?.checked ?? true);
    const furnaceChoice = document.getElementById('raidFurnaceCountSelect')?.value || '6';
    const metrics = getStashTotals();
    const { stash, smeltedCraftPool, withOreCraftPool, craftedBoomSulfur, totalReadySulfurEq, totalWithOreSulfurEq } = metrics;
    const activeCraftPool = includeUncooked ? withOreCraftPool : smeltedCraftPool;
    const activeTotalSulfurEq = includeUncooked ? totalWithOreSulfurEq : totalReadySulfurEq;
    const { reqTools, planSulfur } = getQueuedShoppingRequirements();

    // Match already-crafted boom in stash against queued shopping list first
    let remainingBoomSulfurNeeded = 0;
    const remainingToolsText = [];
    const matchedBoomCounts = {};

    Object.entries(reqTools).forEach(([toolId, needQty]) => {
      const haveQty = Math.min(needQty, stash[toolId] || 0);
      matchedBoomCounts[toolId] = haveQty;
      const stillNeed = Math.max(0, needQty - haveQty);
      if (stillNeed > 0) {
        const tMeta = DATA.raidTools[toolId] || { sulfur: 0, shortName: toolId };
        remainingBoomSulfurNeeded += stillNeed * (tMeta.sulfur || 0);
        remainingToolsText.push(`${stillNeed}x ${tMeta.shortName || toolId}`);
      }
    });

    const spareBoomNotes = [];
    let spareBoomSulfur = 0;
    ['c4', 'rocket', 'explo_ammo', 'satchel', 'beancan', 'hv_rocket', 'incen_rocket'].forEach((tId) => {
      const extraQty = Math.max(0, (stash[tId] || 0) - (matchedBoomCounts[tId] || 0));
      if (extraQty > 0) {
        const tMeta = STASH_ITEM_META[tId];
        spareBoomSulfur += extraQty * tMeta.sulfurEq;
        spareBoomNotes.push(`${extraQty}x ${tMeta.name}`);
      }
    });

    const missingSulfurForPlan = Math.max(0, remainingBoomSulfurNeeded - activeCraftPool);
    const surplusCraftSulfur = Math.max(0, activeCraftPool - remainingBoomSulfurNeeded);
    const pct = planSulfur > 0 ? Math.min(100, Math.round(((planSulfur - missingSulfurForPlan) / planSulfur) * 100)) : 100;

    const nodesNeededNormal = Math.ceil(missingSulfurForPlan / 300);
    const nodesNeededTea = Math.ceil(missingSulfurForPlan / 450);

    // Charcoal math for turning Sulfur + included Ore into Gun Powder (Mixing Table: 1.0x vs Hand Craft: 1.5x)
    const charcoalPerSulfur = useMixingTable ? 1.0 : 1.5;
    const rawSulfurAvailable = stash.sulfur + (includeUncooked ? stash.sulfur_ore : 0);
    const craftNeededFromRaw = planSulfur > 0 ? Math.min(rawSulfurAvailable, Math.max(0, remainingBoomSulfurNeeded - stash.gunpowder * 2 - stash.explosives * 110)) : rawSulfurAvailable;
    const estCharcoalNeeded = Math.round(craftNeededFromRaw * charcoalPerSulfur);
    const charcoalSaved = useMixingTable ? Math.round(craftNeededFromRaw * 0.5) : 0;
    const charcoalGap = Math.max(0, estCharcoalNeeded - stash.charcoal);

    // Uncooked Sulfur Ore Smelting Time & Wood Calculation
    let smeltInfoHtml = '';
    let smeltTimerMeta = null;
    if (stash.sulfur_ore > 0) {
      let smeltLine = '';
      let freeCharcoalFromSmelt = 0;
      if (furnaceChoice.startsWith('large')) {
        const numLarge = parseInt(furnaceChoice.replace('large', ''), 10) || 1;
        // Vanilla Large Furnace: 5 ore slots (~180 Sulfur Ore/min = 3/s total), burns 1 Wood/2s -> ~6 Ore/Wood & ~0.75 Charcoal/Wood
        const smeltSec = Math.max(10, Math.round(stash.sulfur_ore / (numLarge * 3)));
        const mins = Math.max(1, Math.ceil(smeltSec / 60));
        const woodForOre = Math.ceil(stash.sulfur_ore / 6);
        freeCharcoalFromSmelt = Math.round(woodForOre * 0.75);
        const furnaceLabel = `${numLarge} Large Furnace${numLarge > 1 ? 's' : ''}`;
        smeltTimerMeta = { sec: smeltSec, label: `🔥 Smelt ${stash.sulfur_ore.toLocaleString()} Ore (${furnaceLabel})` };
        smeltLine = `<strong>${furnaceLabel}:</strong> ~${mins >= 60 ? `${Math.floor(mins/60)}h ${mins%60}m` : `${mins}m`} (${formatDuration(smeltSec)}) • Needs <strong>${woodForOre.toLocaleString()} Wood</strong> (creates <strong>+${freeCharcoalFromSmelt.toLocaleString()} Charcoal</strong>)`;
      } else {
        const numElec = parseInt(furnaceChoice, 10) || 6;
        // Vanilla Electric Furnace: 1 Sulfur Ore/sec = 60 Ore/min per furnace (0 Wood, 0 Charcoal)
        const smeltSec = Math.max(10, Math.round(stash.sulfur_ore / numElec));
        const mins = Math.max(1, Math.ceil(smeltSec / 60));
        const furnaceLabel = `${numElec} Elec. Furnace${numElec > 1 ? 's' : ''}`;
        smeltTimerMeta = { sec: smeltSec, label: `⚡ Smelt ${stash.sulfur_ore.toLocaleString()} Ore (${furnaceLabel})` };
        smeltLine = `<strong>${furnaceLabel}:</strong> ~${mins >= 60 ? `${Math.floor(mins/60)}h ${mins%60}m` : `${mins}m`} (${formatDuration(smeltSec)}) • <strong>0 Wood</strong> (produces 0 Charcoal)`;
      }

      const netCharcoalGap = Math.max(0, estCharcoalNeeded - stash.charcoal - freeCharcoalFromSmelt);
      const extraWoodForCharcoal = netCharcoalGap > 0 ? Math.ceil(netCharcoalGap / 0.75) : 0;

      smeltInfoHtml = `
        <div style="margin-top:8px; padding:7px 9px; border-radius:5px; background:rgba(217,119,6,0.12); border:1px solid rgba(217,119,6,0.35); font-size:11.5px; color:#fde68a; line-height:1.45;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <div>🪨 <strong>Uncooked Ore Smelt (${stash.sulfur_ore.toLocaleString()} Ore):</strong> ${smeltLine}</div>
            <button id="startSmeltTimerBtn" type="button" class="btn btn-sm" style="padding:2px 8px; font-size:11px; border-color:rgba(245,158,11,0.6); color:#fcd34d;">⏱️ Start Smelt Timer</button>
          </div>
          ${estCharcoalNeeded > 0 ? `<div style="margin-top:3px;">🔥 <strong>Charcoal for GP (${useMixingTable ? 'Mixing Table 1.0×' : 'Hand Craft 1.5×'}):</strong> Need ${estCharcoalNeeded.toLocaleString()} Charcoal${charcoalSaved > 0 ? ` <span style="color:#4ade80;">(−${charcoalSaved.toLocaleString()} saved)</span>` : ''} (have ${stash.charcoal.toLocaleString()}${freeCharcoalFromSmelt > 0 ? ` + ${freeCharcoalFromSmelt.toLocaleString()} from smelting` : ''})${netCharcoalGap > 0 ? ` → <strong style="color:#fb923c;">short ${netCharcoalGap.toLocaleString()} Charcoal (~${extraWoodForCharcoal.toLocaleString()} Wood)</strong>` : ' → <strong style="color:#4ade80;">Charcoal covered!</strong>'}</div>` : ''}
        </div>
      `;
    } else if (estCharcoalNeeded > 0 && rawSulfurAvailable > 0) {
      smeltInfoHtml = charcoalGap > 0
        ? `
        <div style="margin-top:6px; font-size:11.5px; color:#fb923c;">
          🔥 <strong>Charcoal for GP (${useMixingTable ? 'Mixing Table 1.0×' : 'Hand Craft 1.5×'}):</strong> Need <strong>${estCharcoalNeeded.toLocaleString()} Charcoal</strong>${charcoalSaved > 0 ? ` <span style="color:#4ade80;">(−${charcoalSaved.toLocaleString()} saved)</span>` : ''} for ${rawSulfurAvailable.toLocaleString()} Sulfur → short <strong>${charcoalGap.toLocaleString()} Charcoal</strong> ≈ ${Math.ceil(charcoalGap / 0.75).toLocaleString()} Wood.
        </div>
      `
        : `
        <div style="margin-top:6px; font-size:11.5px; color:#4ade80;">
          🔥 <strong>Charcoal for GP (${useMixingTable ? 'Mixing Table 1.0×' : 'Hand Craft 1.5×'}):</strong> Need ${estCharcoalNeeded.toLocaleString()} Charcoal${charcoalSaved > 0 ? ` (saves ${charcoalSaved.toLocaleString()} vs Hand Craft)` : ''} → covered by ${stash.charcoal.toLocaleString()} Charcoal in stash!
        </div>
      `;
    }

    let statusClass = 'readiness-banner';
    let headline = '';
    let subDetail = '';

    if (planSulfur <= 0) {
      statusClass += activeTotalSulfurEq > 0 ? ' is-ready' : '';
      headline = `⚡ Active Pool: <strong style="color:var(--sulfur-yellow)">${activeTotalSulfurEq.toLocaleString()} Sulfur Eq.</strong>`;
      subDetail = 'Queue targets in the Squad Raid Planner below to calculate your exact deficit & nodes missing.';
    } else if (missingSulfurForPlan === 0) {
      statusClass += ' is-ready';
      headline = `✅ READY FOR QUEUED RAID PLAN! <span style="color:#4ade80;">(+${surplusCraftSulfur.toLocaleString()} Surplus Craft Sulfur)</span>`;
      subDetail =
        includeUncooked && stash.sulfur_ore > 0 && remainingBoomSulfurNeeded > smeltedCraftPool
          ? `Includes <strong>${Math.min(stash.sulfur_ore, remainingBoomSulfurNeeded - smeltedCraftPool).toLocaleString()} Uncooked Ore</strong> — smelt first to craft the remaining boom!`
          : `You have enough ${includeUncooked ? 'ready + uncooked' : 'cooked'} boom & sulfur for all queued targets (${planSulfur.toLocaleString()} Sulfur).`;
    } else {
      statusClass += ' is-short';
      headline = `⚠️ MISSING <span style="color:#f87171;">${missingSulfurForPlan.toLocaleString()} SULFUR</span> FOR RAID PLAN (${pct}% Funded)`;
      subDetail =
        `⛏️ Farm <strong>${nodesNeededNormal} Sulfur Nodes</strong> (or <strong>${nodesNeededTea} w/ Pure Ore Tea</strong>). ` +
        (remainingToolsText.length ? `Still to craft: <strong>${remainingToolsText.join(' + ')}</strong>.` : '');
    }

    readinessEl.innerHTML = `
      <div class="${statusClass}">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; font-family:var(--font-display); font-size:13.5px; color:#fff;">
          <div>${headline}</div>
          <div style="font-family:var(--font-mono); font-size:11.5px; font-weight:700;">
            <span style="color:#4ade80;">${totalReadySulfurEq.toLocaleString()} Cooked/Ready</span>
            ${stash.sulfur_ore > 0 ? ` + <span style="color:#fbbf24;">${stash.sulfur_ore.toLocaleString()} Uncooked</span> = <span style="color:var(--sulfur-yellow);">${totalWithOreSulfurEq.toLocaleString()}S</span>` : ''}
          </div>
        </div>
        ${
          planSulfur > 0
            ? `<div class="readiness-bar-track">
                 <div class="readiness-bar-fill" style="width:${pct}%; background:${missingSulfurForPlan === 0 ? '#22c55e' : 'linear-gradient(90deg, #eab308, #ef4444)'};"></div>
               </div>`
            : ''
        }
        <div class="text-xs" style="color:#e2e8f0; margin-top:4px; line-height:1.45;">${subDetail}</div>
        <div class="text-xs text-muted" style="margin-top:6px; font-family:var(--font-mono); display:flex; flex-wrap:wrap; gap:10px;">
          <span>Cooked Sulfur: <strong>${stash.sulfur.toLocaleString()}</strong></span>
          <span>Uncooked Ore: <strong style="color:#fbbf24;">${stash.sulfur_ore.toLocaleString()}</strong></span>
          <span>GP (${stash.gunpowder.toLocaleString()}): <strong>${(stash.gunpowder * 2).toLocaleString()}S</strong></span>
          <span>Explosives (${stash.explosives}): <strong>${(stash.explosives * 110).toLocaleString()}S</strong></span>
          <span>Crafted Boom: <strong>${craftedBoomSulfur.toLocaleString()}S</strong></span>
          ${spareBoomNotes.length ? `<span style="color:var(--sulfur-yellow);">Spare Boom: <strong>${spareBoomNotes.join(', ')} (${spareBoomSulfur.toLocaleString()}S)</strong></span>` : ''}
        </div>
        ${smeltInfoHtml}
      </div>
    `;

    if (smeltTimerMeta) {
      readinessEl.querySelector('#startSmeltTimerBtn')?.addEventListener('click', (e) => {
        startSquadTimer(smeltTimerMeta.label, smeltTimerMeta.sec, '#f59e0b');
        flashButtonFeedback(e.currentTarget);
      });
    }

    const benchmarkTargets = [
      { id: 'sheet_metal_door', short: 'Sheet Metal Door', cost: 1575, via: '63 Explo / 1 Rkt+8' },
      { id: 'garage_door', short: 'Garage Door', cost: 3200, via: '1 C4 + 40 Explo' },
      { id: 'stone_wall', short: 'Stone Wall', cost: 4300, via: '1 C4 + 84 Explo' },
      { id: 'armored_door', short: 'Armored Door', cost: 5150, via: '2 C4 + 30 Explo' },
      { id: 'sheet_metal_wall', short: 'Sheet Metal Wall', cost: 8350, via: '3 C4 + 70 Explo' },
      { id: 'armored_wall', short: 'Armored Wall', cost: 16150, via: '7 C4 + 30 Explo' }
    ];

    affordEl.innerHTML = benchmarkTargets
      .map((bt) => {
        const readyCount = Math.floor(totalReadySulfurEq / bt.cost);
        const totalCount = Math.floor(activeTotalSulfurEq / bt.cost);
        const gap = Math.max(0, bt.cost - activeTotalSulfurEq);
        const subCountNote =
          includeUncooked && stash.sulfur_ore > 0 && totalCount > readyCount
            ? ` <span style="color:#fbbf24; font-size:10px;">(${readyCount} now + ore)</span>`
            : '';
        return `
          <div class="afford-card ${totalCount > 0 ? 'can-raid' : ''}">
            <div class="afford-card-title">${bt.short}</div>
            <div class="afford-card-val" style="color:${totalCount > 0 ? '#4ade80' : '#fca5a5'};">
              ${totalCount > 0 ? `✅ Can raid ${totalCount}×${subCountNote}` : `Need ${gap.toLocaleString()}S (${Math.ceil(gap / 300)} nodes)`}
            </div>
            <div class="text-xs text-muted" style="font-size:10px;">Best: ${bt.cost.toLocaleString()}S (${bt.via})</div>
          </div>
        `;
      })
      .join('');

    if (typeof renderRaidCraftChain === 'function') renderRaidCraftChain();
  }

  function classifyRustBoxSlotPixels(ctx, bx0, by0, cw, ch, maxW, maxH) {
    const clampX = (x) => Math.max(0, Math.min(maxW - 1, Math.floor(x)));
    const clampY = (y) => Math.max(0, Math.min(maxH - 1, Math.floor(y)));

    // Estimate frosted semi-transparent slot background from inner margin points (avoids grid border & top badge)
    const cornerPts = [
      [clampX(bx0 + cw * 0.09), clampY(by0 + ch * 0.45)],
      [clampX(bx0 + cw * 0.91), clampY(by0 + ch * 0.45)],
      [clampX(bx0 + cw * 0.11), clampY(by0 + ch * 0.20)],
      [clampX(bx0 + cw * 0.89), clampY(by0 + ch * 0.20)]
    ];
    let bgR = 0;
    let bgG = 0;
    let bgB = 0;
    cornerPts.forEach(([px, py]) => {
      const p = ctx.getImageData(px, py, 1, 1).data;
      bgR += p[0];
      bgG += p[1];
      bgB += p[2];
    });
    bgR /= 4;
    bgG /= 4;
    bgB /= 4;

    // Rust active cyan-teal highlight when user clicked/selected this slot in-game
    const isCyanSelected = bgG - bgR >= 32 && bgB - bgR >= 28 && bgB >= 100;

    const sx = Math.max(0, Math.floor(bx0 + cw * 0.16));
    const sy = Math.max(0, Math.floor(by0 + ch * 0.24));
    const sw = Math.max(4, Math.min(maxW - sx, Math.floor(cw * 0.68)));
    const sh = Math.max(4, Math.min(maxH - sy, Math.floor(ch * 0.48)));
    const d = ctx.getImageData(sx, sy, sw, sh).data;

    // Scale-invariant gradient step (~1px per 26px cell width so 1080p/1440p live frames match snips)
    const step = Math.max(1, Math.min(4, Math.round(cw / 26)));

    let tot = 0;
    let edgeSum = 0;
    let edgeN = 0;
    let edgeHi = 0;
    let lumaSum = 0;
    let lumaSq = 0;
    let diagEdge = 0;
    let diagN = 0;
    let offEdge = 0;
    let offN = 0;
    let bri145 = 0;
    let bri125 = 0;
    let wVDark = 0;
    let fgCount = 0;
    let cyanShadeCount = 0;
    let fgBrightY = 0;
    let fgMedY = 0;
    let fgOre = 0;
    let fgDark = 0;
    let fgVDark44 = 0;
    let fgVDark50 = 0;
    let fgWarm = 0;
    let fgWhiteGrey = 0;
    let allBrightY = 0;
    let allMedY = 0;
    let allOre = 0;
    let allDark = 0;
    let allWarm = 0;
    let allWhiteGrey = 0;

    for (let py = 0; py < sh; py++) {
      for (let px = 0; px < sw; px++) {
        const i = (py * sw + px) * 4;
        let rr = d[i];
        let gg = d[i + 1];
        let bb = d[i + 2];
        const rawLuma = 0.299 * rr + 0.587 * gg + 0.114 * bb;
        const bgDist = Math.abs(rr - bgR) + Math.abs(gg - bgG) + Math.abs(bb - bgB);
        if (isCyanSelected && (bgG - gg >= 14 || bgB - bb >= 14)) cyanShadeCount++;

        if (isCyanSelected) {
          gg = Math.max(0, gg - Math.max(0, bgG - bgR) * 0.72);
          bb = Math.max(0, bb - Math.max(0, bgB - bgR) * 0.72);
        }

        const mx = Math.max(rr, gg, bb);
        const mn = Math.min(rr, gg, bb);
        const sat = mx ? (mx - mn) / mx : 0;
        const luma = 0.299 * rr + 0.587 * gg + 0.114 * bb;
        lumaSum += luma;
        lumaSq += luma * luma;
        tot++;

        if (px >= step) {
          const j = (py * sw + px - step) * 4;
          const lL = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
          const diff = Math.abs(rawLuma - lL);
          edgeSum += diff;
          edgeN++;
          if (diff >= 14) edgeHi++;
          const u = px / sw;
          const v = py / sh;
          if (Math.abs(u - v) < 0.26) {
            diagEdge += diff;
            diagN++;
          } else {
            offEdge += diff;
            offN++;
          }
        }
        if (py >= step) {
          const j = ((py - step) * sw + px) * 4;
          const lU = 0.299 * d[j] + 0.587 * d[j + 1] + 0.114 * d[j + 2];
          if (Math.abs(rawLuma - lU) >= 14) edgeHi++;
        }

        if (luma >= 145) bri145++;
        if (luma >= 125) bri125++;
        if (luma < 44) wVDark++;

        const isBY = rr >= 135 && gg >= 130 && gg - bb >= 34 && rr - bb >= 34;
        const isMY = rr >= 78 && gg >= 68 && gg - bb >= 16 && rr < 170;
        const isOre = rr > 55 && rr < 120 && gg > 45 && gg < 105 && bb < 72 && rr - bb >= 12;
        const isDark = luma < 92 && sat < 0.28;
        const isVD44 = luma < 44;
        const isVD50 = luma < 50;
        const isWarm = rr > gg + 6 && gg > bb + 5 && rr > 90;
        const isWG = luma >= 120 && sat < 0.22;

        if (isBY) allBrightY++;
        if (isMY) allMedY++;
        if (isOre) allOre++;
        if (isDark) allDark++;
        if (isWarm) allWarm++;
        if (isWG) allWhiteGrey++;

        if (bgDist >= 22) {
          fgCount++;
          if (isBY) fgBrightY++;
          if (isMY) fgMedY++;
          if (isOre) fgOre++;
          if (isDark) fgDark++;
          if (isVD44) fgVDark44++;
          if (isVD50) fgVDark50++;
          if (isWarm) fgWarm++;
          if (isWG) fgWhiteGrey++;
        }
      }
    }
    if (!tot) return 'empty';

    // Bottom-right white stack digit presence check
    const dx = Math.max(0, Math.floor(bx0 + cw * 0.30));
    const dy = Math.max(0, Math.floor(by0 + ch * 0.70));
    const dw = Math.max(4, Math.min(maxW - dx, Math.floor(cw * 0.68)));
    const dh = Math.max(4, Math.min(maxH - dy, Math.floor(ch * 0.28)));
    const dd = ctx.getImageData(dx, dy, dw, dh).data;
    const dScores = [];
    for (let i = 0; i < dd.length; i += 4) {
      const r = dd[i];
      const g = dd[i + 1];
      const b = dd[i + 2];
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      dScores.push(0.299 * r + 0.587 * g + 0.114 * b - spread * 0.35);
    }
    dScores.sort((a, b) => a - b);
    const digDiff = (dScores[Math.floor(dScores.length * 0.985)] || 0) - (dScores[Math.floor(dScores.length * 0.45)] || 0);

    const edgeAvg = edgeSum / Math.max(1, edgeN);
    const hiE = edgeHi / Math.max(1, tot * 2);
    const meanLuma = lumaSum / tot;
    const stdLuma = Math.sqrt(Math.max(0, lumaSq / tot - meanLuma * meanLuma));
    const fgFrac = fgCount / tot;
    const diagAvg = diagEdge / Math.max(1, diagN);
    const offAvg = offEdge / Math.max(1, offN);
    const diagRatio = diagAvg / Math.max(0.5, offAvg);
    const pBri145 = bri145 / tot;
    const pBri125 = bri125 / tot;
    const pWVD = wVDark / tot;
    const pCyanShade = cyanShadeCount / tot;

    const useFg = fgFrac >= 0.22;
    const den = useFg ? fgCount : tot;
    const fBY = (useFg ? fgBrightY : allBrightY) / den;
    const fMY = (useFg ? fgMedY : allMedY) / den;
    const fOre = (useFg ? fgOre : allOre) / den;
    const fDk = (useFg ? fgDark : allDark) / den;
    const fVDk44 = (useFg ? fgVDark44 : wVDark) / den;
    const fVDk50 = (useFg ? fgVDark50 : wVDark) / den;
    const fWm = (useFg ? fgWarm : allWarm) / den;
    const fWG = (useFg ? fgWhiteGrey : allWhiteGrey) / den;

    // Handle cyan active-selection slot highlight without dropping the selected stack
    if (isCyanSelected && pCyanShade >= 0.22 && (digDiff >= 26 || stdLuma >= 11)) {
      if (fBY >= 0.18) return 'sulfur';
      if (fWm >= 0.35) return 'satchel';
      if (diagRatio >= 2.05 && diagAvg >= 12.5) return pBri125 >= 0.025 ? 'explo_ammo' : 'rocket';
      if (fOre >= 0.25 && fMY >= 0.25) return 'sulfur_ore';
      return 'gunpowder';
    }

    // Empty gate: reject semi-transparent background scenery without sharp item icon edges
    const looksDarkMound =
      stdLuma >= 13.0 && fgFrac >= 0.38 && fDk >= 0.72 && (hiE >= 0.08 || digDiff >= 32 || (fDk >= 0.88 && edgeAvg >= 3.8));
    const hasStackDigits = digDiff >= 38 && edgeAvg >= 3.8;
    if (hiE < 0.15 && edgeAvg < 6.0 && !looksDarkMound && !hasStackDigits) {
      return 'empty';
    }

    if (fBY >= 0.20 && fMY >= 0.48) return 'sulfur';
    if (fWm >= 0.45 && fVDk50 < 0.18 && fBY < 0.05 && stdLuma >= 19) return 'satchel';
    if (fWG >= 0.22 && fWm < 0.20 && fBY < 0.05 && fDk < 0.62 && stdLuma >= 26) return 'explosives';

    if (diagRatio >= 2.0 && diagAvg >= 20.0 && stdLuma >= 20 && fVDk50 < 0.40 && pBri125 >= 0.025 && pBri145 >= 0.005) {
      return 'explo_ammo';
    }
    if (diagRatio >= 2.10 && diagAvg >= 12.5 && pBri125 <= 0.02 && fMY < 0.25) {
      return 'rocket';
    }

    const minC4Edge = step > 1 ? 11.8 : 17.5;
    const minC4VDk = step > 1 ? 0.54 : 0.48;
    if ((step > 1 ? fVDk50 : fVDk44) >= minC4VDk && edgeAvg >= minC4Edge && hiE >= 0.28 && stdLuma >= 23 && fWm < 0.14 && fMY < 0.12) {
      return 'c4';
    }

    if (fDk >= 0.50 && fMY < 0.22 && fBY < 0.05 && fWm < 0.12) {
      const charcoalEdge = step > 1 ? 15.0 : 18.0;
      return pWVD < 0.26 || edgeAvg < charcoalEdge ? 'gunpowder' : 'charcoal';
    }

    if ((fOre >= 0.20 || (fMY >= 0.24 && edgeAvg >= 6.0)) && stdLuma >= 17 && (edgeAvg >= 6.0 || hiE >= 0.16)) {
      return 'sulfur_ore';
    }
    return 'empty';
  }

  function parseStackDigitsText(rawStr) {
    const cleaned = String(rawStr || '').trim().replace(/^[x×*+]+/i, '').replace(/[,.\s]+/g, '');
    const m = cleaned.match(/\d{1,6}/);
    if (!m) return null;
    const val = parseInt(m[0], 10);
    return val > 0 && val <= 100000 ? val : null;
  }

  /**
   * Finds right-aligned cap-height digit components and suppresses leading
   * short lowercase `'x'` prefix + unrelated icon glare before OCR.
   */
  function extractRightDigitsFromGray(gray, upW, upH) {
    const compId = new Int32Array(upW * upH);
    const comps = [];
    const q = new Int32Array(upW * upH);
    for (let y = 0; y < upH; y++) {
      for (let x = 0; x < upW; x++) {
        const idx = y * upW + x;
        if (gray[idx] >= 140 || compId[idx]) continue;
        const id = comps.length + 1;
        let head = 0, tail = 0;
        q[tail++] = idx;
        compId[idx] = id;
        let minX = x, maxX = x, minY = y, maxY = y, area = 0;
        while (head < tail) {
          const cur = q[head++];
          const cx = cur % upW, cy = (cur / upW) | 0;
          area++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = cy + dy;
            if (ny < 0 || ny >= upH) continue;
            for (let dx = -1; dx <= 1; dx++) {
              const nx = cx + dx;
              if (nx < 0 || nx >= upW) continue;
              const nIdx = ny * upW + nx;
              if (gray[nIdx] < 140 && !compId[nIdx]) {
                compId[nIdx] = id;
                q[tail++] = nIdx;
              }
            }
          }
        }
        comps.push({ id, minX, maxX, minY, maxY, w: maxX - minX + 1, h: maxY - minY + 1, area });
      }
    }

    const validComps = comps.filter((c) => c.area >= Math.max(6, upH * 0.30) && c.h >= upH * 0.25);
    if (!validComps.length) return { minX: 0, maxX: upW - 1, minY: 0, maxY: upH - 1 };

    const rightComps = validComps.filter((c) => c.maxX >= upW * 0.55);
    const refPool = rightComps.length ? rightComps : validComps;
    let maxH = 0;
    for (const c of refPool) if (c.h > maxH) maxH = c.h;

    const refTall = refPool.filter((c) => c.h >= maxH * 0.76);
    if (!refTall.length) return { minX: 0, maxX: upW - 1, minY: 0, maxY: upH - 1 };

    let capTop = upH, capBot = 0;
    for (const c of refTall) {
      if (c.minY < capTop) capTop = c.minY;
      if (c.maxY > capBot) capBot = c.maxY;
    }

    const allDigits = validComps.filter((c) =>
      c.h >= maxH * 0.72 &&
      c.minY <= capTop + maxH * 0.22 &&
      c.maxY >= capBot - maxH * 0.25 &&
      c.maxY <= capBot + maxH * 0.25
    );
    let leftDigitX = upW;
    for (const c of (allDigits.length ? allDigits : refTall)) {
      if (c.minX < leftDigitX) leftDigitX = c.minX;
    }

    const kept = new Uint8Array(comps.length + 1);
    let found = false;
    let bMinX = upW, bMaxX = 0, bMinY = upH, bMaxY = 0;
    for (const c of comps) {
      const overlapsY = c.maxY >= capTop - 2 && c.minY <= capBot + 2;
      const isComma = c.minX > leftDigitX && c.h >= upH * 0.08 && c.minY >= capTop + maxH * 0.45 && c.maxY <= capBot + Math.max(8, maxH * 0.35);
      if (c.minX >= leftDigitX - 2 && (c.h >= maxH * 0.65 || isComma) && overlapsY) {
        kept[c.id] = 1;
        found = true;
        if (c.minX < bMinX) bMinX = c.minX;
        if (c.maxX > bMaxX) bMaxX = c.maxX;
        if (c.minY < bMinY) bMinY = c.minY;
        if (c.maxY > bMaxY) bMaxY = c.maxY;
      }
    }
    if (!found) return { minX: 0, maxX: upW - 1, minY: 0, maxY: upH - 1 };

    for (let i = 0; i < upW * upH; i++) {
      if (compId[i] && !kept[compId[i]]) gray[i] = 255;
    }
    return {
      minX: Math.max(0, bMinX - 2),
      maxX: Math.min(upW - 1, bMaxX + 2),
      minY: Math.max(0, bMinY - 2),
      maxY: Math.min(upH - 1, bMaxY + 2)
    };
  }

  /**
   * Builds a high-contrast dark-on-white digit crop tuned for Rust stack labels.
   */
  function buildAdaptiveDigitTile(srcCanvas, sx, sy, rw, rh, scale, threshFrac = 0.52, options = {}) {
    const stripShortLeft = options.stripShortLeft !== false;
    const unsharp = options.unsharp ?? 0.35;
    const chromaPen = options.chromaPen ?? 0.50;
    const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
    const raw = sctx.getImageData(sx, sy, rw, rh).data;
    const nPx = rw * rh;
    const scores = new Float32Array(nPx);
    for (let i = 0; i < nPx; i++) {
      const p = i * 4;
      const r = raw[p], g = raw[p + 1], b = raw[p + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const spread = Math.max(r, g, b) - Math.min(r, g, b);
      scores[i] = luma - spread * chromaPen;
    }

    const sharp = new Float32Array(nPx);
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) {
        const c = scores[y * rw + x];
        if (unsharp <= 0) {
          sharp[y * rw + x] = c;
          continue;
        }
        let sum = 0, cnt = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const yy = Math.max(0, Math.min(rh - 1, y + dy));
          for (let dx = -1; dx <= 1; dx++) {
            const xx = Math.max(0, Math.min(rw - 1, x + dx));
            sum += scores[yy * rw + xx];
            cnt++;
          }
        }
        sharp[y * rw + x] = Math.max(0, Math.min(255, c + unsharp * (c - sum / cnt)));
      }
    }

    const sorted = Float32Array.from(sharp).sort();
    const bg = sorted[Math.floor(sorted.length * 0.45)] || 40;
    const hi = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.985))] || 220;
    const diff = hi - bg;
    const thresh = Math.max(82, Math.min(184, Math.round(bg + diff * threshFrac)));

    const rawC = document.createElement('canvas');
    rawC.width = rw;
    rawC.height = rh;
    const rctx = rawC.getContext('2d', { willReadFrequently: true });
    const rImg = rctx.createImageData(rw, rh);
    for (let i = 0; i < nPx; i++) {
      const v = Math.max(0, Math.min(255, Math.round(sharp[i])));
      const p = i * 4;
      rImg.data[p] = rImg.data[p + 1] = rImg.data[p + 2] = v;
      rImg.data[p + 3] = 255;
    }
    rctx.putImageData(rImg, 0, 0);

    const upW = Math.max(12, Math.round(rw * scale));
    const upH = Math.max(12, Math.round(rh * scale));
    const tmp = document.createElement('canvas');
    tmp.width = upW;
    tmp.height = upH;
    const tctx = tmp.getContext('2d', { willReadFrequently: true });
    tctx.fillStyle = '#000000';
    tctx.fillRect(0, 0, upW, upH);
    tctx.imageSmoothingEnabled = true;
    tctx.imageSmoothingQuality = 'high';
    tctx.drawImage(rawC, 0, 0, rw, rh, 0, 0, upW, upH);

    const td = tctx.getImageData(0, 0, upW, upH).data;
    const gray = new Uint8Array(upW * upH);
    for (let i = 0; i < upW * upH; i++) {
      const norm = Math.max(0, Math.min(1, (td[i * 4] - (thresh - 10)) / 20));
      gray[i] = Math.round((1 - norm) * 255);
    }

    const box = stripShortLeft
      ? extractRightDigitsFromGray(gray, upW, upH)
      : { minX: 0, maxX: upW - 1, minY: 0, maxY: upH - 1 };

    const cropW = Math.max(1, box.maxX - box.minX + 1);
    const cropH = Math.max(1, box.maxY - box.minY + 1);
    const padY = 18;
    const padX = Math.max(padY, Math.round(cropH * 1.1));
    const out = document.createElement('canvas');
    out.width = cropW + padX * 2;
    out.height = cropH + padY * 2;
    const octx = out.getContext('2d', { willReadFrequently: true });
    const oImg = octx.createImageData(out.width, out.height);
    const od = oImg.data;
    od.fill(255);
    for (let y = 0; y < cropH; y++) {
      for (let x = 0; x < cropW; x++) {
        const v = gray[(box.minY + y) * upW + (box.minX + x)];
        const p = ((y + padY) * out.width + (x + padX)) * 4;
        od[p] = od[p + 1] = od[p + 2] = v;
        od[p + 3] = 255;
      }
    }
    octx.putImageData(oImg, 0, 0);
    out._digDiff = diff;
    out._inkSpanFrac = cropW / Math.max(1, upW);
    return out;
  }

  let raidLastScanApplyMode = 'add';
  let raidBoxScanActive = false;

  function applyBoxSlotTagsToStash(applyMode = raidLastScanApplyMode) {
    if (!raidLastBoxSlotTags.length) return;
    if (!appState.raidStash) appState.raidStash = { ...DEFAULT_RAID_STASH };

    const sums = {};
    const slotCounts = {};
    raidLastBoxSlotTags.forEach((s) => {
      if (!s.key || s.key === 'empty') return;
      sums[s.key] = (sums[s.key] || 0) + (s.qty || 0);
      slotCounts[s.key] = (slotCounts[s.key] || 0) + 1;
    });

    const entries = Object.entries(sums).map(([key, qty]) => {
      const meta = STASH_ITEM_META[key];
      return {
        key,
        name: meta.name,
        qty,
        slots: slotCounts[key],
        sulfurEq: qty * (meta.sulfurEq || 0)
      };
    });

    if (applyMode === 'replace') {
      Object.keys(DEFAULT_RAID_STASH).forEach((k) => {
        appState.raidStash[k] = 0;
      });
    } else {
      // Remove previous items from THIS same box-scan batch before re-applying updated re-tags
      const prevBatch = raidScannedHistory.filter((ev) => ev.isBoxBatch);
      prevBatch.forEach((ev) => {
        appState.raidStash[ev.key] = Math.max(0, (appState.raidStash[ev.key] || 0) - ev.qty);
      });
    }

    raidScannedHistory = raidScannedHistory.filter((ev) => !ev.isBoxBatch);
    const { rows, cols } = getRaidBoxGridDims();

    entries.forEach((ent, i) => {
      const prevVal = Math.max(0, Number(appState.raidStash[ent.key]) || 0);
      appState.raidStash[ent.key] = applyMode === 'replace' ? ent.qty : prevVal + ent.qty;
      raidScannedHistory.unshift({
        id: 'rbox-' + Date.now() + '-' + i,
        key: ent.key,
        name: `${ent.name} (${ent.slots} slots)`,
        rawName: ent.name,
        slots: ent.slots,
        qty: ent.qty,
        sulfurEq: ent.sulfurEq,
        mode: applyMode === 'replace' ? 'set' : 'accumulate',
        prevVal,
        isBoxBatch: true,
        slotLabel: `Box Grid ${rows}×${cols}`
      });
    });

    drawRaidScannerPreview();
    renderRaidScannedFeed();
    renderRaidStashReadiness();
    syncStateToServer();
    return entries;
  }

  async function scanWholeRaidBoxGrid(srcEl, applyMode = 'add') {
    if (raidBoxScanActive) return;
    const statusEl = document.getElementById('raidScannerStatusMsg');
    const setStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };

    raidBoxScanActive = true;
    const wasLiveBusy = raidLiveBusy;
    raidLiveBusy = true;

    try {
      const dims = getScannerSourceDimensions(srcEl);
      if (!dims.w || !dims.h) return;

      raidLastScanApplyMode = applyMode;
      const worker = await ensureRaidOcrWorker(setStatus);
      setStatus('📦 Analyzing all chest slots (Sulfur Ore, Sulfur, Gun Powder, Charcoal, Satchel, C4, Rockets, Explo)...');

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = dims.w;
      fullCanvas.height = dims.h;
      const fctx = fullCanvas.getContext('2d', { willReadFrequently: true });
      fctx.drawImage(srcEl, 0, 0, dims.w, dims.h);

      const { rows, cols } = getRaidBoxGridDims();
      let boxRect =
        raidBoxGridRect && raidBoxGridRect.w >= 24 && raidBoxGridRect.h >= 24
          ? { ...raidBoxGridRect }
          : { x: 0, y: 0, w: dims.w, h: dims.h };

      if (raidBoxGridRect && (isWidescreenGameFrame(dims) || raidLiveStream)) {
        const snapRes = snapRaidBoxGridToSlotSeams(fullCanvas, boxRect, rows, cols);
        if (snapRes.snapped) {
          boxRect = snapRes.rect;
          if (raidGridFromPreset) {
            raidBoxGridRect = { ...boxRect };
          }
        }
      }

      const cw = boxRect.w / cols;
      const ch = boxRect.h / rows;

      const slots = [];
      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const bx0 = boxRect.x + col * cw;
          const by0 = boxRect.y + r * ch;
          const key = classifyRustBoxSlotPixels(fctx, bx0, by0, cw, ch, dims.w, dims.h);
          if (key !== 'empty') {
            slots.push({ row: r, col, key, qty: null });
          }
        }
      }

      if (!slots.length) {
        raidLastBoxSlotTags = [];
        drawRaidScannerPreview();
        setStatus('⚠️ No Sulfur / Ore / Boom slots detected inside box grid. Click "🖥️ Show Full Screen" or drag the green box tightly over the chest slots.');
        return;
      }

      await worker.setParameters({ tessedit_char_whitelist: '0123456789,', tessedit_pageseg_mode: '7' });
      const subH = Math.max(7, Math.round(ch * 0.25));
      const targetUpH = cw >= 42 ? 48 : 34;
      const scale = Math.max(1.8, Math.min(5.6, targetUpH / subH));

      const cropDigitTile = (r, col, xStartFrac, threshFrac = 0.52, options = {}) => {
        const sx = Math.max(0, Math.floor(boxRect.x + col * cw + cw * xStartFrac));
        const sy = Math.max(0, Math.floor(boxRect.y + r * ch + ch * 0.73));
        const rw = Math.max(4, Math.min(dims.w - sx, Math.round(cw * (0.99 - xStartFrac))));
        const rh = Math.max(4, Math.min(dims.h - sy, subH));
        return buildAdaptiveDigitTile(fullCanvas, sx, sy, rw, rh, scale, threshFrac, options);
      };

      const maxReasonableByKey = {
        c4: 100,
        satchel: 100,
        rocket: 64,
        hv_rocket: 64,
        incen_rocket: 64,
        beancan: 50,
        explo_ammo: 256,
        explosives: 500
      };
      const bulkStackKeys = new Set(['sulfur_ore', 'sulfur', 'gunpowder', 'charcoal']);

      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (i === 0 || (i + 1) % 4 === 0 || i === slots.length - 1) {
          setStatus(`🔍 Reading stack numbers ${i + 1}/${slots.length}...`);
        }
        const tile = cropDigitTile(s.row, s.col, 0.36, 0.52);
        if ((tile._digDiff || 0) < 28) {
          s.qty = 1;
          continue;
        }

        const res = await worker.recognize(tile);
        let parsed = parseStackDigitsText(res?.data?.text);
        const cap = maxReasonableByKey[s.key];

        // Retry sharper and softer thresholds, PSM 8 single-word, then raw x-included right crop
        if (parsed === null || parsed === 1 || (cap && parsed > cap)) {
          const retryPasses = [
            { xStart: 0.36, tf: 0.57, opts: {} },
            { xStart: 0.36, tf: 0.46, opts: {} },
          ];
          for (const pass of retryPasses) {
            const altTile = cropDigitTile(s.row, s.col, pass.xStart, pass.tf, pass.opts);
            const altRes = await worker.recognize(altTile);
            const altParsed = parseStackDigitsText(altRes?.data?.text);
            if (altParsed !== null && (!cap || altParsed <= cap)) {
              if (altParsed !== 1 || parsed === null || (cap && parsed > cap)) {
                parsed = altParsed;
              }
              if (parsed > 1) break;
            }
          }
          if (parsed === null || (cap && parsed > cap)) {
            await worker.setParameters({ tessedit_char_whitelist: '0123456789,', tessedit_pageseg_mode: '8' });
            const wordRes = await worker.recognize(tile);
            const wordParsed = parseStackDigitsText(wordRes?.data?.text);
            if (wordParsed !== null && (!cap || wordParsed <= cap)) {
              parsed = wordParsed;
            }
          }
          if (parsed === null || (cap && parsed > cap)) {
            await worker.setParameters({ tessedit_char_whitelist: '0123456789x,', tessedit_pageseg_mode: '7' });
            const rawTile = cropDigitTile(s.row, s.col, 0.46, 0.52, { stripShortLeft: false });
            const rawRes = await worker.recognize(rawTile);
            const rawParsed = parseStackDigitsText(rawRes?.data?.text);
            if (rawParsed !== null && (!cap || rawParsed <= cap)) {
              parsed = rawParsed;
            } else if (cap && parsed > cap) {
              parsed = null;
            }
          }
          await worker.setParameters({ tessedit_char_whitelist: '0123456789,', tessedit_pageseg_mode: '7' });
        }

        if (parsed !== null) {
          s.qty = parsed;
        } else if (bulkStackKeys.has(s.key) && (tile._digDiff || 0) >= 36 && (tile._inkSpanFrac || 0) >= 0.65) {
          s.qty = 1000;
        } else {
          s.qty = 1;
        }
      }

      await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '3' });

      if (boxRect.w < dims.w * 0.72 || boxRect.h < dims.h * 0.72) {
        raidScannerZoomToBox = true;
      }

      raidLastBoxSlotTags = slots.map((s) => ({ row: s.row, col: s.col, key: s.key, qty: s.qty }));
      // Clear any stale prior batch history before applying newly scanned box
      raidScannedHistory = raidScannedHistory.filter((ev) => !ev.isBoxBatch);
      const entries = applyBoxSlotTagsToStash(applyMode) || [];
      playAlertSound('urgent');

      const summaryStr = entries.map((e) => `${e.qty.toLocaleString()} ${e.name} (${e.slots} slots)`).join(' • ');
      setStatus(`✅ Scanned ${slots.length} slots: ${summaryStr}. Click any dropdown below or canvas slot to re-tag.`);
    } catch (err) {
      setStatus(`❌ Box scan failed: ${err?.message || err}`);
    } finally {
      raidBoxScanActive = false;
      raidLiveBusy = wasLiveBusy;
    }
  }
  function parseRaidLootFromOcrText(rawText) {
    const cleanText = String(rawText || '').replace(/\r/g, '');
    const lines = cleanText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const patterns = [
      { key: 'explo_ammo', rx: /EXPLOSIVE\s*5[.,]?\s*56|5[.,]?\s*56\s*RIFLE|EXPLO\s*5[.,]?\s*56|EXPLO\s*AMMO/i },
      { key: 'hv_rocket', rx: /HIGH\s*VELOC|HV\s*ROCKET/i },
      { key: 'incen_rocket', rx: /INCENDIARY\s*ROCKET|INCEN\s*ROCKET/i },
      { key: 'c4', rx: /TIMED\s*EXPLOSIVE|\bC4\b/i },
      { key: 'explosives', rx: /\bEXPLOSIVES?\b/i },
      { key: 'rocket', rx: /\bROCKETS?\b/i },
      { key: 'satchel', rx: /\bSATCHEL/i },
      { key: 'beancan', rx: /\bBEANCAN/i },
      { key: 'molotov', rx: /\bMOLOTOV/i },
      { key: 'sulfur_ore', rx: /(?:SULFUR|SULPHUR|5ULFUR)\s*(?:ORE|0RE)/i },
      { key: 'sulfur', rx: /\b(?:SULFUR|SULPHUR|5ULFUR)\b/i },
      { key: 'gunpowder', rx: /GUN\s*P[O0]WDER|\bGP\b/i },
      { key: 'charcoal', rx: /CHARC[O0]AL/i },
      { key: 'lgf', rx: /L[O0]W\s*GRADE|\bLGF\b/i }
    ];

    const extractQtyFromStr = (str) => {
      if (!str) return null;
      const sanitized = str
        .replace(/\b5[.,]\s*56\b/gi, ' ')
        .replace(/\b\d{1,3}\s*%/g, ' ')
        .replace(/\b\d{1,2}:\d{2}\b/g, ' ');
      const xMatch = sanitized.match(/(?:^|\s)[x×]\s*(\d[\d,.]*)/i);
      if (xMatch) {
        const val = parseInt(xMatch[1].replace(/[,.]/g, ''), 10);
        if (val > 0 && val <= 200000) return val;
      }
      const amtMatch = sanitized.match(/(?:AMOUNT|QTY|COUNT|STACK)\s*:?\s*(\d[\d,]*)/i);
      if (amtMatch) {
        const val = parseInt(amtMatch[1].replace(/,/g, ''), 10);
        if (val > 0 && val <= 200000) return val;
      }
      const nums = sanitized.match(/\b(\d{1,6})\b/g);
      if (nums && nums.length) {
        for (const nStr of nums) {
          const val = parseInt(nStr, 10);
          if (val > 0 && val <= 100000) return val;
        }
      }
      return null;
    };

    const detected = [];
    const seenKeys = new Set();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const p of patterns) {
        if (!p.rx.test(line)) continue;
        if (line.length > 65 && !/x\s*\d+/i.test(line)) continue;

        let qty = extractQtyFromStr(line);
        if (qty === null && i + 1 < lines.length) qty = extractQtyFromStr(lines[i + 1]);
        if (qty === null && i + 2 < lines.length) qty = extractQtyFromStr(lines[i + 2]);
        if (qty === null && i - 1 >= 0) qty = extractQtyFromStr(lines[i - 1]);
        if (qty === null) qty = ['c4', 'rocket', 'hv_rocket', 'incen_rocket', 'satchel', 'molotov'].includes(p.key) ? 1 : 0;

        if (qty > 0 && !seenKeys.has(p.key)) {
          seenKeys.add(p.key);
          const meta = STASH_ITEM_META[p.key];
          detected.push({
            key: p.key,
            name: meta.name,
            qty,
            sulfurEq: qty * (meta.sulfurEq || 0)
          });
        }
        break;
      }
    }

    return detected;
  }

  function renderRaidScannedFeed() {
    const feedEl = document.getElementById('raidScannedFeed');
    if (!feedEl) return;
    if (!raidScannedHistory.length) {
      feedEl.innerHTML = '';
      return;
    }

    const retagOptions = ['sulfur_ore', 'sulfur', 'gunpowder', 'charcoal', 'satchel', 'c4', 'explosives', 'rocket', 'explo_ammo'];

    feedEl.innerHTML = `
      <div style="background:rgba(0,0,0,0.3); border:1px solid var(--border-subtle); border-radius:6px; padding:8px 10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
          <span style="font-family:var(--font-mono); font-size:11px; color:#4ade80; font-weight:700;">
            🧾 SCANNED STACKS LOG (${raidScannedHistory.length}) — CLICK TYPE TO RE-TAG IF NEEDED
          </span>
          <button id="raidClearFeedBtn" class="btn btn-sm" type="button">Clear Log</button>
        </div>
        <div style="display:flex; flex-direction:column; gap:4px; max-height:190px; overflow-y:auto;">
          ${raidScannedHistory
            .slice(0, 15)
            .map((ev) => {
              const selectHtml = ev.isBoxBatch
                ? `<select class="select raid-retag-group-select" data-old-key="${escapeHtml(ev.key)}" style="padding:2px 5px; font-size:11px;">
                     ${retagOptions
                       .map((k) => `<option value="${k}" ${k === ev.key ? 'selected' : ''}>${escapeHtml(STASH_ITEM_META[k].name)}</option>`)
                       .join('')}
                   </select>`
                : '';
              return `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; padding:4px 8px; background:var(--bg-card); border-radius:4px; font-family:var(--font-mono); font-size:11.5px;">
                  <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                    <strong style="color:#fff;">${ev.mode === 'set' ? '=' : '+'}${ev.qty.toLocaleString()}</strong>
                    ${selectHtml || `<strong style="color:#fff;">${escapeHtml(ev.name)}</strong>`}
                    ${ev.isBoxBatch ? `<span class="text-xs text-muted">(${ev.slots} slots)</span>` : ''}
                    ${ev.sulfurEq > 0 ? `<span style="color:var(--sulfur-yellow);">(${ev.sulfurEq.toLocaleString()}S eq.)</span>` : ''}
                    ${ev.slotLabel ? `<span class="target-tier-tag" style="color:#4ade80;">📍 ${escapeHtml(ev.slotLabel)}</span>` : ''}
                  </div>
                  <button class="btn btn-sm raid-undo-scan-btn" data-scan-id="${escapeHtml(ev.id)}" type="button" title="Undo this scan">Undo</button>
                </div>
              `;
            })
            .join('')}
        </div>
      </div>
    `;

    feedEl.querySelector('#raidClearFeedBtn')?.addEventListener('click', () => {
      raidScannedHistory = [];
      renderRaidScannedFeed();
    });

    feedEl.querySelectorAll('.raid-retag-group-select').forEach((sel) => {
      sel.addEventListener('change', () => {
        const oldKey = sel.getAttribute('data-old-key');
        const newKey = sel.value;
        if (!oldKey || !newKey || oldKey === newKey) return;
        raidLastBoxSlotTags.forEach((tag) => {
          if (tag.key === oldKey) tag.key = newKey;
        });
        applyBoxSlotTagsToStash(raidLastScanApplyMode);
      });
    });

    feedEl.querySelectorAll('.raid-undo-scan-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-scan-id');
        const idx = raidScannedHistory.findIndex((x) => x.id === id);
        if (idx < 0) return;
        const ev = raidScannedHistory[idx];
        if (!appState.raidStash) appState.raidStash = { ...DEFAULT_RAID_STASH };
        if (ev.mode === 'set') {
          appState.raidStash[ev.key] = Math.max(0, ev.prevVal || 0);
        } else {
          appState.raidStash[ev.key] = Math.max(0, (appState.raidStash[ev.key] || 0) - ev.qty);
        }
        raidScannedHistory.splice(idx, 1);
        renderRaidScannedFeed();
        renderRaidStashReadiness();
        syncStateToServer();
      });
    });
  }
  function applyDetectedStashEntries(entries, slotLabel = '', mode = 'accumulate') {
    if (!entries.length) return 0;
    if (!appState.raidStash) appState.raidStash = { ...DEFAULT_RAID_STASH };
    entries.forEach((ent, i) => {
      const prevVal = Math.max(0, Number(appState.raidStash[ent.key]) || 0);
      if (mode === 'set') {
        appState.raidStash[ent.key] = ent.qty;
      } else {
        appState.raidStash[ent.key] = prevVal + ent.qty;
      }
      raidScannedHistory.unshift({
        id: 'rs-' + Date.now() + '-' + i,
        key: ent.key,
        name: ent.name,
        qty: ent.qty,
        sulfurEq: ent.sulfurEq,
        mode,
        prevVal,
        slotLabel
      });
    });
    renderRaidScannedFeed();
    renderRaidStashReadiness();
    syncStateToServer();
    return entries.length;
  }

  function drawRaidScannerPreview() {
    const canvas = document.getElementById('raidScannerCanvas');
    const wrap = document.getElementById('raidScannerPreviewWrap');
    const clearBoxBtn = document.getElementById('raidClearBoxGridBtn');
    const zoomBtn = document.getElementById('raidZoomBoxBtn');
    const dims = getScannerSourceDimensions(raidScannerImg);
    if (!canvas || !wrap || !raidScannerImg || !dims.w || !dims.h) return;

    const viewRect = getRaidScannerViewRect(dims);
    const zoomUpscale = viewRect.zoomed ? Math.max(1, Math.min(3, 560 / Math.max(24, viewRect.h))) : 1;

    wrap.style.display = 'block';
    canvas.width = Math.max(1, Math.round(viewRect.w * zoomUpscale));
    canvas.height = Math.max(1, Math.round(viewRect.h * zoomUpscale));
    canvas.classList.toggle('zoomed', Boolean(viewRect.zoomed));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(raidScannerImg, viewRect.x, viewRect.y, viewRect.w, viewRect.h, 0, 0, canvas.width, canvas.height);

    const scaleX = canvas.width / Math.max(1, viewRect.w);
    const scaleY = canvas.height / Math.max(1, viewRect.h);
    const toCx = (sx) => (sx - viewRect.x) * scaleX;
    const toCy = (sy) => (sy - viewRect.y) * scaleY;

    const effectiveBox =
      raidBoxGridRect && raidBoxGridRect.w > 12 && raidBoxGridRect.h > 12
        ? raidBoxGridRect
        : raidLastBoxSlotTags.length
        ? { x: 0, y: 0, w: dims.w, h: dims.h }
        : null;

    if (effectiveBox) {
      const { rows, cols } = getRaidBoxGridDims();
      const bx = toCx(effectiveBox.x);
      const by = toCy(effectiveBox.y);
      const bw = effectiveBox.w * scaleX;
      const bh = effectiveBox.h * scaleY;
      const cw = bw / cols;
      const ch = bh / rows;
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.72)';
      ctx.lineWidth = viewRect.zoomed ? Math.max(1.5, canvas.width / 340) : Math.max(1.5, canvas.width / 700);
      ctx.strokeRect(bx, by, bw, bh);
      for (let r = 1; r < rows; r++) {
        const y = by + r * ch;
        ctx.beginPath();
        ctx.moveTo(bx, y);
        ctx.lineTo(bx + bw, y);
        ctx.stroke();
      }
      for (let c = 1; c < cols; c++) {
        const x = bx + c * cw;
        ctx.beginPath();
        ctx.moveTo(x, by);
        ctx.lineTo(x, by + bh);
        ctx.stroke();
      }
      if (raidLastBoxSlot) {
        const hx = bx + (raidLastBoxSlot.col - 1) * cw;
        const hy = by + (raidLastBoxSlot.row - 1) * ch;
        ctx.fillStyle = 'rgba(74, 222, 128, 0.25)';
        ctx.fillRect(hx, hy, cw, ch);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = Math.max(2.5, canvas.width / 320);
        ctx.strokeRect(hx, hy, cw, ch);
      }
      if (raidLastBoxSlotTags.length) {
        const fontSize = viewRect.zoomed
          ? Math.max(11, Math.min(18, Math.round(cw * 0.22)))
          : Math.max(9, Math.min(13, Math.round(cw * 0.2)));
        ctx.font = `700 ${fontSize}px monospace`;
        raidLastBoxSlotTags.forEach((tag) => {
          if (!tag.key || tag.key === 'empty') return;
          const meta = STASH_ITEM_META[tag.key] || { short: tag.key, color: '#fff' };
          const tx = bx + tag.col * cw + 2;
          const ty = by + tag.row * ch + 2;
          const label = `${meta.short}:${tag.qty}`;
          const tw = ctx.measureText(label).width + 6;
          ctx.fillStyle = 'rgba(0,0,0,0.78)';
          ctx.fillRect(tx, ty, tw, fontSize + 4);
          ctx.fillStyle = meta.color;
          ctx.fillText(label, tx + 3, ty + fontSize);
        });
      }
      ctx.restore();
      if (clearBoxBtn && raidBoxGridRect) clearBoxBtn.style.display = 'inline-flex';
    } else if (clearBoxBtn) {
      clearBoxBtn.style.display = 'none';
    }

    if (zoomBtn) {
      const boxForZoom = raidBoxGridRect && raidBoxGridRect.w >= 24 && raidBoxGridRect.h >= 24 ? raidBoxGridRect : null;
      const canShowZoom = Boolean(boxForZoom && (boxForZoom.w < dims.w * 0.72 || boxForZoom.h < dims.h * 0.72));
      zoomBtn.style.display = canShowZoom ? 'inline-flex' : 'none';
      if (canShowZoom) {
        zoomBtn.textContent = viewRect.zoomed ? '🖥️ Show Full Screen' : '🔎 Zoom In on Box';
      }
    }

    if (raidScannerCropRect && raidScannerCropRect.w > 6 && raidScannerCropRect.h > 6) {
      ctx.save();
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = Math.max(2, canvas.width / 420);
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(
        toCx(raidScannerCropRect.x),
        toCy(raidScannerCropRect.y),
        raidScannerCropRect.w * scaleX,
        raidScannerCropRect.h * scaleY
      );
      ctx.restore();
    }
  }

  async function scanRaidLootImage(srcEl, cropRect = null, opts = {}) {
    if (raidBoxScanActive) return;
    const statusEl = document.getElementById('raidScannerStatusMsg');
    const setStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };
    const isLive = Boolean(opts.isLive);
    const autoAddLive = Boolean(opts.autoAddLive);
    const mode = document.getElementById('raidLiveScanModeSelect')?.value || 'accumulate';

    try {
      const dims = getScannerSourceDimensions(srcEl);
      if (!dims.w || !dims.h) return;

      // On static screenshots/drops with box-proportioned dimensions (or marked box grid without crop), run Whole-Box Grid Scanner automatically!
      const aspect = dims.w / dims.h;
      if (!isLive && !cropRect && (raidBoxGridRect || (aspect >= 0.50 && aspect <= 1.38))) {
        await scanWholeRaidBoxGrid(srcEl, mode === 'accumulate' ? 'add' : 'replace');
        return;
      }

      const worker = await ensureRaidOcrWorker(setStatus);
      await worker.setParameters({ tessedit_char_whitelist: '' });
      if (!isLive) setStatus('🔍 Scanning Rust image for Sulfur, Gun Powder & Boom...');

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = dims.w;
      fullCanvas.height = dims.h;
      fullCanvas.getContext('2d').drawImage(srcEl, 0, 0, dims.w, dims.h);

      const detectedSlot = raidBoxGridRect
        ? detectBoxGridSlot(fullCanvas, raidBoxGridRect, raidPrevBoxCanvas, { dims: getRaidBoxGridDims(), boxName: '' })
        : null;
      if (detectedSlot) raidLastBoxSlot = detectedSlot;

      let activeRect =
        cropRect && cropRect.w > 12 && cropRect.h > 12
          ? cropRect
          : dims.w >= 900 && dims.h >= 500
          ? {
              x: Math.round(dims.w * 0.25),
              y: Math.round(dims.h * 0.08),
              w: Math.round(dims.w * 0.45),
              h: Math.round(dims.h * 0.44)
            }
          : { x: 0, y: 0, w: dims.w, h: dims.h };

      if (isLive) {
        const sig = `${detectedSlot?.label || ''}|${computeCanvasRegionSig(fullCanvas, activeRect)}`;
        if (sig === raidLastLiveSig) return;
        raidLastLiveSig = sig;
      }
      raidPrevBoxCanvas = fullCanvas;

      let entries = [];
      const prep1 = buildOcrPrepCanvas(fullCanvas, activeRect, 'invGray');
      const res1 = await worker.recognize(prep1);
      entries = parseRaidLootFromOcrText(res1?.data?.text);

      if (!entries.length && !cropRect && !isLive && (activeRect.w !== dims.w || activeRect.h !== dims.h)) {
        const wholeRect = { x: 0, y: 0, w: dims.w, h: dims.h };
        const prepFull = buildOcrPrepCanvas(fullCanvas, wholeRect, 'invGray');
        const resFull = await worker.recognize(prepFull);
        entries = parseRaidLootFromOcrText(resFull?.data?.text);
      }

      if (entries.length > 0) {
        if (!isLive || autoAddLive) {
          applyDetectedStashEntries(entries, detectedSlot?.label || '', mode);
          if (isLive) playAlertSound('urgent');
          const summary = entries.map((e) => `${e.qty.toLocaleString()} ${e.name}`).join(', ');
          const locSuffix = detectedSlot?.label ? ` at 📍 ${detectedSlot.label}` : '';
          setStatus(`${isLive ? '🟢 LIVE' : '✅'} Scanned: ${summary}${locSuffix}`);
        }
      } else if (!isLive) {
        setStatus('⚠️ No item inspect header found. If this is a full chest screenshot, mark the green Box Grid and click "📦 Scan Whole Box Grid".');
      }
    } catch (err) {
      setStatus(`❌ Stash scan failed: ${err?.message || err}`);
    }
  }

  function stopRaidLiveScan() {
    if (raidLiveTimer) {
      clearInterval(raidLiveTimer);
      raidLiveTimer = null;
    }
    if (raidLiveStream) {
      raidLiveStream.getTracks().forEach((t) => t.stop());
      raidLiveStream = null;
    }
    raidLiveBusy = false;
    raidLiveAutoLoadedGrid = false;
    raidDragLockedViewRect = null;
    raidPrevBoxCanvas = null;
    raidLastBoxSlot = null;
    const video = document.getElementById('raidLiveScanVideo');
    if (video) video.srcObject = null;
    const startBtn = document.getElementById('raidLiveScanStartBtn');
    const stopBtn = document.getElementById('raidLiveScanStopBtn');
    const badge = document.getElementById('raidLiveScanBadge');
    const statusEl = document.getElementById('raidScannerStatusMsg');
    if (startBtn) startBtn.style.display = 'inline-flex';
    if (stopBtn) stopBtn.style.display = 'none';
    if (badge) badge.style.display = 'none';
    if (statusEl && statusEl.textContent.includes('LIVE')) {
      statusEl.textContent = '⏹ Live Stash scan stopped.';
    }
  }

  async function startRaidLiveScan() {
    if (typeof stopLiveRustScan === 'function') stopLiveRustScan();
    const panel = document.getElementById('raidScannerPanel');
    if (panel) panel.style.display = 'block';

    const statusEl = document.getElementById('raidScannerStatusMsg');
    const setStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      const origin = window.location.origin && window.location.origin !== 'null' ? window.location.origin : window.location.href;
      if (statusEl) {
        statusEl.innerHTML = `
          <div style="padding:10px 12px; border-radius:6px; background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.55); color:#fecaca; font-family:var(--font-sans); font-size:12px; line-height:1.45;">
            ⚠️ <strong>Browser blocked Live Screen Capture on plain HTTP / local file!</strong> Chrome &amp; Edge require <code>https://</code> or <code>http://localhost</code>.<br/>
            • Enable <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code> with <code>${escapeHtml(origin)}</code> or paste a chest screenshot with <kbd>Ctrl+V</kbd>!
          </div>
        `;
      }
      return;
    }

    stopRaidLiveScan();
    raidLastLiveSig = '';
    raidLastBoxSlotTags = [];

    try {
      setStatus('🪟 Pick your Rust game window (or monitor) in the browser prompt...');
      raidLiveStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'never', frameRate: { ideal: 10, max: 15 } },
        audio: false
      });
    } catch (err) {
      setStatus(`⚠️ Window share cancelled: ${err?.message || 'Permission declined'}`);
      return;
    }

    const video = document.getElementById('raidLiveScanVideo');
    if (!video) {
      stopRaidLiveScan();
      return;
    }
    video.srcObject = raidLiveStream;
    try {
      await video.play();
    } catch (_) {}

    const track = raidLiveStream.getVideoTracks()[0];
    if (track) track.addEventListener('ended', stopRaidLiveScan, { once: true });

    document.getElementById('raidLiveScanStartBtn')?.style && (document.getElementById('raidLiveScanStartBtn').style.display = 'none');
    document.getElementById('raidLiveScanStopBtn')?.style && (document.getElementById('raidLiveScanStopBtn').style.display = 'inline-flex');
    document.getElementById('raidLiveScanBadge')?.style && (document.getElementById('raidLiveScanBadge').style.display = 'inline-flex');

    try {
      await ensureRaidOcrWorker(setStatus);
    } catch (err) {
      stopRaidLiveScan();
      setStatus(`❌ Failed to load OCR engine: ${err?.message || err}`);
      return;
    }

    raidScannerImg = video;
    raidScannerCropRect = null;
    raidBoxGridRect = null;
    raidLiveAutoLoadedGrid = false;
    raidScannerZoomToBox = false;
    raidDragLockedViewRect = null;
    const initDims = getScannerSourceDimensions(video);
    if (initDims.w > 0 && initDims.h > 0) {
      const loaded = applyPreloadedRaidBoxGrid(initDims, { isLive: true });
      if (loaded) raidLiveAutoLoadedGrid = true;
    }
    drawRaidScannerPreview();
    setStatus(
      raidBoxGridRect
        ? '🔴 LIVE: Box Grid pre-loaded over your chest! Open a box in Rust and click "📦 Scan Whole Box Grid" (or drag to adjust).'
        : '🔴 LIVE: Click items OR mark the green Box Grid over your chest and click "📦 Scan Whole Box Grid"!'
    );

    raidLiveTimer = setInterval(async () => {
      if (!raidLiveStream || raidLiveBusy || video.readyState < 2) return;
      raidLiveBusy = true;
      try {
        raidScannerImg = video;
        if (!raidLiveAutoLoadedGrid) {
          const liveDims = getScannerSourceDimensions(video);
          if (liveDims.w > 0 && liveDims.h > 0) {
            raidLiveAutoLoadedGrid = true;
            if (!raidBoxGridRect && !raidScannerCropRect) {
              const loaded = applyPreloadedRaidBoxGrid(liveDims, { isLive: true });
              if (loaded) {
                setStatus(`🔴 LIVE: Pre-loaded ${loaded.source === 'saved' ? 'saved' : 'Rust preset'} ${loaded.layout} grid — open your chest & click "📦 Scan Whole Box Grid"!`);
              }
            }
          }
        }
        drawRaidScannerPreview();
        const autoAddLive = Boolean(document.getElementById('raidLiveScanAutoAddCb')?.checked ?? true);
        await scanRaidLootImage(video, raidScannerCropRect, { isLive: true, autoAddLive });
      } finally {
        raidLiveBusy = false;
      }
    }, 750);
  }

  function loadRaidImageFile(file) {
    return new Promise((resolve) => {
      if (!file || !file.type.startsWith('image/')) {
        resolve();
        return;
      }
      stopRaidLiveScan();
      const panel = document.getElementById('raidScannerPanel');
      if (panel) panel.style.display = 'block';
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = async () => {
          raidScannerImg = img;
          raidScannerCropRect = null;
          raidLastBoxSlotTags = [];
          raidScannerZoomToBox = false;
          raidDragLockedViewRect = null;
          const dims = getScannerSourceDimensions(img);
          if (isWidescreenGameFrame(dims)) {
            applyPreloadedRaidBoxGrid(dims);
          } else {
            raidBoxGridRect = null;
            raidGridFromPreset = false;
          }
          drawRaidScannerPreview();
          await scanRaidLootImage(img, null, { isLive: false });
          resolve();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function initRaidStashModule() {
    document.querySelectorAll('#raidStashInputs input[data-stash-key]').forEach((inp) => {
      inp.addEventListener('input', () => {
        if (!appState.raidStash) appState.raidStash = { ...DEFAULT_RAID_STASH };
        const key = inp.getAttribute('data-stash-key');
        appState.raidStash[key] = Math.max(0, Math.floor(Number(inp.value) || 0));
        renderRaidStashReadiness();
        syncStateToServer();
      });
    });

    document.getElementById('raidIncludeUncookedCb')?.addEventListener('change', renderRaidStashReadiness);
    document.getElementById('raidMixingTableCb')?.addEventListener('change', () => {
      renderRaidStashReadiness();
      renderRaidPlanner();
    });
    document.getElementById('raidFurnaceCountSelect')?.addEventListener('change', renderRaidStashReadiness);

    document.getElementById('resetRaidStashBtn')?.addEventListener('click', () => {
      appState.raidStash = { ...DEFAULT_RAID_STASH };
      raidScannedHistory = [];
      raidLastBoxSlotTags = [];
      drawRaidScannerPreview();
      renderRaidScannedFeed();
      renderRaidStashReadiness();
      syncStateToServer();
    });

    const panel = document.getElementById('raidScannerPanel');
    document.getElementById('raidToggleScannerBtn')?.addEventListener('click', () => {
      if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    });
    document.getElementById('raidLiveScanToggleBtn')?.addEventListener('click', () => {
      if (panel) panel.style.display = 'block';
      startRaidLiveScan();
    });
    document.getElementById('raidLiveScanStartBtn')?.addEventListener('click', startRaidLiveScan);
    document.getElementById('raidLiveScanStopBtn')?.addEventListener('click', stopRaidLiveScan);
    document.getElementById('raidCloseScannerBtn')?.addEventListener('click', () => {
      stopRaidLiveScan();
      if (panel) panel.style.display = 'none';
    });

    const fileInput = document.getElementById('raidScanFileInput');
    document.getElementById('raidPickScanFilesBtn')?.addEventListener('click', () => fileInput?.click());
    const handleFiles = async (fileList) => {
      const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
      for (const f of files) await loadRaidImageFile(f);
    };
    fileInput?.addEventListener('change', async (e) => {
      await handleFiles(e.target.files);
      fileInput.value = '';
    });

    const dropZone = document.getElementById('raidScannerDropZone');
    if (dropZone) {
      dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
      });
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
      dropZone.addEventListener('drop', async (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        await handleFiles(e.dataTransfer?.files);
      });
    }

    document.addEventListener('paste', async (e) => {
      if (!document.getElementById('tab-raid')?.classList.contains('active')) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type.startsWith('image/'));
      if (!imgItem) return;
      e.preventDefault();
      const file = imgItem.getAsFile();
      if (file) await loadRaidImageFile(file);
    });

    const boxBtn = document.getElementById('raidDragModeBoxBtn');
    const inspectBtn = document.getElementById('raidDragModeInspectBtn');
    const setDragMode = (m) => {
      raidDragMode = m;
      boxBtn?.classList.toggle('btn-sulfur', m === 'box');
      inspectBtn?.classList.toggle('btn-sulfur', m === 'inspect');
    };
    boxBtn?.addEventListener('click', () => setDragMode('box'));
    inspectBtn?.addEventListener('click', () => setDragMode('inspect'));

    document.getElementById('raidScannerBoxLayoutSelect')?.addEventListener('change', () => {
      raidLastBoxSlot = null;
      raidLastBoxSlotTags = [];
      let loaded = null;
      if (raidScannerImg) {
        const dims = getScannerSourceDimensions(raidScannerImg);
        if (raidLiveStream || isWidescreenGameFrame(dims)) {
          loaded = applyPreloadedRaidBoxGrid(dims, { isLive: Boolean(raidLiveStream) });
        } else {
          raidBoxGridRect = null;
        }
      }
      drawRaidScannerPreview();
      if (loaded) {
        const statusEl = document.getElementById('raidScannerStatusMsg');
        if (statusEl) {
          const srcLabel = loaded.source === 'saved' ? 'saved custom' : 'standard Rust';
          statusEl.textContent = `🎯 Pre-loaded ${srcLabel} ${loaded.layout} Box Grid — click "📦 Scan Whole Box Grid" (or drag to fine-tune).`;
        }
      }
    });
    document.getElementById('raidPresetBoxGridBtn')?.addEventListener('click', () => {
      const layoutVal = document.getElementById('raidScannerBoxLayoutSelect')?.value || '8x6';
      clearSavedRaidBoxGridNorm(layoutVal);
      const statusEl = document.getElementById('raidScannerStatusMsg');
      if (raidScannerImg) {
        const dims = getScannerSourceDimensions(raidScannerImg);
        applyPreloadedRaidBoxGrid(dims, { forcePreset: true, isLive: Boolean(raidLiveStream) });
        raidLastBoxSlot = null;
        drawRaidScannerPreview();
        if (statusEl) {
          statusEl.textContent = `🎯 Pre-loaded standard Rust ${layoutVal} Box Grid — click "📦 Scan Whole Box Grid" (or drag to fine-tune).`;
        }
      } else if (statusEl) {
        statusEl.textContent = `🎯 Cleared any saved ${layoutVal} override — load a screenshot or start Live Scan to preview the Rust preset grid.`;
      }
    });
    document.getElementById('raidZoomBoxBtn')?.addEventListener('click', () => {
      raidScannerZoomToBox = !raidScannerZoomToBox;
      raidDragLockedViewRect = null;
      drawRaidScannerPreview();
      const statusEl = document.getElementById('raidScannerStatusMsg');
      if (statusEl) {
        statusEl.textContent = raidScannerZoomToBox
          ? '🔎 Zoomed in on chest grid — click any slot to re-tag or drag to fine-tune at high precision.'
          : '🖥️ Full screen view — drag the green grid over any chest/hotbar or click "🔎 Zoom In on Box".';
      }
    });
    document.getElementById('raidClearBoxGridBtn')?.addEventListener('click', () => {
      const layoutVal = document.getElementById('raidScannerBoxLayoutSelect')?.value || '8x6';
      clearSavedRaidBoxGridNorm(layoutVal);
      raidBoxGridRect = null;
      raidGridFromPreset = false;
      raidScannerZoomToBox = false;
      raidDragLockedViewRect = null;
      raidLastBoxSlot = null;
      raidLastBoxSlotTags = [];
      drawRaidScannerPreview();
      const statusEl = document.getElementById('raidScannerStatusMsg');
      if (statusEl) {
        statusEl.textContent = 'Grid cleared. Click "🎯 Rust Preset" to restore the default chest grid or drag a custom box.';
      }
    });
    document.getElementById('raidClearCropBtn')?.addEventListener('click', () => {
      raidScannerCropRect = null;
      raidLastLiveSig = '';
      drawRaidScannerPreview();
    });
    document.getElementById('raidScanBoxBtn')?.addEventListener('click', () => {
      if (raidScannerImg) {
        const mode = document.getElementById('raidLiveScanModeSelect')?.value || 'accumulate';
        scanWholeRaidBoxGrid(raidScannerImg, mode === 'accumulate' ? 'add' : 'replace');
      }
    });
    document.getElementById('raidRescanBtn')?.addEventListener('click', () => {
      if (raidScannerImg) {
        raidLastLiveSig = '';
        scanRaidLootImage(raidScannerImg, raidScannerCropRect || { x: 0, y: 0, w: raidScannerImg.videoWidth || raidScannerImg.naturalWidth, h: raidScannerImg.videoHeight || raidScannerImg.naturalHeight }, {
          isLive: Boolean(raidLiveStream),
          autoAddLive: Boolean(raidLiveStream && document.getElementById('raidLiveScanAutoAddCb')?.checked)
        });
      }
    });

    const canvas = document.getElementById('raidScannerCanvas');
    if (canvas) {
      let dragging = false;
      let startPt = null;
      let downClient = null;
      let didDrag = false;
      const getViewRect = () => getRaidScannerViewRect(getScannerSourceDimensions(raidScannerImg));
      const toCoords = (evt) => {
        const r = canvas.getBoundingClientRect();
        const vr = raidDragLockedViewRect || getViewRect();
        const u = Math.max(0, Math.min(1, (evt.clientX - r.left) / Math.max(1, r.width)));
        const v = Math.max(0, Math.min(1, (evt.clientY - r.top) / Math.max(1, r.height)));
        return {
          x: vr.x + u * vr.w,
          y: vr.y + v * vr.h
        };
      };
      canvas.addEventListener('pointerdown', (e) => {
        if (!raidScannerImg) return;
        dragging = true;
        didDrag = false;
        downClient = { x: e.clientX, y: e.clientY };
        raidDragLockedViewRect = getViewRect();
        startPt = toCoords(e);
        canvas.setPointerCapture?.(e.pointerId);
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!dragging || !startPt) return;
        if (!didDrag && downClient && Math.hypot(e.clientX - downClient.x, e.clientY - downClient.y) <= 4) {
          return;
        }
        didDrag = true;
        const cur = toCoords(e);
        const rect = {
          x: Math.min(startPt.x, cur.x),
          y: Math.min(startPt.y, cur.y),
          w: Math.abs(cur.x - startPt.x),
          h: Math.abs(cur.y - startPt.y)
        };
        if (raidDragMode === 'box') {
          raidBoxGridRect = rect;
          raidGridFromPreset = false;
        } else {
          raidScannerCropRect = rect;
        }
        drawRaidScannerPreview();
      });
      canvas.addEventListener('pointerup', (e) => {
        const endPt = toCoords(e);
        const screenDist = downClient ? Math.hypot(e.clientX - downClient.x, e.clientY - downClient.y) : 99;
        const isClick = !didDrag && screenDist <= 5;
        dragging = false;
        downClient = null;
        raidDragLockedViewRect = null;
        if (isClick && raidLastBoxSlotTags.length) {
          const dims = getScannerSourceDimensions(raidScannerImg);
          const effBox =
            raidBoxGridRect && raidBoxGridRect.w >= 24 && raidBoxGridRect.h >= 24
              ? raidBoxGridRect
              : { x: 0, y: 0, w: dims.w, h: dims.h };
          const { rows, cols } = getRaidBoxGridDims();
          const col = Math.floor(((endPt.x - effBox.x) / effBox.w) * cols);
          const row = Math.floor(((endPt.y - effBox.y) / effBox.h) * rows);
          const slotTag = raidLastBoxSlotTags.find((t) => t.row === row && t.col === col);
          if (slotTag) {
            const cycle = ['sulfur_ore', 'sulfur', 'gunpowder', 'charcoal', 'satchel', 'c4', 'explosives', 'rocket', 'explo_ammo', 'empty'];
            const nextIdx = (cycle.indexOf(slotTag.key) + 1) % cycle.length;
            slotTag.key = cycle[nextIdx];
            applyBoxSlotTagsToStash(raidLastScanApplyMode);
            return;
          }
          drawRaidScannerPreview();
          return;
        }
        if (didDrag && raidDragMode === 'box' && raidBoxGridRect && (raidBoxGridRect.w < 20 || raidBoxGridRect.h < 20)) {
          raidBoxGridRect = null;
          raidGridFromPreset = false;
        } else if (didDrag && raidDragMode === 'box' && raidBoxGridRect) {
          const dims = getScannerSourceDimensions(raidScannerImg);
          const layoutVal = document.getElementById('raidScannerBoxLayoutSelect')?.value || '8x6';
          if (raidLiveStream || isWidescreenGameFrame(dims)) {
            saveRaidBoxGridNorm(layoutVal, raidBoxGridRect, dims);
            const statusEl = document.getElementById('raidScannerStatusMsg');
            if (statusEl) {
              statusEl.textContent = `📌 Saved custom ${layoutVal} Box Grid — it will auto-load next time!`;
            }
          }
        }
        if (didDrag && raidDragMode === 'inspect' && raidScannerCropRect && (raidScannerCropRect.w < 12 || raidScannerCropRect.h < 12)) {
          raidScannerCropRect = null;
        }
        drawRaidScannerPreview();
      });
    }

    renderRaidStashReadiness();
  }
  // =========================================================================
  // MODULE 2: MONUMENT GUIDE (KEYCARDS, FUSES, CRATES & RESPAWN TIMERS)
  // =========================================================================
  function renderNpcCheeseDiagramSvg(diagramKey) {
    const svgWrap = (inner, legendExtra = '') => `
      <div style="margin:7px 0;">
        <svg viewBox="0 0 420 155" width="100%" height="145" style="display:block; background:linear-gradient(180deg, rgba(9,14,22,0.95), rgba(13,20,34,0.92)); border:1px solid rgba(168,85,247,0.4); border-radius:6px;">
          <defs>
            <marker id="cheeseArrow" markerWidth="6" markerHeight="6" refX="5" refY="3" orient="auto">
              <path d="M0,0 L6,3 L0,6 Z" fill="#38bdf8" />
            </marker>
          </defs>
          ${inner}
        </svg>
        <div class="cheese-diagram-legend">
          <span><strong style="color:#4ade80;">● YOU</strong> = Exact Stand Spot</span>
          <span><strong style="color:#38bdf8;">⇢ Path</strong> = Walk Route</span>
          <span><strong style="color:#f87171;">● AI</strong> = Scientists / Boss</span>
          <span><strong style="color:#fde047;">▬ Solid Wall / Cover</strong></span>
          ${legendExtra}
        </div>
      </div>`;

    const youMarker = (x, y, label = '') => `
      <circle cx="${x}" cy="${y}" r="11" fill="rgba(34,197,94,0.22)" stroke="#4ade80" stroke-width="1" stroke-dasharray="2,2"/>
      <circle cx="${x}" cy="${y}" r="6.5" fill="#22c55e" stroke="#052e16" stroke-width="1.5"/>
      <text x="${x}" y="${y + 2.8}" fill="#052e16" font-size="7.5" font-weight="800" text-anchor="middle">YOU</text>
      ${label ? `<text x="${x}" y="${y - 14}" fill="#86efac" font-size="8.5" font-weight="700" text-anchor="middle">${label}</text>` : ''}`;

    const aiDot = (x, y, txt = 'AI') => `
      <circle cx="${x}" cy="${y}" r="6" fill="#ef4444" stroke="#450a0a" stroke-width="1.2"/>
      <text x="${x}" y="${y + 2.4}" fill="#fff" font-size="6.5" font-weight="800" text-anchor="middle">${txt}</text>`;

    const map = {
      abandoned_military: svgWrap(`
        <polygon points="10,140 10,16 96,16 118,52 118,140" fill="rgba(180,83,9,0.22)" stroke="#d97706" stroke-width="1.2"/>
        <text x="58" y="29" fill="#fde68a" font-size="8" font-weight="700" text-anchor="middle">SAND DUNES (OUTSIDE)</text>
        <line x1="126" y1="14" x2="126" y2="142" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4,3"/>
        <text x="131" y="25" fill="#cbd5e1" font-size="7.5">Chain-Link Fence</text>
        ${youMarker(62, 66, '1. Snipe Fence')}
        <path d="M72 68 L175 88" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
        <rect x="176" y="72" width="10" height="32" rx="2" fill="#64748b" stroke="#fde047" stroke-width="1.4"/>
        <text x="181" y="64" fill="#fde047" font-size="7.5" font-weight="700" text-anchor="middle">Jersey Barrier</text>
        ${youMarker(162, 88, '2. Head-Glitch')}
        <rect x="235" y="34" width="68" height="34" rx="3" fill="#3f6212" stroke="#84cc16"/>
        <text x="269" y="54" fill="#ecfccb" font-size="8" font-weight="700" text-anchor="middle">AMMO TENTS</text>
        <rect x="330" y="92" width="76" height="44" rx="4" fill="#1e293b" stroke="#60a5fa"/>
        <text x="368" y="112" fill="#bfdbfe" font-size="8" font-weight="700" text-anchor="middle">BUNKER</text>
        <text x="368" y="124" fill="#93c5fd" font-size="7" text-anchor="middle">(Computer Stn)</text>
        <line x1="74" y1="64" x2="250" y2="82" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        <line x1="173" y1="88" x2="288" y2="88" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        ${aiDot(256, 84)}${aiDot(296, 90)}${aiDot(310, 56)}
        <text x="284" y="106" fill="#fca5a5" font-size="8" font-weight="700" text-anchor="middle">~7 Scientists Patrol Center</text>
      `),
      harbor: svgWrap(`
        <rect x="12" y="18" width="180" height="120" rx="4" fill="#1e293b" stroke="#64748b"/>
        <text x="102" y="32" fill="#cbd5e1" font-size="8.5" font-weight="700" text-anchor="middle">HARBOR CONCRETE PIER</text>
        <rect x="34" y="48" width="68" height="42" rx="3" fill="#ca8a04" stroke="#fde047" stroke-width="1.5"/>
        <text x="68" y="67" fill="#090b0e" font-size="8" font-weight="800" text-anchor="middle">TALL STACKED</text>
        <text x="68" y="78" fill="#090b0e" font-size="8" font-weight="800" text-anchor="middle">CONTAINERS</text>
        ${youMarker(68, 108, 'Climb Top Container')}
        <path d="M188 76 L236 76" stroke="#f59e0b" stroke-width="6"/>
        <text x="212" y="67" fill="#fde68a" font-size="7.5" font-weight="700" text-anchor="middle">Gangplank</text>
        <polygon points="234,26 404,26 404,132 234,132 222,78" fill="#0f172a" stroke="#38bdf8" stroke-width="1.6"/>
        <text x="318" y="42" fill="#bae6fd" font-size="8.5" font-weight="700" text-anchor="middle">DOCKED CARGO SHIP (10m)</text>
        <line x1="80" y1="106" x2="296" y2="78" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        ${aiDot(265, 76)}${aiDot(302, 78)}${aiDot(342, 74)}
        <text x="320" y="99" fill="#fca5a5" font-size="8" text-anchor="middle">Deck AI hesitates at ramp lip</text>
      `),
      arctic_research: svgWrap(`
        <polygon points="10,140 10,18 92,18 112,68 92,140" fill="#1e3a5f" stroke="#7dd3fc" stroke-width="1.3"/>
        <text x="54" y="32" fill="#e0f2fe" font-size="8" font-weight="700" text-anchor="middle">SNOW ROCKS (OUTSIDE)</text>
        ${youMarker(54, 66, '1. Snipe Lane')}
        <line x1="118" y1="16" x2="118" y2="142" stroke="#94a3b8" stroke-width="2" stroke-dasharray="4,3"/>
        <rect x="164" y="28" width="84" height="24" rx="2" fill="#334155" stroke="#94a3b8"/>
        <text x="206" y="43" fill="#f8fafc" font-size="7.5" font-weight="700" text-anchor="middle">HAB TRAILER A</text>
        <rect x="164" y="72" width="84" height="24" rx="2" fill="#334155" stroke="#94a3b8"/>
        <text x="206" y="87" fill="#f8fafc" font-size="7.5" font-weight="700" text-anchor="middle">HAB TRAILER B</text>
        <text x="206" y="65" fill="#93c5fd" font-size="7.5" text-anchor="middle">Trailer Alley (Heal Reset)</text>
        <rect x="296" y="76" width="110" height="58" rx="4" fill="#1e293b" stroke="#3b82f6" stroke-width="1.6"/>
        <text x="351" y="96" fill="#93c5fd" font-size="8" font-weight="700" text-anchor="middle">BLUE CARD GARAGE</text>
        <text x="351" y="109" fill="#cbd5e1" font-size="7" text-anchor="middle">(Snowmobile Door Frame)</text>
        <path d="M64 68 L280 112" stroke="#38bdf8" stroke-width="1.4" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
        ${youMarker(284, 114, '2. Hold Door Frame')}
        <line x1="65" y1="62" x2="188" y2="118" stroke="#4ade80" stroke-width="1.5" stroke-dasharray="4,3"/>
        <line x1="284" y1="103" x2="205" y2="118" stroke="#4ade80" stroke-width="1.5" stroke-dasharray="4,3"/>
        ${aiDot(165, 118)}${aiDot(196, 120)}${aiDot(228, 118)}
        <text x="195" y="137" fill="#fca5a5" font-size="8" font-weight="700" text-anchor="middle">10x Arctic Scientists (Open Courtyard)</text>
      `),
      train_yard: svgWrap(`
        <rect x="18" y="92" width="108" height="32" rx="3" fill="#7c2d12" stroke="#fb923c" stroke-width="1.5"/>
        <text x="72" y="111" fill="#fed7aa" font-size="8" font-weight="700" text-anchor="middle">DERAILED BOXCAR (COVER)</text>
        ${youMarker(72, 68, 'Crouch Wheel/Car')}
        <rect x="18" y="20" width="84" height="30" rx="3" fill="#334155" stroke="#fde047"/>
        <text x="60" y="38" fill="#fde68a" font-size="8" font-weight="700" text-anchor="middle">SWITCH SHACK (LOS)</text>
        <rect x="206" y="34" width="90" height="74" rx="4" fill="#1e293b" stroke="#94a3b8" stroke-width="1.6"/>
        <text x="251" y="54" fill="#f8fafc" font-size="8.5" font-weight="700" text-anchor="middle">COALING TOWER</text>
        <text x="251" y="66" fill="#cbd5e1" font-size="7" text-anchor="middle">Lower Stairs &amp; Pipes</text>
        <rect x="322" y="26" width="84" height="94" rx="4" fill="#172554" stroke="#3b82f6"/>
        <text x="364" y="70" fill="#93c5fd" font-size="8" font-weight="700" text-anchor="middle">BLUE PUZZLE</text>
        <text x="364" y="82" fill="#cbd5e1" font-size="7" text-anchor="middle">BUILDING</text>
        <line x1="84" y1="68" x2="215" y2="86" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        ${aiDot(222, 86)}${aiDot(250, 96)}${aiDot(282, 88)}
        <text x="248" y="128" fill="#fca5a5" font-size="8" font-weight="700" text-anchor="middle">4x Scientists Spawn Around Coaling Tower</text>
      `),
      airfield: svgWrap(`
        <rect x="14" y="16" width="118" height="44" rx="3" fill="#1e293b" stroke="#64748b"/>
        <text x="73" y="34" fill="#cbd5e1" font-size="8" font-weight="700" text-anchor="middle">SURFACE HANGARS &amp; OFFICE</text>
        <text x="73" y="46" fill="#86efac" font-size="7" text-anchor="middle">(0 Scientists Above Ground!)</text>
        <path d="M73 62 L73 96 L142 96" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
        <text x="108" y="87" fill="#7dd3fc" font-size="7.5" font-weight="700">Ladder Down</text>
        <rect x="146" y="72" width="260" height="66" rx="4" fill="#090d16" stroke="#3b82f6" stroke-width="1.4"/>
        <text x="276" y="86" fill="#93c5fd" font-size="8" font-weight="700" text-anchor="middle">UNDERGROUND TUNNEL &amp; BLUE CARD ROOM</text>
        <rect x="180" y="96" width="18" height="36" fill="#475569" stroke="#fde047" stroke-width="1.5"/>
        <text x="189" y="146" fill="#fde047" font-size="7.5" font-weight="700" text-anchor="middle">Concrete Pillar</text>
        ${youMarker(162, 114, 'Back Up Here!')}
        <line x1="256" y1="88" x2="256" y2="104" stroke="#3b82f6" stroke-width="3"/>
        <line x1="256" y1="122" x2="256" y2="138" stroke="#3b82f6" stroke-width="3"/>
        <text x="256" y="148" fill="#60a5fa" font-size="7.5" font-weight="700" text-anchor="middle">Blue Door</text>
        <line x1="173" y1="114" x2="325" y2="114" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        ${aiDot(312, 114)}${aiDot(338, 108)}${aiDot(362, 118)}
        <text x="342" y="132" fill="#fca5a5" font-size="7.5" font-weight="700" text-anchor="middle">3x AI Funnel Out 1-by-1</text>
      `),
      giant_excavator: svgWrap(`
        <polygon points="10,145 10,16 122,16 144,64 144,145" fill="rgba(120,53,15,0.28)" stroke="#f59e0b" stroke-width="1.5"/>
        <text x="68" y="31" fill="#fde68a" font-size="8" font-weight="700" text-anchor="middle">HIGH DIRT CRATER RIM</text>
        <text x="68" y="42" fill="#86efac" font-size="7" font-weight="700" text-anchor="middle">(SAFE: AI Won't Climb Out!)</text>
        ${youMarker(70, 74, '1. Snipe From Rim')}
        <line x1="146" y1="18" x2="146" y2="142" stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="4,3"/>
        <text x="152" y="29" fill="#fde047" font-size="7.5" font-weight="700">AI Chase Stop Line</text>
        <rect x="174" y="22" width="76" height="28" rx="3" fill="#14532d" stroke="#22c55e"/>
        <text x="212" y="39" fill="#bbf7d0" font-size="7.5" font-weight="700" text-anchor="middle">RECYCLER SHED ROOF</text>
        <path d="M80 70 L205 56" stroke="#38bdf8" stroke-width="1.4" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
        <rect x="248" y="64" width="150" height="66" rx="4" fill="#1e293b" stroke="#94a3b8"/>
        <text x="323" y="80" fill="#f8fafc" font-size="8.5" font-weight="700" text-anchor="middle">EXCAVATOR PIT &amp; CATWALK</text>
        <text x="323" y="92" fill="#cbd5e1" font-size="7" text-anchor="middle">(Stand on Hopper Railings for Diesel Defense)</text>
        <line x1="82" y1="78" x2="292" y2="112" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        ${aiDot(268, 114)}${aiDot(300, 112)}${aiDot(338, 114)}${aiDot(372, 112)}
        <text x="322" y="142" fill="#fca5a5" font-size="8" font-weight="700" text-anchor="middle">18x Pit Scientists Trapped Below</text>
      `),
      missile_silo: svgWrap(`
        <text x="210" y="15" fill="#e9d5ff" font-size="8" font-weight="700" text-anchor="middle">SIDE CROSS-SECTION: CENTRAL MISSILE SHAFT STAIRWELL</text>
        <rect x="20" y="22" width="90" height="28" rx="3" fill="#7f1d1d" stroke="#ef4444"/>
        <text x="65" y="39" fill="#fecaca" font-size="7.5" font-weight="700" text-anchor="middle">RED CARD ENTRY</text>
        <path d="M112 36 L142 54" stroke="#38bdf8" stroke-width="1.6" marker-end="url(#cheeseArrow)"/>
        <line x1="88" y1="58" x2="262" y2="58" stroke="#64748b" stroke-width="4"/>
        <line x1="128" y1="58" x2="256" y2="58" stroke="#38bdf8" stroke-width="2" stroke-dasharray="3,4"/>
        <text x="182" y="48" fill="#93c5fd" font-size="8" font-weight="700" text-anchor="middle">UPPER GRATE FLOOR (HALF-FLIGHT ABOVE)</text>
        ${youMarker(112, 46, 'Stand Here')}
        <line x1="124" y1="48" x2="266" y2="114" stroke="#4ade80" stroke-width="1.8"/>
        <line x1="195" y1="118" x2="395" y2="118" stroke="#64748b" stroke-width="4"/>
        ${aiDot(272, 114)}${aiDot(305, 114)}
        <line x1="266" y1="110" x2="176" y2="62" stroke="#f87171" stroke-width="1.4" stroke-dasharray="3,3"/>
        <text x="234" y="88" fill="#fca5a5" font-size="8" font-weight="700" text-anchor="middle">AI shots hit underside metal!</text>
        <rect x="334" y="76" width="68" height="34" rx="3" fill="#1e293b" stroke="#fde047"/>
        <text x="368" y="91" fill="#fde047" font-size="7.5" font-weight="700" text-anchor="middle">BULKHEAD DOOR</text>
        <text x="368" y="102" fill="#cbd5e1" font-size="6.8" text-anchor="middle">Open → Back 1 Corner</text>
      `),
      launch_site: svgWrap(`
        <rect x="218" y="16" width="184" height="62" rx="4" fill="#1e293b" stroke="#ef4444" stroke-width="1.5"/>
        <text x="310" y="34" fill="#fca5a5" font-size="8.5" font-weight="700" text-anchor="middle">HUGE ROCKET FACTORY (RED CARD)</text>
        <text x="310" y="47" fill="#cbd5e1" font-size="7" text-anchor="middle">Inside: Hold Upper Concrete Stair Landings (8 AI)</text>
        <rect x="20" y="102" width="128" height="40" rx="4" fill="#7c2d12" stroke="#fde047" stroke-width="1.8"/>
        <text x="84" y="119" fill="#fde68a" font-size="8" font-weight="800" text-anchor="middle">COBALT BRICK BOOTH /</text>
        <text x="84" y="131" fill="#fed7aa" font-size="7.5" font-weight="700" text-anchor="middle">RECYCLER SHED DOOR</text>
        ${youMarker(154, 120, 'Peek Doorway (NO WINDOWS!)')}
        <path d="M190 96 L390 96" stroke="#475569" stroke-width="10"/>
        <text x="305" y="99" fill="#e2e8f0" font-size="7.5" font-weight="700" text-anchor="middle">BRADLEY APC PATROL ROAD</text>
        <rect x="292" y="106" width="58" height="28" rx="4" fill="#7f1d1d" stroke="#ef4444" stroke-width="1.6"/>
        <text x="321" y="123" fill="#fecaca" font-size="8" font-weight="700" text-anchor="middle">BRADLEY (7 HV)</text>
        <line x1="166" y1="118" x2="290" y2="118" stroke="#4ade80" stroke-width="1.7" stroke-dasharray="5,3"/>
        <text x="232" y="144" fill="#bae6fd" font-size="7.5" text-anchor="middle">Fire 2 HVs → Hide Behind Brick 4s (Salvo)</text>
      `),
      military_tunnels: svgWrap(`
        <rect x="14" y="20" width="392" height="122" rx="6" fill="#090d16" stroke="#64748b" stroke-width="1.5"/>
        <text x="210" y="34" fill="#cbd5e1" font-size="8" font-weight="700" text-anchor="middle">MAIN SUBTERRANEAN RAIL TUNNEL</text>
        <rect x="24" y="48" width="58" height="32" rx="3" fill="#1e293b" stroke="#84cc16"/>
        <text x="53" y="67" fill="#bef264" font-size="7.5" font-weight="700" text-anchor="middle">ENTRY BOW</text>
        <rect x="114" y="48" width="84" height="34" rx="3" fill="#475569" stroke="#e2e8f0" stroke-width="1.4"/>
        <text x="156" y="63" fill="#fff" font-size="7.5" font-weight="700" text-anchor="middle">DERAILED WHITE</text>
        <text x="156" y="74" fill="#cbd5e1" font-size="7" text-anchor="middle">TANKER / BOXCAR</text>
        ${youMarker(102, 74, 'Right Peek')}
        <rect x="220" y="96" width="114" height="40" rx="4" fill="#1e293b" stroke="#fde047" stroke-width="1.6"/>
        <text x="277" y="112" fill="#fde047" font-size="8" font-weight="700" text-anchor="middle">FUSE / CARD BUNKER</text>
        <text x="277" y="124" fill="#cbd5e1" font-size="7" text-anchor="middle">Crouch Behind Desk (Corner for Frags!)</text>
        ${youMarker(240, 120)}
        <line x1="112" y1="68" x2="262" y2="64" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        ${aiDot(268, 62)}${aiDot(302, 66)}${aiDot(338, 62)}
        <text x="364" y="118" fill="#fca5a5" font-size="7.5" font-weight="700" text-anchor="middle">RED ELITE VAULT</text>
      `),
      underwater_labs: svgWrap(`
        <rect x="16" y="62" width="102" height="76" rx="4" fill="#0c4a6e" stroke="#38bdf8" stroke-width="1.6"/>
        <text x="67" y="94" fill="#bae6fd" font-size="8.5" font-weight="700" text-anchor="middle">🌊 OCEAN</text>
        <text x="67" y="106" fill="#bae6fd" font-size="8" font-weight="700" text-anchor="middle">MOONPOOL SHAFT</text>
        <text x="67" y="122" fill="#86efac" font-size="7" text-anchor="middle">(Drop Here to Heal!)</text>
        <rect x="118" y="24" width="286" height="58" rx="4" fill="#1e293b" stroke="#64748b" stroke-width="1.5"/>
        <line x1="252" y1="24" x2="252" y2="46" stroke="#f59e0b" stroke-width="4"/>
        <line x1="252" y1="68" x2="252" y2="82" stroke="#f59e0b" stroke-width="4"/>
        <text x="252" y="17" fill="#fde047" font-size="8" font-weight="700" text-anchor="middle">CRACK CLOSED BULKHEAD DOOR</text>
        <path d="M67 62 L67 52 L176 52" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
        ${youMarker(198, 52, 'Sidestep Frame')}
        <line x1="208" y1="54" x2="332" y2="54" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        ${aiDot(338, 52)}${aiDot(366, 56)}
        <text x="352" y="72" fill="#fca5a5" font-size="7.5" font-weight="700" text-anchor="middle">Locked AI Pushes Door 1-by-1</text>
      `),
      small_oil_rig: svgWrap(`
        <text x="210" y="14" fill="#fde68a" font-size="8" font-weight="700" text-anchor="middle">SIDE CUTAWAY: SMALL OIL RIG (L1 DOCK → L4 TOP HELIPAD)</text>
        <rect x="20" y="108" width="90" height="32" rx="3" fill="#0c4a6e" stroke="#38bdf8"/>
        <text x="65" y="127" fill="#bae6fd" font-size="7.5" font-weight="700" text-anchor="middle">RHIB AT DOCK PILINGS</text>
        <line x1="115" y1="118" x2="385" y2="118" stroke="#475569" stroke-width="3"/>
        <line x1="135" y1="88" x2="385" y2="88" stroke="#64748b" stroke-width="3"/>
        <text x="352" y="105" fill="#94a3b8" font-size="7.5">L1–L3 Bow Grates</text>
        <line x1="150" y1="58" x2="395" y2="58" stroke="#94a3b8" stroke-width="4"/>
        <text x="225" y="72" fill="#cbd5e1" font-size="7.5" font-weight="700">L4 TOP HELIPAD + RED CARD DOOR</text>
        <rect x="28" y="24" width="110" height="28" rx="4" fill="#7c2d12" stroke="#fb923c" stroke-width="1.7"/>
        <text x="83" y="41" fill="#fed7aa" font-size="8" font-weight="800" text-anchor="middle">ORANGE CRANE LADDER / VENT</text>
        ${youMarker(146, 36, 'Sprint Here After Crate!')}
        <path d="M312 46 L166 36" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
        <rect x="316" y="36" width="54" height="20" rx="3" fill="#451a03" stroke="#f59e0b"/>
        <text x="343" y="49" fill="#fde68a" font-size="7.5" font-weight="700" text-anchor="middle">🔒 CRATE</text>
        ${aiDot(225, 53)}${aiDot(245, 53)}${aiDot(265, 53)}
        <line x1="158" y1="38" x2="222" y2="52" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        <text x="245" y="28" fill="#fca5a5" font-size="7.5" font-weight="700" text-anchor="middle">6x Heavies Funnel Up L4 Stairs</text>
      `),
      large_oil_rig: svgWrap(`
        <text x="210" y="14" fill="#fde68a" font-size="8" font-weight="700" text-anchor="middle">SIDE CUTAWAY: LARGE OIL RIG (L1 DOCK → L6 TOP HELIPAD &amp; RED CRANE)</text>
        <rect x="16" y="114" width="96" height="28" rx="3" fill="#0c4a6e" stroke="#38bdf8"/>
        <text x="64" y="131" fill="#bae6fd" font-size="7.5" font-weight="700" text-anchor="middle">UNDER-DOCK WATER SAFE</text>
        <line x1="120" y1="120" x2="396" y2="120" stroke="#475569" stroke-width="3"/>
        <line x1="138" y1="94" x2="396" y2="94" stroke="#64748b" stroke-width="3"/>
        <text x="345" y="109" fill="#94a3b8" font-size="7.5">L1–L5 Stair Grates</text>
        <line x1="145" y1="68" x2="398" y2="68" stroke="#cbd5e1" stroke-width="4"/>
        <text x="275" y="81" fill="#e2e8f0" font-size="7.5" font-weight="700">L6 HELIPAD + RED CARD DOOR</text>
        <rect x="18" y="22" width="114" height="30" rx="4" fill="#7f1d1d" stroke="#ef4444" stroke-width="1.8"/>
        <text x="75" y="36" fill="#fecaca" font-size="8" font-weight="800" text-anchor="middle">TALL RED CRANE CAB</text>
        <text x="75" y="46" fill="#fde68a" font-size="7" text-anchor="middle">(NW Corner Behind Pad)</text>
        ${youMarker(142, 36, 'Climb Crane')}
        <path d="M318 56 L160 36" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
        <rect x="322" y="45" width="54" height="20" rx="3" fill="#451a03" stroke="#f59e0b"/>
        <text x="349" y="58" fill="#fde68a" font-size="7.5" font-weight="700" text-anchor="middle">🔒 CRATE</text>
        ${aiDot(220, 62)}${aiDot(238, 62)}${aiDot(256, 62)}
        <line x1="154" y1="38" x2="216" y2="60" stroke="#4ade80" stroke-width="1.6" stroke-dasharray="4,3"/>
        <text x="255" y="28" fill="#fca5a5" font-size="7.5" font-weight="700" text-anchor="middle">12x Heavies Clump on Lower Crane Bend (+F1 Nades)</text>
      `),
      outpost: svgWrap(`
        <rect x="128" y="18" width="268" height="118" rx="8" fill="rgba(34,197,94,0.12)" stroke="#22c55e" stroke-dasharray="5,3"/>
        <text x="262" y="34" fill="#86efac" font-size="8.5" font-weight="700" text-anchor="middle">OUTPOST SAFE ZONE SENTRY PERIMETER</text>
        <rect x="150" y="50" width="108" height="36" rx="4" fill="#1e293b" stroke="#3b82f6"/>
        <text x="204" y="66" fill="#93c5fd" font-size="7.5" font-weight="700" text-anchor="middle">BLUE CARD SHOP (100)</text>
        <text x="204" y="77" fill="#cbd5e1" font-size="6.8" text-anchor="middle">+ Jackhammer (150 Scrap)</text>
        <rect x="272" y="50" width="108" height="36" rx="4" fill="#1e293b" stroke="#f59e0b"/>
        <text x="326" y="66" fill="#fde68a" font-size="7.5" font-weight="700" text-anchor="middle">NPC CZ-721 CONTAINER</text>
        <text x="326" y="77" fill="#cbd5e1" font-size="6.8" text-anchor="middle">(Oil Rig 200 Scrap Mission)</text>
        <text x="262" y="114" fill="#fca5a5" font-size="8" font-weight="700" text-anchor="middle">⚠️ Holster Weapons &gt;5s Before Crossing Fence (No Barrel Hits!)</text>
        ${youMarker(54, 72, 'Holster Here')}
        <path d="M68 72 L145 72" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
      `),
      bandit_camp: svgWrap(`
        <rect x="128" y="18" width="268" height="118" rx="8" fill="rgba(234,179,8,0.1)" stroke="#f59e0b" stroke-dasharray="5,3"/>
        <text x="262" y="34" fill="#fde68a" font-size="8.5" font-weight="700" text-anchor="middle">BANDIT CAMP SWAMP SAFE PERIMETER</text>
        <rect x="150" y="50" width="108" height="38" rx="4" fill="#1e293b" stroke="#ef4444"/>
        <text x="204" y="66" fill="#fca5a5" font-size="7.5" font-weight="700" text-anchor="middle">WOOD WEAPON SHACK</text>
        <text x="204" y="78" fill="#fde047" font-size="7" font-weight="700" text-anchor="middle">F1 Grenades = 8 Scrap Each!</text>
        <rect x="272" y="50" width="108" height="38" rx="4" fill="#1e293b" stroke="#22c55e"/>
        <text x="326" y="66" fill="#86efac" font-size="7.5" font-weight="700" text-anchor="middle">CASINO &amp; FERTILIZER</text>
        <text x="326" y="78" fill="#cbd5e1" font-size="6.8" text-anchor="middle">(3 Scrap per 2 Fertilizer)</text>
        ${youMarker(54, 72, 'Clean Hotbar')}
        <path d="M68 72 L145 72" stroke="#38bdf8" stroke-width="1.6" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
      `),
      heli_tower: svgWrap(`
        <rect x="24" y="34" width="102" height="92" rx="4" fill="#1e293b" stroke="#4ade80" stroke-width="1.8"/>
        <text x="75" y="52" fill="#86efac" font-size="8.5" font-weight="700" text-anchor="middle">TC-AUTHED TOWER</text>
        <text x="75" y="65" fill="#cbd5e1" font-size="7.5" text-anchor="middle">Window Embrasures</text>
        <text x="75" y="78" fill="#fde047" font-size="7.5" font-weight="700" text-anchor="middle">+ Solid Roof Overhead</text>
        <text x="75" y="112" fill="#93c5fd" font-size="7" text-anchor="middle">(OR Launch Cobalt Brick)</text>
        ${youMarker(108, 60)}
        <ellipse cx="294" cy="54" rx="40" ry="14" fill="#7f1d1d" stroke="#ef4444" stroke-width="1.6"/>
        <line x1="244" y1="32" x2="344" y2="32" stroke="#f59e0b" stroke-width="3.5"/>
        <text x="294" y="23" fill="#fde047" font-size="8.5" font-weight="700" text-anchor="middle">Main Rotor (900 HP = 2× DMG)</text>
        <line x1="334" y1="54" x2="382" y2="48" stroke="#ef4444" stroke-width="4"/>
        <circle cx="384" cy="48" r="7" fill="none" stroke="#f59e0b" stroke-width="2"/>
        <text x="372" y="70" fill="#fde047" font-size="8" font-weight="700" text-anchor="middle">Tail (500 HP)</text>
        <line x1="120" y1="58" x2="288" y2="34" stroke="#4ade80" stroke-width="1.7" stroke-dasharray="5,3"/>
        <line x1="120" y1="61" x2="376" y2="48" stroke="#4ade80" stroke-width="1.4" stroke-dasharray="4,4"/>
        <text x="260" y="130" fill="#fca5a5" font-size="8" font-weight="700" text-anchor="middle">Keep TC Auth ON so Heli fires 0 Rocket Barrages!</text>
      `),
      cargo_bridge: svgWrap(`
        <polygon points="36,110 340,110 388,68 78,68" fill="#1e293b" stroke="#38bdf8" stroke-width="1.6"/>
        <text x="90" y="128" fill="#7dd3fc" font-size="7.5" font-weight="700" text-anchor="middle">1. Rear Stern Ladder</text>
        ${youMarker(78, 86, 'Stern')}
        <path d="M90 84 L152 72" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="4,3" marker-end="url(#cheeseArrow)"/>
        <rect x="154" y="54" width="66" height="20" rx="2" fill="#ca8a04" stroke="#fde047"/>
        <text x="187" y="67" fill="#090b0e" font-size="7.5" font-weight="800" text-anchor="middle">YELLOW BOXES</text>
        <rect x="272" y="28" width="76" height="40" rx="3" fill="#334155" stroke="#94a3b8"/>
        <text x="310" y="47" fill="#f8fafc" font-size="8" font-weight="700" text-anchor="middle">CAPTAIN BRIDGE</text>
        <text x="310" y="59" fill="#fde047" font-size="7" text-anchor="middle">(Hold Outer Stairs!)</text>
        <line x1="195" y1="60" x2="266" y2="54" stroke="#4ade80" stroke-width="1.7" stroke-dasharray="4,3"/>
        ${aiDot(272, 54)}${aiDot(318, 88)}${aiDot(245, 92)}
      `)
    };
    return map[diagramKey] || map.military_tunnels;
  }

  function getMonumentReadiness(monument) {
    const kc = appState.squadKeycards || DEFAULT_SQUAD_KEYCARDS;
    const missing = [];
    (monument.cardsNeeded || []).forEach((c) => {
      const k = String(c).toLowerCase();
      if (!kc[k]) missing.push(`${c} Card`);
    });
    const needFuses = Number(monument.fusesNeeded || 0);
    if (needFuses > Number(kc.fuses || 0)) {
      missing.push(`${needFuses}× Fuse`);
    }
    return { ready: missing.length === 0, missing };
  }

  function renderMonumentKeycardsStrip() {
    const strip = document.getElementById('monumentKeycardsStrip');
    if (!strip) return;
    const kc = { ...DEFAULT_SQUAD_KEYCARDS, ...(appState.squadKeycards || {}) };
    const readyCount = DATA.monuments.filter((m) => getMonumentReadiness(m).ready).length;
    strip.innerHTML = `
      <span style="font-size:11px; font-family:var(--font-mono); font-weight:700; color:#bae6fd;">🎫 SQUAD KEYCARDS IN BASE:</span>
      <button type="button" class="filter-pill kc-card-btn ${kc.green ? 'active' : ''}" data-card="green" style="${kc.green ? 'border-color:#22c55e; color:#4ade80;' : ''}">🟢 Green Card ${kc.green ? '✓' : '✕'}</button>
      <button type="button" class="filter-pill kc-card-btn ${kc.blue ? 'active' : ''}" data-card="blue" style="${kc.blue ? 'border-color:#3b82f6; color:#93c5fd;' : ''}">🔵 Blue Card ${kc.blue ? '✓' : '✕'}</button>
      <button type="button" class="filter-pill kc-card-btn ${kc.red ? 'active' : ''}" data-card="red" style="${kc.red ? 'border-color:#ef4444; color:#fca5a5;' : ''}">🔴 Red Card ${kc.red ? '✓' : '✕'}</button>
      <div style="display:inline-flex; align-items:center; gap:5px; font-size:11px; font-family:var(--font-mono); color:#fde68a; background:rgba(9,14,22,0.75); padding:2px 8px; border-radius:999px; border:1px solid rgba(245,158,11,0.35);">
        <span>⚡ Fuses:</span>
        <button type="button" class="btn btn-sm kc-fuse-step" data-delta="-1" style="padding:0 5px; font-size:11px;">−</button>
        <strong id="kcFuseCountVal">${Number(kc.fuses || 0)}</strong>
        <button type="button" class="btn btn-sm kc-fuse-step" data-delta="1" style="padding:0 5px; font-size:11px;">+</button>
      </div>
      <span style="margin-left:auto; font-size:11px; font-family:var(--font-mono); color:#86efac;">✅ ${readyCount}/${DATA.monuments.length} runnable</span>
    `;
    strip.querySelectorAll('.kc-card-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const card = btn.getAttribute('data-card');
        appState.squadKeycards = { ...DEFAULT_SQUAD_KEYCARDS, ...(appState.squadKeycards || {}) };
        appState.squadKeycards[card] = !appState.squadKeycards[card];
        syncStateToServer();
        renderMonumentAtlas();
      });
    });
    strip.querySelectorAll('.kc-fuse-step').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = parseInt(btn.getAttribute('data-delta'), 10) || 0;
        appState.squadKeycards = { ...DEFAULT_SQUAD_KEYCARDS, ...(appState.squadKeycards || {}) };
        appState.squadKeycards.fuses = Math.max(0, Math.min(20, Number(appState.squadKeycards.fuses || 0) + d));
        syncStateToServer();
        renderMonumentAtlas();
      });
    });
  }

  function renderMonumentAtlas() {
    renderMonumentKeycardsStrip();
    const detailEl = document.getElementById('selectedMonumentDetail');
    const listEl = document.getElementById('monumentAtlasList');
    if (!detailEl || !listEl) return;

    const m = DATA.monuments.find((item) => item.id === selectedMonumentId) || DATA.monuments[0];
    if (m) {
      const neededBadges =
        m.cardsNeeded.length > 0
          ? m.cardsNeeded.map((c) => `<span class="keycard-tag keycard-${c}">${c} Card</span>`).join(' ')
          : '<span class="target-tier-tag">No Card Needed</span>';

      const fuseBadge =
        m.fusesNeeded > 0
          ? `<span class="keycard-tag keycard-Fuse">🔌 ${m.fusesNeeded}x Electric Fuse</span>`
          : `<span class="keycard-tag keycard-Green">✅ No Fuse Needed (0 Fuse)</span>`;

      const foundBadges =
        m.cardsFound.length > 0
          ? m.cardsFound.map((c) => `<span class="keycard-tag keycard-${c}">Gives ${c} Card</span>`).join(' ')
          : '<span class="target-tier-tag">Endgame Elite Loot</span>';

      const utilitiesHtml =
        Array.isArray(m.utilities) && m.utilities.length > 0
          ? `<div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
              ${m.utilities
                .map(
                  (u) =>
                    `<span style="font-size:10.5px; font-family:var(--font-mono); background:rgba(59,130,246,0.14); border:1px solid rgba(96,165,250,0.35); color:#93c5fd; padding:2px 7px; border-radius:4px;">⚙️ ${u}</span>`
                )
                .join('')}
            </div>`
          : '';

      const realMatches =
        bfMapData && Array.isArray(bfMapData.monuments)
          ? bfMapData.monuments.filter((rm) => bfDoesMonumentMatchAtlas(rm.type, m))
          : [];
      const selSpot = getSelectedBuildSpot();
      const resolvedGrids = realMatches.map((rm) => bfWorldToGrid(rm.x, rm.y, bfMapData.size));
      const activeGrid = resolvedGrids[0] || (bfMapData ? 'N/A' : m.defaultPos.grid);
      const gridBadgeText =
        bfMapData
          ? realMatches.length > 0
            ? realMatches
                .map((rm, idx) => {
                  const g = resolvedGrids[idx];
                  const d = selSpot ? ` (${Math.round(Math.hypot(rm.x - selSpot.wx, rm.y - selSpot.wy))}m)` : '';
                  return `[${g}]${d}`;
                })
                .join(' • ')
            : '[N/A on Map]'
          : `[${m.defaultPos.grid}]`;

      const powerGridHtml = m.powerGrid
        ? `<div style="margin-bottom:10px; padding:10px 12px; border-radius:6px; background:rgba(245, 158, 11, 0.1); border:1px solid rgba(245, 158, 11, 0.45);">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
              <strong style="font-size:12px; color:#fbbf24;">⚡ HEAVY FUSE POWER GRID — ${escapeHtml(m.powerGrid.label)}</strong>
              <span style="font-family:var(--font-mono); font-size:10.5px; color:#fde68a;">9,600s (2h 40m) per Heavy Fuse • Locked once placed</span>
            </div>
            <div style="font-size:11.5px; color:var(--text-secondary); margin-bottom:8px;">
              ${m.powerGrid.isHub
                ? 'Powers Green Recyclers (50% → 60% yield, 4.5s tick at Max Stage) + unlocks map-wide Stage 1/2/3 rooms and the 75% Red Recycler here.'
                : `Connecting Heavy Fuses at Power Plant (${m.powerGrid.fuses}× Heavy Fuses for Stage ${m.powerGrid.stage}) powers this monument's locked bonus loot room.`}
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-sm mon-heavy-fuse-btn" data-hf-name="Power Plant [${activeGrid}] — Heavy Fuse (2h 40m)" data-hf-sec="9600" data-hf-color="#f59e0b" style="border-color:#f59e0b; color:#fde047;">⏱️ Heavy Fuse (2h40m)</button>
              <button type="button" class="btn btn-sm mon-heavy-fuse-btn" data-hf-name="Power Grid Stage 1 (1× Heavy Fuse)" data-hf-sec="9600" data-hf-color="#22c55e">Stage 1 (1×)</button>
              <button type="button" class="btn btn-sm mon-heavy-fuse-btn" data-hf-name="Power Grid Stage 2 (4× Heavy Fuses)" data-hf-sec="9600" data-hf-color="#3b82f6">Stage 2 (4×)</button>
              <button type="button" class="btn btn-sm mon-heavy-fuse-btn" data-hf-name="Power Grid Max Stage + 75% Red Recycler" data-hf-sec="9600" data-hf-color="#ef4444">Max / 75% Red Recycler</button>
            </div>
          </div>`
        : '';

      const cheeseVideoUrl = m.npcCheese?.videoQuery
        ? `https://www.youtube.com/results?search_query=${encodeURIComponent(m.npcCheese.videoQuery)}`
        : '';
      const npcCheeseHtml = m.npcCheese
        ? `<div style="margin-top:12px; padding:11px 12px; border-radius:6px; background:rgba(168, 85, 247, 0.1); border:1px solid rgba(168, 85, 247, 0.45);">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:7px;">
              <strong style="font-size:12.5px; color:#e9d5ff;">🥷 NPC CHEESE &amp; EXACT SPOT MAP</strong>
              <div style="display:flex; gap:6px; flex-wrap:wrap;">
                ${cheeseVideoUrl ? `<a href="${cheeseVideoUrl}" target="_blank" rel="noopener" style="font-family:var(--font-mono); font-size:10.5px; padding:2px 7px; border-radius:4px; background:rgba(239,68,68,0.18); border:1px solid rgba(239,68,68,0.45); color:#fecaca; text-decoration:none; font-weight:700;">🎥 Watch Spot Clips ↗</a>` : ''}
                ${m.rusthelpUrl ? `<a href="${m.rusthelpUrl}" target="_blank" rel="noopener" style="font-family:var(--font-mono); font-size:10.5px; padding:2px 7px; border-radius:4px; background:rgba(59,130,246,0.18); border:1px solid rgba(96,165,250,0.45); color:#bfdbfe; text-decoration:none; font-weight:700;">📖 RustHelp ↗</a>` : ''}
              </div>
            </div>
            ${m.npcCheese.spotTitle ? `<div class="cheese-spot-banner"><strong style="color:#4ade80;">📍 EXACT CHEESE LOCATION:</strong> ${escapeHtml(m.npcCheese.spotTitle)}</div>` : ''}
            ${m.npcCheese.diagram ? renderNpcCheeseDiagramSvg(m.npcCheese.diagram) : ''}
            ${Array.isArray(m.npcCheese.routeSteps) && m.npcCheese.routeSteps.length ? `
              <div class="cheese-route-box">
                <div style="font-size:10.5px; font-family:var(--font-mono); font-weight:700; color:#7dd3fc;">🧭 HOW TO WALK / CLIMB TO THIS SPOT:</div>
                <ol class="cheese-route-list">
                  ${m.npcCheese.routeSteps.map((st) => `<li>${escapeHtml(st)}</li>`).join('')}
                </ol>
              </div>` : ''}
            <div style="font-size:11.5px; color:#cbd5e1; margin-bottom:4px;">
              <strong style="color:#fca5a5;">Threat:</strong> ${escapeHtml(m.npcCheese.aiThreat)}
            </div>
            <div style="font-size:11.5px; color:#cbd5e1; margin-bottom:8px;">
              <strong style="color:#86efac;">Budget Kit:</strong> ${escapeHtml(m.npcCheese.recommendedKit)}
            </div>
            <ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:5px; font-size:12px; color:#e2e8f0; line-height:1.45;">
              ${(m.npcCheese.tips || []).map((tip) => `<li>${escapeHtml(tip)}</li>`).join('')}
            </ul>
          </div>`
        : '';

      const needCallout = m.cardsNeeded.length > 0 ? m.cardsNeeded.map((c) => `${c} Card`).join(' + ') : 'None';
      const fuseCallout = `${m.fusesNeeded || 0} Fuse`;
      const givesCallout = m.cardsFound.length > 0 ? m.cardsFound.map((c) => `${c} Card`).join(' + ') : 'Elite Loot';
      const calloutString = `[${activeGrid}] ${m.name} — Need: ${needCallout} + ${fuseCallout} -> Gives: ${givesCallout} | Respawn ${m.respawnMin}m`;

      const nextChainMonuments = m.cardsFound.length > 0
        ? DATA.monuments
            .filter((other) => other.id !== m.id && Array.isArray(other.cardsNeeded) && other.cardsNeeded.some((c) => m.cardsFound.includes(c)))
            .sort((a, b) => (a.tier || 0) - (b.tier || 0))
        : [];
      const cardChainHtml = nextChainMonuments.length > 0
        ? `<div id="monCardChainStrip" style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin:0 0 10px 0; padding:6px 8px; border-radius:6px; background:rgba(15,23,42,0.55); border:1px solid rgba(148,163,184,0.22);">
            <span style="font-size:10.5px; font-family:var(--font-mono); font-weight:700; color:#bae6fd;">🔑 CARD CHAIN NEXT:</span>
            ${nextChainMonuments.map((nm) => {
              const matchedCards = (nm.cardsNeeded || []).filter((c) => m.cardsFound.includes(c));
              const primaryCard = matchedCards[0] || m.cardsFound[0] || 'Green';
              return `<button type="button" class="filter-pill mon-chain-jump-btn" data-mid="${escapeHtml(nm.id)}" style="padding:2px 8px; font-size:10.5px;">→ ${escapeHtml(nm.name)} <span class="keycard-tag keycard-${escapeHtml(primaryCard)}" style="margin-left:3px; padding:0 4px; font-size:9.5px;">${escapeHtml(nm.cardsNeeded.join('+'))}</span></button>`;
            }).join('')}
          </div>`
        : `<div id="monCardChainStrip" style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin:0 0 10px 0; padding:6px 8px; border-radius:6px; background:rgba(15,23,42,0.45); border:1px solid rgba(148,163,184,0.18);">
            <span style="font-size:10.5px; font-family:var(--font-mono); font-weight:700; color:#fde68a;">🏁 CARD CHAIN NEXT:</span>
            <span style="font-size:11px; color:var(--text-secondary);">Endgame tier — spends cards for Elite / Locked Crate loot.</span>
          </div>`;

      detailEl.innerHTML = `
        <div style="background:linear-gradient(155deg, rgba(205,65,43,0.14), var(--bg-card)); border:1px solid var(--rust-orange); border-radius:8px; padding:14px;">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap;">
            <div>
              <div style="font-family:var(--font-display); font-size:18px; font-weight:700; color:#fff;">
                🏛️ ${escapeHtml(m.name)} <span style="font-family:var(--font-mono); font-size:12px; color:var(--sulfur-yellow);">${escapeHtml(gridBadgeText)}</span>
              </div>
              <div style="font-size:12px; color:var(--text-secondary); margin-top:2px;">
                Tier ${m.tier} Monument • Radiation: <strong style="color:#fff;">${escapeHtml(m.radRequired)}</strong>
                ${m.rusthelpUrl ? ` • <a href="${escapeHtml(m.rusthelpUrl)}" target="_blank" rel="noopener" style="color:#60a5fa; text-decoration:none; font-weight:600;">📖 RustHelp Wiki ↗</a>` : ''}
              </div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
              <button type="button" class="btn btn-sm" id="monCopyCalloutBtn" style="border-color:#94a3b8; color:#e2e8f0;">📋 Copy Callout</button>
              ${realMatches.length > 0 ? `<button type="button" class="btn btn-sm" id="monFocusMapBtn" style="border-color:#38bdf8; color:#bae6fd;">📍 Ping on Map</button>` : ''}
              <button type="button" class="btn btn-primary btn-sm" id="startMonumentTimerBtn" data-mid="${escapeHtml(m.id)}">
                ${m.safeZone ? `🚨 Safe Zone Hostile (${m.respawnMin}m)` : `⏱️ Completed! Start ${m.respawnMin}m Timer`}
              </button>
            </div>
          </div>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin:10px 0;">
            <div><span style="font-size:11px; color:var(--text-secondary);">NEED:</span> ${neededBadges}</div>
            <div>${fuseBadge}</div>
            <div><span style="font-size:11px; color:var(--text-secondary);">GET:</span> ${foundBadges}</div>
          </div>

          ${cardChainHtml}
          ${utilitiesHtml}
          ${powerGridHtml}

          <div style="display:flex; gap:12px; flex-wrap:wrap; font-family:var(--font-mono); font-size:11px; background:rgba(0,0,0,0.3); padding:8px 10px; border-radius:5px;">
            ${m.crates.locked ? `<span style="color:#ef4444;">🔒 ${m.crates.locked} Locked Crate</span>` : ''}
            ${m.crates.elite ? `<span style="color:#f87171;">💎 ${m.crates.elite} Elite Crates</span>` : ''}
            <span style="color:#4ade80;">🟢 ${m.crates.military} Military Crates</span>
            <span>📦 ${m.crates.normal} Normal Crates</span>
            ${m.crates.diesel ? `<span style="color:var(--sulfur-yellow);">🛢️ ${m.crates.diesel} Diesel Barrels</span>` : ''}
          </div>

          <ul class="step-list">
            ${m.steps.map((s, idx) => `<li><strong style="color:var(--sulfur-yellow);">#${idx + 1}</strong> <span>${escapeHtml(s)}</span></li>`).join('')}
          </ul>
          ${npcCheeseHtml}
        </div>
      `;

      detailEl.querySelector('#monCopyCalloutBtn')?.addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        await copyTextToClipboard(calloutString);
        flashButtonFeedback(btn, '✓ Copied!');
        showTacticalToast(`Copied callout: ${calloutString}`, 'ok');
      });
      detailEl.querySelectorAll('.mon-chain-jump-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextId = btn.getAttribute('data-mid');
          if (!nextId) return;
          selectedMonumentId = nextId;
          renderMonumentAtlas();
        });
      });
      detailEl.querySelector('#monFocusMapBtn')?.addEventListener('click', () => {
        const rm = realMatches[0];
        if (!rm) return;
        switchAppTab('tab-basefinder');
        bfFocusWorldPoint(rm.x, rm.y, 1.75);
        showTacticalToast(`Centered Tactical Map on ${m.name} [${activeGrid}]`, 'ok');
      });
      detailEl.querySelector('#startMonumentTimerBtn')?.addEventListener('click', (e) => {
        const suffix = m.safeZone ? 'Safe Zone Hostile' : 'Respawn';
        const color = m.safeZone ? '#ef4444' : '#3b82f6';
        startSquadTimer(`${m.name} [${activeGrid}] — ${suffix}`, m.respawnMin * 60, color);
        flashButtonFeedback(e.currentTarget);
      });
      detailEl.querySelectorAll('.mon-heavy-fuse-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const name = btn.getAttribute('data-hf-name') || 'Power Plant — Heavy Fuse';
          const sec = parseInt(btn.getAttribute('data-hf-sec'), 10) || 9600;
          const color = btn.getAttribute('data-hf-color') || '#f59e0b';
          startSquadTimer(name, sec, color);
          flashButtonFeedback(btn);
        });
      });
    }

    const monQuery = (document.getElementById('monumentSearchInput')?.value || '').trim().toLowerCase();
    const filtered = DATA.monuments.filter((item) => {
      if (selectedMonumentFilter === 'ready_now' && !getMonumentReadiness(item).ready) return false;
      if (selectedMonumentFilter === 'get_green' && !item.cardsFound.includes('Green')) return false;
      if (selectedMonumentFilter === 'get_blue' && !item.cardsFound.includes('Blue')) return false;
      if (selectedMonumentFilter === 'get_red' && !item.cardsFound.includes('Red')) return false;
      if (selectedMonumentFilter === 'tier3' && item.tier !== 3) return false;
      if (selectedMonumentFilter === 'heavy_fuse' && !item.powerGrid) return false;
      if (selectedMonumentFilter === 'npc_cheese' && !item.npcCheese) return false;
      if (monQuery) {
        const hay = [
          item.name,
          item.biome,
          ...(item.cardsNeeded || []),
          ...(item.cardsFound || []),
          ...(item.utilities || []),
          item.npcCheese?.spotTitle || ''
        ].join(' ').toLowerCase();
        if (!hay.includes(monQuery)) return false;
      }
      return true;
    });

    listEl.innerHTML = filtered
      .map((item) => {
        const isAct = item.id === selectedMonumentId;
        const readiness = getMonumentReadiness(item);
        const readyPill = readiness.ready
          ? `<span class="keycard-tag keycard-Green">✅ READY</span>`
          : `<span class="keycard-tag" style="background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.4); color:#fca5a5;">🔒 Need ${escapeHtml(readiness.missing.join(' + '))}</span>`;
        const fusePill =
          item.fusesNeeded > 0
            ? `<span class="keycard-tag keycard-Fuse">🔌 ${item.fusesNeeded} Fuse</span>`
            : `<span class="keycard-tag keycard-Green">0 Fuse</span>`;
        let listGridText = `[${item.defaultPos.grid}]`;
        if (bfMapData && Array.isArray(bfMapData.monuments)) {
          const itemMatches = bfMapData.monuments.filter((rm) => bfDoesMonumentMatchAtlas(rm.type, item));
          if (itemMatches.length > 0) {
            const grids = Array.from(new Set(itemMatches.map((rm) => bfWorldToGrid(rm.x, rm.y, bfMapData.size))));
            listGridText = grids.length <= 2 ? `[${grids.join(', ')}]` : `[${grids.slice(0, 2).join(', ')} +${grids.length - 2}]`;
          } else {
            listGridText = '[—]';
          }
        }
        return `
          <div class="monument-item ${isAct ? 'active' : ''}" data-mid="${item.id}">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <div style="font-family:var(--font-display); font-weight:700; font-size:14px; color:#fff;">
                ${item.name} <span style="font-family:var(--font-mono); font-size:11px; color:var(--text-secondary);">${listGridText}</span>
              </div>
              <div style="display:flex; gap:4px; align-items:center; flex-wrap:wrap; justify-content:flex-end;">
                ${readyPill}
                ${fusePill}
              </div>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px; font-size:11px;">
              <span style="color:var(--text-secondary);">Need: ${item.cardsNeeded.join(' + ') || 'None'}</span>
              <span>→</span>
              <span style="color:var(--card-green); font-weight:600;">Get: ${item.cardsFound.join(', ') || 'Elite Crates'}</span>
              <span style="margin-left:auto; font-family:var(--font-mono); color:var(--text-secondary);">☢️ ${item.radRequired}</span>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.monument-item').forEach((el) => {
      el.addEventListener('click', () => {
        selectedMonumentId = el.getAttribute('data-mid');
        renderMonumentAtlas();
      });
    });

    const bossPanel = document.getElementById('bossNpcCheesePanel');
    if (bossPanel && Array.isArray(DATA.bossNpcCheese)) {
      bossPanel.innerHTML = `
        <div style="font-family:var(--font-display); font-size:14px; font-weight:700; color:#e9d5ff; margin-bottom:8px;">
          🥷 ROAMING BOSS &amp; EVENT NPC CHEESE (PATROL HELI &amp; CARGO SHIP)
        </div>
        <div class="grid-2" style="gap:12px;">
          ${DATA.bossNpcCheese
            .map((b) => {
              const bUrl = b.videoQuery ? `https://www.youtube.com/results?search_query=${encodeURIComponent(b.videoQuery)}` : '';
              return `
                <div style="padding:12px; border-radius:7px; background:rgba(168, 85, 247, 0.08); border:1px solid rgba(168, 85, 247, 0.35);">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:6px;">
                    <div style="font-weight:700; font-size:13.5px; color:#fff;">${escapeHtml(b.name)}</div>
                    ${bUrl ? `<a href="${bUrl}" target="_blank" rel="noopener" style="font-family:var(--font-mono); font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(239,68,68,0.18); border:1px solid rgba(239,68,68,0.45); color:#fecaca; text-decoration:none; font-weight:700;">🎥 Watch Clips ↗</a>` : ''}
                  </div>
                  ${b.spotTitle ? `<div class="cheese-spot-banner"><strong style="color:#4ade80;">📍 SPOT:</strong> ${escapeHtml(b.spotTitle)}</div>` : ''}
                  ${b.diagram ? renderNpcCheeseDiagramSvg(b.diagram) : ''}
                  ${Array.isArray(b.routeSteps) && b.routeSteps.length ? `
                    <div class="cheese-route-box">
                      <div style="font-size:10px; font-family:var(--font-mono); font-weight:700; color:#7dd3fc;">🧭 ROUTE TO THIS SPOT:</div>
                      <ol class="cheese-route-list">
                        ${b.routeSteps.map((st) => `<li>${escapeHtml(st)}</li>`).join('')}
                      </ol>
                    </div>` : ''}
                  <div style="font-size:11px; color:#fca5a5; margin-bottom:3px;"><strong>Threat:</strong> ${escapeHtml(b.threat)}</div>
                  <div style="font-size:11px; color:#86efac; margin-bottom:7px;"><strong>Kit:</strong> ${escapeHtml(b.kit)}</div>
                  <ul style="margin:0; padding-left:18px; display:flex; flex-direction:column; gap:4px; font-size:11.5px; color:#cbd5e1; line-height:1.45;">
                    ${(b.tips || []).map((t) => `<li>${escapeHtml(t)}</li>`).join('')}
                  </ul>
                </div>`;
            })
            .join('')}
        </div>`;
    }
  }

  function initMonumentsModule() {
    document.querySelectorAll('#monumentFilterBar .filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('#monumentFilterBar .filter-pill').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        selectedMonumentFilter = btn.getAttribute('data-mfilter');
        renderMonumentAtlas();
      });
    });
    document.getElementById('monumentSearchInput')?.addEventListener('input', renderMonumentAtlas);
  }

  // =========================================================================
  // MODULE 3: LIVE MONUMENT & EVENT TIMERS
  // =========================================================================
  const alerted60sIds = new Set();
  const alertedDoneIds = new Set();
  const DESKTOP_NOTIFY_KEY = 'rust_desktop_notify_enabled';
  let selectedTimerPresetFilter = 'essential';
  let desktopNotificationsEnabled =
    typeof Notification !== 'undefined' &&
    Notification.permission === 'granted' &&
    localStorage.getItem(DESKTOP_NOTIFY_KEY) === '1';
  let lastHudStructureSig = '';
  let lastCardsStructureSig = '';

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) {
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }

  function getTimerRemainingMs(timer, now = Date.now()) {
    if (!timer) return 0;
    if (timer.paused && typeof timer.pausedRemMs === 'number') {
      return Math.max(0, timer.pausedRemMs);
    }
    return Math.max(0, (timer.endsAt || 0) - now);
  }

  function formatEndClock(ts) {
    if (!ts || !Number.isFinite(ts)) return '--:--';
    try {
      return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hour12: false });
    } catch (_) {
      const d = new Date(ts);
      return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
  }

  function seedTimerAlertSets(timers, opts = {}) {
    const now = Date.now();
    const seedSub60 = opts.seedSub60 !== false;
    const seedDone = opts.seedDone !== false;
    (timers || []).forEach((t) => {
      if (!t || !t.id) return;
      const remSec = Math.ceil(getTimerRemainingMs(t, now) / 1000);
      if (seedDone && remSec <= 0) {
        alerted60sIds.add(t.id);
        alertedDoneIds.add(t.id);
      } else if (seedSub60 && remSec > 0 && remSec <= 60) {
        alerted60sIds.add(t.id);
      }
    });
  }

  function fireTimerNotification(title, body) {
    if (!desktopNotificationsEnabled || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    try {
      const notif = new Notification(title, { body, tag: `rust-timer-${title}` });
      setTimeout(() => {
        try {
          notif.close();
        } catch (_) {}
      }, 8000);
    } catch (_) {}
  }

  function syncDesktopNotifyBtn() {
    const btn = document.getElementById('desktopNotifyBtn');
    if (!btn) return;
    if (typeof Notification === 'undefined') {
      btn.textContent = '🔔 Desktop Notify: N/A';
      btn.disabled = true;
      return;
    }
    if (Notification.permission === 'denied') {
      desktopNotificationsEnabled = false;
      btn.textContent = '🔔 Desktop Notify: BLOCKED';
      btn.style.borderColor = '';
      return;
    }
    if (desktopNotificationsEnabled && Notification.permission === 'granted') {
      btn.textContent = '🔔 Desktop Notify: ON';
      btn.style.borderColor = '#22c55e';
    } else {
      desktopNotificationsEnabled = false;
      btn.textContent = '🔔 Desktop Notify: OFF';
      btn.style.borderColor = '';
    }
  }

  function startSquadTimer(name, durationSec, color = '#cd412b') {
    const cleanDur = Math.max(1, Math.round(Number(durationSec) || 0));
    const now = Date.now();
    const timer = {
      id: 't-' + now + '-' + Math.random().toString(36).slice(2, 6),
      name: String(name || 'Squad Timer'),
      durationSec: cleanDur,
      startedAt: now,
      endsAt: now + cleanDur * 1000,
      paused: false,
      pausedRemMs: null,
      color
    };
    if (cleanDur <= 60) {
      alerted60sIds.add(timer.id);
    }
    appState.activeTimers.unshift(timer);
    syncStateToServer();
    renderTimersTick();
  }

  async function triggerTimerDiscordAlert(timer, eventType = 'complete') {
    if (!timer || !timer.id) return;
    const cfg = { ...DEFAULT_DISCORD_CONFIG, ...(appState.discordConfig || {}) };
    if (!hasDiscordAlertTarget()) return;
    if (eventType === 'complete' && cfg.notifyOnComplete === false) return;
    if (eventType === '60s' && !cfg.notifyOn60s) return;

    const flagKey = eventType === '60s' ? 'discord60sSent' : 'discordDoneSent';
    if (timer[flagKey]) return;
    timer[flagKey] = true;

    if (isServerConnected) {
      try {
        const res = await fetch('/api/discord/timer-alert', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Squad-Pin': getSquadPin()
          },
          body: JSON.stringify({
            timerId: timer.id,
            timerName: timer.name,
            endsAt: timer.endsAt,
            eventType
          })
        });
        if (res.ok) return;
      } catch (_) {}
    }

    const is60s = eventType === '60s';
    await sendDiscordAlert(
      is60s ? `⏳ 60s Warning: ${timer.name}` : `✅ Timer Ready: ${timer.name}`,
      is60s
        ? `**${timer.name}** finishes in **under 60 seconds**!`
        : `**${timer.name}** has finished / respawned! Ready to run now.`,
      is60s ? 0xf59e0b : 0x22c55e,
      { silent: true }
    );
  }

  function adjustSquadTimer(id, deltaSec) {
    const t = (appState.activeTimers || []).find((item) => item.id === id);
    if (!t) return;
    const now = Date.now();
    const nextRemMs = Math.max(0, getTimerRemainingMs(t, now) + deltaSec * 1000);
    const nextRemSec = Math.ceil(nextRemMs / 1000);
    if (t.paused) {
      t.pausedRemMs = nextRemMs;
    } else {
      t.startedAt = now;
      t.endsAt = now + nextRemMs;
    }
    if (nextRemSec > (t.durationSec || 0)) {
      t.durationSec = nextRemSec;
    }
    if (nextRemSec > 60) {
      alerted60sIds.delete(t.id);
      alertedDoneIds.delete(t.id);
      t.discord60sSent = false;
      t.discordDoneSent = false;
    } else if (nextRemSec > 0) {
      alerted60sIds.add(t.id);
      alertedDoneIds.delete(t.id);
      t.discordDoneSent = false;
    }
    syncStateToServer();
    renderTimersTick();
  }

  function togglePauseSquadTimer(id) {
    const t = (appState.activeTimers || []).find((item) => item.id === id);
    if (!t) return;
    const now = Date.now();
    if (t.paused) {
      const remMs = Math.max(0, typeof t.pausedRemMs === 'number' ? t.pausedRemMs : (t.durationSec || 0) * 1000);
      t.paused = false;
      t.pausedRemMs = null;
      t.endsAt = now + remMs;
    } else {
      const remMs = getTimerRemainingMs(t, now);
      if (remMs <= 0) return;
      t.paused = true;
      t.pausedRemMs = remMs;
    }
    syncStateToServer();
    renderTimersTick();
  }

  function restartSquadTimer(id) {
    const t = (appState.activeTimers || []).find((item) => item.id === id);
    if (!t) return;
    const now = Date.now();
    const dur = Math.max(1, Number(t.durationSec) || 60);
    t.paused = false;
    t.pausedRemMs = null;
    t.startedAt = now;
    t.endsAt = now + dur * 1000;
    t.discordDoneSent = false;
    t.discord60sSent = false;
    alertedDoneIds.delete(t.id);
    if (dur <= 60) {
      alerted60sIds.add(t.id);
    } else {
      alerted60sIds.delete(t.id);
    }
    syncStateToServer();
    renderTimersTick();
  }

  function removeSquadTimer(id) {
    appState.activeTimers = (appState.activeTimers || []).filter((t) => t.id !== id);
    alerted60sIds.delete(id);
    alertedDoneIds.delete(id);
    syncStateToServer();
    renderTimersTick();
  }

  function renderTimerPresets() {
    const grid = document.getElementById('timerPresetsGrid');
    if (!grid) return;

    const allPresets = DATA.timerPresets || [];
    const essCount = allPresets.filter((p) => Boolean(p.essential)).length;
    const essBtn = document.querySelector('#timerPresetFilterBar .filter-pill[data-tfilter="essential"]');
    const allBtn = document.querySelector('#timerPresetFilterBar .filter-pill[data-tfilter="all"]');
    if (essBtn) essBtn.textContent = `⚡ Essential (${essCount})`;
    if (allBtn) allBtn.textContent = `All (${allPresets.length})`;

    const tq = (document.getElementById('timerPresetSearch')?.value || '').trim().toLowerCase();
    const presets = allPresets.filter((p) => {
      if (tq) {
        const hay = `${p.name} ${p.category} ${p.hint || ''}`.toLowerCase();
        return hay.includes(tq);
      }
      if (selectedTimerPresetFilter === 'all') return true;
      if (selectedTimerPresetFilter === 'essential') return Boolean(p.essential);
      return p.group === selectedTimerPresetFilter;
    });

    grid.innerHTML = presets
      .map((p) => {
        const safeColor = /^[#a-zA-Z0-9(),.\s%-]+$/.test(String(p.color || '')) ? p.color : '#cd412b';
        return `
        <div class="target-card preset-timer-card" data-pid="${escapeHtml(p.id)}" style="border-left: 3px solid ${safeColor};">
          <div class="target-card-top">
            <span class="target-tier-tag">${escapeHtml(p.category)}</span>
            <span style="font-family:var(--font-mono); font-size:12px; color:#fff; font-weight:700;">
              ${formatDuration(p.durationSec)}
            </span>
          </div>
          <div class="target-name">${escapeHtml(p.name)}</div>
          ${p.hint ? `<div class="timer-preset-hint">${escapeHtml(p.hint)}</div>` : ''}
          <div style="font-size:11px; color:var(--sulfur-yellow); font-family:var(--font-mono);">
            ▶ Click to Start Live Timer
          </div>
        </div>
      `;
      })
      .join('');
  }

  function renderTimersTick() {
    const now = Date.now();
    const container = document.getElementById('activeTimersContainer');
    const hudStrip = document.getElementById('hudTimersStrip');
    const navCount = document.getElementById('navTimerCount');

    const timers = appState.activeTimers || [];
    if (navCount) navCount.textContent = String(timers.length);

    let soonestActive = null;
    let soonestRemSec = Infinity;
    let readyCount = 0;

    // Evaluate live states & fire transition alerts (never on paused timers)
    const snapshots = timers.map((t) => {
      const remMs = getTimerRemainingMs(t, now);
      const remSec = Math.max(0, Math.ceil(remMs / 1000));
      const isPaused = Boolean(t.paused && remSec > 0);
      const isCompleted = remSec <= 0;
      const isUrgent = !isPaused && remSec > 0 && remSec <= 60;

      if (!isPaused) {
        if (isUrgent && !alerted60sIds.has(t.id)) {
          alerted60sIds.add(t.id);
          playAlertSound('urgent');
          fireTimerNotification('⏳ 60s Warning', `${t.name} has ${formatDuration(remSec)} left`);
          triggerTimerDiscordAlert(t, '60s');
        }
        if (isCompleted && !alertedDoneIds.has(t.id)) {
          alertedDoneIds.add(t.id);
          playAlertSound('complete');
          fireTimerNotification('✅ Timer Ready', `${t.name} completed / respawned!`);
          triggerTimerDiscordAlert(t, 'complete');
        }
      }

      if (isCompleted) {
        readyCount++;
      } else if (!isPaused && remSec < soonestRemSec) {
        soonestRemSec = remSec;
        soonestActive = t;
      }

      return { timer: t, remSec, isPaused, isCompleted, isUrgent };
    });

    // Live browser tab countdown
    if (soonestActive) {
      const shortName = soonestActive.name.length > 26 ? soonestActive.name.slice(0, 24) + '…' : soonestActive.name;
      document.title = `[${formatDuration(soonestRemSec)}] ${shortName} — ${BASE_DOC_TITLE}`;
    } else if (readyCount > 0) {
      document.title = `[READY x${readyCount}] — ${BASE_DOC_TITLE}`;
    } else {
      document.title = BASE_DOC_TITLE;
    }

    const clearDoneBtn = document.getElementById('clearDoneTimersBtn');
    if (clearDoneBtn) {
      clearDoneBtn.style.display = readyCount > 0 ? '' : 'none';
      if (readyCount > 0) clearDoneBtn.textContent = `🧹 Clear Done (${readyCount})`;
    }

    // Update Header HUD Strip without thrashing active nodes
    if (hudStrip) {
      const visibleSnaps = snapshots.slice(0, 4);
      const extraCount = Math.max(0, snapshots.length - visibleSnaps.length);
      const hudSig =
        snapshots.length === 0
          ? 'empty'
          : visibleSnaps.map((s) => `${s.timer.id}:${s.timer.name}:${s.timer.color}`).join('|') +
            (extraCount > 0 ? `|+${extraCount}` : '');

      if (hudSig !== lastHudStructureSig) {
        lastHudStructureSig = hudSig;
        if (snapshots.length === 0) {
          hudStrip.innerHTML = `<span style="font-family: var(--font-mono); font-size: 11px; color: var(--text-muted);">No active monument timers — start one in Map or Timers</span>`;
        } else {
          const pillsHtml = visibleSnaps
            .map(({ timer: t }) => {
              const safeColor = /^[#a-zA-Z0-9(),.\s%-]+$/.test(String(t.color || '')) ? t.color : '#cd412b';
              return `
                <div class="hud-timer-pill" data-tid="${escapeHtml(t.id)}" title="Click to open Timers tab">
                  <span style="color:${safeColor};">●</span>
                  <span>${escapeHtml(t.name)}</span>
                  <strong class="hud-timer-countdown" style="color:#fff;">--:--</strong>
                </div>
              `;
            })
            .join('');
          const moreHtml =
            extraCount > 0 ? `<button type="button" class="hud-timer-more" title="View all active timers">+${extraCount} more</button>` : '';
          hudStrip.innerHTML = pillsHtml + moreHtml;
        }
      }

      if (snapshots.length > 0) {
        const pills = hudStrip.querySelectorAll('.hud-timer-pill');
        visibleSnaps.forEach((snap, idx) => {
          const pill = pills[idx];
          if (!pill) return;
          pill.classList.toggle('urgent', snap.isUrgent);
          pill.classList.toggle('completed', snap.isCompleted);
          pill.classList.toggle('paused', snap.isPaused);
          const countEl = pill.querySelector('.hud-timer-countdown');
          if (countEl) {
            if (snap.isCompleted) {
              countEl.textContent = 'READY!';
              countEl.style.color = '#4ade80';
            } else if (snap.isPaused) {
              countEl.textContent = `${formatDuration(snap.remSec)} ⏸`;
              countEl.style.color = '#facc15';
            } else {
              countEl.textContent = formatDuration(snap.remSec);
              countEl.style.color = snap.isUrgent ? '#fca5a5' : '#fff';
            }
          }
        });
      }
    }

    // Update Main Timers Tab without rebuilding nodes during 1s ticks
    if (!container) return;
    const cardsSig =
      snapshots.length === 0
        ? 'empty'
        : snapshots.map((s) => `${s.timer.id}:${s.timer.name}:${s.timer.color}`).join('|');

    if (cardsSig !== lastCardsStructureSig) {
      lastCardsStructureSig = cardsSig;
      if (snapshots.length === 0) {
        container.innerHTML = `
          <div style="grid-column: 1 / -1; padding: 26px; text-align: center; background: var(--bg-card); border-radius: 8px; color: var(--text-secondary);">
            No active countdowns running. Click any Monument / Oil Rig / Cargo / Bradley preset below to start a shared squad timer!
          </div>
        `;
        return;
      }

      container.innerHTML = snapshots
        .map(({ timer: t }) => {
          const safeColor = /^[#a-zA-Z0-9(),.\s%-]+$/.test(String(t.color || '')) ? t.color : '#cd412b';
          const safeId = escapeHtml(t.id);
          return `
            <div class="timer-card" data-tid="${safeId}" style="border-top: 2px solid ${safeColor};">
              <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px;">
                <div style="font-family:var(--font-display); font-weight:700; font-size:15px; color:#fff;">
                  ${escapeHtml(t.name)}
                </div>
                <button type="button" class="btn btn-sm remove-timer-btn" data-tact="remove" data-tid="${safeId}" title="Remove timer">✕</button>
              </div>
              <div class="timer-meta-row">
                <span class="timer-status-text">LIVE</span>
                <span class="timer-eta-text">Ready --:--</span>
              </div>
              <div class="timer-countdown">--:--</div>
              <div class="timer-progress-bar">
                <div class="timer-progress-fill" style="width:100%; background:${safeColor};"></div>
              </div>
              <div class="timer-actions-row">
                <button type="button" class="btn btn-sm timer-btn-mini" data-tact="sub60" data-tid="${safeId}">-1m</button>
                <button type="button" class="btn btn-sm timer-btn-mini" data-tact="add60" data-tid="${safeId}">+1m</button>
                <button type="button" class="btn btn-sm timer-btn-mini timer-pause-btn" data-tact="pause" data-tid="${safeId}">⏸ Pause</button>
                <button type="button" class="btn btn-sm timer-btn-mini" data-tact="restart" data-tid="${safeId}">↻ Reset</button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    if (snapshots.length === 0) return;

    const cards = container.querySelectorAll('.timer-card');
    snapshots.forEach((snap, idx) => {
      const card = cards[idx];
      if (!card) return;
      const t = snap.timer;
      card.classList.toggle('urgent', snap.isUrgent);
      card.classList.toggle('completed', snap.isCompleted);
      card.classList.toggle('paused', snap.isPaused);

      const statusEl = card.querySelector('.timer-status-text');
      if (statusEl) {
        statusEl.textContent = snap.isCompleted
          ? 'COMPLETED / RESPAWNED'
          : snap.isPaused
          ? 'PAUSED'
          : snap.isUrgent
          ? 'URGENT (<60s)'
          : 'LIVE';
      }

      const etaEl = card.querySelector('.timer-eta-text');
      if (etaEl) {
        etaEl.textContent = snap.isCompleted
          ? 'Ready now'
          : snap.isPaused
          ? 'Paused'
          : `Ready ${formatEndClock(t.endsAt)}`;
      }

      const countEl = card.querySelector('.timer-countdown');
      if (countEl) {
        if (snap.isCompleted) {
          countEl.textContent = 'COMPLETED / RESPAWNED!';
          countEl.style.color = '#4ade80';
        } else if (snap.isPaused) {
          countEl.textContent = `${formatDuration(snap.remSec)} ⏸`;
          countEl.style.color = '#facc15';
        } else if (snap.isUrgent) {
          countEl.textContent = formatDuration(snap.remSec);
          countEl.style.color = '#f87171';
        } else {
          countEl.textContent = formatDuration(snap.remSec);
          countEl.style.color = '#fff';
        }
      }

      const fillEl = card.querySelector('.timer-progress-fill');
      if (fillEl) {
        const pct = t.durationSec > 0 ? Math.min(100, Math.max(0, (snap.remSec / t.durationSec) * 100)) : 0;
        fillEl.style.width = `${pct}%`;
      }

      const pauseBtn = card.querySelector('.timer-pause-btn');
      if (pauseBtn) {
        pauseBtn.textContent = snap.isPaused ? '▶ Resume' : '⏸ Pause';
        pauseBtn.disabled = snap.isCompleted && !snap.isPaused;
      }
    });
  }

  function initTimerModule() {
    seedTimerAlertSets(appState.activeTimers, { seedSub60: true, seedDone: true });
    renderTimerPresets();
    renderTimersTick();
    syncDesktopNotifyBtn();
    const timerTickInterval = setInterval(renderTimersTick, 1000);
    cleanupCallbacks.push(() => clearInterval(timerTickInterval));

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) renderTimersTick();
    });

    document.getElementById('desktopNotifyBtn')?.addEventListener('click', () => {
      if (typeof Notification === 'undefined') return;
      if (desktopNotificationsEnabled) {
        desktopNotificationsEnabled = false;
        try { localStorage.setItem(DESKTOP_NOTIFY_KEY, '0'); } catch (_) {}
        syncDesktopNotifyBtn();
        return;
      }
      if (Notification.permission === 'granted') {
        desktopNotificationsEnabled = true;
        try { localStorage.setItem(DESKTOP_NOTIFY_KEY, '1'); } catch (_) {}
        syncDesktopNotifyBtn();
        fireTimerNotification('🔔 Rust Companion Ready', 'Desktop timer notifications are active.');
        return;
      }
      if (Notification.permission === 'denied') {
        syncDesktopNotifyBtn();
        alert('Notifications are blocked in your browser site settings. Allow notifications for this site to enable them.');
        return;
      }
      Notification.requestPermission().then((perm) => {
        desktopNotificationsEnabled = perm === 'granted';
        try { localStorage.setItem(DESKTOP_NOTIFY_KEY, desktopNotificationsEnabled ? '1' : '0'); } catch (_) {}
        syncDesktopNotifyBtn();
        if (desktopNotificationsEnabled) {
          fireTimerNotification('🔔 Rust Companion Ready', 'Desktop timer notifications are active.');
        }
      });
    });

    document.getElementById('hudTimersStrip')?.addEventListener('click', (e) => {
      if (e.target.closest('.hud-timer-pill, .hud-timer-more')) {
        switchAppTab('tab-timers');
      }
    });

    document.getElementById('activeTimersContainer')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-tact]');
      if (!btn) return;
      const tact = btn.getAttribute('data-tact');
      const tid = btn.getAttribute('data-tid');
      if (!tid) return;
      if (tact === 'remove') removeSquadTimer(tid);
      else if (tact === 'sub60') adjustSquadTimer(tid, -60);
      else if (tact === 'add60') adjustSquadTimer(tid, 60);
      else if (tact === 'pause') togglePauseSquadTimer(tid);
      else if (tact === 'restart') restartSquadTimer(tid);
    });

    document.getElementById('timerPresetsGrid')?.addEventListener('click', (e) => {
      const card = e.target.closest('.preset-timer-card');
      if (!card) return;
      const pid = card.getAttribute('data-pid');
      const preset = (DATA.timerPresets || []).find((p) => p.id === pid);
      if (preset) {
        startSquadTimer(preset.name, preset.durationSec, preset.color);
      }
    });

    document.querySelectorAll('.timer-despawn-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sec = Math.max(1, parseInt(btn.getAttribute('data-dsec'), 10) || 0);
        const label = btn.getAttribute('data-dlabel') || btn.textContent.trim() || 'Despawn Timer';
        const color = safeCssColor(btn.getAttribute('data-dcolor'), '#eab308');
        if (sec <= 0) return;
        startSquadTimer(label, sec, color);
        flashButtonFeedback(btn);
        showTacticalToast(`Started ${label} (${Math.round(sec / 60)}m)`, 'ok');
      });
    });

    document.getElementById('timerPresetFilterBar')?.addEventListener('click', (e) => {
      const pill = e.target.closest('[data-tfilter]');
      if (!pill) return;
      selectedTimerPresetFilter = pill.getAttribute('data-tfilter') || 'all';
      document.querySelectorAll('#timerPresetFilterBar .filter-pill').forEach((b) => {
        b.classList.toggle('active', b === pill);
      });
      renderTimerPresets();
    });
    document.getElementById('timerPresetSearch')?.addEventListener('input', renderTimerPresets);

    document.getElementById('customQuickDurationBar')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.timer-quick-dur');
      if (!btn) return;
      const secTotal = Math.max(0, parseInt(btn.getAttribute('data-sec'), 10) || 0);
      const hEl = document.getElementById('customTimerHour');
      const mEl = document.getElementById('customTimerMin');
      const sEl = document.getElementById('customTimerSec');
      if (hEl) hEl.value = String(Math.floor(secTotal / 3600));
      if (mEl) mEl.value = String(Math.floor((secTotal % 3600) / 60));
      if (sEl) sEl.value = String(secTotal % 60);
    });

    document.getElementById('testAudioAlarmBtn')?.addEventListener('click', () => {
      playAlertSound('complete');
    });

    document.getElementById('clearDoneTimersBtn')?.addEventListener('click', () => {
      const now = Date.now();
      appState.activeTimers = (appState.activeTimers || []).filter((t) => {
        const isDone = Math.ceil(getTimerRemainingMs(t, now) / 1000) <= 0;
        if (isDone) {
          alerted60sIds.delete(t.id);
          alertedDoneIds.delete(t.id);
        }
        return !isDone;
      });
      syncStateToServer();
      renderTimersTick();
    });

    document.getElementById('clearAllTimersBtn')?.addEventListener('click', () => {
      appState.activeTimers = [];
      alerted60sIds.clear();
      alertedDoneIds.clear();
      syncStateToServer();
      renderTimersTick();
    });

    const submitCustomTimer = () => {
      const labelEl = document.getElementById('customTimerLabel');
      const label = labelEl?.value.trim() || 'Custom Squad Timer';
      const hrs = Math.max(0, parseInt(document.getElementById('customTimerHour')?.value, 10) || 0);
      const mins = Math.max(0, parseInt(document.getElementById('customTimerMin')?.value, 10) || 0);
      const secs = Math.max(0, parseInt(document.getElementById('customTimerSec')?.value, 10) || 0);
      const total = hrs * 3600 + mins * 60 + secs;
      if (total <= 0) return;
      startSquadTimer(label, total, '#eab308');
      if (labelEl) labelEl.value = '';
    };

    document.getElementById('startCustomTimerBtn')?.addEventListener('click', submitCustomTimer);
    ['customTimerLabel', 'customTimerHour', 'customTimerMin', 'customTimerSec'].forEach((id) => {
      document.getElementById(id)?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          submitCustomTimer();
        }
      });
    });
  }

  // =========================================================================
  // MODULE 4: PLANT GENETICS CROSSBREEDING SOLVER & BERRY TEA LAB
  // =========================================================================
  function formatGenesCircles(genesStr) {
    const clean = String(genesStr || '').toUpperCase().replace(/[^GYHWX]/g, '');
    return (
      '<div class="gene-slots">' +
      clean
        .split('')
        .map((g) => `<span class="gene-circle gene-${g}">${g}</span>`)
        .join('') +
      '</div>'
    );
  }

  const GENE_WEIGHT_MAP = { G: 0.6, Y: 0.6, H: 0.6, W: 1.0, X: 1.0 };
  let selectedRecipeIdx = 0;
  let lastSolvedRecipes = [];
  let lastSolvedCrop = 'Hemp';
  let lastCloneNumMap = new Map();
  let lastCloneLocMap = new Map();
  let lastHighlightedGenes = new Set();

  function geneCounts(genes) {
    let g = 0;
    let y = 0;
    let h = 0;
    let w = 0;
    let x = 0;
    for (let i = 0; i < genes.length; i++) {
      const c = genes[i];
      if (c === 'G') g++;
      else if (c === 'Y') y++;
      else if (c === 'H') h++;
      else if (c === 'W') w++;
      else if (c === 'X') x++;
    }
    return { g, y, h, w, x, bad: w + x };
  }

  function isGodCloneForGoal(genes, targetGoal) {
    if (!genes || genes.length !== 6) return false;
    const c = geneCounts(genes);
    if (c.bad > 0) return false;
    if (targetGoal === 'YYYYGG') return c.y >= 4 && c.g >= 2;
    if (targetGoal === 'GGGGYY') return c.g >= 4 && c.y >= 2;
    if (targetGoal === 'GGGYHY') return c.g >= 3 && c.y >= 2 && c.h >= 1;
    if (targetGoal === 'CUSTOM') return c.bad === 0 && (c.g + c.y) >= 5;
    return c.g === 3 && c.y === 3;
  }

  function getGeneticsFilters() {
    const parseOptInt = (id) => {
      const raw = document.getElementById(id)?.value?.trim();
      if (raw === '' || raw === undefined) return null;
      const n = parseInt(raw, 10);
      return Number.isNaN(n) ? null : Math.max(0, Math.min(6, n));
    };
    const minD = Math.max(2, Math.min(8, parseInt(document.getElementById('geneticsMinDonors')?.value, 10) || 2));
    const maxD = Math.max(minD, Math.min(8, parseInt(document.getElementById('geneticsMaxDonors')?.value, 10) || 5));
    const maxGen = parseInt(document.getElementById('geneticsMaxGen')?.value, 10) === 1 ? 1 : 2;
    const slotTargets = [1, 2, 3, 4, 5, 6].map((idx) => {
      const v = (document.getElementById(`filterSlot${idx}`)?.value || '').toUpperCase().trim();
      return /^[GYHWX]$/.test(v) ? v : '';
    });
    return {
      targetGoal: document.getElementById('geneticsTargetGoal')?.value || 'GGGYYY',
      minDonors: minD,
      maxDonors: maxD,
      maxGen,
      allowDupes: Boolean(document.getElementById('geneticsAllowDupesCb')?.checked ?? true),
      exactG: parseOptInt('filterCountG'),
      exactY: parseOptInt('filterCountY'),
      exactH: parseOptInt('filterCountH'),
      slotTargets,
      minChance: parseFloat(document.getElementById('filterMinChance')?.value || '0') || 0
    };
  }

  function hasActiveResultFilter(f) {
    return (
      f.exactG !== null ||
      f.exactY !== null ||
      f.exactH !== null ||
      f.slotTargets.some(Boolean) ||
      f.minChance > 0
    );
  }

  function matchesResultFilters(genes, exactChance, f) {
    if (exactChance + 1e-6 < f.minChance) return false;
    const c = geneCounts(genes);
    if (f.exactG !== null && c.g !== f.exactG) return false;
    if (f.exactY !== null && c.y !== f.exactY) return false;
    if (f.exactH !== null && c.h !== f.exactH) return false;
    for (let i = 0; i < 6; i++) {
      if (f.slotTargets[i] && genes[i] !== f.slotTargets[i]) return false;
    }
    return true;
  }

  function scoreCloneAgainstTarget(genes, targetGoal, exactChance = 1, genSteps = 1, donorCount = 4, filters = null) {
    const c = geneCounts(genes);
    const goalPattern = targetGoal === 'CUSTOM' ? 'GGGYYY' : targetGoal;
    const tc = geneCounts(goalPattern);
    const isGod = isGodCloneForGoal(genes, targetGoal);

    let score = c.g * 16 + c.y * 16 + c.h * 9 - c.x * 22 - c.w * 24;
    if (targetGoal !== 'CUSTOM') {
      score -= Math.abs(c.g - tc.g) * 6 + Math.abs(c.y - tc.y) * 6 + Math.abs(c.h - tc.h) * 4;
    } else if (filters) {
      if (filters.exactG !== null) score -= Math.abs(c.g - filters.exactG) * 14;
      if (filters.exactY !== null) score -= Math.abs(c.y - filters.exactY) * 14;
      if (filters.exactH !== null) score -= Math.abs(c.h - filters.exactH) * 14;
      for (let i = 0; i < 6; i++) {
        if (filters.slotTargets[i] && genes[i] === filters.slotTargets[i]) score += 18;
      }
    }

    if (isGod) {
      score += exactChance === 1 ? 520 : 190 * exactChance;
    } else if (c.bad === 0 && exactChance === 1) {
      score += 85;
    }
    score += exactChance * 45;
    score -= (genSteps - 1) * 30;
    score -= donorCount * 0.25;
    return score;
  }

  function simulateCrossbreed(centerGenes, donorClones, targetGoal = 'GGGYYY') {
    const resultGenes = [];
    const slotBreakdown = [];
    let exactChance = 1;
    let canUseAnyCenter = true;
    const tc = geneCounts(targetGoal === 'CUSTOM' ? 'GGGYYY' : targetGoal);
    const preferOrder = tc.y > tc.g ? ['Y', 'G', 'H', 'X', 'W'] : ['G', 'Y', 'H', 'X', 'W'];

    for (let slot = 0; slot < 6; slot++) {
      const centerGene = centerGenes[slot];
      const centerWeight = GENE_WEIGHT_MAP[centerGene] || DATA.geneWeights[centerGene]?.weight || 0.6;
      const totals = {};

      donorClones.forEach((d) => {
        const g = d[slot];
        const w = GENE_WEIGHT_MAP[g] || DATA.geneWeights[g]?.weight || 0.6;
        totals[g] = Number(((totals[g] || 0) + w).toFixed(2));
      });

      let maxDonorWeight = 0;
      Object.values(totals).forEach((w) => {
        if (w > maxDonorWeight) maxDonorWeight = w;
      });

      if (maxDonorWeight <= 1.0) {
        canUseAnyCenter = false;
      }

      let finalGene = centerGene;
      let tiedGenes = [centerGene];
      let slotChance = 1;
      let winningWeight = centerWeight;

      if (maxDonorWeight > centerWeight) {
        tiedGenes = Object.entries(totals)
          .filter(([, w]) => w === maxDonorWeight)
          .map(([g]) => g);
        tiedGenes.sort((a, b) => preferOrder.indexOf(a) - preferOrder.indexOf(b));
        finalGene = tiedGenes[0];
        slotChance = 1 / tiedGenes.length;
        winningWeight = maxDonorWeight;
        exactChance *= slotChance;
      }

      resultGenes.push(finalGene);
      slotBreakdown.push({
        slot: slot + 1,
        centerGene,
        winningGene: finalGene,
        tiedGenes,
        slotChance,
        winningWeight,
        totals
      });
    }

    return {
      offspring: resultGenes.join(''),
      exactChance,
      canUseAnyCenter,
      slotBreakdown
    };
  }

  function generateDonorCombos(pool, allowDupes, minDonors = 2, maxDonors = 5) {
    const n = pool.length;
    const combos = [];
    const seenKeys = new Set();
    const addCombo = (arr) => {
      if (arr.length < minDonors || arr.length > maxDonors) return;
      const key = [...arr].sort().join('|');
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      combos.push(arr);
    };

    // 1. Subsets of distinct saved clones
    const capN = Math.min(n, 10);
    const maxMask = 1 << capN;
    for (let mask = 1; mask < maxMask; mask++) {
      const subset = [];
      for (let j = 0; j < capN; j++) {
        if (mask & (1 << j)) subset.push(pool[j]);
      }
      addCombo(subset);
    }

    // 2. Combinations with duplicate cloned donors (full 2..8 donor optimization)
    if (allowDupes && n > 0) {
      const recFromPool = (subPool, startIdx, cur, targetLen) => {
        if (cur.length === targetLen) {
          addCombo([...cur]);
          return;
        }
        for (let i = startIdx; i < subPool.length; i++) {
          cur.push(subPool[i]);
          recFromPool(subPool, i, cur, targetLen);
          cur.pop();
        }
      };
      for (let len = minDonors; len <= maxDonors; len++) {
        // Bound combinatorial branching at higher donor counts while keeping top-ranked clones
        const poolCap = len <= 4 ? 7 : len === 5 ? 6 : len === 6 ? 5 : 4;
        const subPool = pool.slice(0, Math.min(n, poolCap));
        recFromPool(subPool, 0, [], len);
      }
      // Also include pair/triple mixes across top 6 clones for 6-8 donor setups
      if (maxDonors >= 6 && n >= 2) {
        const widePool = pool.slice(0, Math.min(n, 6));
        const p0 = widePool[0];
        const p1 = widePool[1];
        for (let i = 0; i < widePool.length; i++) {
          for (let j = i; j < widePool.length; j++) {
            if (6 >= minDonors && 6 <= maxDonors) {
              addCombo([widePool[i], widePool[i], widePool[j], widePool[j], p0, p1]);
            }
            if (7 >= minDonors && 7 <= maxDonors) {
              addCombo([widePool[i], widePool[i], widePool[j], widePool[j], p0, p0, p1]);
            }
            if (8 >= minDonors && 8 <= maxDonors) {
              addCombo([widePool[i], widePool[i], widePool[j], widePool[j], p0, p0, p1, p1]);
            }
          }
        }
      }
    }
    return combos;
  }

  function findBestSingleStepPlans(centers, donorPool, filters, genSteps = 1) {
    const donorCombos = generateDonorCombos(donorPool, filters.allowDupes, filters.minDonors, filters.maxDonors);
    const allPlans = [];
    const matchingPlans = [];
    const filterActive = hasActiveResultFilter(filters);
    const topByOffspring = new Map();

    for (const centerGenes of centers) {
      for (const donors of donorCombos) {
        const sim = simulateCrossbreed(centerGenes, donors, filters.targetGoal);
        const score = scoreCloneAgainstTarget(
          sim.offspring,
          filters.targetGoal,
          sim.exactChance,
          genSteps,
          donors.length,
          filters
        );
        const plan = {
          centerGenes,
          donors,
          offspring: sim.offspring,
          exactChance: sim.exactChance,
          canUseAnyCenter: sim.canUseAnyCenter,
          slotBreakdown: sim.slotBreakdown,
          score
        };
        allPlans.push(plan);
        if (filterActive && matchesResultFilters(sim.offspring, sim.exactChance, filters)) {
          matchingPlans.push(plan);
        }
        const prev = topByOffspring.get(sim.offspring);
        if (!prev || score > prev.score) {
          topByOffspring.set(sim.offspring, plan);
        }
      }
    }

    allPlans.sort((a, b) => b.score - a.score);
    let topPlans = allPlans.slice(0, 40);
    if (filterActive && matchingPlans.length > 0) {
      matchingPlans.sort((a, b) => b.score - a.score);
      const seen = new Set(topPlans);
      for (const mp of matchingPlans.slice(0, 40)) {
        if (!seen.has(mp)) topPlans.push(mp);
      }
    }
    const intermediates = Array.from(topByOffspring.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, 12);
    return { topPlans, intermediates };
  }

  function formatCloneRef(genes, cloneNumMap, cloneLocMap = lastCloneLocMap) {
    const num = cloneNumMap.get(genes);
    const loc = cloneLocMap?.get(genes);
    const base = num ? `#${num} ${escapeHtml(genes)}` : `${escapeHtml(genes)} (GEN.1)`;
    return loc ? `${base} [${escapeHtml(loc)}]` : base;
  }

  function renderPlanterStepHtml(plan, badgeText, headingText, cloneNumMap, borderColor = 'rgba(34,197,94,0.45)') {
    const gc = geneCounts(plan.offspring);
    const greenCount = gc.g + gc.y + gc.h;
    const chancePct = Math.round(plan.exactChance * 100);
    const chanceBadge =
      chancePct === 100
        ? `<span class="keycard-tag keycard-Green">🟢 100% GUARANTEED</span>`
        : `<span class="keycard-tag keycard-Fuse">🟡 ${chancePct}% CHANCE (RNG TIE IN ${plan.slotBreakdown.filter((s) => s.tiedGenes.length > 1).map((s) => '#' + s.slot).join(', ')})</span>`;

    const anyCenterBadge = plan.canUseAnyCenter
      ? `<span class="keycard-tag" style="background:rgba(56,189,248,0.16); color:#7dd3fc; border:1px solid rgba(56,189,248,0.45);">🌱 ANY SPARE SEED/CLONE IN CENTER</span>`
      : '';

    const cellsHtml = [];
    let dIdx = 0;
    for (let i = 0; i < 9; i++) {
      if (i === 4) {
        const centerNum = cloneNumMap.get(plan.centerGenes);
        const centerLoc = !plan.canUseAnyCenter ? lastCloneLocMap.get(plan.centerGenes) : '';
        const centerTitle = plan.canUseAnyCenter
          ? 'CENTER (ANY SPARE)'
          : centerNum
          ? `CENTER #${centerNum}`
          : 'CENTER (GEN.1 CLONE)';
        cellsHtml.push(`
          <div class="planter-cell center-target">
            <span style="font-size:10px; font-family:var(--font-mono); color:var(--sulfur-yellow); font-weight:700;">${centerTitle}</span>
            <div style="font-family:var(--font-mono); font-weight:800; color:#fff; letter-spacing:0.08em;">${escapeHtml(plan.centerGenes)}</div>
            ${centerLoc ? `<span style="font-size:9.5px; font-family:var(--font-mono); color:#7dd3fc;">📍 ${escapeHtml(centerLoc)}</span>` : ''}
            <span style="font-size:10px; color:#4ade80;">→ ${escapeHtml(plan.offspring)}</span>
          </div>
        `);
      } else if (dIdx < plan.donors.length) {
        const dg = plan.donors[dIdx++];
        const dNum = cloneNumMap.get(dg);
        const dLoc = lastCloneLocMap.get(dg);
        const dLabel = dNum ? `DONOR #${dNum}` : `GEN.1 INTERMEDIATE`;
        cellsHtml.push(`
          <div class="planter-cell">
            <span style="font-size:10px; font-family:var(--font-mono); color:var(--text-secondary);">${dLabel}</span>
            <div style="font-family:var(--font-mono); font-weight:700; color:#fff; letter-spacing:0.08em;">${escapeHtml(dg)}</div>
            ${dLoc ? `<span style="font-size:9.5px; font-family:var(--font-mono); color:#7dd3fc;">📍 ${escapeHtml(dLoc)}</span>` : ''}
          </div>
        `);
      } else {
        cellsHtml.push(`
          <div class="planter-cell" style="opacity:0.4;">
            <span style="font-size:10px; font-family:var(--font-mono); color:var(--text-muted);">EMPTY SLOT</span>
          </div>
        `);
      }
    }

    return `
      <div style="background:linear-gradient(155deg, rgba(34,197,94,0.10), var(--bg-card)); border:1px solid ${borderColor}; border-radius:8px; padding:16px; margin-bottom:12px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
          <div>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
              <span style="font-family:var(--font-mono); font-size:11px; color:#4ade80; font-weight:700;">
                ${badgeText} (${greenCount}/6 GREEN)
              </span>
              ${chanceBadge}
              ${anyCenterBadge}
            </div>
            <div style="font-family:var(--font-display); font-size:18px; font-weight:700; color:#fff;">
              ${headingText}
            </div>
          </div>
          <div>${formatGenesCircles(plan.offspring)}</div>
        </div>

        <div class="grid-2" style="align-items:center;">
          <div>
            <div style="font-family:var(--font-display); font-size:12px; text-transform:uppercase; color:var(--sulfur-yellow); margin-bottom:8px; text-align:center;">
              📦 3x3 Large Planter Box Placement (${plan.donors.length} Donor${plan.donors.length > 1 ? 's' : ''})
            </div>
            <div class="planter-3x3">${cellsHtml.join('')}</div>
          </div>

          <div>
            <div style="font-family:var(--font-display); font-size:12px; text-transform:uppercase; color:var(--text-secondary); margin-bottom:8px;">
              🔬 Slot-by-Slot Dominance Breakdown
            </div>
            <table class="data-table">
              <thead>
                <tr>
                  <th>Slot</th>
                  <th>Center</th>
                  <th>Donor Weights</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                ${plan.slotBreakdown
                  .map(
                    (s) => `
                  <tr>
                    <td>#${s.slot}</td>
                    <td>${s.centerGene}</td>
                    <td style="font-size:11px; color:var(--text-secondary);">
                      ${Object.entries(s.totals)
                        .map(([k, v]) => `${k}:${v}`)
                        .join(', ')}
                    </td>
                    <td>
                      <span class="gene-circle gene-${escapeHtml(s.winningGene)}" style="width:22px; height:22px; font-size:11px;">${escapeHtml(s.winningGene)}</span>
                      ${s.tiedGenes.length > 1 ? `<span style="font-size:10px; color:#facc15; margin-left:4px;">(${escapeHtml(s.tiedGenes.join('/'))} ${Math.round(s.slotChance * 100)}%)</span>` : ''}
                    </td>
                  </tr>
                `
                  )
                  .join('')}
              </tbody>
            </table>
          </div>
        </div>

        <div style="margin-top:12px; padding:8px 10px; background:rgba(0,0,0,0.28); border-left:3px solid var(--sulfur-yellow); border-radius:4px; font-size:11.5px; color:var(--text-secondary);">
          💡 <strong>Planting Order Tip:</strong> Plant the surrounding donors first, wait until they grow close to the <strong>Crossbreeding</strong> stage, then plant the <strong>Center</strong> plant (${formatCloneRef(plan.centerGenes, cloneNumMap)}) last so donors cleanly overwrite it without infecting each other.
        </div>
      </div>
    `;
  }

  function renderSelectedRecipeDetails(existingBannerHtml = '', filterBannerHtml = '') {
    const container = document.getElementById('crossbreedResultContainer');
    if (!container) return;

    const recipes = lastSolvedRecipes;
    if (!recipes.length) return;

    if (selectedRecipeIdx >= recipes.length) selectedRecipeIdx = 0;
    const chosen = recipes[selectedRecipeIdx];

    lastHighlightedGenes = new Set();
    if (chosen.gens === 1) {
      if (!chosen.plan.canUseAnyCenter) lastHighlightedGenes.add(chosen.plan.centerGenes);
      chosen.plan.donors.forEach((d) => lastHighlightedGenes.add(d));
    } else {
      if (!chosen.gen1Plan.canUseAnyCenter) lastHighlightedGenes.add(chosen.gen1Plan.centerGenes);
      chosen.gen1Plan.donors.forEach((d) => lastHighlightedGenes.add(d));
      if (!chosen.gen2Plan.canUseAnyCenter) lastHighlightedGenes.add(chosen.gen2Plan.centerGenes);
      chosen.gen2Plan.donors.forEach((d) => lastHighlightedGenes.add(d));
    }
    renderSavedClonesAndTeas();

    const cardsHtml = `
      <div style="margin-bottom:8px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
        <span style="font-family:var(--font-mono); font-size:11px; color:var(--text-secondary);">
          DISCOVERED RECIPES (${recipes.length} SHOWN) — CLICK ANY CARD TO VIEW PLANTER &amp; HIGHLIGHT PARENTS:
        </span>
      </div>
      <div class="rb-recipe-cards">
        ${recipes
          .map((r, idx) => {
            const pct = Math.round(r.exactChance * 100);
            const genTag = r.gens === 1 ? 'GEN.1' : 'GEN.2';
            const donorsUsed = r.gens === 1 ? r.plan.donors.length : `${r.gen1Plan.donors.length}+${r.gen2Plan.donors.length}`;
            const anyCenterTag =
              (r.gens === 1 ? r.plan.canUseAnyCenter : r.gen2Plan.canUseAnyCenter)
                ? `<span style="color:#7dd3fc;">• Any Center</span>`
                : '';
            const parentNums = (r.gens === 1 ? [r.plan.centerGenes, ...r.plan.donors] : [r.gen1Plan.centerGenes, ...r.gen1Plan.donors, r.gen2Plan.centerGenes, ...r.gen2Plan.donors])
              .map((g) => lastCloneNumMap.get(g))
              .filter(Boolean);
            const uniqueNums = Array.from(new Set(parentNums)).map((n) => `#${n}`).join(' ');
            return `
              <button type="button" class="rb-recipe-card ${idx === selectedRecipeIdx ? 'active' : ''}" data-recipe-idx="${idx}">
                <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                  <span style="font-family:var(--font-mono); font-size:10.5px; font-weight:700; color:${r.gens === 1 ? '#4ade80' : '#38bdf8'};">${genTag} • ${donorsUsed} DONORS ${anyCenterTag}</span>
                  <span style="font-family:var(--font-mono); font-size:11px; font-weight:700; color:${pct === 100 ? '#4ade80' : '#facc15'};">${pct}%</span>
                </div>
                <div style="margin-bottom:6px;">${formatGenesCircles(r.offspring)}</div>
                <div style="font-family:var(--font-mono); font-size:10.5px; color:var(--text-muted);">Uses: ${uniqueNums || 'Gen.1 clone'}</div>
              </button>
            `;
          })
          .join('')}
      </div>
    `;

    let detailHtml = '';
    if (chosen.gens === 1) {
      detailHtml = renderPlanterStepHtml(
        chosen.plan,
        `GEN.1 • OPTIMAL ${escapeHtml(lastSolvedCrop.toUpperCase())} RESULT`,
        'Resulting Clone:',
        lastCloneNumMap
      );
    } else {
      detailHtml =
        `<div style="padding:10px 12px; margin-bottom:10px; border-radius:6px; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.45); font-size:12.5px; color:#e0f2fe;">
          🧬 <strong>2-Generation Crossbreed Path (GEN.1 → GEN.2):</strong> Breed <strong>Step 1 → ${escapeHtml(chosen.gen1Plan.offspring)}</strong>, clone it once grown, then use it in <strong>Step 2 → ${escapeHtml(chosen.offspring)}</strong> (${Math.round(chosen.exactChance * 100)}% combined odds).
        </div>` +
        renderPlanterStepHtml(
          chosen.gen1Plan,
          `STEP 1 (GEN.1) • INTERMEDIATE ${escapeHtml(lastSolvedCrop.toUpperCase())}`,
          `Intermediate Clone (${escapeHtml(chosen.gen1Plan.offspring)}) → Clone & Move to Step 2:`,
          lastCloneNumMap,
          'rgba(56,189,248,0.45)'
        ) +
        renderPlanterStepHtml(
          chosen.gen2Plan,
          `STEP 2 (GEN.2) • FINAL ${escapeHtml(lastSolvedCrop.toUpperCase())} CLONE`,
          'Final Resulting Clone:',
          lastCloneNumMap,
          'rgba(34,197,94,0.6)'
        );
    }

    container.innerHTML = existingBannerHtml + filterBannerHtml + cardsHtml + detailHtml;

    container.querySelectorAll('.rb-recipe-card').forEach((card) => {
      card.addEventListener('click', () => {
        selectedRecipeIdx = parseInt(card.getAttribute('data-recipe-idx'), 10) || 0;
        renderSelectedRecipeDetails(existingBannerHtml, filterBannerHtml);
      });
    });
  }

  function solveBestCrossbreed() {
    const container = document.getElementById('crossbreedResultContainer');
    if (!container) return;

    const filters = getGeneticsFilters();
    const crop = document.getElementById('cloneCropSelect')?.value || selectedCloneCropFilter;
    const cropClones = (appState.savedClones || []).filter(
      (c) => c.crop === crop && /^[GYHWX]{6}$/.test(String(c.genes || '').toUpperCase())
    );

    if (cropClones.length < 2) {
      lastSolvedRecipes = [];
      lastHighlightedGenes = new Set();
      renderSavedClonesAndTeas();
      container.innerHTML = `
        <div style="padding:16px; background:var(--bg-card); border-radius:6px; color:var(--text-secondary);">
          Add at least <strong>2 clones</strong> of <strong>${escapeHtml(crop)}</strong> above (or click <strong>"Load Example Batch"</strong>) to compute optimal 3x3 crossbreeds!
        </div>
      `;
      return;
    }

    const cloneNumMap = new Map();
    const cloneLocMap = new Map();
    const orderedUnique = [];
    cropClones.forEach((c) => {
      const g = String(c.genes).toUpperCase();
      if (!cloneNumMap.has(g)) {
        orderedUnique.push(g);
        cloneNumMap.set(g, orderedUnique.length);
      }
      if (c.location && !cloneLocMap.has(g)) {
        cloneLocMap.set(g, c.location);
      }
    });

    const uniquePool = [...orderedUnique]
      .sort((a, b) => scoreCloneAgainstTarget(b, filters.targetGoal, 1, 1, 4, filters) - scoreCloneAgainstTarget(a, filters.targetGoal, 1, 1, 4, filters))
      .slice(0, 12);

    const existingGod = uniquePool.find((g) => isGodCloneForGoal(g, filters.targetGoal));
    const existingBannerHtml = existingGod
      ? `<div style="background:rgba(34,197,94,0.14); border:1px solid rgba(34,197,94,0.55); border-radius:8px; padding:12px 14px; margin-bottom:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <div>
            <div style="font-family:var(--font-mono); font-size:11px; color:#4ade80; font-weight:700;">🏆 YOU ALREADY HAVE THIS ${escapeHtml(crop.toUpperCase())} GOD CLONE (#${cloneNumMap.get(existingGod)})!</div>
            <div style="font-size:12px; color:#e2e8f0; margin-top:2px;">Plant &amp; clone <strong>${escapeHtml(existingGod)}</strong> — or compare alternative recipes below.</div>
          </div>
          ${formatGenesCircles(existingGod)}
        </div>`
      : '';

    const gen1 = findBestSingleStepPlans(uniquePool, uniquePool, filters, 1);
    const allCandidates = gen1.topPlans.map((plan) => ({
      gens: 1,
      plan,
      offspring: plan.offspring,
      exactChance: plan.exactChance,
      score: plan.score,
      sig: `1|${plan.offspring}|${plan.centerGenes}|${[...plan.donors].sort().join(',')}`
    }));

    if (filters.maxGen >= 2 && gen1.intermediates.length > 0) {
      for (const inter of gen1.intermediates) {
        const poolWithInter = Array.from(new Set([inter.offspring, ...uniquePool])).slice(0, 9);
        const g2 = findBestSingleStepPlans([inter.offspring, ...uniquePool.slice(0, 5)], poolWithInter, filters, 2);
        for (const g2Plan of g2.topPlans.slice(0, 8)) {
          const totalChance = inter.exactChance * g2Plan.exactChance;
          const g2Score = scoreCloneAgainstTarget(
            g2Plan.offspring,
            filters.targetGoal,
            totalChance,
            2,
            inter.donors.length + g2Plan.donors.length,
            filters
          );
          allCandidates.push({
            gens: 2,
            gen1Plan: inter,
            gen2Plan: g2Plan,
            offspring: g2Plan.offspring,
            exactChance: totalChance,
            score: g2Score,
            sig: `2|${g2Plan.offspring}|${inter.offspring}|${g2Plan.centerGenes}|${[...g2Plan.donors].sort().join(',')}`
          });
        }
      }
    }

    const seenSig = new Set();
    const deduped = [];
    allCandidates.sort((a, b) => b.score - a.score);
    for (const cand of allCandidates) {
      if (seenSig.has(cand.sig)) continue;
      seenSig.add(cand.sig);
      deduped.push(cand);
    }

    const filterActive = hasActiveResultFilter(filters);
    let filtered = filterActive ? deduped.filter((c) => matchesResultFilters(c.offspring, c.exactChance, filters)) : deduped;
    let filterBannerHtml = '';

    if (filterActive && filtered.length === 0) {
      filtered = deduped;
      filterBannerHtml = `<div style="padding:8px 12px; margin-bottom:10px; border-radius:6px; background:rgba(234,179,8,0.12); border:1px solid rgba(234,179,8,0.45); font-size:12px; color:#fde047;">
        ⚠️ No clone combination matched your exact filter (check G/Y/H counts, slot filters, Max Donors up to 8, or Max Gens = 2). Showing best closest paths instead:
      </div>`;
    }

    const chosen = [];
    const perOffspringCount = new Map();
    for (const c of filtered) {
      const cnt = perOffspringCount.get(c.offspring) || 0;
      if (cnt >= 2 && chosen.length >= 3) continue;
      perOffspringCount.set(c.offspring, cnt + 1);
      chosen.push(c);
      if (chosen.length >= 6) break;
    }

    if (!chosen.length) return;
    lastSolvedRecipes = chosen;
    lastSolvedCrop = crop;
    lastCloneNumMap = cloneNumMap;
    lastCloneLocMap = cloneLocMap;
    selectedRecipeIdx = 0;

    renderSelectedRecipeDetails(existingBannerHtml, filterBannerHtml);
  }

  function renderSavedClonesAndTeas() {
    const clonesList = document.getElementById('savedClonesList');
    const teasContainer = document.getElementById('teaRecipesContainer');
    const activeCrop = document.getElementById('cloneCropSelect')?.value || selectedCloneCropFilter;
    if (clonesList) {
      const allClones = appState.savedClones || [];
      if (allClones.length === 0) {
        clonesList.innerHTML = `<div style="padding:14px; color:var(--text-muted);">No clones saved yet.</div>`;
      } else {
        let cropDisplayNum = 0;
        const seenActiveGenes = new Map();
        const sortedWithIdx = allClones
          .map((c, idx) => ({ ...c, origIdx: idx }))
          .sort((a, b) => (a.crop === activeCrop ? -1 : 1) - (b.crop === activeCrop ? -1 : 1));
        clonesList.innerHTML = sortedWithIdx
          .map((c) => {
            const gUpper = String(c.genes || '').toUpperCase();
            let numLabel = '';
            let isUsed = false;
            if (c.crop === activeCrop) {
              if (!seenActiveGenes.has(gUpper)) {
                cropDisplayNum += 1;
                seenActiveGenes.set(gUpper, cropDisplayNum);
              }
              numLabel = `#${seenActiveGenes.get(gUpper)}`;
              isUsed = lastHighlightedGenes.has(gUpper);
            }
            return `
            <div class="${isUsed ? 'clone-row-used' : ''}" style="display:flex; justify-content:space-between; align-items:center; background:var(--bg-card); border:1px solid ${c.crop === activeCrop ? 'rgba(34,197,94,0.4)' : 'var(--border-subtle)'}; opacity:${c.crop === activeCrop ? '1' : '0.62'}; border-radius:6px; padding:8px 12px; margin-bottom:8px;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                ${numLabel ? `<span style="font-family:var(--font-mono); font-weight:800; font-size:12px; color:var(--sulfur-yellow); min-width:24px;">${numLabel}</span>` : ''}
                <span class="target-tier-tag">${escapeHtml(c.crop)}</span>
                ${formatGenesCircles(c.genes)}
                <button type="button" class="btn btn-sm edit-clone-loc-btn" data-idx="${c.origIdx}" title="Click to set or edit container position (e.g. Line 5 · Col 6)" style="padding:2px 7px; font-size:10.5px; font-family:var(--font-mono); color:${c.location ? '#7dd3fc' : 'var(--text-muted)'}; border-color:${c.location ? 'rgba(56,189,248,0.45)' : 'var(--border-subtle)'};">${c.location ? `📍 ${escapeHtml(c.location)}` : '📍 +Pos'}</button>
                ${isUsed ? `<span style="font-family:var(--font-mono); font-size:10px; font-weight:700; color:var(--sulfur-yellow);">★ USED</span>` : ''}
              </div>
              <button class="btn btn-sm remove-clone-btn" data-idx="${c.origIdx}">✕</button>
            </div>
          `;
          })
          .join('');

        clonesList.querySelectorAll('.edit-clone-loc-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = parseInt(btn.getAttribute('data-idx'), 10);
            if (Number.isNaN(idx) || !appState.savedClones[idx]) return;
            const cur = appState.savedClones[idx].location || '';
            const next = prompt('Enter box position for this clone (e.g. Line 5 · Col 6 or Box 1 L3 C2):', cur);
            if (next === null) return;
            appState.savedClones[idx].location = next.trim();
            syncStateToServer();
            solveBestCrossbreed();
          });
        });

        clonesList.querySelectorAll('.remove-clone-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = parseInt(btn.getAttribute('data-idx'), 10);
            if (!Number.isNaN(idx)) {
              appState.savedClones.splice(idx, 1);
              syncStateToServer();
              solveBestCrossbreed();
            }
          });
        });
      }
    }

    if (teasContainer) {
      const dairyGuideHtml = `
        <div style="background:rgba(56,189,248,0.09); border:1px solid rgba(56,189,248,0.35); border-radius:6px; padding:11px 12px; margin-bottom:2px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
            <strong style="font-size:13px; color:#bae6fd;">🐄 Dairy Cream Separation &amp; Cooking Pie Boosts</strong>
            <span style="font-family:var(--font-mono); font-size:10.5px; color:#86efac;">Powered Fridge + Cooking Workbench</span>
          </div>
          <div style="font-size:11.5px; color:#cbd5e1; line-height:1.45;">
            • <strong>Milk → Fridge → Skimmed Milk + Cream:</strong> Store Milk in a Fridge to separate <strong>Cream</strong>, then mix with Pure Teas for <strong>Creamy Pure Teas</strong>.<br/>
            • <strong>Chicken Pie</strong> boosts crop good-gene chances during crossbreeding; <strong>Survivor's Pie</strong> boosts corpse harvest yield.
          </div>
        </div>`;
      teasContainer.innerHTML =
        dairyGuideHtml +
        DATA.teaRecipes
          .map((t) => {
            const durMins = parseInt(String(t.duration || '30'), 10) || 30;
            return `
            <div style="background:var(--bg-card); border:1px solid var(--border-subtle); border-radius:6px; padding:12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
                <span style="font-family:var(--font-display); font-weight:700; font-size:15px; color:#fff;">🧪 ${escapeHtml(t.name)}</span>
                <span class="combo-badge">${escapeHtml(t.recipe)}</span>
              </div>
              <div style="display:flex; gap:12px; flex-wrap:wrap; margin:8px 0; font-family:var(--font-mono); font-size:12px;">
                <span style="color:#60a5fa;">Basic: ${escapeHtml(t.basic)}</span>
                <span style="color:#c084fc;">Adv: ${escapeHtml(t.advanced)}</span>
                <span style="color:#4ade80; font-weight:700;">Pure: ${escapeHtml(t.pure)}</span>
              </div>
              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-top:6px;">
                <div style="font-size:12px; color:var(--text-secondary); flex:1; min-width:200px;">${escapeHtml(t.notes)}</div>
                <button type="button" class="btn btn-sm tea-timer-btn" data-tname="${escapeHtml(t.name)}" data-tmins="${durMins}">
                  ⏱️ Start ${durMins}m Buff Timer
                </button>
              </div>
            </div>
          `;
          })
          .join('');

      teasContainer.querySelectorAll('.tea-timer-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const name = btn.getAttribute('data-tname') || 'Berry Tea Buff';
          const mins = Math.max(1, parseInt(btn.getAttribute('data-tmins'), 10) || 30);
          startSquadTimer(`🧪 ${name}`, mins * 60, '#22c55e');
          flashButtonFeedback(btn);
        });
      });
    }
  }

  function calculateFertilizerScrap() {
    const dung = parseInt(document.getElementById('fertDungInput')?.value, 10) || 0;
    const fiber = parseInt(document.getElementById('fertFiberInput')?.value, 10) || 0;
    const out = document.getElementById('fertCalcResult');
    if (!out) return;

    // 1 Horse Dung = 10 Fertilizer; 1 Plant Fiber = 0.5 Fertilizer; 2 Fertilizer = 3 Scrap
    const totalFert = Math.floor(dung * 10 + fiber * 0.5);
    const totalScrap = Math.floor(totalFert / 2) * 3;

    out.innerHTML = `
      <div class="resource-grid" style="margin-top:0;">
        <div class="resource-box">
          <div class="resource-val" style="color:#4ade80;">${totalFert.toLocaleString()}</div>
          <div class="resource-label">Total Fertilizer</div>
        </div>
        <div class="resource-box highlight-sulfur">
          <div class="resource-val" style="color:var(--sulfur-yellow);">${totalScrap.toLocaleString()} Scrap</div>
          <div class="resource-label">Bandit Camp Payout</div>
        </div>
      </div>
    `;
  }

  function initGeneticsModule() {
    const input = document.getElementById('cloneGeneInput');
    const previewEl = document.getElementById('cloneGeneLivePreview');

    const renderCloneGeneLivePreview = () => {
      if (!previewEl) return;
      const rawText = (input?.value || '').toUpperCase();
      if (!rawText.trim()) {
        previewEl.innerHTML = '';
        return;
      }
      const cleaned = rawText.replace(/^[ \t]*#?\d+[.):\s-]+/gm, '');
      const tokens = cleaned
        .split(/[\s,;]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      const validTokens = tokens.filter((t) => /^[GYHWX]{6}$/.test(t));
      const activeRaw = tokens.length ? tokens[tokens.length - 1] : '';
      const activeClean = activeRaw.replace(/[^GYHWX]/g, '').slice(0, 6);
      const invalidChars = activeRaw.replace(/[GYHWX]/g, '');
      const gc = geneCounts(activeClean);
      const goodCount = gc.g + gc.y + gc.h;
      const badCount = gc.w + gc.x;

      const emptySlotsHtml = Array.from({ length: Math.max(0, 6 - activeClean.length) })
        .map(() => '<span class="gene-circle" style="opacity:0.28; border-style:dashed;">·</span>')
        .join('');
      const activeCirclesHtml = activeClean
        ? `<div class="gene-slots">${activeClean
            .split('')
            .map((g) => `<span class="gene-circle gene-${g}">${g}</span>`)
            .join('')}${emptySlotsHtml}</div>`
        : `<div class="gene-slots">${emptySlotsHtml}</div>`;

      const queuedBadges = validTokens.slice(0, 4).map(
        (t) => `<span style="font-family:var(--font-mono); font-size:11px; padding:1px 6px; border-radius:4px; background:rgba(34,197,94,0.14); border:1px solid rgba(34,197,94,0.35); color:#86efac;">${escapeHtml(t)}</span>`
      );
      if (validTokens.length > 4) {
        queuedBadges.push(`<span style="font-family:var(--font-mono); font-size:11px; color:var(--text-muted);">+${validTokens.length - 4} more</span>`);
      }

      previewEl.innerHTML = `
        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          ${activeCirclesHtml}
          <span style="font-family:var(--font-mono); font-size:11.5px; color:#e2e8f0;">
            Active (${activeClean.length}/6):
            <strong style="color:#4ade80;">${goodCount} Good</strong> (G:${gc.g} Y:${gc.y} H:${gc.h})
            • <strong style="color:${badCount > 0 ? '#f87171' : '#94a3b8'};">${badCount} Bad</strong> (W:${gc.w} X:${gc.x})
          </span>
          ${invalidChars ? `<span style="font-family:var(--font-mono); font-size:11px; color:#f87171;">Ignored: ${escapeHtml(invalidChars)}</span>` : ''}
        </div>
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; margin-left:auto;">
          <span style="font-family:var(--font-mono); font-size:11px; color:${validTokens.length ? '#4ade80' : '#fbbf24'}; font-weight:700;">
            ${validTokens.length} valid clone${validTokens.length === 1 ? '' : 's'} queued
          </span>
          ${queuedBadges.join('')}
        </div>
      `;
    };

    input?.addEventListener('input', renderCloneGeneLivePreview);

    document.querySelectorAll('.gene-quick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!input) return;
        const g = btn.getAttribute('data-g');
        const val = input.value.toUpperCase();
        const lastToken = (val.split(/[\s,;]+/).pop() || '').replace(/[^GYHWX]/g, '');
        if (lastToken.length >= 6 && val.trim().length > 0 && !/[\s,;]$/.test(val)) {
          input.value = val + '\n' + g;
        } else {
          input.value = val + g;
        }
        renderCloneGeneLivePreview();
      });
    });

    document.getElementById('clearGeneInputBtn')?.addEventListener('click', () => {
      if (input) {
        input.value = '';
        input.focus();
      }
      renderCloneGeneLivePreview();
    });

    const saveInputClones = () => {
      const rawText = (input?.value || '').toUpperCase().trim();
      const cleaned = rawText.replace(/^[ \t]*#?\d+[.):\s-]+/gm, '');
      const tokens = cleaned
        .split(/[\s,;]+/)
        .map((t) => t.trim())
        .filter(Boolean);
      const valid = tokens.filter((t) => /^[GYHWX]{6}$/.test(t));
      if (!valid.length || valid.length !== tokens.length) {
        alert('Enter valid 6-gene codes using G, Y, H, W, or X (e.g. YGYWGG, or paste multiple lines).');
        return;
      }
      const crop = document.getElementById('cloneCropSelect')?.value || 'Hemp';
      const slotLoc = lastDetectedBoxSlot?.label || '';
      valid.forEach((genes, i) => {
        const existing = appState.savedClones.find((c) => c.crop === crop && c.genes === genes);
        if (!existing) {
          appState.savedClones.unshift({
            id: 'c-' + Date.now() + '-' + i,
            crop,
            genes,
            location: valid.length === 1 ? slotLoc : ''
          });
        } else if (valid.length === 1 && slotLoc && !existing.location) {
          existing.location = slotLoc;
        }
      });
      if (input) input.value = '';
      renderCloneGeneLivePreview();
      syncStateToServer();
      solveBestCrossbreed();
    };
    renderCloneGeneLivePreview();

    document.getElementById('addCloneBtn')?.addEventListener('click', saveInputClones);
    input?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        saveInputClones();
      }
    });

    document.getElementById('loadSampleClonesBtn')?.addEventListener('click', () => {
      const crop = document.getElementById('cloneCropSelect')?.value || 'Hemp';
      const samples = ['YGYWGG', 'GGYYXW', 'GWYYYG', 'XGGGYY'];
      samples.forEach((genes) => {
        if (!appState.savedClones.some((c) => c.crop === crop && c.genes === genes)) {
          appState.savedClones.push({ id: 'c-' + Math.random(), crop, genes });
        }
      });
      syncStateToServer();
      solveBestCrossbreed();
    });

    document.getElementById('clearCropClonesBtn')?.addEventListener('click', () => {
      const crop = document.getElementById('cloneCropSelect')?.value || 'Hemp';
      appState.savedClones = (appState.savedClones || []).filter((c) => c.crop !== crop);
      syncStateToServer();
      solveBestCrossbreed();
    });

    document.getElementById('cloneCropSelect')?.addEventListener('change', (e) => {
      selectedCloneCropFilter = e.target.value;
      solveBestCrossbreed();
    });

    document.getElementById('geneticsTargetGoal')?.addEventListener('change', solveBestCrossbreed);
    ['geneticsMinDonors', 'geneticsMaxDonors', 'geneticsMaxGen', 'geneticsAllowDupesCb', 'filterMinChance'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', solveBestCrossbreed);
    });

    ['filterCountG', 'filterCountY', 'filterCountH', 'filterSlot1', 'filterSlot2', 'filterSlot3', 'filterSlot4', 'filterSlot5', 'filterSlot6'].forEach((id) => {
      document.getElementById(id)?.addEventListener('input', (e) => {
        if (id.startsWith('filterSlot')) {
          e.target.value = e.target.value.toUpperCase().replace(/[^GYHWX]/g, '').slice(0, 1);
        }
        const goalSel = document.getElementById('geneticsTargetGoal');
        if (goalSel && goalSel.value !== 'CUSTOM') goalSel.value = 'CUSTOM';
        solveBestCrossbreed();
      });
    });

    document.getElementById('resetGeneFiltersBtn')?.addEventListener('click', () => {
      ['filterCountG', 'filterCountY', 'filterCountH', 'filterSlot1', 'filterSlot2', 'filterSlot3', 'filterSlot4', 'filterSlot5', 'filterSlot6'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });
      const chanceEl = document.getElementById('filterMinChance');
      if (chanceEl) chanceEl.value = '0';
      const goalSel = document.getElementById('geneticsTargetGoal');
      if (goalSel && goalSel.value === 'CUSTOM') goalSel.value = 'GGGYYY';
      solveBestCrossbreed();
    });

    document.getElementById('toggleGeneAdvancedBtn')?.addEventListener('click', (e) => {
      const drawer = document.getElementById('geneAdvancedDrawer');
      if (!drawer) return;
      const isOpen = drawer.style.display !== 'none';
      drawer.style.display = isOpen ? 'none' : 'block';
      const btn = e.currentTarget;
      btn.setAttribute('aria-expanded', isOpen ? 'false' : 'true');
      btn.textContent = isOpen ? '⚙️ Solver & Slot Filters ▾' : '⚙️ Solver & Slot Filters ▴';
    });

    document.getElementById('runGeneticsSolverBtn')?.addEventListener('click', solveBestCrossbreed);
    document.getElementById('calcFertilizerBtn')?.addEventListener('click', calculateFertilizerScrap);

    initScreenshotScanner();
    renderSavedClonesAndTeas();
    solveBestCrossbreed();
    calculateFertilizerScrap();
  }

  // =========================================================================
  // MODULE 4B: IN-BROWSER RUST SCREENSHOT GENE SCANNER (TESSERACT OCR)
  // =========================================================================
  let ocrWorkerPromise = null;
  let scannerActiveImage = null;
  let scannerCropRect = null; // { x, y, w, h } in original image pixels
  let scannedClonesQueue = [];

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      if (window.Tesseract) {
        resolve();
        return;
      }
      const existing = document.querySelector(`script[src="${src}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener('error', () => reject(new Error('Failed to load OCR library')), { once: true });
        return;
      }
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load Tesseract.js from CDN'));
      document.head.appendChild(script);
    });
  }

  async function ensureOcrWorker(setStatus) {
    if (!ocrWorkerPromise) {
      ocrWorkerPromise = (async () => {
        setStatus('⏳ Loading in-browser OCR engine (first run downloads ~2MB)...');
        await loadScriptOnce('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
        if (!window.Tesseract) throw new Error('Tesseract failed to initialize.');
        const worker = await window.Tesseract.createWorker('eng');
        await worker.setParameters({ tessedit_char_whitelist: 'GYHWX' });
        return worker;
      })().catch((err) => {
        ocrWorkerPromise = null;
        throw err;
      });
    }
    return ocrWorkerPromise;
  }

  function extractGenesFromOcrText(rawText, isTightStrip = false) {
    const found = [];
    const upper = String(rawText || '').toUpperCase();
    const lines = upper.split(/\r?\n/);

    for (const line of lines) {
      const compact = line.replace(/[^GYHWX]/g, '');
      if (isTightStrip && compact.length === 6) {
        found.push(compact);
        continue;
      }
      // Match 6 consecutive gene chars or 6 single spaced/hyphenated gene chars
      const directMatches = line.match(/[GYHWX]{6}/g) || [];
      directMatches.forEach((m) => found.push(m));

      const spacedMatches = line.match(/\b[GYHWX](?:[\s\-|/]+[GYHWX]){5}\b/g) || [];
      spacedMatches.forEach((m) => {
        const cleaned = m.replace(/[^GYHWX]/g, '');
        if (cleaned.length === 6) found.push(cleaned);
      });
    }
    return Array.from(new Set(found));
  }

  function isRustGeneBadgePixel(r, g, b) {
    const isGreen = g >= 72 && g > r + 12 && g - b >= 24;
    const isRed = r >= 92 && r > g + 22 && r - b >= 22;
    return isGreen || isRed;
  }

  function findRustBadgeStripRegions(srcCanvas) {
    const maxSampleW = 1280;
    const scale = srcCanvas.width > maxSampleW ? maxSampleW / srcCanvas.width : 1;
    const sw = Math.max(1, Math.round(srcCanvas.width * scale));
    const sh = Math.max(1, Math.round(srcCanvas.height * scale));

    const work = document.createElement('canvas');
    work.width = sw;
    work.height = sh;
    const wctx = work.getContext('2d');
    wctx.drawImage(srcCanvas, 0, 0, sw, sh);
    const data = wctx.getImageData(0, 0, sw, sh).data;

    // Detect horizontal runs containing clusters of green/red badges
    const rowRuns = [];
    for (let y = 0; y < sh; y += 2) {
      let runStart = -1;
      let gap = 0;
      let badgeHits = 0;
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        const hit = isRustGeneBadgePixel(data[idx], data[idx + 1], data[idx + 2]);
        if (hit) {
          if (runStart < 0) runStart = x;
          gap = 0;
          badgeHits++;
        } else if (runStart >= 0) {
          gap++;
          if (gap > Math.max(18, Math.round(sw * 0.025))) {
            const runEnd = x - gap;
            const runW = runEnd - runStart;
            if (runW >= 55 && badgeHits >= 20) {
              rowRuns.push({ y, x1: runStart, x2: runEnd });
            }
            runStart = -1;
            gap = 0;
            badgeHits = 0;
          }
        }
      }
      if (runStart >= 0) {
        const runEnd = sw - gap;
        const runW = runEnd - runStart;
        if (runW >= 55 && badgeHits >= 20) {
          rowRuns.push({ y, x1: runStart, x2: runEnd });
        }
      }
    }

    // Merge consecutive overlapping horizontal runs into candidate 6-circle boxes
    const boxes = [];
    for (const r of rowRuns) {
      const match = boxes.find(
        (b) => r.y - b.y2 <= 8 && Math.min(r.x2, b.x2) - Math.max(r.x1, b.x1) > Math.min(r.x2 - r.x1, b.x2 - b.x1) * 0.45
      );
      if (match) {
        match.x1 = Math.min(match.x1, r.x1);
        match.x2 = Math.max(match.x2, r.x2);
        match.y2 = r.y;
      } else {
        boxes.push({ x1: r.x1, x2: r.x2, y1: r.y, y2: r.y });
      }
    }

    const invScale = 1 / scale;
    return boxes
      .map((b) => {
        const bw = b.x2 - b.x1;
        const bh = Math.max(10, b.y2 - b.y1 + 2);
        const aspect = bw / bh;
        return { bw, bh, aspect, x: b.x1, y: b.y1 };
      })
      .filter((b) => b.bh >= 10 && b.bh <= sh * 0.18 && b.aspect >= 2.8 && b.aspect <= 12.5)
      .sort((a, b) => b.bw * b.bh - a.bw * a.bh)
      .slice(0, 12)
      .map((b) => {
        const padX = Math.round(b.bh * 0.45 * invScale);
        const padY = Math.round(b.bh * 0.45 * invScale);
        const rx = Math.max(0, Math.round(b.x * invScale) - padX);
        const ry = Math.max(0, Math.round(b.y * invScale) - padY);
        const rw = Math.min(srcCanvas.width - rx, Math.round(b.bw * invScale) + padX * 2);
        const rh = Math.min(srcCanvas.height - ry, Math.round(b.bh * invScale) + padY * 2);
        return { x: rx, y: ry, w: rw, h: rh };
      });
  }

  function buildOcrPrepCanvas(srcCanvas, rect, mode = 'badgeWhite') {
    const rw = Math.max(1, Math.round(rect.w));
    const rh = Math.max(1, Math.round(rect.h));
    const targetScale = Math.max(1, Math.min(3.5, Math.round(140 / Math.max(16, rh))));
    const out = document.createElement('canvas');
    out.width = Math.round(rw * targetScale);
    out.height = Math.round(rh * targetScale);
    const octx = out.getContext('2d');
    octx.imageSmoothingEnabled = true;
    octx.drawImage(srcCanvas, rect.x, rect.y, rw, rh, 0, 0, out.width, out.height);

    const imgData = octx.getImageData(0, 0, out.width, out.height);
    const d = imgData.data;
    const w = out.width;
    const h = out.height;

    if (mode === 'badgeWhite') {
      // Keep bright white letters that sit inside green/red badge neighborhoods; paint rest white
      const badgeMask = new Uint8Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const p = i * 4;
        if (isRustGeneBadgePixel(d[p], d[p + 1], d[p + 2])) badgeMask[i] = 1;
      }
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const p = i * 4;
          const luma = 0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2];
          let nearBadge = badgeMask[i] === 1;
          if (!nearBadge && luma >= 165) {
            const rad = Math.max(3, Math.round(h * 0.14));
            for (let dy = -rad; dy <= rad && !nearBadge; dy += 2) {
              const ny = y + dy;
              if (ny < 0 || ny >= h) continue;
              for (let dx = -rad; dx <= rad; dx += 2) {
                const nx = x + dx;
                if (nx >= 0 && nx < w && badgeMask[ny * w + nx]) {
                  nearBadge = true;
                  break;
                }
              }
            }
          }
          const ink = nearBadge && luma >= 168 ? 0 : 255;
          d[p] = ink;
          d[p + 1] = ink;
          d[p + 2] = ink;
          d[p + 3] = 255;
        }
      }
    } else {
      // High-contrast inverted luminance pass for white-on-dark tooltips or black-on-white lists
      for (let i = 0; i < d.length; i += 4) {
        const luma = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const ink = luma >= 170 ? 0 : 255;
        d[i] = ink;
        d[i + 1] = ink;
        d[i + 2] = ink;
        d[i + 3] = 255;
      }
    }
    octx.putImageData(imgData, 0, 0);
    return out;
  }

  function renderScannedClonesList() {
    const out = document.getElementById('scanResultsContainer');
    if (!out) return;
    if (!scannedClonesQueue.length) {
      out.innerHTML = '';
      return;
    }

    out.innerHTML = `
      <div style="background:rgba(0,0,0,0.28); border:1px solid var(--border-subtle); border-radius:6px; padding:10px;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:8px;">
          <span style="font-family:var(--font-mono); font-size:11.5px; color:#4ade80; font-weight:700;">
            ✅ DETECTED CLONES (${scannedClonesQueue.length}) — REVIEW / EDIT IF NEEDED:
          </span>
          <div style="display:flex; gap:6px;">
            <button id="addAllScannedBtn" class="btn btn-primary btn-sm" type="button">+ Add All to Clones</button>
            <button id="clearScannedQueueBtn" class="btn btn-sm" type="button">Clear List</button>
          </div>
        </div>
        <div style="display:flex; flex-direction:column; gap:6px;">
          ${scannedClonesQueue
            .map(
              (genes, idx) => `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; background:var(--bg-card); padding:6px 10px; border-radius:5px; border:1px solid var(--border-subtle);">
              <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                <input type="text" maxlength="6" class="input scanned-edit-input" data-sidx="${idx}" value="${escapeHtml(genes)}" style="width:94px; font-family:var(--font-mono); font-weight:700; text-transform:uppercase; padding:4px 6px; letter-spacing:0.1em;" />
                <span class="scanned-circles-preview">${/^[GYHWX]{6}$/.test(genes) ? formatGenesCircles(genes) : '<span style="color:#f87171; font-size:11px;">Need 6 G/Y/H/W/X genes</span>'}</span>
              </div>
              <button class="btn btn-sm remove-scanned-btn" data-sidx="${idx}" type="button">✕</button>
            </div>
          `
            )
            .join('')}
        </div>
      </div>
    `;

    out.querySelectorAll('.scanned-edit-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const i = parseInt(inp.getAttribute('data-sidx'), 10);
        const val = inp.value.toUpperCase().replace(/[^GYHWX]/g, '').slice(0, 6);
        inp.value = val;
        scannedClonesQueue[i] = val;
        const preview = inp.parentElement?.querySelector('.scanned-circles-preview');
        if (preview) {
          preview.innerHTML = /^[GYHWX]{6}$/.test(val)
            ? formatGenesCircles(val)
            : '<span style="color:#f87171; font-size:11px;">Need 6 G/Y/H/W/X genes</span>';
        }
      });
    });

    out.querySelectorAll('.remove-scanned-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const i = parseInt(btn.getAttribute('data-sidx'), 10);
        scannedClonesQueue.splice(i, 1);
        renderScannedClonesList();
      });
    });

    document.getElementById('clearScannedQueueBtn')?.addEventListener('click', () => {
      scannedClonesQueue = [];
      renderScannedClonesList();
    });

    document.getElementById('addAllScannedBtn')?.addEventListener('click', () => {
      const valid = scannedClonesQueue.filter((g) => /^[GYHWX]{6}$/.test(g));
      if (!valid.length) {
        alert('No valid 6-gene sequences in the scanned list.');
        return;
      }
      const crop = document.getElementById('cloneCropSelect')?.value || 'Hemp';
      const slotLoc = lastDetectedBoxSlot?.label || '';
      valid.forEach((genes, i) => {
        const existing = appState.savedClones.find((c) => c.crop === crop && c.genes === genes);
        if (!existing) {
          appState.savedClones.unshift({
            id: 'c-' + Date.now() + '-' + i,
            crop,
            genes,
            location: valid.length === 1 ? slotLoc : ''
          });
        } else if (valid.length === 1 && slotLoc && !existing.location) {
          existing.location = slotLoc;
        }
      });
      scannedClonesQueue = [];
      renderScannedClonesList();
      syncStateToServer();
      solveBestCrossbreed();
    });
  }

  let liveMediaStream = null;
  let liveScanTimer = null;
  let liveScanBusy = false;
  let lastLiveFrameSig = '';
  let liveAddedTotal = 0;
  let scannerDragMode = 'box'; // 'box' | 'gene'
  let scannerBoxGridRect = null; // { x, y, w, h } in original image pixels
  let lastDetectedBoxSlot = null; // { row, col, label }
  let prevBoxFrameCanvas = null;

  function getBoxGridDims() {
    const val = document.getElementById('scannerBoxLayoutSelect')?.value || '8x6';
    const [rStr, cStr] = val.split('x');
    return {
      rows: Math.max(1, parseInt(rStr, 10) || 8),
      cols: Math.max(1, parseInt(cStr, 10) || 6)
    };
  }

  function getScannerSourceDimensions(src) {
    if (!src) return { w: 0, h: 0 };
    return {
      w: src.videoWidth || src.naturalWidth || src.width || 0,
      h: src.videoHeight || src.naturalHeight || src.height || 0
    };
  }

  function detectBoxGridSlot(curFullCanvas, boxRect, prevCanvas, opts = {}) {
    if (!curFullCanvas || !boxRect || boxRect.w < 24 || boxRect.h < 24) return null;
    const { rows, cols } = opts.dims || getBoxGridDims();
    const bx = Math.max(0, Math.round(boxRect.x));
    const by = Math.max(0, Math.round(boxRect.y));
    const bw = Math.max(cols * 4, Math.min(curFullCanvas.width - bx, Math.round(boxRect.w)));
    const bh = Math.max(rows * 4, Math.min(curFullCanvas.height - by, Math.round(boxRect.h)));
    const cw = bw / cols;
    const ch = bh / rows;

    const curData = curFullCanvas.getContext('2d').getImageData(bx, by, bw, bh).data;
    const canCompare =
      prevCanvas &&
      prevCanvas.width === curFullCanvas.width &&
      prevCanvas.height === curFullCanvas.height;
    const prevData = canCompare ? prevCanvas.getContext('2d').getImageData(bx, by, bw, bh).data : null;

    let best = null;
    let secondScore = 0;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x1 = Math.floor(c * cw + cw * 0.06);
        const x2 = Math.min(bw, Math.ceil((c + 1) * cw - cw * 0.06));
        const y1 = Math.floor(r * ch + ch * 0.06);
        const y2 = Math.min(bh, Math.ceil((r + 1) * ch - ch * 0.06));
        let samples = 0;
        let blueHighlightHits = 0;
        let diffSum = 0;
        let blueGainSum = 0;

        for (let y = y1; y < y2; y += 2) {
          for (let x = x1; x < x2; x += 2) {
            const p = (y * bw + x) * 4;
            const rr = curData[p];
            const gg = curData[p + 1];
            const bb = curData[p + 2];
            samples++;
            // Rust selected slot uses a cyan/blue selection tint + bright border
            if (bb > rr + 14 && bb >= 85 && gg >= 60) {
              blueHighlightHits++;
            }
            if (prevData) {
              const pr = prevData[p];
              const pg = prevData[p + 1];
              const pb = prevData[p + 2];
              const d = Math.abs(rr - pr) + Math.abs(gg - pg) + Math.abs(bb - pb);
              diffSum += d;
              if (bb - pb > 12 && bb > rr + 10) {
                blueGainSum += bb - pb;
              }
            }
          }
        }

        if (!samples) continue;
        const blueRatio = blueHighlightHits / samples;
        const avgDiff = canCompare ? diffSum / samples : 0;
        const avgBlueGain = canCompare ? blueGainSum / samples : 0;
        const score = blueRatio * 120 + avgBlueGain * 1.6 + avgDiff * 0.35;

        if (!best || score > best.score) {
          if (best) secondScore = Math.max(secondScore, best.score);
          best = { row: r + 1, col: c + 1, score, blueRatio, avgDiff };
        } else if (score > secondScore) {
          secondScore = score;
        }
      }
    }

    if (!best) return null;
    if (best.score < 2.2) return null;
    if (best.score <= secondScore * 1.12 && best.blueRatio < 0.05) return null;

    const boxName =
      opts.boxName !== undefined
        ? String(opts.boxName || '').trim()
        : (document.getElementById('scannerBoxNameInput')?.value || '').trim();
    const posText = `Line ${best.row} · Col ${best.col}`;
    return {
      row: best.row,
      col: best.col,
      label: boxName ? `${boxName} • ${posText}` : posText
    };
  }

  function drawScannerCanvasPreview() {
    const canvas = document.getElementById('geneScannerCanvas');
    const wrap = document.getElementById('scannerPreviewWrap');
    const rescanCropBtn = document.getElementById('rescanCropBtn');
    const clearCropBtn = document.getElementById('clearCropBtn');
    const clearBoxGridBtn = document.getElementById('clearBoxGridBtn');
    const dims = getScannerSourceDimensions(scannerActiveImage);
    if (!canvas || !wrap || !scannerActiveImage || !dims.w || !dims.h) return;

    wrap.style.display = 'block';
    canvas.width = dims.w;
    canvas.height = dims.h;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(scannerActiveImage, 0, 0, dims.w, dims.h);

    if (scannerCropRect && scannerCropRect.w > 8 && scannerCropRect.h > 8) {
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        scannerActiveImage,
        scannerCropRect.x,
        scannerCropRect.y,
        scannerCropRect.w,
        scannerCropRect.h,
        scannerCropRect.x,
        scannerCropRect.y,
        scannerCropRect.w,
        scannerCropRect.h
      );
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = Math.max(2, Math.round(canvas.width / 350));
      ctx.setLineDash([8, 5]);
      ctx.strokeRect(scannerCropRect.x, scannerCropRect.y, scannerCropRect.w, scannerCropRect.h);
      ctx.restore();
      if (rescanCropBtn) rescanCropBtn.style.display = 'inline-flex';
      if (clearCropBtn) clearCropBtn.style.display = 'inline-flex';
    } else {
      if (rescanCropBtn) rescanCropBtn.style.display = 'none';
      if (clearCropBtn) clearCropBtn.style.display = 'none';
    }

    // Draw calibrated Rust storage container grid overlay (rows x cols)
    if (scannerBoxGridRect && scannerBoxGridRect.w > 18 && scannerBoxGridRect.h > 18) {
      const { rows, cols } = getBoxGridDims();
      const cw = scannerBoxGridRect.w / cols;
      const ch = scannerBoxGridRect.h / rows;
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = Math.max(1.5, canvas.width / 500);
      ctx.strokeRect(scannerBoxGridRect.x, scannerBoxGridRect.y, scannerBoxGridRect.w, scannerBoxGridRect.h);

      ctx.beginPath();
      for (let c = 1; c < cols; c++) {
        const x = scannerBoxGridRect.x + c * cw;
        ctx.moveTo(x, scannerBoxGridRect.y);
        ctx.lineTo(x, scannerBoxGridRect.y + scannerBoxGridRect.h);
      }
      for (let r = 1; r < rows; r++) {
        const y = scannerBoxGridRect.y + r * ch;
        ctx.moveTo(scannerBoxGridRect.x, y);
        ctx.lineTo(scannerBoxGridRect.x + scannerBoxGridRect.w, y);
      }
      ctx.stroke();

      const fontSize = Math.max(11, Math.round(Math.min(cw, ch) * 0.28));
      ctx.font = `700 ${fontSize}px monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#7dd3fc';
      for (let c = 0; c < cols; c++) {
        ctx.fillText(`C${c + 1}`, scannerBoxGridRect.x + (c + 0.5) * cw, Math.max(fontSize, scannerBoxGridRect.y - fontSize * 0.65));
      }
      for (let r = 0; r < rows; r++) {
        ctx.fillText(`L${r + 1}`, Math.max(fontSize, scannerBoxGridRect.x - fontSize * 0.9), scannerBoxGridRect.y + (r + 0.5) * ch);
      }

      if (lastDetectedBoxSlot && lastDetectedBoxSlot.row <= rows && lastDetectedBoxSlot.col <= cols) {
        const hx = scannerBoxGridRect.x + (lastDetectedBoxSlot.col - 1) * cw;
        const hy = scannerBoxGridRect.y + (lastDetectedBoxSlot.row - 1) * ch;
        ctx.fillStyle = 'rgba(34, 197, 94, 0.26)';
        ctx.fillRect(hx, hy, cw, ch);
        ctx.strokeStyle = '#4ade80';
        ctx.lineWidth = Math.max(2.5, canvas.width / 320);
        ctx.strokeRect(hx, hy, cw, ch);
      }
      ctx.restore();
      if (clearBoxGridBtn) clearBoxGridBtn.style.display = 'inline-flex';
    } else if (clearBoxGridBtn) {
      clearBoxGridBtn.style.display = 'none';
    }
  }

  function computeCanvasRegionSig(canvas, rect) {
    const ctx = canvas.getContext('2d');
    const rx = Math.max(0, Math.round(rect.x));
    const ry = Math.max(0, Math.round(rect.y));
    const rw = Math.max(1, Math.min(canvas.width - rx, Math.round(rect.w)));
    const rh = Math.max(1, Math.min(canvas.height - ry, Math.round(rect.h)));
    const data = ctx.getImageData(rx, ry, rw, rh).data;
    const step = Math.max(1, Math.floor((rw * rh) / 260));
    let hash = 2166136261;
    for (let i = 0; i < rw * rh; i += step) {
      const p = i * 4;
      hash ^= ((data[p] >> 4) << 8) | ((data[p + 1] >> 4) << 4) | (data[p + 2] >> 4);
      hash = Math.imul(hash, 16777619);
    }
    return `${rw}x${rh}:${hash >>> 0}`;
  }

  async function scanLoadedImage(srcEl, cropRect = null, appendToExisting = false, opts = {}) {
    const statusEl = document.getElementById('scannerStatusMsg');
    const setStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };
    const isLive = Boolean(opts.isLive);
    const autoAddLive = Boolean(opts.autoAddLive);

    try {
      const dims = getScannerSourceDimensions(srcEl);
      if (!dims.w || !dims.h) return;

      const worker = await ensureOcrWorker(setStatus);
      if (!isLive) setStatus('🔍 Scanning screenshot for Rust plant gene circles...');

      const fullCanvas = document.createElement('canvas');
      fullCanvas.width = dims.w;
      fullCanvas.height = dims.h;
      fullCanvas.getContext('2d').drawImage(srcEl, 0, 0, dims.w, dims.h);

      const detectedSlot = scannerBoxGridRect
        ? detectBoxGridSlot(fullCanvas, scannerBoxGridRect, prevBoxFrameCanvas)
        : null;
      if (detectedSlot) {
        lastDetectedBoxSlot = detectedSlot;
      }

      const activeRect = cropRect && cropRect.w > 12 && cropRect.h > 12
        ? cropRect
        : { x: 0, y: 0, w: fullCanvas.width, h: fullCanvas.height };

      const targetCanvas = document.createElement('canvas');
      targetCanvas.width = Math.round(activeRect.w);
      targetCanvas.height = Math.round(activeRect.h);
      targetCanvas
        .getContext('2d')
        .drawImage(fullCanvas, activeRect.x, activeRect.y, activeRect.w, activeRect.h, 0, 0, targetCanvas.width, targetCanvas.height);

      // 1. Locate green/red Rust gene circle rows
      const stripBoxes = findRustBadgeStripRegions(targetCanvas);
      if (isLive) {
        if (!stripBoxes.length && !cropRect) {
          prevBoxFrameCanvas = fullCanvas;
          return;
        }
        const sigTarget = stripBoxes.length ? stripBoxes[0] : { x: 0, y: 0, w: targetCanvas.width, h: targetCanvas.height };
        const sig = `${stripBoxes.length}|${detectedSlot?.label || ''}|${computeCanvasRegionSig(targetCanvas, sigTarget)}`;
        if (sig === lastLiveFrameSig) {
          return;
        }
        lastLiveFrameSig = sig;
      }
      prevBoxFrameCanvas = fullCanvas;

      const newlyFound = [];

      for (let i = 0; i < stripBoxes.length; i++) {
        if (!isLive) setStatus(`🔍 Scanning badge row ${i + 1}/${stripBoxes.length}...`);
        const prep = buildOcrPrepCanvas(targetCanvas, stripBoxes[i], 'badgeWhite');
        const res = await worker.recognize(prep);
        extractGenesFromOcrText(res?.data?.text, true).forEach((g) => newlyFound.push(g));
      }

      // 2. Fallback / broad scan on cropped region or static screenshot
      if (newlyFound.length === 0 && (cropRect || !isLive)) {
        if (!isLive) setStatus('🔍 Running full-area gene OCR pass...');
        const wholeRect = { x: 0, y: 0, w: targetCanvas.width, h: targetCanvas.height };
        const badgeFull = buildOcrPrepCanvas(targetCanvas, wholeRect, 'badgeWhite');
        const res1 = await worker.recognize(badgeFull);
        extractGenesFromOcrText(res1?.data?.text, false).forEach((g) => newlyFound.push(g));

        if (newlyFound.length === 0 && !isLive) {
          const grayFull = buildOcrPrepCanvas(targetCanvas, wholeRect, 'invGray');
          const res2 = await worker.recognize(grayFull);
          extractGenesFromOcrText(res2?.data?.text, false).forEach((g) => newlyFound.push(g));
        }
      }

      const uniqueNew = Array.from(new Set(newlyFound)).filter((g) => /^[GYHWX]{6}$/.test(g));

      if (isLive && autoAddLive) {
        if (uniqueNew.length > 0) {
          const crop = document.getElementById('cloneCropSelect')?.value || 'Hemp';
          const slotLoc = detectedSlot?.label || '';
          let addedNow = 0;
          let updatedLoc = 0;
          uniqueNew.forEach((genes, i) => {
            const existing = appState.savedClones.find((c) => c.crop === crop && c.genes === genes);
            if (!existing) {
              appState.savedClones.unshift({
                id: 'c-' + Date.now() + '-' + i,
                crop,
                genes,
                location: slotLoc
              });
              addedNow++;
              liveAddedTotal++;
            } else if (slotLoc && !existing.location) {
              existing.location = slotLoc;
              updatedLoc++;
            }
          });
          if (addedNow > 0 || updatedLoc > 0) {
            playAlertSound('urgent');
            syncStateToServer();
            solveBestCrossbreed();
            const locSuffix = slotLoc ? ` at 📍 ${slotLoc}` : '';
            setStatus(`🟢 LIVE: ${addedNow > 0 ? 'Added' : 'Tagged'} ${uniqueNew.join(', ')}${locSuffix} (${liveAddedTotal} new this session)!`);
          }
        }
        return;
      }

      const detected = new Set(appendToExisting ? scannedClonesQueue : []);
      uniqueNew.forEach((g) => detected.add(g));
      scannedClonesQueue = Array.from(detected);
      renderScannedClonesList();

      if (!isLive) {
        if (scannedClonesQueue.length > 0) {
          const locMsg = detectedSlot ? ` (📍 ${detectedSlot.label})` : '';
          setStatus(`✅ Found ${scannedClonesQueue.length} clone sequence(s)${locMsg}! Review below and click "+ Add All to Clones".`);
        } else {
          setStatus('⚠️ No 6-gene code detected cleanly. Switch tool to "🔍 Lock Gene Crop", drag a tight yellow box over the 6 gene circles, and click "Scan Gene Box".');
        }
      }
    } catch (err) {
      setStatus(`❌ Scan failed: ${err?.message || err}. Make sure internet access can load Tesseract OCR or drag a smaller crop.`);
    }
  }

  function stopLiveRustScan() {
    if (liveScanTimer) {
      clearInterval(liveScanTimer);
      liveScanTimer = null;
    }
    if (liveMediaStream) {
      liveMediaStream.getTracks().forEach((t) => t.stop());
      liveMediaStream = null;
    }
    liveScanBusy = false;
    prevBoxFrameCanvas = null;
    lastDetectedBoxSlot = null;
    const video = document.getElementById('liveScanVideo');
    if (video) video.srcObject = null;

    const startBtn = document.getElementById('liveScanStartBtn');
    const stopBtn = document.getElementById('liveScanStopBtn');
    const badge = document.getElementById('liveScanBadge');
    const statusEl = document.getElementById('scannerStatusMsg');
    if (startBtn) startBtn.style.display = 'inline-flex';
    if (stopBtn) stopBtn.style.display = 'none';
    if (badge) badge.style.display = 'none';
    if (statusEl && statusEl.textContent.includes('LIVE')) {
      statusEl.textContent = `⏹ Live Rust scan stopped (${liveAddedTotal} new clone${liveAddedTotal === 1 ? '' : 's'} imported this session).`;
    }
  }

  async function startLiveRustScan() {
    const panel = document.getElementById('geneScannerPanel');
    if (panel) {
      panel.style.display = 'block';
      panel.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
    }
    const statusEl = document.getElementById('scannerStatusMsg');
    const setStatus = (msg) => {
      if (statusEl) statusEl.textContent = msg;
    };

    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      const origin = window.location.origin && window.location.origin !== 'null' ? window.location.origin : window.location.href;
      if (statusEl) {
        statusEl.innerHTML = `
          <div style="padding:10px 12px; border-radius:6px; background:rgba(239,68,68,0.14); border:1px solid rgba(239,68,68,0.55); color:#fecaca; font-family:var(--font-sans); font-size:12.5px; line-height:1.45;">
            ⚠️ <strong>Browser blocked Live Screen Capture on plain HTTP / local file!</strong> Chrome &amp; Edge only allow live window sharing on <code>https://</code> or <code>http://localhost</code>.<br/>
            • <strong>Quick 10s Chrome/Edge Fix for your server:</strong> open <code>chrome://flags/#unsafely-treat-insecure-origin-as-secure</code> (or <code>edge://flags/#unsafely-treat-insecure-origin-as-secure</code>), set it to <strong>Enabled</strong>, paste <code>${escapeHtml(origin)}</code>, and click <strong>Relaunch</strong>.<br/>
            • <strong>Or instant workaround right now:</strong> use <kbd>Win+Shift+S</kbd> in Rust and press <kbd>Ctrl+V</kbd> here — image pasting works even on plain HTTP!
          </div>
        `;
      }
      return;
    }

    stopLiveRustScan();
    liveAddedTotal = 0;
    lastLiveFrameSig = '';

    try {
      setStatus('🪟 Pick your Rust game window (or monitor) in the browser prompt...');
      liveMediaStream = await navigator.mediaDevices.getDisplayMedia({
        video: { cursor: 'never', frameRate: { ideal: 10, max: 15 } },
        audio: false
      });
    } catch (err) {
      setStatus(`⚠️ Window share cancelled: ${err?.message || 'Permission declined'}`);
      return;
    }

    const video = document.getElementById('liveScanVideo');
    if (!video) {
      stopLiveRustScan();
      return;
    }
    video.srcObject = liveMediaStream;
    try {
      await video.play();
    } catch (_) {}

    const videoTrack = liveMediaStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.addEventListener('ended', stopLiveRustScan, { once: true });
    }

    // Show controls & warm up OCR worker
    const startBtn = document.getElementById('liveScanStartBtn');
    const stopBtn = document.getElementById('liveScanStopBtn');
    const badge = document.getElementById('liveScanBadge');
    if (startBtn) startBtn.style.display = 'none';
    if (stopBtn) stopBtn.style.display = 'inline-flex';
    if (badge) badge.style.display = 'inline-flex';

    try {
      await ensureOcrWorker(setStatus);
    } catch (err) {
      stopLiveRustScan();
      setStatus(`❌ Failed to load OCR engine: ${err?.message || err}`);
      return;
    }

    scannerActiveImage = video;
    scannerCropRect = null;
    drawScannerCanvasPreview();
    setStatus('🔴 LIVE: Tab into Rust and click through your clones in your inventory/box — new clones auto-import with a beep!');

    liveScanTimer = setInterval(async () => {
      if (!liveMediaStream || liveScanBusy || video.readyState < 2) return;
      liveScanBusy = true;
      try {
        scannerActiveImage = video;
        drawScannerCanvasPreview();
        const autoAddLive = Boolean(document.getElementById('liveScanAutoAddCb')?.checked ?? true);
        await scanLoadedImage(video, scannerCropRect, true, { isLive: true, autoAddLive });
      } finally {
        liveScanBusy = false;
      }
    }, 700);
  }

  function loadImageFileToScanner(file, appendQueue = false) {
    return new Promise((resolve) => {
      if (!file || !file.type.startsWith('image/')) {
        resolve();
        return;
      }
      stopLiveRustScan();
      const panel = document.getElementById('geneScannerPanel');
      if (panel) panel.style.display = 'block';

      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = async () => {
          scannerActiveImage = img;
          scannerCropRect = null;
          drawScannerCanvasPreview();
          await scanLoadedImage(img, null, appendQueue);
          resolve();
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function initScreenshotScanner() {
    const panel = document.getElementById('geneScannerPanel');
    const toggleBtn = document.getElementById('toggleScannerBtn');
    const liveToggleBtn = document.getElementById('liveScanToggleBtn');
    const liveStartBtn = document.getElementById('liveScanStartBtn');
    const liveStopBtn = document.getElementById('liveScanStopBtn');
    const closeBtn = document.getElementById('closeScannerBtn');
    const fileInput = document.getElementById('scanCloneFileInput');
    const pickBtn = document.getElementById('pickScanFilesBtn');
    const dropZone = document.getElementById('scannerDropZone');
    const canvas = document.getElementById('geneScannerCanvas');

    toggleBtn?.addEventListener('click', () => {
      if (!panel) return;
      panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
    });
    liveToggleBtn?.addEventListener('click', () => {
      if (panel) panel.style.display = 'block';
      startLiveRustScan();
    });
    liveStartBtn?.addEventListener('click', startLiveRustScan);
    liveStopBtn?.addEventListener('click', stopLiveRustScan);
    closeBtn?.addEventListener('click', () => {
      stopLiveRustScan();
      if (panel) panel.style.display = 'none';
    });
    pickBtn?.addEventListener('click', () => fileInput?.click());

    const handleFiles = async (fileList) => {
      const files = Array.from(fileList || []).filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      for (let i = 0; i < files.length; i++) {
        await loadImageFileToScanner(files[i], i > 0);
      }
    };

    fileInput?.addEventListener('change', async (e) => {
      await handleFiles(e.target.files);
      fileInput.value = '';
    });

    if (dropZone) {
      dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add('drag-over');
      });
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
      dropZone.addEventListener('drop', async (e) => {
        e.preventDefault();
        dropZone.classList.remove('drag-over');
        await handleFiles(e.dataTransfer?.files);
      });
    }

    // Paste Rust Win+Shift+S screenshot directly anywhere while on Genetics tab
    document.addEventListener('paste', async (e) => {
      if (!document.getElementById('tab-genetics')?.classList.contains('active')) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type.startsWith('image/'));
      if (!imgItem) return;
      e.preventDefault();
      const file = imgItem.getAsFile();
      if (file) await loadImageFileToScanner(file, scannedClonesQueue.length > 0);
    });

    // Interactive drag tool on scanner canvas: either 📦 Box Grid (Line/Col) or 🔍 Gene OCR Box
    const boxBtn = document.getElementById('dragModeBoxBtn');
    const geneBtn = document.getElementById('dragModeGeneBtn');
    const dragHint = document.getElementById('scannerDragHint');
    const setDragMode = (mode) => {
      scannerDragMode = mode;
      boxBtn?.classList.toggle('btn-primary', mode === 'box');
      geneBtn?.classList.toggle('btn-primary', mode === 'gene');
      if (dragHint) {
        dragHint.innerHTML =
          mode === 'box'
            ? 'ACTIVE DRAG TOOL: <strong style="color:#4ade80;">📦 Mark Box Grid</strong> — drag across your Rust storage box slots so every scanned clone tags its exact Line &amp; Column!'
            : 'ACTIVE DRAG TOOL: <strong style="color:#eab308;">🔍 Lock Gene Crop</strong> — drag tightly around the 6 gene circles to lock OCR to just that panel!';
      }
    };
    boxBtn?.addEventListener('click', () => setDragMode('box'));
    geneBtn?.addEventListener('click', () => setDragMode('gene'));
    document.getElementById('scannerBoxLayoutSelect')?.addEventListener('change', () => {
      lastDetectedBoxSlot = null;
      drawScannerCanvasPreview();
    });
    document.getElementById('clearBoxGridBtn')?.addEventListener('click', () => {
      scannerBoxGridRect = null;
      lastDetectedBoxSlot = null;
      drawScannerCanvasPreview();
    });

    if (canvas) {
      let dragging = false;
      let startPt = null;
      const toCanvasCoords = (evt) => {
        const r = canvas.getBoundingClientRect();
        return {
          x: Math.max(0, Math.min(canvas.width, ((evt.clientX - r.left) / r.width) * canvas.width)),
          y: Math.max(0, Math.min(canvas.height, ((evt.clientY - r.top) / r.height) * canvas.height))
        };
      };
      canvas.addEventListener('pointerdown', (e) => {
        if (!scannerActiveImage) return;
        dragging = true;
        startPt = toCanvasCoords(e);
        canvas.setPointerCapture?.(e.pointerId);
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!dragging || !startPt) return;
        const cur = toCanvasCoords(e);
        const rect = {
          x: Math.min(startPt.x, cur.x),
          y: Math.min(startPt.y, cur.y),
          w: Math.abs(cur.x - startPt.x),
          h: Math.abs(cur.y - startPt.y)
        };
        if (scannerDragMode === 'box') {
          scannerBoxGridRect = rect;
        } else {
          scannerCropRect = rect;
        }
        drawScannerCanvasPreview();
      });
      canvas.addEventListener('pointerup', () => {
        dragging = false;
        if (scannerDragMode === 'box' && scannerBoxGridRect && (scannerBoxGridRect.w < 20 || scannerBoxGridRect.h < 20)) {
          scannerBoxGridRect = null;
        }
        if (scannerDragMode === 'gene' && scannerCropRect && (scannerCropRect.w < 12 || scannerCropRect.h < 12)) {
          scannerCropRect = null;
        }
        drawScannerCanvasPreview();
      });
    }

    document.getElementById('rescanCropBtn')?.addEventListener('click', () => {
      if (scannerActiveImage && scannerCropRect) {
        lastLiveFrameSig = '';
        scanLoadedImage(scannerActiveImage, scannerCropRect, true, {
          isLive: Boolean(liveMediaStream),
          autoAddLive: Boolean(liveMediaStream && document.getElementById('liveScanAutoAddCb')?.checked)
        });
      }
    });
    document.getElementById('rescanFullBtn')?.addEventListener('click', () => {
      if (scannerActiveImage) {
        scannerCropRect = null;
        lastLiveFrameSig = '';
        drawScannerCanvasPreview();
        scanLoadedImage(scannerActiveImage, null, false, {
          isLive: Boolean(liveMediaStream),
          autoAddLive: Boolean(liveMediaStream && document.getElementById('liveScanAutoAddCb')?.checked)
        });
      }
    });
    document.getElementById('clearCropBtn')?.addEventListener('click', () => {
      scannerCropRect = null;
      lastLiveFrameSig = '';
      drawScannerCanvasPreview();
    });
  }

  // =========================================================================
  // MODULE 6: RECYCLER (60% vs 40%), DIESEL EXCAVATOR & BASE DECAY LAB
  // =========================================================================
  const recyclerCounts = {
    tech_trash: 4,
    rifle_body: 2,
    smg_body: 2,
    semi_body: 5,
    gears: 8,
    spring: 6,
    pipe: 10,
    sheet_metal: 6,
    road_signs: 8,
    sewing_kit: 10
  };

  function renderRecyclerCalculator() {
    const grid = document.getElementById('recyclerComponentsGrid');
    const summary = document.getElementById('recyclerTotalsComparison');
    if (!grid || !summary) return;

    let redScrap = 0, redHqm = 0, redMetal = 0, redCloth = 0;
    let radScrap = 0, radHqm = 0, radMetal = 0, radCloth = 0;
    let safeScrap = 0, safeHqm = 0, safeMetal = 0, safeCloth = 0;

    grid.innerHTML = (DATA.recyclerComponents || [])
      .map((c) => {
        const qty = recyclerCounts[c.id] || 0;
        redScrap += qty * Math.round(c.rad.scrap * 1.25);
        redHqm += qty * Math.round(c.rad.hqm * 1.25);
        redMetal += qty * Math.round(c.rad.metal * 1.25);
        redCloth += qty * Math.round(c.rad.cloth * 1.25);

        radScrap += qty * c.rad.scrap;
        radHqm += qty * c.rad.hqm;
        radMetal += qty * c.rad.metal;
        radCloth += qty * c.rad.cloth;

        safeScrap += qty * c.safe.scrap;
        safeHqm += qty * c.safe.hqm;
        safeMetal += qty * c.safe.metal;
        safeCloth += qty * c.safe.cloth;

        return `
          <div class="target-card ${qty > 0 ? 'selected' : ''}" style="cursor:default;">
            <div class="target-card-top">
              <span class="target-name" style="font-size:13px; display:inline-flex; align-items:center; gap:6px;">${c.shortname ? rustItemIconHtml(c.shortname, c.name, 20) : ''}${escapeHtml(c.name)}</span>
              <span style="font-family:var(--font-mono); font-weight:800; color:var(--sulfur-yellow); font-size:14px;">x${qty}</span>
            </div>
            <div style="font-family:var(--font-mono); font-size:10px; color:var(--text-secondary);">
              Rad: ${c.rad.scrap ? c.rad.scrap + ' Scrap ' : ''}${c.rad.hqm ? c.rad.hqm + ' HQM ' : ''}${c.rad.cloth ? c.rad.cloth + ' Cloth' : ''}
            </div>
            <div style="display:flex; gap:4px; margin-top:4px;">
              <button class="btn btn-sm rec-mod-btn" data-cid="${c.id}" data-delta="-5" style="flex:1;">-5</button>
              <button class="btn btn-sm rec-mod-btn" data-cid="${c.id}" data-delta="-1" style="flex:1;">-1</button>
              <button class="btn btn-sm btn-primary rec-mod-btn" data-cid="${c.id}" data-delta="1" style="flex:1;">+1</button>
              <button class="btn btn-sm rec-mod-btn" data-cid="${c.id}" data-delta="5" style="flex:1;">+5</button>
            </div>
          </div>
        `;
      })
      .join('');

    grid.querySelectorAll('.rec-mod-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cid = btn.getAttribute('data-cid');
        const delta = parseInt(btn.getAttribute('data-delta'), 10);
        recyclerCounts[cid] = Math.max(0, (recyclerCounts[cid] || 0) + delta);
        renderRecyclerCalculator();
      });
    });

    const redBonusScrap = redScrap - radScrap;
    const redBonusHqm = redHqm - radHqm;
    const bonusScrap = radScrap - safeScrap;
    const bonusHqm = radHqm - safeHqm;

    summary.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(220px, 1fr)); gap:10px;">
        <div style="background:rgba(239,68,68,0.12); border:1px solid rgba(239,68,68,0.5); border-radius:6px; padding:12px;">
          <div style="font-family:var(--font-display); font-weight:700; color:#f87171; margin-bottom:6px;">
            🔴 POWER PLANT RED RECYCLER (75% Yield • Max Heavy Fuse)
          </div>
          <div style="display:flex; justify-content:space-between; font-family:var(--font-mono); font-size:13px; color:#fff; flex-wrap:wrap; gap:8px;">
            <span>⚙️ <strong>${redScrap.toLocaleString()}</strong> Scrap</span>
            <span>💎 <strong>${redHqm.toLocaleString()}</strong> HQM</span>
            <span>🔩 <strong>${redMetal.toLocaleString()}</strong> Metal</span>
            <span>🌿 <strong>${redCloth.toLocaleString()}</strong> Cloth</span>
          </div>
          <div style="margin-top:6px; font-size:11px; color:#fca5a5; font-family:var(--font-mono);">
            ⚡ Max Power Grid Bonus: +${redBonusScrap.toLocaleString()} Scrap &amp; +${redBonusHqm} HQM vs Green Radtown!
          </div>
        </div>

        <div style="background:rgba(34,197,94,0.12); border:1px solid rgba(34,197,94,0.45); border-radius:6px; padding:12px;">
          <div style="font-family:var(--font-display); font-weight:700; color:#4ade80; margin-bottom:6px;">
            ☢️ MONUMENT GREEN (60% Powered • 50% Unpowered)
          </div>
          <div style="display:flex; justify-content:space-between; font-family:var(--font-mono); font-size:13px; color:#fff; flex-wrap:wrap; gap:8px;">
            <span>⚙️ <strong>${radScrap.toLocaleString()}</strong> Scrap</span>
            <span>💎 <strong>${radHqm.toLocaleString()}</strong> HQM</span>
            <span>🔩 <strong>${radMetal.toLocaleString()}</strong> Metal</span>
            <span>🌿 <strong>${radCloth.toLocaleString()}</strong> Cloth</span>
          </div>
          <div style="margin-top:6px; font-size:11px; color:#4ade80; font-family:var(--font-mono);">
            ⚡ +${bonusScrap.toLocaleString()} Scrap &amp; +${bonusHqm} HQM vs Safe Zone (insert 1+ Heavy Fuse for full 60%).
          </div>
        </div>

        <div style="background:rgba(234,179,8,0.1); border:1px solid rgba(234,179,8,0.35); border-radius:6px; padding:12px;">
          <div style="font-family:var(--font-display); font-weight:700; color:var(--sulfur-yellow); margin-bottom:6px;">
            🛡️ SAFE ZONE YELLOW (40% Yield • Outpost/Bandit)
          </div>
          <div style="display:flex; justify-content:space-between; font-family:var(--font-mono); font-size:13px; color:#fff; flex-wrap:wrap; gap:8px;">
            <span>⚙️ <strong>${safeScrap.toLocaleString()}</strong> Scrap</span>
            <span>💎 <strong>${safeHqm.toLocaleString()}</strong> HQM</span>
            <span>🔩 <strong>${safeMetal.toLocaleString()}</strong> Metal</span>
            <span>🌿 <strong>${safeCloth.toLocaleString()}</strong> Cloth</span>
          </div>
          <div style="margin-top:6px; font-size:11px; color:var(--text-secondary);">
            Safe from PvP (unaffected by Heavy Fuses), loses ${bonusScrap.toLocaleString()} Scrap vs Green.
          </div>
        </div>
      </div>
    `;

    const goalBox = document.getElementById('recyclerWorkbenchGoalBox');
    if (goalBox) {
      const wbTiers = [
        { tier: 'T1', label: 'T1 Workbench', cost: 75 },
        { tier: 'T2', label: 'T2 Workbench', cost: 500 },
        { tier: 'T3', label: 'T3 Workbench', cost: 1250 }
      ];
      goalBox.innerHTML = `
        <div class="wb-goal-card">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:8px;">
            <span style="font-family:var(--font-display); font-weight:700; font-size:12.5px; color:#e2e8f0;">🛠️ SCRAP-TO-WORKBENCH GOAL TRACKER</span>
            <span style="font-family:var(--font-mono); font-size:11px; color:var(--text-secondary);">
              🔴 Red 75%: <strong style="color:#f87171;">${redScrap.toLocaleString()}</strong>
              • 🟢 Green 60%: <strong style="color:#4ade80;">${radScrap.toLocaleString()}</strong>
              • 🛡️ Safe 40%: <strong style="color:var(--sulfur-yellow);">${safeScrap.toLocaleString()}</strong>
            </span>
          </div>
          <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(200px, 1fr)); gap:10px;">
            ${wbTiers
              .map((t) => {
                const pctGreen = Math.min(100, Math.round((radScrap / t.cost) * 100));
                const greenDiff = t.cost - radScrap;
                const redDiff = t.cost - redScrap;
                const safeDiff = t.cost - safeScrap;
                const greenStatus =
                  greenDiff <= 0
                    ? `<span style="color:#4ade80; font-weight:700;">✅ Ready (+${Math.abs(greenDiff).toLocaleString()})</span>`
                    : `<span style="color:#fca5a5;">${greenDiff.toLocaleString()} Scrap short</span>`;
                return `
                  <div style="padding:7px 9px; border-radius:5px; background:rgba(9,14,22,0.65); border:1px solid ${greenDiff <= 0 ? 'rgba(34,197,94,0.45)' : 'var(--border-subtle)'};">
                    <div style="display:flex; justify-content:space-between; align-items:center; font-family:var(--font-mono); font-size:11.5px;">
                      <strong style="color:#fff;">${escapeHtml(t.label)} (${t.cost.toLocaleString()})</strong>
                      ${greenStatus}
                    </div>
                    <div class="wb-goal-bar-track">
                      <div class="wb-goal-bar-fill" style="width:${pctGreen}%; ${greenDiff <= 0 ? 'background:linear-gradient(90deg, #22c55e, #4ade80);' : ''}"></div>
                    </div>
                    <div style="display:flex; justify-content:space-between; font-family:var(--font-mono); font-size:10px; color:var(--text-secondary); gap:6px; flex-wrap:wrap;">
                      <span>🟢 60%: ${pctGreen}%</span>
                      <span>🔴 75%: ${redDiff <= 0 ? 'Ready' : `${redDiff.toLocaleString()} short`}</span>
                      <span>🛡️ 40%: ${safeDiff <= 0 ? 'Ready' : `${safeDiff.toLocaleString()} short`}</span>
                    </div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
    }
  }

  function renderDieselCalculator() {
    const count = Math.max(1, parseInt(document.getElementById('dieselCountInput')?.value, 10) || 10);
    const out = document.getElementById('dieselYieldResult');
    if (!out) return;

    const runtimeMin = count * 2;
    const excSulfur = count * 2000;
    const excHqm = count * 100;
    const excMetal = count * 5000;
    const excStone = count * 10000;
    const airdrops = Math.floor(count / 5);
    const rocketsEq = (excSulfur / 1400).toFixed(1);
    const c4Eq = (excSulfur / 2200).toFixed(1);
    const pumpjackLgf = count * 240;

    out.innerHTML = `
      <div class="resource-grid" style="margin-top:0;">
        <div class="resource-box highlight-sulfur">
          <div class="resource-val" style="color:var(--sulfur-yellow);">${excSulfur.toLocaleString()}</div>
          <div class="resource-label">Excavator Sulfur</div>
        </div>
        <div class="resource-box">
          <div class="resource-val" style="color:#f87171;">${rocketsEq} / ${c4Eq}</div>
          <div class="resource-label">Rockets / C4 Craftable</div>
        </div>
        <div class="resource-box">
          <div class="resource-val" style="color:#60a5fa;">${excHqm.toLocaleString()} HQM</div>
          <div class="resource-label">Or Excavator HQM</div>
        </div>
        <div class="resource-box">
          <div class="resource-val" style="color:#4ade80;">${pumpjackLgf.toLocaleString()} LGF</div>
          <div class="resource-label">Or Pumpjack Fuel</div>
        </div>
      </div>
      <div style="margin-top:10px; font-size:12px; color:var(--text-secondary); font-family:var(--font-mono);">
        ⏱️ Runtime: <strong>${runtimeMin} mins</strong> • 📦 Supply Drops Triggered: <strong>${airdrops}x</strong> • (Or ${excMetal.toLocaleString()} Metal Frags / ${excStone.toLocaleString()} Stone)
      </div>
    `;
  }

  function renderDecayCalculator() {
    const tierId = document.getElementById('decayTierSelect')?.value || 'metal';
    const hpEl = document.getElementById('decayCurrentHpInput');
    const parsedHp = parseInt(hpEl?.value, 10);
    const rawHp = Number.isFinite(parsedHp) ? parsedHp : 180;
    const grid = document.getElementById('decayGridInput')?.value.trim().toUpperCase() || 'Q14';
    const exposure = document.getElementById('decayExposureSelect')?.value === 'inside' ? 'inside' : 'outside';
    const out = document.getElementById('decayResultBox');
    if (!out) return;

    const rate = (DATA.decayRates || []).find((r) => r.id === tierId) || DATA.decayRates[0];
    const isInside = exposure === 'inside';
    const exposureScale = isInside ? 0.1 : 1;
    const exposureLabel = isInside ? 'Sheltered (0.1×)' : 'Exposed (1×)';
    const clampedHp = Math.min(rate.maxHp, Math.max(1, rawHp));
    const hpPerHour = (rate.maxHp / rate.fullDecayHours) * exposureScale;
    const hpPerSecond = hpPerHour / 3600;
    const secondsRemaining = Math.round(clampedHp / hpPerSecond);
    const hpPerHourStr = hpPerHour >= 10 ? String(Math.round(hpPerHour * 10) / 10) : hpPerHour.toFixed(1);
    const readyAt = formatEndClock(Date.now() + secondsRemaining * 1000);

    out.innerHTML = `
      <div style="background:var(--bg-card); border:1px solid var(--rust-orange); border-radius:6px; padding:12px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
        <div>
          <div style="font-family:var(--font-mono); font-size:11px; color:var(--text-secondary);">
            ${escapeHtml(rate.name)} (${clampedHp} / ${rate.maxHp} HP) • ${exposureLabel} • ${hpPerHourStr} HP/hr • at [${escapeHtml(grid)}]
          </div>
          <div style="font-family:var(--font-display); font-size:20px; font-weight:700; color:#fff;">
            💥 Crumbles in <span style="color:var(--sulfur-yellow);">${formatDuration(secondsRemaining)}</span>
            <span style="font-family:var(--font-mono); font-size:12px; color:var(--text-secondary); font-weight:500;">(Ready ${readyAt})</span>
          </div>
        </div>
        <button id="startDecayTimerBtn" class="btn btn-primary btn-sm">
          ⏱️ Start Squad Decay Timer
        </button>
      </div>
    `;

    out.querySelector('#startDecayTimerBtn')?.addEventListener('click', (e) => {
      const shelTag = isInside ? ' [Sheltered]' : '';
      startSquadTimer(`🏚️ Decaying ${rate.name} [${grid}]${shelTag}`, secondsRemaining, '#eab308');
      flashButtonFeedback(e.currentTarget);
      if (hasDiscordAlertTarget()) {
        sendDiscordAlert(
          `🏚️ Decaying Base Tracked at [${grid}]`,
          `**${rate.name}** (${clampedHp}/${rate.maxHp} HP, ${exposureLabel}) will crumble in **${formatDuration(secondsRemaining)}**!`,
          0xeab308,
          { silent: true }
        );
      }
    });
  }

  const elecDeviceCounts = {};
  (DATA.electricityDevices || []).forEach((d) => {
    elecDeviceCounts[d.id] = Number(d.defaultQty || 0);
  });

  function renderElectricityPlanner() {
    const gridEl = document.getElementById('elecDevicesGrid');
    const sumEl = document.getElementById('elecSummaryBox');
    if (!gridEl || !sumEl) return;

    const devs = DATA.electricityDevices || [];
    gridEl.innerHTML = devs
      .map((d) => {
        const qty = Number(elecDeviceCounts[d.id] || 0);
        const totalDraw = qty * d.rwm;
        return `
          <div class="target-card ${qty > 0 ? 'selected' : ''}" style="padding:10px; display:flex; flex-direction:column; gap:6px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <strong style="font-size:12.5px; color:#f8fafc;">${d.icon} ${escapeHtml(d.name)}</strong>
              <span style="font-family:var(--font-mono); font-size:10.5px; color:#fbbf24;">${d.rwm} rWm</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <span style="font-size:10.5px; color:var(--text-muted);">${escapeHtml(d.category)} • <strong>${totalDraw}</strong> rWm</span>
              <div style="display:flex; align-items:center; gap:4px;">
                <button type="button" class="btn btn-sm elec-qty-btn" data-id="${d.id}" data-delta="-1" style="padding:1px 7px;">−</button>
                <span style="min-width:20px; text-align:center; font-family:var(--font-mono); font-weight:700;">${qty}</span>
                <button type="button" class="btn btn-sm elec-qty-btn" data-id="${d.id}" data-delta="1" style="padding:1px 7px;">+</button>
              </div>
            </div>
          </div>`;
      })
      .join('');

    gridEl.querySelectorAll('.elec-qty-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const delta = parseInt(btn.getAttribute('data-delta'), 10) || 0;
        elecDeviceCounts[id] = Math.max(0, Math.min(50, Number(elecDeviceCounts[id] || 0) + delta));
        renderElectricityPlanner();
      });
    });

    const totalLoadRwm = devs.reduce((acc, d) => acc + Number(elecDeviceCounts[d.id] || 0) * d.rwm, 0);
    const batKey = document.getElementById('elecBatterySelect')?.value || 'large';
    const margin = parseFloat(document.getElementById('elecMarginSelect')?.value || '1.25') || 1.25;
    const bat = (DATA.batterySpecs && DATA.batterySpecs[batKey]) || { name: 'Large Battery', maxOutRwm: 100, capacityRwMin: 24000, chargeEfficiency: 0.8 };
    const batteriesNeeded = totalLoadRwm > 0 ? Math.ceil(totalLoadRwm / bat.maxOutRwm) : 0;
    const activeBatCount = Math.max(1, batteriesNeeded);
    const totalCapacityRwMin = activeBatCount * bat.capacityRwMin;
    const runtimeMins = totalLoadRwm > 0 ? Math.round(totalCapacityRwMin / totalLoadRwm) : 0;
    const rtHours = Math.floor(runtimeMins / 60);
    const rtRemMins = runtimeMins % 60;
    const reqChargeInput = Math.ceil((totalLoadRwm / (bat.chargeEfficiency || 0.8)) * margin);
    const windCount = reqChargeInput > 0 ? Math.ceil(reqChargeInput / 100) : 0;
    const solarCount = reqChargeInput > 0 ? Math.ceil(reqChargeInput / 15) : 0;

    sumEl.innerHTML = `
      <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(135px, 1fr)); gap:8px; margin-bottom:12px;">
        <div style="padding:10px; border-radius:6px; background:rgba(245,158,11,0.12); border:1px solid rgba(245,158,11,0.4);">
          <div style="font-size:10px; font-family:var(--font-mono); color:#fde68a;">TOTAL BASE DRAW</div>
          <div style="font-size:20px; font-weight:800; color:#fbbf24; font-family:var(--font-mono);">${totalLoadRwm} rWm</div>
        </div>
        <div style="padding:10px; border-radius:6px; background:rgba(56,189,248,0.12); border:1px solid rgba(56,189,248,0.4);">
          <div style="font-size:10px; font-family:var(--font-mono); color:#bae6fd;">MIN BATTERIES NEEDED</div>
          <div style="font-size:20px; font-weight:800; color:#38bdf8; font-family:var(--font-mono);">${batteriesNeeded}× (${batteriesNeeded * bat.maxOutRwm} cap)</div>
        </div>
        <div style="padding:10px; border-radius:6px; background:rgba(34,197,94,0.12); border:1px solid rgba(34,197,94,0.4);">
          <div style="font-size:10px; font-family:var(--font-mono); color:#bbf7d0;">BACKUP RUNTIME</div>
          <div style="font-size:20px; font-weight:800; color:#4ade80; font-family:var(--font-mono);">${totalLoadRwm > 0 ? `${rtHours}h ${rtRemMins}m` : '∞'}</div>
        </div>
      </div>
      <div style="padding:10px 12px; border-radius:6px; background:rgba(15,23,42,0.72); border:1px solid var(--border-subtle); font-size:12px; color:#cbd5e1; display:flex; flex-direction:column; gap:5px;">
        <div>🔌 <strong style="color:#f8fafc;">Required Input Power:</strong> <strong style="color:#fde047;">${reqChargeInput} rWm</strong> (accounts for 80% battery recharge loss + ${Math.round((margin - 1) * 100)}% buffer)</div>
        <div>💨 <strong style="color:#f8fafc;">Generation Options:</strong> <strong>${windCount}× Wind Turbine</strong> (~100 rWm avg each) <em>OR</em> <strong>${solarCount}× Large Solar Panels</strong> (~15 rWm avg daylight)</div>
        <div>🛡️ <strong style="color:#f8fafc;">Wiring Tip:</strong> Use Electrical Branches set to exact device totals before battery/root combiners so turbines never trickle-drain overnight.</div>
      </div>`;
  }

  let editingConveyorFilterId = '';
  let activeConveyorGroupId = 'resources';
  const customConveyorFilters = [
    { item: 'Sulfur Ore', shortname: 'sulfur.ore', min: 0, max: 0, buf: 0, isBlueprint: false },
    { item: 'Metal Ore', shortname: 'metal.ore', min: 0, max: 0, buf: 0, isBlueprint: false }
  ];

  function toggleConveyorQuickSlot(entry) {
    if (!entry || !entry.item) return;
    const matchIdx = customConveyorFilters.findIndex((f) => {
      if (entry.shortname && f.shortname) return f.shortname.toLowerCase() === entry.shortname.toLowerCase();
      return String(f.item || '').toLowerCase() === String(entry.item).toLowerCase();
    });
    if (matchIdx >= 0) {
      customConveyorFilters.splice(matchIdx, 1);
      renderConveyorModule();
      return;
    }
    if (customConveyorFilters.length >= 12) {
      showTacticalToast('Max 12 slots per Rust Conveyor (use a Category wildcard!)', 'warn');
      return;
    }
    customConveyorFilters.push({
      item: entry.item,
      shortname: entry.shortname || '',
      min: Math.max(0, Number(entry.min) || 0),
      max: Math.max(0, Number(entry.max) || 0),
      buf: Math.max(0, Number(entry.buf) || 0),
      isBlueprint: false
    });
    renderConveyorModule();
  }

  function resolveConveyorShortname(itemName, explicitShort = '') {
    if (explicitShort) return String(explicitShort);
    const catEntry = (DATA.conveyorItemsCatalog || []).find(
      (x) => x.name.toLowerCase() === String(itemName || '').toLowerCase() || x.shortname.toLowerCase() === String(itemName || '').toLowerCase()
    );
    if (catEntry) return catEntry.shortname;
    return '';
  }

  function conveyorSlotToRustJson(slot) {
    const rawItem = String(slot?.item || '').trim();
    if (!rawItem || rawItem.startsWith('(Blank')) return null;
    if (rawItem.startsWith('Category:')) {
      const catLabel = rawItem.replace(/^Category:\s*/i, '').trim();
      const catId = DATA.conveyorCategoryIds?.[catLabel];
      if (typeof catId !== 'number') return null;
      return {
        TargetCategory: catId,
        MaxAmountInOutput: Math.max(0, Number(slot.max) || 0),
        BufferAmount: Math.max(0, Number(slot.buf) || 0),
        MinAmountInInput: Math.max(0, Number(slot.min) || 0),
        IsBlueprint: Boolean(slot.isBlueprint),
        BufferTransferRemaining: 0,
        TargetItemName: null
      };
    }
    const shortname = resolveConveyorShortname(rawItem, slot.shortname) || rawItem.toLowerCase().replace(/\s+/g, '.');
    return {
      TargetCategory: null,
      MaxAmountInOutput: Math.max(0, Number(slot.max) || 0),
      BufferAmount: Math.max(0, Number(slot.buf) || 0),
      MinAmountInInput: Math.max(0, Number(slot.min) || 0),
      IsBlueprint: Boolean(slot.isBlueprint),
      BufferTransferRemaining: 0,
      TargetItemName: shortname
    };
  }

  function filtersToRustJsonString(slots, pretty = false) {
    const payload = (Array.isArray(slots) ? slots : []).map(conveyorSlotToRustJson).filter(Boolean);
    return JSON.stringify(payload, null, pretty ? 2 : 0);
  }

  function parseRustConveyorJson(rawText) {
    const arr = JSON.parse(String(rawText || '').trim());
    if (!Array.isArray(arr)) throw new Error('Expected a JSON array `[...]` from Rust Conveyor Copy.');
    const catById = {};
    Object.entries(DATA.conveyorCategoryIds || {}).forEach(([k, v]) => {
      if (catById[v] === undefined) catById[v] = k;
    });
    return arr.slice(0, 12).map((row) => {
      const min = Math.max(0, Number(row?.MinAmountInInput) || 0);
      const max = Math.max(0, Number(row?.MaxAmountInOutput) || 0);
      const buf = Math.max(0, Number(row?.BufferAmount) || 0);
      const isBlueprint = Boolean(row?.IsBlueprint);
      if (row?.TargetItemName) {
        const shortname = String(row.TargetItemName).trim();
        const catMatch = (DATA.conveyorItemsCatalog || []).find((x) => x.shortname.toLowerCase() === shortname.toLowerCase());
        return { item: catMatch ? catMatch.name : shortname, shortname, min, max, buf, isBlueprint };
      }
      if (row?.TargetCategory !== null && row?.TargetCategory !== undefined) {
        const catName = catById[Number(row.TargetCategory)] || 'Resources';
        return { item: `Category: ${catName}`, shortname: '', min, max, buf, isBlueprint };
      }
      return null;
    }).filter(Boolean);
  }

  function renderConveyorModule() {
    const myListEl = document.getElementById('conveyorMyFiltersList');
    const myBadgeEl = document.getElementById('conveyorMyCountBadge');
    const presetsEl = document.getElementById('conveyorPresetsList');
    const customEl = document.getElementById('conveyorCustomList');
    const slotsBadge = document.getElementById('conveyorSlotsBadge');
    const jsonPreviewEl = document.getElementById('conveyorJsonPreview');
    const itemSel = document.getElementById('conveyorItemSelect');
    const pickerEl = document.getElementById('conveyorQuickPicker');

    if (pickerEl && Array.isArray(DATA.conveyorCategoryGroups) && Array.isArray(DATA.conveyorItemsCatalog)) {
      const groups = DATA.conveyorCategoryGroups;
      const matchesGroup = (it, g) => {
        if (g.filterNew) return Boolean(it.isNew);
        if (g.filterTier) return Number(it.tier) === Number(g.filterTier);
        return it.group === g.id;
      };
      if (!groups.some((g) => g.id === activeConveyorGroupId)) activeConveyorGroupId = groups[0]?.id || 'resources';
      const activeGroup = groups.find((g) => g.id === activeConveyorGroupId) || groups[0];
      const itemQuery = (document.getElementById('conveyorItemQuickSearch')?.value || '').trim().toLowerCase();
      const groupItems = itemQuery
        ? DATA.conveyorItemsCatalog.filter(
            (it) =>
              it.name.toLowerCase().includes(itemQuery) ||
              it.shortname.toLowerCase().includes(itemQuery) ||
              it.cat.toLowerCase().includes(itemQuery)
          )
        : DATA.conveyorItemsCatalog.filter((it) => matchesGroup(it, activeGroup));
      const hasWholeCat = activeGroup.categoryFilter
        ? customConveyorFilters.some((f) => String(f.item || '').toLowerCase() === activeGroup.categoryFilter.toLowerCase())
        : false;
      const tierArmorItems = activeGroup.filterTier
        ? groupItems.filter((it) => it.group === 'attire')
        : [];
      const tierBadgeStyle = (t) =>
        t === 1
          ? 'background:rgba(34,197,94,0.2); color:#86efac;'
          : t === 2
            ? 'background:rgba(59,130,246,0.22); color:#93c5fd;'
            : 'background:rgba(239,68,68,0.22); color:#fca5a5;';

      pickerEl.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:7px;">
          <span style="font-size:10.5px; font-family:var(--font-mono); font-weight:700; color:#bae6fd;">⚡ 1-CLICK CATEGORY GROUPS &amp; ITEM ICONS</span>
          <span style="font-size:10px; color:var(--text-muted);">Click any tab → click icon, Tier Armor Pack, or whole category</span>
        </div>
        <div class="conv-cat-tabs">
          ${groups
            .map((g) => {
              const cnt = DATA.conveyorItemsCatalog.filter((it) => matchesGroup(it, g)).length;
              const isAct = g.id === activeGroup.id;
              const wholeOn = g.categoryFilter && customConveyorFilters.some((f) => String(f.item || '').toLowerCase() === g.categoryFilter.toLowerCase());
              return `<button type="button" class="conv-cat-tab ${isAct ? 'active' : ''} ${wholeOn ? 'has-whole-cat' : ''}" data-gid="${escapeHtml(g.id)}"><span>${g.icon}</span><span>${escapeHtml(g.label)}</span><span style="opacity:0.65; font-size:9.5px;">(${cnt})</span></button>`;
            })
            .join('')}
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:7px;">
          ${itemQuery
            ? `<span style="font-size:10.5px; color:#7dd3fc;">🔍 Search results across ALL groups for "<strong>${escapeHtml(itemQuery)}</strong>" — click any icon to add/remove:</span>`
            : activeGroup.categoryFilter
              ? `<button type="button" class="btn btn-sm conv-whole-cat-btn ${hasWholeCat ? 'btn-primary' : 'btn-sulfur'}" data-cat-filter="${escapeHtml(activeGroup.categoryFilter)}" style="font-size:11px; padding:3px 9px;">${hasWholeCat ? `✓ Whole "${escapeHtml(activeGroup.label)}" Category Active (Click to Remove)` : `+ ${activeGroup.icon} Add Whole "${escapeHtml(activeGroup.label)}" Category (All Items • 1 Slot)`}</button>`
              : activeGroup.filterTier
                ? `<button type="button" class="btn btn-sm btn-sulfur conv-tier-armor-btn" data-tier="${activeGroup.filterTier}" style="font-size:11px; padding:3px 9px;">+ ${activeGroup.icon} Add All T${activeGroup.filterTier} Clothes &amp; Armor (${Math.min(12, tierArmorItems.length)} items)</button>`
                : activeGroup.filterNew
                  ? `<span style="font-size:10.5px; color:#86efac;">🆕 Latest Update Gear &amp; Items (Uzi, Kevlar/Ballistic, Milk/Cream, Pies, Heavy Fuse, BP Tiers):</span>`
                  : `<span style="font-size:10.5px; color:#fca5a5;">💣 Pick specific raid/boom items below (no single Rust wildcard covers just boom):</span>`}
          <span style="font-size:10px; font-family:var(--font-mono); color:var(--text-muted);">${groupItems.length} quick items</span>
        </div>
        <div class="conv-item-grid">
          ${groupItems
            .map((it) => {
              const inFilter = customConveyorFilters.some((f) =>
                f.shortname ? f.shortname.toLowerCase() === it.shortname.toLowerCase() : String(f.item || '').toLowerCase() === it.name.toLowerCase()
              );
              const tPill = it.tier
                ? `<span style="font-family:var(--font-mono); font-size:9px; font-weight:800; padding:0 3px; border-radius:3px; ${tierBadgeStyle(it.tier)}">T${it.tier}</span>`
                : '';
              return `
                <button type="button" class="conv-item-chip ${inFilter ? 'in-filter' : ''}" data-item-name="${escapeHtml(it.name)}" title="${inFilter ? 'Click to remove from filter' : `Click to add ${it.name}${it.defaultMax > 0 ? ` (Max:${it.defaultMax})` : ''}`}">
                  ${rustItemIconHtml(it.shortname, it.name, 22)}
                  <span class="conv-item-chip-name">${inFilter ? '✓ ' : ''}${escapeHtml(it.name)}</span>
                  ${tPill}
                  ${it.defaultMax > 0 ? `<span class="conv-item-chip-cap">:${it.defaultMax}</span>` : ''}
                </button>`;
            })
            .join('')}
        </div>`;

      pickerEl.querySelectorAll('.conv-tier-armor-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tierNum = parseInt(btn.getAttribute('data-tier'), 10);
          const armors = DATA.conveyorItemsCatalog.filter((it) => Number(it.tier) === tierNum && it.group === 'attire');
          armors.forEach((it) => {
            if (customConveyorFilters.length >= 12) return;
            const exists = customConveyorFilters.some((f) => f.shortname?.toLowerCase() === it.shortname.toLowerCase());
            if (!exists) {
              customConveyorFilters.push({
                item: it.name,
                shortname: it.shortname,
                min: it.defaultMin || 0,
                max: it.defaultMax || 0,
                buf: it.defaultBuf || 0,
                isBlueprint: false
              });
            }
          });
          renderConveyorModule();
        });
      });

      pickerEl.querySelectorAll('.conv-cat-tab').forEach((btn) => {
        btn.addEventListener('click', () => {
          activeConveyorGroupId = btn.getAttribute('data-gid') || 'resources';
          renderConveyorModule();
        });
      });

      pickerEl.querySelectorAll('.conv-whole-cat-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const catFilter = btn.getAttribute('data-cat-filter');
          if (catFilter) toggleConveyorQuickSlot({ item: catFilter, shortname: '', min: 0, max: 0, buf: 0 });
        });
      });

      pickerEl.querySelectorAll('.conv-item-chip').forEach((btn) => {
        btn.addEventListener('click', () => {
          const name = btn.getAttribute('data-item-name');
          const entry = (DATA.conveyorItemsCatalog || []).find((x) => x.name === name);
          if (!entry) return;
          toggleConveyorQuickSlot({
            item: entry.name,
            shortname: entry.shortname,
            min: entry.defaultMin || 0,
            max: entry.defaultMax || 0,
            buf: entry.defaultBuf || 0
          });
        });
      });
    }

    if (itemSel && itemSel.options.length === 0 && Array.isArray(DATA.conveyorItemsCatalog)) {
      itemSel.innerHTML =
        `<option value="Category: Weapon">📁 Category: Weapons (All)</option>` +
        `<option value="Category: Ammunition">📁 Category: Ammunition (All)</option>` +
        `<option value="Category: Component">📁 Category: Components (All)</option>` +
        `<option value="Category: Resources">📁 Category: Resources (All)</option>` +
        `<option value="Category: Medical">📁 Category: Medical (All)</option>` +
        `<option value="Category: Attire">📁 Category: Attire / Armor (All)</option>` +
        `<option value="Category: Tool">📁 Category: Tools (All)</option>` +
        `<option value="Category: Electrical">📁 Category: Electrical (All)</option>` +
        `<option value="Category: Construction">📁 Category: Construction (All)</option>` +
        `<option value="Category: Food">📁 Category: Food / Teas (All)</option>` +
        `<option value="Category: Traps">📁 Category: Traps / Turrets (All)</option>` +
        `<option value="Category: Misc">📁 Category: Misc (All)</option>` +
        DATA.conveyorItemsCatalog
          .map((it) => `<option value="${escapeHtml(it.name)}">${escapeHtml(it.name)} (${escapeHtml(it.cat)})</option>`)
          .join('');
    }

    // 1. My Saved Squad Filters (rustconveyorfilters.com/my-filters style)
    const savedList = Array.isArray(appState.conveyorFilters) ? appState.conveyorFilters : [];
    if (myBadgeEl) myBadgeEl.textContent = `${savedList.length} saved`;
    if (myListEl) {
      myListEl.innerHTML = savedList.length
        ? savedList
            .map((cf) => {
              const tags = (cf.filters || [])
                .slice(0, 6)
                .map((f) => {
                  const sn = resolveConveyorShortname(f.item, f.shortname);
                  const cap = f.max > 0 ? `:${f.max}` : '';
                  return `<span style="display:inline-flex; align-items:center; gap:3px; font-family:var(--font-mono); font-size:10px; padding:1px 6px; border-radius:4px; background:rgba(30,41,59,0.9); border:1px solid rgba(148,163,184,0.28); color:#e2e8f0;">${sn ? rustItemIconHtml(sn, f.item, 13) : ''}${escapeHtml(f.item)}${cap ? `<strong style="color:#38bdf8;">${cap}</strong>` : ''}</span>`;
                })
                .join('');
              return `
                <div style="padding:8px 10px; border-radius:6px; background:rgba(15,23,42,0.78); border:1px solid ${String(editingConveyorFilterId) === String(cf.id) ? '#f59e0b' : 'var(--border-subtle)'};">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:5px;">
                    <div>
                      <strong style="font-size:12.5px; color:#f8fafc;">🎛️ ${escapeHtml(cf.name)}</strong>
                      <span style="font-size:10px; font-family:var(--font-mono); color:#94a3b8; margin-left:6px;">${(cf.filters || []).length}/12 • ${cf.mode === 'all' ? 'AND' : 'OR'}</span>
                    </div>
                    <div style="display:flex; gap:4px;">
                      <button type="button" class="btn btn-sm btn-primary conv-my-copy-btn" data-cid="${escapeHtml(cf.id)}" style="padding:2px 7px; font-size:10.5px;">📋 Copy JSON</button>
                      <button type="button" class="btn btn-sm conv-my-edit-btn" data-cid="${escapeHtml(cf.id)}" style="padding:2px 7px; font-size:10.5px;">✏️ Edit</button>
                      <button type="button" class="btn btn-sm conv-my-del-btn" data-cid="${escapeHtml(cf.id)}" style="padding:2px 6px; font-size:10.5px;">✕</button>
                    </div>
                  </div>
                  <div style="display:flex; gap:4px; flex-wrap:wrap;">${tags}${(cf.filters || []).length > 6 ? `<span style="font-size:10px; color:#94a3b8;">+${cf.filters.length - 6} more</span>` : ''}</div>
                </div>`;
            })
            .join('')
        : `<div style="padding:12px; text-align:center; color:var(--text-muted); border:1px dashed var(--border-subtle); border-radius:6px; font-size:11.5px;">No saved squad filters yet — build one on the right or load a preset below and click <strong>💾 Save to My Filters</strong>.</div>`;

      myListEl.querySelectorAll('.conv-my-copy-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const cid = btn.getAttribute('data-cid');
          const cf = (appState.conveyorFilters || []).find((x) => String(x.id) === String(cid));
          if (!cf) return;
          try {
            await navigator.clipboard?.writeText(filtersToRustJsonString(cf.filters));
          } catch (_) {}
          flashButtonFeedback(btn, '✓ Copied!');
        });
      });
      myListEl.querySelectorAll('.conv-my-edit-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.getAttribute('data-cid');
          const cf = (appState.conveyorFilters || []).find((x) => String(x.id) === String(cid));
          if (!cf) return;
          editingConveyorFilterId = String(cf.id);
          customConveyorFilters.length = 0;
          (cf.filters || []).slice(0, 12).forEach((f) => customConveyorFilters.push({ ...f }));
          const nameInp = document.getElementById('conveyorFilterNameInput');
          if (nameInp) nameInp.value = cf.name || '';
          const modeSel = document.getElementById('conveyorModeSelect');
          if (modeSel) modeSel.value = cf.mode === 'all' ? 'all' : 'any';
          renderConveyorModule();
        });
      });
      myListEl.querySelectorAll('.conv-my-del-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const cid = btn.getAttribute('data-cid');
          appState.conveyorFilters = (appState.conveyorFilters || []).filter((x) => String(x.id) !== String(cid));
          if (String(editingConveyorFilterId) === String(cid)) editingConveyorFilterId = '';
          syncStateToServer();
          renderConveyorModule();
        });
      });
    }

    // 2. Community & Meta Presets (each individual Conveyor pipe has 1-click Copy JSON + Load)
    if (presetsEl) {
      const q = (document.getElementById('conveyorPresetSearch')?.value || '').trim().toLowerCase();
      const filtered = (DATA.conveyorPresets || []).filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.summary.toLowerCase().includes(q) ||
          (p.conveyors || []).some((c) => c.filters.some((f) => f.item.toLowerCase().includes(q)))
        );
      });
      presetsEl.innerHTML = filtered
        .map(
          (p) => `
          <div style="padding:10px 12px; border-radius:6px; background:rgba(15,23,42,0.72); border:1px solid var(--border-subtle);">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:8px; flex-wrap:wrap; margin-bottom:4px;">
              <div>
                <strong style="font-size:13px; color:#f8fafc;">${escapeHtml(p.name)}</strong>
                <div style="font-size:11px; color:var(--text-secondary); margin-top:2px;">${escapeHtml(p.summary)}</div>
              </div>
              <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
                <span style="font-size:10px; font-family:var(--font-mono); padding:2px 6px; border-radius:4px; background:rgba(56,189,248,0.15); color:#7dd3fc;">${p.conveyorsCount} Conv • ${p.powerRwm} rWm</span>
                ${(p.conveyors || []).length > 1 ? `<button type="button" class="btn btn-sm btn-sulfur conv-preset-saveall-btn" data-pid="${escapeHtml(p.id)}" style="padding:1px 7px; font-size:10px;">💾 Save All ${(p.conveyors || []).length} Pipes</button>` : ''}
              </div>
            </div>
            <div style="display:flex; flex-direction:column; gap:5px; margin-top:6px;">
              ${(p.conveyors || [])
                .map(
                  (c, cIdx) => `
                  <div style="padding:6px 8px; border-radius:4px; background:rgba(9,14,22,0.68); font-size:11px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; margin-bottom:3px;">
                      <div style="font-weight:700; color:#fde68a;">${escapeHtml(c.label)} <span style="color:#94a3b8; font-weight:400;">(${escapeHtml(p.mode)})</span></div>
                      <div style="display:flex; gap:4px;">
                        <button type="button" class="btn btn-sm conv-pipe-copy-btn" data-pid="${escapeHtml(p.id)}" data-cidx="${cIdx}" style="padding:1px 6px; font-size:10px; border-color:#38bdf8; color:#bae6fd;">📋 Copy JSON</button>
                        <button type="button" class="btn btn-sm conv-pipe-load-btn" data-pid="${escapeHtml(p.id)}" data-cidx="${cIdx}" style="padding:1px 6px; font-size:10px; border-color:#22c55e; color:#86efac;">✏️ Edit</button>
                      </div>
                    </div>
                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                      ${c.filters
                        .map((f) => {
                          const caps = [f.min > 0 ? `Min:${f.min}` : '', f.max > 0 ? `Max:${f.max}` : '', f.buf > 0 ? `Buf:${f.buf}` : ''].filter(Boolean).join(' ');
                          return `<span style="font-family:var(--font-mono); font-size:10px; padding:1px 6px; border-radius:4px; background:rgba(30,41,59,0.9); border:1px solid rgba(148,163,184,0.28); color:#e2e8f0;">${escapeHtml(f.item)}${caps ? ` <strong style="color:#38bdf8;">[${caps}]</strong>` : ''}</span>`;
                        })
                        .join('')}
                    </div>
                  </div>`
                )
                .join('')}
            </div>
            ${p.proTips?.length ? `<div style="margin-top:6px; font-size:11px; color:#a7f3d0;">💡 ${p.proTips.map((t) => escapeHtml(t)).join(' • ')}</div>` : ''}
          </div>`
        )
        .join('');

      presetsEl.querySelectorAll('.conv-preset-saveall-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pid = btn.getAttribute('data-pid');
          const preset = (DATA.conveyorPresets || []).find((x) => x.id === pid);
          if (!preset || !Array.isArray(preset.conveyors)) return;
          const mode = /All/i.test(preset.mode || '') ? 'all' : 'any';
          const list = Array.isArray(appState.conveyorFilters) ? [...appState.conveyorFilters] : [];
          preset.conveyors.forEach((conv, idx) => {
            const filters = (conv.filters || []).slice(0, 12).map((f) => ({
              ...f,
              shortname: resolveConveyorShortname(f.item, f.shortname),
              isBlueprint: Boolean(f.isBlueprint)
            }));
            list.unshift({
              id: `cf-${Date.now()}-${idx}`,
              name: `${preset.name.replace(/^[^\w]+/, '').slice(0, 22)} — Pipe ${idx + 1}`,
              mode,
              filters,
              updatedAt: Date.now()
            });
          });
          appState.conveyorFilters = list.slice(0, 30);
          syncStateToServer();
          renderConveyorModule();
          showTacticalToast(`Saved all ${preset.conveyors.length} pipes from ${preset.name}!`, 'ok');
        });
      });

      presetsEl.querySelectorAll('.conv-pipe-copy-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const pid = btn.getAttribute('data-pid');
          const cIdx = parseInt(btn.getAttribute('data-cidx'), 10) || 0;
          const preset = (DATA.conveyorPresets || []).find((x) => x.id === pid);
          const filters = preset?.conveyors?.[cIdx]?.filters;
          if (!filters) return;
          try {
            await navigator.clipboard?.writeText(filtersToRustJsonString(filters));
          } catch (_) {}
          flashButtonFeedback(btn, '✓ Copied!');
        });
      });

      presetsEl.querySelectorAll('.conv-pipe-load-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const pid = btn.getAttribute('data-pid');
          const cIdx = parseInt(btn.getAttribute('data-cidx'), 10) || 0;
          const preset = (DATA.conveyorPresets || []).find((x) => x.id === pid);
          const conv = preset?.conveyors?.[cIdx];
          if (!conv?.filters) return;
          editingConveyorFilterId = '';
          customConveyorFilters.length = 0;
          conv.filters.slice(0, 12).forEach((f) =>
            customConveyorFilters.push({ ...f, shortname: resolveConveyorShortname(f.item, f.shortname), isBlueprint: Boolean(f.isBlueprint) })
          );
          const nameInp = document.getElementById('conveyorFilterNameInput');
          if (nameInp) nameInp.value = conv.label || preset.name;
          const modeSel = document.getElementById('conveyorModeSelect');
          if (modeSel) modeSel.value = /All/i.test(preset.mode || '') ? 'all' : 'any';
          renderConveyorModule();
        });
      });
    }

    // 3. Visual Slot Editor + Inline Min/Max/Buf/BP Controls + Live JSON Preview
    if (slotsBadge) {
      slotsBadge.textContent = `${customConveyorFilters.length} / 12 Slots • 1 rWm`;
      slotsBadge.style.color = customConveyorFilters.length >= 12 ? '#fca5a5' : '#7dd3fc';
    }
    if (customEl) {
      customEl.innerHTML = customConveyorFilters.length
        ? customConveyorFilters
            .map((f, idx) => {
              const sn = resolveConveyorShortname(f.item, f.shortname);
              return `
                <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; padding:6px 8px; border-radius:5px; background:rgba(15,23,42,0.72); border:1px solid var(--border-subtle); font-size:11.5px;">
                  <div style="display:flex; align-items:center; gap:5px; min-width:120px; flex:1;">
                    ${sn ? rustItemIconHtml(sn, f.item, 16) : ''}
                    <strong style="color:#f8fafc;">${escapeHtml(f.item)}</strong>
                  </div>
                  <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap; font-size:10px; font-family:var(--font-mono); color:#94a3b8;">
                    <label>Min:<input type="number" min="0" class="input conv-slot-edit" data-idx="${idx}" data-field="min" value="${Number(f.min || 0)}" style="width:52px; padding:2px 4px; font-size:10.5px; margin-left:2px;" /></label>
                    <label>Max:<input type="number" min="0" class="input conv-slot-edit" data-idx="${idx}" data-field="max" value="${Number(f.max || 0)}" style="width:58px; padding:2px 4px; font-size:10.5px; margin-left:2px;" /></label>
                    <label>Buf:<input type="number" min="0" class="input conv-slot-edit" data-idx="${idx}" data-field="buf" value="${Number(f.buf || 0)}" style="width:50px; padding:2px 4px; font-size:10.5px; margin-left:2px;" /></label>
                    <label title="Target Blueprint instead of crafted item"><input type="checkbox" class="conv-slot-bp" data-idx="${idx}" ${f.isBlueprint ? 'checked' : ''} /> BP</label>
                    <button type="button" class="btn btn-sm conv-del-slot-btn" data-idx="${idx}" style="padding:1px 6px;">✕</button>
                  </div>
                </div>`;
            })
            .join('')
        : `<div style="padding:12px; text-align:center; color:var(--text-muted); border:1px dashed var(--border-subtle); border-radius:6px; font-size:11.5px;">No filter slots added. Add items above, import Rust JSON, or click <strong>✏️ Edit</strong> on a preset.</div>`;

      customEl.querySelectorAll('.conv-slot-edit').forEach((inp) => {
        inp.addEventListener('change', () => {
          const idx = parseInt(inp.getAttribute('data-idx'), 10);
          const field = inp.getAttribute('data-field');
          if (idx >= 0 && customConveyorFilters[idx] && field) {
            customConveyorFilters[idx][field] = Math.max(0, parseInt(inp.value, 10) || 0);
            renderConveyorModule();
          }
        });
      });
      customEl.querySelectorAll('.conv-slot-bp').forEach((cb) => {
        cb.addEventListener('change', () => {
          const idx = parseInt(cb.getAttribute('data-idx'), 10);
          if (idx >= 0 && customConveyorFilters[idx]) {
            customConveyorFilters[idx].isBlueprint = cb.checked;
            renderConveyorModule();
          }
        });
      });
      customEl.querySelectorAll('.conv-del-slot-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-idx'), 10);
          if (idx >= 0) {
            customConveyorFilters.splice(idx, 1);
            renderConveyorModule();
          }
        });
      });
    }

    if (jsonPreviewEl) {
      jsonPreviewEl.textContent = filtersToRustJsonString(customConveyorFilters, true);
    }
  }

  const FALLBACK_UPKEEP_CONFIG = {
    brackets: [
      { maxBlocks: 15, minBlocks: 1, rate: 0.10, label: '1–15 blocks', pctLabel: '10%' },
      { maxBlocks: 50, minBlocks: 16, rate: 0.15, label: '16–50 blocks', pctLabel: '15%' },
      { maxBlocks: 125, minBlocks: 51, rate: 0.20, label: '51–125 blocks', pctLabel: '20%' },
      { maxBlocks: Infinity, minBlocks: 126, rate: 0.333, label: '126+ blocks', pctLabel: '33.3%' }
    ],
    tierMeta: {
      wood: { label: 'Wood', color: '#d97706' },
      stone: { label: 'Stone', color: '#94a3b8' },
      metal: { label: 'Metal', color: '#38bdf8' },
      armored: { label: 'HQM', color: '#a855f7' }
    },
    blocks: [
      { id: 'foundation', name: 'Foundation (Sq / Tri)', icon: '🧱', countsAsBlock: true, defaultTier: 'stone', tiers: ['wood', 'stone', 'metal', 'armored'], costs: { wood: { wood: 200 }, stone: { stone: 300 }, metal: { metal: 200 }, armored: { hqm: 25 } } },
      { id: 'wall', name: 'Wall / Doorframe', icon: '🪨', countsAsBlock: true, defaultTier: 'stone', tiers: ['wood', 'stone', 'metal', 'armored'], costs: { wood: { wood: 200 }, stone: { stone: 300 }, metal: { metal: 200 }, armored: { hqm: 25 } } },
      { id: 'floor_roof', name: 'Floor / Roof', icon: '📐', countsAsBlock: true, defaultTier: 'stone', tiers: ['wood', 'stone', 'metal', 'armored'], costs: { wood: { wood: 100 }, stone: { stone: 150 }, metal: { metal: 100 }, armored: { hqm: 13 } } },
      { id: 'door_single', name: 'Single Door', icon: '🚪', countsAsBlock: false, defaultTier: 'metal', tiers: ['wood', 'metal', 'armored'], costs: { wood: { wood: 300 }, metal: { metal: 150 }, armored: { hqm: 20, gears: 5 } } },
      { id: 'door_double', name: 'Double Door', icon: '⛩️', countsAsBlock: false, defaultTier: 'metal', tiers: ['wood', 'metal', 'armored'], costs: { wood: { wood: 350 }, metal: { metal: 200 }, armored: { hqm: 25, gears: 5 } } },
      { id: 'garage_door', name: 'Garage Door', icon: '🚧', countsAsBlock: false, defaultTier: 'metal', tiers: ['metal'], costs: { metal: { metal: 300, gears: 2 } } },
      { id: 'armored_door', name: 'Armored Door', icon: '🔐', countsAsBlock: false, defaultTier: 'armored', tiers: ['armored'], costs: { armored: { hqm: 20, gears: 5 } } },
      { id: 'high_ext_wall', name: 'High External Wall', icon: '🏰', countsAsBlock: false, defaultTier: 'stone', tiers: ['wood', 'stone'], costs: { wood: { wood: 1500 }, stone: { stone: 1500 } } }
    ],
    presets: {
      starter_2x1: { label: 'Starter 2×1 + Airlock', blocks: { foundation: { qty: 3, tier: 'stone' }, wall: { qty: 8, tier: 'stone' }, floor_roof: { qty: 3, tier: 'stone' }, door_single: { qty: 2, tier: 'metal' }, door_double: { qty: 1, tier: 'metal' } } },
      honeycomb_2x2: { label: 'Honeycomb 2×2', blocks: { foundation: { qty: 10, tier: 'stone' }, wall: { qty: 24, tier: 'stone' }, floor_roof: { qty: 10, tier: 'metal' }, door_single: { qty: 2, tier: 'metal' }, garage_door: { qty: 5, tier: 'metal' } } },
      roof_bunker: { label: 'Solo/Duo Roof Bunker', blocks: { foundation: { qty: 9, tier: 'armored' }, wall: { qty: 20, tier: 'metal' }, floor_roof: { qty: 12, tier: 'armored' }, door_single: { qty: 2, tier: 'metal' }, garage_door: { qty: 4, tier: 'metal' }, armored_door: { qty: 1, tier: 'armored' } } },
      clan_3x3: { label: 'Clan 3×3 Core + Compound', blocks: { foundation: { qty: 24, tier: 'metal' }, wall: { qty: 64, tier: 'metal' }, floor_roof: { qty: 42, tier: 'metal' }, door_single: { qty: 4, tier: 'metal' }, door_double: { qty: 2, tier: 'armored' }, garage_door: { qty: 12, tier: 'metal' }, armored_door: { qty: 4, tier: 'armored' }, high_ext_wall: { qty: 18, tier: 'stone' } } }
    }
  };

  function getUpkeepConfig() {
    const cfg = DATA.upkeepConfig;
    if (cfg && Array.isArray(cfg.blocks) && cfg.blocks.length > 0) return cfg;
    return FALLBACK_UPKEEP_CONFIG;
  }

  const upkeepPieceState = {};
  (function initDefaultUpkeepState() {
    const cfg = getUpkeepConfig();
    const starter = cfg.presets?.starter_2x1?.blocks || FALLBACK_UPKEEP_CONFIG.presets.starter_2x1.blocks;
    cfg.blocks.forEach((b) => {
      const def = starter[b.id];
      upkeepPieceState[b.id] = {
        qty: def ? Math.max(0, Number(def.qty) || 0) : 0,
        tier: def && (b.tiers || []).includes(def.tier) ? def.tier : (b.defaultTier || (b.tiers && b.tiers[0]) || 'stone')
      };
    });
  })();

  function computeBaseUpkeepSummary() {
    const cfg = getUpkeepConfig();
    const buildCost = { wood: 0, stone: 0, metal: 0, hqm: 0, gears: 0 };
    const upkeepCostBase = { wood: 0, stone: 0, metal: 0, hqm: 0 };
    let structuralBlocks = 0;
    let totalPieces = 0;

    (cfg.blocks || []).forEach((b) => {
      const st = upkeepPieceState[b.id] || { qty: 0, tier: b.defaultTier || 'stone' };
      const qty = Math.max(0, Math.floor(Number(st.qty) || 0));
      if (qty <= 0) return;
      totalPieces += qty;
      if (b.countsAsBlock) structuralBlocks += qty;
      const tier = (b.tiers || []).includes(st.tier) ? st.tier : (b.defaultTier || (b.tiers && b.tiers[0]) || 'stone');
      const unitCost = (b.costs && b.costs[tier]) || {};
      buildCost.wood += (Number(unitCost.wood) || 0) * qty;
      buildCost.stone += (Number(unitCost.stone) || 0) * qty;
      buildCost.metal += (Number(unitCost.metal) || 0) * qty;
      buildCost.hqm += (Number(unitCost.hqm) || 0) * qty;
      buildCost.gears += (Number(unitCost.gears) || 0) * qty;
      upkeepCostBase.wood += (Number(unitCost.wood) || 0) * qty;
      upkeepCostBase.stone += (Number(unitCost.stone) || 0) * qty;
      upkeepCostBase.metal += (Number(unitCost.metal) || 0) * qty;
      upkeepCostBase.hqm += (Number(unitCost.hqm) || 0) * qty;
    });

    const b1 = Math.min(structuralBlocks, 15);
    const b2 = Math.max(0, Math.min(structuralBlocks, 50) - 15);
    const b3 = Math.max(0, Math.min(structuralBlocks, 125) - 50);
    const b4 = Math.max(0, structuralBlocks - 125);
    const bracketBreakdown = [
      { label: '1–15 (10%)', blocks: b1, rate: 0.10, active: structuralBlocks > 0 && structuralBlocks <= 15, reached: b1 > 0 },
      { label: '16–50 (15%)', blocks: b2, rate: 0.15, active: structuralBlocks >= 16 && structuralBlocks <= 50, reached: b2 > 0 },
      { label: '51–125 (20%)', blocks: b3, rate: 0.20, active: structuralBlocks >= 51 && structuralBlocks <= 125, reached: b3 > 0 },
      { label: '126+ (33.3%)', blocks: b4, rate: 0.333, active: structuralBlocks >= 126, reached: b4 > 0 }
    ];

    const hasUpkeepRes = upkeepCostBase.wood + upkeepCostBase.stone + upkeepCostBase.metal + upkeepCostBase.hqm > 0;
    const effectiveRate = structuralBlocks > 0
      ? (b1 * 0.10 + b2 * 0.15 + b3 * 0.20 + b4 * 0.333) / structuralBlocks
      : (hasUpkeepRes ? 0.10 : 0);

    const upkeep24h = {
      wood: upkeepCostBase.wood > 0 ? Math.ceil(upkeepCostBase.wood * effectiveRate) : 0,
      stone: upkeepCostBase.stone > 0 ? Math.ceil(upkeepCostBase.stone * effectiveRate) : 0,
      metal: upkeepCostBase.metal > 0 ? Math.ceil(upkeepCostBase.metal * effectiveRate) : 0,
      hqm: upkeepCostBase.hqm > 0 ? Math.ceil(upkeepCostBase.hqm * effectiveRate) : 0
    };
    const buffer48h = {
      wood: upkeep24h.wood * 2,
      stone: upkeep24h.stone * 2,
      metal: upkeep24h.metal * 2,
      hqm: upkeep24h.hqm * 2
    };

    return {
      structuralBlocks,
      totalPieces,
      effectiveRate,
      bracketBreakdown,
      buildCost,
      upkeep24h,
      buffer48h
    };
  }

  function renderUpkeepCalculator() {
    const gridEl = document.getElementById('upkeepBlocksGrid');
    const sumEl = document.getElementById('upkeepSummaryBox');
    if (!gridEl || !sumEl) return;

    const cfg = getUpkeepConfig();
    const tierMeta = cfg.tierMeta || FALLBACK_UPKEEP_CONFIG.tierMeta;
    const formatUnitCost = (costObj) => {
      const parts = [];
      if (costObj.wood) parts.push(`${costObj.wood} Wood`);
      if (costObj.stone) parts.push(`${costObj.stone} Stone`);
      if (costObj.metal) parts.push(`${costObj.metal} Metal`);
      if (costObj.hqm) parts.push(`${costObj.hqm} HQM`);
      if (costObj.gears) parts.push(`${costObj.gears} Gears`);
      return parts.join(' + ') || '0';
    };

    gridEl.innerHTML = (cfg.blocks || [])
      .map((b) => {
        if (!upkeepPieceState[b.id]) {
          upkeepPieceState[b.id] = { qty: 0, tier: b.defaultTier || (b.tiers && b.tiers[0]) || 'stone' };
        }
        const st = upkeepPieceState[b.id];
        const qty = Math.max(0, Math.floor(Number(st.qty) || 0));
        const tiers = Array.isArray(b.tiers) && b.tiers.length ? b.tiers : ['stone'];
        const activeTier = tiers.includes(st.tier) ? st.tier : tiers[0];
        st.tier = activeTier;
        const unitCost = (b.costs && b.costs[activeTier]) || {};
        const tierPillsHtml = tiers.length > 1
          ? `<div style="display:flex; gap:4px; flex-wrap:wrap;">
              ${tiers.map((t) => {
                const tm = tierMeta[t] || { label: t, color: '#94a3b8' };
                const isAct = t === activeTier;
                return `<button type="button" class="filter-pill upkeep-tier-btn ${isAct ? 'active' : ''}" data-piece="${escapeHtml(b.id)}" data-tier="${escapeHtml(t)}" style="padding:1px 6px; font-size:10px; ${isAct ? `border-color:${safeCssColor(tm.color)}; color:#fff;` : ''}">${escapeHtml(tm.label)}</button>`;
              }).join('')}
            </div>`
          : `<span class="target-tier-tag" style="font-size:10px; border-color:${safeCssColor((tierMeta[activeTier] || {}).color)};">${escapeHtml((tierMeta[activeTier] || {}).label || activeTier)}</span>`;

        return `
          <div class="upkeep-block-card ${qty > 0 ? 'has-qty' : ''}">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <strong style="font-size:12.5px; color:#f8fafc;">${escapeHtml(b.icon || '🧱')} ${escapeHtml(b.name)}</strong>
              <span style="font-family:var(--font-mono); font-size:10px; color:var(--text-muted);">${b.countsAsBlock ? 'Block' : 'Deploy'}</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
              ${tierPillsHtml}
              <span style="font-family:var(--font-mono); font-size:10px; color:#cbd5e1;">${escapeHtml(formatUnitCost(unitCost))}/ea</span>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; margin-top:auto;">
              <span style="font-family:var(--font-mono); font-size:12px; font-weight:800; color:${qty > 0 ? 'var(--sulfur-yellow)' : 'var(--text-muted)'};">Qty: ${qty}</span>
              <div style="display:flex; align-items:center; gap:4px;">
                <button type="button" class="btn btn-sm upkeep-qty-btn" data-piece="${escapeHtml(b.id)}" data-delta="-1" style="padding:2px 7px;">−1</button>
                <button type="button" class="btn btn-sm upkeep-qty-btn" data-piece="${escapeHtml(b.id)}" data-delta="1" style="padding:2px 7px;">+1</button>
                <button type="button" class="btn btn-sm upkeep-qty-btn" data-piece="${escapeHtml(b.id)}" data-delta="5" style="padding:2px 7px;">+5</button>
              </div>
            </div>
          </div>`;
      })
      .join('');

    gridEl.querySelectorAll('.upkeep-tier-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-piece');
        const tier = btn.getAttribute('data-tier');
        if (!pid || !tier || !upkeepPieceState[pid]) return;
        upkeepPieceState[pid].tier = tier;
        renderUpkeepCalculator();
      });
    });

    gridEl.querySelectorAll('.upkeep-qty-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-piece');
        const delta = parseInt(btn.getAttribute('data-delta'), 10) || 0;
        if (!pid || !upkeepPieceState[pid]) return;
        upkeepPieceState[pid].qty = Math.max(0, Math.min(999, Number(upkeepPieceState[pid].qty || 0) + delta));
        renderUpkeepCalculator();
      });
    });

    const summary = computeBaseUpkeepSummary();
    const effPctText = (summary.effectiveRate * 100).toFixed(1);
    const resTiles = (obj, includeGears = false) => {
      const items = [
        { key: 'wood', label: '🪵 Wood', color: '#f59e0b' },
        { key: 'stone', label: '🪨 Stone', color: '#cbd5e1' },
        { key: 'metal', label: '⚙️ Metal Frags', color: '#38bdf8' },
        { key: 'hqm', label: '🔩 HQM', color: '#c084fc' }
      ];
      if (includeGears) items.push({ key: 'gears', label: '⚙️ Gears', color: '#fbbf24' });
      return items
        .map((it) => {
          const val = Number(obj[it.key] || 0);
          return `<div style="padding:7px 9px; border-radius:6px; background:rgba(15,23,42,0.72); border:1px solid ${val > 0 ? 'rgba(148,163,184,0.35)' : 'var(--border-subtle)'}; opacity:${val > 0 ? '1' : '0.55'};">
            <div style="font-size:10px; font-family:var(--font-mono); color:var(--text-secondary);">${it.label}</div>
            <div style="font-size:15px; font-weight:800; font-family:var(--font-mono); color:${val > 0 ? it.color : 'var(--text-muted)'};">${val.toLocaleString()}</div>
          </div>`;
        })
        .join('');
    };

    sumEl.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
        <span style="font-family:var(--font-mono); font-size:11.5px; color:#cbd5e1;">
          Structural Blocks: <strong style="color:#fff;">${summary.structuralBlocks}</strong> • Total Pieces: <strong style="color:#fff;">${summary.totalPieces}</strong>
        </span>
        <span style="font-family:var(--font-mono); font-size:11.5px; color:var(--sulfur-yellow); font-weight:700;">
          Effective Tax: ${effPctText}% / 24h
        </span>
      </div>

      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:12px;">
        ${summary.bracketBreakdown.map((br) => `
          <span class="upkeep-bracket-pill ${br.active ? 'active' : ''}" style="${!br.active && br.reached ? 'border-color:rgba(56,189,248,0.45); color:#bae6fd;' : ''}">
            ${escapeHtml(br.label)}${br.blocks > 0 ? ` • <strong>${br.blocks}</strong>` : ''}
          </span>
        `).join('')}
      </div>

      <div style="margin-bottom:12px;">
        <div style="font-size:10.5px; font-family:var(--font-mono); font-weight:700; color:#bae6fd; margin-bottom:6px;">🏗️ TOTAL BUILD COST (ONE-TIME)</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(110px, 1fr)); gap:7px;">
          ${resTiles(summary.buildCost, true)}
        </div>
      </div>

      <div style="margin-bottom:12px;">
        <div style="font-size:10.5px; font-family:var(--font-mono); font-weight:700; color:#fde047; margin-bottom:6px;">🏛️ 24h TC UPKEEP COST</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(110px, 1fr)); gap:7px;">
          ${resTiles(summary.upkeep24h, false)}
        </div>
      </div>

      <div style="margin-bottom:12px; padding:10px; border-radius:6px; background:rgba(34,197,94,0.08); border:1px solid rgba(34,197,94,0.35);">
        <div style="font-size:10.5px; font-family:var(--font-mono); font-weight:700; color:#86efac; margin-bottom:6px;">🛡️ 48h SAFE BUFFER (OFFLINE-PROOF TC STOCK)</div>
        <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(110px, 1fr)); gap:7px;">
          ${resTiles(summary.buffer48h, false)}
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
        <span style="font-size:11px; color:var(--text-muted);">Gears are craft-only and never consumed by Tool Cupboard upkeep.</span>
        <button type="button" id="startUpkeepTimerBtn" class="btn btn-primary btn-sm">⏱️ Start 24h Upkeep Timer</button>
      </div>
    `;

    sumEl.querySelector('#startUpkeepTimerBtn')?.addEventListener('click', (e) => {
      startSquadTimer('🧱 TC 24h Upkeep Refill', 86400, '#f59e0b');
      flashButtonFeedback(e.currentTarget, '✅ 24h Timer Started!');
      showTacticalToast('Started 24h TC Upkeep Refill timer in Squad Timers', 'ok');
    });
  }

  function initRecyclerDieselDecayModule() {
    document.querySelectorAll('.rc-subtab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sub = btn.getAttribute('data-rc-sub');
        document.querySelectorAll('.rc-subtab-btn').forEach((b) => b.classList.toggle('active', b === btn));
        const map = { main: 'rcSubMain', elec: 'rcSubElec', conveyor: 'rcSubConveyor', upkeep: 'rcSubUpkeep' };
        document.querySelectorAll('.rc-subpanel').forEach((p) => p.classList.remove('active'));
        document.getElementById(map[sub])?.classList.add('active');
      });
    });

    document.getElementById('upkeepResetBtn')?.addEventListener('click', () => {
      Object.keys(upkeepPieceState).forEach((k) => {
        if (upkeepPieceState[k]) upkeepPieceState[k].qty = 0;
      });
      renderUpkeepCalculator();
      showTacticalToast('Reset Base Upkeep builder counts to 0', 'ok');
    });
    document.querySelectorAll('#upkeepPresetsBar .upkeep-tpl-btn[data-utpl]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-utpl');
        const cfg = getUpkeepConfig();
        const preset = cfg.presets?.[key] || FALLBACK_UPKEEP_CONFIG.presets?.[key];
        if (!preset || !preset.blocks) return;
        (cfg.blocks || []).forEach((b) => {
          const pEntry = preset.blocks[b.id];
          upkeepPieceState[b.id] = {
            qty: pEntry ? Math.max(0, Number(pEntry.qty) || 0) : 0,
            tier: pEntry && (b.tiers || []).includes(pEntry.tier) ? pEntry.tier : (b.defaultTier || (b.tiers && b.tiers[0]) || 'stone')
          };
        });
        renderUpkeepCalculator();
        showTacticalToast(`Loaded "${preset.label || btn.textContent.trim()}" base blueprint`, 'ok');
      });
    });

    document.getElementById('elecResetBtn')?.addEventListener('click', () => {
      Object.keys(elecDeviceCounts).forEach((k) => (elecDeviceCounts[k] = 0));
      renderElectricityPlanner();
    });
    document.querySelectorAll('.elec-tpl-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tpl = btn.getAttribute('data-etpl');
        const presets = {
          solo_duo: { auto_turret: 3, conveyor: 4, crafter: 1, elec_furnace: 6, ceiling_light: 3, door_controller: 2, seismic_sensor: 1, smart_switch: 2, smart_alarm: 1, storage_monitor: 1 },
          industrial: { auto_turret: 2, conveyor: 8, crafter: 3, elec_furnace: 12, industrial_light: 4, smart_switch: 2, storage_monitor: 1 },
          clan_compound: { auto_turret: 12, sam_site: 2, conveyor: 6, crafter: 2, elec_furnace: 9, ceiling_light: 6, door_controller: 4, seismic_sensor: 2, hbhf_sensor: 2, smart_switch: 4, smart_alarm: 2, storage_monitor: 1, searchlight: 1 }
        };
        if (!presets[tpl]) return;
        Object.keys(elecDeviceCounts).forEach((k) => (elecDeviceCounts[k] = 0));
        Object.entries(presets[tpl]).forEach(([k, v]) => (elecDeviceCounts[k] = v));
        renderElectricityPlanner();
        showTacticalToast(`Loaded "${btn.textContent.trim()}" electrical plan`);
      });
    });
    document.getElementById('elecBatterySelect')?.addEventListener('change', renderElectricityPlanner);
    document.getElementById('elecMarginSelect')?.addEventListener('change', renderElectricityPlanner);

    document.getElementById('conveyorPresetSearch')?.addEventListener('input', renderConveyorModule);
    document.getElementById('conveyorItemQuickSearch')?.addEventListener('input', renderConveyorModule);
    document.getElementById('conveyorItemSelect')?.addEventListener('change', (e) => {
      const entry = (DATA.conveyorItemsCatalog || []).find((x) => x.name === e.target.value);
      if (entry) {
        const minEl = document.getElementById('conveyorMinInput');
        const maxEl = document.getElementById('conveyorMaxInput');
        const bufEl = document.getElementById('conveyorBufInput');
        if (minEl) minEl.value = String(entry.defaultMin || 0);
        if (maxEl) maxEl.value = String(entry.defaultMax || 0);
        if (bufEl) bufEl.value = String(entry.defaultBuf || 0);
      }
    });
    document.getElementById('conveyorAddFilterBtn')?.addEventListener('click', () => {
      if (customConveyorFilters.length >= 12) {
        showTacticalToast('Max 12 filter slots per Rust Conveyor (use a Category wildcard).', 'warn');
        return;
      }
      const item = document.getElementById('conveyorItemSelect')?.value || 'Sulfur Ore';
      const shortname = resolveConveyorShortname(item);
      const min = Math.max(0, parseInt(document.getElementById('conveyorMinInput')?.value, 10) || 0);
      const max = Math.max(0, parseInt(document.getElementById('conveyorMaxInput')?.value, 10) || 0);
      const buf = Math.max(0, parseInt(document.getElementById('conveyorBufInput')?.value, 10) || 0);
      customConveyorFilters.push({ item, shortname, min, max, buf, isBlueprint: false });
      renderConveyorModule();
    });
    document.getElementById('conveyorClearBtn')?.addEventListener('click', () => {
      editingConveyorFilterId = '';
      customConveyorFilters.length = 0;
      const nameInp = document.getElementById('conveyorFilterNameInput');
      if (nameInp) nameInp.value = '';
      renderConveyorModule();
    });
    document.getElementById('conveyorSaveBtn')?.addEventListener('click', (e) => {
      if (!customConveyorFilters.length) {
        showTacticalToast('Add at least 1 filter slot before saving.', 'warn');
        return;
      }
      const nameInp = document.getElementById('conveyorFilterNameInput');
      const mode = document.getElementById('conveyorModeSelect')?.value === 'all' ? 'all' : 'any';
      const name = String(nameInp?.value || '').trim() || `Custom Filter (${customConveyorFilters[0]?.item || 'Items'})`;
      const snapshotFilters = customConveyorFilters.slice(0, 12).map((f) => ({ ...f }));
      const list = Array.isArray(appState.conveyorFilters) ? [...appState.conveyorFilters] : [];
      if (editingConveyorFilterId) {
        const idx = list.findIndex((x) => String(x.id) === String(editingConveyorFilterId));
        if (idx >= 0) {
          list[idx] = { ...list[idx], name, mode, filters: snapshotFilters, updatedAt: Date.now() };
        } else {
          list.unshift({ id: editingConveyorFilterId, name, mode, filters: snapshotFilters, updatedAt: Date.now() });
        }
      } else {
        const newId = 'cf-' + Date.now();
        editingConveyorFilterId = newId;
        list.unshift({ id: newId, name, mode, filters: snapshotFilters, updatedAt: Date.now() });
      }
      appState.conveyorFilters = list.slice(0, 30);
      syncStateToServer();
      renderConveyorModule();
      flashButtonFeedback(e.currentTarget, '✓ Saved!');
      showTacticalToast(`Saved "${name}" to Squad Filters`, 'ok');
    });
    document.getElementById('conveyorImportBtn')?.addEventListener('click', () => {
      const inp = document.getElementById('conveyorImportInput');
      const raw = String(inp?.value || '').trim();
      if (!raw) return;
      try {
        const imported = parseRustConveyorJson(raw);
        if (!imported.length) throw new Error('No valid conveyor filter entries found in JSON.');
        editingConveyorFilterId = '';
        customConveyorFilters.length = 0;
        imported.forEach((f) => customConveyorFilters.push(f));
        if (inp) inp.value = '';
        const nameInp = document.getElementById('conveyorFilterNameInput');
        if (nameInp && !nameInp.value.trim()) nameInp.value = `Imported Filter (${imported.length} items)`;
        renderConveyorModule();
        showTacticalToast(`Imported ${imported.length} conveyor slots cleanly`, 'ok');
      } catch (err) {
        showTacticalToast(`Invalid Rust Conveyor JSON: ${err.message}`, 'warn', 3400);
      }
    });
    document.getElementById('conveyorCopyBtn')?.addEventListener('click', async (e) => {
      const jsonStr = filtersToRustJsonString(customConveyorFilters);
      try {
        await navigator.clipboard?.writeText(jsonStr);
      } catch (_) {}
      flashButtonFeedback(e.currentTarget, '✓ JSON Copied!');
    });

    document.getElementById('clearRecyclerBtn')?.addEventListener('click', () => {
      Object.keys(recyclerCounts).forEach((k) => (recyclerCounts[k] = 0));
      renderRecyclerCalculator();
    });

    const FALLBACK_RECYCLER_HAULS = {
      road_barrel: {
        label: '🛣️ Road Barrel Run',
        items: { gears: 4, pipe: 5, blade: 6, road_signs: 4, propane: 3, sewing_kit: 6, rope: 8, tarp: 3 }
      },
      sewer_green: {
        label: '🟢 Sewer Branch + Green Card',
        items: { tech_trash: 2, semi_body: 3, smg_body: 1, gears: 6, spring: 4, pipe: 8, sheet_metal: 4, road_signs: 6, fuse: 2, sewing_kit: 8 }
      },
      launch_elite: {
        label: '🚀 Launch Site / Elite Crates',
        items: { tech_trash: 6, rifle_body: 4, smg_body: 3, semi_body: 5, computer: 2, cctv: 3, gears: 10, spring: 8, pipe: 12, sheet_metal: 6, heavy_fuse: 1 }
      },
      underwater_lab: {
        label: '🔬 Underwater Lab Run',
        items: { tech_trash: 5, rifle_body: 2, smg_body: 3, semi_body: 4, computer: 2, cctv: 2, fuse: 3, gears: 8, spring: 6, pipe: 10, road_signs: 8, sewing_kit: 10 }
      }
    };
    document.querySelectorAll('.rec-haul-btn[data-haul]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-haul');
        const preset = DATA.recyclerHaulPresets?.[key] || FALLBACK_RECYCLER_HAULS[key];
        if (!preset || !preset.items) return;
        Object.keys(recyclerCounts).forEach((k) => (recyclerCounts[k] = 0));
        Object.entries(preset.items).forEach(([cid, qty]) => {
          recyclerCounts[cid] = Math.max(0, Math.floor(Number(qty) || 0));
        });
        renderRecyclerCalculator();
        showTacticalToast(`Loaded ${preset.label || btn.textContent.trim()} haul`, 'ok');
      });
    });

    document.getElementById('dieselCountInput')?.addEventListener('input', renderDieselCalculator);
    document.getElementById('startExcavatorTimerBtn')?.addEventListener('click', (e) => {
      const count = Math.max(1, parseInt(document.getElementById('dieselCountInput')?.value, 10) || 10);
      startSquadTimer(`🛢️ Giant Excavator (${count}x Diesel)`, count * 120, '#eab308');
      flashButtonFeedback(e.currentTarget);
    });

    const decaySel = document.getElementById('decayTierSelect');
    const hpInput = document.getElementById('decayCurrentHpInput');
    if (decaySel && DATA.decayRates) {
      decaySel.innerHTML = DATA.decayRates
        .map((r) => `<option value="${r.id}">${escapeHtml(r.name)} (Max ${r.maxHp} HP • ${r.fullDecayHours}h Decay)</option>`)
        .join('');
      decaySel.value = 'metal';
    }
    decaySel?.addEventListener('change', () => {
      const rate = (DATA.decayRates || []).find((r) => r.id === decaySel.value) || DATA.decayRates[0];
      if (hpInput && rate) {
        hpInput.max = String(rate.maxHp);
        const cur = parseInt(hpInput.value, 10);
        if (Number.isFinite(cur) && cur > rate.maxHp) {
          hpInput.value = String(rate.maxHp);
        }
      }
      renderDecayCalculator();
    });
    hpInput?.addEventListener('input', renderDecayCalculator);
    document.getElementById('decayGridInput')?.addEventListener('input', renderDecayCalculator);
    document.getElementById('decayExposureSelect')?.addEventListener('change', renderDecayCalculator);

    renderRecyclerCalculator();
    renderDieselCalculator();
    renderDecayCalculator();
    renderElectricityPlanner();
    renderConveyorModule();
    renderUpkeepCalculator();
  }

  // =========================================================================
  // MODULE 7: SMART BASE FINDER (RUSTMAPS URL ANALYZER)
  // =========================================================================
  let bfMapData = null;
  let bfLoadedImage = null;
  let bfLandMask = null;
  let bfTopSpots = [];
  let bfStealthBest = null;
  let bfCoastBest = null;
  let bfFarmBest = null;
  let bfInspectedSpot = null;
  let bfInspectSpotMode = false;
  let bfLastScoringCtx = null;
  let bfSelectedIdx = 0;
  let bfActiveHeatmaps = new Set();
  let bfHeatmapSourceMode = 'none'; // 'rustmaps' | 'estimated' | 'none'
  let bfHeatmapImages = {};
  let bfHeatmapGrids = {};
  let bfFarmingSpots = [];
  let bfSelectedFarmIdx = -1;
  let bfZoom = 1;
  let bfPanX = 0;
  let bfPanY = 0;
  let bfRenderedPins = [];
  let bfNoBuildColliders = { spheres: [], boxes: [], fallback: [] };
  let bfCustomTargetMonument = null;
  let bfMeasureMode = false;
  let bfMeasurePoints = []; // max 2 [{ wx, wy, grid }]
  let bfPinCategoryFilter = 'all';
  let bfStaticLayerCanvas = null;
  let bfStaticLayerKey = '';
  let bfCachedRouteSteps = [];
  let bfRenderRafId = 0;
  let bfHoverRafId = 0;

  cleanupCallbacks.push(() => {
    if (bfRenderRafId) {
      cancelAnimationFrame(bfRenderRafId);
      bfRenderRafId = 0;
    }
    if (bfHoverRafId) {
      cancelAnimationFrame(bfHoverRafId);
      bfHoverRafId = 0;
    }
  });

  const BF_HEATMAP_META = {
    Nodes: {
      label: 'Ore Nodes',
      icon: '⛏️',
      swatch: '#f59e0b',
      stops: [
        [245, 158, 11],
        [253, 224, 71],
        [255, 251, 235]
      ]
    },
    Hemp: {
      label: 'Hemp / Herbs',
      icon: '🌿',
      swatch: '#4ade80',
      stops: [
        [16, 185, 129],
        [74, 222, 128],
        [217, 249, 157]
      ]
    },
    Berries: {
      label: 'Berries',
      icon: '🫐',
      swatch: '#e879f9',
      stops: [
        [147, 51, 234],
        [232, 121, 249],
        [253, 244, 255]
      ]
    },
    Horses: {
      label: 'Horses',
      icon: '🐎',
      swatch: '#22d3ee',
      stops: [
        [6, 182, 212],
        [103, 232, 249],
        [236, 254, 255]
      ]
    },
    PlayerSpawns: {
      label: 'Spawn Beach',
      icon: '🏃',
      swatch: '#f87171',
      stops: [
        [220, 38, 38],
        [248, 113, 113],
        [254, 202, 202]
      ]
    }
  };

  function invalidateBfStaticLayer() {
    bfStaticLayerKey = '';
  }

  function scheduleBfMapRender() {
    if (bfRenderRafId) return;
    bfRenderRafId = requestAnimationFrame(() => {
      bfRenderRafId = 0;
      renderBaseFinderMap();
    });
  }

  function bfColorizeHeatmapCanvas(rawCanvas, key) {
    if (!rawCanvas || !rawCanvas.width || !rawCanvas.height) return rawCanvas;
    const meta = BF_HEATMAP_META[key];
    if (!meta) return rawCanvas;
    const W = rawCanvas.width;
    const H = rawCanvas.height;
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const sCtx = rawCanvas.getContext('2d');
    const oCtx = out.getContext('2d');
    const srcImg = sCtx.getImageData(0, 0, W, H);
    const dstImg = oCtx.createImageData(W, H);
    const sd = srcImg.data;
    const dd = dstImg.data;
    const [c0, c1, c2] = meta.stops;

    for (let i = 0; i < sd.length; i += 4) {
      const a = sd[i + 3];
      if (a <= 8) continue;
      // RustMaps tiles peak ~135/255 alpha in monochrome maroon; boost midtones so clusters read sharply
      const norm = Math.min(1, a / 135);
      const boost = Math.pow(norm, 0.56);
      let r;
      let g;
      let b;
      if (boost < 0.55) {
        const t = boost / 0.55;
        r = c0[0] + (c1[0] - c0[0]) * t;
        g = c0[1] + (c1[1] - c0[1]) * t;
        b = c0[2] + (c1[2] - c0[2]) * t;
      } else {
        const t = (boost - 0.55) / 0.45;
        r = c1[0] + (c2[0] - c1[0]) * t;
        g = c1[1] + (c2[1] - c1[1]) * t;
        b = c1[2] + (c2[2] - c1[2]) * t;
      }
      dd[i] = Math.round(r);
      dd[i + 1] = Math.round(g);
      dd[i + 2] = Math.round(b);
      dd[i + 3] = Math.round(Math.min(242, 55 + boost * 187));
    }
    oCtx.putImageData(dstImg, 0, 0);
    return out;
  }

  function bfSyncHeatmapPillsUi() {
    const all3 = ['Nodes', 'Hemp', 'Berries'].every((k) => bfActiveHeatmaps.has(k));
    document.querySelectorAll('#bfHeatmapPills .filter-pill').forEach((b) => {
      const hm = b.getAttribute('data-hm') || 'none';
      if (hm === 'none') b.classList.toggle('active', bfActiveHeatmaps.size === 0);
      else if (hm === 'all_farm') b.classList.toggle('active', all3);
      else b.classList.toggle('active', bfActiveHeatmaps.has(hm));
    });
  }

  function renderBfHeatmapLegend() {
    const legEl = document.getElementById('bfHeatmapLegend');
    if (!legEl) return;
    if (!bfMapData || bfHeatmapSourceMode === 'none' || bfActiveHeatmaps.size === 0) {
      if (bfMapData && Object.keys(bfHeatmapImages).length > 0 && bfActiveHeatmaps.size === 0) {
        legEl.style.display = 'flex';
        legEl.innerHTML = `
          <div class="bf-hm-legend-items">
            <span style="color:var(--text-muted);">💡 Toggle <strong>🌾 All Farm</strong>, <strong>⛏️ Ore Nodes</strong>, <strong>🌿 Hemp / Herbs</strong> or <strong>🫐 Berries</strong> above to overlay spawns on the map.</span>
          </div>
          <span class="bf-hm-source-badge ${bfHeatmapSourceMode === 'estimated' ? 'is-est' : ''}">${bfHeatmapSourceMode === 'estimated' ? 'Terrain Est.' : 'Live RustMaps'}</span>
        `;
      } else {
        legEl.style.display = 'none';
        legEl.innerHTML = '';
      }
      return;
    }
    const chips = Array.from(bfActiveHeatmaps)
      .map((k) => {
        const meta = BF_HEATMAP_META[k];
        if (!meta) return '';
        const hasLayer = Boolean(bfHeatmapImages[k]);
        return `<span class="bf-hm-chip" style="${hasLayer ? '' : 'opacity:0.45;'}"><span class="bf-hm-swatch" style="background:${meta.swatch}; color:${meta.swatch};"></span>${meta.icon} ${escapeHtml(meta.label)}${hasLayer ? '' : ' (N/A)'}</span>`;
      })
      .filter(Boolean)
      .join('');
    legEl.style.display = 'flex';
    legEl.innerHTML = `
      <div class="bf-hm-legend-items">
        ${chips}
        <span style="color:var(--text-muted); font-size:10px;">(Low → High Cluster Density)</span>
      </div>
      <span class="bf-hm-source-badge ${bfHeatmapSourceMode === 'estimated' ? 'is-est' : ''}">${bfHeatmapSourceMode === 'estimated' ? 'Terrain Est. (Fallback)' : 'Live RustMaps Tiles'}</span>
    `;
  }

  function bfBuildTerrainFallbackHeatmaps(mask) {
    if (!mask || !mask.N) return;
    const M = mask.N;
    const G = 120;
    const layers = {
      Nodes: new Float32Array(G * G),
      Hemp: new Float32Array(G * G),
      Berries: new Float32Array(G * G)
    };
    for (let gy = 0; gy < G; gy++) {
      const ny = (gy + 0.5) / G;
      const my = Math.min(M - 1, Math.max(0, Math.floor(ny * M)));
      for (let gx = 0; gx < G; gx++) {
        const nx = (gx + 0.5) / G;
        const mx = Math.min(M - 1, Math.max(0, Math.floor(nx * M)));
        const idx = my * M + mx;
        if (mask.isWater[idx] || (mask.isHazard && mask.isHazard[idx])) continue;
        const biome = mask.biomeGrid[idx]; // 0 Forest, 1 Snow, 2 Desert, 3 Tundra, 4 Jungle
        const rgh = mask.roughness ? mask.roughness[idx] : 0.2;
        const fw = mask.freshWaterDistGrid ? mask.freshWaterDistGrid[idx] : 9999;

        // Ore Nodes cluster on moderate-to-high hills & Snow/Tundra/Desert slopes (not flat beaches or sheer cliffs)
        let nodeV = rgh >= 0.12 && rgh <= 0.72 ? Math.min(1, rgh * 1.45) : rgh * 0.25;
        if (biome === 1 || biome === 3) nodeV *= 1.35; // Snow & Tundra are sulfur meta
        else if (biome === 2) nodeV *= 1.15;
        layers.Nodes[gy * G + gx] = Math.min(1, nodeV);

        // Hemp thrives in flat Forest / Jungle / Grassland & near fresh water rivers
        let hempV = (biome === 0 || biome === 4) ? 0.78 : biome === 3 ? 0.35 : 0.14;
        if (rgh > 0.45) hempV *= 0.35;
        if (fw <= 220) hempV *= 1.35;
        layers.Hemp[gy * G + gx] = Math.min(1, hempV);

        // Berries cluster in Forest / Tundra / Snow edge meadows
        let berryV = biome === 0 ? 0.65 : biome === 3 ? 0.75 : biome === 1 ? 0.48 : 0.12;
        if (rgh > 0.52) berryV *= 0.4;
        if (fw <= 260) berryV *= 1.25;
        layers.Berries[gy * G + gx] = Math.min(1, berryV);
      }
    }

    const smoothToVisual = (arr, key) => {
      const smooth = new Float32Array(G * G);
      let maxV = 0.001;
      const R = 3;
      for (let y = 0; y < G; y++) {
        for (let x = 0; x < G; x++) {
          let sum = 0;
          let cnt = 0;
          for (let dy = -R; dy <= R; dy++) {
            const yy = y + dy;
            if (yy < 0 || yy >= G) continue;
            for (let dx = -R; dx <= R; dx++) {
              const xx = x + dx;
              if (xx < 0 || xx >= G) continue;
              sum += arr[yy * G + xx];
              cnt++;
            }
          }
          const v = cnt ? sum / cnt : 0;
          smooth[y * G + x] = v;
          if (v > maxV) maxV = v;
        }
      }
      const rawCanvas = document.createElement('canvas');
      rawCanvas.width = 240;
      rawCanvas.height = 240;
      const rCtx = rawCanvas.getContext('2d');
      const imgData = rCtx.createImageData(G, G);
      for (let i = 0; i < G * G; i++) {
        const norm = Math.min(1, smooth[i] / maxV);
        smooth[i] = norm;
        const a = norm > 0.24 ? Math.round(Math.min(135, (norm - 0.2) * 165)) : 0;
        imgData.data[i * 4] = 110;
        imgData.data[i * 4 + 3] = a;
      }
      const tmp = document.createElement('canvas');
      tmp.width = G;
      tmp.height = G;
      tmp.getContext('2d').putImageData(imgData, 0, 0);
      rCtx.drawImage(tmp, 0, 0, 240, 240);
      bfHeatmapGrids[key] = { N: G, grid: smooth };
      bfHeatmapImages[key] = bfColorizeHeatmapCanvas(rawCanvas, key);
    };

    Object.entries(layers).forEach(([k, arr]) => smoothToVisual(arr, k));
    bfHeatmapSourceMode = 'estimated';
    invalidateBfStaticLayer();
  }

  function bfPinMatchesFilter(pin, filterKey = bfPinCategoryFilter) {
    const key = String(filterKey || 'all').toLowerCase();
    if (!key || key === 'all') return true;
    const cat = String(pin?.category || '').toLowerCase();
    if (cat === key) return true;
    const ico = String(pin?.icon || '');
    if (key === 'raid' && ico === '💥') return true;
    if (key === 'stash' && ico === '🕳️') return true;
    if (key === 'sulfur' && ico === '🟡') return true;
    if (key === 'base' && ico === '🏠') return true;
    if (key === 'danger' && ico === '⚠️') return true;
    return false;
  }

  function drawBfRulerOverlay(ctx, toPx) {
    if (!bfMeasurePoints || bfMeasurePoints.length === 0) return;
    const pts = bfMeasurePoints.map((pt) => ({ ...pt, ...toPx(pt.wx, pt.wy) }));
    ctx.save();
    if (pts.length === 2) {
      ctx.beginPath();
      ctx.moveTo(pts[0].px, pts[0].py);
      ctx.lineTo(pts[1].px, pts[1].py);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);

      const dist = Math.round(Math.hypot(pts[1].wx - pts[0].wx, pts[1].wy - pts[0].wy));
      const sprintSec = Math.round(dist / 7.5);
      const heliSec = Math.round(dist / 30);
      const fmtEta = (s) => (s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`);
      const badgeTxt = `📏 ${dist.toLocaleString()}m • 🏃${fmtEta(sprintSec)} • 🚁${fmtEta(heliSec)}`;
      const mx = (pts[0].px + pts[1].px) / 2;
      const my = (pts[0].py + pts[1].py) / 2;
      ctx.font = '700 11px "JetBrains Mono", monospace';
      const tw = ctx.measureText(badgeTxt).width + 14;
      ctx.fillStyle = 'rgba(9, 14, 22, 0.92)';
      ctx.fillRect(mx - tw / 2, my - 22, tw, 20);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(mx - tw / 2, my - 22, tw, 20);
      ctx.fillStyle = '#bae6fd';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeTxt, mx, my - 12);
    }
    pts.forEach((p, idx) => {
      ctx.beginPath();
      ctx.arc(p.px, p.py, 7, 0, Math.PI * 2);
      ctx.fillStyle = idx === 0 ? '#38bdf8' : '#f59e0b';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#090b0e';
      ctx.stroke();
    });
    ctx.restore();
  }

  function bfSwitchSubtab(target) {
    document.querySelectorAll('.bf-subtab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-bf-sub') === target);
    });
    const map = {
      spots: 'bfSubSpots',
      farming: 'bfSubFarming',
      route: 'bfSubRoute',
      rustplus: 'bfSubRustPlus'
    };
    document.querySelectorAll('.bf-subpanel').forEach((p) => p.classList.remove('active'));
    document.getElementById(map[target])?.classList.add('active');
  }

  function setBfMapView(wx, wy, minZoom = null) {
    if (typeof wx === 'number' && Number.isFinite(wx)) bfPanX = wx;
    if (typeof wy === 'number' && Number.isFinite(wy)) bfPanY = wy;
    if (typeof minZoom === 'number' && Number.isFinite(minZoom)) {
      bfZoom = Math.max(0.5, Math.min(5.0, Math.max(bfZoom, minZoom)));
    }
    renderBaseFinderMap();
  }

  function bfComputeFitZoom() {
    if (!bfMapData || !bfMapData.size) return 1;
    const half = bfMapData.size / 2;
    let maxCoord = half * 1.04;
    (bfMapData.monuments || []).forEach((m) => {
      const t = String(m.type || '').toLowerCase();
      if (t.includes('oil') || t.includes('underwater lab') || t.includes('harbor') || t.includes('fishing')) {
        maxCoord = Math.max(maxCoord, Math.abs(m.x) + 220, Math.abs(m.y) + 220);
      }
    });
    return Math.max(0.55, Math.min(1, half / maxCoord));
  }

  function bfGetSpotByIdx(idx) {
    if (idx === -1) return bfStealthBest;
    if (idx === -2) return bfCoastBest;
    if (idx === -3) return bfFarmBest;
    if (idx === -4) return bfInspectedSpot;
    return bfTopSpots[idx] || null;
  }

  function getSelectedBuildSpot() {
    return bfGetSpotByIdx(bfSelectedIdx);
  }

  function bfColLabel(idx) {
    let s = '';
    let n = idx + 1;
    while (n > 0) {
      n--;
      s = String.fromCharCode(65 + (n % 26)) + s;
      n = Math.floor(n / 26);
    }
    return s;
  }

  function bfGridCount(mapSize) {
    return Math.max(1, Math.floor(((mapSize || 4000) * 7) / 1024));
  }

  function bfWorldToGrid(wx, wy, mapSize) {
    const count = bfGridCount(mapSize);
    const cellSize = mapSize / count;
    const col = Math.min(count - 1, Math.max(0, Math.floor((wx + mapSize / 2) / cellSize)));
    const row = Math.min(count - 1, Math.max(0, Math.floor((mapSize / 2 - wy) / cellSize)));
    return `${bfColLabel(col)}${row}`;
  }

  function bfGridToWorld(gridStr, mapSize) {
    const m = /^([A-Za-z]{1,2})\s*(\d{1,2})$/.exec(String(gridStr || '').trim());
    if (!m) return null;
    const letters = m[1].toUpperCase();
    const row = parseInt(m[2], 10);
    let col = 0;
    for (let i = 0; i < letters.length; i++) {
      col = col * 26 + (letters.charCodeAt(i) - 64);
    }
    col -= 1;
    const size = mapSize || 4250;
    const count = bfGridCount(size);
    if (col < 0 || col >= count || row < 0 || row >= count) return null;
    const cellSize = size / count;
    return {
      wx: Number(((col + 0.5) * cellSize - size / 2).toFixed(1)),
      wy: Number((size / 2 - (row + 0.5) * cellSize).toFixed(1))
    };
  }

  function bfWorldToSubGrid(wx, wy, mapSize) {
    const count = bfGridCount(mapSize);
    const cellSize = mapSize / count;
    const gxFloat = (wx + mapSize / 2) / cellSize;
    const gyFloat = (mapSize / 2 - wy) / cellSize;
    const col = Math.min(count - 1, Math.max(0, Math.floor(gxFloat)));
    const row = Math.min(count - 1, Math.max(0, Math.floor(gyFloat)));
    const u = Math.max(0, Math.min(0.999, gxFloat - col));
    const v = Math.max(0, Math.min(0.999, gyFloat - row));
    const ns = v < 0.34 ? 'N' : v > 0.66 ? 'S' : '';
    const ew = u < 0.34 ? 'W' : u > 0.66 ? 'E' : '';
    const quad = `${ns}${ew}` || 'Center';
    return `${bfColLabel(col)}${row}·${quad}`;
  }

  function bfIsOffshoreTarget(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    return t.includes('underwater lab') || t.includes('oil');
  }

  function bfDoesMonumentMatchAtlas(rmType, atlasItem) {
    if (!atlasItem) return false;
    const rt = String(rmType || '').toLowerCase();
    const id = String(atlasItem.id || '').toLowerCase();
    switch (id) {
      case 'lighthouse':
        return rt.includes('lighthouse');
      case 'supermarket':
        return rt.includes('supermarket');
      case 'gas_station':
        return rt.includes('gas station');
      case 'mining_outpost':
        return rt.includes('warehouse') || rt.includes('mining outpost');
      case 'water_well':
        return rt.includes('water well');
      case 'abandoned_cabins':
        return rt.includes('cabins') || rt.includes('swamp');
      case 'junkyard':
        return rt.includes('junkyard');
      case 'jungle_ziggurat':
        return rt.includes('ziggurat');
      case 'abandoned_military_base':
        return rt.includes('military base') || rt.includes('abandoned military');
      case 'harbor':
        return rt.includes('harbor');
      case 'ferry_terminal':
        return rt.includes('ferry');
      case 'radtown':
        return rt.includes('radtown');
      case 'the_dome':
        return rt.includes('sphere tank') || rt.includes('dome');
      case 'sewer_branch':
        return bfIsSewerBranch(rt);
      case 'satellite_dish':
        return rt.includes('satellite');
      case 'arctic_research':
        return rt.includes('arctic research');
      case 'water_treatment':
        return rt.includes('water treatment');
      case 'train_yard':
        return rt.includes('trainyard') || rt.includes('train yard');
      case 'airfield':
        return rt.includes('airfield');
      case 'power_plant':
        return rt.includes('powerplant') || rt.includes('power plant');
      case 'giant_excavator':
        return rt.includes('excavator');
      case 'missile_silo':
        return rt.includes('missile silo');
      case 'launch_site':
        return rt.includes('launch site');
      case 'military_tunnels':
        return rt.includes('military tunnel');
      case 'underwater_labs':
        return rt.includes('underwater lab');
      case 'small_oil_rig':
        return rt.includes('small oil') || rt.includes('oilrig_small') || (rt.includes('oil') && !rt.includes('large'));
      case 'large_oil_rig':
        return rt.includes('large oil') || rt.includes('oilrig_large');
      case 'outpost':
        return rt.includes('outpost') && !rt.includes('mining');
      case 'bandit_camp':
        return rt.includes('bandit');
      case 'fishing_village':
        return rt.includes('fishing village');
      case 'ranch':
        return rt.includes('ranch') || rt.includes('large barn') || rt.includes('stables');
      default: {
        const mn = String(atlasItem.name || '').toLowerCase();
        return !rt.includes('cave') && (rt.includes(mn) || mn.includes(rt));
      }
    }
  }

  function bfMatchesTarget(typeStr, targetKey) {
    const t = String(typeStr || '').toLowerCase();
    if (targetKey === 'powerplant') return t.includes('powerplant') || t.includes('power plant');
    if (targetKey === 'water_treatment') return t.includes('water treatment');
    if (targetKey === 'train_yard') return t.includes('train yard') || t.includes('trainyard');
    if (targetKey === 'airfield') return t.includes('airfield');
    if (targetKey === 'arctic_research') return t.includes('arctic research');
    if (targetKey === 'the_dome') return t.includes('sphere tank') || t.includes('dome');
    if (targetKey === 'radtown') return t.includes('radtown');
    if (targetKey === 'abandoned_military') return t.includes('military base') || t.includes('abandoned military');
    if (targetKey === 'launch_site') return t.includes('launch site');
    if (targetKey === 'missile_silo') return t.includes('missile silo');
    if (targetKey === 'military_tunnels') return t.includes('military tunnel');
    if (targetKey === 'sewer_branch') return bfIsSewerBranch(t);
    if (targetKey === 'ferry_terminal') return t.includes('ferry');
    if (targetKey === 'harbor') return t.includes('harbor');
    if (targetKey === 'underwater_lab') return t.includes('underwater lab');
    if (targetKey === 'large_oil_rig') return t.includes('large oil') || t.includes('oilrig_large');
    if (targetKey === 'small_oil_rig') return t.includes('small oil') || t.includes('oilrig_small') || (t.includes('oil rig') && !t.includes('large'));
    return false;
  }

  function bfIsZergHub(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    return (
      (t.includes('outpost') && !t.includes('mining')) ||
      t.includes('bandit') ||
      t.includes('launch site') ||
      t.includes('missile silo') ||
      t.includes('military tunnel') ||
      t.includes('excavator') ||
      t.includes('sulfur quarry')
    );
  }

  function bfIsHighTraffic(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    return (
      bfIsZergHub(t) ||
      t.includes('airfield') ||
      t.includes('train yard') ||
      t.includes('trainyard') ||
      t.includes('arctic research')
    );
  }

  function bfIsBoatHub(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    return t.includes('fishing village') || t.includes('harbor') || t.includes('ferry terminal');
  }

  function bfIsStealthCover(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    return t.includes('god rock') || t.includes('anvil rock') || t.includes('3 wall rock') || t.includes('cave');
  }

  // Tier 2 progression monument weights (Blue -> Red card + Military Crates)
  function bfTier2ProgWeight(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    if (t.includes('water treatment') || t.includes('powerplant') || t.includes('power plant')) return 1.0;
    if (t.includes('train yard') || t.includes('trainyard') || t.includes('airfield')) return 0.94;
    if (t.includes('sphere tank') || t.includes('arctic research') || t.includes('abandoned military') || t.includes('military base') || t.includes('apartments')) return 0.88;
    if (t.includes('radtown')) return 0.85;
    return 0;
  }

  function bfIsSewerBranch(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    return !t.includes('cave') && (t.includes('sewer branch') || t.includes('sewer_branch'));
  }

  // Tier 0/1 support monuments (Green card, early scrap/recycler, or Starter POI)
  function bfIsTier01Support(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    return (
      bfIsSewerBranch(t) ||
      t.includes('satellite') ||
      t.includes('supermarket') ||
      t.includes('gas station') ||
      t.includes('warehouse') ||
      t.includes('junkyard') ||
      t.includes('harbor') ||
      t.includes('ferry') ||
      t.includes('lighthouse') ||
      t.includes('radtown') ||
      t.includes('ziggurat')
    );
  }

  function bfIsNoBuildSource(typeStr) {
    const t = String(typeStr || '').toLowerCase();
    if (bfIsStealthCover(t) || t.includes('iceberg') || t.includes('powerline') || t.includes('tunnel entrance')) return 0;
    if (t.includes('launch site')) return 300;
    if (t.includes('airfield')) return 260;
    if (t.includes('harbor')) return 255;
    if (t.includes('excavator')) return 250;
    if (
      t.includes('powerplant') ||
      t.includes('power plant') ||
      t.includes('water treatment') ||
      t.includes('train yard') ||
      t.includes('trainyard') ||
      (t.includes('outpost') && !t.includes('mining')) ||
      t.includes('bandit') ||
      t.includes('missile silo') ||
      t.includes('military tunnel') ||
      t.includes('military base') ||
      t.includes('apartments') ||
      t.includes('arctic research') ||
      t.includes('ferry')
    ) {
      return 220;
    }
    if (t.includes('abandoned military') || t.includes('fishing village') || t.includes('radtown') || t.includes('ziggurat') || t.includes('jungle')) {
      return 195;
    }
    if (t.includes('sphere tank') || t.includes('satellite') || bfIsSewerBranch(t) || t.includes('junkyard') || t.includes('oil rig') || t.includes('oilrig') || t.includes('underwater lab')) {
      return 185;
    }
    if (t.includes('quarry')) return 150;
    if (t.includes('ranch') || t.includes('large barn') || t.includes('stables')) return 135;
    if (t.includes('substation') || t.includes('water well') || t.includes('warehouse') || t.includes('lighthouse') || t.includes('supermarket') || t.includes('gas station') || t.includes('swamp') || t.includes('ruin')) {
      return 115;
    }
    return 0;
  }

  function bfPointToSegDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    if (lenSq <= 1e-9) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function bfPointInPoly(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i].x;
      const yi = pts[i].y;
      const xj = pts[j].x;
      const yj = pts[j].y;
      const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi;
      if (intersect) inside = !inside;
    }
    return inside;
  }

  function bfPointToBoxDist(px, py, box) {
    if (bfPointInPoly(px, py, box.corners)) return 0;
    let best = Infinity;
    const c = box.corners;
    for (let i = 0; i < c.length; i++) {
      const a = c[i];
      const b = c[(i + 1) % c.length];
      const d = bfPointToSegDist(px, py, a.x, a.y, b.x, b.y);
      if (d < best) best = d;
    }
    return best;
  }

  function bfPrepareNoBuildData(data) {
    const spheres = [];
    const boxes = [];
    const bb = data?.buildingBlockArea;
    if (bb && Array.isArray(bb.spheres)) {
      for (const s of bb.spheres) {
        const x = Number(s?.center?.x);
        const y = Number(s?.center?.y);
        const r = Number(s?.radius);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(r) || r <= 0) continue;
        spheres.push({ x, y, r, isLarge: r >= 35 });
      }
    }
    if (bb && Array.isArray(bb.boxes)) {
      for (const b of bb.boxes) {
        if (!Array.isArray(b?.corners) || b.corners.length < 3) continue;
        const corners = b.corners.map((c) => ({ x: Number(c.x), y: Number(c.y) })).filter((c) => Number.isFinite(c.x) && Number.isFinite(c.y));
        if (corners.length < 3) continue;
        let minX = Infinity;
        let maxX = -Infinity;
        let minY = Infinity;
        let maxY = -Infinity;
        for (const c of corners) {
          if (c.x < minX) minX = c.x;
          if (c.x > maxX) maxX = c.x;
          if (c.y < minY) minY = c.y;
          if (c.y > maxY) maxY = c.y;
        }
        const edge0 = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y);
        const edge1 = Math.hypot(corners[2].x - corners[1].x, corners[2].y - corners[1].y);
        const minDim = Math.min(edge0, edge1);
        const maxDim = Math.max(edge0, edge1);
        boxes.push({ corners, minX, maxX, minY, maxY, minDim, maxDim, isLarge: minDim >= 35 });
      }
    }
    const fallback = (data?.monuments || [])
      .map((m) => ({ x: Number(m.x || 0), y: Number(m.y || 0), r: bfIsNoBuildSource(m.type), type: m.type }))
      .filter((m) => m.r > 0);
    bfNoBuildColliders = { spheres, boxes, fallback };
  }

  function bfCheckNoBuildZone(wx, wy, majorMargin = 32, minorMargin = 14) {
    const hasExact = bfNoBuildColliders.spheres.length > 0 || bfNoBuildColliders.boxes.length > 0;
    let inside = false;
    let blocked = false;
    let minMajorEdge = Infinity;
    let minAnyEdge = Infinity;

    if (hasExact) {
      for (const s of bfNoBuildColliders.spheres) {
        const edgeDist = Math.hypot(wx - s.x, wy - s.y) - s.r;
        if (edgeDist <= 0) inside = true;
        if (edgeDist < minAnyEdge) minAnyEdge = edgeDist;
        if (s.isLarge) {
          if (edgeDist < minMajorEdge) minMajorEdge = edgeDist;
          if (edgeDist < majorMargin) blocked = true;
        } else if (edgeDist < minorMargin) {
          blocked = true;
        }
      }
      for (const b of bfNoBuildColliders.boxes) {
        const dx = Math.max(0, b.minX - wx, wx - b.maxX);
        const dy = Math.max(0, b.minY - wy, wy - b.maxY);
        const aabbDist = Math.hypot(dx, dy);
        const margin = b.isLarge ? Math.max(majorMargin, 10) : Math.max(minorMargin, 10);
        if (aabbDist >= margin && (!b.isLarge || aabbDist >= minMajorEdge) && aabbDist >= minAnyEdge) {
          continue;
        }
        const edgeDist = bfPointToBoxDist(wx, wy, b);
        if (edgeDist <= 0) inside = true;
        if (edgeDist < minAnyEdge) minAnyEdge = edgeDist;
        if (b.isLarge) {
          if (edgeDist < minMajorEdge) minMajorEdge = edgeDist;
          if (edgeDist < majorMargin) blocked = true;
        } else if (edgeDist < minorMargin) {
          blocked = true;
        }
      }
    } else {
      for (const fb of bfNoBuildColliders.fallback) {
        const edgeDist = Math.hypot(wx - fb.x, wy - fb.y) - fb.r;
        if (edgeDist <= 0) inside = true;
        if (edgeDist < minMajorEdge) minMajorEdge = edgeDist;
        if (edgeDist < minAnyEdge) minAnyEdge = edgeDist;
        if (edgeDist < majorMargin) blocked = true;
      }
    }

    const reported = Number.isFinite(minMajorEdge) ? minMajorEdge : minAnyEdge;
    return {
      blocked,
      inside,
      minClearance: Number.isFinite(reported) ? Math.round(reported) : 999
    };
  }

  function bfIsBasePlotBuildable(wx, wy, majorMargin = 32) {
    const center = bfCheckNoBuildZone(wx, wy, majorMargin, 14);
    if (center.blocked || center.inside) return { ok: false, minClearance: center.minClearance };
    // Ensure a ~44m x 44m base + external TC footprint stays completely outside every collider
    const pad = 22;
    for (const [ox, oy] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) {
      const corner = bfCheckNoBuildZone(wx + ox, wy + oy, 10, 8);
      if (corner.inside || corner.blocked) return { ok: false, minClearance: center.minClearance };
    }
    return { ok: true, minClearance: center.minClearance };
  }

  function bfBuildLandMask(img, mapSize, monuments = bfMapData?.monuments || []) {
    const N = 240;
    const off = document.createElement('canvas');
    off.width = N;
    off.height = N;
    const ctx = off.getContext('2d');
    ctx.drawImage(img, 0, 0, N, N);
    const pixels = ctx.getImageData(0, 0, N, N).data;
    const isWater = new Uint8Array(N * N);
    const isOcean = new Uint8Array(N * N);
    const isHazard = new Uint8Array(N * N);
    const biomeGrid = new Uint8Array(N * N);
    const lum = new Float32Array(N * N);
    const roughness = new Float32Array(N * N);

    for (let i = 0; i < N * N; i++) {
      const r = pixels[i * 4];
      const g = pixels[i * 4 + 1];
      const b = pixels[i * 4 + 2];
      const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      lum[i] = l;
      // RustMaps ocean, shallow shelf & rivers/lakes where Blue/Cyan exceeds Red
      if ((b > r + 12 && r < 135 && b > 65) || (b > r + 8 && g > r + 10 && r < 135 && b > 75)) {
        isWater[i] = 1;
      } else if (r > 185 && g > 190 && b > 190 && Math.abs(r - b) < 22) {
        biomeGrid[i] = 1; // Snow
      } else if (r > 135 && r - b >= 28 && g >= b + 18 && l >= 0.46) {
        biomeGrid[i] = 2; // Desert
      } else if (g > r + 6 && g > b + 24 && l < 0.44) {
        biomeGrid[i] = 4; // Jungle
      } else if (l >= 0.50 && l < 0.78 && r - b < 28) {
        biomeGrid[i] = 3; // Tundra
      }
    }

    for (let gy = 1; gy < N - 1; gy++) {
      for (let gx = 1; gx < N - 1; gx++) {
        let minL = 1;
        let maxL = 0;
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const v = lum[(gy + dy) * N + (gx + dx)];
            if (v < minL) minL = v;
            if (v > maxL) maxL = v;
          }
        }
        roughness[gy * N + gx] = Math.min(1, (maxL - minL) * 2.2);
      }
    }

    // Flood-fill true connected ocean from border cells so inland lakes/oases/rivers are excluded from coastDist
    const queue = new Int32Array(N * N);
    let qHead = 0;
    let qTail = 0;
    const pushOceanSeed = (idx) => {
      if (isWater[idx] && !isOcean[idx]) {
        isOcean[idx] = 1;
        queue[qTail++] = idx;
      }
    };
    for (let i = 0; i < N; i++) {
      pushOceanSeed(i);
      pushOceanSeed((N - 1) * N + i);
      pushOceanSeed(i * N);
      pushOceanSeed(i * N + (N - 1));
    }
    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % N;
      const cy = (cur - cx) / N;
      if (cx > 0) pushOceanSeed(cur - 1);
      if (cx < N - 1) pushOceanSeed(cur + 1);
      if (cy > 0) pushOceanSeed(cur - N);
      if (cy < N - 1) pushOceanSeed(cur + N);
    }

    // Mark inland water basins (Lake, Oasis, Ice Lake, Swamp, Canyon) unbuildable after ocean flood-fill
    if (Array.isArray(monuments) && mapSize > 0) {
      const basinRadCells = Math.max(2, Math.round((75 / mapSize) * N));
      for (const m of monuments) {
        const mt = String(m?.type || '').toLowerCase();
        if (!(mt.includes('lake') || mt.includes('oasis') || mt.includes('swamp') || mt.includes('canyon'))) continue;
        const nx = (Number(m.x) || 0) / mapSize + 0.5;
        const ny = 0.5 - (Number(m.y) || 0) / mapSize;
        const cx = Math.round(nx * N);
        const cy = Math.round(ny * N);
        const r2 = basinRadCells * basinRadCells;
        for (let dy = -basinRadCells; dy <= basinRadCells; dy++) {
          const yy = cy + dy;
          if (yy < 0 || yy >= N) continue;
          for (let dx = -basinRadCells; dx <= basinRadCells; dx++) {
            const xx = cx + dx;
            if (xx < 0 || xx >= N || dx * dx + dy * dy > r2) continue;
            isHazard[yy * N + xx] = 1;
          }
        }
      }
    }

    const oceanPts = [];
    for (let gy = 0; gy < N; gy++) {
      for (let gx = 0; gx < N; gx++) {
        if (!isOcean[gy * N + gx]) continue;
        // Edge of true ocean (adjacent to non-water land) speeds up Deep Sea coastline distance checks
        const hasLandNeighbor =
          (gx > 0 && !isWater[gy * N + (gx - 1)]) ||
          (gx < N - 1 && !isWater[gy * N + (gx + 1)]) ||
          (gy > 0 && !isWater[(gy - 1) * N + gx]) ||
          (gy < N - 1 && !isWater[(gy + 1) * N + gx]);
        if (hasLandNeighbor) {
          const wx = ((gx + 0.5) / N - 0.5) * mapSize;
          const wy = (0.5 - (gy + 0.5) / N) * mapSize;
          oceanPts.push({ wx, wy });
        }
      }
    }

    // Fast O(N^2) 2-pass Chamfer distance transform in world meters for coastDist & freshWaterDist
    const computeChamferDistMeters = (seedPredicate) => {
      const dist = new Float32Array(N * N);
      const INF = 1e7;
      for (let i = 0; i < N * N; i++) dist[i] = seedPredicate(i) ? 0 : INF;
      const DIAG = 1.41421356;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) {
          const idx = y * N + x;
          let d = dist[idx];
          if (d === 0) continue;
          if (x > 0) d = Math.min(d, dist[idx - 1] + 1);
          if (y > 0) d = Math.min(d, dist[idx - N] + 1);
          if (x > 0 && y > 0) d = Math.min(d, dist[idx - N - 1] + DIAG);
          if (x < N - 1 && y > 0) d = Math.min(d, dist[idx - N + 1] + DIAG);
          dist[idx] = d;
        }
      }
      const cellM = mapSize > 0 ? mapSize / N : 16;
      for (let y = N - 1; y >= 0; y--) {
        for (let x = N - 1; x >= 0; x--) {
          const idx = y * N + x;
          let d = dist[idx];
          if (x < N - 1) d = Math.min(d, dist[idx + 1] + 1);
          if (y < N - 1) d = Math.min(d, dist[idx + N] + 1);
          if (x < N - 1 && y < N - 1) d = Math.min(d, dist[idx + N + 1] + DIAG);
          if (x > 0 && y < N - 1) d = Math.min(d, dist[idx + N - 1] + DIAG);
          dist[idx] = d * cellM;
        }
      }
      return dist;
    };

    const coastDistGrid = oceanPts.length > 0 ? computeChamferDistMeters((i) => isOcean[i] === 1) : null;
    let hasFreshWater = false;
    for (let i = 0; i < N * N; i++) {
      if (isWater[i] && !isOcean[i]) {
        hasFreshWater = true;
        break;
      }
    }
    const freshWaterDistGrid = hasFreshWater ? computeChamferDistMeters((i) => isWater[i] === 1 && isOcean[i] === 0) : null;

    return {
      N,
      isWater,
      isOcean,
      isHazard,
      biomeGrid,
      roughness,
      oceanPts,
      coastDistGrid,
      freshWaterDistGrid,
      _srcImg: img,
      _mapSize: mapSize
    };
  }

  function bfSampleFieldMeters(grid, maskN, mapSize, wx, wy, fallback = 9999) {
    if (!grid || !maskN || !mapSize) return fallback;
    const nx = wx / mapSize + 0.5;
    const ny = 0.5 - wy / mapSize;
    if (nx < 0 || nx >= 1 || ny < 0 || ny >= 1) return 0;
    const mx = Math.min(maskN - 1, Math.max(0, Math.floor(nx * maskN)));
    const my = Math.min(maskN - 1, Math.max(0, Math.floor(ny * maskN)));
    return grid[my * maskN + mx];
  }

  const BF_BIOME_NAMES = ['Forest', 'Snow', 'Desert', 'Tundra', 'Jungle'];

  function bfGetBiomeLabel(mask, mapSize, wx, wy) {
    if (!mask || !mask.biomeGrid || !mapSize) return '';
    const nx = wx / mapSize + 0.5;
    const ny = 0.5 - wy / mapSize;
    if (nx < 0 || nx >= 1 || ny < 0 || ny >= 1) return 'Ocean';
    const mx = Math.min(mask.N - 1, Math.max(0, Math.floor(nx * mask.N)));
    const my = Math.min(mask.N - 1, Math.max(0, Math.floor(ny * mask.N)));
    const idx = my * mask.N + mx;
    if (mask.isOcean && mask.isOcean[idx]) return 'Ocean';
    if (mask.isWater && mask.isWater[idx]) return 'Water';
    return BF_BIOME_NAMES[mask.biomeGrid[idx]] || 'Forest';
  }

  function bfIsPointWater(mask, mapSize, wx, wy) {
    if (!mask) return false;
    const nx = wx / mapSize + 0.5;
    const ny = 0.5 - wy / mapSize;
    if (nx < 0 || nx >= 1 || ny < 0 || ny >= 1) return true;
    const mx = Math.min(mask.N - 1, Math.max(0, Math.floor(nx * mask.N)));
    const my = Math.min(mask.N - 1, Math.max(0, Math.floor(ny * mask.N)));
    return Boolean(mask.isWater[my * mask.N + mx]);
  }

  function bfCheckTerrainFootprint(mask, mapSize, wx, wy) {
    if (!mask) return { buildable: true, flatnessScore: 70 };
    const halfPlot = 22;
    const pts = [
      [wx, wy],
      [wx + halfPlot, wy],
      [wx - halfPlot, wy],
      [wx, wy + halfPlot],
      [wx, wy - halfPlot]
    ];
    let roughSum = 0;
    for (let pIdx = 0; pIdx < pts.length; pIdx++) {
      const [px, py] = pts[pIdx];
      const nx = px / mapSize + 0.5;
      const ny = 0.5 - py / mapSize;
      if (nx <= 0.01 || nx >= 0.99 || ny <= 0.01 || ny >= 0.99) return { buildable: false, flatnessScore: 0 };
      const mx = Math.min(mask.N - 1, Math.max(0, Math.floor(nx * mask.N)));
      const my = Math.min(mask.N - 1, Math.max(0, Math.floor(ny * mask.N)));
      const cellIdx = my * mask.N + mx;
      if (mask.isWater[cellIdx] || (mask.isHazard && mask.isHazard[cellIdx])) return { buildable: false, flatnessScore: 0 };
      // Center must also not border water, hazard basins, or sheer cliffs directly
      if (pIdx === 0) {
        if (mask.roughness && mask.roughness[cellIdx] > 0.80) return { buildable: false, flatnessScore: 0 };
        for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
          const nmx = Math.min(mask.N - 1, Math.max(0, mx + dx));
          const nmy = Math.min(mask.N - 1, Math.max(0, my + dy));
          const nIdx = nmy * mask.N + nmx;
          if (mask.isWater[nIdx] || (mask.isHazard && mask.isHazard[nIdx])) return { buildable: false, flatnessScore: 0 };
        }
      }
      roughSum += mask.roughness ? mask.roughness[cellIdx] : 0.25;
    }
    const avgRough = roughSum / pts.length;
    if (avgRough > 0.72) return { buildable: false, flatnessScore: 0 };
    const flatnessScore = Math.max(0, Math.min(100, Math.round((1 - Math.min(1, avgRough) / 0.85) * 100)));
    return { buildable: true, flatnessScore };
  }

  function bfBuildDensityGrid(img) {
    const N = 120;
    const off = document.createElement('canvas');
    off.width = N;
    off.height = N;
    const ctx = off.getContext('2d');
    ctx.drawImage(img, 0, 0, N, N);
    const data = ctx.getImageData(0, 0, N, N).data;
    const raw = new Float32Array(N * N);
    for (let i = 0; i < N * N; i++) {
      const a = data[i * 4 + 3];
      const lum = Math.max(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
      raw[i] = a > 12 ? (a / 255) * (0.4 + 0.6 * (lum / 255)) : 0;
    }
    // Smooth neighborhood density (radius 4 cells ~ 120-150m)
    const smooth = new Float32Array(N * N);
    let maxV = 0.001;
    const R = 4;
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        let sum = 0;
        let cnt = 0;
        for (let dy = -R; dy <= R; dy++) {
          const yy = y + dy;
          if (yy < 0 || yy >= N) continue;
          for (let dx = -R; dx <= R; dx++) {
            const xx = x + dx;
            if (xx < 0 || xx >= N) continue;
            sum += raw[yy * N + xx];
            cnt++;
          }
        }
        const v = cnt ? sum / cnt : 0;
        smooth[y * N + x] = v;
        if (v > maxV) maxV = v;
      }
    }
    for (let i = 0; i < N * N; i++) smooth[i] = Math.min(1, smooth[i] / maxV);
    return { N, grid: smooth };
  }

  function bfSampleDensity(gridObj, nx, ny) {
    if (!gridObj) return 0;
    const gx = Math.min(gridObj.N - 1, Math.max(0, Math.floor(nx * gridObj.N)));
    const gy = Math.min(gridObj.N - 1, Math.max(0, Math.floor(ny * gridObj.N)));
    return gridObj.grid[gy * gridObj.N + gx] || 0;
  }

  function computeFarmingSpots(mask, selectedSpot) {
    if (!bfMapData || !bfMapData.size) return [];
    const mapSize = bfMapData.size;
    const mons = bfMapData.monuments || [];
    const results = [];
    const baseSpot = selectedSpot || getSelectedBuildSpot() || bfTopSpots[0] || null;
    const distFromBase = (wx, wy) => (baseSpot ? Math.round(Math.hypot(wx - baseSpot.wx, wy - baseSpot.wy)) : null);
    const maxQuarryDist = Math.max(1000, Math.round(mapSize * 0.30));
    const maxFarmDist = Math.max(850, Math.round(mapSize * 0.28));

    // 1. Mining Quarries nearby the selected spot
    const nearbyQuarries = [];
    mons.forEach((m) => {
      const t = m.type.toLowerCase();
      if (t.includes('quarry')) {
        const d = distFromBase(m.x, m.y);
        if (d !== null && d > maxQuarryDist) return;
        nearbyQuarries.push({
          kind: 'quarry',
          icon: '🏭',
          color: '#facc15',
          title: m.type,
          detail: t.includes('sulfur') ? 'Passive Sulfur Ore + Stone (needs Diesel)' : t.includes('hqm') ? 'Passive HQM + Metal Ore (needs Diesel)' : 'Passive Stone + Metal (needs Diesel)',
          wx: m.x,
          wy: m.y,
          grid: bfWorldToGrid(m.x, m.y, mapSize),
          distBase: d
        });
      }
    });
    nearbyQuarries.sort((a, b) => (a.distBase ?? 99999) - (b.distBase ?? 99999));
    results.push(...nearbyQuarries);

    // 2. Nearby hotspots from RustMaps / Terrain heatmaps (Nodes, Hemp, Berries)
    const extractPeaks = (gridKey, kind, icon, color, title, detail) => {
      const g = bfHeatmapGrids[gridKey];
      if (!g) return;
      const nearbyPts = [];
      const allPts = [];
      for (let y = 3; y < g.N - 3; y++) {
        for (let x = 3; x < g.N - 3; x++) {
          const val = g.grid[y * g.N + x];
          if (val < 0.22) continue;
          const nx = (x + 0.5) / g.N;
          const ny = (y + 0.5) / g.N;
          if (mask) {
            const mx = Math.min(mask.N - 1, Math.max(0, Math.floor(nx * mask.N)));
            const my = Math.min(mask.N - 1, Math.max(0, Math.floor(ny * mask.N)));
            if (mask.isWater[my * mask.N + mx]) continue;
          }
          const wx = (nx - 0.5) * mapSize;
          const wy = (0.5 - ny) * mapSize;
          const dist = distFromBase(wx, wy);
          const score = baseSpot ? val * (1 - 0.35 * Math.min(1, dist / maxFarmDist)) : val;
          const entry = { wx, wy, val, dist, score };
          allPts.push(entry);
          if (!baseSpot || dist <= maxFarmDist) nearbyPts.push(entry);
        }
      }
      const sourcePts = nearbyPts.length > 0 ? nearbyPts : allPts;
      const maxCount = nearbyPts.length > 0 ? 3 : 1;
      sourcePts.sort((a, b) => {
        if (nearbyPts.length > 0) return b.score - a.score;
        const sa = a.val * 0.65 - (a.dist || 0) / mapSize;
        const sb = b.val * 0.65 - (b.dist || 0) / mapSize;
        return sb - sa;
      });
      const chosen = [];
      const minSep = Math.max(200, mapSize * 0.065);
      for (const p of sourcePts) {
        if (chosen.every((c) => Math.hypot(c.wx - p.wx, c.wy - p.wy) >= minSep)) {
          chosen.push(p);
          results.push({
            kind,
            icon,
            color,
            title: `${title} (${Math.round(p.val * 100)}%${nearbyPts.length === 0 ? ', nearest' : ''})`,
            detail,
            wx: p.wx,
            wy: p.wy,
            grid: bfWorldToGrid(p.wx, p.wy, mapSize),
            distBase: p.dist
          });
          if (chosen.length >= maxCount) break;
        }
      }
    };

    extractPeaks('Nodes', 'ore', '⛏️', '#f59e0b', 'Rich Ore Ridge', 'High Sulfur / Metal / Stone node spawn cluster');
    extractPeaks('Hemp', 'hemp', '🌿', '#4ade80', 'Hemp / Cloth Field', 'Dense wild Hemp spawns (fast early cloth & bags)');
    extractPeaks('Berries', 'berry', '🫐', '#e879f9', 'Berry Tea Valley', 'Dense Berry spawns for Pure Ore & Scrap Teas');

    // 3. Nearby Water Wells (best POI for Jackhammer, Chainsaw, Medical Syringes & Teas)
    const nearbyWells = mons
      .filter((m) => String(m.type || '').toLowerCase().includes('water well'))
      .map((m) => ({
        kind: 'waterwell',
        icon: '🚰',
        color: '#22d3ee',
        title: `${m.type} (Tools & Syringes)`,
        detail: 'NPC Shopkeeper: Jackhammer (~200 Scrap), Chainsaw, Syringes, Teas & Water Pump',
        wx: m.x,
        wy: m.y,
        grid: bfWorldToGrid(m.x, m.y, mapSize),
        distBase: distFromBase(m.x, m.y)
      }))
      .filter((w) => w.distBase === null || w.distBase <= maxQuarryDist)
      .sort((a, b) => (a.distBase ?? 99999) - (b.distBase ?? 99999))
      .slice(0, 2);
    results.push(...nearbyWells);

    return results;
  }

  function bfGetBiomeScore(biomeName, biomePref, playstyle) {
    const b = String(biomeName || 'Forest').toLowerCase();
    if (biomePref && biomePref !== 'any') {
      return b === biomePref ? 100 : 22;
    }
    if (playstyle === 'farm_tea') {
      if (b === 'snow') return 90;
      if (b === 'tundra') return 86;
      if (b === 'forest') return 82;
      if (b === 'jungle') return 68;
      return 60;
    }
    if (b === 'forest') return 92;
    if (b === 'jungle') return 82;
    if (b === 'tundra') return 76;
    if (b === 'snow') return 72;
    return 62;
  }

  function bfEvaluateWorldSpotWithContext(wx, wy, sCtx, allowUnbuildable = false) {
    if (!sCtx || !sCtx.mapSize) return null;
    const {
      mapSize,
      half,
      targetKey,
      playstyle,
      biomePref,
      wantDeepSea,
      wantLowTraffic,
      wantUnderwaterLab,
      wantFarmOre,
      oreGrid,
      hempGrid,
      berryGrid,
      spawnGrid,
      targetMons,
      trafficMons,
      allZergHubs,
      t2Mons,
      supportMons,
      recyclerMons,
      boatHubs,
      underwaterLabs,
      largeOils,
      smallOils,
      mask,
      computeTrafficRisk
    } = sCtx;

    const nx = Math.min(0.999, Math.max(0.001, wx / mapSize + 0.5));
    const ny = Math.min(0.999, Math.max(0.001, 0.5 - wy / mapSize));

    let coastDist = Math.max(0, half * 0.85 - Math.hypot(wx, wy));
    let freshWaterDist = 9999;
    const terrainCheck = bfCheckTerrainFootprint(mask, mapSize, wx, wy);
    const isWaterPx = bfIsPointWater(mask, mapSize, wx, wy);
    if (mask) {
      if (mask.coastDistGrid) {
        coastDist = bfSampleFieldMeters(mask.coastDistGrid, mask.N, mapSize, wx, wy, coastDist);
      }
      if (mask.freshWaterDistGrid) {
        freshWaterDist = bfSampleFieldMeters(mask.freshWaterDistGrid, mask.N, mapSize, wx, wy, 9999);
      }
    }
    const plotCheck = bfIsBasePlotBuildable(wx, wy, 32);

    let buildBlockedReason = '';
    if (isWaterPx || (mask && coastDist < 34) || (!mask && Math.hypot(wx, wy) > half * 0.86)) {
      buildBlockedReason = isWaterPx ? 'Water / underwater' : 'Too close to ocean surf (<34m)';
    } else if (!terrainCheck.buildable) {
      buildBlockedReason = 'Sheer cliff / hazard / steep terrain';
    } else if (!plotCheck.ok) {
      buildBlockedReason = plotCheck.minClearance <= 0 ? 'Inside Monument No-Build zone' : `Too close to monument (${Math.max(0, plotCheck.minClearance)}m)`;
    }
    if (!allowUnbuildable && buildBlockedReason) return null;

    let targetDist = Infinity;
    let nearestTarget = null;
    for (const tm of targetMons) {
      const d = Math.hypot(wx - tm.x, wy - tm.y);
      if (d < targetDist) {
        targetDist = d;
        nearestTarget = tm;
      }
    }
    let targetScore = 50;
    if (nearestTarget) {
      if (bfIsOffshoreTarget(nearestTarget.type)) {
        const offshoreProx = targetDist <= 750 ? 100 : Math.max(0, 100 - ((targetDist - 750) / (mapSize * 0.45)) * 100);
        const launchCoast =
          coastDist <= 160
            ? 100
            : coastDist <= 380
              ? Math.max(25, 100 - ((coastDist - 160) / 220) * 75)
              : Math.max(0, 25 - ((coastDist - 380) / 400) * 25);
        targetScore = offshoreProx * 0.65 + launchCoast * 0.35;
      } else if (targetDist < 200) {
        targetScore = Math.max(55, 80 + ((targetDist - 140) / 60) * 20);
      } else if (targetDist <= 340) {
        targetScore = 100;
      } else if (targetDist <= 500) {
        targetScore = 100 - ((targetDist - 340) / 160) * 14;
      } else {
        targetScore = Math.max(0, 86 - ((targetDist - 500) / (mapSize * 0.34)) * 86);
      }
    }

    let nearestBoat = null;
    let boatDist = Infinity;
    for (const bh of boatHubs) {
      const d = Math.hypot(wx - bh.x, wy - bh.y);
      if (d < boatDist) {
        boatDist = d;
        nearestBoat = bh;
      }
    }
    let deepSeaScore = 50;
    if (wantDeepSea || playstyle === 'ocean_oil') {
      const coastPts =
        coastDist <= 220
          ? 100
          : coastDist <= 420
            ? 80 - ((coastDist - 220) / 200) * 25
            : Math.max(0, 55 - ((coastDist - 420) / 600) * 55);
      const boatPts = nearestBoat
        ? boatDist <= 750
          ? 100
          : Math.max(15, 100 - ((boatDist - 750) / 1200) * 85)
        : 50;
      deepSeaScore = coastPts * 0.68 + boatPts * 0.32;
    }

    const filterTraffic = computeTrafficRisk(wx, wy, nx, ny, trafficMons);
    const lowTrafficScore = filterTraffic.safetyScore;

    const oreDensity = oreGrid ? bfSampleDensity(oreGrid, nx, ny) : 0.45;
    const hempDensity = hempGrid ? bfSampleDensity(hempGrid, nx, ny) : 0.45;
    const berryDensity = berryGrid ? bfSampleDensity(berryGrid, nx, ny) : 0.45;
    const oreScore = Math.round(oreDensity * 100);
    const hempScore = Math.round(hempDensity * 100);
    const berryScore = Math.round(berryDensity * 100);
    const resourceTrifecta =
      playstyle === 'farm_tea'
        ? oreScore * 0.45 + hempScore * 0.25 + berryScore * 0.30
        : playstyle === 'pvp_monument'
          ? oreScore * 0.70 + hempScore * 0.20 + berryScore * 0.10
          : oreScore * 0.50 + hempScore * 0.30 + berryScore * 0.20;

    let nearestRecycler = null;
    let nearestRecyclerDist = Infinity;
    let bestRecScore = 30;
    for (const rm of recyclerMons) {
      const d = Math.hypot(wx - rm.x, wy - rm.y);
      const prox = d >= 160 && d <= 380 ? 100 : d < 160 ? 78 : Math.max(0, 100 - ((d - 380) / 760) * 100);
      const multiBoost = rm.recCount >= 2 ? 1.08 : 1.0;
      const safeMult = rm.isSafe ? 0.90 : 1.0;
      const sc = Math.min(100, prox * multiBoost * safeMult);
      if (sc > bestRecScore) bestRecScore = sc;
      if (d < nearestRecyclerDist) {
        nearestRecyclerDist = d;
        nearestRecycler = rm;
      }
    }

    let nearestLab = null;
    let labDist = Infinity;
    for (const ul of underwaterLabs) {
      const d = Math.hypot(wx - ul.x, wy - ul.y);
      if (d < labDist) {
        labDist = d;
        nearestLab = ul;
      }
    }
    let largeOilDist = Infinity;
    for (const lo of largeOils) {
      const d = Math.hypot(wx - lo.x, wy - lo.y);
      if (d < largeOilDist) largeOilDist = d;
    }
    let smallOilDist = Infinity;
    for (const so of smallOils) {
      const d = Math.hypot(wx - so.x, wy - so.y);
      if (d < smallOilDist) smallOilDist = d;
    }
    const offshoreOilScore =
      Math.min(largeOilDist, smallOilDist) < 99999
        ? Math.max(0, 100 - (Math.max(0, Math.min(largeOilDist, smallOilDist) - 450) / 1400) * 100)
        : 40;
    const labScore =
      nearestLab && labDist < 99999 ? Math.max(0, 100 - (Math.max(0, labDist - 350) / 1200) * 100) : 35;
    const labBonus = wantUnderwaterLab && nearestLab && labDist <= 1400 ? (1 - labDist / 1400) * (playstyle === 'ocean_oil' ? 14 : 9) : 0;

    let bestProgScore = t2Mons.length > 0 ? 0 : 50;
    let bestProgMon = null;
    let bestProgDist = Infinity;
    for (const pm of t2Mons) {
      const d = Math.hypot(wx - pm.x, wy - pm.y);
      const distPts =
        d >= 200 && d <= 360
          ? 100
          : d < 200
            ? Math.max(55, 80 + ((d - 140) / 60) * 20)
            : d <= 480
              ? 100 - ((d - 360) / 120) * 15
              : Math.max(0, 85 - ((d - 480) / (mapSize * 0.26)) * 85);
      const weighted = distPts * pm.progW;
      if (weighted > bestProgScore) {
        bestProgScore = weighted;
        bestProgMon = pm;
        bestProgDist = d;
      }
    }
    let nearestSupport = null;
    let supportDist = Infinity;
    for (const sm of supportMons) {
      const d = Math.hypot(wx - sm.x, wy - sm.y);
      if (d < supportDist) {
        supportDist = d;
        nearestSupport = sm;
      }
    }
    const supportBonus = nearestSupport && supportDist <= 600 ? (1 - supportDist / 600) * 8 : 0;
    const cardLoopBonus =
      nearestSupport && supportDist <= 750 && bestProgMon && bestProgDist <= 750 ? 4.5 : 0;

    const biome = mask ? bfGetBiomeLabel(mask, mapSize, wx, wy) : '';
    const biomeScore = bfGetBiomeScore(biome, biomePref, playstyle);
    const freshWaterScore =
      freshWaterDist <= 200 ? 100 : freshWaterDist <= 450 ? 78 : Math.max(20, 78 - ((freshWaterDist - 450) / 600) * 58);

    const zergTraffic = computeTrafficRisk(wx, wy, nx, ny, allZergHubs);
    const stealthSafety = zergTraffic.safetyScore;
    const resScore = oreDensity * 52 + hempDensity * 28 + berryDensity * 20;
    const edgeStealthPts = coastDist <= 460 ? 100 : Math.max(25, 100 - ((coastDist - 460) / 800) * 75);
    const stealthLabBonus = nearestLab && labDist <= 1200 ? (1 - labDist / 1200) * 5 : 0;
    const stealthTotal = Math.min(
      100,
      Math.round(
        stealthSafety * 0.34 +
          bestProgScore * 0.30 +
          resScore * 0.19 +
          edgeStealthPts * 0.08 +
          terrainCheck.flatnessScore * 0.05 +
          biomeScore * 0.04 +
          supportBonus +
          stealthLabBonus
      )
    );

    const waterfrontPts =
      coastDist <= 95
        ? 100
        : coastDist <= 145
          ? 100 - ((coastDist - 95) / 50) * 18
          : coastDist <= 220
            ? 82 - ((coastDist - 145) / 75) * 42
            : Math.max(0, 40 - ((coastDist - 220) / 300) * 40);
    const coastBoatPts = nearestBoat
      ? boatDist <= 550
        ? 100
        : Math.max(15, 100 - ((boatDist - 550) / 1100) * 85)
      : 50;
    const hasOffshoreMons = underwaterLabs.length > 0 || largeOils.length > 0 || smallOils.length > 0;
    const offshoreAccessPts = hasOffshoreMons
      ? Math.max(labScore, offshoreOilScore) * 0.65 + ((labScore + offshoreOilScore) / 2) * 0.35
      : Math.max(55, bestProgScore * 0.85);
    const spawnDensity = spawnGrid ? bfSampleDensity(spawnGrid, nx, ny) : 0;
    const coastSafety = Math.max(0, Math.min(100, stealthSafety - spawnDensity * 22));
    const coastTotal = Math.min(
      100,
      Math.round(
        waterfrontPts * 0.24 +
          offshoreAccessPts * 0.22 +
          coastBoatPts * 0.16 +
          coastSafety * 0.14 +
          bestRecScore * 0.10 +
          resScore * 0.08 +
          terrainCheck.flatnessScore * 0.06
      )
    );

    const hasFreshWater = Boolean(mask?.freshWaterDistGrid);
    const farmWaterPts = hasFreshWater ? freshWaterScore : terrainCheck.flatnessScore;
    const farmResPts = oreScore * 0.42 + hempScore * 0.28 + berryScore * 0.30;
    const farmTotal = Math.min(
      100,
      Math.round(
        farmWaterPts * 0.26 +
          farmResPts * 0.36 +
          terrainCheck.flatnessScore * 0.14 +
          stealthSafety * 0.14 +
          bestRecScore * 0.10
      )
    );

    let wTarget = nearestTarget ? 0.24 : 0;
    let wDeep = wantDeepSea ? 0.12 : 0.03;
    let wTraffic = wantLowTraffic ? 0.24 : 0.08;
    let wRes = wantFarmOre ? 0.17 : 0.08;
    let wRec = 0.12;
    let wBiome = biomePref !== 'any' ? 0.16 : 0.07;
    let wFlat = 0.08;
    let wFresh = 0.02;
    let wOffshore = 0;

    if (playstyle === 'farm_tea') {
      wTarget = nearestTarget ? 0.14 : 0;
      wDeep = wantDeepSea ? 0.06 : 0.02;
      wTraffic = wantLowTraffic ? 0.16 : 0.06;
      wRes = wantFarmOre ? 0.34 : 0.22;
      wRec = 0.10;
      wBiome = biomePref !== 'any' ? 0.16 : 0.08;
      wFlat = 0.13;
      wFresh = mask?.freshWaterDistGrid ? 0.12 : 0.02;
    } else if (playstyle === 'pvp_monument') {
      wTarget = nearestTarget ? 0.40 : 0;
      wDeep = wantDeepSea ? 0.08 : 0.02;
      wTraffic = wantLowTraffic ? 0.08 : 0.02;
      wRes = wantFarmOre ? 0.16 : 0.09;
      wRec = 0.18;
      wBiome = biomePref !== 'any' ? 0.14 : 0.04;
      wFlat = 0.10;
    } else if (playstyle === 'ocean_oil') {
      wTarget = nearestTarget ? 0.18 : 0;
      wDeep = 0.32;
      wTraffic = wantLowTraffic ? 0.12 : 0.05;
      wRes = wantFarmOre ? 0.10 : 0.05;
      wRec = 0.08;
      wBiome = biomePref !== 'any' ? 0.12 : 0.03;
      wFlat = 0.05;
      wOffshore = 0.22;
    }

    const offshoreCombined = labScore * 0.55 + offshoreOilScore * 0.45;
    const wSum = wTarget + wDeep + wTraffic + wRes + wRec + wBiome + wFlat + wFresh + wOffshore || 1;
    const total = Math.min(
      100,
      Math.round(
        (targetScore * wTarget +
          deepSeaScore * wDeep +
          lowTrafficScore * wTraffic +
          resourceTrifecta * wRes +
          bestRecScore * wRec +
          biomeScore * wBiome +
          terrainCheck.flatnessScore * wFlat +
          freshWaterScore * wFresh +
          offshoreCombined * wOffshore) /
          wSum +
          labBonus +
          cardLoopBonus
      )
    );

    const grid = bfWorldToGrid(wx, wy, mapSize);
    const subGrid = bfWorldToSubGrid(wx, wy, mapSize);

    const verdictParts = [];
    if (terrainCheck.flatnessScore >= 78 && biome) verdictParts.push(`Flat ${biome}`);
    else if (biome) verdictParts.push(biome);
    if (nearestTarget && targetDist < 99999) verdictParts.push(`${Math.round(targetDist)}m to ${nearestTarget.type}`);
    if (nearestRecycler && nearestRecyclerDist <= 650) {
      verdictParts.push(`${Math.round(nearestRecyclerDist)}m ${nearestRecycler.type} (${nearestRecycler.recCount}× Rec)`);
    }
    const highResTags = [];
    if (oreScore >= 60) highResTags.push('Ore');
    if (hempScore >= 60) highResTags.push('Hemp');
    if (berryScore >= 60) highResTags.push('Berries');
    if (highResTags.length) verdictParts.push(`Rich ${highResTags.join('/')}`);
    if (freshWaterDist <= 220) verdictParts.push('Fresh Water');

    return {
      wx,
      wy,
      nx,
      ny,
      grid,
      subGrid,
      biome,
      buildBlockedReason,
      score: total,
      stealthScore: stealthTotal,
      stealthSafety: Math.round(stealthSafety),
      coastScore: coastTotal,
      coastSafety: Math.round(coastSafety),
      farmScore: farmTotal,
      bestRecScore,
      bestProgDist: Math.round(bestProgDist),
      bestProgName: bestProgMon?.type || 'No T2 on map',
      supportDist: Math.round(supportDist),
      supportName: nearestSupport && supportDist <= 650 ? nearestSupport.type : '',
      stealthTrafficDist: Math.round(zergTraffic.minTrafficDist),
      stealthTrafficName: zergTraffic.nearestTraffic?.type || 'None',
      targetScore: Math.round(targetScore),
      deepSeaScore: Math.round(deepSeaScore),
      lowTrafficScore: Math.round(lowTrafficScore),
      oreScore,
      hempScore,
      berryScore,
      recyclerName: nearestRecycler?.type || '',
      recyclerDist: Math.round(nearestRecyclerDist),
      recyclerCount: nearestRecycler?.recCount || 0,
      freshWaterDist: Math.round(freshWaterDist),
      flatnessScore: terrainCheck.flatnessScore,
      noBuildClearance: plotCheck.minClearance,
      targetDist: Math.round(targetDist),
      targetName: nearestTarget?.type || targetKey,
      coastDist: Math.round(coastDist),
      boatDist: Math.round(boatDist),
      boatName: nearestBoat?.type || 'Coast',
      minTrafficDist: Math.round(filterTraffic.minTrafficDist),
      nearestTrafficName: filterTraffic.nearestTraffic?.type || 'None',
      labDist: Math.round(labDist),
      labName: nearestLab?.type || '',
      labRedCard: nearestLab ? nearestLab.hasRedKeycard : null,
      largeOilDist: Math.round(largeOilDist),
      smallOilDist: Math.round(smallOilDist),
      verdict: verdictParts.slice(0, 4).join(' • ')
    };
  }

  function bfBuildScoringContext() {
    if (!bfMapData || !bfMapData.size) return null;
    const mapSize = bfMapData.size;
    const half = mapSize / 2;
    const mons = bfMapData.monuments || [];

    const targetKey = document.getElementById('bfTargetMonumentSelect')?.value || 'powerplant';
    const playstyle = document.getElementById('bfPlaystyleSelect')?.value || 'solo_stealth';
    const biomePref = document.getElementById('bfBiomePrefSelect')?.value || 'any';
    const wantDeepSea = Boolean(document.getElementById('bfDeepSeaCb')?.checked);
    const wantLowTraffic = Boolean(document.getElementById('bfLowTrafficCb')?.checked);
    const wantUnderwaterLab = Boolean(document.getElementById('bfUnderwaterLabCb')?.checked);
    const wantFarmOre = Boolean(document.getElementById('bfFarmOreCb')?.checked);
    const oreGrid = bfHeatmapGrids.Nodes || null;
    const hempGrid = bfHeatmapGrids.Hemp || null;
    const berryGrid = bfHeatmapGrids.Berries || null;
    const spawnGrid = bfHeatmapGrids.PlayerSpawns || null;

    const targetMons = bfCustomTargetMonument
      ? [bfCustomTargetMonument]
      : mons.filter((m) => bfMatchesTarget(m.type, targetKey));
    const trafficMons = bfCustomTargetMonument
      ? mons.filter((m) => bfIsHighTraffic(m.type) && Math.hypot(m.x - bfCustomTargetMonument.x, m.y - bfCustomTargetMonument.y) > 20)
      : mons.filter((m) => bfIsHighTraffic(m.type) && !bfMatchesTarget(m.type, targetKey));
    const allZergHubs = mons.filter((m) => bfIsZergHub(m.type));
    const t2Mons = mons
      .map((m) => ({ ...m, progW: bfTier2ProgWeight(m.type) }))
      .filter((m) => m.progW > 0);
    const supportMons = mons.filter((m) => bfIsTier01Support(m.type));
    const recyclerMons = mons
      .map((m) => {
        const t = String(m.type || '').toLowerCase();
        const rule = typeof BF_MONUMENT_STYLE_RULES !== 'undefined' ? BF_MONUMENT_STYLE_RULES.find((r) => t.includes(r.match)) : null;
        return rule && rule.rec > 0 ? { ...m, recCount: rule.rec, isSafe: rule.safe } : null;
      })
      .filter(Boolean);
    const boatHubs = mons.filter((m) => bfIsBoatHub(m.type));
    const underwaterLabs = mons.filter((m) => String(m.type || '').toLowerCase().includes('underwater lab'));
    const largeOils = mons.filter((m) => {
      const t = String(m.type || '').toLowerCase();
      return t.includes('large oil') || t.includes('oilrig_large');
    });
    const smallOils = mons.filter((m) => {
      const t = String(m.type || '').toLowerCase();
      return t.includes('small oil') || t.includes('oilrig_small') || (t.includes('oil rig') && !t.includes('large'));
    });

    const mask =
      bfLandMask && bfLandMask._srcImg === bfLoadedImage && bfLandMask._mapSize === mapSize
        ? bfLandMask
        : bfLoadedImage
          ? bfBuildLandMask(bfLoadedImage, mapSize, mons)
          : null;
    if (mask) bfLandMask = mask;
    if (!bfNoBuildColliders.spheres.length && !bfNoBuildColliders.boxes.length && !bfNoBuildColliders.fallback.length) {
      bfPrepareNoBuildData(bfMapData);
    }

    const computeTrafficRisk = (wx, wy, nx, ny, trafficList) => {
      let minDist = Infinity;
      let nearest = null;
      let penalty = 0;
      for (const hm of trafficList) {
        const d = Math.hypot(wx - hm.x, wy - hm.y);
        if (d < minDist) {
          minDist = d;
          nearest = hm;
        }
        const tLower = String(hm.type || '').toLowerCase();
        const isSevere =
          (tLower.includes('outpost') && !tLower.includes('mining')) ||
          tLower.includes('launch') ||
          tLower.includes('silo') ||
          tLower.includes('military tunnel') ||
          tLower.includes('excavator');
        const dangerR = isSevere ? 950 : 750;
        const peak = isSevere ? 68 : 48;
        if (d < dangerR) {
          penalty += (1 - Math.pow(d / dangerR, 2.2)) * peak;
        }
      }
      const centerDist = Math.hypot(wx, wy);
      if (centerDist < half * 0.36) {
        penalty += 22 * (1 - centerDist / (half * 0.36));
      }
      if (spawnGrid) {
        penalty += bfSampleDensity(spawnGrid, nx, ny) * 18;
      }
      return {
        safetyScore: Math.max(0, Math.min(100, 100 - penalty)),
        minTrafficDist: minDist,
        nearestTraffic: nearest
      };
    };

    return {
      mapSize,
      half,
      targetKey,
      playstyle,
      biomePref,
      wantDeepSea,
      wantLowTraffic,
      wantUnderwaterLab,
      wantFarmOre,
      oreGrid,
      hempGrid,
      berryGrid,
      spawnGrid,
      targetMons,
      trafficMons,
      allZergHubs,
      t2Mons,
      supportMons,
      recyclerMons,
      boatHubs,
      underwaterLabs,
      largeOils,
      smallOils,
      mask,
      computeTrafficRisk
    };
  }

  function bfEvaluateCustomWorldPoint(wx, wy) {
    const sCtx = bfLastScoringCtx || bfBuildScoringContext();
    if (!sCtx) return null;
    const res = bfEvaluateWorldSpotWithContext(wx, wy, sCtx, true);
    if (!res) return null;
    return {
      ...res,
      isInspected: true
    };
  }

  function computeRecommendedBuildSpots() {
    if (!bfMapData || !bfMapData.size) {
      bfStealthBest = null;
      bfCoastBest = null;
      bfFarmBest = null;
      bfLastScoringCtx = null;
      return [];
    }
    const sCtx = bfBuildScoringContext();
    bfLastScoringCtx = sCtx;
    const { mapSize } = sCtx;

    const STEP_G = 104;
    const candidates = [];

    for (let gy = 2; gy < STEP_G - 2; gy++) {
      for (let gx = 2; gx < STEP_G - 2; gx++) {
        const nx = (gx + 0.5) / STEP_G;
        const ny = (gy + 0.5) / STEP_G;
        const wx = (nx - 0.5) * mapSize;
        const wy = (0.5 - ny) * mapSize;
        const cand = bfEvaluateWorldSpotWithContext(wx, wy, sCtx, false);
        if (cand) candidates.push(cand);
      }
    }

    candidates.sort((a, b) => b.score - a.score);

    // Pick Top 5 spatially distinct spots (spread cleanly across the map)
    const picked = [];
    const minSep = Math.max(320, mapSize * 0.11);
    for (const c of candidates) {
      if (picked.every((p) => Math.hypot(p.wx - c.wx, p.wy - c.wy) >= minSep)) {
        picked.push(c);
        if (picked.length >= 5) break;
      }
    }

    // Pick Best Overall "Under the Radar" spot, ensuring it stays distinct from #1 when alternatives exist
    const stealthSorted = [...candidates].sort((a, b) => b.stealthScore - a.stealthScore);
    const stealthCand =
      stealthSorted.find((c) => !picked[0] || Math.hypot(c.wx - picked[0].wx, c.wy - picked[0].wy) >= 240) ||
      stealthSorted[0] ||
      null;
    bfStealthBest = stealthCand
      ? {
          ...stealthCand,
          score: stealthCand.stealthScore,
          lowTrafficScore: stealthCand.stealthSafety,
          targetDist: stealthCand.bestProgDist,
          targetName: stealthCand.bestProgName,
          minTrafficDist: stealthCand.stealthTrafficDist,
          nearestTrafficName: stealthCand.stealthTrafficName
        }
      : null;

    // Pick Best Coastline Base spot near ocean shoreline with Boat/Sub + Offshore Oil/Lab access
    const tightCoast = candidates.filter((c) => c.coastDist <= 165);
    const coastPool = tightCoast.length ? tightCoast : candidates.filter((c) => c.coastDist <= 260);
    const coastSorted = [...(coastPool.length ? coastPool : candidates)].sort((a, b) => b.coastScore - a.coastScore);
    const bestCoastScore = coastSorted[0]?.coastScore ?? 0;
    const coastCand =
      coastSorted.find(
        (c) =>
          c.coastScore >= bestCoastScore - 4 &&
          (!picked[0] || Math.hypot(c.wx - picked[0].wx, c.wy - picked[0].wy) >= 200) &&
          (!bfStealthBest || Math.hypot(c.wx - bfStealthBest.wx, c.wy - bfStealthBest.wy) >= 200)
      ) ||
      coastSorted[0] ||
      null;

    if (coastCand) {
      const coastVerdictParts = [
        `${coastCand.coastDist}m Waterfront${coastCand.flatnessScore >= 75 && coastCand.biome ? ` (${coastCand.biome})` : ''}`
      ];
      if (coastCand.boatDist < 99999) {
        coastVerdictParts.push(`${coastCand.boatDist}m ${coastCand.boatName}`);
      }
      const offshoreTargets = [];
      if (coastCand.labDist < 99999) offshoreTargets.push({ d: coastCand.labDist, label: 'Underwater Lab' });
      if (coastCand.largeOilDist < 99999) offshoreTargets.push({ d: coastCand.largeOilDist, label: 'Large Oil' });
      if (coastCand.smallOilDist < 99999) offshoreTargets.push({ d: coastCand.smallOilDist, label: 'Small Oil' });
      offshoreTargets.sort((a, b) => a.d - b.d);
      if (offshoreTargets.length) {
        coastVerdictParts.push(`${offshoreTargets[0].d}m ${offshoreTargets[0].label}`);
      }
      if (coastCand.recyclerName && coastCand.recyclerDist <= 700 && coastCand.recyclerName !== coastCand.boatName) {
        coastVerdictParts.push(`${coastCand.recyclerDist}m ${coastCand.recyclerName} (${coastCand.recyclerCount}× Rec)`);
      }
      const coastResTags = [];
      if (coastCand.oreScore >= 60) coastResTags.push('Ore');
      if (coastCand.hempScore >= 60) coastResTags.push('Hemp');
      if (coastCand.berryScore >= 60) coastResTags.push('Berries');
      if (coastResTags.length) coastVerdictParts.push(`Rich ${coastResTags.join('/')}`);

      bfCoastBest = {
        ...coastCand,
        isCoastBest: true,
        score: coastCand.coastScore,
        lowTrafficScore: coastCand.coastSafety,
        targetDist: coastCand.boatDist < 99999 ? coastCand.boatDist : coastCand.bestProgDist,
        targetName: coastCand.boatDist < 99999 ? coastCand.boatName : coastCand.bestProgName,
        minTrafficDist: coastCand.stealthTrafficDist,
        nearestTrafficName: coastCand.stealthTrafficName,
        verdict: coastVerdictParts.slice(0, 4).join(' • ')
      };
    } else {
      bfCoastBest = null;
    }

    // Pick Best Tea / Farm Base (fresh water + Ore/Hemp/Berries trifecta + flat compound space)
    const freshPool = candidates.filter((c) => c.freshWaterDist <= 280);
    const farmSorted = [...(freshPool.length ? freshPool : candidates)].sort((a, b) => b.farmScore - a.farmScore);
    const topFarmScore = farmSorted[0]?.farmScore ?? 0;
    const farmCand =
      farmSorted.find(
        (c) =>
          c.farmScore >= topFarmScore - 4 &&
          (!picked[0] || Math.hypot(c.wx - picked[0].wx, c.wy - picked[0].wy) >= 200) &&
          (!bfStealthBest || Math.hypot(c.wx - bfStealthBest.wx, c.wy - bfStealthBest.wy) >= 200) &&
          (!bfCoastBest || Math.hypot(c.wx - bfCoastBest.wx, c.wy - bfCoastBest.wy) >= 200)
      ) ||
      farmSorted[0] ||
      null;

    if (farmCand) {
      const farmVerdictParts = [];
      if (farmCand.freshWaterDist <= 320) farmVerdictParts.push(`Fresh Water ${farmCand.freshWaterDist}m`);
      if (farmCand.flatnessScore >= 75 && farmCand.biome) farmVerdictParts.push(`Flat ${farmCand.biome}`);
      else if (farmCand.biome) farmVerdictParts.push(farmCand.biome);
      const resTags = [];
      if (farmCand.oreScore >= 55) resTags.push('Ore');
      if (farmCand.hempScore >= 55) resTags.push('Hemp');
      if (farmCand.berryScore >= 55) resTags.push('Berries');
      if (resTags.length) farmVerdictParts.push(`Rich ${resTags.join('/')}`);
      if (farmCand.recyclerName && farmCand.recyclerDist <= 700) {
        farmVerdictParts.push(`${farmCand.recyclerDist}m ${farmCand.recyclerName}`);
      } else if (farmCand.bestProgDist < 99999) {
        farmVerdictParts.push(`${farmCand.bestProgDist}m ${farmCand.bestProgName}`);
      }

      bfFarmBest = {
        ...farmCand,
        isFarmBest: true,
        score: farmCand.farmScore,
        lowTrafficScore: farmCand.stealthSafety,
        targetDist: farmCand.bestProgDist,
        targetName: farmCand.bestProgName,
        minTrafficDist: farmCand.stealthTrafficDist,
        nearestTrafficName: farmCand.stealthTrafficName,
        verdict: farmVerdictParts.slice(0, 4).join(' • ')
      };
    } else {
      bfFarmBest = null;
    }

    return picked;
  }

  // Enriched monument metadata (tiers, recyclers, keycards, safe zones, vending) from Rust bundle data
  const BF_MONUMENT_STYLE_RULES = [
    // Tier 3 & Zerg Hubs
    { match: 'launch site', icon: '🚀', label: 'Launch Site', color: '#ef4444', r: 6, tier: 3, rec: 1, cards: 'Green + Red', safe: false, vend: 0 },
    { match: 'missile silo', icon: '☢️', label: 'Missile Silo', color: '#ef4444', r: 6, tier: 3, rec: 0, cards: 'Red', safe: false, vend: 0 },
    { match: 'military tunnel', icon: '🪖', label: 'Mil. Tunnels', color: '#ef4444', r: 6, tier: 3, rec: 1, cards: 'Green + Blue + Red', safe: false, vend: 0 },
    { match: 'excavator', icon: '🏗️', label: 'Excavator', color: '#ef4444', r: 6, tier: 3, rec: 1, cards: 'None (Diesel)', safe: false, vend: 0 },
    { match: 'large oil', icon: '🛢️', label: 'Large Oil', color: '#ef4444', r: 6, tier: 3, rec: 0, cards: 'Green + Blue + Red', safe: false, vend: 0 },
    { match: 'oilrig_large', icon: '🛢️', label: 'Large Oil', color: '#ef4444', r: 6, tier: 3, rec: 0, cards: 'Green + Blue + Red', safe: false, vend: 0 },
    { match: 'small oil', icon: '🛢️', label: 'Small Oil', color: '#f97316', r: 5.5, tier: 2, rec: 0, cards: 'Green + Blue + Red', safe: false, vend: 0 },
    { match: 'oil rig', icon: '🛢️', label: 'Small Oil', color: '#f97316', r: 5.5, tier: 2, rec: 0, cards: 'Green + Blue + Red', safe: false, vend: 0 },
    { match: 'oilrig', icon: '🛢️', label: 'Small Oil', color: '#f97316', r: 5.5, tier: 2, rec: 0, cards: 'Green + Blue + Red', safe: false, vend: 0 },
    { match: 'outpost', icon: '🛡️', label: 'Outpost', color: '#22c55e', r: 6, tier: 0, rec: 3, cards: 'None', safe: true, vend: 7 },
    { match: 'bandit', icon: '🏴‍☠️', label: 'Bandit Camp', color: '#22c55e', r: 6, tier: 0, rec: 2, cards: 'None', safe: true, vend: 4 },
    // Tier 2 Monuments
    { match: 'water treatment', icon: '💧', label: 'Water Treat.', color: '#fb923c', r: 5.5, tier: 2, rec: 1, cards: 'Blue (→ Red)', safe: false, vend: 0 },
    { match: 'powerplant', icon: '⚡', label: 'Power Plant', color: '#fb923c', r: 5.5, tier: 2, rec: 2, cards: 'Green + Blue (→ Red)', safe: false, vend: 0 },
    { match: 'power plant', icon: '⚡', label: 'Power Plant', color: '#fb923c', r: 5.5, tier: 2, rec: 2, cards: 'Green + Blue (→ Red)', safe: false, vend: 0 },
    { match: 'train yard', icon: '🚂', label: 'Train Yard', color: '#fb923c', r: 5.5, tier: 2, rec: 1, cards: 'Green + Blue (→ Red)', safe: false, vend: 0 },
    { match: 'trainyard', icon: '🚂', label: 'Train Yard', color: '#fb923c', r: 5.5, tier: 2, rec: 1, cards: 'Green + Blue (→ Red)', safe: false, vend: 0 },
    { match: 'airfield', icon: '✈️', label: 'Airfield', color: '#fb923c', r: 5.5, tier: 2, rec: 2, cards: 'Green + Blue (→ Red)', safe: false, vend: 0 },
    { match: 'apartments', icon: '🏢', label: 'Apartments', color: '#fb923c', r: 5.5, tier: 2, rec: 1, cards: 'Green + Blue', safe: false, vend: 0 },
    { match: 'sphere tank', icon: '🔵', label: 'The Dome', color: '#fb923c', r: 5, tier: 2, rec: 1, cards: 'Green (→ Blue)', safe: false, vend: 0 },
    { match: 'arctic research', icon: '❄️', label: 'Arctic Base', color: '#fb923c', r: 5.5, tier: 2, rec: 1, cards: 'Blue (→ Red)', safe: false, vend: 0 },
    { match: 'military base', icon: '🪖', label: 'Aband. Mil.', color: '#fb923c', r: 5, tier: 2, rec: 0, cards: 'None (MLRS)', safe: false, vend: 0 },
    { match: 'abandoned military', icon: '🪖', label: 'Aband. Mil.', color: '#fb923c', r: 5, tier: 2, rec: 0, cards: 'None (MLRS)', safe: false, vend: 0 },
    // Boat Hubs & Ocean
    { match: 'fishing village', icon: '⚓', label: 'Fishing', color: '#2dd4bf', r: 5, tier: 0, rec: 0, cards: 'None (Boat Vendor)', safe: true, vend: 1 },
    { match: 'harbor', icon: '⚓', label: 'Harbor', color: '#2dd4bf', r: 5, tier: 1, rec: 1, cards: 'Green (→ Blue)', safe: false, vend: 0 },
    { match: 'ferry', icon: '⛴️', label: 'Ferry', color: '#2dd4bf', r: 5, tier: 1, rec: 1, cards: 'Spawns Free Green + (Green → Blue)', safe: false, vend: 0 },
    { match: 'underwater lab', icon: '🔬', label: 'Underwater Lab', color: '#38bdf8', r: 4.5, tier: 2, rec: 0, cards: 'Green + Blue (+ Red*)', safe: false, vend: 0 },
    // Tier 0/1 & Support Monuments
    { match: 'sewer branch', icon: '🟢', label: 'Sewer Branch', color: '#a3e635', r: 5, tier: 1, rec: 2, cards: 'Green (→ Blue)', safe: false, vend: 0 },
    { match: 'satellite', icon: '📡', label: 'Satellite', color: '#a3e635', r: 5, tier: 1, rec: 1, cards: 'Green (→ Blue)', safe: false, vend: 0 },
    { match: 'radtown', icon: '☢️', label: 'Radtown', color: '#a3e635', r: 5, tier: 1, rec: 1, cards: 'Green (→ Blue)', safe: false, vend: 0 },
    { match: 'ziggurat', icon: '🛕', label: 'Ziggurat', color: '#a3e635', r: 5, tier: 1, rec: 1, cards: 'None (Jungle Crates)', safe: false, vend: 0 },
    { match: 'junkyard', icon: '♻️', label: 'Junkyard', color: '#a3e635', r: 4.5, tier: 0, rec: 1, cards: 'Spawns Free Green', safe: false, vend: 0 },
    { match: 'ranch', icon: '🐎', label: 'Ranch', color: '#22c55e', r: 4.5, tier: 0, rec: 0, cards: 'None (Horse Vendor)', safe: true, vend: 2 },
    { match: 'large barn', icon: '🐎', label: 'Large Barn', color: '#22c55e', r: 4.5, tier: 0, rec: 0, cards: 'None (Horse Vendor)', safe: true, vend: 2 },
    { match: 'lighthouse', icon: '🗼', label: 'Lighthouse', color: '#94a3b8', r: 4, tier: 0, rec: 1, cards: 'Spawns Free Green', safe: false, vend: 0 },
    { match: 'supermarket', icon: '🛒', label: 'Market', color: '#94a3b8', r: 4, tier: 0, rec: 1, cards: 'Spawns Free Green', safe: false, vend: 0 },
    { match: 'gas station', icon: '⛽', label: "Oxum's", color: '#94a3b8', r: 4, tier: 0, rec: 1, cards: 'Spawns Free Green', safe: false, vend: 0 },
    { match: 'warehouse', icon: '📦', label: 'Mining Outpost', color: '#94a3b8', r: 4, tier: 0, rec: 1, cards: 'None (No Green Card)', safe: false, vend: 0 },
    { match: 'quarry', icon: '🏭', label: null, color: '#fbbf24', r: 4.5, tier: 1, rec: 0, cards: 'Diesel', safe: false, vend: 0 },
    { match: 'water well', icon: '🚰', label: 'Water Well', color: '#22d3ee', r: 4.5, tier: 0, rec: 0, cards: 'None', safe: false, vend: 1 }
  ];

  function bfGetMonumentVisual(m, targetKey) {
    const raw = String(m?.type || m || '');
    const t = raw.toLowerCase();
    if (t.includes('cave')) return null;
    const matchedRule = BF_MONUMENT_STYLE_RULES.find((rule) => t.includes(rule.match)) || null;
    if (bfMatchesTarget(raw, targetKey)) {
      return { color: '#38bdf8', short: `⚡ ${raw}`, r: 6.5, isMajor: true, meta: matchedRule };
    }
    if (t.includes('underwater lab')) {
      const redTag = m?.hasRedKeycard === true ? ' 🔴' : m?.hasRedKeycard === false ? ' (No Red)' : '';
      return { color: '#38bdf8', short: `🔬 Lab${redTag}`, r: 5.5, isMajor: true, meta: matchedRule };
    }
    if (matchedRule) {
      const name = matchedRule.label || raw.replace(' A', '').replace(' B', '').replace(' C', '');
      const isMajor = bfIsHighTraffic(raw) || bfIsBoatHub(raw) || bfTier2ProgWeight(raw) > 0 || t.includes('oil') || t.includes('water well');
      return { color: matchedRule.color, short: `${matchedRule.icon} ${name}`, r: matchedRule.r, isMajor, meta: matchedRule };
    }
    return null;
  }

  function bfDrawCanvasPillLabel(ctx, text, px, py, {
    color = '#f8fafc',
    borderColor = 'rgba(148, 163, 184, 0.38)',
    bg = 'rgba(7, 11, 18, 0.88)',
    font = '700 10.5px "Inter", sans-serif',
    offsetY = -14,
    labelBoxes = null,
    optional = false
  } = {}) {
    if (!text) return false;
    ctx.save();
    ctx.font = font;
    const textW = ctx.measureText(text).width;
    const padX = 5;
    const boxW = textW + padX * 2;
    const boxH = 15;
    const offsets = optional ? [offsetY, offsetY > 0 ? -Math.abs(offsetY) : Math.abs(offsetY)] : [offsetY, offsetY - 17, offsetY + 17, offsetY - 34, offsetY + 34];

    let chosenY = null;
    if (Array.isArray(labelBoxes)) {
      for (const dy of offsets) {
        const bx = px - boxW / 2;
        const by = py + dy - boxH / 2;
        const collides = labelBoxes.some((b) => !(bx + boxW + 2 < b.x || bx - 2 > b.x + b.w || by + boxH + 1 < b.y || by - 1 > b.y + b.h));
        if (!collides) {
          chosenY = py + dy;
          labelBoxes.push({ x: bx, y: by, w: boxW, h: boxH });
          break;
        }
      }
      if (chosenY === null) {
        if (optional) {
          ctx.restore();
          return false;
        }
        chosenY = py + offsetY;
      }
    } else {
      chosenY = py + offsetY;
    }

    const bx = px - boxW / 2;
    const by = chosenY - boxH / 2;
    ctx.fillStyle = bg;
    ctx.beginPath();
    if (typeof ctx.roundRect === 'function') ctx.roundRect(bx, by, boxW, boxH, 4);
    else ctx.rect(bx, by, boxW, boxH);
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = borderColor;
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px, chosenY + 0.5);
    ctx.restore();
    return true;
  }

  function ensureBfStaticLayer(mapSize, showNoBuild) {
    const activeList = Array.from(bfActiveHeatmaps).sort();
    const key = [
      bfMapData?.id || mapSize,
      bfMapData?.seed || '',
      bfLoadedImage ? '1' : '0',
      activeList.join(','),
      bfHeatmapSourceMode,
      showNoBuild ? '1' : '0',
      bfNoBuildColliders.spheres.length,
      bfNoBuildColliders.boxes.length
    ].join('|');

    if (bfStaticLayerCanvas && bfStaticLayerKey === key) return bfStaticLayerCanvas;

    const S = 1024;
    if (!bfStaticLayerCanvas) {
      bfStaticLayerCanvas = document.createElement('canvas');
      bfStaticLayerCanvas.width = S;
      bfStaticLayerCanvas.height = S;
    }
    const sCtx = bfStaticLayerCanvas.getContext('2d');
    sCtx.clearRect(0, 0, S, S);

    if (bfLoadedImage) {
      sCtx.drawImage(bfLoadedImage, 0, 0, S, S);
    }

    const activeLayersWithImg = activeList.filter((k) => bfHeatmapImages[k]);
    if (activeLayersWithImg.length > 0) {
      // Subtle contrast dim scrim so bright resource layers read sharply over bright snow/desert terrain
      sCtx.save();
      sCtx.fillStyle = 'rgba(4, 9, 16, 0.28)';
      sCtx.fillRect(0, 0, S, S);
      sCtx.globalAlpha = 0.90;
      activeLayersWithImg.forEach((k) => {
        sCtx.drawImage(bfHeatmapImages[k], 0, 0, S, S);
      });
      sCtx.restore();
    }

    if (showNoBuild) {
      const sScale = S / Math.max(1, mapSize);
      const toSPx = (wx, wy) => ({
        px: S / 2 + wx * sScale,
        py: S / 2 - wy * sScale
      });
      const hasExact = bfNoBuildColliders.spheres.length > 0 || bfNoBuildColliders.boxes.length > 0;
      sCtx.save();
      sCtx.fillStyle = 'rgba(249, 115, 22, 0.08)';
      sCtx.strokeStyle = 'rgba(251, 146, 60, 0.44)';
      sCtx.lineWidth = 1.25;
      sCtx.setLineDash([5, 3]);
      if (hasExact) {
        bfNoBuildColliders.spheres.forEach((s) => {
          if (!s.isLarge) return;
          const p = toSPx(s.x, s.y);
          sCtx.beginPath();
          sCtx.arc(p.px, p.py, Math.max(2, s.r * sScale), 0, Math.PI * 2);
          sCtx.fill();
          sCtx.stroke();
        });
        bfNoBuildColliders.boxes.forEach((b) => {
          if (!b.isLarge) return;
          sCtx.beginPath();
          b.corners.forEach((c, idx) => {
            const p = toSPx(c.x, c.y);
            if (idx === 0) sCtx.moveTo(p.px, p.py);
            else sCtx.lineTo(p.px, p.py);
          });
          sCtx.closePath();
          sCtx.fill();
          sCtx.stroke();
        });
      } else {
        bfNoBuildColliders.fallback.forEach((fb) => {
          const p = toSPx(fb.x, fb.y);
          sCtx.beginPath();
          sCtx.arc(p.px, p.py, fb.r * sScale, 0, Math.PI * 2);
          sCtx.fill();
          sCtx.stroke();
        });
      }
      sCtx.restore();
    }

    bfStaticLayerKey = key;
    return bfStaticLayerCanvas;
  }

  function renderBaseFinderMap() {
    const canvas = document.getElementById('bfMapCanvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    const labelBoxes = [];
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#0b3a4a';
    ctx.fillRect(0, 0, W, H);

    const tel = appState.rustPlusTelemetry || DEFAULT_RUSTPLUS_TELEMETRY;
    const hasRustPlusMapData = Boolean(
      (tel.liveEvents && tel.liveEvents.length > 0) ||
      (tel.teamMembers && tel.teamMembers.length > 0) ||
      (Array.isArray(appState.squadPins) && appState.squadPins.length > 0) ||
      tel.serverInfo ||
      cachedShopMapImg
    );

    if (!bfMapData && !hasRustPlusMapData) {
      ctx.fillStyle = '#64748b';
      ctx.font = '600 15px "Inter", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Paste a RustMaps URL or connect Rust+ to view the live map, team & build spots', W / 2, H / 2);
      return;
    }

    const mapSize = Number(bfMapData?.size || tel.serverInfo?.mapSize || appState.rustPlusShopConfig?.mapSize || 4000);
    const scale = (W / mapSize) * bfZoom;
    const toPx = (wx, wy) => ({
      px: W / 2 + (wx - bfPanX) * scale,
      py: H / 2 - (wy - bfPanY) * scale
    });

    const imgTopLeft = toPx(-mapSize / 2, mapSize / 2);
    const imgSizePx = mapSize * scale;

    if (!bfMapData) {
      if (cachedShopMapImg && cachedShopMapImg.complete && cachedShopMapImg.naturalWidth > 0) {
        if (tel.mapMeta && tel.mapMeta.width > 0) {
          const mw = tel.mapMeta.width;
          const mh = tel.mapMeta.height || mw;
          const margin = Number(tel.mapMeta.oceanMargin || 0);
          const pxRatioW = imgSizePx / Math.max(1, mw - 2 * margin);
          const pxRatioH = imgSizePx / Math.max(1, mh - 2 * margin);
          ctx.drawImage(cachedShopMapImg, imgTopLeft.px - margin * pxRatioW, imgTopLeft.py - margin * pxRatioH, mw * pxRatioW, mh * pxRatioH);
        } else {
          ctx.drawImage(cachedShopMapImg, imgTopLeft.px, imgTopLeft.py, imgSizePx, imgSizePx);
        }
      }
      const count = bfGridCount(mapSize);
      const cellPx = imgSizePx / count;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.font = '600 9.5px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
      for (let i = 0; i <= count; i++) {
        const gx = imgTopLeft.px + i * cellPx;
        const gy = imgTopLeft.py + i * cellPx;
        ctx.beginPath(); ctx.moveTo(gx, imgTopLeft.py); ctx.lineTo(gx, imgTopLeft.py + imgSizePx); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(imgTopLeft.px, gy); ctx.lineTo(imgTopLeft.px + imgSizePx, gy); ctx.stroke();
        if (i < count) {
          ctx.fillText(bfColLabel(i), gx + 3, Math.max(11, imgTopLeft.py + 11));
          ctx.fillText(String(i), Math.max(3, imgTopLeft.px + 3), gy + 18);
        }
      }
      ctx.restore();
      bfRenderedPins = [];
      const rpOn = document.getElementById('bfShowRustPlusCb')?.checked !== false;
      const pinsOn = document.getElementById('bfShowPinsCb')?.checked !== false;
      const deathsOn = document.getElementById('bfShowDeathsCb')?.checked !== false;
      if (rpOn || pinsOn || deathsOn) {
        drawRustPlusOverlayOnCanvas(ctx, {
          toPx,
          scale,
          mapSize,
          showTeam: rpOn,
          showEvents: rpOn,
          showDeaths: deathsOn,
          showPins: pinsOn,
          pinOut: bfRenderedPins,
          labelBoxes
        });
      }
      drawBfRulerOverlay(ctx, toPx);
      return;
    }

    const showNoBuild = Boolean(document.getElementById('bfShowNoBuildCb')?.checked ?? true);
    const staticLayer = ensureBfStaticLayer(mapSize, showNoBuild);
    ctx.drawImage(staticLayer, imgTopLeft.px, imgTopLeft.py, imgSizePx, imgSizePx);

    // 1. Rust-accurate grid overlay
    const count = bfGridCount(mapSize);
    const cellPx = imgSizePx / count;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    for (let i = 0; i <= count; i++) {
      const gx = imgTopLeft.px + i * cellPx;
      const gy = imgTopLeft.py + i * cellPx;
      ctx.beginPath();
      ctx.moveTo(gx, imgTopLeft.py);
      ctx.lineTo(gx, imgTopLeft.py + imgSizePx);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(imgTopLeft.px, gy);
      ctx.lineTo(imgTopLeft.px + imgSizePx, gy);
      ctx.stroke();
      if (i < count) {
        ctx.fillText(bfColLabel(i), gx + 3, Math.max(11, imgTopLeft.py + 11));
        ctx.fillText(String(i), Math.max(3, imgTopLeft.px + 3), gy + 18);
      }
    }
    ctx.restore();

    const targetKey = document.getElementById('bfTargetMonumentSelect')?.value || 'powerplant';
    const mons = bfMapData.monuments || [];

    // 2. Fine-grained minor No-Build colliders only when deeply zoomed in (large ones already baked in staticLayer)
    if (showNoBuild && bfZoom >= 2.0 && (bfNoBuildColliders.spheres.length > 0 || bfNoBuildColliders.boxes.length > 0)) {
      ctx.save();
      ctx.fillStyle = 'rgba(249, 115, 22, 0.08)';
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.44)';
      ctx.lineWidth = 1.15;
      ctx.setLineDash([4, 3]);
      bfNoBuildColliders.spheres.forEach((s) => {
        if (s.isLarge) return;
        const { px, py } = toPx(s.x, s.y);
        ctx.beginPath();
        ctx.arc(px, py, Math.max(2, s.r * scale), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      bfNoBuildColliders.boxes.forEach((b) => {
        if (b.isLarge) return;
        ctx.beginPath();
        b.corners.forEach((c, idx) => {
          const p = toPx(c.x, c.y);
          if (idx === 0) ctx.moveTo(p.px, p.py);
          else ctx.lineTo(p.px, p.py);
        });
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      });
      ctx.restore();
    }

    // 3. Monument pins (all monuments when Show All Monuments is checked, or key hubs only)
    bfRenderedPins = [];
    const showAllMons = Boolean(document.getElementById('bfShowMonumentsCb')?.checked ?? true);
    const showSpots = Boolean(document.getElementById('bfShowSpotsCb')?.checked ?? true);
    const deferredMonLabels = [];
    const deferredSpotLabels = [];
    const deferredFarmLabels = [];
    mons.forEach((m) => {
      const vis = bfGetMonumentVisual(m, targetKey);
      if (!vis) return;
      if (!showAllMons && !vis.isMajor) return;

      const { px, py } = toPx(m.x, m.y);
      const grid = bfWorldToGrid(m.x, m.y, mapSize);
      const meta = vis.meta;
      const lines = [];
      if (meta) {
        lines.push(`Tier ${meta.tier}${meta.safe ? ' • 🛡️ Safe Zone' : ''}`);
        if (meta.cards && meta.cards !== 'None') lines.push(`🔑 Cards: ${meta.cards}`);
        const fac = [];
        if (meta.rec > 0) fac.push(`♻️ ${meta.rec}× Recycler`);
        if (meta.vend > 0) fac.push(`🛒 ${meta.vend}× Vending`);
        if (fac.length) lines.push(fac.join(' • '));
      }
      const mLower = String(m.type || '').toLowerCase();
      if (mLower.includes('water well')) {
        lines.push('🛠️ Best for: Jackhammer, Chainsaw, Syringes & Teas');
      }
      if (mLower.includes('underwater lab')) {
        lines.push(
          m.hasRedKeycard === true
            ? '🔴 Red Keycard Room Confirmed'
            : m.hasRedKeycard === false
              ? 'No Red Keycard Room'
              : '⚠️ Red Keycard depends on lab layout'
        );
      }
      const isFocusedTarget = Boolean(
        bfCustomTargetMonument && Math.hypot(m.x - bfCustomTargetMonument.x, m.y - bfCustomTargetMonument.y) < 5
      );
      if (isFocusedTarget) {
        lines.push('🎯 Focused Target (click Reset in Build Spots to clear)');
      } else {
        lines.push('🎯 Click pin → Find best build spots around this monument');
      }
      bfRenderedPins.push({
        px,
        py,
        r: isFocusedTarget ? Math.max(vis.r + 3, 9) : vis.r,
        wx: m.x,
        wy: m.y,
        title: `${vis.short || m.type} [${grid}]`,
        color: isFocusedTarget ? '#38bdf8' : vis.color,
        lines,
        selectAction: { type: 'monument', monument: { type: m.type, x: m.x, y: m.y, grid } }
      });

      ctx.save();
      if (isFocusedTarget) {
        ctx.beginPath();
        ctx.arc(px, py, 480 * scale, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
        ctx.lineWidth = 1.6;
        ctx.setLineDash([6, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.beginPath();
        ctx.arc(px, py, vis.r + 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(px, py, vis.r, 0, Math.PI * 2);
      ctx.fillStyle = isFocusedTarget ? '#38bdf8' : vis.color;
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = '#090b0e';
      ctx.stroke();
      if (vis.short && (vis.isMajor || isFocusedTarget || bfZoom >= 1.25)) {
        deferredMonLabels.push({
          text: vis.short,
          px,
          py,
          offsetY: -(vis.r + 11),
          color: isFocusedTarget ? '#7dd3fc' : vis.isMajor ? '#f8fafc' : '#cbd5e1',
          borderColor: isFocusedTarget ? '#38bdf8' : 'rgba(148,163,184,0.35)',
          font: vis.isMajor ? '700 10px "Inter", sans-serif' : '600 9.5px "Inter", sans-serif',
          isMajor: vis.isMajor || isFocusedTarget
        });
      }
      ctx.restore();
    });

    // 4. Top 5 Recommended Build Spots
    if (showSpots) {
      bfTopSpots.forEach((spot, idx) => {
        const { px, py } = toPx(spot.wx, spot.wy);
        const isSel = idx === bfSelectedIdx;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 18 : 13, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? 'rgba(34, 197, 94, 0.38)' : 'rgba(34, 197, 94, 0.22)';
        ctx.fill();
        ctx.lineWidth = isSel ? 2.8 : 1.8;
        ctx.strokeStyle = idx === 0 ? '#facc15' : '#4ade80';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 9, 0, Math.PI * 2);
        ctx.fillStyle = idx === 0 ? '#eab308' : '#16a34a';
        ctx.fill();

        ctx.font = '800 10.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = idx === 0 ? '#090b0e' : '#ffffff';
        ctx.fillText(`#${idx + 1}`, px, py + 0.5);
        ctx.restore();

        deferredSpotLabels.push({
          text: `[${spot.grid}] ${spot.score}/100`,
          px,
          py,
          offsetY: 21,
          color: idx === 0 ? '#fde047' : '#86efac',
          borderColor: idx === 0 ? 'rgba(234,179,8,0.6)' : 'rgba(74,222,128,0.45)',
          font: '700 10px "JetBrains Mono", monospace'
        });

        bfRenderedPins.push({
          px,
          py,
          r: isSel ? 18 : 13,
          wx: spot.wx,
          wy: spot.wy,
          title: `#${idx + 1} Recommended Spot [${spot.grid}]`,
          color: idx === 0 ? '#facc15' : '#4ade80',
          lines: [`Score: ${spot.score}/100 • Click pin to select`],
          selectAction: { type: 'spot', idx }
        });
      });

      // 4B. Best Overall "Under the Radar" Fast-Progress Spot (regardless of preferences)
      if (bfStealthBest) {
        const { px, py } = toPx(bfStealthBest.wx, bfStealthBest.wy);
        const isSel = bfSelectedIdx === -1;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 20 : 14, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? 'rgba(168, 85, 247, 0.42)' : 'rgba(168, 85, 247, 0.24)';
        ctx.fill();
        ctx.lineWidth = isSel ? 2.8 : 2;
        ctx.strokeStyle = '#c084fc';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = '#7e22ce';
        ctx.fill();

        ctx.font = '11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🥷', px, py + 0.5);
        ctx.restore();

        deferredSpotLabels.push({
          text: `🥷 [${bfStealthBest.grid}] ${bfStealthBest.score}/100`,
          px,
          py,
          offsetY: -20,
          color: '#e9d5ff',
          borderColor: 'rgba(192,132,252,0.6)',
          font: '700 10px "JetBrains Mono", monospace'
        });

        bfRenderedPins.push({
          px,
          py,
          r: isSel ? 20 : 14,
          wx: bfStealthBest.wx,
          wy: bfStealthBest.wy,
          title: `🥷 Best Under-Radar [${bfStealthBest.grid}]`,
          color: '#c084fc',
          lines: [`Score: ${bfStealthBest.score}/100 • Click pin to select`],
          selectAction: { type: 'spot', idx: -1 }
        });
      }

      // 4B-2. Best Coastline Base (Ocean shoreline + Boat/Lab/Oil access)
      if (bfCoastBest) {
        const { px, py } = toPx(bfCoastBest.wx, bfCoastBest.wy);
        const isSel = bfSelectedIdx === -2;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 20 : 14, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? 'rgba(6, 182, 212, 0.42)' : 'rgba(6, 182, 212, 0.24)';
        ctx.fill();
        ctx.lineWidth = isSel ? 2.8 : 2;
        ctx.strokeStyle = '#22d3ee';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0e7490';
        ctx.fill();

        ctx.font = '11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🌊', px, py + 0.5);
        ctx.restore();

        deferredSpotLabels.push({
          text: `🌊 [${bfCoastBest.grid}] ${bfCoastBest.score}/100`,
          px,
          py,
          offsetY: -20,
          color: '#cffafe',
          borderColor: 'rgba(34,211,238,0.65)',
          font: '700 10px "JetBrains Mono", monospace'
        });

        bfRenderedPins.push({
          px,
          py,
          r: isSel ? 20 : 14,
          wx: bfCoastBest.wx,
          wy: bfCoastBest.wy,
          title: `🌊 Best Coastline Base [${bfCoastBest.grid}]`,
          color: '#22d3ee',
          lines: [`Score: ${bfCoastBest.score}/100 • ${bfCoastBest.coastDist}m to ocean • Click pin to select`],
          selectAction: { type: 'spot', idx: -2 }
        });
      }

      // 4B-3. Best Tea / Farm Base (Fresh Water + Ore/Hemp/Berries compound)
      if (bfFarmBest) {
        const { px, py } = toPx(bfFarmBest.wx, bfFarmBest.wy);
        const isSel = bfSelectedIdx === -3;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 20 : 14, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? 'rgba(34, 197, 94, 0.42)' : 'rgba(34, 197, 94, 0.24)';
        ctx.fill();
        ctx.lineWidth = isSel ? 2.8 : 2;
        ctx.strokeStyle = '#4ade80';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = '#15803d';
        ctx.fill();

        ctx.font = '11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💧', px, py + 0.5);
        ctx.restore();

        deferredSpotLabels.push({
          text: `💧 [${bfFarmBest.grid}] ${bfFarmBest.score}/100`,
          px,
          py,
          offsetY: -20,
          color: '#dcfce7',
          borderColor: 'rgba(74,222,128,0.65)',
          font: '700 10px "JetBrains Mono", monospace'
        });

        bfRenderedPins.push({
          px,
          py,
          r: isSel ? 20 : 14,
          wx: bfFarmBest.wx,
          wy: bfFarmBest.wy,
          title: `💧 Best Tea / Farm Base [${bfFarmBest.grid}]`,
          color: '#4ade80',
          lines: [`Score: ${bfFarmBest.score}/100 • ${bfFarmBest.freshWaterDist < 9000 ? bfFarmBest.freshWaterDist + 'm to fresh water' : 'Rich Tea/Ore zone'} • Click pin to select`],
          selectAction: { type: 'spot', idx: -3 }
        });
      }

      // 4B-4. User-Inspected Custom Map Grid (🎯 Score Grid)
      if (bfInspectedSpot) {
        const { px, py } = toPx(bfInspectedSpot.wx, bfInspectedSpot.wy);
        const isSel = bfSelectedIdx === -4;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isSel ? 21 : 15, 0, Math.PI * 2);
        ctx.fillStyle = isSel ? 'rgba(250, 204, 21, 0.42)' : 'rgba(250, 204, 21, 0.24)';
        ctx.fill();
        ctx.lineWidth = isSel ? 3 : 2;
        ctx.strokeStyle = '#facc15';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = '#a16207';
        ctx.fill();

        ctx.font = '11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🎯', px, py + 0.5);
        ctx.restore();

        deferredSpotLabels.push({
          text: `🎯 [${bfInspectedSpot.grid}] ${bfInspectedSpot.score}/100`,
          px,
          py,
          offsetY: -20,
          color: '#fef08a',
          borderColor: 'rgba(250,204,21,0.75)',
          font: '700 10px "JetBrains Mono", monospace'
        });

        bfRenderedPins.push({
          px,
          py,
          r: isSel ? 21 : 15,
          wx: bfInspectedSpot.wx,
          wy: bfInspectedSpot.wy,
          title: `🎯 Inspected Grid [${bfInspectedSpot.grid}]`,
          color: '#facc15',
          lines: [
            `Score: ${bfInspectedSpot.score}/100${bfInspectedSpot.buildBlockedReason ? ' • ⚠️ ' + bfInspectedSpot.buildBlockedReason : ''}`,
            'Click pin to select'
          ],
          selectAction: { type: 'spot', idx: -4 }
        });
      }
    }

    // 4C. Selected Spot Progression Route & Nearby Farming Radius
    const selSpot = getSelectedBuildSpot();
    const showRoute = Boolean(document.getElementById('bfShowRouteCb')?.checked ?? true);
    if (selSpot) {
      const selPx = toPx(selSpot.wx, selSpot.wy);
      const maxFarmR = Math.max(750, Math.round(mapSize * 0.24)) * scale;
      ctx.save();
      ctx.beginPath();
      ctx.arc(selPx.px, selPx.py, maxFarmR, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 6]);
      ctx.stroke();
      ctx.restore();

      if (showRoute) {
        const steps = bfCachedRouteSteps && bfCachedRouteSteps.length ? bfCachedRouteSteps : computeProgressionRoute(selSpot);
        let prev = selPx;
        steps.forEach((st, sIdx) => {
          if (st.wx === undefined || st.wy === undefined || (sIdx === 0 && st.dist === 0)) return;
          const next = toPx(st.wx, st.wy);
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(prev.px, prev.py);
          ctx.lineTo(next.px, next.py);
          ctx.strokeStyle = st.color;
          ctx.globalAlpha = 0.72;
          ctx.lineWidth = 2;
          ctx.setLineDash([6, 4]);
          ctx.stroke();

          // Step number pill midpoint
          const mx = (prev.px + next.px) / 2;
          const my = (prev.py + next.py) / 2;
          ctx.globalAlpha = 1;
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(mx, my, 8, 0, Math.PI * 2);
          ctx.fillStyle = '#0f172a';
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = st.color;
          ctx.stroke();
          ctx.font = '800 9.5px "JetBrains Mono", monospace';
          ctx.fillStyle = st.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(sIdx + 1), mx, my + 0.5);
          ctx.restore();
          prev = next;
        });
      }
    }

    // 5. Top Farming Hotspots (Ore Ridges, Hemp/Berry Fields, Mining Quarries & Water Wells)
    bfFarmingSpots.forEach((fm, fIdx) => {
      const { px, py } = toPx(fm.wx, fm.wy);
      const isSel = fIdx === bfSelectedFarmIdx;
      // Avoid overlapping the Water Well monument pin unless actively selected from the Farming list
      if (fm.kind === 'waterwell' && !isSel) return;
      const fmColor = safeCssColor(fm.color, '#fbbf24');
      ctx.save();
      ctx.beginPath();
      ctx.arc(px, py, isSel ? 13 : 9, 0, Math.PI * 2);
      ctx.fillStyle = fmColor;
      ctx.globalAlpha = isSel ? 0.36 : 0.22;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = isSel ? 2.5 : 1.7;
      ctx.strokeStyle = fmColor;
      ctx.stroke();
      ctx.restore();
      deferredFarmLabels.push({
        text: `${fm.icon} [${fm.grid}]`,
        px,
        py,
        offsetY: -13,
        color: fmColor,
        borderColor: fmColor,
        font: '700 9.5px "Inter", sans-serif',
        isSel
      });

      bfRenderedPins.push({
        px,
        py,
        r: isSel ? 13 : 9,
        wx: fm.wx,
        wy: fm.wy,
        title: `${fm.icon} ${fm.title} [${fm.grid}]`,
        color: fmColor,
        lines: [fm.detail],
        selectAction: { type: 'farm', idx: fIdx }
      });
    });

    // 6. Live Rust+, Vending Shops & Shared Squad Pins Overlay (Priority #1 labels)
    const rpOn2 = document.getElementById('bfShowRustPlusCb')?.checked !== false;
    const shopsOn2 = document.getElementById('bfShowShopsCb')?.checked !== false;
    const pinsOn2 = document.getElementById('bfShowPinsCb')?.checked !== false;
    const deathsOn2 = document.getElementById('bfShowDeathsCb')?.checked !== false;
    if (rpOn2 || shopsOn2 || pinsOn2 || deathsOn2) {
      drawRustPlusOverlayOnCanvas(ctx, {
        toPx,
        scale,
        mapSize,
        showTeam: rpOn2,
        showEvents: rpOn2,
        showShops: shopsOn2,
        showDeaths: deathsOn2,
        showPins: pinsOn2,
        pinOut: bfRenderedPins,
        labelBoxes
      });
    }

    // 7. Non-overlapping deferred labels (Build Spots → Farming → Monuments)
    deferredSpotLabels.forEach((l) => bfDrawCanvasPillLabel(ctx, l.text, l.px, l.py, { ...l, labelBoxes }));
    deferredFarmLabels.forEach((l) => bfDrawCanvasPillLabel(ctx, l.text, l.px, l.py, { ...l, labelBoxes, optional: !l.isSel }));
    deferredMonLabels
      .sort((a, b) => Number(b.isMajor) - Number(a.isMajor))
      .forEach((l) => bfDrawCanvasPillLabel(ctx, l.text, l.px, l.py, { ...l, labelBoxes, optional: true }));

    drawBfRulerOverlay(ctx, toPx);
  }

  function bfFormatOffshoreInfo(s) {
    const parts = [];
    if (s.labName && s.labDist < 99999) {
      const redStatus =
        s.labRedCard === true
          ? '<span style="color:#f87171;">🔴 Red Card Room</span>'
          : s.labRedCard === false
            ? '<span style="color:#94a3b8;">No Red Card Room</span>'
            : '<span style="color:#fbbf24;">⚠️ Red Card depends on lab layout</span>';
      parts.push(`<span style="color:#38bdf8;">🔬 Lab: ${s.labDist}m</span> (${redStatus})`);
    }
    if (s.largeOilDist < 99999) parts.push(`<span style="color:#f87171;">🛢️ Large Oil: ${s.largeOilDist}m</span>`);
    if (s.smallOilDist < 99999) parts.push(`<span style="color:#fb923c;">🛢️ Small Oil: ${s.smallOilDist}m</span>`);
    return parts.length ? `<div style="font-size:11.5px; color:var(--text-secondary); margin-top:4px; display:flex; gap:10px; flex-wrap:wrap;">${parts.join(' • ')}</div>` : '';
  }

  function bfRiskBadge(safetyScore) {
    if (safetyScore >= 80) return { label: 'VERY LOW', color: '#4ade80' };
    if (safetyScore >= 62) return { label: 'LOW', color: '#a3e635' };
    if (safetyScore >= 42) return { label: 'MEDIUM', color: '#facc15' };
    return { label: 'HIGH', color: '#f87171' };
  }

  function buildBfSpotCopyText(s, riskLabel) {
    const grid = s.subGrid || s.grid || '?';
    const badge = s.isInspected ? ' (Inspected)' : s.isFarmBest ? ' (Best Tea/Farm)' : s.isCoastBest ? ' (Best Coastline)' : '';
    const targetPart = `${s.targetName || 'Target'}: ${s.targetDist < 99999 ? `${s.targetDist}m` : 'N/A'}`;
    const biomePart = s.biome ? `Biome: ${s.biome}` : 'Biome: Mixed';
    const recPart = s.recyclerName && s.recyclerDist < 99999 ? ` | Recycler: ${s.recyclerName} (${s.recyclerDist}m)` : '';
    const hempVal = Number(s.hempScore || 0);
    const berryVal = Number(s.berryScore || 0);
    return `[${grid}]${badge} Score ${s.score}/100 | ${targetPart}${recPart} | ${biomePart} | Ore ${s.oreScore}% / Hemp ${hempVal}% / Berry ${berryVal}% | Coast: ${s.coastDist}m | Raid Risk: ${riskLabel}`;
  }

  function renderBaseFinderResults() {
    const inspectedSlot = document.getElementById('bfInspectedSpotSlot');
    const stealthSlot = document.getElementById('bfStealthBestSlot');
    const coastSlot = document.getElementById('bfCoastBestSlot');
    const farmSlot = document.getElementById('bfFarmBestSlot');
    const listEl = document.getElementById('bfResultsList');
    const renderSpotMetrics = (s, risk, mode = 'default') => {
      const hempVal = Number(s.hempScore || 0);
      const berryVal = Number(s.berryScore || 0);
      const primaryBadge =
        mode === 'coast'
          ? `<span style="color:#22d3ee;">⚓ Boat: ${s.boatDist < 99999 ? `${escapeHtml(s.boatName)} (${s.boatDist}m)` : 'Open Coast'}</span>`
          : mode === 'farm'
            ? `<span style="color:#34d399; font-weight:700;">💧 Fresh Water: ${s.freshWaterDist < 9000 ? `${s.freshWaterDist}m` : 'Well/Pond'}</span>`
            : mode === 'stealth'
              ? `<span style="color:#38bdf8;">⚡ Tier 2: ${s.targetDist < 99999 ? `${escapeHtml(s.targetName)} (${s.targetDist}m)` : 'N/A'}</span>`
              : `<span style="color:#38bdf8;">⚡ ${escapeHtml(s.targetName)}: ${s.targetDist < 99999 ? s.targetDist + 'm' : 'N/A'}</span>`;
      const shoreBadge =
        mode === 'coast'
          ? `<span style="color:#2dd4bf; font-weight:700;">🌊 Shore: ${s.coastDist}m</span>`
          : `<span style="color:#2dd4bf;">🌊 Coast: ${s.coastDist}m</span>`;
      return `
        ${s.verdict ? `<div class="bf-spot-verdict">🎯 ${escapeHtml(s.verdict)}</div>` : ''}
        <div class="bf-spot-subscores">
          ${primaryBadge}
          ${mode === 'stealth' && s.supportName ? `<span style="color:#86efac;">🟢 Support: ${escapeHtml(s.supportName)} (${s.supportDist}m)</span>` : ''}
          ${s.recyclerName && s.recyclerDist < 99999 ? `<span style="color:#a3e635;">♻️ ${escapeHtml(s.recyclerName)} (${s.recyclerDist}m)</span>` : ''}
          ${shoreBadge}
          <span style="color:#fbbf24;">⛏️ Ore: ${s.oreScore}%</span>
          <span style="color:#4ade80;">🌿 Hemp: ${hempVal}%</span>
          <span style="color:#e879f9;">🫐 Berry: ${berryVal}%</span>
          <span style="color:#93c5fd;">📐 Flat: ${s.flatnessScore}%</span>
          <span style="color:#86efac;">🧱 Clear: ${s.noBuildClearance >= 900 ? 'Open' : `+${s.noBuildClearance}m`}</span>
          <span style="color:${risk.color};">🛡️ Risk: ${risk.label}</span>
        </div>
      `;
    };

    if (inspectedSlot) {
      if (bfInspectedSpot) {
        const s = bfInspectedSpot;
        const isSel = bfSelectedIdx === -4;
        const risk = bfRiskBadge(s.lowTrafficScore);
        const biomeTag = s.biome ? `<span style="font-size:11px; color:#93c5fd; font-family:var(--font-mono);"> (${escapeHtml(s.biome)})</span>` : '';
        inspectedSlot.innerHTML = `
          <div class="monument-item bf-spot-card ${isSel ? 'active' : ''}" data-bf-idx="-4" style="border-color: rgba(250, 204, 21, 0.65); background: linear-gradient(135deg, rgba(161, 98, 7, 0.2), rgba(15, 23, 42, 0.78));">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <div style="font-family:var(--font-display); font-size:15px; font-weight:700; color:#fef08a;">
                🎯 INSPECTED GRID — <span style="color:#fff; font-family:var(--font-mono);">[${escapeHtml(s.subGrid || s.grid)}]</span>${biomeTag}
              </div>
              <div style="display:flex; align-items:center; gap:5px;">
                <button type="button" class="btn btn-sm bf-pin-base-btn" data-bf-idx="-4" style="padding:2px 7px; font-size:10.5px; border-color:rgba(168,85,247,0.55); color:#e9d5ff;" title="Pin as Shared Squad Base">📌 Pin Base</button>
                <button type="button" class="btn btn-sm bf-copy-spot-btn" data-bf-idx="-4" style="padding:2px 7px; font-size:10.5px;">📋 Copy Spot</button>
                <button type="button" id="bfClearInspectedBtn" class="btn btn-sm" style="padding:2px 7px; font-size:10.5px;">✕</button>
                <span class="combo-badge" style="font-size:12px; background:rgba(250,204,21,0.22); border-color:#facc15; color:#fef9c3;">${s.score}/100</span>
              </div>
            </div>
            ${s.buildBlockedReason ? `<div style="font-size:11px; color:#fca5a5; margin-top:4px; font-family:var(--font-mono);">⚠️ Build Warning: ${escapeHtml(s.buildBlockedReason)}</div>` : ''}
            ${renderSpotMetrics(s, risk, 'default')}
            <div style="font-size:12px; color:var(--text-secondary);">
              Nearest hotspot: <strong style="color:#e2e8f0;">${escapeHtml(s.nearestTrafficName)}</strong> (${s.minTrafficDist < 99999 ? s.minTrafficDist + 'm away' : 'none'})
            </div>
            ${bfFormatOffshoreInfo(s)}
          </div>
        `;
        inspectedSlot.querySelector('#bfClearInspectedBtn')?.addEventListener('click', (e) => {
          e.stopPropagation();
          bfInspectedSpot = null;
          if (bfSelectedIdx === -4) bfSelectBuildSpot(0);
          else {
            renderBaseFinderResults();
            scheduleBfMapRender();
          }
        });
      } else {
        inspectedSlot.innerHTML = '';
      }
    }

    if (stealthSlot) {
      if (bfStealthBest) {
        const s = bfStealthBest;
        const isSel = bfSelectedIdx === -1;
        const risk = bfRiskBadge(s.lowTrafficScore);
        const biomeTag = s.biome ? `<span style="font-size:11px; color:#93c5fd; font-family:var(--font-mono);"> (${escapeHtml(s.biome)})</span>` : '';
        stealthSlot.innerHTML = `
          <div class="monument-item bf-spot-card ${isSel ? 'active' : ''}" data-bf-idx="-1" style="border-color: rgba(168, 85, 247, 0.55); background: linear-gradient(135deg, rgba(126, 34, 206, 0.16), rgba(15, 23, 42, 0.72));">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <div style="font-family:var(--font-display); font-size:15px; font-weight:700; color:#e9d5ff;">
                🥷 BEST OVERALL (UNDER THE RADAR) — Grid <span style="color:var(--sulfur-yellow); font-family:var(--font-mono);">[${escapeHtml(s.subGrid || s.grid)}]</span>${biomeTag}
              </div>
              <div style="display:flex; align-items:center; gap:5px;">
                <button type="button" class="btn btn-sm bf-pin-base-btn" data-bf-idx="-1" style="padding:2px 7px; font-size:10.5px; border-color:rgba(168,85,247,0.55); color:#e9d5ff;" title="Pin as Shared Squad Base">📌 Pin Base</button>
                <button type="button" class="btn btn-sm bf-copy-spot-btn" data-bf-idx="-1" style="padding:2px 7px; font-size:10.5px;">📋 Copy Spot</button>
                <span class="combo-badge" style="font-size:12px; background:rgba(168,85,247,0.28); border-color:#a855f7; color:#f3e8ff;">${s.score}/100</span>
              </div>
            </div>
            <div style="font-size:11.5px; color:#cbd5e1; margin-top:4px;">
              Tier 2 progression (1.5–3 grids off) + low raid risk, calculated <strong>regardless of your filter preferences</strong>.
            </div>
            ${renderSpotMetrics(s, risk, 'stealth')}
            <div style="font-size:12px; color:var(--text-secondary);">
              Nearest hotspot: <strong style="color:#e2e8f0;">${escapeHtml(s.nearestTrafficName)}</strong> (${s.minTrafficDist < 99999 ? s.minTrafficDist + 'm away' : 'none'})
            </div>
            ${bfFormatOffshoreInfo(s)}
          </div>
        `;
      } else {
        stealthSlot.innerHTML = '';
      }
    }

    if (coastSlot) {
      if (bfCoastBest) {
        const s = bfCoastBest;
        const isSel = bfSelectedIdx === -2;
        const risk = bfRiskBadge(s.lowTrafficScore);
        const biomeTag = s.biome ? `<span style="font-size:11px; color:#93c5fd; font-family:var(--font-mono);"> (${escapeHtml(s.biome)})</span>` : '';
        coastSlot.innerHTML = `
          <div class="monument-item bf-spot-card ${isSel ? 'active' : ''}" data-bf-idx="-2" style="border-color: rgba(34, 211, 238, 0.55); background: linear-gradient(135deg, rgba(8, 145, 178, 0.18), rgba(15, 23, 42, 0.74));">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <div style="font-family:var(--font-display); font-size:15px; font-weight:700; color:#cffafe;">
                🌊 BEST COASTLINE BASE — Grid <span style="color:var(--sulfur-yellow); font-family:var(--font-mono);">[${escapeHtml(s.subGrid || s.grid)}]</span>${biomeTag}
              </div>
              <div style="display:flex; align-items:center; gap:5px;">
                <button type="button" class="btn btn-sm bf-pin-base-btn" data-bf-idx="-2" style="padding:2px 7px; font-size:10.5px; border-color:rgba(168,85,247,0.55); color:#e9d5ff;" title="Pin as Shared Squad Base">📌 Pin Base</button>
                <button type="button" class="btn btn-sm bf-copy-spot-btn" data-bf-idx="-2" style="padding:2px 7px; font-size:10.5px;">📋 Copy Spot</button>
                <span class="combo-badge" style="font-size:12px; background:rgba(6,182,212,0.28); border-color:#22d3ee; color:#ecfeff;">${s.score}/100</span>
              </div>
            </div>
            <div style="font-size:11.5px; color:#cbd5e1; margin-top:4px;">
              Waterfront boat/sub launch + Oil Rig / Underwater Lab access &amp; flat buildable shore, calculated <strong>regardless of your filter preferences</strong>.
            </div>
            ${renderSpotMetrics(s, risk, 'coast')}
            <div style="font-size:12px; color:var(--text-secondary);">
              Nearest hotspot: <strong style="color:#e2e8f0;">${escapeHtml(s.nearestTrafficName)}</strong> (${s.minTrafficDist < 99999 ? s.minTrafficDist + 'm away' : 'none'})
            </div>
            ${bfFormatOffshoreInfo(s)}
          </div>
        `;
      } else {
        coastSlot.innerHTML = '';
      }
    }

    if (farmSlot) {
      if (bfFarmBest) {
        const s = bfFarmBest;
        const isSel = bfSelectedIdx === -3;
        const risk = bfRiskBadge(s.lowTrafficScore);
        const biomeTag = s.biome ? `<span style="font-size:11px; color:#93c5fd; font-family:var(--font-mono);"> (${escapeHtml(s.biome)})</span>` : '';
        farmSlot.innerHTML = `
          <div class="monument-item bf-spot-card ${isSel ? 'active' : ''}" data-bf-idx="-3" style="border-color: rgba(74, 222, 128, 0.55); background: linear-gradient(135deg, rgba(21, 128, 61, 0.18), rgba(15, 23, 42, 0.74));">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <div style="font-family:var(--font-display); font-size:15px; font-weight:700; color:#dcfce7;">
                💧 BEST TEA / FARM BASE — Grid <span style="color:var(--sulfur-yellow); font-family:var(--font-mono);">[${escapeHtml(s.subGrid || s.grid)}]</span>${biomeTag}
              </div>
              <div style="display:flex; align-items:center; gap:5px;">
                <button type="button" class="btn btn-sm bf-pin-base-btn" data-bf-idx="-3" style="padding:2px 7px; font-size:10.5px; border-color:rgba(168,85,247,0.55); color:#e9d5ff;" title="Pin as Shared Squad Base">📌 Pin Base</button>
                <button type="button" class="btn btn-sm bf-copy-spot-btn" data-bf-idx="-3" style="padding:2px 7px; font-size:10.5px;">📋 Copy Spot</button>
                <span class="combo-badge" style="font-size:12px; background:rgba(34,197,94,0.28); border-color:#4ade80; color:#f0fdf4;">${s.score}/100</span>
              </div>
            </div>
            <div style="font-size:11.5px; color:#cbd5e1; margin-top:4px;">
              Fresh water sprinkler access + rich Ore / Hemp / Berry nodes &amp; flat compound space, calculated <strong>regardless of your filter preferences</strong>.
            </div>
            ${renderSpotMetrics(s, risk, 'farm')}
            <div style="font-size:12px; color:var(--text-secondary);">
              Nearest hotspot: <strong style="color:#e2e8f0;">${escapeHtml(s.nearestTrafficName)}</strong> (${s.minTrafficDist < 99999 ? s.minTrafficDist + 'm away' : 'none'})
            </div>
            ${bfFormatOffshoreInfo(s)}
          </div>
        `;
      } else {
        farmSlot.innerHTML = '';
      }
    }

    const focusBar = document.getElementById('bfFocusedMonumentBar');
    if (focusBar) {
      if (bfCustomTargetMonument) {
        focusBar.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; border-radius:6px; background:rgba(56, 189, 248, 0.14); border:1px solid rgba(56, 189, 248, 0.45); font-size:12px;">
            <span>🎯 Targeted Monument: <strong style="color:#fff;">${escapeHtml(bfCustomTargetMonument.type)} [${escapeHtml(bfCustomTargetMonument.grid)}]</strong></span>
            <button id="bfClearFocusMonBtn" type="button" class="btn btn-secondary" style="padding:3px 8px; font-size:11px;">✕ Reset</button>
          </div>
        `;
        focusBar.querySelector('#bfClearFocusMonBtn')?.addEventListener('click', () => {
          bfCustomTargetMonument = null;
          rerunBaseFinderScoring();
        });
      } else {
        focusBar.innerHTML = '';
      }
    }

    if (!listEl) return;
    if (!bfTopSpots || bfTopSpots.length === 0) {
      listEl.innerHTML = `<div style="padding:20px; text-align:center; color:var(--text-muted);">No valid build spots found for these filters.</div>`;
    } else {
      listEl.innerHTML = bfTopSpots
        .map((s, idx) => {
          const isSel = idx === bfSelectedIdx;
          const risk = bfRiskBadge(s.lowTrafficScore);
          const biomeTag = s.biome ? `<span style="font-size:11px; color:#93c5fd; font-family:var(--font-mono);"> (${escapeHtml(s.biome)})</span>` : '';
          const rankBadge = idx === 0
            ? (bfCustomTargetMonument ? `🥇 #1 NEAR ${escapeHtml(String(bfCustomTargetMonument.type || '').toUpperCase())}` : '🥇 #1 BEST FOR YOUR FILTERS')
            : `#${idx + 1} OPTION`;
          return `
            <div class="monument-item bf-spot-card ${isSel ? 'active' : ''}" data-bf-idx="${idx}">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                <div style="font-family:var(--font-display); font-size:15px; font-weight:700; color:#fff;">
                  ${rankBadge} — Grid <span style="color:var(--sulfur-yellow); font-family:var(--font-mono);">[${escapeHtml(s.subGrid || s.grid)}]</span>${biomeTag}
                </div>
                <div style="display:flex; align-items:center; gap:5px;">
                  <button type="button" class="btn btn-sm bf-pin-base-btn" data-bf-idx="${idx}" style="padding:2px 7px; font-size:10.5px; border-color:rgba(168,85,247,0.55); color:#e9d5ff;" title="Pin as Shared Squad Base">📌 Pin Base</button>
                  <button type="button" class="btn btn-sm bf-copy-spot-btn" data-bf-idx="${idx}" style="padding:2px 7px; font-size:10.5px;">📋 Copy Spot</button>
                  <span class="combo-badge" style="font-size:12px;">${s.score}/100</span>
                </div>
              </div>
              ${renderSpotMetrics(s, risk, 'default')}
              <div style="font-size:12px; color:var(--text-secondary);">
                Nearest hotspot: <strong style="color:#e2e8f0;">${escapeHtml(s.nearestTrafficName)}</strong> (${s.minTrafficDist < 99999 ? s.minTrafficDist + 'm away' : 'none'})
              </div>
              ${bfFormatOffshoreInfo(s)}
            </div>
          `;
        })
        .join('');
    }

    document.querySelectorAll('#tab-basefinder .bf-copy-spot-btn').forEach((btn) => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.getAttribute('data-bf-idx'), 10);
        const spot = bfGetSpotByIdx(idx);
        if (!spot) return;
        const risk = bfRiskBadge(spot.lowTrafficScore);
        const intelText = buildBfSpotCopyText(spot, risk.label);
        await copyTextToClipboard(intelText);
        flashButtonFeedback(btn, '✓ Copied!');
        showTacticalToast(`Copied Spot Intel: ${intelText}`, 'ok');
      });
    });

    document.querySelectorAll('#tab-basefinder .bf-pin-base-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const idx = parseInt(btn.getAttribute('data-bf-idx'), 10);
        const spot = bfGetSpotByIdx(idx);
        if (!spot) return;
        const list = Array.isArray(appState.squadPins) ? [...appState.squadPins] : [];
        const grid = spot.subGrid || spot.grid || '?';
        const pinLabel = `Main Base [${grid}]`;
        const myMember = findMyRustPlusTeamMember(appState.rustPlusTelemetry);
        const author = myMember?.name || appState.squadName || 'Squad';
        const existingIdx = list.findIndex((p) => String(p.id) === 'main-base-pin');
        const pinObj = {
          id: 'main-base-pin',
          category: 'base',
          icon: '🏠',
          color: '#a855f7',
          label: pinLabel,
          raidPreset: {},
          wx: Number(spot.wx.toFixed(1)),
          wy: Number(spot.wy.toFixed(1)),
          grid: spot.grid,
          placedBy: author,
          updatedAt: Date.now()
        };
        if (existingIdx >= 0) list[existingIdx] = pinObj;
        else list.unshift(pinObj);
        appState.squadPins = list.slice(0, 60);
        syncStateToServer();
        renderSharedPinsStrip();
        scheduleBfMapRender();
        flashButtonFeedback(btn, '✓ Pinned!');
        showTacticalToast(`Pinned 🏠 ${pinLabel} to Shared Squad Pins`, 'ok');
      });
    });

    document.querySelectorAll('#tab-basefinder .bf-spot-card').forEach((card) => {
      card.addEventListener('click', () => {
        const parsed = parseInt(card.getAttribute('data-bf-idx'), 10);
        bfSelectBuildSpot(Number.isNaN(parsed) ? 0 : parsed);
      });
      card.addEventListener('dblclick', () => {
        const spot = getSelectedBuildSpot();
        if (spot) bfFocusWorldPoint(spot.wx, spot.wy, 1.7);
      });
    });
  }

  function bfSelectBuildSpot(idx) {
    bfSelectedIdx = idx;
    bfSelectedFarmIdx = -1;
    const selSpot = getSelectedBuildSpot();
    bfCachedRouteSteps = selSpot ? computeProgressionRoute(selSpot) : [];
    bfFarmingSpots = computeFarmingSpots(bfLandMask, selSpot);
    renderBaseFinderResults();
    renderBaseFinderFarming();
    renderBaseFinderRoute();
    scheduleBfMapRender();
    renderMonumentAtlas();
  }

  function renderBaseFinderFarming() {
    const farmEl = document.getElementById('bfFarmingList');
    const farmBadge = document.getElementById('bfFarmCountBadge');
    if (farmBadge) {
      farmBadge.textContent = bfFarmingSpots && bfFarmingSpots.length > 0 ? `(${bfFarmingSpots.length})` : '';
    }
    if (!farmEl) return;
    const selSpot = getSelectedBuildSpot();
    const selLabel = selSpot
      ? (bfSelectedIdx === -1 ? `🥷 Under-Radar [${selSpot.grid}]` : bfSelectedIdx === -2 ? `🌊 Coastline [${selSpot.grid}]` : bfSelectedIdx === -3 ? `💧 Tea/Farm [${selSpot.grid}]` : bfSelectedIdx === -4 ? `🎯 Inspected [${selSpot.grid}]` : `#${bfSelectedIdx + 1} [${selSpot.grid}]`)
      : 'selected spot';

    if (!bfFarmingSpots || bfFarmingSpots.length === 0) {
      farmEl.innerHTML = `<div style="padding:14px; text-align:center; color:var(--text-muted); font-size:12px;">No quarries or resource hotspots detected near ${escapeHtml(selLabel)} (or heatmaps still loading).</div>`;
      return;
    }

    farmEl.innerHTML =
      `<div style="font-size:11px; color:var(--text-muted); padding:0 2px 6px 2px;">Showing farming spots nearby <strong style="color:#fff;">${escapeHtml(selLabel)}</strong></div>` +
      bfFarmingSpots
        .map((fm, idx) => {
          const isSel = idx === bfSelectedFarmIdx;
          return `
            <div class="monument-item bf-farm-card ${isSel ? 'active' : ''}" data-farm-idx="${idx}" style="padding:10px 12px;">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                <div style="font-family:var(--font-display); font-weight:700; font-size:13.5px; color:#fff;">
                  ${escapeHtml(fm.icon)} ${escapeHtml(fm.title)}
                </div>
                <span class="keycard-tag keycard-Fuse">[${escapeHtml(fm.grid)}]${fm.distBase !== null ? ` • ${fm.distBase}m from ${escapeHtml(selLabel)}` : ''}</span>
              </div>
              <div style="font-size:11.5px; color:var(--text-secondary); margin-top:4px;">${escapeHtml(fm.detail)}</div>
            </div>
          `;
        })
        .join('');

    farmEl.querySelectorAll('.bf-farm-card').forEach((card) => {
      card.addEventListener('click', () => {
        bfSelectedFarmIdx = parseInt(card.getAttribute('data-farm-idx'), 10);
        renderBaseFinderFarming();
        renderBaseFinderMap();
      });
      card.addEventListener('dblclick', () => {
        const idx = parseInt(card.getAttribute('data-farm-idx'), 10);
        const fm = bfFarmingSpots[idx];
        if (fm) bfFocusWorldPoint(fm.wx, fm.wy, 1.7);
      });
    });
  }

  function computeProgressionRoute(spot) {
    if (!spot || !bfMapData) return [];
    const mons = bfMapData.monuments || [];
    const mapSize = bfMapData.size || 4000;
    const findNearest = (matcher) => {
      let best = null;
      let bestD = Infinity;
      for (const m of mons) {
        if (!matcher(String(m.type || '').toLowerCase())) continue;
        const d = Math.hypot(m.x - spot.wx, m.y - spot.wy);
        if (d < bestD) {
          bestD = d;
          best = m;
        }
      }
      return best ? { ...best, dist: Math.round(bestD), grid: bfWorldToGrid(best.x, best.y, mapSize) } : null;
    };

    const greenCardMon = findNearest((t) => t.includes('supermarket') || t.includes('gas station') || t.includes('lighthouse') || t.includes('junkyard') || t.includes('ferry'));
    const nearWarehouse = findNearest((t) => t.includes('warehouse'));
    const usedFerryStep1 = greenCardMon && String(greenCardMon.type || '').toLowerCase().includes('ferry') && (!nearWarehouse || greenCardMon.dist <= 850 || greenCardMon.dist <= nearWarehouse.dist + 200);
    const step2 =
      findNearest((t) => (bfIsSewerBranch(t) || t.includes('satellite') || t.includes('harbor') || (!usedFerryStep1 && t.includes('ferry')) || t.includes('radtown') || t.includes('sphere tank'))) ||
      findNearest((t) => t.includes('ferry'));
    const step3 =
      findNearest(
        (t) =>
          t.includes('water treatment') ||
          t.includes('powerplant') ||
          t.includes('power plant') ||
          t.includes('train yard') ||
          t.includes('trainyard') ||
          t.includes('airfield') ||
          t.includes('arctic research')
      ) || findNearest((t) => bfTier2ProgWeight(t) > 0);
    const step4 = findNearest((t) => t.includes('underwater lab') || t.includes('fishing village') || t.includes('oil'));

    const route = [];
    if (greenCardMon && (!nearWarehouse || greenCardMon.dist <= 850 || greenCardMon.dist <= nearWarehouse.dist + 200)) {
      const isFerryStep1 = String(greenCardMon.type || '').toLowerCase().includes('ferry');
      route.push({
        step: isFerryStep1 ? '1. Green Card (+ Blue Bonus)' : '1. Green Card & Scrap',
        color: '#a3e635',
        name: greenCardMon.type,
        grid: greenCardMon.grid,
        dist: greenCardMon.dist,
        wx: greenCardMon.x,
        wy: greenCardMon.y,
        note: isFerryStep1
          ? 'Spawns FREE Green Card on-site + Green Recycler — bring 1× Fuse to immediately unlock Ferry\'s Blue Card too!'
          : 'Guaranteed Green Card on-site + crates/recycler (or farm Road Scientists along any road).'
      });
    } else if (nearWarehouse) {
      route.push({
        step: '1. Road Scientists + Scrap',
        color: '#a3e635',
        name: `Road / Mining Outpost`,
        grid: nearWarehouse.grid,
        dist: nearWarehouse.dist,
        wx: nearWarehouse.x,
        wy: nearWarehouse.y,
        note: `Mining Outpost has NO Green Card spawn — farm Road Scientists on the road (~8% Green Card drop) & recycle here${greenCardMon ? ` (nearest desk: ${greenCardMon.type} [${greenCardMon.grid}], ${greenCardMon.dist}m)` : ''}.`
      });
    } else if (greenCardMon) {
      route.push({
        step: '1. Green Card (or Road Scientists)',
        color: '#a3e635',
        name: greenCardMon.type,
        grid: greenCardMon.grid,
        dist: greenCardMon.dist,
        wx: greenCardMon.x,
        wy: greenCardMon.y,
        note: `Nearest guaranteed Green Card desk is ${greenCardMon.dist}m away — farming Road Scientists near base is usually faster!`
      });
    } else {
      route.push({
        step: '1. Green Card Farm',
        color: '#a3e635',
        name: 'Roadside Scientists',
        grid: spot.grid,
        dist: 0,
        wx: spot.wx,
        wy: spot.wy,
        note: 'No Green Card desk monument on map — kill Road Scientists along roads (~8% Green Card drop) + hit barrels for early scrap.'
      });
    }

    if (step2) {
      route.push({
        step: '2. Blue Card Puzzle',
        color: '#38bdf8',
        name: step2.type,
        grid: step2.grid,
        dist: step2.dist,
        wx: step2.x,
        wy: step2.y,
        note: 'Bring 1× Green Card + 1× Fuse → loot Blue Card + Blueprint Page + crates.'
      });
    }
    if (step3) {
      const rule = BF_MONUMENT_STYLE_RULES.find((r) => String(step3.type || '').toLowerCase().includes(r.match));
      const recText = rule && rule.rec > 0 ? ` • ${rule.rec}× Recycler` : '';
      const t3 = String(step3.type || '').toLowerCase();
      const s3Note = t3.includes('abandoned military')
        ? `No puzzle needed — loot MLRS crates/Military Crates${recText}.`
        : t3.includes('arctic research')
          ? `Bring 1× Blue Card (0 Fuses!) → Red Card + 2× BP Pages${recText}.`
          : t3.includes('airfield') || t3.includes('train')
            ? `Bring Blue (+ Green) Card + Fuses → Red Card + BP Pages${recText}.`
            : `Bring 1× Blue Card + 1× Fuse → Red Card + Mil Crates${recText}.`;
      route.push({
        step: '3. Tier 2 & Red Card',
        color: '#fb923c',
        name: step3.type,
        grid: step3.grid,
        dist: step3.dist,
        wx: step3.x,
        wy: step3.y,
        note: s3Note
      });
    }
    if (step4) {
      const isLab = String(step4.type || '').toLowerCase().includes('underwater lab');
      const labNote =
        isLab && step4.hasRedKeycard === true
          ? 'Red Keycard room confirmed — bring Green/Blue/Red + 3 Fuses.'
          : isLab
            ? 'Low-key ocean loot (scout layout for Red Card room; bring sub/scuba).'
            : 'Safe boat/sub access or offshore Tier 3 Red Card run.';
      route.push({
        step: '4. Ocean / Endgame Loop',
        color: '#2dd4bf',
        name: step4.type,
        grid: step4.grid,
        dist: step4.dist,
        wx: step4.x,
        wy: step4.y,
        note: labNote
      });
    }
    return route;
  }

  function bfFocusWorldPoint(wx, wy, zoomTarget = 1.65) {
    if (!bfMapData || wx === undefined || wy === undefined) return;
    bfPanX = wx;
    bfPanY = wy;
    bfZoom = Math.max(bfZoom, zoomTarget);
    renderBaseFinderMap();
  }

  function renderBaseFinderRoute() {
    const routeEl = document.getElementById('bfRouteList');
    if (!routeEl) return;
    const spot = getSelectedBuildSpot();
    if (!spot) return;
    const steps = computeProgressionRoute(spot);
    if (!steps.length) {
      routeEl.innerHTML = `<div style="padding:12px; text-align:center; color:var(--text-muted); font-size:12px;">No progression monuments found on this map.</div>`;
      return;
    }
    routeEl.innerHTML = steps
      .map(
        (st, idx) => {
          const sCol = safeCssColor(st.color, '#38bdf8');
          return `
        <div class="monument-item bf-route-step-card" data-route-idx="${idx}" style="padding:9px 12px; border-left:3px solid ${sCol}; cursor:pointer;" title="Click to focus map on ${escapeHtml(st.name)}">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
            <div style="font-family:var(--font-display); font-weight:700; font-size:13px; color:${sCol};">${escapeHtml(st.step)}: <span style="color:#fff;">${escapeHtml(st.name)}</span></div>
            <span class="keycard-tag keycard-Fuse">[${escapeHtml(st.grid)}] • ${st.dist > 0 ? `${st.dist}m` : 'Roads'}</span>
          </div>
          <div style="font-size:11.5px; color:var(--text-secondary); margin-top:3px;">${escapeHtml(st.note)}</div>
        </div>
      `;
        }
      )
      .join('');

    routeEl.querySelectorAll('.bf-route-step-card').forEach((card) => {
      card.addEventListener('click', () => {
        const idx = parseInt(card.getAttribute('data-route-idx'), 10);
        const st = steps[idx];
        if (st) bfFocusWorldPoint(st.wx, st.wy, 1.55);
      });
    });
  }

  function rerunBaseFinderScoring() {
    if (!bfMapData) return;
    if (!bfLandMask || bfLandMask._srcImg !== bfLoadedImage || bfLandMask._mapSize !== bfMapData.size) {
      bfLandMask = bfLoadedImage ? bfBuildLandMask(bfLoadedImage, bfMapData.size, bfMapData.monuments) : null;
    }
    bfTopSpots = computeRecommendedBuildSpots();
    bfSelectedIdx = 0;
    bfSelectedFarmIdx = -1;
    const selSpot = getSelectedBuildSpot();
    bfCachedRouteSteps = selSpot ? computeProgressionRoute(selSpot) : [];
    bfFarmingSpots = computeFarmingSpots(bfLandMask, selSpot);
    renderBaseFinderResults();
    renderBaseFinderFarming();
    renderBaseFinderRoute();
    scheduleBfMapRender();
    renderMonumentAtlas();
  }

  async function bfLoadHeatmapCanvas(key, data) {
    const loadImg = (url) =>
      new Promise((resolve) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = () => resolve(null);
        im.src = `/api/rustmaps/image?url=${encodeURIComponent(url)}`;
      });

    const baseUrl = data?.heatMapBaseUrls?.[key];
    const mapSize = Number(data?.size) || 4000;
    if (baseUrl) {
      const half = mapSize / 2;
      const zBase = -Math.ceil(Math.log2(Math.max(1, half / 256)));
      const zHi = zBase + 1;
      const hiSpan = 256 * Math.pow(2, -zHi);
      const tryZooms = hiSpan >= half * 0.88 ? [zHi, zBase] : [zBase];
      const quadCoords = [
        { tx: -1, ty: -1, dx: 0, dy: 0 },
        { tx: 0, ty: -1, dx: 256, dy: 0 },
        { tx: -1, ty: 0, dx: 0, dy: 256 },
        { tx: 0, ty: 0, dx: 256, dy: 256 }
      ];

      for (const z of tryZooms) {
        const tileSpan = 256 * Math.pow(2, -z);
        const loaded = await Promise.all(
          quadCoords.map(async (q) => ({
            q,
            im: await loadImg(`${baseUrl}${z}/${q.tx}/${q.ty}.png`)
          }))
        );
        if (loaded.every((item) => item.im !== null) || (z === tryZooms[tryZooms.length - 1] && loaded.some((item) => item.im !== null))) {
          const stitched = document.createElement('canvas');
          stitched.width = 512;
          stitched.height = 512;
          const sCtx = stitched.getContext('2d');
          for (const { q, im } of loaded) {
            if (im) sCtx.drawImage(im, q.dx, q.dy, 256, 256);
          }
          const fullWorld = 2 * tileSpan;
          const norm = document.createElement('canvas');
          norm.width = 512;
          norm.height = 512;
          const nCtx = norm.getContext('2d');
          if (fullWorld >= mapSize) {
            const cropXY = ((tileSpan - half) / fullWorld) * 512;
            const cropWH = (mapSize / fullWorld) * 512;
            nCtx.drawImage(stitched, cropXY, cropXY, cropWH, cropWH, 0, 0, 512, 512);
          } else {
            const dstXY = ((half - tileSpan) / mapSize) * 512;
            const dstWH = (fullWorld / mapSize) * 512;
            nCtx.drawImage(stitched, 0, 0, 512, 512, dstXY, dstXY, dstWH, dstWH);
          }
          return { raw: norm, visual: bfColorizeHeatmapCanvas(norm, key) };
        }
      }
    }

    const fallbackUrl = data?.heatMaps?.[key];
    if (fallbackUrl) {
      const fbImg = await loadImg(fallbackUrl);
      if (fbImg) {
        const norm = document.createElement('canvas');
        norm.width = 512;
        norm.height = 512;
        norm.getContext('2d').drawImage(fbImg, 0, 0, 512, 512);
        return { raw: norm, visual: bfColorizeHeatmapCanvas(norm, key) };
      }
    }
    return null;
  }

  let bfAutoLoadedLiveSeedKey = '';
  let bfExternalLoadSeedFn = null;

  function initBaseFinderModule() {
    const analyzeBtn = document.getElementById('bfAnalyzeBtn');
    const urlInput = document.getElementById('bfMapUrlInput');
    const statusEl = document.getElementById('bfStatusBar');
    const metaEl = document.getElementById('bfMapMetaLabel');
    const recentBar = document.getElementById('bfRecentMapsBar');
    const RECENT_MAPS_KEY = 'rust_companion_recent_maps_v1';

    function bfGetRecentMaps() {
      try {
        const raw = localStorage.getItem(RECENT_MAPS_KEY);
        const arr = raw ? JSON.parse(raw) : [];
        return Array.isArray(arr) ? arr : [];
      } catch (_) {
        return [];
      }
    }

    function bfSaveRecentMap(entry) {
      const next = [entry, ...bfGetRecentMaps().filter((m) => m.id !== entry.id)].slice(0, 5);
      try {
        localStorage.setItem(RECENT_MAPS_KEY, JSON.stringify(next));
      } catch (_) {}
      bfRenderRecentMaps();
    }

    function bfRenderRecentMaps() {
      if (!recentBar) return;
      const list = bfGetRecentMaps();
      if (!list.length) {
        recentBar.innerHTML = '';
        return;
      }
      recentBar.innerHTML =
        `<span style="font-size:11px; color:var(--text-muted); font-weight:700;">RECENT MAPS:</span>` +
        list
          .map(
            (m) =>
              `<button class="filter-pill bf-recent-pill" data-map-url="${escapeHtml(m.url)}" style="padding:3px 9px; font-size:11px;">🗺️ ${escapeHtml(m.id)}</button>`
          )
          .join('');
      recentBar.querySelectorAll('.bf-recent-pill').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (urlInput) urlInput.value = btn.getAttribute('data-map-url') || '';
          runAnalyze();
        });
      });
    }

    async function runAnalyze({ silent = false } = {}) {
      const url = urlInput?.value.trim();
      if (!url) {
        if (!silent) alert('Paste a RustMaps.com URL (e.g. https://rustmaps.com/map/4250_1337420) or size_seed first!');
        return;
      }
      if (window.location.protocol === 'file:') {
        if (!silent) alert('Backend server required to fetch RustMaps data.');
        return;
      }

      const oldText = analyzeBtn ? analyzeBtn.textContent : '';
      if (analyzeBtn) {
        analyzeBtn.textContent = '⏳ Analyzing Map...';
        analyzeBtn.disabled = true;
      }
      if (statusEl) statusEl.textContent = 'Fetching map & monuments from RustMaps...';

      try {
        let data = null;
        let usedRustPlusFallback = false;
        try {
          const res = await fetch('/api/rustmaps/analyze', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
          });
          const parsed = await res.json();
          if (!res.ok || parsed.error) {
            throw new Error(parsed.error || 'Failed to analyze map');
          }
          data = parsed;
        } catch (rmErr) {
          const tel = appState.rustPlusTelemetry || DEFAULT_RUSTPLUS_TELEMETRY;
          const rpMons = Array.isArray(tel.mapMeta?.monuments) ? tel.mapMeta.monuments : [];
          if (rpMons.length > 0 && tel.mapMeta?.imageUrl) {
            const rpSize = Number(tel.serverInfo?.mapSize || tel.mapMeta?.mapSize || 4250);
            const rpSeed = Number(tel.serverInfo?.seed || 0);
            data = {
              ok: true,
              rustmapsUrl: '',
              fromRustPlus: true,
              mapWidth: Number(tel.mapMeta?.width || 0),
              mapHeight: Number(tel.mapMeta?.height || 0),
              oceanMargin: Number(tel.mapMeta?.oceanMargin || 0),
              id: `${rpSize}_${rpSeed}`,
              size: rpSize,
              seed: rpSeed,
              imageUrl: tel.mapMeta.imageUrl,
              buildingBlockArea: null,
              biomePercentages: {},
              heatMaps: {},
              heatMapBaseUrls: {},
              monuments: rpMons
                .map((m) => {
                  const type = bfRustPlusTokenToCanonicalType(m.token);
                  if (!type) return null;
                  return { type, nameOverride: m.token || '', hasRedKeycard: null, x: Number(m.wx || 0), y: Number(m.wy || 0) };
                })
                .filter(Boolean)
            };
            usedRustPlusFallback = true;
          } else {
            throw rmErr;
          }
        }

        bfMapData = data;
        bfCustomTargetMonument = null;
        bfInspectedSpot = null;
        bfPrepareNoBuildData(data);
        bfZoom = bfComputeFitZoom();
        bfPanX = 0;
        bfPanY = 0;
        bfHeatmapImages = {};
        bfHeatmapGrids = {};
        bfHeatmapSourceMode = 'none';
        bfLandMask = null;
        invalidateBfStaticLayer();
        if (!usedRustPlusFallback) {
          bfSaveRecentMap({
            id: `${data.size}_${data.seed}`,
            url: data.rustmapsUrl || `${data.size}_${data.seed}`
          });
        }
        if (metaEl) {
          metaEl.textContent = `Size: ${data.size} • Seed: ${data.seed || 'Custom'} • ${data.monuments.length} map features${usedRustPlusFallback ? ' (Rust+ Live Map Fallback)' : ' detected'}`;
        }
        if (statusEl) {
          statusEl.textContent = usedRustPlusFallback
            ? `🛰️ Loaded ${data.size}_${data.seed || 'Custom'} directly from Rust+ AppMap (${data.monuments.length} monuments) — scoring build spots...`
            : `✓ Loaded ${data.size}_${data.seed} (${data.monuments.length} monuments). Scanning coast, ore nodes & low-traffic grids...`;
        }

        // Preload RustMaps resource heatmaps (Nodes, Hemp, Berries, Horses, PlayerSpawns) in parallel
        const hmKeys = usedRustPlusFallback ? [] : ['Nodes', 'Hemp', 'Berries', 'Horses', 'PlayerSpawns'];
        const hmPromises = hmKeys.map(async (key) => {
          const hmRes = await bfLoadHeatmapCanvas(key, data);
          if (!hmRes || !hmRes.visual) return;
          bfHeatmapImages[key] = hmRes.visual;
          if (key === 'Nodes' || key === 'Hemp' || key === 'Berries' || key === 'PlayerSpawns') {
            bfHeatmapGrids[key] = bfBuildDensityGrid(hmRes.raw || hmRes.visual);
          }
        });

        const baseImgPromise = data.imageUrl
          ? new Promise((resolve) => {
              const img = new Image();
              img.onload = () => {
                const margin = data.fromRustPlus ? Number(data.oceanMargin || appState.rustPlusTelemetry?.mapMeta?.oceanMargin || 0) : 0;
                const mw = Number(data.mapWidth || appState.rustPlusTelemetry?.mapMeta?.width || img.naturalWidth || 0);
                const mh = Number(data.mapHeight || appState.rustPlusTelemetry?.mapMeta?.height || img.naturalHeight || mw);
                if (margin > 0 && mw > 2 * margin && mh > 2 * margin) {
                  const natW = img.naturalWidth || mw;
                  const natH = img.naturalHeight || mh;
                  const sx = margin * (natW / mw);
                  const sy = margin * (natH / mh);
                  const sw = (mw - 2 * margin) * (natW / mw);
                  const sh = (mh - 2 * margin) * (natH / mh);
                  const cropCanvas = document.createElement('canvas');
                  cropCanvas.width = Math.max(1, Math.round(sw));
                  cropCanvas.height = Math.max(1, Math.round(sh));
                  const cctx = cropCanvas.getContext('2d');
                  cctx.drawImage(img, sx, sy, sw, sh, 0, 0, cropCanvas.width, cropCanvas.height);
                  bfLoadedImage = cropCanvas;
                } else {
                  bfLoadedImage = img;
                }
                resolve();
              };
              img.onerror = () => {
                bfLoadedImage = null;
                resolve();
              };
              img.src = data.imageUrl.startsWith('/api/') ? data.imageUrl : `/api/rustmaps/image?url=${encodeURIComponent(data.imageUrl)}`;
            })
          : Promise.resolve((bfLoadedImage = null));

        await Promise.all([baseImgPromise, ...hmPromises]);
        if (bfLoadedImage) {
          bfLandMask = bfBuildLandMask(bfLoadedImage, data.size, data.monuments);
        }
        if (Object.keys(bfHeatmapImages).length > 0) {
          bfHeatmapSourceMode = 'rustmaps';
        } else if (bfLandMask) {
          bfBuildTerrainFallbackHeatmaps(bfLandMask);
        }
        invalidateBfStaticLayer();
        bfSyncHeatmapPillsUi();
        renderBfHeatmapLegend();
        rerunBaseFinderScoring();
        renderShopLiveMap();
        if (statusEl) {
          statusEl.textContent = `${usedRustPlusFallback ? '🛰️ Rust+ fallback' : '✓ Analysis'} complete for ${data.size}_${data.seed || 'Custom'}! Top spot: Grid ${bfTopSpots[0]?.grid || '-'} (${bfTopSpots[0]?.score || 0}/100)`;
        }
      } catch (err) {
        if (statusEl) statusEl.textContent = `⚠️ ${err.message}`;
        if (!silent) alert(err.message);
      } finally {
        if (analyzeBtn) {
          analyzeBtn.textContent = oldText;
          analyzeBtn.disabled = false;
        }
      }
    }

    bfExternalLoadSeedFn = (sizeSeed) => {
      if (!sizeSeed) return;
      if (urlInput) urlInput.value = sizeSeed;
      return runAnalyze({ silent: true });
    };

    analyzeBtn?.addEventListener('click', () => runAnalyze());
    urlInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') runAnalyze();
    });

    document.getElementById('bfTargetMonumentSelect')?.addEventListener('change', () => {
      bfCustomTargetMonument = null;
      rerunBaseFinderScoring();
    });
    const updateAdvScoringBadge = () => {
      const cntEl = document.getElementById('bfAdvFilterCount');
      if (!cntEl) return;
      const cbs = ['bfDeepSeaCb', 'bfLowTrafficCb', 'bfUnderwaterLabCb', 'bfFarmOreCb'];
      const onCount = cbs.filter((id) => Boolean(document.getElementById(id)?.checked)).length;
      cntEl.textContent = `(${onCount}/${cbs.length})`;
    };
    updateAdvScoringBadge();
    ['bfPlaystyleSelect', 'bfBiomePrefSelect', 'bfDeepSeaCb', 'bfLowTrafficCb', 'bfUnderwaterLabCb', 'bfFarmOreCb'].forEach((id) => {
      document.getElementById(id)?.addEventListener('change', () => {
        updateAdvScoringBadge();
        rerunBaseFinderScoring();
      });
    });
    document.getElementById('bfShowSpotsCb')?.addEventListener('change', scheduleBfMapRender);
    document.getElementById('bfShowMonumentsCb')?.addEventListener('change', scheduleBfMapRender);
    document.getElementById('bfShowNoBuildCb')?.addEventListener('change', () => {
      invalidateBfStaticLayer();
      scheduleBfMapRender();
    });
    document.getElementById('bfShowRouteCb')?.addEventListener('change', scheduleBfMapRender);
    document.getElementById('bfShowRustPlusCb')?.addEventListener('change', scheduleBfMapRender);
    document.getElementById('bfShowShopsCb')?.addEventListener('change', scheduleBfMapRender);
    document.getElementById('bfShowPinsCb')?.addEventListener('change', scheduleBfMapRender);
    document.getElementById('bfShowDeathsCb')?.addEventListener('change', scheduleBfMapRender);

    // Shared Squad Map Pins & Stashes (SSE Real-Time across Squad)
    const BF_PIN_CATEGORY_META = {
      pin: { label: 'Pin', icon: '📍', color: '#38bdf8' },
      stash: { label: 'Stash', icon: '🕳️', color: '#f59e0b' },
      sulfur: { label: 'Sulfur', icon: '🟡', color: '#eab308' },
      loot: { label: 'Loot', icon: '📦', color: '#22c55e' },
      raid: { label: 'Raid', icon: '💥', color: '#ef4444' },
      base: { label: 'TC / Base', icon: '🏠', color: '#a855f7' },
      danger: { label: 'Danger', icon: '⚠️', color: '#f97316' },
      farm: { label: 'Farm', icon: '⛏️', color: '#84cc16' }
    };
    let bfDropPinMode = false;
    let bfEditingPinId = '';
    let bfMovingPinId = '';
    let bfDraftPinCoords = { wx: 0, wy: 0, grid: '' };
    let bfDraftPinCat = 'pin';
    let bfDraftRaidPreset = {};

    const pinPopover = document.getElementById('bfPinEditorPopover');
    const pinDropModeBtn = document.getElementById('bfDropPinModeBtn');
    const measureModeBtn = document.getElementById('bfMeasureModeBtn');
    const measureBannerEl = document.getElementById('bfMeasureBanner');
    const inspectModeBtn = document.getElementById('bfInspectSpotModeBtn');
    const inspectBannerEl = document.getElementById('bfInspectBanner');
    const pinTitleEl = document.getElementById('bfPinEditorTitle');
    const pinLabelEl = document.getElementById('bfPinLabelInput');
    const pinColorEl = document.getElementById('bfPinColorInput');
    const pinCoordsEl = document.getElementById('bfPinCoordsLabel');
    const pinRaidSumEl = document.getElementById('bfPinRaidSummary');
    const pinSaveBtn = document.getElementById('bfPinSaveBtn');
    const pinMoveBtn = document.getElementById('bfPinMoveBtn');
    const pinFlyBtn = document.getElementById('bfPinFlyBtn');
    const pinDeleteBtn = document.getElementById('bfPinDeleteBtn');
    const pinCancelBtn = document.getElementById('bfPinCancelBtn');

    const formatPinRaidPresetSummary = (preset) => {
      const labels = {
        sheet_metal_door: 'Sheet',
        garage_door: 'Garage',
        armored_door: 'ArmDoor',
        stone_wall: 'StoneWall',
        metal_wall: 'MetalWall'
      };
      const entries = Object.entries(preset || {}).filter(([, q]) => Number(q) > 0);
      return entries.length ? entries.map(([k, q]) => `${q}× ${labels[k] || k}`).join(', ') : 'None tagged';
    };

    const syncPinRaidUi = () => {
      if (pinRaidSumEl) pinRaidSumEl.textContent = formatPinRaidPresetSummary(bfDraftRaidPreset);
    };

    const renderMeasureBanner = () => {
      if (!measureBannerEl) return;
      if (!bfMeasureMode && bfMeasurePoints.length === 0) {
        measureBannerEl.style.display = 'none';
        return;
      }
      measureBannerEl.style.display = 'flex';
      if (bfMeasurePoints.length === 0) {
        measureBannerEl.innerHTML = `<span>📏 <strong>Ruler ON:</strong> Click Point A on the map...</span><button type="button" id="bfMeasureClearBtn" class="btn btn-sm" style="padding:1px 6px;">✕ Exit</button>`;
      } else if (bfMeasurePoints.length === 1) {
        measureBannerEl.innerHTML = `<span>📏 Start [${escapeHtml(bfMeasurePoints[0].grid)}] — click Point B to calculate distance &amp; travel ETA</span><button type="button" id="bfMeasureClearBtn" class="btn btn-sm" style="padding:1px 6px;">↺ Clear</button>`;
      } else {
        const [a, b] = bfMeasurePoints;
        const dist = Math.round(Math.hypot(b.wx - a.wx, b.wy - a.wy));
        const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`);
        measureBannerEl.innerHTML = `<span>📏 <strong>${escapeHtml(a.grid)} → ${escapeHtml(b.grid)}</strong>: <strong style="color:#fff;">${dist.toLocaleString()}m</strong> • 🏃 ${fmt(Math.round(dist / 7.5))} • 🚁 ${fmt(Math.round(dist / 30))} • 🚤 ${fmt(Math.round(dist / 15))}</span><button type="button" id="bfMeasureClearBtn" class="btn btn-sm" style="padding:1px 6px;">✕ Clear</button>`;
      }
      measureBannerEl.querySelector('#bfMeasureClearBtn')?.addEventListener('click', () => {
        bfMeasurePoints = [];
        bfMeasureMode = false;
        syncDropModeBtnUi();
        renderMeasureBanner();
        renderBaseFinderMap();
      });
    };

    const renderInspectBanner = () => {
      if (!inspectBannerEl) return;
      if (!bfInspectSpotMode) {
        inspectBannerEl.style.display = 'none';
        return;
      }
      inspectBannerEl.style.display = 'flex';
      inspectBannerEl.innerHTML = `<span>🎯 <strong>Score Grid ON:</strong> Click anywhere on the map to score that grid${bfInspectedSpot ? ` (Last: <strong>[${escapeHtml(bfInspectedSpot.grid)}] ${bfInspectedSpot.score}/100</strong>)` : ''}</span><button type="button" id="bfInspectExitBtn" class="btn btn-sm" style="padding:1px 6px;">✕ Exit</button>`;
      inspectBannerEl.querySelector('#bfInspectExitBtn')?.addEventListener('click', () => {
        bfInspectSpotMode = false;
        syncDropModeBtnUi();
        renderInspectBanner();
      });
    };

    const syncDropModeBtnUi = () => {
      if (pinDropModeBtn) {
        pinDropModeBtn.textContent = bfMovingPinId ? '🎯 Click Spot' : bfDropPinMode ? '📌 Dropping' : '📌 +Pin';
        pinDropModeBtn.classList.toggle('active', Boolean(bfDropPinMode || bfMovingPinId));
        pinDropModeBtn.style.borderColor = bfMovingPinId ? '#38bdf8' : 'rgba(245,158,11,0.45)';
      }
      if (measureModeBtn) {
        measureModeBtn.textContent = bfMeasureMode ? '📏 Ruler (ON)' : '📏 Ruler';
        measureModeBtn.classList.toggle('active', bfMeasureMode);
      }
      if (inspectModeBtn) {
        inspectModeBtn.textContent = bfInspectSpotMode ? '🎯 Scoring (ON)' : '🎯 Score Grid';
        inspectModeBtn.classList.toggle('active', bfInspectSpotMode);
      }
      const cvsEl = document.getElementById('bfMapCanvas');
      if (cvsEl) cvsEl.style.cursor = bfDropPinMode || bfMovingPinId || bfMeasureMode || bfInspectSpotMode ? 'crosshair' : 'grab';
    };

    inspectModeBtn?.addEventListener('click', () => {
      bfInspectSpotMode = !bfInspectSpotMode;
      if (bfInspectSpotMode) {
        bfMeasureMode = false;
        bfMeasurePoints = [];
        bfDropPinMode = false;
        bfMovingPinId = '';
      }
      syncDropModeBtnUi();
      renderMeasureBanner();
      renderInspectBanner();
    });

    measureModeBtn?.addEventListener('click', () => {
      bfMeasureMode = !bfMeasureMode;
      if (bfMeasureMode) {
        bfInspectSpotMode = false;
        bfDropPinMode = false;
        bfMovingPinId = '';
        bfMeasurePoints = [];
      } else {
        bfMeasurePoints = [];
      }
      syncDropModeBtnUi();
      renderMeasureBanner();
      renderInspectBanner();
      renderBaseFinderMap();
    });

    const setPinCategoryUi = (cat, customColor = '') => {
      bfDraftPinCat = BF_PIN_CATEGORY_META[cat] ? cat : 'pin';
      document.querySelectorAll('#bfPinCatBar .filter-pill').forEach((b) => {
        b.classList.toggle('active', b.getAttribute('data-pcat') === bfDraftPinCat);
      });
      if (pinColorEl) pinColorEl.value = customColor || BF_PIN_CATEGORY_META[bfDraftPinCat].color;
    };

    const closePinPopover = () => {
      if (pinPopover) pinPopover.style.display = 'none';
      bfEditingPinId = '';
    };

    const openPinPopover = ({ wx, wy, existingPin = null }) => {
      const mapSize = Number(bfMapData?.size || appState.rustPlusTelemetry?.serverInfo?.mapSize || appState.rustPlusShopConfig?.mapSize || 4000);
      const grid = existingPin?.grid || bfWorldToGrid(wx, wy, mapSize);
      bfEditingPinId = existingPin ? String(existingPin.id) : '';
      bfDraftPinCoords = { wx: Number(wx) || 0, wy: Number(wy) || 0, grid };
      bfDraftRaidPreset = existingPin?.raidPreset ? { ...existingPin.raidPreset } : {};
      syncPinRaidUi();
      if (pinTitleEl) pinTitleEl.textContent = existingPin ? '✏️ EDIT SHARED SQUAD PIN' : '📌 DROP SHARED SQUAD PIN';
      setPinCategoryUi(existingPin?.category || 'pin', existingPin?.color || '');
      if (pinLabelEl) pinLabelEl.value = existingPin?.label || '';
      if (pinCoordsEl) {
        pinCoordsEl.textContent = `Grid [${grid}] • (${Math.round(bfDraftPinCoords.wx)}, ${Math.round(bfDraftPinCoords.wy)})${existingPin?.placedBy ? ` • by ${existingPin.placedBy}` : ''}`;
      }
      if (pinMoveBtn) pinMoveBtn.style.display = existingPin ? 'inline-flex' : 'none';
      if (pinFlyBtn) pinFlyBtn.style.display = existingPin ? 'inline-flex' : 'none';
      if (pinDeleteBtn) pinDeleteBtn.style.display = existingPin ? 'inline-flex' : 'none';
      if (pinPopover) pinPopover.style.display = 'block';
      pinLabelEl?.focus();
    };

    document.querySelectorAll('#bfPinRaidPresetWrap .bf-pin-raid-add').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rt = btn.getAttribute('data-rt');
        if (!rt) return;
        bfDraftRaidPreset[rt] = (Number(bfDraftRaidPreset[rt]) || 0) + 1;
        syncPinRaidUi();
      });
    });
    document.getElementById('bfPinRaidClearBtn')?.addEventListener('click', () => {
      bfDraftRaidPreset = {};
      syncPinRaidUi();
    });
    document.getElementById('bfPinSendRaidBtn')?.addEventListener('click', () => {
      const entries = Object.entries(bfDraftRaidPreset || {}).filter(([, q]) => Number(q) > 0);
      if (!entries.length) {
        alert('Tap +Sheet, +Garage, +StoneWall, etc. first to tag enemy doors/walls on this pin.');
        return;
      }
      entries.forEach(([targetId, qty]) => {
        const cur = appState.raidQueue || [];
        const existing = cur.find((x) => x.targetId === targetId && x.mode === 'combo');
        if (existing) existing.qty += Number(qty);
        else cur.push({ targetId, qty: Number(qty), mode: 'combo' });
        appState.raidQueue = cur;
      });
      syncStateToServer();
      renderRaidPlanner();
      renderRaidStashReadiness();
      document.querySelector('.nav-tab[data-tab="tab-raid"]')?.click();
    });

    document.querySelectorAll('#bfPinCatBar .filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        setPinCategoryUi(btn.getAttribute('data-pcat') || 'pin');
      });
    });

    pinDropModeBtn?.addEventListener('click', () => {
      bfMovingPinId = '';
      bfMeasureMode = false;
      bfMeasurePoints = [];
      bfInspectSpotMode = false;
      bfDropPinMode = !bfDropPinMode;
      syncDropModeBtnUi();
      renderMeasureBanner();
      renderInspectBanner();
    });

    pinCancelBtn?.addEventListener('click', () => {
      bfMovingPinId = '';
      syncDropModeBtnUi();
      closePinPopover();
    });

    pinMoveBtn?.addEventListener('click', () => {
      if (!bfEditingPinId) return;
      bfMovingPinId = bfEditingPinId;
      bfDropPinMode = false;
      syncDropModeBtnUi();
      if (pinPopover) pinPopover.style.display = 'none';
    });

    pinFlyBtn?.addEventListener('click', () => {
      setBfMapView(bfDraftPinCoords.wx, bfDraftPinCoords.wy, 2.0);
    });

    pinSaveBtn?.addEventListener('click', () => {
      const catMeta = BF_PIN_CATEGORY_META[bfDraftPinCat] || BF_PIN_CATEGORY_META.pin;
      const rawLabel = String(pinLabelEl?.value || '').trim();
      const label = rawLabel || catMeta.label;
      const color = String(pinColorEl?.value || catMeta.color);
      const list = Array.isArray(appState.squadPins) ? [...appState.squadPins] : [];
      const myMember = findMyRustPlusTeamMember(appState.rustPlusTelemetry);
      const author = myMember?.name || appState.squadName || 'Squad';
      const raidPresetCopy = Object.fromEntries(Object.entries(bfDraftRaidPreset || {}).filter(([, q]) => Number(q) > 0));
      if (bfEditingPinId) {
        const idx = list.findIndex((p) => String(p.id) === String(bfEditingPinId));
        if (idx >= 0) {
          list[idx] = {
            ...list[idx],
            category: bfDraftPinCat,
            icon: catMeta.icon,
            color,
            label,
            raidPreset: raidPresetCopy,
            updatedAt: Date.now()
          };
        }
      } else {
        list.unshift({
          id: 'spin-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
          category: bfDraftPinCat,
          icon: catMeta.icon,
          color,
          label,
          raidPreset: raidPresetCopy,
          wx: Number(bfDraftPinCoords.wx.toFixed(1)),
          wy: Number(bfDraftPinCoords.wy.toFixed(1)),
          grid: bfDraftPinCoords.grid,
          placedBy: author,
          updatedAt: Date.now()
        });
      }
      appState.squadPins = list.slice(0, 60);
      bfDropPinMode = false;
      bfMovingPinId = '';
      syncDropModeBtnUi();
      closePinPopover();
      syncStateToServer();
      renderSharedPinsStrip();
      renderBaseFinderMap();
    });

    pinDeleteBtn?.addEventListener('click', () => {
      if (!bfEditingPinId) return;
      appState.squadPins = (Array.isArray(appState.squadPins) ? appState.squadPins : []).filter(
        (p) => String(p.id) !== String(bfEditingPinId)
      );
      closePinPopover();
      syncStateToServer();
      renderSharedPinsStrip();
      renderBaseFinderMap();
    });
    document.getElementById('bfSyncServerBtn')?.addEventListener('click', () => {
      const info = appState.rustPlusTelemetry?.serverInfo;
      if (!info || !info.mapSize || !info.seed) {
        alert('Connect to Rust+ first so Server Seed & Map Size are known.');
        return;
      }
      if (urlInput) urlInput.value = `${info.mapSize}_${info.seed}`;
      runAnalyze();
    });

    // Zoom, Fit All, Island 100%, Full-Width Expand, and Drag-to-Pan controls
    const setZoomClamped = (nextZoom) => {
      bfZoom = Math.max(0.45, Math.min(4.5, nextZoom));
      scheduleBfMapRender();
    };
    document.getElementById('bfZoomInBtn')?.addEventListener('click', () => setZoomClamped(bfZoom * 1.24));
    document.getElementById('bfZoomOutBtn')?.addEventListener('click', () => setZoomClamped(bfZoom * 0.80));
    document.getElementById('bfZoomFitBtn')?.addEventListener('click', () => {
      bfPanX = 0;
      bfPanY = 0;
      setZoomClamped(bfComputeFitZoom());
    });
    document.getElementById('bfZoomResetBtn')?.addEventListener('click', () => {
      bfPanX = 0;
      bfPanY = 0;
      setZoomClamped(1);
    });
    const expandBtn = document.getElementById('bfExpandMapBtn');
    const layoutEl = document.getElementById('bfLayoutContainer');
    expandBtn?.addEventListener('click', () => {
      const expanded = layoutEl?.classList.toggle('bf-map-expanded');
      expandBtn.textContent = expanded ? '⤡ Split' : '⤢ Expand';
    });

    const bfCanvas = document.getElementById('bfMapCanvas');
    if (bfCanvas) {
      let dragging = false;
      let dragMoved = 0;
      let lastX = 0;
      let lastY = 0;
      bfCanvas.addEventListener('mousedown', (e) => {
        dragging = true;
        dragMoved = 0;
        lastX = e.clientX;
        lastY = e.clientY;
        bfCanvas.style.cursor = 'grabbing';
      });
      window.addEventListener('mouseup', () => {
        if (!dragging) return;
        dragging = false;
        bfCanvas.style.cursor = 'grab';
      });
      const getActiveBfMapSize = () => Number(bfMapData?.size || appState.rustPlusTelemetry?.serverInfo?.mapSize || 0);
      window.addEventListener('mousemove', (e) => {
        const mapSize = getActiveBfMapSize();
        if (!dragging || !mapSize) return;
        dragMoved += Math.hypot(e.clientX - lastX, e.clientY - lastY);
        const rect = bfCanvas.getBoundingClientRect();
        const scale = (bfCanvas.width / mapSize) * bfZoom;
        const dx = ((e.clientX - lastX) * bfCanvas.width) / Math.max(1, rect.width);
        const dy = ((e.clientY - lastY) * bfCanvas.height) / Math.max(1, rect.height);
        lastX = e.clientX;
        lastY = e.clientY;
        bfPanX -= dx / scale;
        bfPanY += dy / scale;
        scheduleBfMapRender();
      });
      bfCanvas.addEventListener('click', (e) => {
        const mapSize = getActiveBfMapSize();
        if (dragMoved >= 6 || !mapSize) return;
        const rect = bfCanvas.getBoundingClientRect();
        const cx = ((e.clientX - rect.left) * bfCanvas.width) / Math.max(1, rect.width);
        const cy = ((e.clientY - rect.top) * bfCanvas.height) / Math.max(1, rect.height);
        const scale = (bfCanvas.width / mapSize) * bfZoom;
        const clickWx = (cx - bfCanvas.width / 2) / scale + bfPanX;
        const clickWy = -(cy - bfCanvas.height / 2) / scale + bfPanY;

        if (bfMeasureMode) {
          const grid = bfWorldToGrid(clickWx, clickWy, mapSize);
          if (bfMeasurePoints.length >= 2) bfMeasurePoints = [{ wx: clickWx, wy: clickWy, grid }];
          else bfMeasurePoints = [...bfMeasurePoints, { wx: clickWx, wy: clickWy, grid }];
          renderMeasureBanner();
          scheduleBfMapRender();
          return;
        }

        if (bfInspectSpotMode) {
          const evaluated = bfEvaluateCustomWorldPoint(clickWx, clickWy);
          if (evaluated) {
            bfInspectedSpot = evaluated;
            bfSelectBuildSpot(-4);
            bfSwitchSubtab('spots');
            renderInspectBanner();
            if (statusEl) {
              statusEl.textContent = `🎯 Inspected Grid [${evaluated.grid}] — Score ${evaluated.score}/100${evaluated.buildBlockedReason ? ` (${evaluated.buildBlockedReason})` : ''}`;
            }
          }
          return;
        }

        if (bfMovingPinId) {
          const list = Array.isArray(appState.squadPins) ? [...appState.squadPins] : [];
          const idx = list.findIndex((p) => String(p.id) === String(bfMovingPinId));
          if (idx >= 0) {
            list[idx] = {
              ...list[idx],
              wx: Number(clickWx.toFixed(1)),
              wy: Number(clickWy.toFixed(1)),
              grid: bfWorldToGrid(clickWx, clickWy, mapSize),
              updatedAt: Date.now()
            };
            appState.squadPins = list;
            syncStateToServer();
            renderSharedPinsStrip();
            scheduleBfMapRender();
          }
          bfMovingPinId = '';
          syncDropModeBtnUi();
          return;
        }

        let nearestActionPin = null;
        let minDist = Infinity;
        for (const pin of bfRenderedPins) {
          if (!pin.selectAction) continue;
          const dist = Math.hypot(cx - pin.px, cy - pin.py);
          if (dist <= pin.r + 10 && dist < minDist) {
            minDist = dist;
            nearestActionPin = pin;
          }
        }

        if (bfDropPinMode || (e.shiftKey && !nearestActionPin)) {
          if (nearestActionPin?.selectAction?.type === 'squadPin') {
            openPinPopover({ wx: nearestActionPin.wx, wy: nearestActionPin.wy, existingPin: nearestActionPin.selectAction.pin });
          } else {
            openPinPopover({ wx: clickWx, wy: clickWy, existingPin: null });
          }
          return;
        }
        if (!nearestActionPin) return;

        if (nearestActionPin.selectAction.type === 'squadPin') {
          openPinPopover({ wx: nearestActionPin.wx, wy: nearestActionPin.wy, existingPin: nearestActionPin.selectAction.pin });
        } else if (nearestActionPin.selectAction.type === 'spot') {
          bfSelectBuildSpot(nearestActionPin.selectAction.idx);
        } else if (nearestActionPin.selectAction.type === 'farm') {
          bfSelectedFarmIdx = nearestActionPin.selectAction.idx;
          renderBaseFinderFarming();
          scheduleBfMapRender();
        } else if (nearestActionPin.selectAction.type === 'monument') {
          const mon = nearestActionPin.selectAction.monument;
          bfCustomTargetMonument = mon;
          rerunBaseFinderScoring();
          bfSwitchSubtab('spots');
          if (statusEl) {
            statusEl.textContent = `🎯 Ranked top build spots around ${mon.type} [${mon.grid}] — Best: Grid ${bfTopSpots[0]?.grid || '-'} (${bfTopSpots[0]?.score || 0}/100)`;
          }
        } else if (nearestActionPin.selectAction.type === 'shop') {
          const sh = nearestActionPin.selectAction.shop;
          if (sh) {
            setBfMapView(sh.wx, sh.wy, 2.2);
            const inp = document.getElementById('rpShopSearchInput');
            if (inp) inp.value = sh.grid || sh.name || '';
            if (typeof renderRustPlusShopsScanner === 'function') renderRustPlusShopsScanner();
            bfSwitchSubtab('shops');
          }
        } else if (['event', 'team', 'death'].includes(nearestActionPin.selectAction.type)) {
          setBfMapView(nearestActionPin.wx, nearestActionPin.wy, 1.9);
        }
      });
      const tooltipEl = document.getElementById('bfMapTooltip');
      const hudEl = document.getElementById('bfMapHudReadout');
      bfCanvas.addEventListener('mouseleave', () => {
        if (bfHoverRafId) {
          cancelAnimationFrame(bfHoverRafId);
          bfHoverRafId = 0;
        }
        if (tooltipEl) tooltipEl.style.display = 'none';
        if (hudEl) hudEl.style.display = 'none';
      });
      const updateHoverHud = (clientX, clientY) => {
        const mapSize = getActiveBfMapSize();
        if (dragging || !mapSize) return;
        const rect = bfCanvas.getBoundingClientRect();
        const scale = (bfCanvas.width / mapSize) * bfZoom;
        const cx = ((clientX - rect.left) * bfCanvas.width) / Math.max(1, rect.width);
        const cy = ((clientY - rect.top) * bfCanvas.height) / Math.max(1, rect.height);
        const wx = (cx - bfCanvas.width / 2) / scale + bfPanX;
        const wy = -(cy - bfCanvas.height / 2) / scale + bfPanY;
        const subGrid = bfWorldToSubGrid(wx, wy, mapSize);
        const selSpot = getSelectedBuildSpot();
        const selDist = selSpot ? Math.round(Math.hypot(wx - selSpot.wx, wy - selSpot.wy)) : null;

        if (hudEl) {
          hudEl.style.display = 'block';
          const isWaterPx = bfIsPointWater(bfLandMask, mapSize, wx, wy);
          const biomeLbl = bfLandMask ? bfGetBiomeLabel(bfLandMask, mapSize, wx, wy) : '';
          const nb = bfCheckNoBuildZone(wx, wy, 32, 14);
          const buildStatus = isWaterPx
            ? '<span style="color:#38bdf8;">🌊 WATER</span>'
            : nb.inside
              ? '<span style="color:#f87171;">🚫 BUILDING BLOCKED</span>'
              : nb.blocked
                ? `<span style="color:#fb923c;">⚠️ Too Close (${Math.max(0, nb.minClearance)}m)</span>`
                : `<span style="color:#4ade80;">🧱 Buildable (${nb.minClearance >= 900 ? 'Open' : `+${nb.minClearance}m`})</span>`;
          let resText = '';
          if (!isWaterPx && (bfHeatmapGrids.Nodes || bfHeatmapGrids.Hemp || bfHeatmapGrids.Berries)) {
            const nx = wx / mapSize + 0.5;
            const ny = 0.5 - wy / mapSize;
            if (nx >= 0 && nx <= 1 && ny >= 0 && ny <= 1) {
              const orePct = bfHeatmapGrids.Nodes ? Math.round(bfSampleDensity(bfHeatmapGrids.Nodes, nx, ny) * 100) : null;
              const hempPct = bfHeatmapGrids.Hemp ? Math.round(bfSampleDensity(bfHeatmapGrids.Hemp, nx, ny) * 100) : null;
              const berryPct = bfHeatmapGrids.Berries ? Math.round(bfSampleDensity(bfHeatmapGrids.Berries, nx, ny) * 100) : null;
              const resParts = [];
              if (orePct !== null) resParts.push(`<span style="color:#fbbf24;">⛏️${orePct}%</span>`);
              if (hempPct !== null) resParts.push(`<span style="color:#4ade80;">🌿${hempPct}%</span>`);
              if (berryPct !== null) resParts.push(`<span style="color:#e879f9;">🫐${berryPct}%</span>`);
              if (resParts.length) resText = ` • ${resParts.join(' ')}`;
            }
          }
          hudEl.innerHTML = `Grid ${escapeHtml(subGrid)}${biomeLbl && !isWaterPx ? ` (${escapeHtml(biomeLbl)})` : ''}${selDist !== null ? ` • ${selDist}m from ${bfSelectedIdx === -1 ? '🥷' : bfSelectedIdx === -2 ? '🌊' : bfSelectedIdx === -3 ? '💧' : bfSelectedIdx === -4 ? '🎯' : '#' + (bfSelectedIdx + 1)} [${escapeHtml(selSpot.grid)}]` : ''}${resText} • ${buildStatus}`;
        }

        if (tooltipEl) {
          let hit = null;
          let bestD = Infinity;
          for (const pin of bfRenderedPins) {
            const d = Math.hypot(cx - pin.px, cy - pin.py);
            if (d <= pin.r + 9 && d < bestD) {
              bestD = d;
              hit = pin;
            }
          }
          if (hit) {
            const distFromSel = selSpot ? Math.round(Math.hypot(hit.wx - selSpot.wx, hit.wy - selSpot.wy)) : null;
            const extraLines = [...hit.lines];
            if (distFromSel !== null) extraLines.push(`📍 ${distFromSel}m from [${selSpot.grid}]`);
            tooltipEl.innerHTML = `<div style="font-weight:700; color:${safeCssColor(hit.color, '#fff')}; margin-bottom:3px;">${escapeHtml(hit.title)}</div>` +
              extraLines.map((l) => `<div style="color:#cbd5e1; line-height:1.35;">${escapeHtml(l)}</div>`).join('');
            tooltipEl.style.display = 'block';
            const leftPx = Math.min(rect.width - 230, Math.max(8, clientX - rect.left + 14));
            const topPx = Math.min(rect.height - 95, Math.max(8, clientY - rect.top + 14));
            tooltipEl.style.left = `${leftPx}px`;
            tooltipEl.style.top = `${topPx}px`;
          } else {
            tooltipEl.style.display = 'none';
          }
        }
      };
      bfCanvas.addEventListener('mousemove', (e) => {
        if (dragging) return;
        const cx = e.clientX;
        const cy = e.clientY;
        if (bfHoverRafId) cancelAnimationFrame(bfHoverRafId);
        bfHoverRafId = requestAnimationFrame(() => {
          bfHoverRafId = 0;
          updateHoverHud(cx, cy);
        });
      });

      bfCanvas.addEventListener(
        'wheel',
        (e) => {
          const mapSize = getActiveBfMapSize();
          if (!mapSize) return;
          e.preventDefault();
          const rect = bfCanvas.getBoundingClientRect();
          const cx = ((e.clientX - rect.left) * bfCanvas.width) / Math.max(1, rect.width);
          const cy = ((e.clientY - rect.top) * bfCanvas.height) / Math.max(1, rect.height);
          const oldScale = (bfCanvas.width / mapSize) * bfZoom;
          const wxBefore = (cx - bfCanvas.width / 2) / oldScale + bfPanX;
          const wyBefore = -(cy - bfCanvas.height / 2) / oldScale + bfPanY;

          const factor = e.deltaY < 0 ? 1.16 : 0.86;
          const nextZoom = Math.max(0.45, Math.min(4.5, bfZoom * factor));
          if (nextZoom !== bfZoom) {
            bfZoom = nextZoom;
            const newScale = (bfCanvas.width / mapSize) * bfZoom;
            bfPanX = wxBefore - (cx - bfCanvas.width / 2) / newScale;
            bfPanY = wyBefore + (cy - bfCanvas.height / 2) / newScale;
            scheduleBfMapRender();
          }
        },
        { passive: false }
      );
    }

    document.querySelectorAll('#bfHeatmapPills .filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const hm = btn.getAttribute('data-hm') || 'none';
        if (hm === 'none') {
          bfActiveHeatmaps.clear();
        } else if (hm === 'all_farm') {
          const farmLayers = ['Nodes', 'Hemp', 'Berries'];
          const allOn = farmLayers.every((k) => bfActiveHeatmaps.has(k));
          if (allOn) farmLayers.forEach((k) => bfActiveHeatmaps.delete(k));
          else farmLayers.forEach((k) => bfActiveHeatmaps.add(k));
        } else if (bfActiveHeatmaps.has(hm)) {
          bfActiveHeatmaps.delete(hm);
        } else {
          bfActiveHeatmaps.add(hm);
        }
        bfSyncHeatmapPillsUi();
        renderBfHeatmapLegend();
        invalidateBfStaticLayer();
        scheduleBfMapRender();
      });
    });

    document.querySelectorAll('.bf-subtab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        bfSwitchSubtab(btn.getAttribute('data-bf-sub'));
      });
    });

    bfRenderRecentMaps();
    const recentMaps = bfGetRecentMaps();
    if (urlInput && !urlInput.value.trim() && recentMaps.length > 0) {
      urlInput.value = recentMaps[0].url;
      if (window.location.protocol !== 'file:') {
        runAnalyze({ silent: true });
      }
    }

    bfSyncHeatmapPillsUi();
    renderBfHeatmapLegend();
    renderBaseFinderMap();
  }

  // =========================================================================
  // MODULE 8: RUST+ LIVE TELEMETRY, TACTICAL RADAR, CHAT BOT & SMART DEVICES
  // =========================================================================
  let cachedShopMapImg = null;
  let cachedShopMapImgUrl = '';

  function findMyRustPlusTeamMember(tel) {
    const members = Array.isArray(tel?.teamMembers) ? tel.teamMembers : [];
    const myId = String(appState.rustPlusShopConfig?.playerId || appState.rustPlusShopConfig?.steamId || '');
    if (myId) {
      const exact = members.find((m) => String(m.steamId) === myId);
      if (exact) return exact;
    }
    return members.find((m) => m.isLeader) || members[0] || null;
  }

  function formatPlayerDistanceBearing(targetWx, targetWy, myMember) {
    if (!myMember || typeof myMember.wx !== 'number' || typeof myMember.wy !== 'number') return '';
    const dx = targetWx - myMember.wx;
    const dy = targetWy - myMember.wy;
    const dist = Math.round(Math.hypot(dx, dy));
    if (dist < 15) return '📏 Right next to you (<15m)';
    const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const angleDeg = (Math.atan2(dx, dy) * 180) / Math.PI;
    const compass = dirs[Math.round(((angleDeg + 360) % 360) / 45) % 8];
    const sprintSec = Math.round(dist / 7.5);
    const heliSec = Math.round(dist / 30);
    const fmt = (s) => (s >= 60 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${s}s`);
    return `📏 ${dist.toLocaleString()}m ${compass} from you • 🏃 ${fmt(sprintSec)} • 🚁 ${fmt(heliSec)}`;
  }

  function bfRustPlusTokenToCanonicalType(rawToken) {
    const s = String(rawToken || '').toLowerCase();
    if (!s || /cave|tunnel_entrance|swamp|substation|power_sub|bus_stop|bunker|rock|iceberg|ice_lake|ruin|glacier|canyon|cliff|bridge|mining_quarry_a/.test(s)) return '';
    if (s.includes('launch')) return 'Launch Site';
    if (s.includes('silo')) return 'Missile Silo';
    if (s.includes('military_tunnel')) return 'Military Tunnel';
    if (s.includes('abandoned_military')) return 'Military Base A';
    if (s.includes('oil') && s.includes('large')) return 'Large Oilrig';
    if (s.includes('oil') && s.includes('small')) return 'Oilrig';
    if (s.includes('powerplant') || s.includes('power_plant')) return 'Powerplant';
    if (s.includes('water_treatment')) return 'Water Treatment';
    if (s.includes('trainyard')) return 'Trainyard';
    if (s.includes('airfield')) return 'Airfield';
    if (s.includes('arctic')) return 'Arctic Research Base A';
    if (s.includes('excavator')) return 'Excavator';
    if (s.includes('outpost') && !s.includes('mining')) return 'Outpost';
    if (s.includes('bandit')) return 'Bandit Town';
    if (s.includes('fishing')) return 'Fishing Village';
    if (s.includes('harbor')) return 'Harbor';
    if (s.includes('ferry')) return 'Ferry Terminal';
    if (s.includes('underwater_lab')) return 'Underwater Lab';
    if (s.includes('dome') || s.includes('sphere')) return 'Sphere Tank';
    if (s.includes('sewer')) return 'Sewer Branch';
    if (s.includes('satellite')) return 'Satellite';
    if (s.includes('radtown')) return 'Radtown';
    if (s.includes('ziggurat')) return 'Ziggurat';
    if (s.includes('junkyard')) return 'Junkyard';
    if (s.includes('ranch') || s.includes('stables')) return 'Ranch';
    if (s.includes('barn')) return 'Large Barn';
    if (s.includes('waterwell')) return 'Water Well A';
    if (s.includes('supermarket')) return 'Supermarket';
    if (s.includes('gas_station') || s.includes('oxum')) return 'Gas Station';
    if (s.includes('mining_outpost')) return 'Warehouse';
    if (s.includes('lighthouse')) return 'Lighthouse';
    if (s.includes('sulfur') && s.includes('quarry')) return 'Sulfur Quarry';
    if (s.includes('hqm') && s.includes('quarry')) return 'HQM Quarry';
    if (s.includes('quarry')) return 'Stone Quarry';
    return '';
  }

  function formatTeamDeathAgo(tm) {
    if (!tm || tm.isAlive) return '';
    const dt = Number(tm.deathTime || 0);
    if (!dt || dt <= 0) return 'Dead';
    const sec = Math.max(0, Math.floor(Date.now() / 1000) - dt);
    if (sec < 60) return `${sec}s ago`;
    if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s ago`;
    return `${Math.floor(sec / 3600)}h ago`;
  }

  function formatWipeElapsed(wipeTimeSec) {
    const wt = Number(wipeTimeSec || 0);
    if (!wt || wt <= 0) return '';
    const sec = Math.max(0, Math.floor(Date.now() / 1000) - wt);
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  function formatRustPlusMonumentToken(rawToken) {
    const s = String(rawToken || '').toLowerCase();
    if (!s || /cave|tunnel|swamp|substation|power_sub|bus_stop|bunker|rock|iceberg|ice_lake|ruin|glacier|canyon|cliff|bridge|mining_quarry_a/.test(s)) return null;
    if (s.includes('launch')) return { label: 'Launch Site', color: '#ef4444', r: 7, isMajor: true };
    if (s.includes('silo')) return { label: 'Missile Silo', color: '#ef4444', r: 7, isMajor: true };
    if (s.includes('military_tunnel')) return { label: 'Mil Tunnels', color: '#ef4444', r: 7, isMajor: true };
    if (s.includes('oil') && s.includes('large')) return { label: 'Large Oil', color: '#ef4444', r: 7, isMajor: true };
    if (s.includes('oil') && s.includes('small')) return { label: 'Small Oil', color: '#f97316', r: 6.5, isMajor: true };
    if (s.includes('powerplant') || s.includes('power_plant')) return { label: 'Powerplant', color: '#f97316', r: 6.5, isMajor: true };
    if (s.includes('water_treatment')) return { label: 'Water Treat.', color: '#f97316', r: 6.5, isMajor: true };
    if (s.includes('trainyard')) return { label: 'Train Yard', color: '#f97316', r: 6.5, isMajor: true };
    if (s.includes('airfield')) return { label: 'Airfield', color: '#f97316', r: 6.5, isMajor: true };
    if (s.includes('arctic')) return { label: 'Arctic Base', color: '#38bdf8', r: 6, isMajor: true };
    if (s.includes('excavator')) return { label: 'Excavator', color: '#ef4444', r: 7, isMajor: true };
    if (s.includes('outpost') && !s.includes('mining')) return { label: 'Outpost', color: '#3b82f6', r: 6, isMajor: true };
    if (s.includes('bandit')) return { label: 'Bandit Camp', color: '#3b82f6', r: 6, isMajor: true };
    if (s.includes('fishing')) return { label: 'Fishing', color: '#22d3ee', r: 5, isMajor: false };
    if (s.includes('harbor')) return { label: 'Harbor', color: '#22d3ee', r: 5.5, isMajor: false };
    if (s.includes('ferry')) return { label: 'Ferry', color: '#22d3ee', r: 5, isMajor: false };
    if (s.includes('underwater_lab')) return { label: 'Lab', color: '#38bdf8', r: 5.5, isMajor: false };
    if (s.includes('dome') || s.includes('sphere')) return { label: 'The Dome', color: '#f97316', r: 5.5, isMajor: false };
    if (s.includes('sewer')) return { label: 'Sewer Branch', color: '#a3e635', r: 5.5, isMajor: false };
    if (s.includes('satellite')) return { label: 'Satellite', color: '#a3e635', r: 5, isMajor: false };
    if (s.includes('waterwell')) return { label: 'Water Well', color: '#22d3ee', r: 4, isMajor: false };
    if (s.includes('supermarket')) return { label: 'Market', color: '#94a3b8', r: 4.5, isMajor: false };
    if (s.includes('gas_station') || s.includes('oxum')) return { label: "Oxum's", color: '#94a3b8', r: 4.5, isMajor: false };
    if (s.includes('mining_outpost')) return { label: 'Mining Outpost', color: '#94a3b8', r: 4.5, isMajor: false };
    if (s.includes('ranch') || s.includes('stables')) return { label: 'Ranch', color: '#22c55e', r: 4.5, isMajor: false };
    if (s.includes('barn')) return { label: 'Large Barn', color: '#22c55e', r: 4.5, isMajor: false };
    if (s.includes('junkyard')) return { label: 'Junkyard', color: '#a3e635', r: 5, isMajor: false };
    if (s.includes('lighthouse')) return { label: 'Lighthouse', color: '#94a3b8', r: 4.5, isMajor: false };
    if (s.includes('radtown')) return { label: 'Radtown', color: '#a3e635', r: 5, isMajor: false };
    if (s.includes('abandoned_military')) return { label: 'Aband. Mil.', color: '#f97316', r: 5, isMajor: false };
    if (s.includes('quarry')) return { label: s.includes('sulfur') ? 'Sulfur Quarry' : s.includes('hqm') ? 'HQM Quarry' : 'Stone Quarry', color: '#f59e0b', r: 4.5, isMajor: false };
    return null;
  }

  const RUSTPLUS_NOTE_COLORS = ['#eab308', '#3b82f6', '#22c55e', '#ef4444', '#a855f7', '#06b6d4'];
  const RUSTPLUS_NOTE_ICONS = ['📌', '💲', '🏠', '🪂', '🎯', '🛡️', '💀', '😴', '🛌', '🔫', '🪨', '📦'];

  function drawRustPlusOverlayOnCanvas(ctx, {
    toPx,
    scale,
    mapSize,
    showTeam = true,
    showEvents = true,
    showShops = true,
    showDeaths = true,
    showPins = true,
    pinOut = [],
    labelBoxes = null
  }) {
    const tel = appState.rustPlusTelemetry || DEFAULT_RUSTPLUS_TELEMETRY;
    if (!tel) return;
    const myMember = findMyRustPlusTeamMember(tel);

    // A. In-Game Map Notes (Death markers = type 0, Leader/Team pins = type 1)
    if ((showTeam || showDeaths) && Array.isArray(tel.mapNotes)) {
      tel.mapNotes.forEach((n) => {
        if (!Number.isFinite(n.wx) || !Number.isFinite(n.wy)) return;
        const isDeath = Number(n.type) === 0;
        if (isDeath && !showDeaths) return;
        if (!isDeath && !showTeam) return;
        const { px, py } = toPx(n.wx, n.wy);
        const cIdx = Number(n.colourIndex ?? n.color ?? 0) || 0;
        const color = isDeath ? '#ef4444' : (RUSTPLUS_NOTE_COLORS[cIdx] || '#eab308');
        const noteIcon = isDeath ? '✕' : (RUSTPLUS_NOTE_ICONS[Number(n.icon) || 0] || '');
        const grid = bfWorldToGrid(n.wx, n.wy, mapSize);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isDeath ? 7.5 : 7, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.lineWidth = n.isLeader ? 2 : 1.5;
        ctx.strokeStyle = n.isLeader ? '#fef08a' : '#090b0e';
        ctx.stroke();
        if (isDeath || (noteIcon && Number(n.icon) > 0)) {
          ctx.font = '700 8.5px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(noteIcon, px, py + 0.5);
        }
        if (n.label) {
          ctx.font = '700 9.5px "Inter", sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'alphabetic';
          ctx.strokeStyle = 'rgba(0,0,0,0.92)';
          ctx.lineWidth = 3;
          const lblText = `${n.isLeader ? '👑 ' : ''}${n.label}`;
          ctx.strokeText(lblText, px, py - 10);
          ctx.fillStyle = '#fef3c7';
          ctx.fillText(lblText, px, py - 10);
        }
        ctx.restore();
        const distLine = formatPlayerDistanceBearing(n.wx, n.wy, myMember);
        pinOut.push({
          px,
          py,
          r: 8,
          wx: n.wx,
          wy: n.wy,
          title: `${isDeath ? '💀 Death Marker' : n.isLeader ? '👑 Leader Map Note' : '📌 Map Note'}${n.label ? `: ${n.label}` : ''} [${grid}]`,
          color,
          lines: [
            isDeath ? 'Click skull → Fly to spot' : n.isLeader ? 'Team leader map marker' : 'Personal / team map marker',
            ...(distLine ? [distLine] : [])
          ],
          ...(isDeath ? { selectAction: { type: 'death', wx: n.wx, wy: n.wy } } : {})
        });
      });
    }

    // A2. Persistent 15-Min Teammate Death Markers (even after respawn!)
    if (showDeaths && Array.isArray(tel.recentDeaths)) {
      const deadCurrently = new Set(
        (Array.isArray(tel.teamMembers) ? tel.teamMembers : [])
          .filter((tm) => !tm.isAlive)
          .map((tm) => `${tm.steamId}:${Math.round(tm.wx)}:${Math.round(tm.wy)}`)
      );
      tel.recentDeaths.forEach((d) => {
        if (!d || !Number.isFinite(d.wx) || !Number.isFinite(d.wy)) return;
        const dupKey = `${d.steamId}:${Math.round(d.wx)}:${Math.round(d.wy)}`;
        if (deadCurrently.has(dupKey)) return;
        const { px, py } = toPx(d.wx, d.wy);
        const ago = formatTeamDeathAgo({ isAlive: false, deathTime: d.deathTime });
        const grid = d.grid || bfWorldToGrid(d.wx, d.wy, mapSize);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 9.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(239, 68, 68, 0.32)';
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#f87171';
        ctx.stroke();
        ctx.font = '11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('💀', px, py + 0.5);
        ctx.restore();
        const tag = `💀 ${d.name} [${grid}]${ago && ago !== 'Dead' ? ` • ${ago}` : ''}`;
        bfDrawCanvasPillLabel(ctx, tag, px, py, {
          color: '#fecaca',
          borderColor: 'rgba(248,113,113,0.65)',
          font: '700 9.5px "JetBrains Mono", monospace',
          offsetY: -17,
          labelBoxes
        });
        const distLine = formatPlayerDistanceBearing(d.wx, d.wy, myMember);
        pinOut.push({
          px,
          py,
          r: 10,
          wx: d.wx,
          wy: d.wy,
          title: `💀 ${d.name} Death [${grid}]`,
          color: '#f87171',
          lines: [`Died ${ago || 'recently'}`, distLine, 'Click skull → Fly to spot'].filter(Boolean),
          selectAction: { type: 'death', wx: d.wx, wy: d.wy }
        });
      });
    }

    // B. Live World Events (Cargo, Patrol Heli, CH47, Locked Crate, Explosion, Vendor, Named Event Zones)
    if (showEvents && Array.isArray(tel.liveEvents)) {
      tel.liveEvents.forEach((ev) => {
        const { px, py } = toPx(ev.wx, ev.wy);
        ctx.save();
        if (ev.type === 7 && ev.radius > 0) {
          ctx.beginPath();
          ctx.arc(px, py, Math.max(14, ev.radius * scale), 0, Math.PI * 2);
          ctx.fillStyle = `${ev.color || '#a855f7'}22`;
          ctx.fill();
          ctx.setLineDash([5, 4]);
          ctx.lineWidth = 1.6;
          ctx.strokeStyle = ev.color || '#a855f7';
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.beginPath();
        ctx.arc(px, py, 14, 0, Math.PI * 2);
        ctx.fillStyle = `${ev.color || '#ef4444'}33`;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = ev.color || '#ef4444';
        ctx.stroke();

        if ([4, 5, 8].includes(ev.type) && typeof ev.rotation === 'number') {
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate((-(ev.rotation || 0) * Math.PI) / 180);
          ctx.beginPath();
          ctx.moveTo(0, -23);
          ctx.lineTo(-4.5, -15);
          ctx.lineTo(4.5, -15);
          ctx.closePath();
          ctx.fillStyle = ev.color || '#38bdf8';
          ctx.fill();
          ctx.restore();
        }

        ctx.font = '14px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ev.icon || '⚡', px, py + 0.5);
        ctx.restore();

        const lbl = `${ev.label} [${ev.grid}]`;
        bfDrawCanvasPillLabel(ctx, lbl, px, py, {
          color: '#f8fafc',
          borderColor: ev.color || '#f43f5e',
          font: '700 10px "JetBrains Mono", monospace',
          offsetY: 22,
          labelBoxes
        });

        const distLine = formatPlayerDistanceBearing(ev.wx, ev.wy, myMember);
        const hintLine =
          ev.type === 6 ? 'Locked Crate active — start 15:00 hack timer from event bar!' :
          ev.type === 5 ? 'Cargo Ship circling map — timed locked crates onboard' :
          ev.type === 8 ? 'Patrol Helicopter roaming — take cover or pull' :
          ev.type === 2 ? '💥 Explosion / Raid Boom detected!' :
          'Live server event marker';

        pinOut.push({
          px,
          py,
          r: 15,
          wx: ev.wx,
          wy: ev.wy,
          title: `${ev.icon} ${ev.label} [${ev.grid}]`,
          color: ev.color || '#f43f5e',
          lines: [hintLine, distLine].filter(Boolean),
          selectAction: { type: 'event', event: ev }
        });
      });
    }

    // C. Live Squad Teammates GPS (highlighting "YOU" distinctively)
    if (showTeam && Array.isArray(tel.teamMembers)) {
      tel.teamMembers.forEach((tm) => {
        const isMe = myMember && String(tm.steamId) === String(myMember.steamId);
        const { px, py } = toPx(tm.wx, tm.wy);
        const dotColor = isMe ? '#22d3ee' : !tm.isOnline ? '#64748b' : !tm.isAlive ? '#ef4444' : '#38bdf8';
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, isMe ? 13 : 10, 0, Math.PI * 2);
        ctx.fillStyle = `${dotColor}33`;
        ctx.fill();
        if (isMe) {
          ctx.lineWidth = 1.8;
          ctx.strokeStyle = '#67e8f9';
          ctx.stroke();
        }

        ctx.beginPath();
        ctx.arc(px, py, isMe ? 7.5 : 6.5, 0, Math.PI * 2);
        ctx.fillStyle = dotColor;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = '#090b0e';
        ctx.stroke();
        ctx.restore();

        const deathAgo = !tm.isAlive ? formatTeamDeathAgo(tm) : '';
        const badge = `${isMe ? '⌖ YOU • ' : tm.isLeader ? '👑 ' : ''}${!tm.isAlive ? '💀 ' : ''}${tm.name} [${tm.grid}]${deathAgo && deathAgo !== 'Dead' ? ` • ${deathAgo}` : ''}`;
        bfDrawCanvasPillLabel(ctx, badge, px, py, {
          color: !tm.isAlive ? '#fecaca' : isMe ? '#67e8f9' : tm.isOnline ? '#bae6fd' : '#cbd5e1',
          borderColor: dotColor,
          font: isMe ? '800 10.5px "Inter", sans-serif' : '700 10px "Inter", sans-serif',
          offsetY: -18,
          labelBoxes
        });

        const distLine = !isMe ? formatPlayerDistanceBearing(tm.wx, tm.wy, myMember) : '';
        pinOut.push({
          px,
          py,
          r: 11,
          wx: tm.wx,
          wy: tm.wy,
          title: `${isMe ? '⌖ YOU — ' : tm.isLeader ? '👑 ' : ''}${tm.name} [${tm.grid}]`,
          color: dotColor,
          lines: [
            `Status: ${tm.isOnline ? 'Online' : 'Offline'} • ${tm.isAlive ? 'Alive' : `Dead (${deathAgo || 'Sleeping'})`}`,
            distLine
          ].filter(Boolean),
          selectAction: { type: 'team', member: tm }
        });
      });
    }

    // D. Live Rust+ Vending Machines (Shops)
    if (showShops && Array.isArray(tel.vendingMachines) && tel.vendingMachines.length > 0) {
      const shopQuery = String(document.getElementById('rpShopSearchInput')?.value || '').trim().toLowerCase();
      tel.vendingMachines.forEach((sh) => {
        if (!sh || !Number.isFinite(Number(sh.wx)) || !Number.isFinite(Number(sh.wy))) return;
        const wx = Number(sh.wx);
        const wy = Number(sh.wy);
        const { px, py } = toPx(wx, wy);
        const orders = Array.isArray(sh.sellOrders) ? sh.sellOrders : [];
        const hasMatch = Boolean(
          shopQuery &&
            (String(sh.name || '').toLowerCase().includes(shopQuery) ||
              String(sh.grid || '').toLowerCase().includes(shopQuery) ||
              orders.some(
                (o) =>
                  String(o.itemName || '').toLowerCase().includes(shopQuery) ||
                  String(o.itemShortname || '').toLowerCase().includes(shopQuery)
              ))
        );
        const baseCol = hasMatch ? '#facc15' : sh.outOfStock ? '#64748b' : '#22c55e';
        const rad = hasMatch ? 12 : 9;
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.fillStyle = hasMatch ? 'rgba(250, 204, 21, 0.34)' : sh.outOfStock ? 'rgba(100, 116, 139, 0.22)' : 'rgba(34, 197, 94, 0.25)';
        ctx.fill();
        ctx.lineWidth = hasMatch ? 2.4 : 1.5;
        ctx.strokeStyle = baseCol;
        ctx.stroke();

        ctx.font = `${hasMatch ? 12 : 10}px "Inter", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🛒', px, py + 0.5);
        ctx.restore();

        if (hasMatch) {
          bfDrawCanvasPillLabel(ctx, `🛒 ${sh.name} [${sh.grid}]`, px, py, {
            color: '#fef08a',
            borderColor: '#facc15',
            font: '700 9.5px "JetBrains Mono", monospace',
            offsetY: -16,
            labelBoxes
          });
        }

        const topOrders = orders.slice(0, 3).map((o) => {
          const bp = o.itemIsBp ? ' (BP)' : '';
          return `${o.quantity}× ${o.itemName}${bp} → ${o.costPerItem} ${o.currencyName} (${o.amountInStock > 0 ? `x${o.amountInStock}` : 'OUT'})`;
        });
        const distLine = formatPlayerDistanceBearing(wx, wy, myMember);
        pinOut.push({
          px,
          py,
          r: rad,
          wx,
          wy,
          title: `🛒 ${sh.name} [${sh.grid}]${sh.outOfStock ? ' (OUT OF STOCK)' : ''}`,
          color: baseCol,
          lines: [...(topOrders.length ? topOrders : ['No listed sell orders']), distLine, 'Click shop → Inspect in 🛒 Shops tab'].filter(Boolean),
          selectAction: { type: 'shop', shop: sh }
        });
      });
    }

    // E. Shared Real-Time Squad Map Pins & Stashes (SSE-Synced)
    if (showPins && Array.isArray(appState.squadPins)) {
      appState.squadPins.forEach((sp) => {
        if (!sp || !Number.isFinite(Number(sp.wx)) || !Number.isFinite(Number(sp.wy))) return;
        if (!bfPinMatchesFilter(sp, bfPinCategoryFilter)) return;
        const wx = Number(sp.wx);
        const wy = Number(sp.wy);
        const { px, py } = toPx(wx, wy);
        const col = sp.color || '#38bdf8';
        const grid = sp.grid || bfWorldToGrid(wx, wy, mapSize);
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 13, 0, Math.PI * 2);
        ctx.fillStyle = `${col}33`;
        ctx.fill();
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = col;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(px, py, 8.5, 0, Math.PI * 2);
        ctx.fillStyle = '#0f172a';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = col;
        ctx.stroke();

        ctx.font = '11px "Inter", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(sp.icon || '📍', px, py + 0.5);
        ctx.restore();

        const lbl = `[${grid}] ${String(sp.label || 'Pin').slice(0, 20)}`;
        bfDrawCanvasPillLabel(ctx, lbl, px, py, {
          color: '#f8fafc',
          borderColor: col,
          font: '700 10px "Inter", sans-serif',
          offsetY: -18,
          labelBoxes
        });

        const distLine = formatPlayerDistanceBearing(wx, wy, myMember);
        pinOut.push({
          px,
          py,
          r: 12,
          wx,
          wy,
          title: `${sp.icon || '📍'} ${sp.label || 'Pin'} [${grid}]`,
          color: col,
          lines: [
            `Category: ${sp.category || 'pin'}${sp.placedBy ? ` • Placed by ${sp.placedBy}` : ''}`,
            ...(distLine ? [distLine] : []),
            'Click pin → Rename, Move, Fly To or Delete'
          ],
          selectAction: { type: 'squadPin', pin: sp }
        });
      });
    }
  }

  function renderSharedPinsStrip() {
    const stripEl = document.getElementById('bfSharedPinsStrip');
    if (!stripEl) return;
    const pins = Array.isArray(appState.squadPins) ? appState.squadPins : [];
    if (!pins.length) {
      stripEl.style.display = 'none';
      return;
    }
    const filterDefs = [
      { key: 'all', label: `All (${pins.length})` },
      { key: 'raid', label: '💥 Raid' },
      { key: 'stash', label: '🕳️ Stash' },
      { key: 'sulfur', label: '🟡 Sulfur' },
      { key: 'base', label: '🏠 Base' },
      { key: 'danger', label: '⚠️ Danger' }
    ];
    const filteredPins = pins.filter((p) => bfPinMatchesFilter(p, bfPinCategoryFilter));
    stripEl.style.display = 'flex';
    stripEl.innerHTML =
      `<span style="font-size:10.5px; font-family:var(--font-mono); color:#fde68a; font-weight:700;">📌 SQUAD PINS (${filteredPins.length}/${pins.length}):</span>` +
      `<div class="pin-filter-bar">${filterDefs.map((f) => {
        const cnt = f.key === 'all' ? pins.length : pins.filter((p) => bfPinMatchesFilter(p, f.key)).length;
        const suffix = f.key !== 'all' && cnt > 0 ? ` (${cnt})` : '';
        return `<button type="button" class="pin-filter-pill ${bfPinCategoryFilter === f.key ? 'active' : ''}" data-pfilter="${escapeHtml(f.key)}">${escapeHtml(f.label + suffix)}</button>`;
      }).join('')}</div>` +
      (filteredPins.length > 0
        ? filteredPins
            .slice(0, 10)
            .map((p) => {
              const rpEntries = Object.entries(p.raidPreset || {}).filter(([, q]) => Number(q) > 0);
              const rpCount = rpEntries.reduce((acc, [, q]) => acc + Number(q), 0);
              const rpBtn = rpCount > 0
                ? `<button type="button" class="filter-pill bf-pin-strip-raid-btn" data-pid="${escapeHtml(p.id)}" title="Queue raid breakdown in Raid Calc" style="border-color:#ef4444; color:#fca5a5;">💥 ${rpCount}</button>`
                : '';
              return `<span style="display:inline-flex; gap:3px; align-items:center;"><button type="button" class="filter-pill bf-shared-pin-pill" data-pid="${escapeHtml(p.id)}" data-wx="${Number(p.wx) || 0}" data-wy="${Number(p.wy) || 0}" style="border-color:${safeCssColor(p.color, '#38bdf8')}; color:#f8fafc;">${escapeHtml(p.icon || '📍')} ${escapeHtml(p.label || 'Pin')} [${escapeHtml(p.grid || '')}]</button>${rpBtn}</span>`;
            })
            .join('')
        : `<span style="font-size:11px; color:var(--text-muted); font-family:var(--font-mono);">No pins in this category.</span>`);
    stripEl.querySelectorAll('.pin-filter-pill[data-pfilter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        bfPinCategoryFilter = btn.getAttribute('data-pfilter') || 'all';
        renderSharedPinsStrip();
        renderBaseFinderMap();
      });
    });
    stripEl.querySelectorAll('.bf-shared-pin-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        setBfMapView(parseFloat(btn.getAttribute('data-wx')) || 0, parseFloat(btn.getAttribute('data-wy')) || 0, 2.0);
      });
    });
    stripEl.querySelectorAll('.bf-pin-strip-raid-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-pid');
        const pin = (appState.squadPins || []).find((x) => String(x.id) === String(pid));
        const entries = Object.entries(pin?.raidPreset || {}).filter(([, q]) => Number(q) > 0);
        if (!entries.length) return;
        entries.forEach(([targetId, qty]) => {
          const cur = appState.raidQueue || [];
          const existing = cur.find((x) => x.targetId === targetId && x.mode === 'combo');
          if (existing) existing.qty += Number(qty);
          else cur.push({ targetId, qty: Number(qty), mode: 'combo' });
          appState.raidQueue = cur;
        });
        syncStateToServer();
        renderRaidPlanner();
        renderRaidStashReadiness();
        document.querySelector('.nav-tab[data-tab="tab-raid"]')?.click();
      });
    });
  }

  function renderShopLiveMap() {
    renderSharedPinsStrip();
    const tel = appState.rustPlusTelemetry || DEFAULT_RUSTPLUS_TELEMETRY;
    const info = tel.serverInfo || {};
    const eventsStrip = document.getElementById('shopLiveEventsStrip');
    const hasLiveData = Boolean(
      (tel.liveEvents && tel.liveEvents.length > 0) ||
      (tel.teamMembers && tel.teamMembers.length > 0) ||
      tel.serverInfo
    );

    // Live Alert Banner (Triggered Smart Alarm)
    const alertBannerEl = document.getElementById('shopLiveAlertBanner');
    if (alertBannerEl) {
      const triggeredAlarms = (tel.smartDevices || []).filter((d) => d.entityType === 'alarm' && d.active);
      const quickSwitches = (tel.smartDevices || []).filter((d) => d.entityType === 'switch').slice(0, 3);
      if (triggeredAlarms.length) {
        const parts = [];
        const swPills = quickSwitches
          .map(
            (sw) =>
              `<button type="button" class="filter-pill rp-alert-sw-btn" data-eid="${escapeHtml(sw.entityId)}" data-next="${sw.active ? '0' : '1'}" style="border-color:${sw.active ? '#ef4444' : '#4ade80'}; color:${sw.active ? '#fca5a5' : '#bbf7d0'};">⚡ ${escapeHtml(sw.name)}: ${sw.active ? 'Turn OFF' : 'Turn ON'}</button>`
          )
          .join('');
        parts.push(
          `<div style="padding:7px 10px; border-radius:6px; background:rgba(239,68,68,0.22); border:1px solid #ef4444; color:#fecaca; font-size:12px; font-weight:700; display:flex; gap:8px; align-items:center; flex-wrap:wrap;"><span>🚨 RAID ALARM TRIGGERED: ${triggeredAlarms.map((a) => escapeHtml(a.name)).join(', ')}</span>${swPills}</div>`
        );
        alertBannerEl.style.display = 'flex';
        alertBannerEl.style.flexDirection = 'column';
        alertBannerEl.style.gap = '6px';
        alertBannerEl.innerHTML = parts.join('');
        alertBannerEl.querySelectorAll('.rp-alert-sw-btn').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const eid = btn.getAttribute('data-eid');
            const next = btn.getAttribute('data-next') === '1';
            btn.disabled = true;
            try {
              const resp = await fetch('/api/shops/rustplus/smart-switch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
                body: JSON.stringify({ entityId: eid, active: next })
              });
              const data = await resp.json().catch(() => ({}));
              if (resp.ok && Array.isArray(data.smartDevices)) {
                appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), smartDevices: data.smartDevices };
                renderRustPlusHeaderAndWidgets();
                renderShopLiveMap();
              } else if (data.error || resp.status === 403) {
                alert(data.error || 'Squad PIN required or invalid.');
              }
            } catch (_) {
            } finally {
              btn.disabled = false;
            }
          });
        });
      } else {
        alertBannerEl.style.display = 'none';
      }
    }

    // Live Squad GPS Roster Pills (Click teammate to pan unified Base Finder map to them)
    const teamStripEl = document.getElementById('shopLiveTeamStrip');
    if (teamStripEl) {
      const members = Array.isArray(tel.teamMembers) ? tel.teamMembers : [];
      const me = findMyRustPlusTeamMember(tel);
      if (members.length > 0) {
        teamStripEl.style.display = 'flex';
        teamStripEl.innerHTML = members
          .map((tm) => {
            const isMe = me && String(tm.steamId) === String(me.steamId);
            const dot = !tm.isAlive ? '💀' : tm.isOnline ? '🟢' : '⚫';
            const deathAgo = !tm.isAlive ? formatTeamDeathAgo(tm) : '';
            const bCol = isMe ? '#22d3ee' : !tm.isAlive ? '#ef4444' : tm.isOnline ? '#4ade80' : '#475569';
            const suffix = deathAgo && deathAgo !== 'Dead' ? ` (${deathAgo})` : '';
            return `<button type="button" class="filter-pill shop-team-pill" data-wx="${tm.wx}" data-wy="${tm.wy}" style="border-color:${bCol}; color:${isMe ? '#a5f3fc' : !tm.isAlive ? '#fca5a5' : '#e2e8f0'};">${dot} ${isMe ? 'YOU' : escapeHtml(tm.name)} [${escapeHtml(tm.grid)}]${escapeHtml(suffix)}</button>`;
          })
          .join('');
        teamStripEl.querySelectorAll('.shop-team-pill').forEach((btn) => {
          btn.addEventListener('click', () => {
            setBfMapView(parseFloat(btn.getAttribute('data-wx')) || 0, parseFloat(btn.getAttribute('data-wy')) || 0, 1.9);
          });
        });
      } else {
        teamStripEl.style.display = 'none';
      }
    }

    if (eventsStrip) {
      const evts = tel.liveEvents || [];
      const activeIds = new Set(
        (Array.isArray(appState.activeTimers) ? appState.activeTimers : [])
          .filter((t) => !t.paused && Number(t.endsAt || 0) > Date.now())
          .map((t) => String(t.id))
      );
      const EVT_TIMER_PRESETS = {
        6: { sec: 900, cat: 'Locked Crate', label: '15:00 Crate' },
        5: { sec: 3000, cat: 'Cargo Ship', label: '50:00 Cargo' },
        8: { sec: 900, cat: 'Patrol Helicopter', label: '15:00 Heli' },
        2: { sec: 300, cat: 'Raid Counter', label: '5:00 Boom' }
      };
      if (!hasLiveData && evts.length === 0) {
        eventsStrip.style.display = 'none';
      } else {
        eventsStrip.style.display = 'flex';
        eventsStrip.innerHTML = evts.length
          ? evts
              .map((ev) => {
                const tp = EVT_TIMER_PRESETS[ev.type];
                const tid = `rp-evt-${ev.id}`;
                const tracked = activeIds.has(tid);
                const timerBtn = tp
                  ? `<button type="button" class="filter-pill shop-evt-crate-timer ${tracked ? 'active' : ''}" data-tid="${escapeHtml(tid)}" data-sec="${tp.sec}" data-cat="${escapeHtml(tp.cat)}" data-name="${escapeHtml(`${tp.cat} [${ev.grid}]`)}" style="border-color:#f59e0b; color:${tracked ? '#86efac' : '#fde047'};">${tracked ? `✓ Tracking [${escapeHtml(ev.grid)}]` : `⏱️ Track ${tp.label} [${escapeHtml(ev.grid)}]`}</button>`
                  : '';
                return `<button type="button" class="filter-pill shop-evt-pill" data-wx="${Number(ev.wx) || 0}" data-wy="${Number(ev.wy) || 0}" style="border-color:${safeCssColor(ev.color, '#38bdf8')}; color:#f8fafc;">${escapeHtml(ev.icon)} ${escapeHtml(ev.label)} [${escapeHtml(ev.grid)}]</button>${timerBtn}`;
              })
              .join('')
          : `<span style="font-size:11px; color:var(--text-muted);">${tel.markerSummary ? (tel.markerSummary.eventsCount === 0 && Number(tel.markerSummary.total || 0) <= 3 ? `ℹ️ Server returned ${Number(tel.markerSummary.total || 0)} marker(s) — Facepunch restricts World Events on some servers. Squad GPS, Shared Pins, 15m Deaths, Team Chat Bot, Clock &amp; Smart Devices stay live.` : `No active Cargo / Heli / Crate markers on server right now (decoded ${Number(tel.markerSummary.total || 0)} map markers).`) : 'No active Cargo / Heli / Crate markers on map right now.'}</span>`;
        eventsStrip.querySelectorAll('.shop-evt-pill').forEach((btn) => {
          btn.addEventListener('click', () => {
            setBfMapView(parseFloat(btn.getAttribute('data-wx')) || 0, parseFloat(btn.getAttribute('data-wy')) || 0, 1.85);
          });
        });
        eventsStrip.querySelectorAll('.shop-evt-crate-timer').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tid = btn.getAttribute('data-tid') || ('t-' + Date.now());
            const sec = Math.max(60, parseInt(btn.getAttribute('data-sec'), 10) || 900);
            const cat = btn.getAttribute('data-cat') || 'World Event';
            const tName = btn.getAttribute('data-name') || cat;
            const now = Date.now();
            const existing = (Array.isArray(appState.activeTimers) ? appState.activeTimers : []).filter((t) => String(t.id) !== String(tid));
            appState.activeTimers = [
              {
                id: tid,
                name: tName,
                category: cat,
                durationSec: sec,
                endsAt: now + sec * 1000,
                startedAt: now,
                paused: false
              },
              ...existing
            ].slice(0, 40);
            syncStateToServer();
            renderTimersTick();
            renderShopLiveMap();
            showTacticalToast(`Started timer: ${tName}`, 'ok');
          });
        });
      }
    }

    // Auto-load clean RustMaps base image in Base Finder whenever Rust+ gives a new server seed
    const liveSeedKey = info?.mapSize && info?.seed ? `${info.mapSize}_${info.seed}` : '';
    const bfSeedKey = bfMapData?.size && bfMapData?.seed ? `${bfMapData.size}_${bfMapData.seed}` : '';
    if (liveSeedKey && bfSeedKey !== liveSeedKey && bfAutoLoadedLiveSeedKey !== liveSeedKey && bfExternalLoadSeedFn) {
      bfAutoLoadedLiveSeedKey = liveSeedKey;
      setTimeout(() => bfExternalLoadSeedFn(liveSeedKey), 50);
    }

    // Load AppMap JPG fallback when Base Finder hasn't analyzed a matching seed yet
    const rpImgUrl = tel.mapMeta?.imageUrl || '';
    if (rpImgUrl && rpImgUrl !== cachedShopMapImgUrl && !bfLoadedImage) {
      cachedShopMapImgUrl = rpImgUrl;
      const im = new Image();
      im.onload = () => {
        cachedShopMapImg = im;
        renderBaseFinderMap();
      };
      im.src = rpImgUrl;
    }

    renderBaseFinderMap();
  }

  function formatTcUpkeepRemaining(protectionExpirySec, hasProtection) {
    if (!hasProtection && !protectionExpirySec) return '⚠️ No TC Upkeep';
    const remSec = Number(protectionExpirySec || 0) - Math.floor(Date.now() / 1000);
    if (remSec <= 0) return '🚨 DECAYING (0m left)';
    const d = Math.floor(remSec / 86400);
    const h = Math.floor((remSec % 86400) / 3600);
    const m = Math.floor((remSec % 3600) / 60);
    if (d > 0) return `⏳ Upkeep: ${d}d ${h}h`;
    if (h > 0) return `⏳ Upkeep: ${h}h ${m}m`;
    return `⚠️ Upkeep: ${m}m left!`;
  }

  function rustItemIconHtml(shortname, alt = '', size = 18) {
    if (!shortname) return '';
    return `<img src="https://files.facepunch.com/rust/item/${escapeHtml(shortname)}_256.png" alt="${escapeHtml(alt)}" width="${size}" height="${size}" loading="lazy" style="width:${size}px; height:${size}px; object-fit:contain; vertical-align:middle; border-radius:3px;" onerror="this.style.display='none'" />`;
  }

  let lastTriggeredAlarmIdsKey = '';
  let bmPopIntelCache = { key: '', loading: false, error: '', serverName: '', serverId: '', history: [] };

  function renderBm24hSparklineHtml(history) {
    if (!Array.isArray(history) || history.length < 2) return '';
    const vals = history.map((pt) => {
      const v = Number(pt?.attributes?.value ?? pt?.attributes?.mean ?? 0);
      return Number.isFinite(v) ? v : 0;
    });
    const maxV = Math.max(1, ...vals);
    const minV = Math.min(...vals);
    let minIdx = 0;
    let maxIdx = 0;
    vals.forEach((v, idx) => {
      if (v < vals[minIdx]) minIdx = idx;
      if (v > vals[maxIdx]) maxIdx = idx;
    });
    const winSpan = Math.min(3, vals.length);
    let bestWinStart = 0;
    let bestWinAvg = Infinity;
    for (let i = 0; i <= vals.length - winSpan; i++) {
      const slice = vals.slice(i, i + winSpan);
      const avg = slice.reduce((a, b) => a + b, 0) / winSpan;
      if (avg < bestWinAvg) {
        bestWinAvg = avg;
        bestWinStart = i;
      }
    }
    const fmtHr = (pt) => {
      const d = pt?.attributes?.timestamp ? new Date(pt.attributes.timestamp) : null;
      return d && !Number.isNaN(d.getTime()) ? `${String(d.getHours()).padStart(2, '0')}:00` : '';
    };
    const quietStart = fmtHr(history[bestWinStart]);
    const quietEnd = fmtHr(history[Math.min(history.length - 1, bestWinStart + winSpan - 1)]);
    const peakHour = fmtHr(history[maxIdx]);
    const w = 240;
    const h = 34;
    const bw = w / vals.length;
    const bars = vals
      .map((v, idx) => {
        const bh = Math.max(2, Math.round((v / maxV) * (h - 4)));
        const inQuietWin = idx >= bestWinStart && idx < bestWinStart + winSpan;
        const col = idx === minIdx || inQuietWin ? '#4ade80' : v >= maxV * 0.8 ? '#f97316' : '#38bdf8';
        return `<rect x="${(idx * bw).toFixed(1)}" y="${h - bh}" width="${Math.max(1.5, bw - 1.5).toFixed(1)}" height="${bh}" rx="1" fill="${col}" opacity="0.9"><title>${Math.round(v)} players</title></rect>`;
      })
      .join('');
    return `
      <div style="margin-top:6px; padding-top:6px; border-top:1px dashed rgba(148,163,184,0.22); display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <div>
          <div style="font-size:10px; font-family:var(--font-mono); color:#93c5fd;">📊 24H SERVER POP (${Math.round(minV)}–${Math.round(maxV)})</div>
          ${quietStart ? `<div style="font-size:10px; color:#86efac;">🕊️ Quiet Raid Window: ${quietStart}${quietEnd && quietEnd !== quietStart ? `–${quietEnd}` : ''} (~${Math.round(bestWinAvg)}p)</div>` : ''}
          ${peakHour ? `<div style="font-size:10px; color:#fdba74;">🔥 Peak: ~${peakHour} (${Math.round(vals[maxIdx])}p)</div>` : ''}
        </div>
        <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block; background:rgba(9,14,22,0.7); border-radius:4px; padding:2px;">${bars}</svg>
      </div>`;
  }

  function renderRustPlusHeaderAndWidgets() {
    const tel = appState.rustPlusTelemetry || DEFAULT_RUSTPLUS_TELEMETRY;
    const pill = document.getElementById('hudRustPlusPill');
    const info = tel.serverInfo;
    const time = tel.time;
    const activeAlarms = (tel.smartDevices || []).filter((d) => d.entityType === 'alarm' && d.active);
    const alarmKey = activeAlarms.map((a) => a.entityId).sort().join(',');
    if (alarmKey && alarmKey !== lastTriggeredAlarmIdsKey) {
      lastTriggeredAlarmIdsKey = alarmKey;
      playAlertSound('urgent');
    } else if (!alarmKey) {
      lastTriggeredAlarmIdsKey = '';
    }

    if (pill) {
      if (!info && (!tel.liveEvents || tel.liveEvents.length === 0) && activeAlarms.length === 0) {
        pill.style.display = 'none';
      } else {
        pill.style.display = 'inline-flex';
        const phaseNext = time?.minutesUntilChange ? ` (${time.nextPhase === 'Night' ? '🌙' : '☀️'} ${time.minutesUntilChange}m)` : '';
        const phase = time ? `${time.isDay ? '☀️' : '🌙'} ${time.formatted}${phaseNext}` : '';
        const qStr = info?.queuedPlayers > 0 ? ` 🚦Q:${info.queuedPlayers}` : '';
        const pop = info?.players !== undefined ? `👥 ${info.players}/${info.maxPlayers || '?'}${qStr}` : '';
        const evts = (tel.liveEvents || []).length ? `⚡ ${tel.liveEvents.length}` : '';
        const alarmPrefix = activeAlarms.length ? `🚨 ALARM (${activeAlarms.length})` : `🟢 ${String(info?.name || 'Rust+').slice(0, 22)}`;
        pill.style.borderColor = activeAlarms.length ? '#ef4444' : '';
        pill.textContent = [alarmPrefix, pop, phase, evts]
          .filter(Boolean)
          .join(' • ');
      }
    }

    const clockBadge = document.getElementById('hudWipeClockBadge');
    const clockTime = time || appState.rustPlus?.liveTelemetry?.time || null;
    if (clockBadge) {
      if (
        clockTime &&
        typeof clockTime.time === 'number' &&
        Number.isFinite(clockTime.time) &&
        typeof clockTime.sunrise === 'number' &&
        Number.isFinite(clockTime.sunrise) &&
        typeof clockTime.sunset === 'number' &&
        Number.isFinite(clockTime.sunset) &&
        typeof clockTime.dayLengthMinutes === 'number' &&
        Number.isFinite(clockTime.dayLengthMinutes) &&
        clockTime.dayLengthMinutes > 0
      ) {
        const rawHour = ((clockTime.time % 24) + 24) % 24;
        const hrs = Math.floor(rawHour);
        const mins = Math.floor((rawHour - hrs) * 60);
        const hhmm = clockTime.formatted || `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
        const isDay = rawHour >= clockTime.sunrise && rawHour < clockTime.sunset;
        const hoursUntil = isDay
          ? clockTime.sunset - rawHour
          : rawHour >= clockTime.sunset
            ? 24 - rawHour + clockTime.sunrise
            : clockTime.sunrise - rawHour;
        const totalSec = Math.max(1, Math.round(hoursUntil * (clockTime.dayLengthMinutes / 24) * 60));
        const remMins = Math.max(1, Math.round(totalSec / 60));
        const remCountdown = totalSec >= 60 ? `${Math.floor(totalSec / 60)}m ${String(totalSec % 60).padStart(2, '0')}s` : `${totalSec}s`;
        clockBadge.style.display = 'inline-flex';
        clockBadge.classList.toggle('is-night', !isDay);
        clockBadge.classList.toggle('is-day', isDay);
        clockBadge.textContent = isDay
          ? `☀️ Day ${hhmm} (~${remMins}m to Dusk • ${remCountdown})`
          : `🌙 Night ${hhmm} (~${remMins}m to Dawn • ${remCountdown})`;
      } else {
        clockBadge.style.display = 'none';
        clockBadge.textContent = '';
      }
    }

    // Live Server Intel Card inside Rust+ subtab (Wipe Age, Queue, Phase Timer, Leader Handoff, 24h BM Pop)
    const intelCard = document.getElementById('rpLiveServerIntelCard');
    if (intelCard) {
      const members = Array.isArray(tel.teamMembers) ? tel.teamMembers : [];
      const me = findMyRustPlusTeamMember(tel);
      const amLeader = Boolean(me && me.isLeader);
      if (!info && members.length === 0 && !time) {
        intelCard.style.display = 'none';
      } else {
        intelCard.style.display = 'block';
        const wipeAge = info?.wipeTime ? formatWipeElapsed(info.wipeTime) : '';
        const qNum = Number(info?.queuedPlayers || 0);
        const phaseFull = time
          ? `${time.isDay ? '☀️ Day' : '🌙 Night'} ${escapeHtml(time.formatted)}${time.minutesUntilChange ? ` • ${escapeHtml(time.nextPhase)} in <strong>${Number(time.minutesUntilChange)}m</strong>` : ''}`
          : '';
        const squadRows = members.length
          ? `<div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:6px;">${members
              .map((tm) => {
                const isMe = me && String(tm.steamId) === String(me.steamId);
                const dot = !tm.isAlive ? '💀' : tm.isOnline ? '🟢' : '⚫';
                const promoteBtn = amLeader && !isMe
                  ? `<button type="button" class="btn btn-sm rp-promote-lead-btn" data-sid="${escapeHtml(tm.steamId)}" title="Promote ${escapeHtml(tm.name)} to Team Leader" style="padding:1px 5px; font-size:10px; border-color:#f59e0b; color:#fde047;">👑 Lead</button>`
                  : '';
                return `<span style="display:inline-flex; align-items:center; gap:4px; font-size:10.5px; padding:2px 6px; border-radius:4px; background:rgba(9,14,22,0.75); border:1px solid ${tm.isLeader ? 'rgba(245,158,11,0.5)' : 'var(--border-subtle)'}; color:${isMe ? '#a5f3fc' : '#e2e8f0'};">${dot} ${tm.isLeader ? '👑 ' : ''}${isMe ? 'YOU' : escapeHtml(tm.name)} <span style="color:#94a3b8; font-family:var(--font-mono);">[${escapeHtml(tm.grid)}]</span>${promoteBtn}</span>`;
              })
              .join('')}</div>`
          : '';
        const bmMatched = bmPopIntelCache.key && info?.name && bmPopIntelCache.key === info.name && bmPopIntelCache.history.length > 0;
        const bmHtml = bmMatched
          ? renderBm24hSparklineHtml(bmPopIntelCache.history)
          : bmPopIntelCache.error && bmPopIntelCache.key === info?.name
            ? `<div style="margin-top:5px; font-size:10px; color:#fca5a5;">BattleMetrics: ${escapeHtml(bmPopIntelCache.error)}</div>`
            : '';

        intelCard.innerHTML = `
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
            <div style="font-size:11.5px; font-weight:700; color:#f8fafc;">🛰️ ${escapeHtml(info?.name || 'Connected Server')}</div>
            <div style="display:flex; gap:5px; align-items:center;">
              ${wipeAge ? `<span style="font-size:10px; font-family:var(--font-mono); padding:1px 6px; border-radius:4px; background:rgba(56,189,248,0.14); color:#7dd3fc;">⏳ Wipe ${escapeHtml(wipeAge)}</span>` : ''}
              ${qNum > 0 ? `<span style="font-size:10px; font-family:var(--font-mono); padding:1px 6px; border-radius:4px; background:rgba(245,158,11,0.18); color:#fde047;">🚦 Queue: ${qNum}</span>` : ''}
              ${info?.name ? `<button id="rpLoadBmPopBtn" type="button" class="btn btn-sm" style="padding:2px 7px; font-size:10px; border-color:#38bdf8; color:#bae6fd;" ${bmPopIntelCache.loading ? 'disabled' : ''}>${bmPopIntelCache.loading ? '⏳...' : '📊 24h Pop'}</button>` : ''}
            </div>
          </div>
          ${phaseFull ? `<div style="font-size:10.5px; font-family:var(--font-mono); color:#cbd5e1; margin-top:4px;">${phaseFull}${info?.players !== undefined ? ` • 👥 ${Number(info.players) || 0}/${escapeHtml(info.maxPlayers ?? '?')}` : ''}</div>` : ''}
          ${squadRows}
          ${bmHtml}
        `;

        intelCard.querySelectorAll('.rp-promote-lead-btn').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const sid = btn.getAttribute('data-sid');
            btn.disabled = true;
            try {
              const resp = await fetch('/api/shops/rustplus/promote', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
                body: JSON.stringify({ steamId: sid })
              });
              const data = await resp.json();
              if (resp.ok && Array.isArray(data.teamMembers)) {
                appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), teamMembers: data.teamMembers };
                renderRustPlusHeaderAndWidgets();
                renderShopLiveMap();
              } else if (data.error) {
                alert(data.error);
              }
            } finally {
              btn.disabled = false;
            }
          });
        });

        intelCard.querySelector('#rpLoadBmPopBtn')?.addEventListener('click', async () => {
          const srvName = String(info?.name || '').trim();
          if (!srvName) return;
          bmPopIntelCache = { key: srvName, loading: true, error: '', serverName: srvName, serverId: '', history: [] };
          renderRustPlusHeaderAndWidgets();
          try {
            const sRes = await fetch(`/api/battlemetrics/search?q=${encodeURIComponent(srvName.slice(0, 60))}`);
            const sJson = await sRes.json();
            const list = Array.isArray(sJson?.data) ? sJson.data : [];
            const match = list.find((s) => String(s?.attributes?.name || '').toLowerCase() === srvName.toLowerCase()) || list[0];
            if (!match?.id) throw new Error('Server not found on BattleMetrics');
            const dRes = await fetch(`/api/battlemetrics/server/${encodeURIComponent(match.id)}`);
            const dJson = await dRes.json();
            bmPopIntelCache = {
              key: srvName,
              loading: false,
              error: '',
              serverName: match.attributes?.name || srvName,
              serverId: match.id,
              history: Array.isArray(dJson?.history) ? dJson.history : []
            };
          } catch (err) {
            bmPopIntelCache = { key: srvName, loading: false, error: err.message || 'Lookup failed', serverName: srvName, serverId: '', history: [] };
          }
          renderRustPlusHeaderAndWidgets();
        });
      }
    }

    // Base Finder quick button to analyze connected live server seed
    const bfSyncBtn = document.getElementById('bfSyncServerBtn');
    if (bfSyncBtn) {
      if (info && info.mapSize && info.seed) {
        bfSyncBtn.style.display = 'inline-flex';
        bfSyncBtn.textContent = `🛰️ Load Server (${info.mapSize}_${info.seed})`;
      } else {
        bfSyncBtn.style.display = 'none';
      }
    }

    // Team Chat list + message count badge
    const chatList = document.getElementById('rpTeamChatList');
    const chatBadge = document.getElementById('rpTeamChatCountBadge');
    const msgs = Array.isArray(tel.teamChat) ? tel.teamChat : [];
    if (chatBadge) chatBadge.textContent = msgs.length ? `${msgs.length} msgs` : '';
    if (chatList) {
      chatList.innerHTML = msgs.length
        ? msgs
            .map((m) => {
              const dt = m.time ? new Date(Number(m.time) * 1000) : null;
              const hhmm = dt && !Number.isNaN(dt.getTime())
                ? `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`
                : '';
              return `<div>${hhmm ? `<span style="color:#64748b; font-family:var(--font-mono); font-size:10px; margin-right:4px;">[${hhmm}]</span>` : ''}<strong style="color:${escapeHtml(m.color || '#4ade80')};">${escapeHtml(m.name || 'Teammate')}:</strong> <span style="color:#e2e8f0;">${escapeHtml(m.message || '')}</span></div>`;
            })
            .join('')
        : `<span style="color:var(--text-muted);">No recent in-game team messages yet.</span>`;
      chatList.scrollTop = chatList.scrollHeight;
    }

    // Smart Switches, Raid Alarms & Storage Monitors (TC Upkeep + Loot)
    const devList = document.getElementById('rpSmartDevicesList');
    const devBadge = document.getElementById('rpSmartDevicesBadge');
    const devs = Array.isArray(tel.smartDevices) ? tel.smartDevices : [];
    if (devBadge) {
      if (devs.length) {
        const onCnt = devs.filter((d) => d.entityType === 'switch' && d.active).length;
        const stCnt = devs.filter((d) => d.entityType === 'storage').length;
        devBadge.textContent = activeAlarms.length
          ? `🚨 ${activeAlarms.length} TRIGGERED`
          : `${devs.length} linked${onCnt ? ` (${onCnt} ON)` : ''}${stCnt ? ` • ${stCnt} TC/Box` : ''}`;
      } else {
        devBadge.textContent = '';
      }
    }
    if (devList) {
      devList.innerHTML = devs.length
        ? devs
            .map((d) => {
              const isAlarm = d.entityType === 'alarm';
              const isStorage = d.entityType === 'storage';
              const isTriggered = isAlarm && d.active;
              const icon = isAlarm ? '🚨' : isStorage ? '📦' : '⚡';
              const statusTxt = isTriggered
                ? '<span style="color:#f87171; font-weight:800;">🚨 RAID ALARM TRIGGERED!</span>'
                : isAlarm
                  ? '<span style="color:#4ade80;">🛡️ ARMED &amp; QUIET</span>'
                  : isStorage
                    ? escapeHtml(formatTcUpkeepRemaining(d.protectionExpiry, d.hasProtection))
                    : d.active
                      ? '<span style="color:#4ade80;">🟢 ON</span>'
                      : '<span style="color:#94a3b8;">⚫ OFF</span>';
              const storageItemsHtml = isStorage && Array.isArray(d.items) && d.items.length
                ? `<div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:5px;">${d.items
                    .slice(0, 8)
                    .map(
                      (it) =>
                        `<span style="display:inline-flex; align-items:center; gap:3px; font-size:10px; padding:2px 6px; border-radius:4px; background:rgba(30,41,59,0.9); border:1px solid rgba(148,163,184,0.25); color:#e2e8f0;">${rustItemIconHtml(it.shortname, it.name, 14)}<strong>${Number(it.quantity).toLocaleString()}</strong> ${escapeHtml(it.name)}</span>`
                    )
                    .join('')}</div>`
                : isStorage
                  ? `<div style="font-size:10px; color:var(--text-muted); margin-top:3px;">Click 🔄 to read live TC upkeep &amp; contents.</div>`
                  : '';
              return `
                <div style="display:flex; flex-direction:column; padding:7px 9px; border-radius:5px; background:${isTriggered ? 'rgba(239,68,68,0.16)' : 'rgba(15,23,42,0.7)'}; border:1px solid ${isTriggered ? '#ef4444' : 'var(--border-subtle)'};">
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
                    <div>
                      <div style="font-size:12px; font-weight:700; color:#f8fafc;">${icon} ${escapeHtml(d.name)}</div>
                      <div style="font-size:10px; font-family:var(--font-mono); color:var(--text-muted);">ID: ${escapeHtml(d.entityId)} • ${statusTxt}</div>
                    </div>
                    <div style="display:flex; gap:4px; flex-wrap:wrap; justify-content:flex-end;">
                      ${!isAlarm && !isStorage ? `<button type="button" class="btn btn-sm rp-switch-toggle-btn" data-eid="${escapeHtml(d.entityId)}" data-next="${d.active ? '0' : '1'}" style="border-color:${d.active ? '#ef4444' : '#4ade80'}; color:${d.active ? '#fca5a5' : '#bbf7d0'};">${d.active ? 'Turn OFF' : 'Turn ON'}</button><button type="button" class="btn btn-sm rp-switch-timed-btn" data-eid="${escapeHtml(d.entityId)}" data-next="${d.active ? '0' : '1'}" data-dur="300" title="Toggle for 5 minutes then auto-revert" style="padding:2px 6px; font-size:10px; border-color:rgba(245,158,11,0.55); color:#fde68a;">⏱️ 5m</button>` : ''}
                      <button type="button" class="btn btn-sm rp-dev-refresh-btn" data-eid="${escapeHtml(d.entityId)}" title="Poll live device state" style="padding:2px 6px;">🔄</button>
                      <button type="button" class="btn btn-sm rp-switch-del-btn" data-eid="${escapeHtml(d.entityId)}" style="padding:2px 6px;">✕</button>
                    </div>
                  </div>
                  ${storageItemsHtml}
                </div>
              `;
            })
            .join('')
        : `<span style="font-size:11px; color:var(--text-muted);">Pair a Smart Switch/Alarm/Storage Monitor in Rust (ESC → Rust+ → Pair) or add an Entity ID below.</span>`;

      devList.querySelectorAll('.rp-switch-toggle-btn, .rp-switch-timed-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const eid = btn.getAttribute('data-eid');
          const next = btn.getAttribute('data-next') === '1';
          const durationSec = parseInt(btn.getAttribute('data-dur') || '0', 10) || 0;
          btn.disabled = true;
          try {
            const resp = await fetch('/api/shops/rustplus/smart-switch', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
              body: JSON.stringify({ entityId: eid, active: next, ...(durationSec > 0 ? { durationSec } : {}) })
            });
            const data = await resp.json();
            if (resp.ok && Array.isArray(data.smartDevices)) {
              appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), smartDevices: data.smartDevices };
              if (durationSec > 0) showTacticalToast(`⏱️ Switch toggled ${next ? 'ON' : 'OFF'} for 5m (auto-revert)`, 'ok');
              renderRustPlusHeaderAndWidgets();
            } else if (data.error) {
              alert(data.error);
            }
          } finally {
            btn.disabled = false;
          }
        });
      });

      devList.querySelectorAll('.rp-dev-refresh-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const eid = btn.getAttribute('data-eid');
          btn.disabled = true;
          try {
            const resp = await fetch('/api/shops/rustplus/smart-device', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
              body: JSON.stringify({ action: 'refresh', entityId: eid })
            });
            const data = await resp.json();
            if (resp.ok && Array.isArray(data.smartDevices)) {
              appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), smartDevices: data.smartDevices };
              renderRustPlusHeaderAndWidgets();
            } else if (data.error) {
              alert(data.error);
            }
          } finally {
            btn.disabled = false;
          }
        });
      });

      devList.querySelectorAll('.rp-switch-del-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const eid = btn.getAttribute('data-eid');
          btn.disabled = true;
          try {
            const resp = await fetch('/api/shops/rustplus/smart-device', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
              body: JSON.stringify({ action: 'remove', entityId: eid })
            });
            const data = await resp.json().catch(() => ({}));
            if (resp.ok && Array.isArray(data.smartDevices)) {
              appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), smartDevices: data.smartDevices };
              renderRustPlusHeaderAndWidgets();
            } else if (data.error || resp.status === 403) {
              alert(data.error || 'Squad PIN required or invalid.');
            }
          } catch (_) {
          } finally {
            btn.disabled = false;
          }
        });
      });
    }

    const autoBox = document.getElementById('rpSwitchAutomationBox');
    const switches = devs.filter((d) => d.entityType === 'switch');
    const smartAuto = {
      ...DEFAULT_RUSTPLUS_SHOP_CONFIG.smartAutomation,
      ...(appState.rustPlusShopConfig?.smartAutomation || {})
    };
    const saveAutoConfigToServer = async (nextAuto) => {
      appState.rustPlusShopConfig = {
        ...DEFAULT_RUSTPLUS_SHOP_CONFIG,
        ...(appState.rustPlusShopConfig || {}),
        smartAutomation: nextAuto
      };
      saveLocalFallback();
      try {
        await fetch('/api/shops/rustplus/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
          body: JSON.stringify(appState.rustPlusShopConfig)
        });
      } catch (_) {}
      renderRustPlusHeaderAndWidgets();
    };
    if (autoBox) {
      if (!switches.length) {
        autoBox.innerHTML = `<div style="font-size:10.5px; color:var(--text-muted);">Link a Smart Switch to configure Dusk Auto-Lights, Alarm Fail-Safe &amp; Master Switch Groups.</div>`;
      } else {
        const groups = Array.isArray(smartAuto.switchGroups) ? smartAuto.switchGroups : [];
        autoBox.innerHTML = `
          <div style="font-size:10.5px; font-family:var(--font-mono); font-weight:700; color:#93c5fd; margin-bottom:5px;">🤖 SWITCH AUTOMATION RULES &amp; GROUPS</div>
          <div style="display:flex; flex-direction:column; gap:5px; margin-bottom:7px;">
            ${switches
              .map((sw) => {
                const eid = String(sw.entityId);
                const isDusk = (smartAuto.duskAutoSwitchIds || []).includes(eid);
                const isFail = (smartAuto.alarmDefenseSwitchIds || []).includes(eid);
                const isOffline = (smartAuto.offlineAutoSwitchIds || []).includes(eid);
                return `
                  <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap; font-size:11px;">
                    <span style="color:#e2e8f0;">⚡ ${escapeHtml(sw.name)}</span>
                    <div style="display:flex; gap:4px; flex-wrap:wrap;">
                      <button type="button" class="filter-pill rp-auto-dusk-btn ${isDusk ? 'active' : ''}" data-eid="${escapeHtml(eid)}" style="padding:1px 6px; font-size:10px; ${isDusk ? 'border-color:#a855f7; color:#e9d5ff;' : ''}">🌙 Dusk Auto ${isDusk ? 'ON' : 'OFF'}</button>
                      <button type="button" class="filter-pill rp-auto-fail-btn ${isFail ? 'active' : ''}" data-eid="${escapeHtml(eid)}" style="padding:1px 6px; font-size:10px; ${isFail ? 'border-color:#ef4444; color:#fca5a5;' : ''}">🚨 Alarm Failsafe ${isFail ? 'ON' : 'OFF'}</button>
                      <button type="button" class="filter-pill rp-auto-offline-btn ${isOffline ? 'active' : ''}" data-eid="${escapeHtml(eid)}" title="Auto-turn ON when all teammates go offline; OFF when first returns" style="padding:1px 6px; font-size:10px; ${isOffline ? 'border-color:#38bdf8; color:#bae6fd;' : ''}">🛡️ Offline Auto ${isOffline ? 'ON' : 'OFF'}</button>
                    </div>
                  </div>`;
              })
              .join('')}
          </div>
          ${groups.length ? `<div style="display:flex; flex-direction:column; gap:4px; margin-bottom:7px;">${groups
            .map(
              (g) => `
              <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; padding:4px 7px; border-radius:4px; background:rgba(9,14,22,0.7); border:1px solid var(--border-subtle); font-size:11px;">
                <strong style="color:#fde68a;">🎛️ ${escapeHtml(g.name)} (${g.entityIds.length})</strong>
                <div style="display:flex; gap:4px;">
                  <button type="button" class="btn btn-sm rp-grp-toggle-btn" data-gid="${escapeHtml(g.id)}" data-active="1" style="padding:1px 6px; font-size:10px; border-color:#4ade80; color:#bbf7d0;">ALL ON</button>
                  <button type="button" class="btn btn-sm rp-grp-toggle-btn" data-gid="${escapeHtml(g.id)}" data-active="0" style="padding:1px 6px; font-size:10px; border-color:#ef4444; color:#fca5a5;">ALL OFF</button>
                  <button type="button" class="btn btn-sm rp-grp-del-btn" data-gid="${escapeHtml(g.id)}" style="padding:1px 5px; font-size:10px;">✕</button>
                </div>
              </div>`
            )
            .join('')}</div>` : ''}
          <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
            <input id="rpGrpNameInput" type="text" class="input" placeholder="Group name (e.g. Turrets)" style="flex:1; min-width:110px; font-size:11px; padding:3px 7px;" />
            <button id="rpGrpCreateBtn" type="button" class="btn btn-sm" style="font-size:10.5px;">+ Group Selected/All</button>
          </div>`;

        autoBox.querySelectorAll('.rp-auto-dusk-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const eid = btn.getAttribute('data-eid');
            const cur = new Set(smartAuto.duskAutoSwitchIds || []);
            if (cur.has(eid)) cur.delete(eid);
            else cur.add(eid);
            saveAutoConfigToServer({ ...smartAuto, duskAutoSwitchIds: Array.from(cur) });
          });
        });
        autoBox.querySelectorAll('.rp-auto-fail-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const eid = btn.getAttribute('data-eid');
            const cur = new Set(smartAuto.alarmDefenseSwitchIds || []);
            if (cur.has(eid)) cur.delete(eid);
            else cur.add(eid);
            saveAutoConfigToServer({ ...smartAuto, alarmDefenseSwitchIds: Array.from(cur) });
          });
        });
        autoBox.querySelectorAll('.rp-auto-offline-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const eid = btn.getAttribute('data-eid');
            const cur = new Set(smartAuto.offlineAutoSwitchIds || []);
            if (cur.has(eid)) cur.delete(eid);
            else cur.add(eid);
            saveAutoConfigToServer({ ...smartAuto, offlineAutoSwitchIds: Array.from(cur) });
          });
        });
        autoBox.querySelector('#rpGrpCreateBtn')?.addEventListener('click', () => {
          const gName = (autoBox.querySelector('#rpGrpNameInput')?.value || '').trim() || 'Turrets';
          const entityIds = switches.map((sw) => String(sw.entityId));
          const nextGroups = [
            ...(smartAuto.switchGroups || []),
            { id: 'grp-' + Date.now(), name: gName, entityIds }
          ].slice(0, 12);
          saveAutoConfigToServer({ ...smartAuto, switchGroups: nextGroups });
        });
        autoBox.querySelectorAll('.rp-grp-toggle-btn').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const gid = btn.getAttribute('data-gid');
            const next = btn.getAttribute('data-active') === '1';
            const grp = (smartAuto.switchGroups || []).find((g) => String(g.id) === String(gid));
            if (!grp?.entityIds?.length) return;
            btn.disabled = true;
            try {
              const resp = await fetch('/api/shops/rustplus/smart-switch', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
                body: JSON.stringify({ entityIds: grp.entityIds, active: next })
              });
              const data = await resp.json();
              if (resp.ok && Array.isArray(data.smartDevices)) {
                appState.rustPlusTelemetry = {
                  ...DEFAULT_RUSTPLUS_TELEMETRY,
                  ...(appState.rustPlusTelemetry || {}),
                  smartDevices: data.smartDevices,
                  ...(Array.isArray(data.activityLog) ? { activityLog: data.activityLog } : {})
                };
                renderRustPlusHeaderAndWidgets();
              } else if (data.error) {
                alert(data.error);
              }
            } finally {
              btn.disabled = false;
            }
          });
        });
        autoBox.querySelectorAll('.rp-grp-del-btn').forEach((btn) => {
          btn.addEventListener('click', () => {
            const gid = btn.getAttribute('data-gid');
            saveAutoConfigToServer({
              ...smartAuto,
              switchGroups: (smartAuto.switchGroups || []).filter((g) => String(g.id) !== String(gid))
            });
          });
        });
      }
    }

    // Live Raid & Roam Activity Timeline Log
    const actListEl = document.getElementById('rpActivityLogList');
    const actBadgeEl = document.getElementById('rpActivityLogBadge');
    const actLogs = Array.isArray(tel.activityLog) ? tel.activityLog : [];
    if (actBadgeEl) actBadgeEl.textContent = actLogs.length ? `${actLogs.length} events` : '';
    if (actListEl) {
      actListEl.innerHTML = actLogs.length
        ? actLogs
            .map((entry) => {
              const d = entry.ts ? new Date(Number(entry.ts)) : null;
              const hhmm = d && !Number.isNaN(d.getTime())
                ? `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
                : '';
              return `<div style="padding:3px 6px; border-radius:4px; background:rgba(9,14,22,0.7); border:1px solid rgba(148,163,184,0.14);">${hhmm ? `<span style="color:#64748b; font-family:var(--font-mono); font-size:10px; margin-right:4px;">[${hhmm}]</span>` : ''}<span>${escapeHtml(entry.icon || '📡')}</span> <span style="color:#e2e8f0;">${escapeHtml(entry.text || '')}</span>${entry.grid ? ` <strong style="color:#7dd3fc; font-family:var(--font-mono);">[${escapeHtml(entry.grid)}]</strong>` : ''}</div>`;
            })
            .join('')
        : `<span style="color:var(--text-muted);">No logged alarms, deaths, or world events yet.</span>`;
    }

    renderRustPlusShopsScanner();
  }

  let rpShopCatFilter = 'all';

  function renderRustPlusShopsScanner() {
    const tel = appState.rustPlusTelemetry || DEFAULT_RUSTPLUS_TELEMETRY;
    const shops = Array.isArray(tel.vendingMachines) ? tel.vendingMachines : [];
    const badgeEl = document.getElementById('bfShopCountBadge');
    if (badgeEl) badgeEl.textContent = shops.length > 0 ? `(${shops.length})` : '';

    const listEl = document.getElementById('rpShopResultsList');
    const sumEl = document.getElementById('rpShopSummaryBar');
    if (!listEl) return;

    const query = String(document.getElementById('rpShopSearchInput')?.value || '').trim().toLowerCase();
    const inStockOnly = document.getElementById('rpShopInStockOnlyCb')?.checked !== false;
    const sortBy = document.getElementById('rpShopSortSelect')?.value || 'price';
    const refPoint = findMyRustPlusTeamMember(tel) || getSelectedBuildSpot() || null;

    const rows = [];
    for (const sh of shops) {
      const orders = Array.isArray(sh.sellOrders) ? sh.sellOrders : [];
      const distM = refPoint && typeof refPoint.wx === 'number' && typeof refPoint.wy === 'number'
        ? Math.round(Math.hypot(sh.wx - refPoint.wx, sh.wy - refPoint.wy))
        : null;
      for (const o of orders) {
        const stock = Number(o.amountInStock || 0);
        if (inStockOnly && stock <= 0) continue;
        if (rpShopCatFilter !== 'all' && o.category !== rpShopCatFilter) continue;
        if (query) {
          const hay = `${o.itemName} ${o.itemShortname} ${o.currencyName} ${sh.name} ${sh.grid}`.toLowerCase();
          if (!hay.includes(query)) continue;
        }
        const qty = Math.max(1, Number(o.quantity || 1));
        const cost = Number(o.costPerItem || 0);
        rows.push({
          shop: sh,
          order: o,
          stock,
          qty,
          cost,
          unitPrice: cost / qty,
          distM
        });
      }
    }

    rows.sort((a, b) => {
      if (a.stock > 0 !== b.stock > 0) return a.stock > 0 ? -1 : 1;
      if (sortBy === 'distance') return (a.distM ?? 99999) - (b.distM ?? 99999);
      if (sortBy === 'stock') return b.stock - a.stock;
      if (a.unitPrice !== b.unitPrice) return a.unitPrice - b.unitPrice;
      return (a.distM ?? 99999) - (b.distM ?? 99999);
    });

    if (sumEl) {
      const stockedShops = shops.filter((s) => !s.outOfStock).length;
      sumEl.textContent = shops.length
        ? `Showing ${Math.min(60, rows.length)} of ${rows.length} deals across ${shops.length} shops (${stockedShops} stocked)`
        : 'Connect Rust+ & sync your live server to scan player + NPC Vending Machines.';
    }

    if (!shops.length) {
      listEl.innerHTML = `<div style="padding:18px; text-align:center; color:var(--text-muted); border:1px dashed var(--border-subtle); border-radius:6px; font-size:12px;">No live Vending Machines loaded yet. Open <strong>📡 Rust+</strong> to connect &amp; sync your server!</div>`;
      return;
    }

    if (!rows.length) {
      listEl.innerHTML = `<div style="padding:16px; text-align:center; color:var(--text-muted); border:1px dashed var(--border-subtle); border-radius:6px; font-size:12px;">No vending machine offers match your current filters.</div>`;
      return;
    }

    listEl.innerHTML = rows
      .slice(0, 60)
      .map((r) => {
        const { shop, order, stock, qty, cost, distM } = r;
        const itemIcon = rustItemIconHtml(order.itemShortname, order.itemName, 20);
        const currIcon = rustItemIconHtml(order.currencyShortname, order.currencyName, 16);
        const bpBadge = order.itemIsBp ? `<span class="rp-shop-bp-badge">BP</span>` : '';
        const currBp = order.currencyIsBp ? ' BP' : '';
        const distTxt = distM !== null ? ` • ${distM}m` : '';
        return `
          <div class="rp-shop-card" data-wx="${Number(shop.wx) || 0}" data-wy="${Number(shop.wy) || 0}" title="Click to focus map on ${escapeHtml(shop.name)} [${escapeHtml(shop.grid)}]">
            <div class="rp-shop-order-row">
              <div style="display:flex; align-items:center; gap:6px; font-weight:700; font-size:12.5px; color:#f8fafc;">
                ${itemIcon}
                <span><strong style="color:#4ade80;">${qty}×</strong> ${escapeHtml(order.itemName)}</span>
                ${bpBadge}
              </div>
              <div style="display:flex; align-items:center; gap:5px; font-family:var(--font-mono); font-size:11.5px;">
                <span style="color:#fde047; font-weight:700;">→ ${cost.toLocaleString()}</span>
                ${currIcon}
                <span style="color:#cbd5e1;">${escapeHtml(order.currencyName + currBp)}</span>
              </div>
            </div>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:11px; color:var(--text-secondary);">
              <span>🛒 <strong style="color:#e2e8f0;">${escapeHtml(shop.name)}</strong> <span style="font-family:var(--font-mono); color:#7dd3fc;">[${escapeHtml(shop.grid)}]${distTxt}</span></span>
              <span class="rp-shop-stock-pill ${stock > 0 ? '' : 'out'}">${stock > 0 ? `${stock} in stock` : 'OUT'}</span>
            </div>
          </div>
        `;
      })
      .join('');

    listEl.querySelectorAll('.rp-shop-card').forEach((card) => {
      card.addEventListener('click', () => {
        const wx = parseFloat(card.getAttribute('data-wx'));
        const wy = parseFloat(card.getAttribute('data-wy'));
        if (Number.isFinite(wx) && Number.isFinite(wy)) {
          setBfMapView(wx, wy, 2.2);
        }
      });
    });
  }

  function initRustPlusModule() {
    // Rust+ Live Poller, Team Chat Bot, Smart Devices & Steam Popup Controls
    const jsonPasteEl = document.getElementById('rpShopJsonPasteInput');
    jsonPasteEl?.addEventListener('input', () => {
      const raw = jsonPasteEl.value.trim();
      if (!raw.startsWith('{')) return;
      try {
        const parsed = JSON.parse(raw);
        if (parsed.ip) document.getElementById('rpShopIpInput').value = String(parsed.ip);
        if (parsed.port) document.getElementById('rpShopPortInput').value = String(parsed.port);
        if (parsed.playerId) document.getElementById('rpShopPlayerIdInput').value = String(parsed.playerId);
        if (parsed.playerToken) document.getElementById('rpShopTokenInput').value = String(parsed.playerToken);
        const stEl = document.getElementById('rpShopStatusText');
        if (stEl) stEl.textContent = '✅ Loaded server IP, port & Rust+ token from JSON — click Sync Now!';
      } catch (_) {}
    });

    const hydrateRustPlusStateFromResponse = (data) => {
      if (data?.state) {
        appState = {
          ...appState,
          ...data.state,
          rustPlusShopConfig: {
            ...DEFAULT_RUSTPLUS_SHOP_CONFIG,
            ...(appState.rustPlusShopConfig || {}),
            ...(data.state.rustPlusShopConfig || {})
          },
          rustPlusTelemetry: {
            ...DEFAULT_RUSTPLUS_TELEMETRY,
            ...(appState.rustPlusTelemetry || {}),
            ...(data.state.rustPlusTelemetry || {})
          }
        };
        saveLocalFallback();
      } else if (Array.isArray(data?.pairedServers)) {
        appState.rustPlusShopConfig = {
          ...DEFAULT_RUSTPLUS_SHOP_CONFIG,
          ...(appState.rustPlusShopConfig || {}),
          ...(data.activeServer || {}),
          pairedServers: data.pairedServers,
          lastStatus: data.lastStatus || ''
        };
        saveLocalFallback();
      }
      renderAll();
    };

    const readRustPlusFormConfig = () => {
      const ipOrId = document.getElementById('rpShopIpInput')?.value.trim() || '';
      const storedSid = appState.rustPlusShopConfig?.serverId || '';
      const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(ipOrId);
      return {
        ip: looksLikeUuid ? '' : ipOrId,
        serverId: looksLikeUuid ? ipOrId : storedSid,
        port: document.getElementById('rpShopPortInput')?.value.trim() || '28082',
        playerId: document.getElementById('rpShopPlayerIdInput')?.value.trim() || '',
        playerToken: document.getElementById('rpShopTokenInput')?.value.trim() || '',
        autoPoll: Boolean(document.getElementById('rpShopAutoPollCb')?.checked),
        chatBotEnabled: document.getElementById('rpChatBotCb')?.checked !== false,
        chatBotAllowSwitchControl: document.getElementById('rpChatAllowSwitchCb')?.checked !== false,
        discordAlertEvents: document.getElementById('rpShopDiscordEventsCb')?.checked !== false,
        autoEventTimers: document.getElementById('rpAutoEventTimersCb')?.checked !== false,
        smartAutomation: appState.rustPlusShopConfig?.smartAutomation || DEFAULT_RUSTPLUS_SHOP_CONFIG.smartAutomation
      };
    };

    const triggerRustPlusShopPoll = async (forceMap = false) => {
      const statusEl = document.getElementById('rpShopStatusText');
      const cfg = readRustPlusFormConfig();
      if ((!cfg.ip && !cfg.serverId) || !cfg.playerId || !cfg.playerToken) {
        if (statusEl) statusEl.textContent = '⚠️ Sign in with Steam Popup or select a paired server first.';
        return;
      }
      const targetDesc = cfg.ip ? `${cfg.ip}:${cfg.port}` : `Relay ${cfg.serverId.slice(0, 8)}...`;
      if (statusEl) statusEl.textContent = `⏳ Syncing Rust+ map, squad, events & smart devices from ${targetDesc}...`;
      try {
        const resp = await fetch('/api/shops/rustplus/poll', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {})
          },
          body: JSON.stringify({ ...cfg, forceMap: Boolean(forceMap) })
        });
        const data = await resp.json();
        if (!resp.ok || data.error) {
          throw new Error(data.error || `HTTP ${resp.status}`);
        }
        hydrateRustPlusStateFromResponse(data);
        if (statusEl) statusEl.textContent = data.lastStatus || `✅ Synced ${data.teamCount || 0} teammates & ${data.eventsCount || 0} events.`;
      } catch (err) {
        if (statusEl) statusEl.textContent = `❌ ${err.message}`;
      }
    };

    // Steam Login Popup + Facepunch Cloud Auto-Exchange & Server Sync
    let awaitingSteamClipboardCode = false;
    let lastExchangedShopAuthInput = '';

    const openSteamShopPopup = (launchWindow = true) => {
      document.querySelector('.nav-tab[data-tab="tab-basefinder"]')?.click();
      bfSwitchSubtab('rustplus');
      const popupSec = document.getElementById('rpPopupConnectSection');
      if (popupSec) popupSec.open = true;
      popupSec?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      awaitingSteamClipboardCode = true;
      const statusEl = document.getElementById('rpShopStatusText');
      if (statusEl) {
        statusEl.textContent = '🌐 Steam popup opened — sign in with Steam, copy the final URL ending with #code=... (Ctrl+L then Ctrl+C), and click back here!';
      }
      if (!launchWindow) return;
      const staticCallback = 'https://app.playrust.com/assets/yandex-browser-manifest.json';
      const loginUrl = isServerConnected
        ? '/api/rustplus/login'
        : `https://companion-rust.facepunch.com/login-direct?returnUrl=${encodeURIComponent(staticCallback)}`;
      try {
        const w = 560;
        const h = 720;
        const left = Math.round(window.screenX + (window.outerWidth - w) / 2);
        const top = Math.round(window.screenY + (window.outerHeight - h) / 2);
        window.open(loginUrl, 'RustPlusSteamLogin', `width=${w},height=${h},left=${left},top=${top},resizable=yes,scrollbars=yes`);
      } catch (_) {}
    };

    const submitFacepunchShopAuth = async (rawInput, { isSilentAuto = false } = {}) => {
      const tokenInput = String(rawInput || '').trim();
      const statusEl = document.getElementById('rpShopStatusText');
      if (!tokenInput) {
        if (!isSilentAuto && statusEl) {
          statusEl.textContent = '⚠️ First click Step 1: Sign In with Steam (Popup), copy the URL ending with #code=..., then click Step 2.';
        }
        return false;
      }
      if (isSilentAuto && tokenInput === lastExchangedShopAuthInput) {
        return false;
      }
      lastExchangedShopAuthInput = tokenInput;
      awaitingSteamClipboardCode = false;

      const codeInp = document.getElementById('rpAuthCodeInput');
      if (codeInp && tokenInput) codeInp.value = tokenInput;
      if (statusEl) {
        statusEl.textContent = '⏳ Exchanging Steam OAuth code with Facepunch Cloud & pulling paired servers...';
      }

      try {
        const resp = await fetch('/api/shops/rustplus/auth-exchange', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {})
          },
          body: JSON.stringify({ tokenInput })
        });
        const data = await resp.json();
        if (!resp.ok || data.error) {
          throw new Error(data.error || `HTTP ${resp.status}`);
        }
        hydrateRustPlusStateFromResponse(data);
        if (codeInp) {
          codeInp.value = '';
          codeInp.placeholder = '✅ Connected to Facepunch Cloud (paste a new #code= only if re-logging in)';
        }
        if (statusEl) {
          statusEl.textContent = data.lastStatus || `✅ Connected via Facepunch Cloud! Found ${(data.pairedServers || []).length} paired server(s).`;
        }
        startClientCloudWaitPoll();
        return true;
      } catch (err) {
        if (!isSilentAuto && statusEl) statusEl.textContent = `❌ ${err.message}`;
        return false;
      }
    };

    let clientCloudWaitTimer = null;
    const stopClientCloudWaitPoll = () => {
      if (clientCloudWaitTimer) {
        clearInterval(clientCloudWaitTimer);
        clientCloudWaitTimer = null;
      }
    };
    const startClientCloudWaitPoll = () => {
      stopClientCloudWaitPoll();
      const cfg = appState.rustPlusShopConfig || {};
      if (!cfg.authToken || (Array.isArray(cfg.pairedServers) && cfg.pairedServers.length > 0)) {
        return;
      }
      clientCloudWaitTimer = setInterval(() => {
        const cur = appState.rustPlusShopConfig || {};
        if (!cur.authToken || (Array.isArray(cur.pairedServers) && cur.pairedServers.length > 0)) {
          stopClientCloudWaitPoll();
          return;
        }
        syncCloudPairingsNow(true);
      }, 4000);
    };

    const syncCloudPairingsNow = async (isBackground = false) => {
      const statusEl = document.getElementById('rpShopStatusText');
      if (!isBackground && statusEl) {
        statusEl.textContent = '⏳ Checking Facepunch Cloud for paired servers...';
      }
      const typedCode = document.getElementById('rpAuthCodeInput')?.value.trim() || '';
      try {
        const resp = await fetch('/api/shops/rustplus/cloud-sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {})
          },
          body: JSON.stringify({ tokenInput: typedCode })
        });
        const data = await resp.json();
        if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
        hydrateRustPlusStateFromResponse(data);
        if (Array.isArray(data.pairedServers) && data.pairedServers.length > 0) {
          stopClientCloudWaitPoll();
        }
        if (statusEl && (data.lastStatus || !isBackground)) {
          statusEl.textContent =
            data.lastStatus ||
            `🔄 Cloud sync checked ${data.historyItemsCount ?? 0} item(s): ${(data.pairedServers || []).length} paired server(s) found.`;
        }
      } catch (err) {
        if (!isBackground && statusEl) statusEl.textContent = `❌ ${err.message}`;
      }
    };

    document.getElementById('openRustPlusPopupModalBtn')?.addEventListener('click', () => openSteamShopPopup(true));
    document.getElementById('rpPopupSteamLoginBtn')?.addEventListener('click', () => openSteamShopPopup(true));

    document.getElementById('rpPasteClipboardBtn')?.addEventListener('click', async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const clipText = ((await navigator.clipboard.readText()) || '').trim();
          if (clipText) {
            return await submitFacepunchShopAuth(clipText, { isSilentAuto: false });
          }
        }
      } catch (_) {}
      const typed = document.getElementById('rpAuthCodeInput')?.value.trim() || '';
      if (typed) {
        await submitFacepunchShopAuth(typed, { isSilentAuto: false });
      } else {
        const manual = window.prompt?.('Paste the popup URL ending with #code=... from the Steam login window:');
        if (manual && manual.trim()) {
          await submitFacepunchShopAuth(manual.trim(), { isSilentAuto: false });
        }
      }
    });

    document.getElementById('rpAuthExchangeBtn')?.addEventListener('click', () => {
      const val = document.getElementById('rpAuthCodeInput')?.value.trim() || '';
      if (!val && appState.rustPlusShopConfig?.authToken) {
        syncCloudPairingsNow(false);
        return;
      }
      submitFacepunchShopAuth(val, { isSilentAuto: false });
    });

    document.getElementById('rpAuthCodeInput')?.addEventListener('paste', () => {
      setTimeout(() => {
        const val = document.getElementById('rpAuthCodeInput')?.value.trim() || '';
        if (val && (val.includes('code=') || val.includes('playerToken') || val.length > 20)) {
          submitFacepunchShopAuth(val, { isSilentAuto: false });
        }
      }, 60);
    });

    window.addEventListener('focus', async () => {
      if (!awaitingSteamClipboardCode) return;
      try {
        if (navigator.clipboard && navigator.clipboard.readText) {
          const clipText = ((await navigator.clipboard.readText()) || '').trim();
          if (
            clipText &&
            clipText !== lastExchangedShopAuthInput &&
            (clipText.includes('#code=') || clipText.includes('?code=') || clipText.includes('rustplus_auth_token'))
          ) {
            await submitFacepunchShopAuth(clipText, { isSilentAuto: true });
          }
        }
      } catch (_) {}
    });

    document.getElementById('rpSyncCloudBtn')?.addEventListener('click', () => syncCloudPairingsNow(false));

    const getPairedServerKey = (s) =>
      String(s?.key || s?.serverId || s?.id || (s?.ip ? `${s.ip}:${s.port || '28082'}` : ''));

    document.getElementById('rpPairedServerSelect')?.addEventListener('change', (e) => {
      const key = e.target.value;
      if (!key) return;
      const servers = appState.rustPlusShopConfig?.pairedServers || [];
      const srv = servers.find((s) => getPairedServerKey(s) === key);
      if (!srv) return;
      appState.rustPlusShopConfig = {
        ...DEFAULT_RUSTPLUS_SHOP_CONFIG,
        ...(appState.rustPlusShopConfig || {}),
        ip: srv.ip || '',
        port: srv.port || '28082',
        serverId: srv.serverId || srv.id || '',
        playerId: srv.playerId,
        playerToken: srv.playerToken,
        serverName: srv.serverName
      };
      syncRustPlusShopUiFromState();
      triggerRustPlusShopPoll(false);
    });

    document.getElementById('rpShopPollNowBtn')?.addEventListener('click', () => triggerRustPlusShopPoll(false));

    const saveRustPlusPollSettings = async () => {
      const cfg = readRustPlusFormConfig();
      appState.rustPlusShopConfig = {
        ...DEFAULT_RUSTPLUS_SHOP_CONFIG,
        ...(appState.rustPlusShopConfig || {}),
        ...cfg
      };
      try {
        await fetch('/api/shops/rustplus/config', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {})
          },
          body: JSON.stringify(cfg)
        });
      } catch (_) {}
      saveLocalFallback();
    };
    document.getElementById('rpShopAutoPollCb')?.addEventListener('change', saveRustPlusPollSettings);
    document.getElementById('rpChatBotCb')?.addEventListener('change', saveRustPlusPollSettings);
    document.getElementById('rpChatAllowSwitchCb')?.addEventListener('change', saveRustPlusPollSettings);
    document.getElementById('rpShopDiscordEventsCb')?.addEventListener('change', saveRustPlusPollSettings);
    document.getElementById('rpAutoEventTimersCb')?.addEventListener('change', saveRustPlusPollSettings);

    document.getElementById('rpShopSearchInput')?.addEventListener('input', () => {
      renderRustPlusShopsScanner();
      scheduleBfMapRender();
    });
    document.getElementById('rpShopInStockOnlyCb')?.addEventListener('change', renderRustPlusShopsScanner);
    document.getElementById('rpShopSortSelect')?.addEventListener('change', renderRustPlusShopsScanner);
    document.querySelectorAll('#rpShopCatPills .filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        rpShopCatFilter = btn.getAttribute('data-scat') || 'all';
        document.querySelectorAll('#rpShopCatPills .filter-pill').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        renderRustPlusShopsScanner();
      });
    });

    document.getElementById('rpActivityClearBtn')?.addEventListener('click', async () => {
      appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), activityLog: [] };
      renderRustPlusHeaderAndWidgets();
      try {
        await fetch('/api/shops/rustplus/activity-clear', {
          method: 'POST',
          headers: { ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) }
        });
      } catch (_) {}
    });

    document.getElementById('rpShopClearLiveBtn')?.addEventListener('click', () => {
      appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY };
      cachedShopMapImg = null;
      cachedShopMapImgUrl = '';
      if (appState.rustPlusShopConfig) {
        appState.rustPlusShopConfig.lastStatus = 'Live Rust+ telemetry cleared.';
        appState.rustPlusShopConfig.autoPoll = false;
      }
      const autoCb = document.getElementById('rpShopAutoPollCb');
      if (autoCb) autoCb.checked = false;
      saveRustPlusPollSettings();
      syncStateToServer(true);
      renderAll();
    });

    // HUD Rust+ Quick Jump Pill -> open Tactical Map Hub right to Rust+
    document.getElementById('hudRustPlusPill')?.addEventListener('click', () => {
      document.querySelector('.nav-tab[data-tab="tab-basefinder"]')?.click();
      bfSwitchSubtab('rustplus');
      renderShopLiveMap();
    });

    // Unified Base Finder Center-On-Me button
    document.getElementById('shopMapCenterMeBtn')?.addEventListener('click', () => {
      const tel = appState.rustPlusTelemetry || DEFAULT_RUSTPLUS_TELEMETRY;
      const me = findMyRustPlusTeamMember(tel);
      if (!me || typeof me.wx !== 'number' || typeof me.wy !== 'number') {
        bfSwitchSubtab('rustplus');
        const st = document.getElementById('rpShopStatusText');
        if (st) st.textContent = '⚠️ Connect Rust+ and sync your live team position first.';
        return;
      }
      setBfMapView(me.wx, me.wy, 2.0);
    });

    // Team Chat Quick Send
    const sendTeamChatMsg = async () => {
      const inp = document.getElementById('rpTeamChatInput');
      const btn = document.getElementById('rpTeamChatSendBtn');
      const message = inp?.value.trim() || '';
      if (!message) return;
      if (btn) btn.disabled = true;
      try {
        const resp = await fetch('/api/shops/rustplus/team-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
          body: JSON.stringify({ message })
        });
        const data = await resp.json();
        if (!resp.ok || data.error) throw new Error(data.error || `HTTP ${resp.status}`);
        if (inp) inp.value = '';
        appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), teamChat: data.teamChat || [] };
        renderRustPlusHeaderAndWidgets();
      } catch (err) {
        alert(err.message);
      } finally {
        if (btn) btn.disabled = false;
      }
    };
    document.getElementById('rpTeamChatSendBtn')?.addEventListener('click', sendTeamChatMsg);
    document.getElementById('rpTeamChatInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') sendTeamChatMsg();
    });
    document.querySelectorAll('.rp-chat-quick-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const msg = btn.getAttribute('data-msg') || '';
        const inp = document.getElementById('rpTeamChatInput');
        if (inp && msg) {
          inp.value = msg;
          sendTeamChatMsg();
        }
      });
    });

    // Add Smart Switch / Alarm / Storage Monitor
    document.getElementById('rpSmartDevAddBtn')?.addEventListener('click', async () => {
      const idEl = document.getElementById('rpSmartDevIdInput');
      const nameEl = document.getElementById('rpSmartDevNameInput');
      const typeEl = document.getElementById('rpSmartDevTypeSelect');
      const entityId = idEl?.value.trim() || '';
      const name = nameEl?.value.trim() || '';
      const entityType = typeEl?.value || 'switch';
      if (!entityId) return;
      try {
        const resp = await fetch('/api/shops/rustplus/smart-device', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
          body: JSON.stringify({ action: 'add', entityId, name, entityType })
        });
        const data = await resp.json().catch(() => ({}));
        if (resp.ok && Array.isArray(data.smartDevices)) {
          if (idEl) idEl.value = '';
          if (nameEl) nameEl.value = '';
          appState.rustPlusTelemetry = { ...DEFAULT_RUSTPLUS_TELEMETRY, ...(appState.rustPlusTelemetry || {}), smartDevices: data.smartDevices };
          renderRustPlusHeaderAndWidgets();
        } else if (data.error || resp.status === 403) {
          alert(data.error || 'Squad PIN required or invalid.');
        }
      } catch (err) {
        alert(err?.message || 'Failed to add smart device.');
      }
    });

    cleanupCallbacks.push(stopClientCloudWaitPoll, stopRaidLiveScan, stopLiveRustScan);
    syncRustPlusShopUiFromState();
    startClientCloudWaitPoll();
  }

  function syncRustPlusShopUiFromState() {
    const cfg = appState.rustPlusShopConfig || DEFAULT_RUSTPLUS_SHOP_CONFIG;
    const setIfIdle = (id, val) => {
      const el = document.getElementById(id);
      if (el && document.activeElement !== el && val !== undefined) el.value = String(val || '');
    };
    setIfIdle('rpShopIpInput', cfg.ip || cfg.serverId || '');
    setIfIdle('rpShopPortInput', cfg.port || '28082');
    setIfIdle('rpShopPlayerIdInput', cfg.playerId || '');
    setIfIdle('rpShopTokenInput', cfg.playerToken || '');
    const srvSel = document.getElementById('rpPairedServerSelect');
    if (srvSel) {
      const paired = Array.isArray(cfg.pairedServers) ? cfg.pairedServers : [];
      const currentVal = cfg.serverId || (cfg.ip ? `${cfg.ip}:${cfg.port || '28082'}` : '');
      if (paired.length === 0) {
        srvSel.innerHTML = `<option value="">🌐 Paired Servers (Sign in above to auto-load)...</option>`;
      } else {
        srvSel.innerHTML = paired
          .map((s) => {
            const val = String(s.key || s.serverId || s.id || (s.ip ? `${s.ip}:${s.port || '28082'}` : ''));
            const selAttr = val && val === currentVal ? ' selected' : '';
            const addr = s.ip ? `${s.ip}:${s.port || '28082'}` : 'Cloud Relay';
            return `<option value="${escapeHtml(val)}"${selAttr}>🛰️ ${escapeHtml(s.serverName || val)} (${escapeHtml(addr)})</option>`;
          })
          .join('');
      }
    }
    const autoCb = document.getElementById('rpShopAutoPollCb');
    if (autoCb) autoCb.checked = Boolean(cfg.autoPoll);
    const botCb = document.getElementById('rpChatBotCb');
    if (botCb) botCb.checked = cfg.chatBotEnabled !== false;
    const swBotCb = document.getElementById('rpChatAllowSwitchCb');
    if (swBotCb) swBotCb.checked = cfg.chatBotAllowSwitchControl !== false;
    const evtAlertCb = document.getElementById('rpShopDiscordEventsCb');
    if (evtAlertCb) evtAlertCb.checked = cfg.discordAlertEvents !== false;
    const autoEvtCb = document.getElementById('rpAutoEventTimersCb');
    if (autoEvtCb) autoEvtCb.checked = cfg.autoEventTimers !== false;
    const statusEl = document.getElementById('rpShopStatusText');
    if (statusEl && cfg.lastStatus) statusEl.textContent = cfg.lastStatus;
  }

  // =========================================================================
  // MODULE 9: WEB HUD OVERLAY, LIVE AI WATCHER, WIPE ROADMAP, MARKET ALERTS & RIVAL WATCHLIST
  // =========================================================================
  const WIPE_PROGRESSION_PHASES = [
    {
      phase: 'Phase 1 • Spawn & Starter (0–45m)',
      steps: [
        { id: 'p1_bag_bow', label: 'Sleeping Bag + Hunting Bow + Bandages' },
        { id: 'p1_starter_2x1', label: 'Build Stone 2x1 Airlock + TC + Sheet Doors' },
        { id: 'p1_furnace', label: 'Craft Small Furnace + Smelt Metal Doors' },
        { id: 'p1_wb1', label: 'Place Workbench Lv.1 + Crossbow / Nailgun' }
      ]
    },
    {
      phase: 'Phase 2 • T1 Monuments & Keycards (1–3h)',
      steps: [
        { id: 'p2_green_card', label: 'Grab Green Keycard + Fuses (Oxum/Super/Gas)' },
        { id: 'p2_blue_card', label: 'Run Sewer/Harbor/Sat Dish for Blue Keycard' },
        { id: 'p2_recycle_run', label: 'Scrap Recycle Run (500+ Scrap + HQM)' },
        { id: 'p2_wb2', label: 'Upgrade to Workbench Lv.2 + Med Syringe BP' }
      ]
    },
    {
      phase: 'Phase 3 • T2 Guns & Honeycomb (Day 1)',
      steps: [
        { id: 'p3_t2_guns', label: 'Craft / Research SAR, Thompson or Custom + Roadsign' },
        { id: 'p3_honeycomb', label: 'Honeycomb Core + Roof Bunkers + Garage Doors' },
        { id: 'p3_red_card', label: 'Run Water/Train/Power/Airfield for Red Keycard' },
        { id: 'p3_electric', label: 'Wire Solar/Wind Power + Smart Alarm + Auto-Turret' }
      ]
    },
    {
      phase: 'Phase 4 • T3 Oil / Cargo / Launch (Day 2)',
      steps: [
        { id: 'p4_oil_rig', label: 'Clear Small/Large Oil Rig or Cargo Ship' },
        { id: 'p4_wb3', label: 'Place Workbench Lv.3 + Metal Facemask / AK / Bolty' },
        { id: 'p4_ore_tea', label: 'Brew Pure Ore Tea (+50% Sulfur) + Farm Sulfur Nodes' },
        { id: 'p4_compound', label: 'Place External TCs + High External Walls + Large Furnace' }
      ]
    },
    {
      phase: 'Phase 5 • Raid Dominance (Endgame)',
      steps: [
        { id: 'p5_raid_boom', label: 'Craft Raid Boom (Rockets / C4 / Explo Ammo)' },
        { id: 'p5_bradley_heli', label: 'Take Bradley APC or Patrol Helicopter' },
        { id: 'p5_rival_raid', label: 'Execute Main Neighbor / Rival Base Raid' },
        { id: 'p5_hqm_core', label: 'Armored HQM Core + Full Offline Turret Defense' }
      ]
    }
  ];

  let aiWatchStream = null;
  let aiWatchVideo = null;
  let aiWatchTimer = null;
  let aiWatchBusy = false;
  let bmLiveOnlinePlayers = [];
  let bmLastRefreshTs = 0;

  async function openWebHudOverlay() {
    try {
      if (window.documentPictureInPicture && typeof window.documentPictureInPicture.requestWindow === 'function') {
        const pipWin = await window.documentPictureInPicture.requestWindow({ width: 392, height: 575 });
        pipWin.document.documentElement.style.cssText = 'margin:0;padding:0;width:100%;height:100%;background:#0b0e14;overflow:hidden;';
        pipWin.document.body.style.cssText = 'margin:0;padding:0;width:100%;height:100%;background:#0b0e14;overflow:hidden;';
        const frame = pipWin.document.createElement('iframe');
        frame.src = '/overlay.html';
        frame.style.cssText = 'border:0;width:100%;height:100%;display:block;background:#0b0e14;';
        pipWin.document.body.appendChild(frame);
        showTacticalToast('🖥️ Always-On-Top Picture-in-Picture HUD launched!', 'ok');
        return;
      }
    } catch (_) {}

    const popup = window.open(
      '/overlay.html',
      'rustTacticalOverlayHud',
      'width=400,height=600,menubar=no,toolbar=no,location=no,status=no,resizable=yes'
    );
    if (!popup) {
      showTacticalToast('⚠️ Popup blocked — allow popups or open /overlay.html directly.', 'warn', 3600);
    } else {
      showTacticalToast('🖥️ HUD Overlay popup launched! For click-through over fullscreen Rust, run Launch-Rust-Overlay.bat.', 'ok', 3600);
    }
  }

  function speakAiCallout(text) {
    try {
      if (!('speechSynthesis' in window) || !text) return;
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(String(text).slice(0, 180));
      utt.rate = 1.08;
      utt.volume = 0.85;
      window.speechSynthesis.speak(utt);
    } catch (_) {}
  }

  function setAiWatchStatus(text, color = 'var(--text-secondary)') {
    const el = document.getElementById('aiWatchStatusText');
    if (!el) return;
    el.style.color = color;
    el.textContent = text;
  }

  function stopLiveWindowWatch(reason = 'Live Window Watch stopped.') {
    if (aiWatchTimer) {
      clearInterval(aiWatchTimer);
      aiWatchTimer = null;
    }
    if (aiWatchStream) {
      try { aiWatchStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      aiWatchStream = null;
    }
    if (aiWatchVideo) {
      try { aiWatchVideo.srcObject = null; } catch (_) {}
      aiWatchVideo = null;
    }
    const startBtn = document.getElementById('aiStartWatchBtn');
    if (startBtn) {
      startBtn.textContent = '👁️ Start Live Window Watch';
      startBtn.classList.add('btn-primary');
    }
    setAiWatchStatus(reason);
  }

  async function sendScreenshotToAiWatch(base64DataUrl, source = 'manual', force = false) {
    if (aiWatchBusy) return;
    aiWatchBusy = true;
    const model = document.getElementById('aiModelSelect')?.value || appState.aiCoachConfig?.model || 'gemini-3.8-flash';
    setAiWatchStatus(`⏳ Analyzing Rust frame with ${model}...`, '#93c5fd');
    try {
      const res = await fetch('/api/ai/watch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {})
        },
        body: JSON.stringify({
          imageBase64: base64DataUrl,
          source,
          force,
          model
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiWatchStatus(`⚠️ ${data.error || `AI Watch HTTP ${res.status}`}`, '#fca5a5');
        return;
      }
      if (data.skipped) {
        setAiWatchStatus(`🟢 Live Watch active — frame unchanged (saved Gemini tokens).`, '#86efac');
        return;
      }
      if (data.advice) {
        appState.aiLatestAdvice = data.advice;
        const hist = Array.isArray(appState.aiAdviceHistory) ? [data.advice, ...appState.aiAdviceHistory] : [data.advice];
        appState.aiAdviceHistory = hist.slice(0, 12);
        lastNotifiedAiAdviceTs = data.advice.analyzedAt || Date.now();
        saveLocalFallback();
        renderAiWatcherPanel();
        setAiWatchStatus(`✅ Analyzed (${data.advice.screenType}) in ${data.advice.durationMs || 0}ms via ${data.advice.model}.`, '#86efac');
        if (appState.aiCoachConfig?.voiceAlerts && data.advice.callout) {
          speakAiCallout(data.advice.callout);
        }
      }
    } catch (err) {
      setAiWatchStatus(`⚠️ AI Watch network error: ${err.message}`, '#fca5a5');
    } finally {
      aiWatchBusy = false;
    }
  }

  async function captureLiveWatchFrame(source = 'live-watch', force = false) {
    if (!aiWatchVideo || aiWatchVideo.readyState < 2) return;
    const vw = aiWatchVideo.videoWidth || 1280;
    const vh = aiWatchVideo.videoHeight || 720;
    const scale = Math.min(1, 1280 / vw, 720 / vh);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(320, Math.round(vw * scale));
    canvas.height = Math.max(180, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(aiWatchVideo, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.74);
    await sendScreenshotToAiWatch(dataUrl, source, force);
  }

  async function startLiveWindowWatch() {
    if (aiWatchStream) {
      stopLiveWindowWatch('Stopped Live Window Watch.');
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
      setAiWatchStatus(
        '⚠️ Browser screen capture requires HTTPS or localhost. Use Ctrl+V / Upload Shot here, OR run Launch-Rust-Overlay.bat on Windows to capture Rust directly with your POE2 Companion Gemini key!',
        '#fde68a'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 2, max: 5 }, cursor: 'always' },
        audio: false
      });
      aiWatchStream = stream;
      aiWatchVideo = document.createElement('video');
      aiWatchVideo.muted = true;
      aiWatchVideo.playsInline = true;
      aiWatchVideo.srcObject = stream;
      await aiWatchVideo.play();

      const track = stream.getVideoTracks()[0];
      if (track) {
        track.addEventListener('ended', () => stopLiveWindowWatch('Window capture ended by user.'));
      }
      const startBtn = document.getElementById('aiStartWatchBtn');
      if (startBtn) {
        startBtn.textContent = '⏹️ Stop Live Watch';
        startBtn.classList.remove('btn-primary');
      }
      const intervalSec = Math.max(5, parseInt(document.getElementById('aiIntervalSelect')?.value || '12', 10) || 12);
      setAiWatchStatus(`🟢 Live Window Watch active — scanning Rust every ${intervalSec}s (identical frames skipped).`, '#86efac');
      await captureLiveWatchFrame('live-watch', true);
      aiWatchTimer = setInterval(() => {
        if (!aiWatchBusy) captureLiveWatchFrame('live-watch', false);
      }, intervalSec * 1000);
    } catch (err) {
      setAiWatchStatus(`⚠️ Could not start capture: ${err.message}`, '#fca5a5');
    }
  }

  async function askAiCoachQuestion(questionText) {
    const q = String(questionText || '').trim();
    if (!q) return;
    const askBtn = document.getElementById('aiAskBtn');
    const model = document.getElementById('aiModelSelect')?.value || appState.aiCoachConfig?.model || 'gemini-3.8-flash';
    if (askBtn) askBtn.disabled = true;
    setAiWatchStatus(`⏳ Asking ${model} with live Rust+ & wipe context...`, '#93c5fd');
    try {
      const res = await fetch('/api/ai/ask', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {})
        },
        body: JSON.stringify({ question: q, model })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAiWatchStatus(`⚠️ ${data.error || `AI Ask HTTP ${res.status}`}`, '#fca5a5');
        return;
      }
      if (data.advice) {
        appState.aiLatestAdvice = data.advice;
        const hist = Array.isArray(appState.aiAdviceHistory) ? [data.advice, ...appState.aiAdviceHistory] : [data.advice];
        appState.aiAdviceHistory = hist.slice(0, 12);
        lastNotifiedAiAdviceTs = data.advice.analyzedAt || Date.now();
        saveLocalFallback();
        renderAiWatcherPanel();
        setAiWatchStatus(`✅ AI Coach answered in ${data.advice.durationMs || 0}ms.`, '#86efac');
        if (appState.aiCoachConfig?.voiceAlerts && data.advice.callout) {
          speakAiCallout(data.advice.callout);
        }
      }
    } catch (err) {
      setAiWatchStatus(`⚠️ AI Ask error: ${err.message}`, '#fca5a5');
    } finally {
      if (askBtn) askBtn.disabled = false;
    }
  }

  function renderAiWatcherPanel() {
    const cfg = { ...DEFAULT_AI_COACH_CONFIG, ...(appState.aiCoachConfig || {}) };
    const keyBadge = document.getElementById('aiKeyStatusBadge');
    if (keyBadge) {
      if (cfg.hasApiKey) {
        keyBadge.textContent = `🔑 GEMINI READY (${cfg.keyHint || cfg.keySource})`;
        keyBadge.style.color = '#86efac';
        keyBadge.style.borderColor = 'rgba(34,197,94,0.5)';
      } else {
        keyBadge.textContent = '🔑 KEY: LOCAL OVERLAY / SETTINGS';
        keyBadge.style.color = '#fde68a';
        keyBadge.style.borderColor = 'rgba(245,158,11,0.5)';
      }
    }
    const modelSel = document.getElementById('aiModelSelect');
    if (modelSel && document.activeElement !== modelSel && cfg.model) modelSel.value = cfg.model;
    const intSel = document.getElementById('aiIntervalSelect');
    if (intSel && document.activeElement !== intSel && cfg.intervalSec) intSel.value = String(cfg.intervalSec);
    const voiceCb = document.getElementById('aiVoiceToggleCb');
    if (voiceCb) voiceCb.checked = Boolean(cfg.voiceAlerts);

    const adv = appState.aiLatestAdvice || null;
    const cardEl = document.getElementById('aiAdviceCard');
    const threatEl = document.getElementById('aiAdviceThreatBadge');
    const metaEl = document.getElementById('aiAdviceMeta');
    const headEl = document.getElementById('aiAdviceHeadline');
    const actEl = document.getElementById('aiAdviceAction');
    const bulEl = document.getElementById('aiAdviceBullets');
    const nextEl = document.getElementById('aiAdviceNextStep');
    const callRow = document.getElementById('aiAdviceCalloutRow');
    const callTxt = document.getElementById('aiAdviceCalloutText');

    if (cardEl && threatEl && headEl && actEl && bulEl) {
      if (adv) {
        const threat = ['safe', 'caution', 'danger', 'opportunity'].includes(adv.threatLevel) ? adv.threatLevel : 'safe';
        cardEl.className = `ai-advice-card threat-${threat}`;
        threatEl.className = `ai-threat-badge ${threat}`;
        threatEl.textContent = `${threat.toUpperCase()} • ${String(adv.screenType || 'live').toUpperCase()}`;
        const timeStr = adv.analyzedAt ? new Date(adv.analyzedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '';
        if (metaEl) metaEl.textContent = `${adv.model || 'gemini-3.8-flash'} • ${adv.source || 'live'}${adv.durationMs ? ` • ${adv.durationMs}ms` : ''}${timeStr ? ` • ${timeStr}` : ''}`;
        headEl.textContent = adv.headline || 'Tactical Update';
        actEl.textContent = adv.action || '';
        const bullets = Array.isArray(adv.bullets) ? adv.bullets : [];
        bulEl.innerHTML = bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('');
        if (nextEl) {
          if (adv.nextProgressionStep) {
            nextEl.style.display = '';
            nextEl.textContent = `🎯 Next Progression Objective: ${adv.nextProgressionStep}`;
          } else {
            nextEl.style.display = 'none';
          }
        }
        if (callRow && callTxt) {
          if (adv.callout) {
            callRow.style.display = '';
            callTxt.textContent = `📢 Callout: "${adv.callout}"`;
          } else {
            callRow.style.display = 'none';
          }
        }
      } else {
        cardEl.className = 'ai-advice-card';
        threatEl.className = 'ai-threat-badge safe';
        threatEl.textContent = 'STANDBY';
        if (metaEl) metaEl.textContent = 'No scan yet';
        headEl.textContent = 'Ready to coach your wipe';
        actEl.textContent = 'Ask a tactical question below, paste a screenshot (Ctrl+V), start Live Watch, or run Launch-Rust-Companion.bat.';
        bulEl.innerHTML = '';
        if (nextEl) nextEl.style.display = 'none';
        if (callRow) callRow.style.display = 'none';
      }
    }

    const hist = Array.isArray(appState.aiAdviceHistory) ? appState.aiAdviceHistory : [];
    const histCountEl = document.getElementById('aiHistoryCount');
    if (histCountEl) histCountEl.textContent = String(hist.length);
    const histListEl = document.getElementById('aiHistoryList');
    if (histListEl) {
      histListEl.innerHTML = hist.length
        ? hist
            .slice(0, 10)
            .map((h) => {
              const t = h.analyzedAt ? new Date(h.analyzedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
              return `<div class="ai-history-item">
                <div style="display:flex; justify-content:space-between; gap:6px; font-size:11px;">
                  <strong style="color:#f8fafc;">${escapeHtml(h.headline || 'Update')}</strong>
                  <span style="font-family:var(--font-mono); color:var(--text-muted);">${escapeHtml(h.source || '')} ${escapeHtml(t)}</span>
                </div>
                <div style="font-size:11.5px; color:var(--text-secondary);">${escapeHtml(h.action || '')}</div>
              </div>`;
            })
            .join('')
        : '<div style="font-size:11.5px; color:var(--text-muted);">No AI scans or questions recorded yet.</div>';
    }
  }

  function renderWipeProgression() {
    const prog = { ...DEFAULT_WIPE_PROGRESSION, ...(appState.wipeProgression || {}) };
    const doneSet = new Set(Array.isArray(prog.completedStepIds) ? prog.completedStepIds : []);
    const goalSel = document.getElementById('wipeGoalSelect');
    if (goalSel && document.activeElement !== goalSel) goalSel.value = prog.wipeGoal || 'solo_duo_snowball';

    const allSteps = WIPE_PROGRESSION_PHASES.flatMap((p) => p.steps.map((s) => ({ ...s, phase: p.phase })));
    const doneCount = allSteps.filter((s) => doneSet.has(s.id)).length;
    const pct = Math.round((doneCount / allSteps.length) * 100);
    const nextStep = allSteps.find((s) => !doneSet.has(s.id)) || null;

    const summaryEl = document.getElementById('wipeProgressSummary');
    if (summaryEl) {
      summaryEl.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; font-size:12px;">
          <strong>Progress: ${doneCount} / ${allSteps.length} milestones (${pct}%)</strong>
          <span style="font-family:var(--font-mono); font-size:11px; color:#86efac;">${nextStep ? `Next: ${escapeHtml(nextStep.label)}` : '🏆 Wipe Completed!'}</span>
        </div>
        <div class="wipe-progress-track"><div class="wipe-progress-fill" style="width:${pct}%;"></div></div>
      `;
    }

    const listEl = document.getElementById('wipeProgressionList');
    if (!listEl) return;
    listEl.innerHTML = WIPE_PROGRESSION_PHASES.map((group) => {
      const gDone = group.steps.filter((s) => doneSet.has(s.id)).length;
      return `
        <div class="wipe-phase-card">
          <div class="wipe-phase-header">
            <span>${escapeHtml(group.phase)}</span>
            <span style="color:${gDone === group.steps.length ? '#4ade80' : '#94a3b8'};">${gDone}/${group.steps.length}</span>
          </div>
          ${group.steps
            .map((step) => {
              const isDone = doneSet.has(step.id);
              return `<label class="wipe-step-row ${isDone ? 'done' : ''}">
                <input type="checkbox" class="wipe-step-cb" data-step-id="${escapeHtml(step.id)}" ${isDone ? 'checked' : ''} />
                <span>${escapeHtml(step.label)}</span>
              </label>`;
            })
            .join('')}
        </div>
      `;
    }).join('');
  }

  function renderMarketSubscriptions() {
    const subs = Array.isArray(appState.marketSubscriptions) ? appState.marketSubscriptions : [];
    const alerts = Array.isArray(appState.marketAlerts) ? appState.marketAlerts : [];
    const badgeEl = document.getElementById('rpMarketSubsCountBadge');
    if (badgeEl) {
      const enabledCount = subs.filter((s) => s.enabled !== false).length;
      badgeEl.textContent = `${enabledCount} active • ${alerts.length} alerts`;
    }

    const subsList = document.getElementById('rpMarketSubsList');
    if (subsList) {
      subsList.innerHTML = subs.length
        ? subs
            .map((s) => {
              const priceTxt = Number(s.maxPrice || 0) > 0 ? `≤ ${escapeHtml(s.maxPrice)}` : 'any cost';
              const currTxt = s.currencyQuery ? ` ${escapeHtml(s.currencyQuery)}` : '';
              return `<div class="rp-market-sub-row">
                <label style="display:flex; align-items:center; gap:6px; cursor:pointer; flex:1;">
                  <input type="checkbox" class="rp-sub-toggle-cb" data-sub-id="${escapeHtml(s.id)}" ${s.enabled !== false ? 'checked' : ''} />
                  <span><strong>${escapeHtml(s.itemQuery)}</strong> <span style="color:var(--text-secondary);">(${priceTxt}${currTxt})</span>${s.notifyTeamChat ? ' 💬' : ''}</span>
                </label>
                <button type="button" class="btn btn-sm rp-sub-del-btn" data-sub-id="${escapeHtml(s.id)}" style="padding:1px 6px; font-size:10px;">✕</button>
              </div>`;
            })
            .join('')
        : '<div style="font-size:11px; color:var(--text-muted);">Add an item alert above (e.g. "Sulfur" ≤ 100 Scrap or "Pure Ore Tea") — triggers audio, HUD overlay &amp; Discord!</div>';
    }

    const alertsList = document.getElementById('rpMarketAlertsList');
    if (alertsList) {
      alertsList.innerHTML = alerts.length
        ? `<div style="display:flex; justify-content:space-between; align-items:center; font-size:10.5px; color:#86efac; font-family:var(--font-mono);">
            <span>💰 RECENT MATCHED DEALS (${alerts.length})</span>
            <button type="button" id="rpClearMarketAlertsBtn" class="btn btn-sm" style="padding:1px 6px; font-size:10px;">Clear</button>
          </div>` +
          alerts
            .slice(0, 6)
            .map((m) => `<div class="rp-market-alert-row" data-wx="${escapeHtml(m.wx)}" data-wy="${escapeHtml(m.wy)}" title="Click to focus shop on Tactical Map">
              <span>🛒 <strong>${escapeHtml(m.quantity)}x ${escapeHtml(m.itemName)}</strong> @ ${escapeHtml(m.shopName)}</span>
              <span style="font-family:var(--font-mono); color:#86efac;">${escapeHtml(m.costPerItem)} ${escapeHtml(m.currencyName)} [${escapeHtml(m.grid || '?')}]</span>
            </div>`)
            .join('')
        : '';
    }
  }

  function renderBmWatchlist() {
    const bm = appState.battlemetrics || { serverId: '', serverName: '', watchlist: [], autoPoll: true, liveOnlineMatches: {}, recentEvents: [] };
    const autoCb = document.getElementById('bmAutoPollCb');
    if (autoCb) autoCb.checked = bm.autoPoll !== false;

    const statusEl = document.getElementById('bmServerStatusLabel');
    if (statusEl) {
      if (bm.serverId) {
        const lastCheckMs = Math.max(bmLastRefreshTs || 0, Number(bm.lastCheckedAt || 0));
        const syncedStr = lastCheckMs ? ` • Checked ${new Date(lastCheckMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : '';
        const visiblePop = bmLiveOnlinePlayers.length || Number(bm.onlinePlayersCount || 0);
        statusEl.textContent = `🔗 Linked: ${bm.serverName || ('Server #' + bm.serverId)} (ID ${bm.serverId}) • ${visiblePop} online${syncedStr}`;
      } else {
        statusEl.textContent = 'No BattleMetrics server linked yet — search your server above to track rival clans 24/7.';
      }
    }

    const watchlist = Array.isArray(bm.watchlist) ? bm.watchlist : [];
    const serverMatches = bm.liveOnlineMatches && typeof bm.liveOnlineMatches === 'object' ? bm.liveOnlineMatches : {};
    const rowsEl = document.getElementById('bmWatchlistRows');
    if (rowsEl) {
      rowsEl.innerHTML = watchlist.length
        ? watchlist
            .map((rawName) => {
              const name = typeof rawName === 'string' ? rawName : String(rawName?.name || '');
              const needle = name.toLowerCase();
              const clientMatched = bmLiveOnlinePlayers.filter((p) => p.name.toLowerCase().includes(needle)).map((p) => p.name);
              const srvMatched = Array.isArray(serverMatches[name]) ? serverMatches[name] : [];
              const mergedMatched = Array.from(new Set([...clientMatched, ...srvMatched]));
              const isOnline = mergedMatched.length > 0;
              const matchNote = isOnline ? `ONLINE (${mergedMatched.slice(0, 3).join(', ')})` : 'OFFLINE';
              return `<div class="bm-rival-row ${isOnline ? 'online' : ''}">
                <div>
                  <strong>${isOnline ? '🔴' : '⚫'} ${escapeHtml(name)}</strong>
                  <div style="font-size:10.5px; font-family:var(--font-mono); color:${isOnline ? '#fca5a5' : 'var(--text-muted)'};">${escapeHtml(matchNote)}</div>
                </div>
                <button type="button" class="btn btn-sm bm-rival-del-btn" data-name="${escapeHtml(name)}" style="padding:1px 6px; font-size:10px;">✕</button>
              </div>`;
            })
            .join('')
        : '<div style="font-size:11.5px; color:var(--text-muted);">No rivals or neighbors tracked yet. Add a player name or clan tag above.</div>';
    }

    const evtEl = document.getElementById('bmRecentEventsList');
    const recentEvents = Array.isArray(bm.recentEvents) ? bm.recentEvents : [];
    if (evtEl) {
      evtEl.innerHTML = recentEvents.length
        ? `<div style="font-size:10px; font-family:var(--font-mono); color:var(--text-secondary);">📡 RECENT LOGIN / LOGOUT FEED</div>` +
          recentEvents
            .slice(0, 5)
            .map((ev) => {
              const t = ev.ts ? new Date(ev.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
              const isOn = ev.status === 'online';
              return `<div class="bm-event-chip ${isOn ? 'online' : 'offline'}">
                <span>${isOn ? '🔴' : '🟢'} <strong>${escapeHtml(ev.rival || '')}</strong> ${isOn ? `ONLINE (${escapeHtml((ev.matchedNames || []).slice(0, 2).join(', '))})` : 'went OFFLINE'}</span>
                <span>${escapeHtml(t)}</span>
              </div>`;
            })
            .join('')
        : '';
    }

    const countEl = document.getElementById('bmOnlinePlayersCount');
    if (countEl) countEl.textContent = String(bmLiveOnlinePlayers.length);
    const playersEl = document.getElementById('bmOnlinePlayersList');
    if (playersEl) {
      playersEl.innerHTML = bmLiveOnlinePlayers.length
        ? bmLiveOnlinePlayers
            .slice(0, 80)
            .map((p) => `<button type="button" class="filter-pill bm-online-player-chip" data-name="${escapeHtml(p.name)}" title="Click to add to Rival Watchlist">+ ${escapeHtml(p.name)}</button>`)
            .join('')
        : '<span style="font-size:11px; color:var(--text-muted);">Click "Refresh Live" after linking a BattleMetrics server.</span>';
    }
  }

  async function refreshBmOnlinePlayers(silent = false) {
    const serverId = String(appState.battlemetrics?.serverId || '').trim();
    if (!/^\d{1,20}$/.test(serverId)) {
      if (!silent) showTacticalToast('Search & select a BattleMetrics server first.', 'warn');
      return;
    }
    const btn = document.getElementById('bmRefreshWatchlistBtn');
    if (btn) btn.disabled = true;
    try {
      const res = await fetch(`/api/battlemetrics/players/${encodeURIComponent(serverId)}`);
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.players)) {
        bmLiveOnlinePlayers = data.players;
        bmLastRefreshTs = Date.now();
        if (data.serverName && !appState.battlemetrics.serverName) {
          appState.battlemetrics.serverName = data.serverName;
        }
        renderBmWatchlist();
        if (!silent) showTacticalToast(`👁️ Loaded ${data.players.length} live players from BattleMetrics.`, 'ok');
      } else if (!silent) {
        showTacticalToast(`⚠️ ${data.error || 'BattleMetrics lookup failed'}`, 'err');
      }
    } catch (err) {
      if (!silent) showTacticalToast(`⚠️ BattleMetrics error: ${err.message}`, 'err');
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function initAiAndWipeModule() {
    document.getElementById('aiStartWatchBtn')?.addEventListener('click', startLiveWindowWatch);
    document.getElementById('aiOpenOverlayShortcutBtn')?.addEventListener('click', openWebHudOverlay);

    document.getElementById('aiScanNowBtn')?.addEventListener('click', () => {
      if (aiWatchVideo) {
        captureLiveWatchFrame('manual', true);
      } else {
        document.getElementById('aiUploadImageInput')?.click();
      }
    });

    document.getElementById('aiUploadImageBtn')?.addEventListener('click', () => {
      document.getElementById('aiUploadImageInput')?.click();
    });

    document.getElementById('aiUploadImageInput')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          sendScreenshotToAiWatch(reader.result, 'upload', true);
        }
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    });

    // Global Ctrl+V screenshot paste when on AI & Wipe tab
    document.addEventListener('paste', (e) => {
      const aiTab = document.getElementById('tab-ai');
      if (!aiTab || !aiTab.classList.contains('active')) return;
      const items = Array.from(e.clipboardData?.items || []);
      const imgItem = items.find((it) => it.type && it.type.startsWith('image/'));
      if (!imgItem) return;
      const file = imgItem.getAsFile();
      if (!file) return;
      e.preventDefault();
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          sendScreenshotToAiWatch(reader.result, 'paste', true);
        }
      };
      reader.readAsDataURL(file);
    });

    const pushAiPrefConfig = async () => {
      const model = document.getElementById('aiModelSelect')?.value || 'gemini-3.8-flash';
      const intervalSec = Math.max(5, parseInt(document.getElementById('aiIntervalSelect')?.value || '12', 10) || 12);
      const voiceAlerts = Boolean(document.getElementById('aiVoiceToggleCb')?.checked);
      appState.aiCoachConfig = { ...DEFAULT_AI_COACH_CONFIG, ...(appState.aiCoachConfig || {}), model, intervalSec, voiceAlerts };
      saveLocalFallback();
      try {
        await fetch('/api/ai/config', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
          body: JSON.stringify({ model, intervalSec, voiceAlerts })
        });
      } catch (_) {}
    };

    document.getElementById('aiModelSelect')?.addEventListener('change', pushAiPrefConfig);
    document.getElementById('aiIntervalSelect')?.addEventListener('change', pushAiPrefConfig);
    document.getElementById('aiVoiceToggleCb')?.addEventListener('change', pushAiPrefConfig);

    document.getElementById('aiCopyCalloutBtn')?.addEventListener('click', async () => {
      const callout = appState.aiLatestAdvice?.callout || '';
      if (!callout) return;
      try {
        await navigator.clipboard.writeText(callout);
        showTacticalToast('📋 Tactical callout copied to clipboard!', 'ok');
      } catch (_) {}
    });

    document.getElementById('aiSendCalloutChatBtn')?.addEventListener('click', async (e) => {
      const callout = appState.aiLatestAdvice?.callout || '';
      if (!callout) return;
      const btn = e.currentTarget;
      btn.disabled = true;
      try {
        const res = await fetch('/api/shops/rustplus/team-chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...(getSquadPin() ? { 'X-Squad-Pin': getSquadPin() } : {}) },
          body: JSON.stringify({ message: callout })
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          showTacticalToast('💬 AI callout sent to Rust In-Game Team Chat!', 'ok');
        } else {
          showTacticalToast(`⚠️ ${data.error || 'Could not send to team chat'}`, 'warn', 3500);
        }
      } catch (err) {
        showTacticalToast(`⚠️ ${err.message}`, 'err');
      } finally {
        btn.disabled = false;
      }
    });

    document.getElementById('aiAskBtn')?.addEventListener('click', () => {
      const inp = document.getElementById('aiAskInput');
      if (!inp || !inp.value.trim()) return;
      const q = inp.value.trim();
      inp.value = '';
      askAiCoachQuestion(q);
    });

    document.getElementById('aiAskInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('aiAskBtn')?.click();
      }
    });

    document.getElementById('aiQuickAskPills')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.ai-quick-ask');
      if (!btn) return;
      askAiCoachQuestion(btn.getAttribute('data-q') || '');
    });

    // Wipe Progression Roadmap listeners
    document.getElementById('wipeProgressionList')?.addEventListener('change', (e) => {
      const cb = e.target.closest('.wipe-step-cb');
      if (!cb) return;
      const sid = cb.getAttribute('data-step-id');
      const prev = { ...DEFAULT_WIPE_PROGRESSION, ...(appState.wipeProgression || {}) };
      const set = new Set(Array.isArray(prev.completedStepIds) ? prev.completedStepIds : []);
      if (cb.checked) set.add(sid);
      else set.delete(sid);
      appState.wipeProgression = { ...prev, completedStepIds: Array.from(set), updatedAt: Date.now() };
      renderWipeProgression();
      syncStateToServer();
    });

    document.getElementById('wipeGoalSelect')?.addEventListener('change', (e) => {
      const prev = { ...DEFAULT_WIPE_PROGRESSION, ...(appState.wipeProgression || {}) };
      appState.wipeProgression = { ...prev, wipeGoal: e.target.value, updatedAt: Date.now() };
      syncStateToServer();
    });

    document.getElementById('resetWipeProgressBtn')?.addEventListener('click', () => {
      const prev = { ...DEFAULT_WIPE_PROGRESSION, ...(appState.wipeProgression || {}) };
      appState.wipeProgression = { ...prev, completedStepIds: [], updatedAt: Date.now() };
      renderWipeProgression();
      syncStateToServer();
      showTacticalToast('🔄 Wipe Progression Roadmap reset for a fresh wipe!', 'ok');
    });

    document.getElementById('syncKeycardsToWipeBtn')?.addEventListener('click', () => {
      const kc = appState.squadKeycards || DEFAULT_SQUAD_KEYCARDS;
      const prev = { ...DEFAULT_WIPE_PROGRESSION, ...(appState.wipeProgression || {}) };
      const set = new Set(Array.isArray(prev.completedStepIds) ? prev.completedStepIds : []);
      let added = 0;
      if (kc.green && !set.has('p2_green_card')) { set.add('p2_green_card'); added++; }
      if (kc.blue && !set.has('p2_blue_card')) { set.add('p2_blue_card'); added++; }
      if (kc.red && !set.has('p3_red_card')) { set.add('p3_red_card'); added++; }
      appState.wipeProgression = { ...prev, completedStepIds: Array.from(set), updatedAt: Date.now() };
      renderWipeProgression();
      syncStateToServer();
      showTacticalToast(added > 0 ? `🪪 Synced ${added} keycard milestone(s) from Squad Keycards!` : '🪪 Keycard milestones are already up to date.', 'ok');
    });

    // Market Subscriptions listeners
    document.getElementById('rpSubAddBtn')?.addEventListener('click', () => {
      const itemInp = document.getElementById('rpSubItemInput');
      const maxInp = document.getElementById('rpSubMaxPriceInput');
      const currInp = document.getElementById('rpSubCurrencyInput');
      const chatCb = document.getElementById('rpSubNotifyChatCb');
      const itemQuery = (itemInp?.value || '').trim();
      if (!itemQuery) return;
      const nextSub = {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        itemQuery: itemQuery.slice(0, 60),
        maxPrice: Math.max(0, Number(maxInp?.value || 0)),
        currencyQuery: (currInp?.value || '').trim().slice(0, 40),
        notifyTeamChat: Boolean(chatCb?.checked),
        enabled: true,
        createdAt: Date.now()
      };
      appState.marketSubscriptions = [nextSub, ...(Array.isArray(appState.marketSubscriptions) ? appState.marketSubscriptions : [])].slice(0, 30);
      if (itemInp) itemInp.value = '';
      if (maxInp) maxInp.value = '';
      renderMarketSubscriptions();
      syncStateToServer();
      showTacticalToast(`🔔 Market alert active for "${nextSub.itemQuery}"!`, 'ok');
    });

    document.getElementById('rpMarketSubsList')?.addEventListener('change', (e) => {
      const cb = e.target.closest('.rp-sub-toggle-cb');
      if (!cb) return;
      const sid = cb.getAttribute('data-sub-id');
      appState.marketSubscriptions = (appState.marketSubscriptions || []).map((s) =>
        String(s.id) === String(sid) ? { ...s, enabled: cb.checked } : s
      );
      renderMarketSubscriptions();
      syncStateToServer();
    });

    document.getElementById('rpMarketSubsList')?.addEventListener('click', (e) => {
      const del = e.target.closest('.rp-sub-del-btn');
      if (!del) return;
      const sid = del.getAttribute('data-sub-id');
      appState.marketSubscriptions = (appState.marketSubscriptions || []).filter((s) => String(s.id) !== String(sid));
      renderMarketSubscriptions();
      syncStateToServer();
    });

    document.getElementById('rpMarketAlertsList')?.addEventListener('click', (e) => {
      if (e.target.closest('#rpClearMarketAlertsBtn')) {
        appState.marketAlerts = [];
        renderMarketSubscriptions();
        syncStateToServer();
        return;
      }
      const row = e.target.closest('.rp-market-alert-row');
      if (!row) return;
      const wx = Number(row.getAttribute('data-wx'));
      const wy = Number(row.getAttribute('data-wy'));
      if (Number.isFinite(wx) && Number.isFinite(wy) && typeof bfFocusWorldCoords === 'function') {
        bfFocusWorldCoords(wx, wy, 2.4);
      }
    });

    // BattleMetrics Rival Watchlist listeners
    document.getElementById('bmServerSearchBtn')?.addEventListener('click', async () => {
      const inp = document.getElementById('bmServerSearchInput');
      const resBox = document.getElementById('bmServerSearchResults');
      const q = (inp?.value || '').trim();
      if (!q) return;
      if (/^\d{4,20}$/.test(q)) {
        appState.battlemetrics = { ...(appState.battlemetrics || { watchlist: [] }), serverId: q, serverName: `Server #${q}` };
        syncStateToServer();
        renderBmWatchlist();
        refreshBmOnlinePlayers();
        return;
      }
      if (resBox) {
        resBox.style.display = 'flex';
        resBox.innerHTML = '<div style="font-size:11px; color:var(--text-secondary);">⏳ Searching BattleMetrics...</div>';
      }
      try {
        const resp = await fetch(`/api/battlemetrics/search?q=${encodeURIComponent(q)}`);
        const data = await resp.json().catch(() => ({}));
        const rows = Array.isArray(data.data) ? data.data : [];
        if (resBox) {
          resBox.innerHTML = rows.length
            ? rows
                .slice(0, 8)
                .map((sv) => {
                  const a = sv.attributes || {};
                  return `<button type="button" class="btn btn-sm bm-pick-server-btn" data-sid="${escapeHtml(sv.id)}" data-sname="${escapeHtml(a.name || '')}" style="justify-content:space-between; text-align:left; font-size:11px;">
                    <span>${escapeHtml(a.name || sv.id)}</span>
                    <span style="font-family:var(--font-mono); color:#86efac;">${escapeHtml(a.players ?? '?')}/${escapeHtml(a.maxPlayers ?? '?')}</span>
                  </button>`;
                })
                .join('')
            : '<div style="font-size:11px; color:var(--text-muted);">No matching Rust servers found.</div>';
        }
      } catch (err) {
        if (resBox) resBox.innerHTML = `<div style="font-size:11px; color:#fca5a5;">⚠️ ${escapeHtml(err.message)}</div>`;
      }
    });

    document.getElementById('bmServerSearchResults')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.bm-pick-server-btn');
      if (!btn) return;
      const sid = btn.getAttribute('data-sid');
      const sname = btn.getAttribute('data-sname') || `Server #${sid}`;
      appState.battlemetrics = { ...(appState.battlemetrics || { watchlist: [] }), serverId: sid, serverName: sname };
      const resBox = document.getElementById('bmServerSearchResults');
      if (resBox) resBox.style.display = 'none';
      syncStateToServer();
      renderBmWatchlist();
      refreshBmOnlinePlayers();
    });

    document.getElementById('bmRefreshWatchlistBtn')?.addEventListener('click', () => refreshBmOnlinePlayers(false));

    document.getElementById('bmAutoPollCb')?.addEventListener('change', (e) => {
      const bm = appState.battlemetrics || { serverId: '', serverName: '', watchlist: [] };
      appState.battlemetrics = { ...bm, autoPoll: Boolean(e.target.checked) };
      syncStateToServer();
      showTacticalToast(e.target.checked ? '👁️ 24/7 BattleMetrics 60s auto-tracker enabled!' : '⏸️ 24/7 BattleMetrics auto-tracker paused.', 'ok');
    });

    const addRivalName = (rawName) => {
      const name = String(rawName || '').trim().slice(0, 48);
      if (!name) return;
      const bm = appState.battlemetrics || { serverId: '', serverName: '', watchlist: [] };
      const list = Array.isArray(bm.watchlist) ? [...bm.watchlist] : [];
      if (!list.some((x) => String(typeof x === 'string' ? x : x?.name || '').toLowerCase() === name.toLowerCase())) {
        list.unshift(name);
      }
      appState.battlemetrics = { ...bm, watchlist: list.slice(0, 40) };
      renderBmWatchlist();
      syncStateToServer();
    };

    document.getElementById('bmAddRivalBtn')?.addEventListener('click', () => {
      const inp = document.getElementById('bmAddRivalInput');
      if (!inp || !inp.value.trim()) return;
      addRivalName(inp.value);
      inp.value = '';
    });

    document.getElementById('bmAddRivalInput')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        document.getElementById('bmAddRivalBtn')?.click();
      }
    });

    document.getElementById('bmWatchlistRows')?.addEventListener('click', (e) => {
      const del = e.target.closest('.bm-rival-del-btn');
      if (!del) return;
      const target = String(del.getAttribute('data-name') || '').toLowerCase();
      const bm = appState.battlemetrics || { serverId: '', serverName: '', watchlist: [] };
      appState.battlemetrics = {
        ...bm,
        watchlist: (bm.watchlist || []).filter((x) => String(typeof x === 'string' ? x : x?.name || '').toLowerCase() !== target)
      };
      renderBmWatchlist();
      syncStateToServer();
    });

    document.getElementById('bmOnlinePlayersList')?.addEventListener('click', (e) => {
      const chip = e.target.closest('.bm-online-player-chip');
      if (!chip) return;
      addRivalName(chip.getAttribute('data-name') || '');
      showTacticalToast(`👁️ Added ${chip.getAttribute('data-name')} to Rival Watchlist!`, 'ok');
    });

    cleanupCallbacks.push(() => stopLiveWindowWatch(''));
  }

  // =========================================================================
  // MASTER RENDER & INITIALIZATION
  // =========================================================================
  function renderAll() {
    const badge = document.getElementById('squadNameBadge');
    if (badge) badge.textContent = appState.squadName || 'RUST SQUAD ALPHA';
    syncDiscordAlertBadge();

    renderRaidTargets();
    renderSelectedTargetInspector();
    renderRaidPlanner();
    renderRaidStashReadiness();
    renderMonumentAtlas();
    renderTimersTick();
    renderSavedClonesAndTeas();
    solveBestCrossbreed();
    renderRecyclerCalculator();
    renderDieselCalculator();
    renderDecayCalculator();
    renderConveyorModule();
    syncRustPlusShopUiFromState();
    renderShopLiveMap();
    renderRustPlusHeaderAndWidgets();
    renderMarketSubscriptions();
    renderAiWatcherPanel();
    renderWipeProgression();
    renderBmWatchlist();
    if (bfMapData) renderBaseFinderMap();
  }

  window.addEventListener('DOMContentLoaded', () => {
    const safeRun = (fn) => {
      try {
        fn();
      } catch (err) {
        console.error('[Init Error]', fn.name, err);
      }
    };
    safeRun(initNavigation);
    safeRun(initQuickJumpPalette);
    safeRun(initRaidModule);
    safeRun(initRaidStashModule);
    safeRun(initMonumentsModule);
    safeRun(initTimerModule);
    safeRun(initGeneticsModule);
    safeRun(initRecyclerDieselDecayModule);
    safeRun(initRustPlusModule);
    safeRun(initBaseFinderModule);
    safeRun(initAiAndWipeModule);
    safeRun(renderAll);
    safeRun(initSquadSSE);
  });
})();
