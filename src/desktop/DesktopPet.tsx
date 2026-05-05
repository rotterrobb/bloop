import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent,
} from 'react'
import {
  CAT_FRAMES,
  DESKTOP_CAT_HEIGHT,
  DESKTOP_CAT_SCALE,
  DESKTOP_CAT_WIDTH,
} from '../catFrames'
import { CritterSprite, type CodexWidgetProps } from '../components/CritterSprite'
import type {
  CatExpression,
  CatMode,
  CodexSessionStatus,
  DesktopCodexState,
  DesktopActionEvent,
  DesktopState,
  Point,
} from '../types'
import { clampPosition, pickRandom } from '../utils'

const WORK_LINES = ['typing...', 'ship it?', 'debugging', 'busy']
const LOUNGE_LINES = ['important', 'hmm', 'meeting', 'boss mode']
const WORK_YELL = 'ЗА РАБОТУ!!!'

const AUTO_EDGE_MARGIN = 24
const AUTO_BOTTOM_MARGIN = 24
const DRAG_EDGE_MARGIN = 4
const DRAG_BOTTOM_MARGIN = 4
const DEFAULT_PET_POSITION: Point = { x: 120, y: 180 }
const DEMO_CODEX_NOW = Date.now()
const DEMO_CODEX_STATE: DesktopCodexState = {
  enabled: true,
  status: 'thinking',
  updatedAt: DEMO_CODEX_NOW,
  activeSessionId: 'demo-codex-session',
  freshCount: 3,
  activeCount: 1,
  error: null,
  sessions: [
    {
      id: 'demo-codex-session',
      title: 'Добавить интеграцию питомца',
      updatedAt: DEMO_CODEX_NOW,
      status: 'thinking',
      lastEvent: 'думает',
      eventAt: DEMO_CODEX_NOW,
    },
    {
      id: 'demo-codex-build',
      title: 'Проверить desktop UI',
      updatedAt: DEMO_CODEX_NOW - 8 * 60 * 1000,
      status: 'done',
      lastEvent: 'команда завершилась: npm.cmd run build',
      eventAt: DEMO_CODEX_NOW - 8 * 60 * 1000,
    },
  ],
}

function formatShortTime(totalSeconds: number) {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60)
  const seconds = Math.max(0, totalSeconds) % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function getCodexStatusLabel(status: CodexSessionStatus) {
  if (status === 'thinking') return 'thinking'
  if (status === 'command') return 'command'
  if (status === 'done') return 'done'
  if (status === 'active') return 'active'
  if (status === 'error') return 'offline'
  return 'idle'
}

function getCodexSpeech(status: CodexSessionStatus) {
  if (status === 'thinking') return 'thinking...'
  if (status === 'command') return 'running'
  if (status === 'done') return 'ready!'
  if (status === 'active') return 'vibecoding'
  return undefined
}

function isCodexWorkStatus(status: CodexSessionStatus | undefined) {
  return status === 'active' || status === 'thinking' || status === 'command'
}

function buildCodexWidget(codex: DesktopCodexState | undefined): CodexWidgetProps | undefined {
  if (!codex?.enabled || codex.status === 'idle' || codex.status === 'error') return undefined

  const activeSession =
    codex.sessions.find((session) => session.id === codex.activeSessionId) ?? codex.sessions[0]

  if (!activeSession) return undefined

  return {
    title: activeSession.title,
    status: `codex ${getCodexStatusLabel(activeSession.status)}`,
    detail: activeSession.lastEvent,
    countLabel:
      activeSession.status === 'done' ? 'done' : `${Math.max(codex.activeCount, 1)} active`,
  }
}

function getRoamTarget(): Point {
  return {
    x:
      AUTO_EDGE_MARGIN +
      Math.random() *
        Math.max(window.innerWidth - DESKTOP_CAT_WIDTH - AUTO_EDGE_MARGIN * 2, 40),
    y:
      AUTO_EDGE_MARGIN +
      Math.random() *
        Math.max(window.innerHeight - DESKTOP_CAT_HEIGHT - AUTO_EDGE_MARGIN - 96, 80),
  }
}

function getDesktopLimits(bottomMargin = AUTO_BOTTOM_MARGIN) {
  return {
    maxX: Math.max(window.innerWidth - DESKTOP_CAT_WIDTH - AUTO_EDGE_MARGIN, AUTO_EDGE_MARGIN),
    maxY: Math.max(window.innerHeight - DESKTOP_CAT_HEIGHT - bottomMargin, AUTO_EDGE_MARGIN),
  }
}

function getDragLimits() {
  return {
    maxX: Math.max(window.innerWidth - DESKTOP_CAT_WIDTH - DRAG_EDGE_MARGIN, DRAG_EDGE_MARGIN),
    maxY: Math.max(window.innerHeight - DESKTOP_CAT_HEIGHT - DRAG_BOTTOM_MARGIN, DRAG_EDGE_MARGIN),
  }
}

function clampSavedPosition(position: Point) {
  const { maxX, maxY } = getDesktopLimits()

  return {
    x: clampPosition(position.x, 0, maxX),
    y: clampPosition(position.y, 0, maxY),
  }
}

export function DesktopPet() {
  const [readyToRender, setReadyToRender] = useState(() => !window.critterDesktop)
  const [position, setPosition] = useState<Point>(DEFAULT_PET_POSITION)
  const [mode, setMode] = useState<CatMode>('roam')
  const [direction, setDirection] = useState<1 | -1>(1)
  const [frame, setFrame] = useState(0)
  const [speech, setSpeechRaw] = useState('hello')
  const [speechKey, setSpeechKey] = useState(0)

  const say = useCallback((text: string) => {
    setSpeechRaw(text)
    setSpeechKey((k) => k + 1)
  }, [])
  const [expression, setExpression] = useState<CatExpression>('neutral')
  const [heartBurst, setHeartBurst] = useState(0)
  const [materializing, setMaterializing] = useState(false)
  const [dragEnabled, setDragEnabled] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [pinnedAfterDrag, setPinnedAfterDrag] = useState(false)
  const [desktopState, setDesktopState] = useState<DesktopState | null>(null)
  const modeRef = useRef<CatMode>('roam')
  const cursorRef = useRef<Point>({
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  })
  const dragOffsetRef = useRef<Point>({ x: 0, y: 0 })
  const dragStartRef = useRef<Point>({ x: 0, y: 0 })
  const dragMovedRef = useRef(false)
  const positionRef = useRef<Point>(DEFAULT_PET_POSITION)
  const lastSavedPositionRef = useRef<Point>(DEFAULT_PET_POSITION)
  const restoredPositionRef = useRef(false)
  const expressionTimerRef = useRef<number | undefined>(undefined)
  const materializeTimerRef = useRef<number | undefined>(undefined)
  const targetRef = useRef<Point>(getRoamTarget())

  useEffect(() => {
    document.documentElement.classList.add('desktop-mode')
    document.body.classList.add('desktop-mode')

    return () => {
      if (expressionTimerRef.current) window.clearTimeout(expressionTimerRef.current)
      if (materializeTimerRef.current) window.clearTimeout(materializeTimerRef.current)
      document.documentElement.classList.remove('desktop-mode')
      document.body.classList.remove('desktop-mode')
    }
  }, [])

  const triggerLounge = useCallback(() => {
    modeRef.current = 'lounge'
    setPinnedAfterDrag(false)
    setMode('lounge')
    setDirection(1)
    setFrame(0)
    setExpression('neutral')
    say('poof')
    setMaterializing(true)

    if (materializeTimerRef.current) window.clearTimeout(materializeTimerRef.current)
    materializeTimerRef.current = window.setTimeout(() => {
      setMaterializing(false)
      say('important')
    }, 1100)
  }, [say])

  const showHappyReaction = useCallback(
    (message = mode === 'work' ? 'prr-ductive' : 'yay!') => {
      if (mode === 'sleep') return
      setExpression('happy')
      setHeartBurst((currentBurst) => currentBurst + 1)
      say(message)

      if (expressionTimerRef.current) window.clearTimeout(expressionTimerRef.current)
      expressionTimerRef.current = window.setTimeout(() => {
        setExpression('neutral')
      }, 1800)
    },
    [mode, say],
  )

  const handleDesktopAction = useCallback(
    (event: DesktopActionEvent) => {
      if (event.action === 'pet') {
        showHappyReaction(event.message ?? 'prr')
        return
      }

      if (event.action === 'treat') {
        showHappyReaction(event.message ?? 'cronch')
        return
      }

      if (event.action === 'pomodoroBreak') {
        say(event.message ?? 'break time!')
        triggerLounge()
        return
      }

      if (event.action === 'pomodoroFocus') {
        say(event.message ?? 'focus time')
        return
      }

      if (event.action === 'pomodoroPaused' || event.action === 'pomodoroReset') {
        say(event.message ?? 'timer ok')
        return
      }

      if (event.action === 'chaos') {
        setExpression('neutral')
        say(event.message ?? WORK_YELL)
      }
    },
    [say, showHappyReaction, triggerLounge],
  )

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  const applyDesktopState = useCallback(
    (nextState: DesktopState) => {
      const currentMode = modeRef.current

      setDesktopState(nextState)
      setDragEnabled(nextState.dragEnabled)
      if (!restoredPositionRef.current) {
        const restoredPosition = clampSavedPosition(nextState.position)
        positionRef.current = restoredPosition
        lastSavedPositionRef.current = restoredPosition
        setPosition(restoredPosition)
        restoredPositionRef.current = true
        setReadyToRender(true)
      }

      if (nextState.mode === 'lounge' && currentMode !== 'lounge') {
        triggerLounge()
        return
      }

      modeRef.current = nextState.mode
      setMode(nextState.mode)
      if (!nextState.dragEnabled) setIsDragging(false)
      if (nextState.mode !== 'annoy') setPinnedAfterDrag(false)

      if (nextState.mode === 'work' && currentMode !== 'work') {
        say('work mode')
      }

      if (nextState.chaosActive && nextState.mode === 'annoy') {
        say(WORK_YELL)
      }
    },
    [say, triggerLounge],
  )

  useEffect(() => {
    let mounted = true
    const removeCursorListener = window.critterDesktop?.onCursorPosition((point) => {
      cursorRef.current = point
    })
    if (window.critterDesktop) {
      void window.critterDesktop
        .getDesktopState()
        .then((nextState) => {
          if (mounted) applyDesktopState(nextState)
        })
        .catch(() => {
          if (mounted) setReadyToRender(true)
        })
    }
    const removeStateListener = window.critterDesktop?.onDesktopState(applyDesktopState)
    const removeActionListener = window.critterDesktop?.onDesktopAction(handleDesktopAction)
    const removeModeListener = window.critterDesktop?.onMode((nextMode) => {
      if (nextMode === 'lounge') {
        triggerLounge()
        return
      }

      modeRef.current = nextMode
      setMode(nextMode)
      setPinnedAfterDrag(false)
      say(
        nextMode === 'play'
          ? 'cursor?'
          : nextMode === 'sleep'
            ? 'sleep spot'
            : nextMode === 'work'
              ? 'work mode'
              : nextMode === 'annoy'
                ? WORK_YELL
                : 'wander',
      )
    })
    const removeDragModeListener = window.critterDesktop?.onDragMode((enabled) => {
      setDragEnabled(enabled)
      setIsDragging(false)
      say(enabled ? 'drag me' : 'ok')
    })

    return () => {
      mounted = false
      removeCursorListener?.()
      removeStateListener?.()
      removeActionListener?.()
      removeModeListener?.()
      removeDragModeListener?.()
    }
  }, [applyDesktopState, handleDesktopAction, say, triggerLounge])

  useEffect(() => {
    if (!window.critterDesktop) return

    const interval = window.setInterval(() => {
      if (!restoredPositionRef.current) return
      const nextPosition = positionRef.current
      const lastPosition = lastSavedPositionRef.current
      if (Math.hypot(nextPosition.x - lastPosition.x, nextPosition.y - lastPosition.y) < 1) return

      lastSavedPositionRef.current = nextPosition
      void window.critterDesktop?.updatePosition(nextPosition)
    }, 5000)

    return () => window.clearInterval(interval)
  }, [])

  const codex = desktopState?.codex ?? (!window.critterDesktop ? DEMO_CODEX_STATE : undefined)
  const codexWidget = buildCodexWidget(codex)
  const codexSpeech = getCodexSpeech(codex?.status ?? 'idle')
  const codexIsWorking = codex?.enabled && isCodexWorkStatus(codex.status)
  const codexIsDone = codex?.enabled && codex.status === 'done'
  const visualMode: CatMode =
    mode === 'roam' && codexIsWorking ? 'work' : mode === 'roam' && codexIsDone ? 'lounge' : mode

  useEffect(() => {
    const interval = window.setInterval(() => {
      setFrame((currentFrame) => (currentFrame + 1) % CAT_FRAMES.length)
    }, visualMode === 'play' ? 95 : visualMode === 'work' ? 220 : 150)

    return () => window.clearInterval(interval)
  }, [visualMode])

  useEffect(() => {
    if (visualMode !== 'work' && visualMode !== 'lounge') return

    const lines = visualMode === 'lounge' ? LOUNGE_LINES : WORK_LINES
    const interval = window.setInterval(() => {
      if (isDragging) return
      say(pickRandom(lines))
    }, 14000)

    return () => window.clearInterval(interval)
  }, [isDragging, say, visualMode])

  const speechText = codexSpeech && !isDragging && mode === 'roam' ? codexSpeech : speech

  const chaosIntensity = desktopState?.settings.chaosIntensity ?? 'playful'
  const pomodoro = desktopState?.pomodoro
  const shouldShowTimer =
    pomodoro?.running &&
    ((pomodoro.phase === 'focus' && mode === 'work') ||
      (pomodoro.phase === 'break' && mode === 'lounge'))
  const timerText =
    pomodoro && shouldShowTimer
      ? `${pomodoro.phase === 'focus' ? 'work' : 'chill'} ${formatShortTime(
          pomodoro.remainingSeconds,
        )}`
      : undefined

  useEffect(() => {
    if (!readyToRender) return

    let animationFrame = 0
    let lastTime = performance.now()

    const tick = (time: number) => {
      const delta = Math.min(time - lastTime, 32)
      lastTime = time

      setPosition((currentPosition) => {
        if (isDragging || pinnedAfterDrag) return currentPosition

        const { maxX, maxY } = getDesktopLimits()
        const sleepTarget = { x: maxX - 48, y: maxY - 18 }

        let target = targetRef.current
        if (visualMode === 'play') {
          target = {
            x: cursorRef.current.x - DESKTOP_CAT_WIDTH / 2,
            y: cursorRef.current.y - DESKTOP_CAT_HEIGHT / 2,
          }
        } else if (visualMode === 'annoy') {
          target = desktopState?.chaosActive
            ? targetRef.current
            : {
                x: cursorRef.current.x - DESKTOP_CAT_WIDTH / 2,
                y: cursorRef.current.y - DESKTOP_CAT_HEIGHT - 18,
              }
        } else if (visualMode === 'sleep') {
          target = sleepTarget
        } else if (visualMode === 'work') {
          return currentPosition
        } else if (visualMode === 'lounge') {
          return currentPosition
        }

        const dx = target.x - currentPosition.x
        const dy = target.y - currentPosition.y
        const distance = Math.hypot(dx, dy)

        if (distance < 1) return currentPosition

        if (visualMode === 'roam' && distance < 18) {
          targetRef.current = getRoamTarget()
          say(Math.random() > 0.5 ? 'hmm' : 'patrol')
          return currentPosition
        }

        if (visualMode === 'sleep' && distance < 10) {
          say('zzz...')
          return currentPosition
        }

        if (visualMode === 'annoy' && distance < 18) {
          if (desktopState?.chaosActive) targetRef.current = getRoamTarget()
          say(WORK_YELL)
          return currentPosition
        }

        const speed =
          visualMode === 'play'
            ? 0.38
            : visualMode === 'annoy'
              ? chaosIntensity === 'feral'
                ? 0.64
                : chaosIntensity === 'soft'
                  ? 0.32
                  : 0.48
              : visualMode === 'sleep'
                ? 0.16
              : 0.2
        const step = Math.min(distance, speed * delta)
        const nextDirection = dx >= 0 ? 1 : -1
        setDirection((currentDirection) =>
          currentDirection === nextDirection ? currentDirection : nextDirection,
        )

        const nextPosition = {
          x: clampPosition(currentPosition.x + (dx / distance) * step, 0, maxX),
          y: clampPosition(currentPosition.y + (dy / distance) * step, 0, maxY),
        }
        positionRef.current = nextPosition
        return nextPosition
      })

      animationFrame = requestAnimationFrame(tick)
    }

    animationFrame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(animationFrame)
  }, [
    chaosIntensity,
    desktopState?.chaosActive,
    isDragging,
    materializing,
    pinnedAfterDrag,
    readyToRender,
    say,
    visualMode,
  ])

  const cheerCat = () => {
    showHappyReaction()
  }

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragEnabled) return
    event.currentTarget.setPointerCapture(event.pointerId)
    dragStartRef.current = { x: event.clientX, y: event.clientY }
    dragMovedRef.current = false
    dragOffsetRef.current = {
      x: event.clientX - position.x,
      y: event.clientY - position.y,
    }
    setIsDragging(true)
    setPinnedAfterDrag(false)
    say('wheee')
  }

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragEnabled || !isDragging) return

    if (
      Math.hypot(event.clientX - dragStartRef.current.x, event.clientY - dragStartRef.current.y) >
      5
    ) {
      dragMovedRef.current = true
    }

    const { maxX, maxY } = getDragLimits()

    const nextPosition = {
      x: clampPosition(
        event.clientX - dragOffsetRef.current.x,
        DRAG_EDGE_MARGIN,
        maxX,
      ),
      y: clampPosition(
        event.clientY - dragOffsetRef.current.y,
        DRAG_EDGE_MARGIN,
        maxY,
      ),
    }

    positionRef.current = nextPosition
    setPosition(nextPosition)
  }

  const stopDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!dragEnabled) return
    event.currentTarget.releasePointerCapture(event.pointerId)
    setIsDragging(false)

    if (!dragMovedRef.current) {
      cheerCat()
      return
    }

    setPinnedAfterDrag(true)
    say('placed')
    lastSavedPositionRef.current = positionRef.current
    void window.critterDesktop?.updatePosition(positionRef.current)
  }

  if (!readyToRender) {
    return <main className="desktop-pet-shell" aria-label="Desktop pixel cat overlay" />
  }

  return (
    <main className="desktop-pet-shell" aria-label="Desktop pixel cat overlay">
      <CritterSprite
        className={`cat-runner desktop-cat cat-mode-${visualMode} cat-dir-${
          direction === 1 ? 'right' : 'left'
        } ${dragEnabled ? 'desktop-cat-draggable' : ''} ${
          pinnedAfterDrag ? 'desktop-cat-pinned' : ''
        } ${materializing ? 'cat-materializing' : ''}`}
        codexWidget={codexWidget}
        direction={direction}
        expression={expression}
        frame={frame}
        heartBurst={heartBurst}
        materializing={materializing}
        mode={visualMode}
        onPointerCancel={stopDrag}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={stopDrag}
        speechKey={speechKey}
        speechText={speechText}
        timerText={timerText}
        style={
          {
            '--desktop-cat-scale': DESKTOP_CAT_SCALE,
            transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(var(--desktop-cat-scale))`,
          } as CSSProperties
        }
      />
    </main>
  )
}
