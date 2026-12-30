import { type Card, handCode, handCodeName, mulberry32, type Rng } from './cards'
import { type Equity, equity } from './equity'
import { CATEGORIES, categoryOf, describe, score } from './evaluate'
import { type GameState, isHeadsUp, legal, type Legal, livePlayers, type Player, positionOf, potTotal, STYLES } from './game'
import { startingHand, tierOf, TIERS } from './preflop'

export type Choice = 'fold' | 'check' | 'call' | 'raise'

export interface Outs {
  total: number
  groups: { label: string; count: number }[]
}

export interface Advice {
  best: Choice
  raiseTo?: number
  /** True when the decision is close: the next-best play is barely worse. */
  borderline: boolean
  reasons: string[]
  equity: Equity
  /** Equity you need to break even on a call (pot odds), or 0 when there's nothing to call. */
  needed: number
  /** Chips a call wins or loses on average, counting only this street's pot. */
  evCall: number
  toCall: number
  pot: number
  legal: Legal
  handName: string
  outs?: Outs
  preflop?: { code: string; name: string; top: number; tier: number; openRange?: number }
  opponents: { id: number; name: string; range: number }[]
}

export interface AdviseOptions {
  iterations?: number
  rng?: Rng
  /** Bot personalities widen or narrow the ranges they play. */
  openMul?: number
  callMul?: number
  slack?: number
}

const pct = (x: number) => `${Math.round(x * 100)}%`
const money = (x: number) => `$${Math.round(x).toLocaleString()}`

/**
 * A rough read of each opponent's range, as a share of starting hands, from how they've played this hand.
 * Raises narrow it a lot; calls a little.
 */
export function rangeOf(p: Player, s: GameState): number {
  let r = 1
  if (p.preRaises >= 2) r = 0.05
  else if (p.preRaises === 1) r = 0.17
  else if (p.preCalls > 0) r = 0.32
  else if (p.limps > 0) r = 0.6
  const style = p.style ? STYLES[p.style] : undefined
  if (style && r < 1) r = Math.min(1, r * (p.preRaises ? style.open : style.call))
  if (s.street !== 'preflop') r *= 0.72 ** p.postBets * 0.88 ** p.postCalls
  return Math.max(0.03, r)
}

/** Open-raise range by how many players are still to act behind you. */
export function openRange(behind: number, headsUp: boolean): number {
  if (headsUp) return 0.75
  return [0.36, 0.36, 0.44, 0.28, 0.2, 0.14][Math.min(behind, 5)]
}

/** Equity you want before betting for value, by number of opponents. */
const VALUE_EQ = [1, 0.62, 0.5, 0.42, 0.36, 0.32]

function countOuts(hole: Card[], board: Card[]): Outs | undefined {
  if (board.length < 3 || board.length > 4) return undefined
  const cur = categoryOf(score([...hole, ...board]))
  const used = new Set([...hole, ...board])
  const groups = new Map<number, number>()
  let total = 0
  for (let c = 0; c < 52; c++) {
    if (used.has(c)) continue
    const mine = categoryOf(score([...hole, ...board, c]))
    // An out has to improve your hand, not just the board everyone shares.
    if (mine > cur && mine > categoryOf(score([...board, c])) && mine >= 2) {
      groups.set(mine, (groups.get(mine) ?? 0) + 1)
      total++
    }
  }
  return {
    total,
    groups: [...groups.entries()].sort((a, b) => b[0] - a[0]).map(([cat, count]) => ({ label: CATEGORIES[cat], count })),
  }
}

function preflopHandName(hole: Card[]) {
  return handCodeName(handCode(hole))
}

/** Count raises made this street before the flop (blinds don't count). */
const preflopRaises = (s: GameState) => s.players.reduce((t, p) => t + p.preRaises, 0)

/** Players still to act after seat i this street (preflop: up to and including the big blind). */
function playersBehind(s: GameState, i: number): number {
  const n = s.players.length
  let k = 0
  for (let j = (i + 1) % n; j !== i; j = (j + 1) % n) {
    const p = s.players[j]
    if (!p.folded && !p.allIn && !p.acted) k++
  }
  return k
}

function roundBet(x: number, bb: number) {
  return Math.max(bb, Math.round(x / bb) * bb)
}

/** The coach's recommendation for the player to act (or player i). */
export function advise(s: GameState, i = s.toAct, opts: AdviseOptions = {}): Advice {
  const me = s.players[i]
  const l = legal(s, i)
  const bb = s.settings.bigBlind
  const opps = livePlayers(s).filter((p) => p.id !== i)
  const opponents = opps.map((p) => ({ id: p.id, name: p.name, range: rangeOf(p, s) }))
  const eq = equity({
    hole: me.hole,
    board: s.board,
    ranges: opponents.map((o) => o.range),
    iterations: opts.iterations ?? 2500,
    rng: opts.rng ?? mulberry32(s.handNo * 7919 + s.board.length * 31 + i),
  })
  const pot = potTotal(s)
  const toCall = l.toCall
  const needed = toCall > 0 ? toCall / (pot + toCall) : 0
  const evCall = eq.equity * (pot + toCall) - toCall
  const n = Math.max(1, opps.length)
  const clampTo = (x: number) => Math.max(l.minTo, Math.min(l.maxTo, Math.round(x)))
  const base = { equity: eq, needed, evCall, toCall, pot, legal: l, opponents }

  if (s.street === 'preflop') {
    const sh = startingHand(me.hole)
    const top = sh.top
    const tier = tierOf(top)
    const name = preflopHandName(me.hole)
    const pos = positionOf(s, i)
    const raises = preflopRaises(s)
    const hu = isHeadsUp(s)
    const reasons: string[] = []
    const topText = `${sh.code} is in the top ${pct(top)} of starting hands (${TIERS[tier].label.toLowerCase()}).`
    reasons.push(topText)
    let best: Choice = 'fold'
    let raiseTo: number | undefined
    let edge = 0
    let open: number | undefined
    const callMul = opts.callMul ?? 1
    const openMul = opts.openMul ?? 1
    const allInCall = toCall >= me.stack * 0.9

    if (allInCall) {
      const r = (hu ? 0.12 : 0.05) * callMul
      edge = r
      best = top <= r ? 'call' : 'fold'
      reasons.push(best === 'call' ? `Calling puts you all-in. With the top ${pct(r)} of hands, that's a good spot.` : `Calling puts your stack at risk. Only the top ${pct(r)} of hands are worth it here.`)
    } else if (raises === 0) {
      const limpers = s.players.filter((p) => p.limps > 0 && p.id !== i).length
      if (l.canCheck) {
        open = (hu ? 0.3 : 0.15) * openMul
        edge = open
        best = top <= open ? 'raise' : 'check'
        raiseTo = clampTo(bb * (3 + limpers))
        reasons.push(best === 'raise' ? `You're in the big blind and nobody raised. A hand this strong should raise for value.` : `You're in the big blind and nobody raised: check and see a free flop.`)
      } else {
        open = openRange(playersBehind(s, i), hu) * openMul
        edge = open
        raiseTo = clampTo(bb * (3 + limpers))
        if (top <= open) {
          best = 'raise'
          reasons.push(`From the ${pos.name.toLowerCase()}, raise the top ${pct(open)} of hands when nobody has raised yet.`)
          if (limpers) reasons.push(`Add one big blind to the raise for each player who just called (${limpers}).`)
        } else if (limpers > 0 && top <= open * 1.5 && l.toCall <= bb) {
          best = 'call'
          reasons.push(`Others limped in, so it's cheap to see a flop with a hand just outside your raising range.`)
        } else {
          reasons.push(`From the ${pos.name.toLowerCase()}, open only the top ${pct(open)}. Fold and wait for a better spot.`)
        }
      }
    } else {
      const facing3bet = raises >= 2
      const isBB = pos.short === 'BB'
      let reraise = (facing3bet ? 0.025 : hu ? 0.08 : 0.04) * callMul
      let call = (facing3bet ? 0.05 : hu && isBB ? 0.45 : isBB ? 0.22 : 0.14) * callMul
      if (needed < 0.25) call *= 1.3
      if (toCall > me.stack * 0.25) {
        call = Math.min(call, 0.06)
        reraise = Math.min(reraise, 0.03)
      }
      if (top <= reraise && l.canRaise) {
        best = 'raise'
        edge = reraise
        raiseTo = clampTo(s.currentBet * 3 + (pot - s.currentBet) * 0.5)
        reasons.push(`Someone raised. Re-raise (${facing3bet ? '4-bet' : '3-bet'}) with the top ${pct(reraise)}: you want more money in with this hand.`)
      } else if (top <= call) {
        best = 'call'
        edge = call
        reasons.push(`Facing a raise, call with roughly the top ${pct(call)}. Your hand is good enough to see a flop.`)
        if (isBB) reasons.push(`In the big blind you already paid ${money(bb)}, so you get a discount to call.`)
      } else {
        edge = call
        reasons.push(`Facing a raise, you need about the top ${pct(call)} to continue. Raisers usually hold strong hands.`)
      }
    }
    if (best === 'fold' && l.canCheck) best = 'check'
    const borderline = Math.abs(top - edge) < Math.max(0.025, edge * 0.2)
    reasons.push(`Odds vs their likely hands: ${pct(eq.equity)} to win the pot.`)
    return {
      ...base,
      best,
      raiseTo: best === 'raise' ? raiseTo : undefined,
      borderline,
      reasons,
      handName: name,
      preflop: { code: sh.code, name, top, tier, openRange: open },
    }
  }

  // After the flop: compare your equity with the price you're getting.
  const mine = score([...me.hole, ...s.board])
  const handName = describe(mine)
  const outs = countOuts(me.hole, s.board)
  const valueEq = VALUE_EQ[Math.min(n, 5)] - (opts.slack ?? 0) * 0.5
  const reasons: string[] = []
  let best: Choice
  let raiseTo: number | undefined
  let borderline = false
  const slack = opts.slack ?? 0

  if (toCall === 0) {
    if (eq.equity >= valueEq && l.canRaise) {
      best = 'raise'
      raiseTo = clampTo(roundBet(pot * 0.66, bb))
      reasons.push(`You win ${pct(eq.equity)} of the time against ${n === 1 ? 'their' : 'their likely'} hands. Bet about two-thirds of the pot to get paid by worse hands.`)
      borderline = eq.equity < valueEq + 0.05
    } else {
      best = 'check'
      reasons.push(`You win ${pct(eq.equity)} of the time. That's not strong enough to bet for value${n > 1 ? ` into ${n} players` : ''}, so check.`)
      if (outs && outs.total >= 8) reasons.push(`You have a draw (${outs.total} outs). Checking gives you a free card.`)
      borderline = eq.equity > valueEq - 0.05
    }
  } else {
    reasons.push(`It costs ${money(toCall)} to win a pot of ${money(pot)}: you need ${pct(needed)} equity to break even.`)
    const implied = outs && outs.total >= 8 && s.street !== 'river' && eq.equity + 0.06 >= needed
    if (eq.equity >= Math.max(valueEq, needed + 0.15) && l.canRaise) {
      best = 'raise'
      raiseTo = clampTo(s.currentBet * 3)
      if (raiseTo > l.maxTo * 0.6) raiseTo = l.maxTo
      reasons.push(`You have ${pct(eq.equity)}, well above that. Raise to build the pot while you're ahead.`)
      borderline = eq.equity < Math.max(valueEq, needed + 0.15) + 0.05
    } else if (eq.equity + slack >= needed) {
      best = 'call'
      reasons.push(`You have ${pct(eq.equity)}, so calling makes money in the long run (${evCall >= 0 ? '+' : ''}${money(evCall)} per call).`)
      borderline = eq.equity - needed < 0.04
    } else if (implied) {
      best = 'call'
      reasons.push(`You have ${pct(eq.equity)}, a little short. But with ${outs!.total} outs, you can win more on later streets when you hit (implied odds).`)
      borderline = true
    } else {
      best = 'fold'
      reasons.push(`You have only ${pct(eq.equity)}. Calling loses about ${money(-evCall)} each time, so fold.`)
      borderline = needed - eq.equity < 0.04
    }
  }
  if (outs && outs.total > 0 && s.street !== 'river') {
    const cards = s.street === 'flop' ? 2 : 1
    reasons.push(`Rule of ${cards * 2}: ${outs.total} outs × ${cards * 2} ≈ ${Math.min(100, outs.total * cards * 2)}% to improve by the river${cards === 2 ? ' (if you see both cards)' : ''}.`)
  }
  return { ...base, best, raiseTo, borderline, reasons, handName, outs }
}

export type Grade = 'correct' | 'close' | 'mistake'

export interface Graded {
  grade: Grade
  /** Chips given up versus the coach's play, when it can be measured (call vs fold). */
  chipsLost: number
  note: string
}

/** Grades a choice against the coach's advice. */
export function gradeChoice(a: Advice, chosen: Choice): Graded {
  const best = a.best
  if (chosen === best) return { grade: 'correct', chipsLost: 0, note: 'That matches the coach.' }
  const passive = (c: Choice) => c === 'call' || c === 'check'
  if (chosen === 'fold' && a.legal.canCheck) return { grade: 'mistake', chipsLost: 0, note: 'Never fold when you can check for free.' }
  if (best === 'raise' && passive(chosen)) return { grade: 'close', chipsLost: 0, note: 'Not bad, but raising wins more with a hand this strong.' }
  if (best === 'call' && chosen === 'raise') {
    const ok = a.equity.equity >= a.needed + 0.08
    return { grade: ok || a.borderline ? 'close' : 'mistake', chipsLost: 0, note: ok ? 'Raising is fine; calling keeps their bluffs in.' : 'Your hand is good enough to call, not to raise.' }
  }
  if (best === 'check' && chosen === 'raise')
    return a.borderline ? { grade: 'close', chipsLost: 0, note: 'A thin bet. Checking was a little better.' } : { grade: 'mistake', chipsLost: 0, note: 'Betting here mostly gets called by better hands.' }
  if (chosen === 'fold') {
    const lost = Math.max(0, a.evCall)
    return { grade: a.borderline ? 'close' : 'mistake', chipsLost: a.preflop ? 0 : lost, note: a.preflop ? 'This hand was worth playing.' : `Folding gave up about ${money(lost)} on average.` }
  }
  if (best === 'fold') {
    const lost = Math.max(0, -a.evCall)
    return {
      grade: a.borderline ? 'close' : 'mistake',
      chipsLost: a.preflop || chosen === 'raise' ? 0 : lost,
      note: chosen === 'raise' ? 'Raising with a weak hand puts more chips in behind.' : a.preflop ? 'This hand loses money in the long run from here.' : `Calling cost about ${money(lost)} on average.`,
    }
  }
  return { grade: a.borderline ? 'close' : 'mistake', chipsLost: 0, note: 'The coach preferred a different play.' }
}

export const CHOICE_LABEL: Record<Choice, string> = { fold: 'Fold', check: 'Check', call: 'Call', raise: 'Raise' }

export function choiceText(a: Advice, c: Choice = a.best): string {
  if (c === 'raise' && a.raiseTo) return `${a.legal.isBet ? 'Bet' : 'Raise to'} ${money(a.raiseTo)}`
  if (c === 'call') return `Call ${money(a.toCall)}`
  return CHOICE_LABEL[c]
}
