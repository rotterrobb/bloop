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
import type { CatExpression, CatMode, Point } from '../types'
import { clampPosition, pickRandom } from '../utils'

const WORK_LINES = ['typing...', 'ship it?', 'debugging', 'busy']
const LOUNGE_LINES = ['important', 'hmm', 'meeting', 'boss mode']
const WORK_YELL = 'ЗА РАБОТУ!!!'

function getRoamTarget(): Point {
  return {
    x: 60 + Math.random() * Math.max(window.innerWidth - DESKTOP_CAT_WIDTH - 120, 40),
    y: 60 + Math.random() * Math.max(window.innerHeight - DESKTOP_CAT_HEIGHT - 160, 80),
  }
}

export function DesktopPet() {
  const [position, setPosition] = useState<Point>({ x: 120, y: 180 })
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
  const modeRef = useRef<CatMode>('roam')
  const dragEnabledRef = useRef(false)
  const isDraggingRef = useRef(false)
  const cursorRef = useRef<Point>({
    x: window.innerWidth / 2,
    y: window.innerHeight / 2,
  })
  const dragOffsetRef = useRef<Point>({ x: 0, y: 0 })
  const dragStartRef = useRef<Point>({ x: 0, y: 0 })
  const dragMovedRef = useRef(false)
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
    const maxY = Math.max(window.innerHeight - DESKTOP_CAT_HEIGHT - 48, 28)

    modeRef.current = 'lounge'
    setPinnedAfterDrag(false)
    setPosition({ x: window.innerWidth / 2 - DESKTOP_CAT_WIDTH / 2, y: maxY - 30 })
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

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    dragEnabledRef.current = dragEnabled
  }, [dragEnabled])

  useEffect(() => {
    isDraggingRef.current = isDragging
  }, [isDragging])

  useEffect(() => {
    const removeCursorListener = window.critterDesktop?.onCursorPosition((point) => {
      cursorRef.current = point
    })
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
    const removeIdleListener = window.critterDesktop?.onSystemIdle((seconds) => {
      if (isDraggingRef.current || dragEnabledRef.current) return

      const canNag = modeRef.current === 'roam' || modeRef.current === 'play'

      if (seconds >= 45 && canNag) {
        modeRef.current = 'annoy'
        setPinnedAfterDrag(false)
        setMode('annoy')
        setSpeech(WORK_YELL)
        return
      }

      if (seconds < 3 && modeRef.current === 'annoy') {
        modeRef.current = 'roam'
        setMode('roam')
        setSpeech('hmph')
      }
    })

    return () => {
      removeCursorListener?.()
      removeModeListener?.()
      removeDragModeListener?.()
      removeIdleListener?.()
    }
  }, [triggerLounge])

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

  useEffect(() => {
    let animationFrame = 0
    let lastTime = performance.now()

    const tick = (time: number) => {
      const delta = Math.min(time - lastTime, 32)
      lastTime = time

      setPosition((currentPosition) => {
        if (isDragging || pinnedAfterDrag) return currentPosition

        const maxX = Math.max(window.innerWidth - DESKTOP_CAT_WIDTH - 28, 28)
        const maxY = Math.max(window.innerHeight - DESKTOP_CAT_HEIGHT - 48, 28)
        const sleepTarget = { x: maxX - 48, y: maxY - 10 }
        const workTarget = { x: 86, y: maxY - 18 }
        const loungeTarget = { x: window.innerWidth / 2 - DESKTOP_CAT_WIDTH / 2, y: maxY - 30 }

        let target = targetRef.current
        if (mode === 'play') {
          target = {
            x: cursorRef.current.x - DESKTOP_CAT_WIDTH / 2,
            y: cursorRef.current.y - DESKTOP_CAT_HEIGHT / 2,
          }
        } else if (mode === 'annoy') {
          target = {
            x: cursorRef.current.x - DESKTOP_CAT_WIDTH / 2,
            y: cursorRef.current.y - DESKTOP_CAT_HEIGHT - 18,
          }
        } else if (mode === 'sleep') {
          target = sleepTarget
        } else if (mode === 'work') {
          target = workTarget
        } else if (mode === 'lounge') {
          target = loungeTarget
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

        if (mode === 'work' && distance < 10) {
          setDirection(1)
          setSpeech('typing...')
          return currentPosition
        }

        if (mode === 'sleep' && distance < 10) {
          setSpeech('zzz...')
          return currentPosition
        }

        if (mode === 'lounge' && distance < 12) {
          setDirection(1)
          if (!materializing) setSpeech('important')
          return currentPosition
        }

        if (mode === 'annoy' && distance < 18) {
          setSpeech(WORK_YELL)
          return currentPosition
        }

        const speed =
          mode === 'play'
            ? 0.38
            : mode === 'annoy'
              ? 0.42
              : mode === 'sleep'
                ? 0.16
                : mode === 'work' || mode === 'lounge'
                  ? 0.18
                  : 0.2
        const step = Math.min(distance, speed * delta)
        const nextDirection = dx >= 0 ? 1 : -1
        setDirection((currentDirection) =>
          currentDirection === nextDirection ? currentDirection : nextDirection,
        )

        return {
          x: clampPosition(currentPosition.x + (dx / distance) * step, 0, maxX),
          y: clampPosition(currentPosition.y + (dy / distance) * step, 0, maxY),
        }
      })

      animationFrame = requestAnimationFrame(tick)
    }

    animationFrame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(animationFrame)
  }, [isDragging, materializing, mode, pinnedAfterDrag])

  const cheerCat = () => {
    if (mode === 'sleep') return
    setExpression('happy')
    setHeartBurst((currentBurst) => currentBurst + 1)
    setSpeech(mode === 'work' ? 'prr-ductive' : 'yay!')

    if (expressionTimerRef.current) window.clearTimeout(expressionTimerRef.current)
    expressionTimerRef.current = window.setTimeout(() => {
      setExpression('neutral')
    }, 1800)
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

    setPosition({
      x: clampPosition(
        event.clientX - dragOffsetRef.current.x,
        0,
        window.innerWidth - DESKTOP_CAT_WIDTH - 28,
      ),
      y: clampPosition(
        event.clientY - dragOffsetRef.current.y,
        0,
        window.innerHeight - DESKTOP_CAT_HEIGHT - 48,
      ),
    })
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
