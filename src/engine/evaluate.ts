import { type Card, rankName, rankPlural } from './cards'

export const CATEGORIES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'] as const
export type Category = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8

const BASE = 13 ** 5

// Scratch buffers reused across calls: the evaluator runs hundreds of thousands of times per odds calculation.
const rankCount = new Int8Array(13)
const suitCount = new Int8Array(4)
const suitMask = new Int32Array(4)

function pack(cat: number, ks: number[]): number {
  let v = 0
  for (let i = 0; i < 5; i++) v = v * 13 + (ks[i] ?? 0)
  return cat * BASE + v
}

/** Highest rank of a 5-in-a-row in a rank bitmask (the wheel A-2-3-4-5 counts, with 5 high), or -1. */
function straightHigh(mask: number): number {
  // Shift up one so bit 0 can hold the ace playing low.
  const m = (mask << 1) | ((mask >> 12) & 1)
  for (let hi = 13; hi >= 4; hi--) if (((m >> (hi - 4)) & 0x1f) === 0x1f) return hi - 1
  return -1
}

function topBits(mask: number, n: number): number[] {
  const out: number[] = []
  for (let r = 12; r >= 0 && out.length < n; r--) if (mask & (1 << r)) out.push(r)
  return out
}

/** Highest ranks present, skipping the excluded ones. */
function kickers(exclude: number[], n: number): number[] {
  const out: number[] = []
  for (let r = 12; r >= 0 && out.length < n; r--) if (rankCount[r] > 0 && !exclude.includes(r)) out.push(r)
  return out
}

/**
 * Strength of the best 5-card hand in up to 7 cards, as one comparable number:
 * a bigger score is a better hand, equal scores split the pot.
 */
export function score(cards: readonly Card[]): number {
  rankCount.fill(0)
  suitCount.fill(0)
  suitMask.fill(0)
  let mask = 0
  for (const c of cards) {
    const r = c >> 2
    const s = c & 3
    rankCount[r]++
    suitCount[s]++
    suitMask[s] |= 1 << r
    mask |= 1 << r
  }
  for (let s = 0; s < 4; s++) {
    if (suitCount[s] >= 5) {
      const sf = straightHigh(suitMask[s])
      if (sf >= 0) return pack(8, [sf])
      return pack(5, topBits(suitMask[s], 5))
    }
  }
  let quad = -1
  const trips: number[] = []
  const pairs: number[] = []
  for (let r = 12; r >= 0; r--) {
    if (rankCount[r] === 4) quad = r
    else if (rankCount[r] === 3) trips.push(r)
    else if (rankCount[r] === 2) pairs.push(r)
  }
  if (quad >= 0) return pack(7, [quad, ...kickers([quad], 1)])
  if (trips.length && (trips.length > 1 || pairs.length)) return pack(6, [trips[0], Math.max(trips[1] ?? -1, pairs[0] ?? -1)])
  const st = straightHigh(mask)
  if (st >= 0) return pack(4, [st])
  if (trips.length) return pack(3, [trips[0], ...kickers([trips[0]], 2)])
  if (pairs.length >= 2) return pack(2, [pairs[0], pairs[1], ...kickers([pairs[0], pairs[1]], 1)])
  if (pairs.length === 1) return pack(1, [pairs[0], ...kickers([pairs[0]], 3)])
  return pack(0, topBits(mask, 5))
}

export const categoryOf = (s: number) => Math.floor(s / BASE) as Category

function ranksOf(s: number): number[] {
  let v = s % BASE
  const out: number[] = []
  for (let i = 0; i < 5; i++) {
    out.unshift(v % 13)
    v = Math.floor(v / 13)
  }
  return out
}

/** Plain-English name of a scored hand: "Two pair, Kings and Fours". */
export function describe(s: number): string {
  const [a, b] = ranksOf(s)
  switch (categoryOf(s)) {
    case 8:
      return a === 12 ? 'Royal flush' : `Straight flush, ${rankName(a)} high`
    case 7:
      return `Four ${rankPlural(a)}`
    case 6:
      return `Full house, ${rankPlural(a)} full of ${rankPlural(b)}`
    case 5:
      return `Flush, ${rankName(a)} high`
    case 4:
      return `Straight, ${rankName(a)} high`
    case 3:
      return `Three ${rankPlural(a)}`
    case 2:
      return `Two pair, ${rankPlural(a)} and ${rankPlural(b)}`
    case 1:
      return `Pair of ${rankPlural(a)}`
    default:
      return `${rankName(a)} high`
  }
}

/** The five cards that make the best hand, for highlighting at showdown. */
export function bestFive(cards: readonly Card[]): Card[] {
  if (cards.length <= 5) return [...cards]
  let best = -1
  let pick: Card[] = []
  const n = cards.length
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++)
      for (let c = b + 1; c < n; c++)
        for (let d = c + 1; d < n; d++)
          for (let e = d + 1; e < n; e++) {
            const five = [cards[a], cards[b], cards[c], cards[d], cards[e]]
            const v = score(five)
            if (v > best) {
              best = v
              pick = five
            }
          }
  return pick
}

/** Chance of ending up with each hand by the river, using all 7 cards. */
export const SEVEN_CARD_ODDS = [0.174, 0.438, 0.235, 0.0483, 0.0462, 0.0303, 0.026, 0.00168, 0.000311]
