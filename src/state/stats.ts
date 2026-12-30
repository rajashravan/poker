import type { Choice, Grade } from '../engine/coach'
import type { Street } from '../engine/game'

export interface Decision {
  t: number
  hand: number
  street: Street
  /** e.g. "A♠ K♦ · Flop · facing $40" */
  label: string
  chosen: Choice
  best: Choice
  bestText: string
  grade: Grade
  chipsLost: number
  note: string
}

export interface Stats {
  decisions: number
  correct: number
  close: number
  chipsLost: number
  byStreet: Record<Street, { n: number; correct: number }>
  mistakes: Decision[]
  streak: number
  bestStreak: number
  hands: number
  handsWon: number
  /** Hands where you put money in before the flop by choice (calling or raising). */
  vpip: number
  /** Hands where you raised before the flop. */
  pfr: number
  net: number
  biggestPot: number
}

export function emptyStats(): Stats {
  return {
    decisions: 0,
    correct: 0,
    close: 0,
    chipsLost: 0,
    byStreet: { preflop: { n: 0, correct: 0 }, flop: { n: 0, correct: 0 }, turn: { n: 0, correct: 0 }, river: { n: 0, correct: 0 } },
    mistakes: [],
    streak: 0,
    bestStreak: 0,
    hands: 0,
    handsWon: 0,
    vpip: 0,
    pfr: 0,
    net: 0,
    biggestPot: 0,
  }
}

export function recordDecision(s: Stats, d: Decision): Stats {
  const ok = d.grade !== 'mistake'
  const st = s.byStreet[d.street]
  const streak = ok ? s.streak + 1 : 0
  return {
    ...s,
    decisions: s.decisions + 1,
    correct: s.correct + (d.grade === 'correct' ? 1 : 0),
    close: s.close + (d.grade === 'close' ? 1 : 0),
    chipsLost: s.chipsLost + d.chipsLost,
    byStreet: { ...s.byStreet, [d.street]: { n: st.n + 1, correct: st.correct + (ok ? 1 : 0) } },
    mistakes: d.grade === 'mistake' ? [d, ...s.mistakes].slice(0, 40) : s.mistakes,
    streak,
    bestStreak: Math.max(s.bestStreak, streak),
  }
}

export function recordHand(s: Stats, h: { net: number; won: boolean; vpip: boolean; pfr: boolean; pot: number }): Stats {
  return {
    ...s,
    hands: s.hands + 1,
    handsWon: s.handsWon + (h.won ? 1 : 0),
    vpip: s.vpip + (h.vpip ? 1 : 0),
    pfr: s.pfr + (h.pfr ? 1 : 0),
    net: s.net + h.net,
    biggestPot: h.won ? Math.max(s.biggestPot, h.pot) : s.biggestPot,
  }
}
