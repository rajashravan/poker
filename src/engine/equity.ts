import { type Card, mulberry32, type Rng } from './cards'
import { score } from './evaluate'
import { topShare } from './preflop'

export interface Equity {
  win: number
  tie: number
  lose: number
  /** Share of the pot you'd win on average, counting split pots (0–1). */
  equity: number
  samples: number
}

export interface EquityInput {
  hole: readonly Card[]
  board: readonly Card[]
  /** One entry per opponent still in the hand: the share of starting hands they're likely to hold (1 = any two cards). */
  ranges: readonly number[]
  /** Cards known to be out of play (e.g. folded hands you saw). */
  dead?: readonly Card[]
  iterations?: number
  rng?: Rng
}

/** All 1326 two-card hands, strongest first, so a range "top x%" is a prefix of this list. */
let combos: { a: Card; b: Card; top: number }[] | undefined
function allCombos() {
  if (!combos) {
    combos = []
    for (let a = 0; a < 52; a++) for (let b = a + 1; b < 52; b++) combos.push({ a, b, top: topShare([a, b]) })
    combos.sort((x, y) => x.top - y.top)
  }
  return combos
}

function prefixFor(range: number): number {
  const list = allCombos()
  if (range >= 1) return list.length
  let lo = 0
  let hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (list[mid].top <= range + 1e-9) lo = mid + 1
    else hi = mid
  }
  return Math.max(lo, 6)
}

/**
 * Monte Carlo equity: deal out the opponents' hands (from their likely ranges) and the rest of the board
 * many times, and count how often you win.
 */
export function equity({ hole, board, ranges, dead = [], iterations = 3000, rng = mulberry32(1) }: EquityInput): Equity {
  const list = allCombos()
  const prefixes = ranges.map(prefixFor)
  const fixed = new Uint8Array(52)
  for (const c of [...hole, ...board, ...dead]) fixed[c] = 1
  const free: Card[] = []
  for (let c = 0; c < 52; c++) if (!fixed[c]) free.push(c)
  const taken = new Uint8Array(52)
  const n = ranges.length
  const need = 5 - board.length
  const mine = new Array<Card>(7)
  const theirs = new Array<Card>(7)
  const opp = new Array<Card>(n * 2)
  for (let i = 0; i < board.length; i++) mine[i + 2] = theirs[i + 2] = board[i]
  mine[0] = hole[0]
  mine[1] = hole[1]
  const freeCard = () => {
    for (;;) {
      const c = free[Math.floor(rng() * free.length)]
      if (!taken[c]) {
        taken[c] = 1
        return c
      }
    }
  }

  let wins = 0
  let ties = 0
  let share = 0
  for (let it = 0; it < iterations; it++) {
    taken.set(fixed)
    for (let o = 0; o < n; o++) {
      let a = -1
      let b = -1
      for (let tries = 0; tries < 60; tries++) {
        const h = list[Math.floor(rng() * prefixes[o])]
        if (!taken[h.a] && !taken[h.b]) {
          a = h.a
          b = h.b
          break
        }
      }
      if (a < 0) {
        // Every hand in their range is blocked by known cards: fall back to any two cards.
        a = freeCard()
        b = freeCard()
      } else taken[a] = taken[b] = 1
      opp[o * 2] = a
      opp[o * 2 + 1] = b
    }
    for (let i = 0; i < need; i++) mine[2 + board.length + i] = theirs[2 + board.length + i] = freeCard()
    const me = score(mine)
    let best = 0
    let tied = 0
    for (let o = 0; o < n; o++) {
      theirs[0] = opp[o * 2]
      theirs[1] = opp[o * 2 + 1]
      const v = score(theirs)
      if (v > best) {
        best = v
        tied = 0
      }
      if (v === best) tied++
    }
    if (me > best) {
      wins++
      share += 1
    } else if (me === best) {
      ties++
      share += 1 / (tied + 1)
    }
  }
  return { win: wins / iterations, tie: ties / iterations, lose: 1 - (wins + ties) / iterations, equity: share / iterations, samples: iterations }
}
