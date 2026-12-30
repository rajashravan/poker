import { type Card, shuffledDeck } from './cards'
import { score } from './evaluate'

export type Street = 'preflop' | 'flop' | 'turn' | 'river'
/** betting: someone must act. dealing: the round is over and the next street (or showdown) is due. done: the hand is over. */
export type Phase = 'betting' | 'dealing' | 'done'

export interface Style {
  key: 'tag' | 'station' | 'lag' | 'rock' | 'reg'
  label: string
  blurb: string
  /** How to beat this player, shown by the coach. */
  tip: string
  /** Multiplier on how many hands they open with. */
  open: number
  /** Multiplier on how many hands they call a raise with. */
  call: number
  /** Equity they'll give up when calling: positive means they call too much. */
  slack: number
  /** Chance they bet or raise a strong hand rather than just calling. */
  aggr: number
  /** Chance they bet with nothing when checked to. */
  bluff: number
}

export const STYLES: Record<Style['key'], Style> = {
  tag: {
    key: 'tag',
    label: 'Tight-aggressive',
    blurb: 'Plays few hands and bets them hard.',
    tip: 'When this player bets big, believe them. Steal their blinds; they fold a lot.',
    open: 0.9,
    call: 0.9,
    slack: 0,
    aggr: 0.85,
    bluff: 0.08,
  },
  station: {
    key: 'station',
    label: 'Calling station',
    blurb: 'Calls too much and rarely raises.',
    tip: "Don't bluff this player. Bet your good hands for value; they'll pay you off.",
    open: 1.6,
    call: 2.2,
    slack: 0.08,
    aggr: 0.25,
    bluff: 0.03,
  },
  lag: {
    key: 'lag',
    label: 'Loose-aggressive',
    blurb: 'Plays lots of hands and puts on pressure.',
    tip: 'Their bets are often bluffs. Call down lighter with decent hands; let them bet into you.',
    open: 1.6,
    call: 1.3,
    slack: 0.03,
    aggr: 0.9,
    bluff: 0.22,
  },
  rock: {
    key: 'rock',
    label: 'Rock',
    blurb: 'Only plays strong hands, and plays them carefully.',
    tip: 'If this player raises, fold your marginal hands. Bluff them when the board looks scary.',
    open: 0.65,
    call: 0.7,
    slack: -0.03,
    aggr: 0.5,
    bluff: 0.02,
  },
  reg: {
    key: 'reg',
    label: 'Solid regular',
    blurb: 'Plays a sensible, balanced game.',
    tip: 'No obvious leak. Play solid, value bet, and use position.',
    open: 1,
    call: 1,
    slack: 0.01,
    aggr: 0.65,
    bluff: 0.1,
  },
}

export const BOTS: { name: string; style: Style['key'] }[] = [
  { name: 'Maya', style: 'tag' },
  { name: 'Theo', style: 'station' },
  { name: 'Rosa', style: 'lag' },
  { name: 'Ben', style: 'rock' },
  { name: 'Kai', style: 'reg' },
]

export interface Player {
  id: number
  name: string
  isHero: boolean
  style?: Style['key']
  stack: number
  hole: Card[]
  folded: boolean
  allIn: boolean
  /** Chips put in on this street. */
  bet: number
  /** Chips put in this hand, all streets. */
  committed: number
  acted: boolean
  lastAction?: string
  /** What they've done this hand, for estimating their range. */
  preRaises: number
  /** Called a raise before the flop. */
  preCalls: number
  /** Called only the big blind before the flop. */
  limps: number
  postBets: number
  postCalls: number
  rebuys: number
}

export interface Settings {
  opponents: number
  bigBlind: number
  startingStack: number
  fast: boolean
}

export const DEFAULT_SETTINGS: Settings = { opponents: 5, bigBlind: 10, startingStack: 1000, fast: false }

export interface Pot {
  amount: number
  eligible: number[]
  winners: number[]
}

export interface Result {
  pots: Pot[]
  /** Chips won by each player id (gross, including their own chips back). */
  won: number[]
  byFold: boolean
  /** Hand scores at showdown, by player id (undefined for players who folded). */
  scores: (number | undefined)[]
}

export interface LogEntry {
  street: Street
  who: number
  text: string
}

export interface GameState {
  settings: Settings
  players: Player[]
  button: number
  deck: Card[]
  board: Card[]
  street: Street
  phase: Phase
  toAct: number
  currentBet: number
  /** Size of the last full raise: the next raise must be at least this much more. */
  minRaise: number
  handNo: number
  log: LogEntry[]
  result?: Result
  /** Hero's stack when the hand started, to show the hand's net. */
  heroStart: number
}

export type Move = { type: 'fold' } | { type: 'check' } | { type: 'call' } | { type: 'raise'; to: number }

const clone = <T>(x: T): T => structuredClone(x)
export const smallBlind = (s: Settings) => Math.max(1, Math.floor(s.bigBlind / 2))

function makePlayer(id: number, name: string, stack: number, style?: Style['key']): Player {
  return { id, name, isHero: id === 0, style, stack, hole: [], folded: false, allIn: false, bet: 0, committed: 0, acted: false, preRaises: 0, preCalls: 0, limps: 0, postBets: 0, postCalls: 0, rebuys: 0 }
}

export function newGame(settings: Settings, heroStack = settings.startingStack, button?: number): GameState {
  const players = [makePlayer(0, 'You', heroStack), ...BOTS.slice(0, settings.opponents).map((b, i) => makePlayer(i + 1, b.name, settings.startingStack, b.style))]
  return {
    settings,
    players,
    // startHand moves the button one seat on, so this puts the first button on a random seat.
    button: button ?? Math.floor(Math.random() * players.length),
    deck: [],
    board: [],
    street: 'preflop',
    phase: 'done',
    toAct: -1,
    currentBet: 0,
    minRaise: settings.bigBlind,
    handNo: 0,
    log: [],
    heroStart: heroStack,
  }
}

/** Change table settings between hands, keeping your stack and the bots you're already playing. */
export function applySettings(s: GameState, settings: Settings): GameState {
  const g = clone(s)
  g.settings = settings
  const keep = g.players.slice(0, settings.opponents + 1)
  for (let i = keep.length; i <= settings.opponents; i++) keep.push(makePlayer(i, BOTS[i - 1].name, settings.startingStack, BOTS[i - 1].style))
  g.players = keep
  g.button = g.button % keep.length
  return g
}

export const nextSeat = (s: GameState, i: number) => (i + 1) % s.players.length
const canAct = (p: Player) => !p.folded && !p.allIn
const needsAction = (s: GameState, p: Player) => canAct(p) && (!p.acted || p.bet < s.currentBet)
export const livePlayers = (s: GameState) => s.players.filter((p) => !p.folded)
export const potTotal = (s: GameState) => s.players.reduce((t, p) => t + p.committed, 0)
export const isHeadsUp = (s: GameState) => s.players.length === 2

export function blindSeats(s: GameState): { sb: number; bb: number } {
  if (isHeadsUp(s)) return { sb: s.button, bb: nextSeat(s, s.button) }
  const sb = nextSeat(s, s.button)
  return { sb, bb: nextSeat(s, sb) }
}

function post(g: GameState, i: number, amount: number) {
  const p = g.players[i]
  const a = Math.min(amount, p.stack)
  p.stack -= a
  p.bet += a
  p.committed += a
  if (p.stack === 0) p.allIn = true
  return a
}

function firstToAct(g: GameState, from: number): number {
  for (let k = 0, i = from; k < g.players.length; k++, i = nextSeat(g, i)) if (needsAction(g, g.players[i])) return i
  return -1
}

export function canStartHand(s: GameState) {
  return s.phase === 'done' && s.players[0].stack > 0
}

export function startHand(s: GameState, deck: Card[] = shuffledDeck()): GameState {
  const g = clone(s)
  const { settings } = g
  g.log = []
  for (const p of g.players) {
    if (!p.isHero && p.stack < settings.bigBlind) {
      p.stack = settings.startingStack
      p.rebuys++
      g.log.push({ street: 'preflop', who: p.id, text: `${p.name} rebuys for $${settings.startingStack}` })
    }
    Object.assign(p, { hole: [], folded: false, allIn: false, bet: 0, committed: 0, acted: false, lastAction: undefined, preRaises: 0, preCalls: 0, limps: 0, postBets: 0, postCalls: 0 })
  }
  g.handNo++
  g.heroStart = g.players[0].stack
  g.button = nextSeat(g, g.button)
  g.board = []
  g.deck = [...deck]
  g.street = 'preflop'
  g.result = undefined
  const { sb, bb } = blindSeats(g)
  const sbAmt = post(g, sb, smallBlind(settings))
  const bbAmt = post(g, bb, settings.bigBlind)
  g.players[sb].lastAction = `Small blind $${sbAmt}`
  g.players[bb].lastAction = `Big blind $${bbAmt}`
  g.currentBet = settings.bigBlind
  g.minRaise = settings.bigBlind
  for (let round = 0; round < 2; round++) for (let k = 0, i = nextSeat(g, g.button); k < g.players.length; k++, i = nextSeat(g, i)) g.players[i].hole.push(g.deck.pop()!)
  g.toAct = firstToAct(g, nextSeat(g, bb))
  g.phase = g.toAct < 0 ? 'dealing' : 'betting'
  return g
}

export interface Legal {
  toCall: number
  canCheck: boolean
  canRaise: boolean
  minTo: number
  maxTo: number
  /** Whether a raise now is the first bet of the street ("Bet") or a raise. */
  isBet: boolean
}

export function legal(s: GameState, i = s.toAct): Legal {
  const p = s.players[i]
  const toCall = Math.min(s.currentBet - p.bet, p.stack)
  const othersCanAct = s.players.some((o) => o.id !== i && canAct(o))
  const maxTo = p.bet + p.stack
  return {
    toCall,
    canCheck: s.currentBet === p.bet,
    canRaise: p.stack > toCall && othersCanAct,
    minTo: Math.min(s.currentBet + s.minRaise, maxTo),
    maxTo,
    isBet: s.currentBet === 0,
  }
}

export function act(s: GameState, move: Move): GameState {
  if (s.phase !== 'betting') return s
  const g = clone(s)
  const i = g.toAct
  const p = g.players[i]
  const l = legal(g, i)
  let text = ''
  switch (move.type) {
    case 'fold':
      if (l.canCheck) return act(s, { type: 'check' })
      p.folded = true
      text = 'Fold'
      break
    case 'check':
      if (!l.canCheck) return s
      text = 'Check'
      break
    case 'call': {
      if (l.canCheck) return act(s, { type: 'check' })
      const callingRaise = g.street === 'preflop' && g.currentBet > g.settings.bigBlind
      post(g, i, l.toCall)
      text = p.allIn ? `All-in $${p.bet}` : `Call $${l.toCall}`
      if (g.street !== 'preflop') p.postCalls++
      else if (callingRaise) p.preCalls++
      else p.limps++
      break
    }
    case 'raise': {
      if (!l.canRaise) return act(s, { type: 'call' })
      const to = Math.round(Math.max(l.minTo, Math.min(l.maxTo, move.to)))
      const raiseBy = to - g.currentBet
      post(g, i, to - p.bet)
      if (raiseBy >= g.minRaise) g.minRaise = raiseBy
      g.currentBet = Math.max(g.currentBet, to)
      for (const o of g.players) if (o.id !== i && canAct(o)) o.acted = false
      text = p.allIn ? `All-in $${p.bet}` : l.isBet ? `Bet $${to}` : `Raise to $${to}`
      if (g.street === 'preflop') p.preRaises++
      else p.postBets++
      break
    }
  }
  p.acted = true
  p.lastAction = text
  g.log.push({ street: g.street, who: i, text: `${p.name}: ${text}` })

  if (livePlayers(g).length === 1) return finishByFold(g)
  const next = firstToAct(g, nextSeat(g, i))
  if (next < 0) {
    g.phase = 'dealing'
    g.toAct = -1
  } else g.toAct = next
  return g
}

const NEXT: Record<Street, Street> = { preflop: 'flop', flop: 'turn', turn: 'river', river: 'river' }

/** Deal the next street, or go to showdown after the river. */
export function advance(s: GameState): GameState {
  if (s.phase !== 'dealing') return s
  const g = clone(s)
  if (g.street === 'river') return showdown(g)
  for (const p of g.players) {
    p.bet = 0
    p.acted = false
    if (!p.folded && !p.allIn) p.lastAction = undefined
  }
  g.currentBet = 0
  g.minRaise = g.settings.bigBlind
  g.street = NEXT[g.street]
  g.deck.pop() // burn
  const n = g.street === 'flop' ? 3 : 1
  for (let k = 0; k < n; k++) g.board.push(g.deck.pop()!)
  g.log.push({ street: g.street, who: -1, text: `${g.street[0].toUpperCase() + g.street.slice(1)}` })
  // With at most one player able to bet, the rest of the board just runs out.
  if (g.players.filter(canAct).length < 2) {
    g.phase = 'dealing'
    g.toAct = -1
  } else {
    g.toAct = firstToAct(g, nextSeat(g, g.button))
    g.phase = 'betting'
  }
  return g
}

/** Order for odd chips and showing: clockwise from the button's left. */
function seatOrder(g: GameState): number[] {
  const out: number[] = []
  for (let k = 0, i = nextSeat(g, g.button); k < g.players.length; k++, i = nextSeat(g, i)) out.push(i)
  return out
}

/** Split the chips into a main pot and side pots by how much each player put in. */
export function buildPots(players: Player[]): Pot[] {
  const live = players.filter((p) => !p.folded)
  const levels = [...new Set(live.map((p) => p.committed))].sort((a, b) => a - b)
  const pots: Pot[] = []
  let prev = 0
  for (const level of levels) {
    const amount = players.reduce((t, p) => t + Math.max(0, Math.min(p.committed, level) - prev), 0)
    const eligible = live.filter((p) => p.committed >= level).map((p) => p.id)
    if (amount > 0) {
      // Chips matched by the same players merge into one pot.
      const last = pots[pots.length - 1]
      if (last && last.eligible.length === eligible.length) last.amount += amount
      else pots.push({ amount, eligible, winners: [] })
    }
    prev = level
  }
  // Chips a folded player put in above every live player's total (rare) go to the last pot.
  const leftover = players.reduce((t, p) => t + Math.max(0, p.committed - prev), 0)
  if (leftover && pots.length) pots[pots.length - 1].amount += leftover
  return pots
}

function showdown(g: GameState): GameState {
  const scores = g.players.map((p) => (p.folded ? undefined : score([...p.hole, ...g.board])))
  const pots = buildPots(g.players)
  const won = g.players.map(() => 0)
  const order = seatOrder(g)
  for (const pot of pots) {
    const best = Math.max(...pot.eligible.map((id) => scores[id]!))
    pot.winners = order.filter((id) => pot.eligible.includes(id) && scores[id] === best)
    const share = Math.floor(pot.amount / pot.winners.length)
    let odd = pot.amount - share * pot.winners.length
    for (const id of pot.winners) {
      won[id] += share + (odd > 0 ? 1 : 0)
      odd--
    }
  }
  for (const p of g.players) p.stack += won[p.id]
  g.result = { pots, won, byFold: false, scores }
  g.phase = 'done'
  g.toAct = -1
  return g
}

function finishByFold(g: GameState): GameState {
  const winner = livePlayers(g)[0]
  const amount = potTotal(g)
  winner.stack += amount
  const won = g.players.map((p) => (p.id === winner.id ? amount : 0))
  g.result = { pots: [{ amount, eligible: [winner.id], winners: [winner.id] }], won, byFold: true, scores: g.players.map(() => undefined) }
  g.phase = 'done'
  g.toAct = -1
  return g
}

export function rebuyHero(s: GameState): GameState {
  const g = clone(s)
  g.players[0].stack = g.settings.startingStack
  g.players[0].rebuys++
  g.heroStart = g.players[0].stack
  return g
}

/** Seat names relative to the button, for the coach's position advice. */
export function positionOf(s: GameState, i: number): { short: string; name: string } {
  const n = s.players.length
  const offset = (i - s.button + n) % n
  if (n === 2) return offset === 0 ? { short: 'BTN', name: 'Button (small blind)' } : { short: 'BB', name: 'Big blind' }
  if (offset === 0) return { short: 'BTN', name: 'Button' }
  if (offset === 1) return { short: 'SB', name: 'Small blind' }
  if (offset === 2) return { short: 'BB', name: 'Big blind' }
  const early = offset - 3 // 0 = first to act before the flop
  const middleSeats = n - 3
  if (early === 0) return { short: 'UTG', name: 'Under the gun' }
  if (early === middleSeats - 1) return { short: 'CO', name: 'Cutoff' }
  return { short: 'MP', name: 'Middle position' }
}
