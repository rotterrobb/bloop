import type { CritterDesktopApi } from './types'

declare global {
  interface Window {
    critterDesktop?: CritterDesktopApi
  }
}
