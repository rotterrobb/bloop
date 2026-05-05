import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { BindsTab } from './panel/tabs/BindsTab'
import { NeedsTab } from './panel/tabs/NeedsTab'
import { PomodoroTab } from './panel/tabs/PomodoroTab'
import { SettingsTab } from './panel/tabs/SettingsTab'
import { StatsTab } from './panel/tabs/StatsTab'
import { useDesktopPanel } from './panel/useDesktopPanel'
import { MODE_LABELS, PANEL_TABS, TAB_LABELS, type PanelTab } from './panel/panelConstants'

const MIN_SCROLL_THUMB_HEIGHT = 34
const SCROLLBAR_EDGE_GAP = 16

type ScrollbarState = {
  visible: boolean
  thumbHeight: number
  thumbTop: number
}

export function DesktopPanel() {
  const [activeTab, setActiveTab] = useState<PanelTab>('needs')
  const [panelPinned, setPanelPinned] = useState(false)
  const bodyRef = useRef<HTMLElement | null>(null)
  const [scrollbar, setScrollbar] = useState<ScrollbarState>({
    visible: false,
    thumbHeight: MIN_SCROLL_THUMB_HEIGHT,
    thumbTop: 0,
  })
  const {
    capturingAction,
    firstLaunchLabel,
    hasDesktopApi,
    heatmapDays,
    lowestNeedLabel,
    performAction,
    sessionSeconds,
    setCapturingAction,
    state,
    status,
    updateSettings,
  } = useDesktopPanel()

  const updateScrollbar = useCallback(() => {
    const body = bodyRef.current
    if (!body) return

    const maxScroll = body.scrollHeight - body.clientHeight
    if (maxScroll <= 1) {
      setScrollbar((current) =>
        current.visible ? { visible: false, thumbHeight: MIN_SCROLL_THUMB_HEIGHT, thumbTop: 0 } : current,
      )
      return
    }

    const trackHeight = Math.max(MIN_SCROLL_THUMB_HEIGHT, body.clientHeight - SCROLLBAR_EDGE_GAP)
    const thumbHeight = Math.max(
      MIN_SCROLL_THUMB_HEIGHT,
      Math.round((body.clientHeight / body.scrollHeight) * trackHeight),
    )
    const maxThumbTop = Math.max(0, trackHeight - thumbHeight)
    const thumbTop = Math.round((body.scrollTop / maxScroll) * maxThumbTop)

    setScrollbar((current) => {
      const next = { visible: true, thumbHeight, thumbTop }
      return current.visible === next.visible &&
        current.thumbHeight === next.thumbHeight &&
        current.thumbTop === next.thumbTop
        ? current
        : next
    })
  }, [])

  useEffect(() => {
    const frame = window.requestAnimationFrame(updateScrollbar)
    const body = bodyRef.current

    if (!body) return () => window.cancelAnimationFrame(frame)

    const resizeObserver = new ResizeObserver(updateScrollbar)
    resizeObserver.observe(body)
    window.addEventListener('resize', updateScrollbar)

    return () => {
      window.cancelAnimationFrame(frame)
      resizeObserver.disconnect()
      window.removeEventListener('resize', updateScrollbar)
    }
  }, [activeTab, updateScrollbar])

  const scrollToThumbTop = useCallback((track: HTMLDivElement, thumbTop: number) => {
    const body = bodyRef.current
    if (!body) return

    const maxScroll = body.scrollHeight - body.clientHeight
    const maxThumbTop = Math.max(1, track.clientHeight - scrollbar.thumbHeight)
    body.scrollTop = (Math.max(0, Math.min(thumbTop, maxThumbTop)) / maxThumbTop) * maxScroll
  }, [scrollbar.thumbHeight])

  const handleTrackPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return

    const track = event.currentTarget
    const bounds = track.getBoundingClientRect()
    scrollToThumbTop(track, event.clientY - bounds.top - scrollbar.thumbHeight / 2)
  }, [scrollToThumbTop, scrollbar.thumbHeight])

  const handleThumbPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault()

    const track = event.currentTarget.parentElement
    if (!(track instanceof HTMLDivElement)) return

    const startY = event.clientY
    const startThumbTop = scrollbar.thumbTop

    const handlePointerMove = (moveEvent: PointerEvent) => {
      scrollToThumbTop(track, startThumbTop + moveEvent.clientY - startY)
    }

    const stopDragging = () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', stopDragging)
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', stopDragging)
  }, [scrollToThumbTop, scrollbar.thumbTop])

  return (
    <main className="panel-shell" data-testid="desktop-panel">
      <header className="panel-header">
        <div className="panel-mark" aria-hidden="true">
          <span />
        </div>
        <div>
          <h1>Котофалка</h1>
          <p>{state.chaosActive ? 'needs alarm!' : `режим: ${MODE_LABELS[state.mode]}`}</p>
        </div>
        {hasDesktopApi ? (
          <button
            className={`panel-pin${panelPinned ? ' panel-pin-active' : ''}`}
            onClick={() => {
              void window.critterDesktop?.togglePinPanel().then((result) => {
                setPanelPinned(result.pinned)
              })
            }}
            title={panelPinned ? 'Открепить панель' : 'Закрепить панель'}
            type="button"
          >
            📌
          </button>
        ) : null}
      </header>

      {state.chaosActive ? (
        <section className="panel-alert" aria-live="polite">
          <strong>Безбашенный mode</strong>
          <span>Минимум: {lowestNeedLabel}. Pet, Treat или Lounge спасут ситуацию.</span>
        </section>
      ) : null}

      <nav className="panel-tabs" aria-label="Разделы панели">
        {PANEL_TABS.map((tab) => (
          <button
            className={activeTab === tab ? 'panel-tab panel-tab-active' : 'panel-tab'}
            key={tab}
            onClick={() => setActiveTab(tab)}
            type="button"
          >
            {TAB_LABELS[tab]}
          </button>
        ))}
      </nav>

      <div className="panel-body-frame">
        <section className="panel-body" onScroll={updateScrollbar} ref={bodyRef}>
          {activeTab === 'needs' ? (
            <NeedsTab needs={state.needs} performAction={performAction} />
          ) : null}

          {activeTab === 'pomodoro' ? (
            <PomodoroTab
              performAction={performAction}
              state={state}
              updateSettings={updateSettings}
            />
          ) : null}

          {activeTab === 'stats' ? (
            <StatsTab
              firstLaunchLabel={firstLaunchLabel}
              heatmapDays={heatmapDays}
              sessionSeconds={sessionSeconds}
              state={state}
            />
          ) : null}

          {activeTab === 'binds' ? (
            <BindsTab
              capturingAction={capturingAction}
              setCapturingAction={setCapturingAction}
              state={state}
            />
          ) : null}

          {activeTab === 'settings' ? (
            <SettingsTab
              performAction={performAction}
              state={state}
              updateSettings={updateSettings}
            />
          ) : null}
        </section>

        {scrollbar.visible ? (
          <div
            aria-hidden="true"
            className="panel-scrollbar"
            onPointerDown={handleTrackPointerDown}
          >
            <div
              className="panel-scrollbar-thumb"
              onPointerDown={handleThumbPointerDown}
              style={{
                height: `${scrollbar.thumbHeight}px`,
                transform: `translateY(${scrollbar.thumbTop}px)`,
              }}
            />
          </div>
        ) : null}
      </div>

      <footer className="panel-footer">
        <span>{status}</span>
        <span>{hasDesktopApi ? 'desktop api' : 'browser demo'}</span>
      </footer>
    </main>
  )
}
