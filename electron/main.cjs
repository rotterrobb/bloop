const {
  app,
  BrowserWindow,
  Tray,
  globalShortcut,
  ipcMain,
  nativeImage,
  powerMonitor,
  screen,
} = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')
const { createDefaultCodexState, readCodexState } = require('./codexWatcher.cjs')

const PANEL_WIDTH = 430
const PANEL_HEIGHT = 620
const STATE_FILE = 'pixel-cat-state.json'
const CRITICAL_NEED = 12
const RECOVERED_NEED = 24

const DEFAULT_KEYBINDINGS = {
  roam: 'CommandOrControl+Alt+1',
  play: 'CommandOrControl+Alt+2',
  sleep: 'CommandOrControl+Alt+3',
  work: 'CommandOrControl+Alt+4',
  lounge: 'CommandOrControl+Alt+5',
  toggleDrag: 'CommandOrControl+Alt+D',
  showPanel: 'CommandOrControl+Alt+C',
  pet: 'CommandOrControl+Alt+P',
  treat: 'CommandOrControl+Alt+T',
  pomodoroStartPause: 'CommandOrControl+Alt+F',
  pomodoroSkip: 'CommandOrControl+Alt+Right',
  pomodoroReset: 'CommandOrControl+Alt+Backspace',
}

const MODE_ACTIONS = new Set(['roam', 'play', 'sleep', 'work', 'lounge'])
const CHAOS_ALLOWED_ACTIONS = new Set(['pet', 'treat', 'sleep', 'lounge', 'showPanel'])

let overlayWindow
let panelWindow
let tray
let cursorTimer
let idleTimer
let needsTimer
let pomodoroTimer
let statsTimer
let codexTimer
let saveTimer
let panelPinned = false
let lastPomodoroTick = Date.now()
let lastStatsTick = Date.now()
let lastStatsSave = Date.now()

let desktopState = createDefaultState()

app.setName('Pixel Cat Companion')

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value))
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function createDefaultState() {
  const now = Date.now()

  return {
    mode: 'roam',
    dragEnabled: false,
    chaosActive: false,
    position: {
      x: 120,
      y: 180,
    },
    needs: {
      happiness: 72,
      energy: 64,
      fullness: 58,
      updatedAt: now,
    },
    pomodoro: {
      phase: 'idle',
      remainingSeconds: 25 * 60,
      focusMinutes: 25,
      breakMinutes: 5,
      running: false,
      cyclesCompleted: 0,
    },
    stats: {
      firstLaunchedAt: now,
      currentRunStartedAt: now,
      launches: 0,
      totalRunSeconds: 0,
      workSeconds: 0,
      activeDays: {},
    },
    codex: createDefaultCodexState(now),
    settings: {
      keybindings: { ...DEFAULT_KEYBINDINGS },
      needsDecayMultiplier: 1,
      chaosEnabled: true,
      chaosIntensity: 'playful',
      pomodoro: {
        enabled: true,
        autoStart: true,
        focusMinutes: 25,
        breakMinutes: 5,
      },
      codex: {
        enabled: true,
      },
    },
  }
}

function getLocalDayKey(timestamp) {
  const date = new Date(timestamp)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function normalizeStats(savedStats, now) {
  const activeDays = {}

  for (const [day, seconds] of Object.entries(savedStats?.activeDays ?? {})) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) continue
    activeDays[day] = Math.max(0, Math.round(Number(seconds) || 0))
  }

  return {
    firstLaunchedAt: Number(savedStats?.firstLaunchedAt) || now,
    currentRunStartedAt: now,
    launches: Math.max(0, Math.round(Number(savedStats?.launches) || 0)),
    totalRunSeconds: Math.max(0, Math.round(Number(savedStats?.totalRunSeconds) || 0)),
    workSeconds: Math.max(0, Math.round(Number(savedStats?.workSeconds) || 0)),
    activeDays,
  }
}

function addActiveSeconds(startTime, seconds) {
  let remaining = Math.max(0, Math.round(seconds))
  let cursor = startTime

  while (remaining > 0) {
    const endOfDay = new Date(cursor)
    endOfDay.setHours(24, 0, 0, 0)
    const secondsUntilDayEnd = Math.max(1, Math.ceil((endOfDay.getTime() - cursor) / 1000))
    const chunk = Math.min(remaining, secondsUntilDayEnd)
    const day = getLocalDayKey(cursor)

    desktopState.stats.activeDays[day] = (desktopState.stats.activeDays[day] ?? 0) + chunk
    remaining -= chunk
    cursor += chunk * 1000
  }
}

function markStatsRunStarted() {
  const now = Date.now()

  desktopState.stats.currentRunStartedAt = now
  desktopState.stats.launches += 1
  desktopState.stats.activeDays[getLocalDayKey(now)] ??= 0
  lastStatsTick = now
  lastStatsSave = now
}

function normalizeState(saved) {
  const defaults = createDefaultState()
  const now = Date.now()
  const savedSettings = saved?.settings ?? {}
  const pomodoroSettings = savedSettings.pomodoro ?? {}
  const codexSettings = savedSettings.codex ?? {}

  const state = {
    ...defaults,
    ...saved,
    position: {
      ...defaults.position,
      ...(saved?.position ?? {}),
    },
    needs: {
      ...defaults.needs,
      ...(saved?.needs ?? {}),
    },
    pomodoro: {
      ...defaults.pomodoro,
      ...(saved?.pomodoro ?? {}),
    },
    stats: normalizeStats(saved?.stats, now),
    codex: createDefaultCodexState(now),
    settings: {
      ...defaults.settings,
      ...savedSettings,
      keybindings: {
        ...DEFAULT_KEYBINDINGS,
        ...(savedSettings.keybindings ?? {}),
      },
      pomodoro: {
        ...defaults.settings.pomodoro,
        ...pomodoroSettings,
      },
      codex: {
        ...defaults.settings.codex,
        ...codexSettings,
      },
    },
  }

  state.needs.happiness = clamp(Number(state.needs.happiness) || defaults.needs.happiness, 0, 100)
  state.needs.energy = clamp(Number(state.needs.energy) || defaults.needs.energy, 0, 100)
  state.needs.fullness = clamp(Number(state.needs.fullness) || defaults.needs.fullness, 0, 100)
  state.needs.updatedAt = Number(state.needs.updatedAt) || Date.now()
  state.position.x = clamp(Number(state.position.x) || defaults.position.x, -10000, 10000)
  state.position.y = clamp(Number(state.position.y) || defaults.position.y, -10000, 10000)
  state.settings.needsDecayMultiplier = clamp(
    Number(state.settings.needsDecayMultiplier) || 1,
    0.25,
    3,
  )
  state.settings.pomodoro.focusMinutes = clamp(
    Math.round(Number(state.settings.pomodoro.focusMinutes) || 25),
    1,
    120,
  )
  state.settings.pomodoro.breakMinutes = clamp(
    Math.round(Number(state.settings.pomodoro.breakMinutes) || 5),
    1,
    60,
  )
  state.pomodoro.focusMinutes = state.settings.pomodoro.focusMinutes
  state.pomodoro.breakMinutes = state.settings.pomodoro.breakMinutes
  state.pomodoro.remainingSeconds = clamp(
    Math.round(Number(state.pomodoro.remainingSeconds) || state.pomodoro.focusMinutes * 60),
    0,
    120 * 60,
  )
  state.settings.codex.enabled = Boolean(state.settings.codex.enabled)

  return state
}

function prepareStateForLaunch() {
  const now = Date.now()

  if (desktopState.mode === 'work') desktopState.mode = 'roam'
  desktopState.needs.updatedAt = now
  desktopState.pomodoro.phase = 'idle'
  desktopState.pomodoro.remainingSeconds = desktopState.pomodoro.focusMinutes * 60
  desktopState.pomodoro.running = false
  lastPomodoroTick = now
}

function getStatePath() {
  return path.join(app.getPath('userData'), STATE_FILE)
}

function loadState() {
  try {
    const raw = fs.readFileSync(getStatePath(), 'utf8')
    desktopState = normalizeState(JSON.parse(raw))
  } catch {
    desktopState = createDefaultState()
  }

  prepareStateForLaunch()
  markStatsRunStarted()
  refreshChaosState()
}

function saveStateNow() {
  if (!app.isReady()) return
  tickStats(Date.now())
  fs.mkdirSync(app.getPath('userData'), { recursive: true })
  fs.writeFileSync(getStatePath(), `${JSON.stringify(desktopState, null, 2)}\n`)
}

function queueSaveState() {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = undefined
    saveStateNow()
  }, 350)
}

function sendToWindow(targetWindow, channel, payload) {
  if (!targetWindow || targetWindow.isDestroyed()) return
  targetWindow.webContents.send(channel, payload)
}

function sendToPet(channel, payload) {
  sendToWindow(overlayWindow, channel, payload)
}

function emitAction(action, message) {
  const event = { action, message }
  sendToWindow(overlayWindow, 'desktop-action', event)
  sendToWindow(panelWindow, 'desktop-action', event)
}

function broadcastState() {
  const snapshot = clone(desktopState)
  sendToWindow(overlayWindow, 'desktop-state', snapshot)
  sendToWindow(panelWindow, 'desktop-state', snapshot)
}

function updateNeeds(delta) {
  desktopState.needs.happiness = clamp(desktopState.needs.happiness + (delta.happiness ?? 0), 0, 100)
  desktopState.needs.energy = clamp(desktopState.needs.energy + (delta.energy ?? 0), 0, 100)
  desktopState.needs.fullness = clamp(desktopState.needs.fullness + (delta.fullness ?? 0), 0, 100)
  desktopState.needs.updatedAt = Date.now()
}

function applyNeedsDecay(now) {
  const elapsedSeconds = Math.max(0, (now - desktopState.needs.updatedAt) / 1000)
  if (elapsedSeconds < 1) return

  const ticks = (elapsedSeconds / 28) * desktopState.settings.needsDecayMultiplier
  const mode = desktopState.mode

  if (mode === 'sleep') {
    updateNeeds({ energy: ticks * 0.95, fullness: ticks * -0.11, happiness: ticks * 0.04 })
  } else if (mode === 'lounge') {
    updateNeeds({ energy: ticks * 0.85, fullness: ticks * -0.13, happiness: ticks * 0.12 })
  } else if (mode === 'work') {
    updateNeeds({ energy: ticks * -0.24, fullness: ticks * -0.25, happiness: ticks * -0.08 })
  } else if (mode === 'play') {
    updateNeeds({ energy: ticks * -0.42, fullness: ticks * -0.34, happiness: ticks * 0.16 })
  } else if (mode === 'annoy') {
    updateNeeds({ energy: ticks * -0.5, fullness: ticks * -0.28, happiness: ticks * -0.22 })
  } else {
    updateNeeds({
      energy: ticks * -0.18,
      fullness: ticks * -0.22,
      happiness: ticks * (desktopState.needs.fullness < 20 ? -0.28 : -0.06),
    })
  }
}

function lowestNeed() {
  return Math.min(desktopState.needs.happiness, desktopState.needs.energy, desktopState.needs.fullness)
}

function refreshChaosState() {
  const shouldActivate =
    desktopState.settings.chaosEnabled &&
    (desktopState.chaosActive ? lowestNeed() < RECOVERED_NEED : lowestNeed() <= CRITICAL_NEED)

  if (shouldActivate === desktopState.chaosActive) {
    if (desktopState.chaosActive && !['sleep', 'lounge'].includes(desktopState.mode)) {
      desktopState.mode = 'annoy'
    }
    return false
  }

  desktopState.chaosActive = shouldActivate

  if (shouldActivate) {
    if (!['sleep', 'lounge'].includes(desktopState.mode)) {
      desktopState.mode = 'annoy'
    }
    emitAction('chaos', 'мррау! needs low!')
  } else if (desktopState.mode === 'annoy') {
    desktopState.mode = 'roam'
    emitAction('chaos', 'ok... prr')
  }

  return true
}

function isBlockedByChaos(action) {
  return desktopState.chaosActive && !CHAOS_ALLOWED_ACTIONS.has(action)
}

function setDragMode(enabled) {
  desktopState.dragEnabled = enabled
  if (overlayWindow && !overlayWindow.isDestroyed()) {
    overlayWindow.setIgnoreMouseEvents(!enabled, { forward: true })
  }
  sendToPet('drag-mode', enabled)
}

function updatePetPosition(position) {
  desktopState.position = {
    x: clamp(Number(position?.x) || 0, -10000, 10000),
    y: clamp(Number(position?.y) || 0, -10000, 10000),
  }
  queueSaveState()
  return { ok: true }
}

function syncPomodoroDurations() {
  desktopState.pomodoro.focusMinutes = desktopState.settings.pomodoro.focusMinutes
  desktopState.pomodoro.breakMinutes = desktopState.settings.pomodoro.breakMinutes
  if (desktopState.pomodoro.phase === 'idle') {
    desktopState.pomodoro.remainingSeconds = desktopState.pomodoro.focusMinutes * 60
  }
}

function setModeInternal(mode, options = {}) {
  if (!options.force && desktopState.chaosActive && !['sleep', 'lounge'].includes(mode)) {
    desktopState.mode = 'annoy'
    emitAction('chaos', 'сначала забота!')
    return { ok: false, reason: 'chaos' }
  }

  desktopState.mode = mode

  if (
    mode === 'work' &&
    desktopState.settings.pomodoro.enabled &&
    desktopState.settings.pomodoro.autoStart &&
    !options.skipPomodoro
  ) {
    startPomodoroFocus()
    return { ok: true }
  }

  if (!['work', 'lounge'].includes(mode) && desktopState.pomodoro.phase !== 'idle') {
    desktopState.pomodoro.running = false
  }

  return { ok: true }
}

function startPomodoroFocus() {
  syncPomodoroDurations()
  desktopState.pomodoro.phase = 'focus'
  desktopState.pomodoro.remainingSeconds = desktopState.pomodoro.focusMinutes * 60
  desktopState.pomodoro.running = true
  lastPomodoroTick = Date.now()
  setModeInternal('work', { force: true, skipPomodoro: true })
  emitAction('pomodoroFocus', 'focus time')
}

function startPomodoroBreak() {
  syncPomodoroDurations()
  desktopState.pomodoro.phase = 'break'
  desktopState.pomodoro.remainingSeconds = desktopState.pomodoro.breakMinutes * 60
  desktopState.pomodoro.running = true
  lastPomodoroTick = Date.now()
  setModeInternal('lounge', { force: true, skipPomodoro: true })
  emitAction('pomodoroBreak', 'break time!')
}

function resetPomodoro() {
  syncPomodoroDurations()
  desktopState.pomodoro.phase = 'idle'
  desktopState.pomodoro.remainingSeconds = desktopState.pomodoro.focusMinutes * 60
  desktopState.pomodoro.running = false
  emitAction('pomodoroReset', 'timer reset')
}

function togglePomodoro() {
  if (!desktopState.settings.pomodoro.enabled) return

  if (desktopState.pomodoro.phase === 'idle') {
    startPomodoroFocus()
    return
  }

  desktopState.pomodoro.running = !desktopState.pomodoro.running
  lastPomodoroTick = Date.now()
  if (desktopState.pomodoro.running) {
    setModeInternal(desktopState.pomodoro.phase === 'focus' ? 'work' : 'lounge', {
      force: true,
      skipPomodoro: true,
    })
  } else {
    emitAction('pomodoroPaused', 'paused')
  }
}

function skipPomodoro() {
  if (desktopState.pomodoro.phase === 'break') {
    startPomodoroFocus()
    return
  }

  startPomodoroBreak()
}

function performAction(action) {
  applyNeedsDecay(Date.now())

  if (isBlockedByChaos(action)) {
    desktopState.mode = 'annoy'
    emitAction('chaos', 'needs! needs! needs!')
    broadcastState()
    queueSaveState()
    return { ok: false, reason: 'chaos' }
  }

  if (MODE_ACTIONS.has(action)) {
    const result = setModeInternal(action)
    refreshChaosState()
    broadcastState()
    queueSaveState()
    return result
  }

  if (action === 'toggleDrag') {
    setDragMode(!desktopState.dragEnabled)
  } else if (action === 'showPanel') {
    togglePanelWindow()
  } else if (action === 'pet') {
    updateNeeds({ happiness: 14, energy: 2 })
    emitAction('pet', 'prr')
  } else if (action === 'treat') {
    updateNeeds({ fullness: 24, happiness: 7, energy: 4 })
    emitAction('treat', 'cronch')
  } else if (action === 'pomodoroStartPause') {
    togglePomodoro()
  } else if (action === 'pomodoroSkip') {
    skipPomodoro()
  } else if (action === 'pomodoroReset') {
    resetPomodoro()
  }

  refreshChaosState()
  broadcastState()
  queueSaveState()
  return { ok: true }
}

function tickStats(now) {
  const elapsed = Math.floor((now - lastStatsTick) / 1000)
  if (elapsed < 1) return false

  desktopState.stats.totalRunSeconds += elapsed
  if (
    desktopState.mode === 'work' ||
    (desktopState.pomodoro.phase === 'focus' && desktopState.pomodoro.running)
  ) {
    desktopState.stats.workSeconds += elapsed
  }
  addActiveSeconds(lastStatsTick, elapsed)
  lastStatsTick += elapsed * 1000
  return true
}

function tickStatsAndBroadcast() {
  const now = Date.now()
  if (!tickStats(now)) return

  broadcastState()
  if (now - lastStatsSave >= 15000) {
    lastStatsSave = now
    queueSaveState()
  }
}

function tickCodex() {
  const nextState = readCodexState({ enabled: desktopState.settings.codex.enabled })
  const previousState = desktopState.codex

  desktopState.codex = nextState

  if (JSON.stringify(previousState) !== JSON.stringify(nextState)) {
    broadcastState()
  }
}

function tickPomodoro() {
  if (!desktopState.pomodoro.running || desktopState.pomodoro.phase === 'idle') {
    lastPomodoroTick = Date.now()
    return
  }

  const now = Date.now()
  const elapsed = Math.max(1, Math.floor((now - lastPomodoroTick) / 1000))
  lastPomodoroTick = now
  desktopState.pomodoro.remainingSeconds -= elapsed

  if (desktopState.pomodoro.remainingSeconds <= 0) {
    if (desktopState.pomodoro.phase === 'focus') {
      desktopState.pomodoro.cyclesCompleted += 1
      startPomodoroBreak()
    } else {
      startPomodoroFocus()
    }
  }

  broadcastState()
  queueSaveState()
}

function tickNeeds() {
  applyNeedsDecay(Date.now())
  const changedChaos = refreshChaosState()
  if (changedChaos || desktopState.chaosActive) {
    emitAction('chaos', desktopState.chaosActive ? 'безбашенный mode!' : 'calm')
  }
  broadcastState()
  queueSaveState()
}

function tickIdle() {
  const seconds = powerMonitor.getSystemIdleTime()
  sendToPet('system-idle', seconds)

  if (desktopState.chaosActive || desktopState.dragEnabled) return
  if (!desktopState.settings.chaosEnabled) return

  if (seconds >= 45 && ['roam', 'play'].includes(desktopState.mode)) {
    desktopState.mode = 'annoy'
    emitAction('chaos', 'ЗА РАБОТУ!!!')
    broadcastState()
    queueSaveState()
  } else if (seconds < 3 && desktopState.mode === 'annoy') {
    desktopState.mode = 'roam'
    emitAction('chaos', 'hmph')
    broadcastState()
    queueSaveState()
  }
}

function registerShortcuts() {
  globalShortcut.unregisterAll()
  const failures = []

  if (!globalShortcut.register('CommandOrControl+Alt+Q', () => app.quit())) {
    failures.push('CommandOrControl+Alt+Q')
  }

  for (const [action, accelerator] of Object.entries(desktopState.settings.keybindings)) {
    if (!accelerator) continue
    const ok = globalShortcut.register(accelerator, () => performAction(action))
    if (!ok) failures.push(accelerator)
  }

  return failures
}

function isDuplicateAccelerator(action, accelerator) {
  return Object.entries(desktopState.settings.keybindings).some(
    ([candidateAction, candidateAccelerator]) =>
      candidateAction !== action && candidateAccelerator === accelerator,
  )
}

function setShortcut(action, accelerator) {
  if (!DEFAULT_KEYBINDINGS[action]) {
    return { ok: false, error: 'Неизвестное действие' }
  }

  if (!accelerator.includes('+')) {
    return { ok: false, error: 'Нужна комбинация с модификатором' }
  }

  if (accelerator === 'CommandOrControl+Alt+Q') {
    return { ok: false, error: 'Quit закреплён за безопасным выходом' }
  }

  if (isDuplicateAccelerator(action, accelerator)) {
    return { ok: false, error: 'Такая комбинация уже занята' }
  }

  const previous = desktopState.settings.keybindings[action]
  desktopState.settings.keybindings[action] = accelerator
  const failures = registerShortcuts()

  if (failures.includes(accelerator)) {
    desktopState.settings.keybindings[action] = previous
    registerShortcuts()
    return { ok: false, error: 'Система не приняла эту комбинацию' }
  }

  broadcastState()
  queueSaveState()
  return { ok: true, accelerator }
}

function mergeSettingsPatch(patch) {
  if (patch.needsDecayMultiplier !== undefined) {
    desktopState.settings.needsDecayMultiplier = clamp(Number(patch.needsDecayMultiplier) || 1, 0.25, 3)
  }

  if (patch.chaosEnabled !== undefined) {
    desktopState.settings.chaosEnabled = Boolean(patch.chaosEnabled)
  }

  if (patch.chaosIntensity) {
    desktopState.settings.chaosIntensity = patch.chaosIntensity
  }

  if (patch.pomodoro) {
    if (patch.pomodoro.enabled !== undefined) {
      desktopState.settings.pomodoro.enabled = Boolean(patch.pomodoro.enabled)
    }
    if (patch.pomodoro.autoStart !== undefined) {
      desktopState.settings.pomodoro.autoStart = Boolean(patch.pomodoro.autoStart)
    }
    if (patch.pomodoro.focusMinutes !== undefined) {
      desktopState.settings.pomodoro.focusMinutes = clamp(
        Math.round(Number(patch.pomodoro.focusMinutes) || 25),
        1,
        120,
      )
    }
    if (patch.pomodoro.breakMinutes !== undefined) {
      desktopState.settings.pomodoro.breakMinutes = clamp(
        Math.round(Number(patch.pomodoro.breakMinutes) || 5),
        1,
        60,
      )
    }
  }

  if (patch.codex) {
    if (patch.codex.enabled !== undefined) {
      desktopState.settings.codex.enabled = Boolean(patch.codex.enabled)
      desktopState.codex = readCodexState({ enabled: desktopState.settings.codex.enabled })
    }
  }

  syncPomodoroDurations()
  refreshChaosState()
  broadcastState()
  queueSaveState()
  return clone(desktopState)
}

function createOverlayWindow() {
  const display = screen.getPrimaryDisplay()
  const bounds = display.bounds

  overlayWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    hasShadow: false,
    fullscreenable: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  overlayWindow.setIgnoreMouseEvents(!desktopState.dragEnabled, { forward: true })
  overlayWindow.setAlwaysOnTop(true, 'screen-saver')

  overlayWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
    query: { desktop: '1' },
  })

  overlayWindow.webContents.once('did-finish-load', broadcastState)

  cursorTimer = setInterval(() => {
    const point = screen.getCursorScreenPoint()
    sendToPet('cursor-position', {
      x: point.x - bounds.x,
      y: point.y - bounds.y,
    })
  }, 33)
}

function createPanelWindow() {
  panelWindow = new BrowserWindow({
    width: PANEL_WIDTH,
    height: PANEL_HEIGHT,
    frame: false,
    show: false,
    resizable: false,
    skipTaskbar: true,
    backgroundColor: '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  panelWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), {
    query: { panel: '1' },
  })

  panelWindow.webContents.once('did-finish-load', broadcastState)
  panelWindow.on('blur', () => {
    if (panelPinned) return
    if (panelWindow && !panelWindow.isDestroyed()) panelWindow.hide()
  })
}

function showPanelWindow() {
  if (!panelWindow || panelWindow.isDestroyed()) createPanelWindow()

  const trayBounds = tray?.getBounds() ?? { x: 0, y: 0, width: PANEL_WIDTH, height: 0 }
  const display = screen.getDisplayNearestPoint({
    x: trayBounds.x + trayBounds.width / 2,
    y: trayBounds.y + trayBounds.height / 2,
  })
  const workArea = display.workArea
  const x = clamp(
    Math.round(trayBounds.x + trayBounds.width / 2 - PANEL_WIDTH / 2),
    workArea.x + 8,
    workArea.x + workArea.width - PANEL_WIDTH - 8,
  )
  const trayIsTop = trayBounds.y < workArea.y + workArea.height / 2
  const y = trayIsTop
    ? clamp(trayBounds.y + trayBounds.height + 8, workArea.y + 8, workArea.y + workArea.height - PANEL_HEIGHT - 8)
    : clamp(trayBounds.y - PANEL_HEIGHT - 8, workArea.y + 8, workArea.y + workArea.height - PANEL_HEIGHT - 8)

  panelWindow.setPosition(x, y, false)
  panelWindow.show()
  panelWindow.focus()
  broadcastState()
}

function togglePanelWindow() {
  if (panelWindow && panelWindow.isVisible()) {
    panelWindow.hide()
    return
  }

  showPanelWindow()
}

function makePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])

  function chunk(type, data) {
    const typeBuffer = Buffer.from(type)
    const length = Buffer.alloc(4)
    length.writeUInt32BE(data.length)
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])))
    return Buffer.concat([length, typeBuffer, data, crc])
  }

  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6

  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (width * 4 + 1)
    raw[rowStart] = 0
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4)
  }

  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function crc32(buffer) {
  let crc = -1
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i]
    for (let j = 0; j < 8; j += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return (crc ^ -1) >>> 0
}

function createFallbackTrayIcon() {
  const size = 32
  const pixels = Buffer.alloc(size * size * 4)
  const rows = [
    '................................',
    '................................',
    '......bb............bb..........',
    '.....bggb..........bggb.........',
    '....bggggbbbbbbbbbbggggb........',
    '....bggggggggggggggggggb........',
    '...bgggbggggggggggggbgggb.......',
    '...bgggbggggggggggggbgggb.......',
    '...bgggggggddgggggggggggb.......',
    '....bggggggggggggggggggb........',
    '....bbbbggggggggggggbbbb........',
    '.......bggggggggggggb...........',
    '.......bggggggggggggb...........',
    '.......bggggddggggggb....bb.....',
    '.......bggggddggggggbbbbggb.....',
    '.......bgggggggggggggggggb......',
    '.......bbggggggggggggggbb.......',
    '.........bbbbbbbbbbbbbb.........',
    '...........bb......bb...........',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
    '................................',
  ]
  const colors = {
    b: [17, 17, 17, 255],
    g: [199, 199, 199, 255],
    d: [119, 119, 119, 255],
    '.': [0, 0, 0, 0],
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const color = colors[rows[y][x]] ?? colors['.']
      const index = (y * size + x) * 4
      pixels[index] = color[0]
      pixels[index + 1] = color[1]
      pixels[index + 2] = color[2]
      pixels[index + 3] = color[3]
    }
  }

  return nativeImage.createFromBuffer(makePng(size, size, pixels))
}

function createTrayIcon() {
  const iconPath = path.join(__dirname, '..', 'public', 'tray-cat.svg')
  const icon = nativeImage.createFromPath(iconPath)

  if (!icon.isEmpty()) return icon.resize({ width: 16, height: 16 })

  return createFallbackTrayIcon().resize({ width: 16, height: 16 })
}

function createTray() {
  tray = new Tray(createTrayIcon())
  tray.setToolTip('Pixel Cat Companion')
  tray.on('click', togglePanelWindow)
  tray.on('right-click', togglePanelWindow)
}

function setupIpc() {
  ipcMain.handle('desktop:get-state', () => clone(desktopState))
  ipcMain.handle('desktop:set-mode', (_event, mode) => performAction(mode))
  ipcMain.handle('desktop:perform-action', (_event, action) => performAction(action))
  ipcMain.handle('desktop:update-settings', (_event, patch) => mergeSettingsPatch(patch ?? {}))
  ipcMain.handle('desktop:update-position', (_event, position) => updatePetPosition(position))
  ipcMain.handle('desktop:capture-shortcut', (_event, action, accelerator) =>
    setShortcut(action, accelerator),
  )
  ipcMain.handle('desktop:toggle-pin-panel', () => {
    panelPinned = !panelPinned
    if (panelWindow && !panelWindow.isDestroyed()) {
      panelWindow.setAlwaysOnTop(panelPinned)
      panelWindow.setResizable(panelPinned)
    }
    return { pinned: panelPinned }
  })
}

function startTimers() {
  needsTimer = setInterval(tickNeeds, 10000)
  pomodoroTimer = setInterval(tickPomodoro, 1000)
  idleTimer = setInterval(tickIdle, 1000)
  statsTimer = setInterval(tickStatsAndBroadcast, 1000)
  tickCodex()
  codexTimer = setInterval(tickCodex, 1000)
}

app.whenReady().then(() => {
  loadState()
  setupIpc()
  createOverlayWindow()
  createPanelWindow()
  createTray()
  registerShortcuts()
  startTimers()

  app.on('activate', () => {
    if (!overlayWindow || overlayWindow.isDestroyed()) createOverlayWindow()
  })
})

app.on('window-all-closed', () => {})

app.on('before-quit', () => {
  if (cursorTimer) clearInterval(cursorTimer)
  if (idleTimer) clearInterval(idleTimer)
  if (needsTimer) clearInterval(needsTimer)
  if (pomodoroTimer) clearInterval(pomodoroTimer)
  if (statsTimer) clearInterval(statsTimer)
  if (codexTimer) clearInterval(codexTimer)
  if (saveTimer) clearTimeout(saveTimer)
  globalShortcut.unregisterAll()
  saveStateNow()
})
