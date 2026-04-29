import { useState } from 'react'
import { BindsTab } from './panel/tabs/BindsTab'
import { NeedsTab } from './panel/tabs/NeedsTab'
import { PomodoroTab } from './panel/tabs/PomodoroTab'
import { SettingsTab } from './panel/tabs/SettingsTab'
import { StatsTab } from './panel/tabs/StatsTab'
import { useDesktopPanel } from './panel/useDesktopPanel'
import { MODE_LABELS, PANEL_TABS, TAB_LABELS, type PanelTab } from './panel/panelConstants'

export function DesktopPanel() {
  const [activeTab, setActiveTab] = useState<PanelTab>('needs')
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

      <section className="panel-body">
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

      <footer className="panel-footer">
        <span>{status}</span>
        <span>{hasDesktopApi ? 'desktop api' : 'browser demo'}</span>
      </footer>
    </main>
  )
}
