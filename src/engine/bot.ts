import { type Rng } from './cards'
import { advise } from './coach'
import { type GameState, type Move, potTotal, STYLES } from './game'

/** A bot's move: the coach's play bent by its personality, with some randomness so it isn't predictable. */
export function botMove(s: GameState, rng: Rng = Math.random): Move {
  const p = s.players[s.toAct]
  const style = STYLES[p.style ?? 'reg']
  const a = advise(s, s.toAct, { iterations: 400, rng, openMul: style.open, callMul: style.call, slack: style.slack })
  const l = a.legal
  const bb = s.settings.bigBlind
  const pot = potTotal(s)
  const raiseTo = (x: number) => ({ type: 'raise' as const, to: Math.max(l.minTo, Math.min(l.maxTo, Math.round(x / bb) * bb || l.minTo)) })
  const r = rng()

  switch (a.best) {
    case 'raise':
      // Passive players often just call or check their good hands.
      if (r > style.aggr) return l.canCheck ? { type: 'check' } : { type: 'call' }
      return raiseTo((a.raiseTo ?? l.minTo) * (0.85 + rng() * 0.35))
    case 'call':
      if (l.canRaise && s.street !== 'preflop' && r < style.aggr * 0.12) return raiseTo(s.currentBet * 2.5)
      return { type: 'call' }
    case 'check':
      if (l.canRaise && r < style.bluff) return raiseTo(s.street === 'preflop' ? bb * 3 : pot * (0.4 + rng() * 0.3))
      return { type: 'check' }
    case 'fold':
      if (s.street !== 'preflop' && r < style.bluff * 0.35 && l.canRaise && l.toCall < p.stack * 0.2) return raiseTo(s.currentBet * 2.5)
      if (r < style.slack * 1.5 && l.toCall < p.stack * 0.3) return { type: 'call' }
      return { type: 'fold' }
  }
}
