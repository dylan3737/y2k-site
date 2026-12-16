// The reaper on the desktop: one transparent, always-on-top window over a
// display's work area. Clicks pass through it except where the reaper and his
// effects are; the page decides that from the cursor position sent from here.
import {
  app, BrowserWindow, Tray, Menu, ipcMain, screen, powerMonitor, Notification,
  globalShortcut, nativeImage, desktopCapturer, shell, safeStorage, clipboard, systemPreferences, dialog
} from 'electron';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createOracle, looksSecret, SYSTEM, SMALL_MODEL_NOTE, TOOL_DEFS, FREE_TOOLS_EXCLUDE, compactTool } from './oracle.js';
import { createFreeMind, serverPath } from './freemind.js';
import * as reach from './reach.js';
import { spotify } from './spotify.js';
import * as selfwork from './selfwork.js';
import * as project from './project.js';
import { createOverseer } from './overseer.js';
import * as sessions from './sessions.js';
import * as windows from './windows.js';
import * as projectwork from './projectwork.js';
import { createGithub } from './github.js';
import { listModels } from './ollama.js';
import * as crypt from './crypt.js';
import { doorsOf, SIDES, OPPOSITE } from './screens.js';

const here = path.dirname(fileURLToPath(import.meta.url));
// Tests run him with a data folder of their own, so they never touch the
// user's save (or wait on the copy of him already running).
if (process.env.REAPER_USER_DATA) app.setPath('userData', process.env.REAPER_USER_DATA);
const asset = (name) => path.join(here, 'assets', name);

const COME_KEY = 'CommandOrControl+Alt+R';
const SPEAK_KEY = 'CommandOrControl+Alt+Space';
const AWAY_AFTER = 180; // seconds without input before he falls asleep

// Transparent windows on Linux need this before the app is ready.
if (process.platform === 'linux') app.commandLine.appendSwitch('enable-transparent-visuals');
// Vortex, Burn and Melt are WebGL shaders. Where the GPU is missing or
// blocklisted, let Chromium draw WebGL in software instead of refusing.
// ("Unsafe" is about untrusted web pages; this window only loads our own.)
app.commandLine.appendSwitch('enable-unsafe-swiftshader');

// --- Saved state ---------------------------------------------------------
const state = {
  soul: 100, best: 0, wander: true, chatty: true, muted: false,
  ravens: [], hourglass: null, stats: {}, apiKey: null, memories: [], project: null, watches: [], projectOutcomes: [], greeted: null,
  // Whether the first-run guide has been seen (finished or skipped).
  guided: false,
  // Whose mind Speak borrows: 'free' (built in, on this computer), 'claude' (an
  // API key), 'ollama' (the user's own Ollama) or 'offline' (plain commands only).
  brain: 'free', localModel: null,
  // Which Claude Code model big self-work jobs use: haiku, sonnet or opus.
  bigJobModel: 'haiku',
  // Which coding agent works on him: 'local' (free, on this computer) or 'claude'.
  selfEngine: 'local',
  // The idle game: banked souls and the skeletons that dig for more.
  crypt: crypt.fresh(), minions: true,
  // Kinds of worker kept off the screen.
  hiddenKinds: [],
  // Whether he walks (and can be flung) from one monitor to the next.
  roam: true
};

// What Speak remembers about the user, kept with the rest of the state.
const MAX_MEMORIES = 50;
const memory = {
  list: () => state.memories,
  add(text) {
    if (state.memories.length >= MAX_MEMORIES) return null;
    const note = { id: 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), text };
    state.memories.push(note);
    writeState();
    rebuildMenu();
    return note;
  },
  remove(id) {
    const before = state.memories.length;
    state.memories = state.memories.filter((n) => n.id !== id);
    writeState();
    rebuildMenu();
    return state.memories.length !== before;
  }
};

const statePath = () => path.join(app.getPath('userData'), 'companion.json');

function readState() {
  try { Object.assign(state, JSON.parse(fs.readFileSync(statePath(), 'utf8'))); } catch {}
  // Before the free mind, Claude was the default whether or not there was a key.
  // Without one it was never really chosen: give those the free mind.
  if (state.brain === 'claude' && !hasKey()) state.brain = 'free';
  // The project he is working on is chosen in a conversation and does not outlast it: one
  // chosen days ago must not quietly become the target of a job.
  state.project = null;
}

// A path with the home folder shortened, for what the user is shown.
const tilde = (p) => (p.startsWith(os.homedir()) ? '~' + p.slice(os.homedir().length) : p);
// The free mind is put to sleep for a job that needs the memory, but not while it is still
// writing the reply that follows the tool call that started it ("fetch failed"). The job's own
// script puts it to sleep as well.
const unloadSoon = () => setTimeout(() => freeMind.unload(), 20000).unref();

// What the skeletons dug while the app was shut, told to the page once.
let dugWhileShut = 0;

function openCrypt() {
  state.crypt = crypt.clean(state.crypt);
  dugWhileShut = Math.floor(crypt.settle(state.crypt));
}

function takeDug() {
  const dug = dugWhileShut;
  dugWhileShut = 0;
  return dug;
}

// Count what the skeletons dug since the last look, and tell the page.
function tendCrypt(event = {}) {
  crypt.settle(state.crypt);
  // Digging alone can reach a milestone; one reached by a deed is passed in.
  const reached = [...(event.reached || []), ...crypt.reach(state.crypt)];
  writeState();
  send('crypt', { ...event, crypt: crypt.view(state.crypt), reached });
}

function writeNow() {
  try {
    fs.mkdirSync(path.dirname(statePath()), { recursive: true });
    fs.writeFileSync(statePath(), JSON.stringify(state));
  } catch {}
}

let saveTimer = null;
function writeState() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeNow, 500);
}

function dayKey() {
  const d = new Date();
  return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
}

// Only today's tally is kept.
function today() {
  const key = dayKey();
  if (!state.stats[key]) state.stats = { [key]: { activeSec: 0, focus: 0, caught: 0, reaped: 0 } };
  return state.stats[key];
}

// The API key is kept encrypted with the OS keychain where there is one.
function getKey() {
  if (!state.apiKey) return null;
  try {
    return safeStorage.decryptString(Buffer.from(state.apiKey, 'base64'));
  } catch {
    return null;
  }
}

function setKey(key) {
  const clean = String(key || '').trim();
  if (!clean) {
    state.apiKey = null;
  } else {
    if (!safeStorage.isEncryptionAvailable()) return false;
    state.apiKey = safeStorage.encryptString(clean).toString('base64');
  }
  writeState();
  return true;
}

const BRAINS = ['free', 'claude', 'ollama', 'offline'];
const getBrain = () => ({ kind: BRAINS.includes(state.brain) ? state.brain : 'free', model: state.localModel || null });

// The free mind: its model is downloaded into the app's data folder on first use.
const freeMind = createFreeMind({
  // REAPER_MODELS_DIR lets the tests point it at a model they already have.
  dir: process.env.REAPER_MODELS_DIR || path.join(app.getPath('userData'), 'models'),
  system: SYSTEM + SMALL_MODEL_NOTE,
  tools: TOOL_DEFS.filter((t) => !FREE_TOOLS_EXCLUDE.includes(t.name)).map((t) => compactTool(t)),
  // llama.cpp's llama-server, which runs the model in its own process.
  // REAPER_LLAMA_SERVER lets the tests use another one.
  server: process.env.REAPER_LLAMA_SERVER || serverPath({ packaged: app.isPackaged, resources: process.resourcesPath, here })
});
const hasKey = () => !!state.apiKey || !!process.env.ANTHROPIC_API_KEY;

// The models Ollama has, as last seen; the tray menu lists them.
let localModels = [];

// Change whose mind Speak borrows (and which local model), then report where
// things stand. Ollama is only asked when it is the one in use.
async function setBrain(patch = {}) {
  if (BRAINS.includes(patch.kind)) state.brain = patch.kind;
  if ('model' in patch) state.localModel = typeof patch.model === 'string' && patch.model ? patch.model.slice(0, 200) : null;
  writeState();
  const { kind, model } = getBrain();
  let local = null;
  if (kind === 'ollama') {
    try {
      localModels = await listModels();
      local = { running: true, models: localModels, using: model && localModels.includes(model) ? model : localModels[0] || null };
    } catch {
      local = { running: false, models: [], using: null };
    }
  }
  rebuildMenu();
  const status = { kind, model, hasKey: hasKey(), local, free: freeMind.status() };
  send('settings', { brain: kind, hasKey: status.hasKey });
  return status;
}

// --- Window ----------------------------------------------------------------
let win = null;
let tray = null;
let displayId = null;
let hidden = false;
let abilities = [];

function currentDisplay() {
  return screen.getAllDisplays().find((d) => d.id === displayId) || screen.getPrimaryDisplay();
}

function send(channel, data) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, data);
}

function fitTo(display) {
  displayId = display.id;
  if (win && !win.isDestroyed()) win.setBounds(display.workArea);
  send('doors', doors());
}

// --- Other monitors ---------------------------------------------------------------
// He lives in one window the size of one monitor. Where an edge of that monitor
// touches another, there is a door: he can walk or be flung through it, and the
// window moves to the other monitor with him. (One window across every monitor
// would not work on macOS, and breaks with mixed scaling on Windows.)
function doors() {
  if (!state.roam) return [];
  return doorsOf(currentDisplay(), screen.getAllDisplays());
}

// Through a door: the window moves to the other monitor, and the page is told
// where he comes in (the opposite side, at the same place on the desktop).
function cross({ id, side, along } = {}) {
  const from = currentDisplay();
  const to = screen.getAllDisplays().find((d) => d.id === id);
  if (!state.roam || !to || to.id === from.id || !SIDES.includes(side) || !Number.isFinite(along)) return null;
  if (!doors().some((door) => door.id === id && door.side === side)) return null;
  const upright = side === 'left' || side === 'right';
  const onDesktop = (upright ? from.workArea.y : from.workArea.x) + along;
  fitTo(to);
  const w = to.workArea;
  return {
    side: OPPOSITE[side],
    along: onDesktop - (upright ? w.y : w.x),
    width: w.width,
    height: w.height,
    doors: doors()
  };
}

function setInteractive(on) {
  if (!win || win.isDestroyed()) return;
  if (on) win.setIgnoreMouseEvents(false);
  else win.setIgnoreMouseEvents(true, { forward: true });
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  displayId = display.id;
  win = new BrowserWindow({
    ...display.workArea,
    transparent: true,
    frame: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    title: 'Reaper',
    backgroundColor: '#00000000',
    icon: asset('icon.png'),
    webPreferences: {
      preload: path.join(here, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false
    }
  });
  win.setAlwaysOnTop(true, 'floating');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  setInteractive(false);
  win.loadFile(path.join(here, 'renderer', 'index.html'));
  // Shown on first paint, or once the page has loaded if no paint is reported:
  // some Linux setups never send ready-to-show for a transparent window, and
  // he would stay hidden.
  const reveal = (why) => {
    if (!win || win.isDestroyed() || win.isVisible() || hidden) return;
    globalThis.reaperShownBy = why; // read by the launch test
    win.showInactive();
  };
  win.once('ready-to-show', () => reveal('ready-to-show'));
  win.webContents.once('did-finish-load', () => setTimeout(() => reveal('did-finish-load'), 300));
  // Links in his cards open in the browser, never in this window.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

// The cursor, in window coordinates, about 30 times a second. Forwarded mouse
// events don't work on every platform, so the page hit-tests from this.
let lastCursor = '';
function pollCursor() {
  if (!win || win.isDestroyed() || hidden) return;
  const p = screen.getCursorScreenPoint();
  const b = win.getBounds();
  const key = p.x + ',' + p.y + ',' + b.x + ',' + b.y;
  if (key === lastCursor) return;
  lastCursor = key;
  send('cursor', { x: p.x - b.x, y: p.y - b.y });
}

// Asleep while the computer is idle or locked; awake when input returns.
let away = false;
let awaySince = 0;
let awayTotal = 0;
function pollIdle() {
  const idle = powerMonitor.getSystemIdleTime();
  if (idle < 60) {
    const tally = today();
    tally.activeSec += 5;
    // Saved once a minute, not on every tick; quitting saves the rest.
    if (tally.activeSec % 60 === 0) writeState();
  }
  if (!away && idle >= AWAY_AFTER) goAway(Date.now() - idle * 1000);
  else if (away && idle < 5) {
    away = false;
    tendCrypt();
    send('away', {
      away: false, minutes: Math.round((Date.now() - awaySince) / 60000),
      dug: Math.floor(state.crypt.total - awayTotal)
    });
  }
}

function goAway(since) {
  if (away) return;
  away = true;
  awaySince = since;
  // What the crypt has ever held, so the return can say what was dug meanwhile.
  crypt.settle(state.crypt);
  awayTotal = state.crypt.total;
  send('away', { away: true });
}

// Bring him (and his window) to the display the cursor is on.
function comeHere(then) {
  const p = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(p);
  if (hidden) toggleHidden(false);
  if (display.id !== displayId) fitTo(display);
  // Give the page a moment to see its new size before it teleports him.
  setTimeout(() => send('command', then || 'come'), 120);
}

function toggleHidden(force) {
  hidden = typeof force === 'boolean' ? force : !hidden;
  if (!win || win.isDestroyed()) return;
  if (hidden) win.hide();
  else win.showInactive();
  rebuildMenu();
}

// --- Tray --------------------------------------------------------------------
function trayImage() {
  const img = nativeImage.createFromPath(asset('tray.png'));
  const big = nativeImage.createFromPath(asset('tray@2x.png'));
  if (!big.isEmpty()) img.addRepresentation({ scaleFactor: 2, buffer: big.toPNG() });
  if (process.platform === 'darwin') return img.resize({ width: 18, height: 18 });
  return img;
}

// A focus timer's time left: beside his icon in the menu bar (macOS), or in the
// icon's tooltip (Windows has no room beside it).
let hourglassTimer = null;
function updateTrayTitle(timeLeft) {
  if (!tray) return;
  if (process.platform === 'darwin') tray.setTitle(timeLeft);
  else if (process.platform === 'win32') tray.setToolTip('Reaper: ' + timeLeft + ' left');
}

function clearTrayTitle() {
  if (!tray) return;
  if (process.platform === 'darwin') tray.setTitle('');
  else if (process.platform === 'win32') tray.setToolTip('Reaper');
}

function startHourglassTimer(ends) {
  if (process.platform !== 'darwin' && process.platform !== 'win32') return;

  if (hourglassTimer) {
    clearInterval(hourglassTimer);
  }

  const now = Date.now();
  const timeLeft = ends - now;
  updateTrayTitle(formatTime(timeLeft));

  hourglassTimer = setInterval(() => {
    const now = Date.now();
    const timeLeft = ends - now;
    if (timeLeft <= 0) {
      clearInterval(hourglassTimer);
      hourglassTimer = null;
      clearTrayTitle();
    } else {
      updateTrayTitle(formatTime(timeLeft));
    }
  }, 1000);
}

function stopHourglassTimer() {
  if (process.platform !== 'darwin' && process.platform !== 'win32') return;

  if (hourglassTimer) {
    clearInterval(hourglassTimer);
    hourglassTimer = null;
  }
  clearTrayTitle();
}

function formatTime(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec < 10 ? '0' : ''}${sec}`;
}

function rebuildMenu() {
  const items = [
    { label: 'Come here', accelerator: COME_KEY, click: () => comeHere() },
    { label: 'Speak…', accelerator: SPEAK_KEY, click: () => comeHere('speak') },
    {
      label: 'Abilities',
      submenu: abilities.map((a) => ({ label: a.name, click: () => send('command', 'cast:' + a.id) }))
    },
    ...(process.platform === 'darwin' ? [{
      label: 'Screen access…',
      click: () => shell.openExternal('x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture')
    }] : []),
    { type: 'separator' },
    {
      label: 'Wander', type: 'checkbox', checked: state.wander,
      click: (item) => { state.wander = item.checked; writeState(); send('settings', { wander: state.wander }); }
    },
    {
      label: 'Talk on his own', type: 'checkbox', checked: state.chatty,
      click: (item) => { state.chatty = item.checked; writeState(); send('settings', { chatty: state.chatty }); }
    },
    {
      label: 'Sounds', type: 'checkbox', checked: !state.muted,
      click: (item) => { state.muted = !item.checked; writeState(); send('settings', { muted: state.muted }); }
    },
    {
      label: 'Roam between screens', type: 'checkbox', checked: state.roam,
      enabled: screen.getAllDisplays().length > 1,
      click: (item) => { state.roam = item.checked; writeState(); send('settings', { roam: state.roam }); send('doors', doors()); }
    },
    {
      label: 'Garden on screen', type: 'checkbox', checked: state.minions,
      click: (item) => { state.minions = item.checked; writeState(); send('settings', { minions: state.minions }); }
    },
    { label: 'Hide', type: 'checkbox', checked: hidden, click: () => toggleHidden() }
  ];
  // Linux has no login-item API in Electron.
  if (process.platform !== 'linux') {
    items.push({
      label: 'Open at login', type: 'checkbox', checked: app.getLoginItemSettings().openAtLogin,
      click: (item) => app.setLoginItemSettings({ openAtLogin: item.checked })
    });
  }
  items.push(
    {
      label: state.memories.length ? `Forget what he remembers (${state.memories.length})` : 'He remembers nothing',
      enabled: state.memories.length > 0,
      click: () => { state.memories = []; writeState(); rebuildMenu(); }
    },
    { type: 'separator' },
    { label: 'Quit', role: 'quit' }
  );
  const menu = Menu.buildFromTemplate(items);
  if (tray) tray.setContextMenu(menu);
  return menu;
}

// --- Page requests -------------------------------------------------------------
const STAT_KEYS = ['focus', 'caught', 'reaped'];

// Tool calls from Speak run in the page, which owns the abilities.
const pendingTools = new Map();
let toolSeq = 0;

// Tools that wait for the user to allow them get longer to answer.
const ASKS_FIRST = ['look_at_screen', 'read_clipboard', 'open_url', 'open_app', 'find_files', 'open_file', 'work_on_myself', 'github_act', 'project', 'project_work'];
// Tools that go out to the web get longer too.
const SLOW = ['web_search', 'read_webpage', 'spotify', 'github_read', 'github_act', 'watch', 'overview', 'project_work'];

function runTool(name, input, signal) {
  return new Promise((resolve) => {
    const id = String(++toolSeq);
    pendingTools.set(id, resolve);
    send('tool-call', { id, name, input });
    const timer = setTimeout(() => {
      if (pendingTools.delete(id)) resolve({ ok: false, error: 'No answer from the user or the reaper in time.' });
    // (A project's folder can be copied from GitHub, which takes a while.)
    }, name === 'project' ? 360000 : ASKS_FIRST.includes(name) ? 90000 : SLOW.includes(name) ? 40000 : 10000);
    // Hush or ↺: stop waiting, and withdraw any question the page is asking.
    if (signal) {
      signal.addEventListener('abort', () => {
        clearTimeout(timer);
        if (!pendingTools.delete(id)) return;
        send('tool-cancel', { id });
        resolve({ ok: false, error: 'Stopped by the user.' });
      }, { once: true });
    }
  });
}

const oracle = createOracle({ getKey, runTool, memory, getBrain, freeMind });

function wireIpc() {
  ipcMain.on('interactive', (_e, on) => setInteractive(!!on));
  ipcMain.on('focus', (_e, on) => {
    if (!win || win.isDestroyed()) return;
    if (on) win.focus();
    else win.blur();
  });

  ipcMain.handle('state', () => ({
    soul: state.soul,
    best: state.best,
    wander: state.wander,
    chatty: state.chatty,
    muted: state.muted,
    greeted: state.greeted,
    guided: state.guided,
    ravens: state.ravens,
    hourglass: state.hourglass,
    today: today(),
    hasKey: hasKey(),
    brain: getBrain().kind,
    selfEngine: state.selfEngine === 'claude' ? 'claude' : 'local',
    minions: state.minions,
    hiddenKinds: state.hiddenKinds,
    roam: state.roam,
    free: freeMind.status(),
    doors: doors(),
    // `dug` is what the skeletons brought up while the app was shut; told once.
    crypt: { ...crypt.view(state.crypt), dug: takeDug() },
    keys: { come: COME_KEY, speak: SPEAK_KEY },
    platform: process.platform
  }));

  ipcMain.on('save', (_e, patch) => {
    if (!patch || typeof patch !== 'object') return;
    if (Number.isFinite(patch.soul)) state.soul = Math.max(0, Math.min(100, patch.soul));
    if (Number.isFinite(patch.best)) state.best = Math.max(state.best, patch.best);
    if (Array.isArray(patch.ravens)) state.ravens = patch.ravens.slice(0, 50);
    if ('hourglass' in patch) {
      state.hourglass = patch.hourglass || null;
      // The time left shows beside his icon in the menu bar (macOS only; the helpers check).
      if (patch.hourglass && Number.isFinite(patch.hourglass.ends)) startHourglassTimer(patch.hourglass.ends);
      else stopHourglassTimer();
    }
    if (typeof patch.greeted === 'string') state.greeted = patch.greeted.slice(0, 20);
    if (patch.guided === true) state.guided = true;
    if (Array.isArray(patch.hiddenKinds)) state.hiddenKinds = patch.hiddenKinds.filter((k) => typeof k === 'string' && k.length < 20).slice(0, 20);
    writeState();
  });

  // A deed for the tally, which also pays souls into the crypt. A finished
  // hourglass is worth its minutes, sent as `worth`.
  ipcMain.on('stat', (_e, { key, n, worth } = {}) => {
    if (!STAT_KEYS.includes(key) || !Number.isFinite(n)) return;
    today()[key] += n;
    const { gained, reached, streak } = crypt.deed(state.crypt, key, Number.isFinite(worth) ? worth : n);
    if (gained) tendCrypt({ gained, reached, streak });
    writeState();
  });

  ipcMain.handle('cross', (_e, through) => cross(through));

  ipcMain.handle('crypt', (_e, action = {}) => {
    const { reached, ...out } = crypt.act(state.crypt, action);
    // Ghosts caught in a hunt count toward today's tally too.
    if (out.caught) today().caught += out.caught;
    // The page hears too, so the skeletons on screen always match the crypt,
    // and that is where it learns of milestones.
    tendCrypt({ reached });
    return { ...out, crypt: crypt.view(state.crypt) };
  });

  // Where the windows are, for the ladybugs to crawl along: only while the page asks
  // (a ladybug is showing), and told only when something moved. Outlines only.
  let windowsTimer = null;
  let windowsSeen = '';
  let windowsBusy = false;
  const lookAtWindows = async () => {
    if (windowsBusy || hidden || !win || win.isDestroyed()) return;
    windowsBusy = true;
    try {
      const area = currentDisplay().workArea;
      const own = [process.pid, ...app.getAppMetrics().map((m) => m.pid)];
      const toDip = process.platform === 'win32' ? (r) => screen.screenToDipRect(win, r) : undefined;
      const list = windows.usable(await windows.read(), { area, ownPids: own, toDip });
      const key = JSON.stringify(list);
      if (key !== windowsSeen) { windowsSeen = key; send('windows', list); }
    } finally { windowsBusy = false; }
  };
  ipcMain.on('windows-want', (_e, on, fast) => {
    clearInterval(windowsTimer);
    windowsTimer = null;
    if (on !== true || (process.platform !== 'darwin' && process.platform !== 'win32')) { windowsSeen = ''; return; }
    lookAtWindows();
    // PowerShell is slower to ask than osascript. A ladybug sitting on a window
    // needs it often, so that it can keep up when the window is dragged.
    const every = process.platform === 'win32' ? (fast === true ? 1200 : 4000) : (fast === true ? 400 : 1500);
    windowsTimer = setInterval(lookAtWindows, every);
    windowsTimer.unref();
  });
  ipcMain.on('notify', (_e, { title, body } = {}) => {
    if (!Notification.isSupported()) return;
    new Notification({ title: String(title || 'Reaper'), body: String(body || ''), icon: asset('icon.png'), silent: true }).show();
  });

  ipcMain.on('abilities', (_e, list) => {
    if (!Array.isArray(list)) return;
    abilities = list.filter((a) => a && typeof a.id === 'string' && typeof a.name === 'string');
    rebuildMenu();
  });

  ipcMain.on('menu', () => rebuildMenu().popup({ window: win }));

  // Speak's clipboard tools. Reading happens only after the user allows it in the card.
  // Newer Electron returns promises here; awaiting covers both.
  ipcMain.handle('clipboard-read', async () => String((await clipboard.readText()) || '').slice(0, 20000));
  ipcMain.on('clipboard-write', async (_e, text) => {
    if (typeof text !== 'string') return;
    try { await clipboard.writeText(text.slice(0, 100000)); } catch {}
  });

  // Speak's reach. Reading the web needs no asking; opening things and looking
  // through files are asked in the page before these are called.
  ipcMain.handle('web-search', (_e, query) => reach.search(query));
  ipcMain.handle('web-read', (_e, url) => reach.read(url));
  ipcMain.handle('open-url', async (_e, url) => {
    const u = reach.publicUrl(url);
    if (!u) return { ok: false, error: 'Only public http or https addresses can be opened.' };
    await shell.openExternal(u.href);
    return { ok: true, result: { opened: u.href } };
  });
  ipcMain.handle('open-app', (_e, name) => reach.openApp(name));
  ipcMain.handle('spotify', (_e, input) => spotify(input && typeof input === 'object' ? input : {}));
  // GitHub through the user's own gh login (github.js): his own repository
  // unless another is named. The page asks before anything is changed, with
  // the sentence 'describe' gives it.
  const github = createGithub({ repoDir: (selfwork.readBuildInfo(path.join(app.getAppPath(), 'build-info.json')) || {}).repo || null });
  ipcMain.handle('github', (_e, { mode, input } = {}) => {
    const i = input && typeof input === 'object' ? input : {};
    if (mode === 'describe') return github.describe(i);
    if (mode === 'act') return github.act(i);
    return github.read(i);
  });
  // The overseer (overseer.js): what he watches for the user, and says when it
  // changes. Polled once a minute, and only while something is watched.
  const overseer = createOverseer({
    github,
    // The newest job, on himself or on a project.
    jobStatus: async () => {
      const dir = app.getPath('userData');
      const mtime = (f) => { try { return f ? fs.statSync(f).mtimeMs : 0; } catch { return 0; } };
      return mtime(projectwork.latest(dir)) > mtime(selfwork.latestJob(dir)) ? projectwork.jobStatus(dir) : selfwork.jobStatus(dir);
    },
    load: () => (Array.isArray(state.watches) ? state.watches : []),
    save: (watches) => { state.watches = watches; writeState(); },
    notify: (event) => {
      send('overseer', event);
      if (Notification.isSupported()) new Notification({ title: event.level === 'attention' ? 'Reaper: this needs you' : 'Reaper', body: event.text, icon: asset('icon.png'), silent: true }).show();
    }
  });
  setInterval(() => { if (overseer.count()) overseer.tick().catch(() => {}); }, 60000).unref();
  // The user's own Claude Code sessions, read-only (sessions.js). Not the temporary folders his own jobs use.
  ipcMain.handle('sessions', () => sessions.list({ hide: looksSecret, skip: [os.tmpdir(), '/private' + os.tmpdir(), '/private/var/folders', path.join(app.getPath('userData'))] }));
  ipcMain.handle('overseer', async (_e, { action, input } = {}) => {
    const i = input && typeof input === 'object' ? input : {};
    if (action === 'watch') return overseer.add(i);
    if (action === 'unwatch') return overseer.remove(i);
    if (action === 'watching') return overseer.list();
    if (action === 'overview') return overseer.overview(i);
    return { ok: false, error: 'action must be watch, unwatch, watching or overview' };
  });
  // Working on the user's project (projectwork.js): the engine is picked for the
  // job (plan), then a script in Terminal changes the project on a fresh branch.
  // Asked in the page first, with the pick named.
  let claudeSeen = { at: 0, ok: false };
  const claudeInstalled = () => new Promise((resolve) => {
    if (Date.now() - claudeSeen.at < 60000) return resolve(claudeSeen.ok);
    // An app started from the Finder has a short PATH: ask the user's own shell.
    execFile(process.env.SHELL || '/bin/zsh', ['-lc', 'command -v claude'], { timeout: 5000 }, (err, out) => {
      claudeSeen = { at: Date.now(), ok: !err && !!String(out).trim() };
      resolve(claudeSeen.ok);
    });
  });
  const settle = () => {
    const outcome = projectwork.settleOutcome(app.getPath('userData'));
    if (outcome) { state.projectOutcomes = projectwork.record(state.projectOutcomes || [], outcome); writeState(); }
  };
  setInterval(settle, 60000).unref();
  ipcMain.handle('project-work', async (_e, { action, input } = {}) => {
    const i = input && typeof input === 'object' ? input : {};
    const dataDir = app.getPath('userData');
    const there = projectNow();
    if (action === 'status') { settle(); return projectwork.jobStatus(dataDir); }
    if (action === 'cancel') return projectwork.cancelJob(dataDir);
    if (action === 'undo') return projectwork.undoJob(dataDir);
    if (!there) return { ok: false, error: 'No project folder is chosen yet, or it has gone. Use project with action choose.' };
    const server = process.env.REAPER_LLAMA_SERVER || serverPath({ packaged: app.isPackaged, resources: process.resourcesPath, here });
    const have = { local: !!server && fs.existsSync(server), claude: await claudeInstalled() };
    // A fix for failing checks: what failed and its log come from GitHub, for the pull request named.
    let fix = null;
    if (i.ci && (action === 'plan' || action === 'start')) {
      fix = await projectwork.ciFix(github, there.folder, i.ci);
      if (!fix.ok) return fix;
    }
    const request = fix ? fix.request : i.request;
    const picked = projectwork.plan(request, { folder: there.folder, history: state.projectOutcomes || [], have, ask: { engine: i.engine, model: i.model } });
    if (action === 'plan') return picked.ok ? { ok: true, result: { project: there.name, where: tilde(there.folder), ...picked, ...(fix ? { ci: fix.info } : {}) } } : picked;
    if (action === 'start') {
      if (!picked.ok) return picked;
      // The page asked about this pick; it is the one used.
      if (picked.engine === 'local') unloadSoon();
      return projectwork.start({ request, folder: there.folder, engine: picked.engine, model: picked.model, kind: picked.kind, rung: picked.rung, dataDir, server,
        otherRunning: () => selfwork.isRunning(dataDir), from: fix ? fix.from : undefined });
    }
    return { ok: false, error: 'action must be plan, start, status, cancel or undo' };
  });
  // Working on himself: a script in Terminal the user watches (selfwork.js).
  // Asked in the page first. The local coding mind needs the memory, so the
  // free mind is put to sleep first.
  const jobOptions = (input = {}) => {
    // Free, on this computer, unless Claude Code is asked for by name.
    const engine = input.engine === 'claude' || input.model ? 'claude' : 'local';
    if (engine === 'local') unloadSoon();
    return {
      engine,
      // Named for this job.
      claudeModel: selfwork.pickClaudeModel(input.model || state.bigJobModel),
      info: selfwork.readBuildInfo(path.join(app.getAppPath(), 'build-info.json')),
      dataDir: app.getPath('userData'),
      server: process.env.REAPER_LLAMA_SERVER || serverPath({ packaged: app.isPackaged, resources: process.resourcesPath, here }),
      // The .app this is, to put the rebuilt one in its place.
      appPath: app.isPackaged ? path.resolve(process.execPath, '..', '..', '..') : '/Applications/Reaper.app'
    };
  };
  ipcMain.handle('self-work', (_e, input = {}) => selfwork.start({ request: input.request, ...jobOptions(input) }));
  // How the job is going; cancelling or undoing it.
  const sourceRepo = () => (selfwork.readBuildInfo(path.join(app.getAppPath(), 'build-info.json')) || {}).repo || null;
  const installed = () => (app.isPackaged ? path.resolve(process.execPath, '..', '..', '..') : '/Applications/Reaper.app');
  ipcMain.handle('self-work-job', async (_e, action = 'status') => {
    const dataDir = app.getPath('userData');
    if (action === 'status') return selfwork.jobStatus(dataDir);
    if (action === 'resume') {
      return selfwork.resumeJob(dataDir, jobOptions());
    }
    const repo = sourceRepo();
    if (!repo) return { ok: false, error: 'I do not know where my source is.' };
    if (action === 'cancel') return selfwork.cancelJob(dataDir, repo);
    if (action === 'undo') {
      return selfwork.undoJob(dataDir, repo, installed(), {
        quit: () => app.quit(),
        spawnDetached: (sh) => spawn('/bin/sh', ['-c', sh], { detached: true, stdio: 'ignore' }).unref()
      });
    }
    return { ok: false, error: 'action must be status, resume, cancel or undo' };
  });
  ipcMain.handle('find-files', (_e, query) => reach.findFiles(query));
  // Help with the user's project (project.js): a folder he is pointed at, and a
  // read-only look inside it. The folder is only ever chosen in the dialog.
  let lastFound = null; // what 'find' just found: only these may be used
  const projectNow = () => {
    const there = state.project && project.checkFolder(state.project.folder);
    return there && there.ok ? there : null;
  };
  ipcMain.handle('project', async (_e, { action, input } = {}) => {
    const i = input && typeof input === 'object' ? input : {};
    if (action === 'choose') {
      if (process.platform === 'darwin') app.focus({ steal: true });
      const picked = await dialog.showOpenDialog({ title: 'Choose your project\'s folder', buttonLabel: 'Help with this folder', properties: ['openDirectory'] });
      if (picked.canceled || !picked.filePaths[0]) return { ok: false, error: 'The user did not choose a folder.' };
      const there = project.checkFolder(picked.filePaths[0]);
      if (!there.ok) return there;
      state.project = { folder: there.folder };
      writeState();
      return { ok: true, result: { project: there.name, git: there.git } };
    }
    if (action === 'clear') {
      state.project = null;
      writeState();
      return { ok: true, result: { cleared: true } };
    }
    // One of their GitHub repositories, by name: find its copy on this computer, or copy it
    // here. Only a folder that was just found (or the copy just made) can be used.
    const shown = tilde;
    if (action === 'find') {
      const found = await github.resolve(i.name);
      if (!found.ok) return found;
      const name = found.repo.split('/')[1];
      const folders = project.findClones(found.repo);
      const into = /^\w[\w.-]*$/.test(name) ? path.join(os.homedir(), 'ReaperProjects', name) : null;
      lastFound = { repo: found.repo, folders, into };
      return { ok: true, result: { repo: found.repo, folders, shown: folders.map(shown), cloneInto: into, shownInto: into && shown(into) } };
    }
    const adopt = (folder, extra) => {
      const picked = project.checkFolder(folder);
      if (!picked.ok) return picked;
      state.project = { folder: picked.folder };
      writeState();
      return { ok: true, result: { project: picked.name, git: picked.git, repo: lastFound && lastFound.repo, ...extra } };
    };
    if (action === 'use') {
      if (!lastFound || !lastFound.folders.includes(i.folder)) return { ok: false, error: 'That folder is not one I just found.' };
      return adopt(i.folder);
    }
    if (action === 'clone') {
      if (!lastFound || i.repo !== lastFound.repo || !lastFound.into) return { ok: false, error: 'Ask for the repository first.' };
      if (fs.existsSync(lastFound.into)) return { ok: false, error: shown(lastFound.into) + ' is there already, and is not a copy of ' + lastFound.repo + ': move it, or choose a folder yourself.' };
      fs.mkdirSync(path.dirname(lastFound.into), { recursive: true });
      const copied = await github.clone(lastFound.repo, lastFound.into);
      if (!copied.ok) return copied;
      return adopt(lastFound.into, { copiedTo: shown(lastFound.into) });
    }
    const there = projectNow();
    if (action === 'status') {
      return { ok: true, result: there ? { project: there.name, git: there.git } : { project: 'none chosen yet: the user can choose a folder' } };
    }
    if (!there) return { ok: false, error: 'No project folder is chosen yet, or it has gone. Use project with action choose.' };
    if (action === 'list') return project.list(there.folder, i.path);
    if (action === 'read') return project.read(there.folder, i.path, i.from, i.to);
    if (action === 'search') return project.search(there.folder, i.query, i.path);
    return { ok: false, error: 'action must be choose, find, use, clone, status, clear, list, read or search' };
  });
  ipcMain.handle('open-file', async (_e, { file, reveal } = {}) => {
    const p = reach.realPath(file);
    if (!p) return { ok: false, error: 'No such file: ' + file };
    if (reveal) {
      shell.showItemInFolder(p);
      return { ok: true, result: { shown: p } };
    }
    const err = await shell.openPath(p);
    return err ? { ok: false, error: err } : { ok: true, result: { opened: p } };
  });

  // A picture of this display's work area, for Scythe Slash. On macOS this
  // needs Screen Recording permission; without it the picture is blank or
  // wallpaper only, and the page falls back to a plain slash.
  let screenTried = false;
  ipcMain.handle('capture', async (_e, opts = {}) => {
    // What macOS says of the permission, each time (capture.log in the app's
    // data folder): 'granted' with a prompt anyway is macOS's own periodic
    // re-confirmation; anything else means the permission is not holding.
    let status = 'n/a';
    try {
      status = process.platform === 'darwin' ? systemPreferences.getMediaAccessStatus('screen') : 'n/a';
      fs.appendFileSync(path.join(app.getPath('userData'), 'capture.log'), new Date().toISOString() + ' screen=' + status + ' version=' + app.getVersion() + '\n');
    } catch {}
    // macOS answers 'denied' both when it was refused and when it was never
    // asked, so one try each launch (which lets macOS ask, and puts him in
    // the Settings list); after that, no picture and no asking again.
    if (status === 'restricted') return null;
    if (status === 'denied') {
      if (screenTried) return null;
      screenTried = true;
    }
    try {
      const display = currentDisplay();
      const scale = display.scaleFactor || 1;
      const sources = await desktopCapturer.getSources({
        types: ['screen'],
        thumbnailSize: { width: Math.round(display.size.width * scale), height: Math.round(display.size.height * scale) }
      });
      const source = sources.find((s) => s.display_id === String(display.id)) || (sources.length === 1 ? sources[0] : null);
      if (!source || source.thumbnail.isEmpty()) return null;
      const shot = source.thumbnail;
      const size = shot.getSize();
      const sx = size.width / display.bounds.width;
      const sy = size.height / display.bounds.height;
      const area = display.workArea;
      const cropped = shot.crop({
        x: Math.round((area.x - display.bounds.x) * sx),
        y: Math.round((area.y - display.bounds.y) * sy),
        width: Math.round(area.width * sx),
        height: Math.round(area.height * sy)
      });
      // For Look, small enough for the model: at most 1568px on the long edge.
      let picture = cropped;
      if (opts && opts.forModel) {
        const { width, height } = cropped.getSize();
        const scale = Math.min(1, 1568 / Math.max(width, height));
        if (scale < 1) picture = cropped.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: 'good' });
      }
      return 'data:image/jpeg;base64,' + picture.toJPEG(82).toString('base64');
    } catch {
      return null;
    }
  });

  // Reap: files dropped on him go to the Trash (recoverable), never deleted.
  ipcMain.handle('trash', async (_e, paths) => {
    if (!Array.isArray(paths)) return { ok: 0, failed: 0 };
    let ok = 0;
    let failed = 0;
    for (const p of paths.slice(0, 200)) {
      if (typeof p !== 'string' || !path.isAbsolute(p) || !fs.existsSync(p)) { failed++; continue; }
      try {
        await shell.trashItem(p);
        ok++;
      } catch {
        failed++;
      }
    }
    if (ok) {
      today().reaped += ok;
      writeState();
    }
    return { ok, failed };
  });

  ipcMain.on('tool-result', (_e, { id, outcome } = {}) => {
    const done = pendingTools.get(id);
    if (!done) return;
    pendingTools.delete(id);
    done(outcome && typeof outcome === 'object' ? outcome : { ok: false, error: 'No result.' });
  });

  ipcMain.on('speak', (_e, text) => {
    const clean = String(text || '').trim().slice(0, 4000);
    if (!clean) return;
    oracle.ask(clean, (event) => send('speech', event));
  });
  ipcMain.on('speak-stop', () => oracle.stop());
  // A new conversation starts without a project: he is told which one, in that conversation.
  ipcMain.on('speak-forget', () => { oracle.forget(); state.project = null; writeState(); });
  ipcMain.handle('set-key', (_e, key) => {
    const ok = setKey(key);
    // A key just pasted is the mind he should use.
    if (ok && String(key || '').trim()) {
      state.brain = 'claude';
      writeState();
    }
    rebuildMenu();
    return ok;
  });
  ipcMain.handle('brain', (_e, patch) => setBrain(patch && typeof patch === 'object' ? patch : {}));

  // The free mind's one-time download, with progress for the card.
  ipcMain.handle('free-fetch', async () => {
    let last = 0;
    try {
      const ok = await freeMind.fetchModel((p) => {
        // A few updates a second is plenty for a progress bar.
        if (Date.now() - last < 250) return;
        last = Date.now();
        send('free-progress', p);
      });
      send('free-progress', { finished: true, installed: ok });
      return { ok, free: freeMind.status() };
    } catch (err) {
      const error = String((err && err.message) || err).slice(0, 200);
      send('free-progress', { finished: true, installed: false, error });
      return { ok: false, error, free: freeMind.status() };
    }
  });
  ipcMain.on('free-cancel', () => freeMind.cancelDownload());
}

// --- Start -----------------------------------------------------------------------
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => comeHere());
  if (process.platform === 'darwin' && app.dock) app.dock.hide();

  app.whenReady().then(() => {
    readState();
    openCrypt();
    wireIpc();
    createWindow();

    tray = new Tray(trayImage());
    if (state.hourglass && state.hourglass.ends > Date.now()) startHourglassTimer(state.hourglass.ends);
    tray.setToolTip('Reaper');
    tray.on('click', () => comeHere());
    rebuildMenu();
    // With a local mind, the tray lists the models Ollama has.
    if (getBrain().kind === 'ollama') setBrain();

    globalShortcut.register(COME_KEY, () => comeHere());
    globalShortcut.register(SPEAK_KEY, () => comeHere('speak'));

    setInterval(pollCursor, 33);
    setInterval(pollIdle, 5000);
    setInterval(() => tendCrypt({ dug: true }), 60000);
    powerMonitor.on('lock-screen', () => goAway(Date.now()));

    // A monitor added, removed or rearranged: the doors change, and the menu's roam item.
    const refit = () => { fitTo(currentDisplay()); rebuildMenu(); };
    screen.on('display-metrics-changed', refit);
    screen.on('display-removed', refit);
    screen.on('display-added', refit);
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
    freeMind.cancelDownload();
    freeMind.unload();
    clearTimeout(saveTimer);
    writeNow();
  });
  // Closing the window isn't quitting; only the tray's Quit is.
  app.on('window-all-closed', () => {});
}
