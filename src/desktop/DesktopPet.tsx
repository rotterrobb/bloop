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
import { CritterSprite } from '../components/CritterSprite'
import type { CatExpression, CatMode, DesktopActionEvent, DesktopState, Point } from '../types'
import { clampPosition, pickRandom } from '../utils'

const WORK_LINES = ['typing...', 'ship it?', 'debugging', 'busy']
const LOUNGE_LINES = ['important', 'hmm', 'meeting', 'boss mode']
const WORK_YELL = 'ЗА РАБОТУ!!!'

const AUTO_EDGE_MARGIN = 24
const AUTO_BOTTOM_MARGIN = 24
const DRAG_EDGE_MARGIN = 4
const DRAG_BOTTOM_MARGIN = 4
const DEFAULT_PET_POSITION: Point = { x: 120, y: 180 }

function formatShortTime(totalSeconds: number) {
  const minutes = Math.floor(Math.max(0, totalSeconds) / 60)
  const seconds = Math.max(0, totalSeconds) % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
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
  const [position, setPosition] = useState<Point>(DEFAULT_PET_POSITION)
  const [mode, setMode] = useState<CatMode>('roam')
  const [direction, setDirection] = useState<1 | -1>(1)
  const [frame, setFrame] = useState(0)
  const [speech, setSpeech] = useState('hello')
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
    setSpeech('poof')
    setMaterializing(true)

    if (materializeTimerRef.current) window.clearTimeout(materializeTimerRef.current)
    materializeTimerRef.current = window.setTimeout(() => {
      setMaterializing(false)
      setSpeech('important')
    }, 1100)
  }, [])

  const showHappyReaction = useCallback(
    (message = mode === 'work' ? 'prr-ductive' : 'yay!') => {
      if (mode === 'sleep') return
      setExpression('happy')
      setHeartBurst((currentBurst) => currentBurst + 1)
      setSpeech(message)

      if (expressionTimerRef.current) window.clearTimeout(expressionTimerRef.current)
      expressionTimerRef.current = window.setTimeout(() => {
        setExpression('neutral')
      }, 1800)
    },
    [mode],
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
        setSpeech(event.message ?? 'break time!')
        triggerLounge()
        return
      }

      if (event.action === 'pomodoroFocus') {
        setSpeech(event.message ?? 'focus time')
        return
      }

      if (event.action === 'pomodoroPaused' || event.action === 'pomodoroReset') {
        setSpeech(event.message ?? 'timer ok')
        return
      }

      if (event.action === 'chaos') {
        setExpression('neutral')
        setSpeech(event.message ?? WORK_YELL)
      }
    },
    [showHappyReaction, triggerLounge],
  )

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    const removeCursorListener = window.critterDesktop?.onCursorPosition((point) => {
      cursorRef.current = point
    })
    const removeStateListener = window.critterDesktop?.onDesktopState((nextState) => {
      const currentMode = modeRef.current

      setDesktopState(nextState)
      setDragEnabled(nextState.dragEnabled)
      if (!restoredPositionRef.current) {
        const restoredPosition = clampSavedPosition(nextState.position)
        positionRef.current = restoredPosition
        lastSavedPositionRef.current = restoredPosition
        setPosition(restoredPosition)
        restoredPositionRef.current = true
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
        setSpeech('work mode')
      }

      if (nextState.chaosActive && nextState.mode === 'annoy') {
        setSpeech(WORK_YELL)
      }
    })
    const removeActionListener = window.critterDesktop?.onDesktopAction(handleDesktopAction)
    const removeModeListener = window.critterDesktop?.onMode((nextMode) => {
      if (nextMode === 'lounge') {
        triggerLounge()
        return
      }

      modeRef.current = nextMode
      setMode(nextMode)
      setPinnedAfterDrag(false)
      setSpeech(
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
      setSpeech(enabled ? 'drag me' : 'ok')
    })

    return () => {
      removeCursorListener?.()
      removeStateListener?.()
      removeActionListener?.()
      removeModeListener?.()
      removeDragModeListener?.()
    }
  }, [handleDesktopAction, triggerLounge])

  useEffect(() => {
    if (!window.critterDesktop) return

    const interval = window.setInterval(() => {
      const nextPosition = positionRef.current
      const lastPosition = lastSavedPositionRef.current
      if (Math.hypot(nextPosition.x - lastPosition.x, nextPosition.y - lastPosition.y) < 1) return

      lastSavedPositionRef.current = nextPosition
      void window.critterDesktop?.updatePosition(nextPosition)
    }, 5000)

    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    const interval = window.setInterval(() => {
      setFrame((currentFrame) => (currentFrame + 1) % CAT_FRAMES.length)
    }, mode === 'play' ? 95 : mode === 'work' ? 220 : 150)

    return () => window.clearInterval(interval)
  }, [mode])

  useEffect(() => {
    if (mode !== 'work' && mode !== 'lounge') return

    const lines = mode === 'lounge' ? LOUNGE_LINES : WORK_LINES
    const interval = window.setInterval(() => {
      if (isDragging) return
      setSpeech(pickRandom(lines))
    }, 14000)

    return () => window.clearInterval(interval)
  }, [isDragging, mode])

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
        if (mode === 'play') {
          target = {
            x: cursorRef.current.x - DESKTOP_CAT_WIDTH / 2,
            y: cursorRef.current.y - DESKTOP_CAT_HEIGHT / 2,
          }
        } else if (mode === 'annoy') {
          target = desktopState?.chaosActive
            ? targetRef.current
            : {
                x: cursorRef.current.x - DESKTOP_CAT_WIDTH / 2,
                y: cursorRef.current.y - DESKTOP_CAT_HEIGHT - 18,
              }
        } else if (mode === 'sleep') {
          target = sleepTarget
        } else if (mode === 'work') {
          return currentPosition
        } else if (mode === 'lounge') {
          return currentPosition
        }

        const dx = target.x - currentPosition.x
        const dy = target.y - currentPosition.y
        const distance = Math.hypot(dx, dy)

        if (distance < 1) return currentPosition

        if (mode === 'roam' && distance < 18) {
          targetRef.current = getRoamTarget()
          setSpeech(Math.random() > 0.5 ? 'hmm' : 'patrol')
          return currentPosition
        }

        if (mode === 'sleep' && distance < 10) {
          setSpeech('zzz...')
          return currentPosition
        }

        if (mode === 'annoy' && distance < 18) {
          if (desktopState?.chaosActive) targetRef.current = getRoamTarget()
          setSpeech(WORK_YELL)
          return currentPosition
        }

        const speed =
          mode === 'play'
            ? 0.38
            : mode === 'annoy'
              ? chaosIntensity === 'feral'
                ? 0.64
                : chaosIntensity === 'soft'
                  ? 0.32
                  : 0.48
              : mode === 'sleep'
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
  }, [chaosIntensity, desktopState?.chaosActive, isDragging, materializing, mode, pinnedAfterDrag])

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
    setSpeech('wheee')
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
    setSpeech('placed')
    lastSavedPositionRef.current = positionRef.current
    void window.critterDesktop?.updatePosition(positionRef.current)
  }

  return (
    <main className="desktop-pet-shell" aria-label="Desktop pixel cat overlay">
      <CritterSprite
        className={`cat-runner desktop-cat cat-mode-${mode} cat-dir-${
          direction === 1 ? 'right' : 'left'
        } ${dragEnabled ? 'desktop-cat-draggable' : ''} ${
          pinnedAfterDrag ? 'desktop-cat-pinned' : ''
        } ${materializing ? 'cat-materializing' : ''}`}
        direction={direction}
        expression={expression}
        frame={frame}
        heartBurst={heartBurst}
        materializing={materializing}
        mode={mode}
        onPointerCancel={stopDrag}
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={stopDrag}
        speechText={speech}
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
