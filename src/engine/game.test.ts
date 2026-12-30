import { describe as suite, expect, it } from 'vitest'
import { botMove } from './bot'
import { type Card, mulberry32, newDeck, parseCards, shuffledDeck } from './cards'
import { act, advance, blindSeats, buildPots, DEFAULT_SETTINGS, type GameState, legal, newGame, type Player, startHand } from './game'

const settings = (opponents: number) => ({ ...DEFAULT_SETTINGS, opponents })

/** A deck that deals the given hole cards (seat order from the button's left) and board, top of deck last. */
function stacked(g: GameState, holes: string[], board: string): Card[] {
  const n = g.players.length
  const button = (g.button + 1) % n // startHand moves the button first
  const order = Array.from({ length: n }, (_, k) => (button + 1 + k) % n)
  const deal: Card[] = []
  const hs = holes.map(parseCards)
  for (let r = 0; r < 2; r++) for (const seat of order) deal.push(hs[seat][r])
  const b = parseCards(board)
  const burn = (): Card => rest.pop()!
  const used = new Set([...deal, ...b])
  const rest = newDeck().filter((c) => !used.has(c))
  const seq = [...deal, burn(), b[0], b[1], b[2], burn(), b[3], burn(), b[4]]
  return [...rest, ...seq.reverse()]
}

function runToEnd(g: GameState): GameState {
  while (g.phase === 'dealing') g = advance(g)
  return g
}

const chips = (g: GameState) => g.players.reduce((t, p) => t + p.stack + p.committed * (g.phase === 'done' ? 0 : 1), 0)

suite('blinds and order', () => {
  it('heads-up: the button posts the small blind and acts first before the flop', () => {
    let g = newGame(settings(1), 1000, 1)
    g = startHand(g, shuffledDeck(mulberry32(1)))
    expect(g.button).toBe(0)
    const { sb, bb } = blindSeats(g)
    expect(sb).toBe(0)
    expect(g.players[sb].bet).toBe(5)
    expect(g.players[bb].bet).toBe(10)
    expect(g.toAct).toBe(0)
    g = act(g, { type: 'call' })
    expect(g.toAct).toBe(1) // big blind gets the option
    g = act(g, { type: 'check' })
    expect(g.phase).toBe('dealing')
    g = advance(g)
    expect(g.board).toHaveLength(3)
    expect(g.toAct).toBe(1) // after the flop the big blind acts first heads-up
  })

  it('six-handed: under the gun acts first, then the blinds act last', () => {
    let g = newGame(settings(5), 1000, 5)
    g = startHand(g, shuffledDeck(mulberry32(2)))
    expect(g.button).toBe(0)
    expect(blindSeats(g)).toEqual({ sb: 1, bb: 2 })
    expect(g.toAct).toBe(3)
    for (const seat of [3, 4, 5, 0]) {
      expect(g.toAct).toBe(seat)
      g = act(g, { type: 'fold' })
    }
    expect(g.toAct).toBe(1)
    g = act(g, { type: 'fold' })
    expect(g.phase).toBe('done')
    expect(g.result!.byFold).toBe(true)
    expect(g.players[2].stack).toBe(1005)
  })
})

suite('raises', () => {
  it('enforces the minimum raise and reopens the action', () => {
    let g = startHand(newGame(settings(2), 1000, 2), shuffledDeck(mulberry32(3)))
    // 3 players, button 0: SB 1, BB 2, button acts first.
    expect(g.toAct).toBe(0)
    expect(legal(g).minTo).toBe(20)
    g = act(g, { type: 'raise', to: 15 }) // too small: bumped to the minimum
    expect(g.players[0].bet).toBe(20)
    expect(legal(g).minTo).toBe(30)
    g = act(g, { type: 'raise', to: 60 }) // SB re-raises by 40
    expect(legal(g).minTo).toBe(100)
    g = act(g, { type: 'fold' })
    expect(g.toAct).toBe(0)
    g = act(g, { type: 'call' })
    expect(g.phase).toBe('dealing')
    expect(g.players[0].committed).toBe(60)
  })

  it('returns an uncalled bet', () => {
    let g = startHand(newGame(settings(1), 1000, 1), shuffledDeck(mulberry32(4)))
    g = act(g, { type: 'raise', to: 300 })
    g = act(g, { type: 'fold' })
    expect(g.players[0].stack).toBe(1010)
    expect(g.players[1].stack).toBe(990)
  })
})

suite('pots', () => {
  const p = (id: number, committed: number, folded = false) => ({ id, committed, folded }) as Player

  it('builds side pots from all-ins of different sizes', () => {
    const pots = buildPots([p(0, 100), p(1, 300), p(2, 500), p(3, 50, true)])
    expect(pots).toEqual([
      { amount: 350, eligible: [0, 1, 2], winners: [] },
      { amount: 400, eligible: [1, 2], winners: [] },
      { amount: 200, eligible: [2], winners: [] },
    ])
  })

  it('pays side pots to the right players at showdown', () => {
    let g = newGame(settings(2), 100, 2)
    g.players[1].stack = 300
    g.players[2].stack = 500
    // Seat 0 has the best hand, seat 1 second best, seat 2 worst.
    g = startHand(g, stacked(g, ['As Ah', 'Ks Kh', '7c 2d'], '3s 8d 9c Jh 4s'))
    g = act(g, { type: 'raise', to: 100 }) // seat 0 all-in
    g = act(g, { type: 'raise', to: 300 }) // seat 1 all-in
    g = act(g, { type: 'call' }) // seat 2 calls 300
    g = runToEnd(g)
    expect(g.phase).toBe('done')
    expect(g.players.map((pl) => pl.stack)).toEqual([300, 400, 200])
  })

  it('splits a pot when the board plays', () => {
    let g = newGame(settings(1), 1000, 1)
    g = startHand(g, stacked(g, ['2c 3d', '4c 5d'], 'As Ks Qd Jc Th'))
    g = act(g, { type: 'raise', to: 1000 })
    g = act(g, { type: 'call' })
    g = runToEnd(g)
    expect(g.players.map((pl) => pl.stack)).toEqual([1000, 1000])
    expect(g.result!.pots[0].winners).toHaveLength(2)
  })
})

suite('bots', () => {
  it('play hundreds of hands without losing or creating chips', () => {
    const rng = mulberry32(99)
    let g = newGame(settings(5), 1000, 0)
    let rebuys = 0
    for (let hand = 0; hand < 150; hand++) {
      if (g.players[0].stack === 0) g.players[0].stack = 1000
      const before = g.players.reduce((t, pl) => t + pl.rebuys, 0)
      g = startHand(g, shuffledDeck(rng))
      rebuys += g.players.reduce((t, pl) => t + pl.rebuys, 0) - before
      const total = chips(g)
      for (let steps = 0; g.phase !== 'done' && steps < 500; steps++) {
        if (g.phase === 'dealing') g = advance(g)
        else g = act(g, botMove(g, rng))
        expect(chips(g)).toBe(total)
      }
      expect(g.phase).toBe('done')
      expect(g.players.every((pl) => pl.stack >= 0)).toBe(true)
    }
    expect(rebuys).toBeGreaterThanOrEqual(0)
  }, 60000)
})
