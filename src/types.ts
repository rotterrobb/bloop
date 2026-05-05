export type CatMode = 'roam' | 'play' | 'sleep' | 'work' | 'lounge' | 'annoy'

export type SpeechTone = 'idle' | 'happy' | 'event'
export type CatExpression = 'neutral' | 'happy'
export type Point = { x: number; y: number }

export type CatAction =
  | 'roam'
  | 'play'
  | 'sleep'
  | 'work'
  | 'lounge'
  | 'toggleDrag'
  | 'showPanel'
  | 'pet'
  | 'treat'
  | 'pomodoroStartPause'
  | 'pomodoroSkip'
  | 'pomodoroReset'

export type NeedsState = {
  happiness: number
  energy: number
  fullness: number
  updatedAt: number
}

export type PomodoroPhase = 'idle' | 'focus' | 'break'

export type PomodoroState = {
  phase: PomodoroPhase
  remainingSeconds: number
  focusMinutes: number
  breakMinutes: number
  running: boolean
  cyclesCompleted: number
}

export type DesktopStats = {
  firstLaunchedAt: number
  currentRunStartedAt: number
  launches: number
  totalRunSeconds: number
  workSeconds: number
  activeDays: Record<string, number>
}

export type CodexSessionStatus = 'active' | 'thinking' | 'command' | 'done' | 'idle' | 'error'

export type CodexSessionSummary = {
  id: string
  title: string
  updatedAt: number
  status: CodexSessionStatus
  lastEvent: string
  eventAt: number
}

export type DesktopCodexState = {
  enabled: boolean
  status: CodexSessionStatus
  updatedAt: number
  activeSessionId: string | null
  freshCount: number
  activeCount: number
  sessions: CodexSessionSummary[]
  error: string | null
}

export type ChaosIntensity = 'soft' | 'playful' | 'feral'

export type DesktopSettings = {
  keybindings: Record<CatAction, string>
  needsDecayMultiplier: number
  chaosEnabled: boolean
  chaosIntensity: ChaosIntensity
  pomodoro: {
    enabled: boolean
    autoStart: boolean
    focusMinutes: number
    breakMinutes: number
  }
  codex: {
    enabled: boolean
  }
}

export type DesktopState = {
  mode: CatMode
  dragEnabled: boolean
  chaosActive: boolean
  position: Point
  needs: NeedsState
  pomodoro: PomodoroState
  stats: DesktopStats
  codex: DesktopCodexState
  settings: DesktopSettings
}

export type DesktopSettingsPatch = Partial<
  Omit<DesktopSettings, 'keybindings' | 'pomodoro'>
> & {
  keybindings?: Partial<Record<CatAction, string>>
  pomodoro?: Partial<DesktopSettings['pomodoro']>
  codex?: Partial<DesktopSettings['codex']>
}

export type DesktopActionEvent = {
  action:
    | CatAction
    | 'chaos'
    | 'pomodoroBreak'
    | 'pomodoroFocus'
    | 'pomodoroPaused'
    | 'pomodoroReset'
  message?: string
}

export type ShortcutCaptureResult =
  | { ok: true; accelerator: string }
  | { ok: false; error: string }

export type CritterDesktopApi = {
  isDesktop: true
  getDesktopState(): Promise<DesktopState>
  onCursorPosition(callback: (point: Point) => void): () => void
  onMode(callback: (mode: CatMode) => void): () => void
  onDragMode(callback: (enabled: boolean) => void): () => void
  onSystemIdle(callback: (seconds: number) => void): () => void
  onDesktopState(callback: (state: DesktopState) => void): () => void
  onDesktopAction(callback: (event: DesktopActionEvent) => void): () => void
  setMode(mode: CatMode): Promise<{ ok: boolean }>
  performAction(action: CatAction): Promise<{ ok: boolean; reason?: string }>
  updateSettings(patch: DesktopSettingsPatch): Promise<DesktopState>
  updatePosition(position: Point): Promise<{ ok: boolean }>
  captureShortcut(action: CatAction, accelerator: string): Promise<ShortcutCaptureResult>
  togglePinPanel(): Promise<{ pinned: boolean }>
}
