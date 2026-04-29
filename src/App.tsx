import './App.css'
import { DesktopPanel } from './desktop/DesktopPanel'
import { DesktopPet } from './desktop/DesktopPet'
import './types'
import { WebApp } from './web/WebApp'

function App() {
  const searchParams = new URLSearchParams(window.location.search)
  const isPanelMode = searchParams.get('panel') === '1'
  const isDesktopMode =
    searchParams.get('desktop') === '1' || (window.critterDesktop?.isDesktop && !isPanelMode)

  if (isPanelMode) return <DesktopPanel />

  return isDesktopMode ? <DesktopPet /> : <WebApp />
}

export default App
