import { type Card, handCode, RANK_CHARS } from './cards'

/**
 * Starting-hand strength from the Chen formula, a well-known way to rank the 169 hold'em starting hands
 * by hand. It's an estimate, but close enough to teach which hands are worth playing.
 */
export function chenScore(code: string): number {
  const hi = RANK_CHARS.indexOf(code[0])
  const lo = RANK_CHARS.indexOf(code[1])
  const top = (r: number) => (r === 12 ? 10 : r === 11 ? 8 : r === 10 ? 7 : r === 9 ? 6 : (r + 2) / 2)
  if (hi === lo) return Math.max(5, top(hi) * 2)
  let s = top(hi)
  if (code[2] === 's') s += 2
  const gap = hi - lo - 1
  s -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5
  if (gap <= 1 && hi < 10) s += 1
  return s
}

export interface StartingHand {
  code: string
  chen: number
  combos: number
  /** Share of all starting hands that are this good or better, 0–1 ("top 8%"). */
  top: number
}

function buildTable(): Map<string, StartingHand> {
  const hands: StartingHand[] = []
  for (let hi = 12; hi >= 0; hi--)
    for (let lo = hi; lo >= 0; lo--) {
      const h = RANK_CHARS[hi]
      const l = RANK_CHARS[lo]
      if (hi === lo) hands.push({ code: h + l, chen: chenScore(h + l), combos: 6, top: 0 })
      else {
        hands.push({ code: h + l + 's', chen: chenScore(h + l + 's'), combos: 4, top: 0 })
        hands.push({ code: h + l + 'o', chen: chenScore(h + l + 'o'), combos: 12, top: 0 })
      }
    }
  // Ties on the Chen score go to the hand with higher cards.
  const tiebreak = (c: string) => RANK_CHARS.indexOf(c[0]) * 13 + RANK_CHARS.indexOf(c[1]) + (c[2] === 's' ? 0.5 : 0)
  hands.sort((a, b) => b.chen - a.chen || tiebreak(b.code) - tiebreak(a.code))
  let seen = 0
  for (const h of hands) {
    seen += h.combos
    h.top = seen / 1326
  }
  return new Map(hands.map((h) => [h.code, h]))
}

export const STARTING_HANDS = buildTable()

export const startingHand = (hole: readonly Card[]) => STARTING_HANDS.get(handCode(hole))!

/** How good a starting hand is, as the share of hands at least this good (0.005 for aces … 1 for 7-2 offsuit). */
export const topShare = (hole: readonly Card[]) => startingHand(hole).top

/** Cells for the 13×13 starting-hand grid: pairs on the diagonal, suited above it, offsuit below. */
export function gridCode(row: number, col: number): string {
  const r = 12 - row
  const c = 12 - col
  if (r === c) return RANK_CHARS[r] + RANK_CHARS[c]
  return r > c ? RANK_CHARS[r] + RANK_CHARS[c] + 's' : RANK_CHARS[c] + RANK_CHARS[r] + 'o'
}

export const TIERS = [
  { max: 0.05, label: 'Premium', note: 'Raise from anywhere' },
  { max: 0.12, label: 'Strong', note: 'Raise from any seat' },
  { max: 0.22, label: 'Good', note: 'Raise from middle or late position' },
  { max: 0.35, label: 'Playable', note: 'Raise from late position' },
  { max: 0.5, label: 'Speculative', note: 'Button, small blind, or heads-up' },
  { max: 1, label: 'Weak', note: 'Usually fold' },
] as const

export const tierOf = (top: number) => TIERS.findIndex((t) => top <= t.max + 1e-9)
