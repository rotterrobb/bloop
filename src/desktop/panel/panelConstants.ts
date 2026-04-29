import type { CatAction, CatMode, ChaosIntensity } from '../../types'

export const PANEL_TABS = ['needs', 'pomodoro', 'stats', 'binds', 'settings'] as const
export type PanelTab = (typeof PANEL_TABS)[number]

export const TAB_LABELS: Record<PanelTab, string> = {
  needs: 'Потребности',
  pomodoro: 'Помодоро',
  binds: 'Бинды',
  settings: 'Настройки',
  stats: 'Стата',
}

export const ACTION_LABELS: Record<CatAction, string> = {
  roam: 'Бродить',
  play: 'Играть',
  sleep: 'Спать',
  work: 'Работать',
  lounge: 'Лаундж',
  toggleDrag: 'Перетаскивание',
  showPanel: 'Показать панель',
  pet: 'Погладить',
  treat: 'Угощение',
  pomodoroStartPause: 'Помодоро старт/пауза',
  pomodoroSkip: 'Помодоро скип',
  pomodoroReset: 'Помодоро reset',
}

export const MODE_ACTIONS: CatAction[] = ['roam', 'play', 'sleep', 'work', 'lounge']
export const CARE_ACTIONS: CatAction[] = ['pet', 'treat', 'sleep', 'lounge']
export const HEATMAP_DAYS = 28

export const BINDABLE_ACTIONS: CatAction[] = [
  'roam',
  'play',
  'sleep',
  'work',
  'lounge',
  'toggleDrag',
  'showPanel',
  'pet',
  'treat',
  'pomodoroStartPause',
  'pomodoroSkip',
  'pomodoroReset',
]

export const MODE_LABELS: Record<CatMode, string> = {
  roam: 'патруль',
  play: 'игра',
  sleep: 'сон',
  work: 'work',
  lounge: 'лаундж',
  annoy: 'безбашенный',
}

export const CHAOS_LABELS: Record<ChaosIntensity, string> = {
  soft: 'мягкий вредина',
  playful: 'игровой хаос',
  feral: 'полный бедлам',
}
