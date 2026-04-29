import type { CSSProperties } from 'react'
import { CAT_FRAMES, SLEEP_FRAME } from '../catFrames'
import type { CatExpression, CatMode } from '../types'

type PixelCatProps = {
  frame: number
  direction: 1 | -1
  mode: CatMode
  expression: CatExpression
}

export function PixelCat({ frame, direction, mode, expression }: PixelCatProps) {
  const rows = mode === 'sleep' ? SLEEP_FRAME : CAT_FRAMES[frame]

  return (
    <div
      className={`cat cat-expression-${expression}`}
      style={{ '--cat-direction': mode === 'sleep' ? 1 : direction * -1 } as CSSProperties}
      aria-label="Gray pixel cat running"
      role="img"
    >
      {rows.flatMap((row, rowIndex) =>
        [...row].map((pixel, columnIndex) => (
          <span
            className={`pixel ${
              pixel === 'b'
                ? 'pixel-black'
                : pixel === 'g'
                  ? 'pixel-gray'
                  : pixel === 'd'
                    ? 'pixel-dark'
                    : ''
            }`}
            key={`${rowIndex}-${columnIndex}`}
          />
        )),
      )}
      {mode === 'work' || mode === 'lounge' ? (
        <>
          <div className="work-hat" aria-hidden="true" />
          <div className="work-tie" aria-hidden="true" />
        </>
      ) : null}
    </div>
  )
}
