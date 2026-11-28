const {
  app,
  BrowserWindow,
  Tray,
  Menu,
  globalShortcut,
  ipcMain,
  desktopCapturer,
  screen,
  nativeImage,
  shell
} = require('electron');
const path = require('path');
const fs = require('fs');
const http = require('http');
const https = require('https');
const crypto = require('crypto');
const { execFile } = require('child_process');

const IS_SMOKE_TEST = process.argv.includes('--smoke-test');
const IS_AUTO_RUST = process.argv.includes('--auto-rust');
const DEFAULT_SERVER_URL = (process.env.RUST_COMPANION_URL || 'http://82.67.58.99:2456').replace(/\/+$/, '');
const ALLOWED_MODELS = new Set(['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-4-argon']);

// Unique Windows AppUserModelId so Windows never groups or reuses another Electron app's taskbar icon
if (process.platform === 'win32') {
  app.setAppUserModelId('com.rusttactical.companion.desktop');
}

// Prevent multiple instances during normal use
if (!IS_SMOKE_TEST) {
  const gotLock = app.requestSingleInstanceLock();
  if (!gotLock) {
    app.quit();
    process.exit(0);
  }
}

let mainWin = null;
let overlayWin = null;
let tray = null;
let isQuitting = false;

let config = {
  serverUrl: DEFAULT_SERVER_URL,
  squadPin: process.env.SQUAD_PIN || '',
  model: ALLOWED_MODELS.has(process.env.RUST_AI_MODEL) ? process.env.RUST_AI_MODEL : 'gemini-3.8-flash',
  intervalSec: 12,
  overlayBounds: null,
  opacity: 0.92,
  autoCloseWithRust: true
};

let geminiKey = '';
let keySource = 'NONE';
let keyHint = '';

let clickThrough = false;
let isWatching = false;
let watchTimer = null;
let rustLifecycleTimer = null;
let sawRustRunning = IS_AUTO_RUST;
let rustMissingTicks = 0;
let scanBusy = false;
let lastFrameHash = '';
let lastStatus = 'F9 Hide • Alt+L Lock • Alt+G Scan';

function getConfigPath() {
  return path.join(app.getPath('userData'), 'desktop-config.json');
}

function loadConfig() {
  try {
    const p = getConfigPath();
    if (fs.existsSync(p)) {
      const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        if (typeof parsed.serverUrl === 'string' && /^https?:\/\//i.test(parsed.serverUrl.trim())) {
          config.serverUrl = parsed.serverUrl.trim().replace(/\/+$/, '');
        }
        if (typeof parsed.squadPin === 'string') config.squadPin = parsed.squadPin;
        if (ALLOWED_MODELS.has(parsed.model)) config.model = parsed.model;
        if (Number.isFinite(Number(parsed.intervalSec))) {
          config.intervalSec = Math.min(60, Math.max(6, Math.round(Number(parsed.intervalSec))));
        }
        if (parsed.overlayBounds && typeof parsed.overlayBounds === 'object') {
          config.overlayBounds = parsed.overlayBounds;
        }
        if (Number.isFinite(Number(parsed.opacity))) {
          config.opacity = Math.min(1.0, Math.max(0.55, Number(parsed.opacity)));
        }
        if (typeof parsed.autoCloseWithRust === 'boolean') {
          config.autoCloseWithRust = parsed.autoCloseWithRust;
        }
      }
    }
  } catch (_) {}
  if (process.env.RUST_COMPANION_URL && /^https?:\/\//i.test(process.env.RUST_COMPANION_URL)) {
    config.serverUrl = process.env.RUST_COMPANION_URL.trim().replace(/\/+$/, '');
  }
}

function saveConfig() {
  try {
    const p = getConfigPath();
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(config, null, 2), 'utf8');
  } catch (_) {}
}

// Auto-load Gemini API key strictly in memory (never written, echoed, or sent to renderer)
function resolveLocalGeminiKey() {
  const envKey = String(process.env.GEMINI_API_KEY || '').trim();
  if (envKey.length >= 10) {
    geminiKey = envKey;
    keySource = 'ENV';
    keyHint = `...${envKey.slice(-4)}`;
    return;
  }
  const appData = process.env.APPDATA || app.getPath('appData');
  const poe2StatePath = path.join(appData, 'exileforge-poe2-companion', 'exileforge-state.json');
  try {
    if (fs.existsSync(poe2StatePath)) {
      const parsed = JSON.parse(fs.readFileSync(poe2StatePath, 'utf8'));
      const k = String(parsed?.settings?.geminiApiKey || '').trim();
      if (k.length >= 10) {
        geminiKey = k;
        keySource = 'POE2 AUTO';
        keyHint = `...${k.slice(-4)}`;
        return;
      }
    }
  } catch (_) {}
  geminiKey = '';
  keySource = 'NONE';
  keyHint = '';
}

function getPublicStatus() {
  return {
    serverUrl: config.serverUrl,
    clickThrough,
    watching: isWatching,
    model: config.model,
    intervalSec: config.intervalSec,
    opacity: config.opacity,
    hasKey: Boolean(geminiKey),
    keySource,
    keyHint,
    lastStatus
  };
}

function broadcastDesktopStatus() {
  const st = getPublicStatus();
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.webContents.send('overlay:status', st);
  }
  if (mainWin && !mainWin.isDestroyed()) {
    mainWin.webContents.send('overlay:status', st);
  }
  rebuildTrayMenu();
}

function getAppIconPath() {
  const ico = path.join(__dirname, 'assets', 'icon.ico');
  const png = path.join(__dirname, 'assets', 'icon.png');
  if (process.platform === 'win32' && fs.existsSync(ico)) return ico;
  return fs.existsSync(png) ? png : ico;
}

function createAppIcon() {
  const p = getAppIconPath();
  return fs.existsSync(p) ? nativeImage.createFromPath(p) : nativeImage.createEmpty();
}

function createTrayIcon() {
  const trayPng = path.join(__dirname, 'assets', 'tray.png');
  const fallback = getAppIconPath();
  const target = fs.existsSync(trayPng) ? trayPng : fallback;
  return fs.existsSync(target) ? nativeImage.createFromPath(target) : nativeImage.createEmpty();
}

function requestJson(urlStr, method = 'GET', bodyObj = null, headers = {}, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const mod = parsed.protocol === 'https:' ? https : http;
    const payload = bodyObj ? JSON.stringify(bodyObj) : null;
    const reqHeaders = { ...headers };
    if (payload) {
      reqHeaders['Content-Type'] = 'application/json';
      reqHeaders['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = mod.request(
      parsed,
      { method, headers: reqHeaders, timeout: timeoutMs },
      (res) => {
        const chunks = [];
        let total = 0;
        res.on('data', (c) => {
          total += c.length;
          if (total <= 3 * 1024 * 1024) chunks.push(c);
        });
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          if (res.statusCode < 200 || res.statusCode >= 300) {
            let msg = `HTTP ${res.statusCode}`;
            try {
              const j = JSON.parse(raw);
              if (j?.error?.message) msg = j.error.message;
              else if (typeof j?.error === 'string') msg = j.error;
            } catch (_) {}
            return reject(new Error(msg));
          }
          try {
            resolve(raw ? JSON.parse(raw) : {});
          } catch (e) {
            reject(new Error(`Invalid JSON response: ${e.message}`));
          }
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Request timed out')));
    req.on('error', (err) => reject(err));
    if (payload) req.write(payload);
    req.end();
  });
}

async function buildLiveContextFromServer() {
  try {
    const resp = await requestJson(`${config.serverUrl}/api/state`, 'GET', null, {}, 5000);
    const st = resp?.state || {};
    const tel = st.rustPlusTelemetry || {};
    const info = tel.serverInfo || null;
    const tm = tel.time || null;
    const doneIds = Array.isArray(st.wipeProgression?.completedStepIds) ? st.wipeProgression.completedStepIds : [];
    const events = Array.isArray(tel.liveEvents) ? tel.liveEvents : [];
    const lines = [];
    if (info?.name) lines.push(`Server: ${info.name} (${info.players ?? '?'}/${info.maxPlayers ?? '?'} players).`);
    if (tm?.formatted) lines.push(`In-Game Clock: ${tm.isDay ? 'Day' : 'Night'} ${tm.formatted} (${tm.nextPhase} in ${tm.minutesUntilChange}m).`);
    if (events.length) lines.push(`World Events: ${events.slice(0, 4).map((e) => `${e.label}[${e.grid}]`).join(', ')}.`);
    lines.push(`Wipe Progress: ${doneIds.length}/20 milestones completed (${st.wipeProgression?.wipeGoal || 'solo_duo_snowball'}).`);
    return lines.join('\n');
  } catch (_) {
    return 'Server: Live Rust Companion desktop overlay active.';
  }
}

async function captureRustFrameJpeg() {
  const sources = await desktopCapturer.getSources({
    types: ['window', 'screen'],
    thumbnailSize: { width: 1280, height: 720 }
  });
  const rustWin = sources.find(
    (s) =>
      s.id.startsWith('window:') &&
      /\brust\b/i.test(s.name) &&
      !/rust tactical|companion|overlay/i.test(s.name) &&
      !s.thumbnail.isEmpty()
  );
  const chosen =
    rustWin ||
    sources.find((s) => s.id.startsWith('screen:') && !s.thumbnail.isEmpty()) ||
    sources.find((s) => !s.thumbnail.isEmpty());
  if (!chosen) throw new Error('No screen or Rust window available to capture.');
  const jpegBuf = chosen.thumbnail.toJPEG(74);
  const hash = crypto.createHash('sha1').update(jpegBuf).digest('hex');
  return {
    base64: jpegBuf.toString('base64'),
    hash,
    targetName: rustWin ? 'Rust Window' : 'Primary Screen'
  };
}

function parseGeminiAdvice(rawText, durationMs) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  let obj = null;
  try {
    obj = JSON.parse(cleaned);
  } catch (_) {
    const m = /\{[\s\S]*\}/.exec(cleaned);
    if (m) {
      try { obj = JSON.parse(m[0]); } catch (_) {}
    }
  }
  const allowedThreat = new Set(['safe', 'caution', 'danger', 'opportunity']);
  const threatRaw = String(obj?.threatLevel || 'safe').toLowerCase();
  return {
    screenType: String(obj?.screenType || 'gameplay').slice(0, 32),
    threatLevel: allowedThreat.has(threatRaw) ? threatRaw : 'safe',
    headline: String(obj?.headline || cleaned.split('\n')[0] || 'Tactical Update').slice(0, 90),
    action: String(obj?.action || cleaned.slice(0, 220)).slice(0, 260),
    bullets: Array.isArray(obj?.bullets) ? obj.bullets.map((b) => String(b || '').slice(0, 140)).filter(Boolean).slice(0, 4) : [],
    nextProgressionStep: String(obj?.nextProgressionStep || '').slice(0, 140),
    callout: String(obj?.callout || '').slice(0, 160),
    model: config.model,
    source: 'electron-overlay',
    durationMs
  };
}

async function runAiScreenScan(force = true) {
  if (scanBusy) return { ok: false, skipped: true };
  if (!geminiKey) {
    lastStatus = 'No Gemini key (POE2/ENV)';
    broadcastDesktopStatus();
    return { ok: false, error: 'No local Gemini API key found.' };
  }
  scanBusy = true;
  const started = Date.now();
  try {
    const cap = await captureRustFrameJpeg();
    if (!force && cap.hash === lastFrameHash) {
      lastStatus = 'Live Watch: unchanged (0 tok)';
      broadcastDesktopStatus();
      return { ok: true, skipped: true };
    }
    lastFrameHash = cap.hash;
    lastStatus = `Scanning ${cap.targetName}...`;
    broadcastDesktopStatus();

    const ctx = await buildLiveContextFromServer();
    const sysInst = [
      'You are an elite 10,000-hour Rust (Facepunch) live tactical coach.',
      'Analyze the screenshot + live telemetry context and give immediate high-impact Rust advice.',
      'Return ONLY raw valid JSON (no markdown fences):',
      '{"screenType":"gameplay|inventory|loot|map|base|crafting|raid|menu","threatLevel":"safe|caution|danger|opportunity","headline":"<=60 chars","action":"1 crisp actionable sentence","bullets":["tip 1","tip 2","tip 3"],"nextProgressionStep":"concrete next wipe objective","callout":"1-line duo callout"}'
    ].join(' ');

    const aiResp = await requestJson(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
      'POST',
      {
        model: config.model,
        system_instruction: sysInst,
        store: false,
        generation_config: { thinking_level: config.model === 'gemini-4-argon' ? 'medium' : 'low' },
        input: [
          {
            type: 'user_input',
            content: [
              { type: 'text', text: `Live Context:\n${ctx}\nAnalyze this live Rust screen and give the highest-impact move right now.` },
              { type: 'image', data: cap.base64, mime_type: 'image/jpeg' }
            ]
          }
        ]
      },
      {
        'x-goog-api-key': geminiKey,
        'Api-Revision': '2026-05-20'
      },
      26000
    );

    let rawText = '';
    if (typeof aiResp.output_text === 'string' && aiResp.output_text.trim()) {
      rawText = aiResp.output_text.trim();
    } else if (Array.isArray(aiResp.steps)) {
      const parts = [];
      for (const st of aiResp.steps) {
        if (st?.type === 'model_output' && Array.isArray(st.content)) {
          for (const item of st.content) {
            if (item?.type === 'text' && typeof item.text === 'string') parts.push(item.text);
          }
        }
      }
      rawText = parts.join('\n').trim();
    } else if (Array.isArray(aiResp.outputs)) {
      rawText = aiResp.outputs.filter((o) => o?.type === 'text').map((o) => o.text).join('\n').trim();
    }

    const advice = parseGeminiAdvice(rawText, Date.now() - started);
    const pushHeaders = config.squadPin ? { 'X-Squad-Pin': config.squadPin } : {};
    await requestJson(`${config.serverUrl}/api/ai/push-advice`, 'POST', advice, pushHeaders, 8000);

    lastStatus = `Scanned (${advice.durationMs}ms)`;
    broadcastDesktopStatus();
    return { ok: true, advice };
  } catch (err) {
    lastStatus = `Scan err: ${String(err.message || err).slice(0, 28)}`;
    broadcastDesktopStatus();
    return { ok: false, error: err.message };
  } finally {
    scanBusy = false;
  }
}

function toggleLiveWatch() {
  isWatching = !isWatching;
  if (watchTimer) {
    clearInterval(watchTimer);
    watchTimer = null;
  }
  if (isWatching) {
    lastStatus = `Watching every ${config.intervalSec}s`;
    broadcastDesktopStatus();
    runAiScreenScan(true);
    watchTimer = setInterval(() => {
      if (!scanBusy) runAiScreenScan(false);
    }, config.intervalSec * 1000);
  } else {
    lastStatus = 'Live Watch OFF';
    broadcastDesktopStatus();
  }
}

function setClickThrough(nextVal) {
  clickThrough = Boolean(nextVal);
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.setIgnoreMouseEvents(clickThrough, { forward: true });
  }
  lastStatus = clickThrough ? 'Click-Through LOCKED (Alt+L)' : 'Drag Mode UNLOCKED';
  broadcastDesktopStatus();
}

function toggleOverlayVisible() {
  if (!overlayWin || overlayWin.isDestroyed()) {
    createOverlayWindow();
    return;
  }
  if (overlayWin.isVisible()) {
    overlayWin.hide();
  } else {
    overlayWin.showInactive();
    overlayWin.setAlwaysOnTop(true, 'screen-saver');
  }
}

function showDashboardWindow() {
  if (!mainWin || mainWin.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWin.isMinimized()) mainWin.restore();
  mainWin.show();
  mainWin.focus();
}

function attachAutoRetry(win, url) {
  let retryTimer = null;
  win.webContents.on('did-fail-load', (_evt, errorCode) => {
    if (errorCode === -3 || win.isDestroyed() || isQuitting) return;
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      if (!win.isDestroyed() && !isQuitting) {
        win.loadURL(url).catch(() => {});
      }
    }, 3000);
  });
  win.on('closed', () => {
    if (retryTimer) clearTimeout(retryTimer);
    retryTimer = null;
  });
}

function setOverlayOpacity(nextVal) {
  const op = Math.min(1.0, Math.max(0.55, Number(nextVal) || 0.92));
  config.opacity = Number(op.toFixed(2));
  if (overlayWin && !overlayWin.isDestroyed()) {
    overlayWin.setOpacity(config.opacity);
  }
  saveConfig();
  broadcastDesktopStatus();
}

function snapOverlayToCorner(corner = 'tr') {
  if (!overlayWin || overlayWin.isDestroyed()) return;
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  const cur = overlayWin.getBounds();
  const w = Math.max(310, cur.width || 384);
  const h = Math.max(220, cur.height || 560);
  const margin = 18;
  let x = wa.x + wa.width - w - margin;
  let y = wa.y + margin;
  if (corner === 'tl') {
    x = wa.x + margin;
    y = wa.y + margin;
  } else if (corner === 'bl') {
    x = wa.x + margin;
    y = wa.y + wa.height - h - margin;
  } else if (corner === 'br') {
    x = wa.x + wa.width - w - margin;
    y = wa.y + wa.height - h - margin;
  }
  overlayWin.setBounds({ x: Math.round(x), y: Math.round(y), width: w, height: h });
  config.overlayBounds = overlayWin.getBounds();
  saveConfig();
  lastStatus = `Snapped ${String(corner).toUpperCase()}`;
  broadcastDesktopStatus();
}

function createMainWindow() {
  mainWin = new BrowserWindow({
    width: 1420,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'Rust Tactical Companion',
    backgroundColor: '#0b0e14',
    icon: getAppIconPath(),
    autoHideMenuBar: true,
    show: !IS_SMOKE_TEST && !IS_AUTO_RUST,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  // Intercept /overlay.html popups -> focus our native transparent Electron overlay instead!
  mainWin.webContents.setWindowOpenHandler(({ url }) => {
    if (url.includes('/overlay.html')) {
      if (overlayWin && !overlayWin.isDestroyed()) {
        overlayWin.showInactive();
        overlayWin.setAlwaysOnTop(true, 'screen-saver');
      } else {
        createOverlayWindow();
      }
      return { action: 'deny' };
    }
    if (/^https?:\/\//i.test(url) && !url.startsWith(config.serverUrl)) {
      shell.openExternal(url).catch(() => {});
      return { action: 'deny' };
    }
    return { action: 'allow' };
  });

  mainWin.on('close', (e) => {
    if (!isQuitting && !IS_SMOKE_TEST) {
      e.preventDefault();
      mainWin.hide();
    }
  });

  const mainUrl = `${config.serverUrl}/`;
  attachAutoRetry(mainWin, mainUrl);
  mainWin.loadURL(mainUrl).catch(() => {});
}

function createOverlayWindow() {
  const display = screen.getPrimaryDisplay();
  const wa = display.workArea;
  const defWidth = 384;
  const defHeight = 560;
  const bounds = config.overlayBounds || {
    x: wa.x + wa.width - defWidth - 18,
    y: wa.y + 18,
    width: defWidth,
    height: defHeight
  };

  overlayWin = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width || defWidth,
    height: bounds.height || defHeight,
    minWidth: 310,
    minHeight: 220,
    title: 'Rust Tactical Overlay',
    icon: getAppIconPath(),
    transparent: true,
    backgroundColor: '#00000000',
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  overlayWin.setOpacity(config.opacity);
  overlayWin.setAlwaysOnTop(true, 'screen-saver');
  overlayWin.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  overlayWin.setIgnoreMouseEvents(clickThrough, { forward: true });
  if (!IS_SMOKE_TEST) {
    overlayWin.showInactive();
  }

  const saveOverlayPos = () => {
    if (!overlayWin || overlayWin.isDestroyed()) return;
    config.overlayBounds = overlayWin.getBounds();
    saveConfig();
  };
  overlayWin.on('moved', saveOverlayPos);
  overlayWin.on('resized', saveOverlayPos);

  overlayWin.webContents.on('did-finish-load', () => {
    broadcastDesktopStatus();
  });

  const overlayUrl = `${config.serverUrl}/overlay.html?desktop=1`;
  attachAutoRetry(overlayWin, overlayUrl);
  overlayWin.loadURL(overlayUrl).catch(() => {});
}

function rebuildTrayMenu() {
  if (!tray) return;
  const modelItems = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-4-argon'].map((m) => ({
    label: m,
    type: 'radio',
    checked: config.model === m,
    click: () => {
      config.model = m;
      saveConfig();
      broadcastDesktopStatus();
    }
  }));

  const snapItems = [
    { label: 'Top-Right', corner: 'tr' },
    { label: 'Top-Left', corner: 'tl' },
    { label: 'Bottom-Right', corner: 'br' },
    { label: 'Bottom-Left', corner: 'bl' }
  ].map((s) => ({
    label: s.label,
    click: () => snapOverlayToCorner(s.corner)
  }));

  const opacityItems = [1.0, 0.9, 0.8, 0.7, 0.6].map((val) => ({
    label: `${Math.round(val * 100)}%`,
    type: 'radio',
    checked: Math.abs((config.opacity || 0.92) - val) < 0.06,
    click: () => setOverlayOpacity(val)
  }));

  const menu = Menu.buildFromTemplate([
    { label: `Rust Tactical Companion (${keySource})`, enabled: false },
    { type: 'separator' },
    { label: '📊 Open Main Dashboard (Alt+D)', click: showDashboardWindow },
    { label: '🖥️ Show / Hide Overlay (F9)', click: toggleOverlayVisible },
    {
      label: clickThrough ? '🔓 Unlock Overlay Drag (Alt+L)' : '🔒 Lock Click-Through (Alt+L)',
      click: () => setClickThrough(!clickThrough)
    },
    { label: '📐 Snap Overlay Corner', submenu: snapItems },
    { label: '🌫️ Overlay Opacity', submenu: opacityItems },
    { type: 'separator' },
    { label: '📸 Scan Rust Screen Now (Alt+G)', click: () => runAiScreenScan(true) },
    {
      label: isWatching ? '⏹️ Stop Live AI Watch (Alt+W)' : '👁️ Start Live AI Watch (Alt+W)',
      click: toggleLiveWatch
    },
    { label: '🧠 AI Model', submenu: modelItems },
    {
      label: '🎮 Auto-Close When Rust Exits',
      type: 'checkbox',
      checked: Boolean(config.autoCloseWithRust),
      click: (item) => {
        config.autoCloseWithRust = Boolean(item.checked);
        saveConfig();
        rebuildTrayMenu();
      }
    },
    { type: 'separator' },
    {
      label: '🔄 Reload UI from Pterodactyl',
      click: () => {
        if (mainWin && !mainWin.isDestroyed()) mainWin.reload();
        if (overlayWin && !overlayWin.isDestroyed()) overlayWin.reload();
      }
    },
    {
      label: '❌ Quit Companion',
      click: () => {
        isQuitting = true;
        app.quit();
      }
    }
  ]);
  tray.setContextMenu(menu);
}

function registerHotkeys() {
  globalShortcut.register('F9', toggleOverlayVisible);
  globalShortcut.register('Alt+L', () => setClickThrough(!clickThrough));
  globalShortcut.register('Alt+G', () => runAiScreenScan(true));
  globalShortcut.register('Alt+W', toggleLiveWatch);
  globalShortcut.register('Alt+D', showDashboardWindow);
}

function wireIpc() {
  ipcMain.handle('overlay:get-status', () => getPublicStatus());
  ipcMain.handle('overlay:scan-now', () => runAiScreenScan(true));
  ipcMain.handle('overlay:toggle-watch', () => {
    toggleLiveWatch();
    return getPublicStatus();
  });
  ipcMain.handle('overlay:toggle-click-through', () => {
    setClickThrough(!clickThrough);
    return getPublicStatus();
  });
  ipcMain.handle('overlay:toggle-visible', () => {
    toggleOverlayVisible();
    return getPublicStatus();
  });
  ipcMain.handle('overlay:open-dashboard', () => {
    showDashboardWindow();
    return { ok: true };
  });
  ipcMain.handle('overlay:set-model', (_evt, model) => {
    if (ALLOWED_MODELS.has(model)) {
      config.model = model;
      saveConfig();
      broadcastDesktopStatus();
    }
    return getPublicStatus();
  });
  ipcMain.handle('overlay:snap-corner', (_evt, corner) => {
    snapOverlayToCorner(corner);
    return getPublicStatus();
  });
  ipcMain.handle('overlay:set-opacity', (_evt, opacity) => {
    setOverlayOpacity(opacity);
    return getPublicStatus();
  });
}

function checkRustRunning() {
  return new Promise((resolve) => {
    if (process.platform !== 'win32') return resolve(false);
    execFile(
      'tasklist',
      ['/FI', 'IMAGENAME eq RustClient.exe', '/NH'],
      { windowsHide: true, timeout: 3000 },
      (err, stdout) => {
        if (err) return resolve(false);
        resolve(/RustClient\.exe/i.test(String(stdout || '')));
      }
    );
  });
}

function startRustExitWatcher() {
  if (process.platform !== 'win32' || IS_SMOKE_TEST) return;
  if (rustLifecycleTimer) clearInterval(rustLifecycleTimer);
  const poll = async () => {
    const running = await checkRustRunning();
    if (running) {
      sawRustRunning = true;
      rustMissingTicks = 0;
      return;
    }
    if (sawRustRunning && config.autoCloseWithRust) {
      rustMissingTicks += 1;
      if (rustMissingTicks >= 2) {
        isQuitting = true;
        app.quit();
      }
    }
  };
  rustLifecycleTimer = setInterval(poll, 3000);
  poll();
}

app.on('second-instance', () => {
  showDashboardWindow();
});

app.whenReady().then(() => {
  loadConfig();
  resolveLocalGeminiKey();
  wireIpc();
  createMainWindow();
  createOverlayWindow();

  if (IS_SMOKE_TEST) {
    setTimeout(() => {
      console.log(
        JSON.stringify({
          smokeTest: 'PASS',
          serverUrl: config.serverUrl,
          hasGeminiKey: Boolean(geminiKey),
          keySource,
          model: config.model,
          opacity: config.opacity,
          autoCloseWithRust: Boolean(config.autoCloseWithRust),
          mainWindowCreated: Boolean(mainWin && !mainWin.isDestroyed()),
          overlayWindowCreated: Boolean(overlayWin && !overlayWin.isDestroyed()),
          overlayTransparent: true,
          appIconLoaded: !createAppIcon().isEmpty(),
          trayIconLoaded: !createTrayIcon().isEmpty()
        })
      );
      isQuitting = true;
      app.quit();
    }, 1200);
    return;
  }

  tray = new Tray(createTrayIcon());
  tray.setToolTip('Rust Tactical Companion — Click to open Dashboard');
  tray.on('click', showDashboardWindow);
  rebuildTrayMenu();
  registerHotkeys();
  startRustExitWatcher();
});

app.on('will-quit', () => {
  if (watchTimer) clearInterval(watchTimer);
  if (rustLifecycleTimer) clearInterval(rustLifecycleTimer);
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (isQuitting || IS_SMOKE_TEST) {
    app.quit();
  }
});
