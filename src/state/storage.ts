import { DEFAULT_SETTINGS, type GameState, newGame, type Settings } from '../engine/game'

/** Bridge from electron/preload.cjs; absent in the browser build. */
export const desktop = (window as unknown as { desktop?: { isDesktop: true } }).desktop

export function loadJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback
  } catch {
    return fallback
  }
}

export function saveJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* storage unavailable: progress just won't persist */
  }
}

export interface Prefs {
  beginner: boolean
  quiz: boolean
  sound: boolean
}

const PREFS_KEY = 'river.prefs.v1'
export const loadPrefs = () => loadJSON<Prefs>(PREFS_KEY, { beginner: true, quiz: false, sound: true })
export const savePrefs = (p: Prefs) => saveJSON(PREFS_KEY, p)

const GAME_KEY = 'river.game.v1'

/** The live table, so a reload picks up mid-hand with the same stacks. */
export function loadGame(): GameState {
  try {
    const raw = localStorage.getItem(GAME_KEY)
    if (raw) {
      const g = JSON.parse(raw) as GameState
      if (g.players?.length) return { ...g, settings: { ...DEFAULT_SETTINGS, ...g.settings } as Settings }
    }
  } catch {
    /* fall through to a fresh table */
  }
  return newGame(DEFAULT_SETTINGS)
}

export const saveGame = (g: GameState) => saveJSON(GAME_KEY, g)
