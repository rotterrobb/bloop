import type { CSSProperties, PointerEventHandler } from 'react'
import { PixelCat } from './PixelCat'
import type { CatExpression, CatMode, SpeechTone } from '../types'

type CritterSpriteProps = {
  className: string
  direction: 1 | -1
  expression: CatExpression
  frame: number
  heartBurst: number
  materializing: boolean
  mode: CatMode
  speechKey?: number
  speechText: string
  speechTone?: SpeechTone
  style: CSSProperties
  timerText?: string
  onClick?: () => void
  onPointerCancel?: PointerEventHandler<HTMLDivElement>
  onPointerDown?: PointerEventHandler<HTMLDivElement>
  onPointerMove?: PointerEventHandler<HTMLDivElement>
  onPointerUp?: PointerEventHandler<HTMLDivElement>
}

export function CritterSprite({
  className,
  direction,
  expression,
  frame,
  heartBurst,
  materializing,
  mode,
  speechKey,
  speechText,
  speechTone = 'event',
  style,
  timerText,
  onClick,
  onPointerCancel,
  onPointerDown,
  onPointerMove,
  onPointerUp,
}: CritterSpriteProps) {
  return (
    <div
      className={className}
      onClick={onClick}
      onPointerCancel={onPointerCancel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      style={style}
    >
      <div className="sleep-bed-base" aria-hidden="true" />
      <PixelCat frame={frame} direction={direction} mode={mode} expression={expression} />
      <div className="sleep-blanket" aria-hidden="true" />
      <div className="cat-shadow" />
      <div className="couch-prop" aria-hidden="true" />
      {materializing ? (
        <div className="smoke-puff" aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </div>
      ) : null}
      {heartBurst > 0 ? (
        <div className="heart-burst" key={`heart-${heartBurst}`} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
      ) : null}
      <div className="play-toy" aria-hidden="true" />
      <div className="work-prop" aria-hidden="true" />
      {timerText ? <div className="timer-badge">{timerText}</div> : null}
      <div
        className={`speech-bubble speech-bubble-${speechTone}`}
        key={speechKey === undefined ? undefined : `speech-${speechKey}`}
        aria-live="polite"
      >
        {speechText}
      </div>
    </div>
  )
}
