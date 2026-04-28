import './App.css'
import { DesktopPet } from './desktop/DesktopPet'
import './types'
import { WebApp } from './web/WebApp'

function App() {
  const isDesktopMode =
    new URLSearchParams(window.location.search).get('desktop') === '1' ||
    window.critterDesktop?.isDesktop

  return isDesktopMode ? <DesktopPet /> : <WebApp />
}

export default App
