export const clampStat = (value: number) => Math.max(0, Math.min(100, value))

export const clampPosition = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

export function pickRandom<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}
