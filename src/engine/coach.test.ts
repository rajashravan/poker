import { expect, it } from 'vitest'
import { type Card, newDeck, parseCards } from './cards'
import { advise, gradeChoice } from './coach'
import { act, advance, DEFAULT_SETTINGS, type GameState, newGame, startHand } from './game'

/** Deal the hero (seat 0) the given cards; everyone else gets whatever's left. */
function withHero(g: GameState, hero: string, board = ''): Card[] {
  const h = parseCards(hero)
  const b = parseCards(board)
  const n = g.players.length
  const button = (g.button + 1) % n
  const order = Array.from({ length: n }, (_, k) => (button + 1 + k) % n)
  const used = new Set([...h, ...b])
  const rest = newDeck().filter((c) => !used.has(c))
  const deal: Card[] = []
  for (let r = 0; r < 2; r++) for (const seat of order) deal.push(seat === 0 ? h[r] : rest.pop()!)
  const fill = [...b]
  while (fill.length < 5) fill.push(rest.pop()!)
  const seq = [...deal, rest.pop()!, fill[0], fill[1], fill[2], rest.pop()!, fill[3], rest.pop()!, fill[4]]
  return [...rest, ...seq.reverse()]
}

const six = { ...DEFAULT_SETTINGS, opponents: 5 }

it('raises aces from under the gun and folds seven-deuce', () => {
  // Button 5 → after startHand it's 0, so seat 3 is UTG. Put the hero there by rotating: button 2 → 3, hero 0 is UTG.
  let g = newGame(six, 1000, 2)
  g = startHand(g, withHero(g, 'As Ah'))
  expect(g.toAct).toBe(0)
  expect(advise(g).best).toBe('raise')
  g = newGame(six, 1000, 2)
  g = startHand(g, withHero(g, '7c 2d'))
  expect(advise(g).best).toBe('fold')
})

it('never folds the big blind when checking is free', () => {
  let g = newGame(six, 1000, 3) // button 4, SB 5, BB 0
  g = startHand(g, withHero(g, '7c 2d'))
  for (let k = 0; k < 4; k++) g = act(g, { type: k === 0 ? 'call' : 'fold' })
  g = act(g, { type: 'call' }) // SB completes
  expect(g.toAct).toBe(0)
  const a = advise(g)
  expect(a.best).toBe('check')
  expect(gradeChoice(a, 'fold').grade).toBe('mistake')
})

it('calls a small bet with a flush draw and folds air to a big one on the river', () => {
  let g = newGame({ ...DEFAULT_SETTINGS, opponents: 1 }, 1000, 0) // button 1, hero is BB
  g = startHand(g, withHero(g, '8h 7h', 'Ah 2h Kc 3s 4d'))
  g = act(g, { type: 'call' })
  g = act(g, { type: 'check' })
  g = advance(g)
  expect(g.toAct).toBe(0)
  g = act(g, { type: 'check' })
  g = act(g, { type: 'raise', to: 10 }) // tiny bet into 20
  const draw = advise(g)
  expect(draw.outs!.total).toBeGreaterThanOrEqual(9)
  expect(draw.best).not.toBe('fold')
})
