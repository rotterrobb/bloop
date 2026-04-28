export type CatMode = 'roam' | 'play' | 'sleep' | 'work' | 'lounge' | 'annoy'

export type SpeechTone = 'idle' | 'happy' | 'event'
export type CatExpression = 'neutral' | 'happy'
export type Point = { x: number; y: number }

export type CritterDesktopApi = {
  isDesktop: true
  onCursorPosition(callback: (point: Point) => void): () => void
  onMode(callback: (mode: CatMode) => void): () => void
  onDragMode(callback: (enabled: boolean) => void): () => void
  onSystemIdle(callback: (seconds: number) => void): () => void
}

declare global {
  interface Window {
    critterDesktop?: CritterDesktopApi
  }
}
