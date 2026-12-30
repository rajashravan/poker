import { expect, it } from 'vitest'
import { mulberry32, parseCards } from './cards'
import { equity } from './equity'
import { STARTING_HANDS, topShare } from './preflop'

it('aces beat one random hand about 85% of the time', () => {
  const e = equity({ hole: parseCards('As Ah'), board: [], ranges: [1], iterations: 20000, rng: mulberry32(3) })
  expect(e.equity).toBeGreaterThan(0.83)
  expect(e.equity).toBeLessThan(0.87)
})

it('seven-deuce offsuit is a big underdog to one random hand', () => {
  const e = equity({ hole: parseCards('7c 2d'), board: [], ranges: [1], iterations: 20000, rng: mulberry32(4) })
  expect(e.equity).toBeGreaterThan(0.32)
  expect(e.equity).toBeLessThan(0.37)
})

it('equity shrinks against more players and tighter ranges', () => {
  const hole = parseCards('Ks Qs')
  const one = equity({ hole, board: [], ranges: [1], iterations: 8000 }).equity
  const three = equity({ hole, board: [], ranges: [1, 1, 1], iterations: 8000 }).equity
  const tight = equity({ hole, board: [], ranges: [0.05], iterations: 8000 }).equity
  expect(three).toBeLessThan(one)
  expect(tight).toBeLessThan(one)
})

it('a made nut flush on the river wins every time', () => {
  const e = equity({ hole: parseCards('Ah Kh'), board: parseCards('2h 7h 9h Jc 3d'), ranges: [1, 1], iterations: 2000 })
  expect(e.win).toBe(1)
})

it('a flush draw is an underdog against a set', () => {
  // Top 1% is aces or kings, both a set on this board: the draw has roughly 25%.
  const e = equity({ hole: parseCards('8h 7h'), board: parseCards('Ah 2h Kc'), ranges: [0.01], iterations: 20000, rng: mulberry32(5) })
  expect(e.equity).toBeGreaterThan(0.2)
  expect(e.equity).toBeLessThan(0.33)
})

it('ranks starting hands sensibly', () => {
  expect(STARTING_HANDS.size).toBe(169)
  expect(topShare(parseCards('As Ad'))).toBeLessThan(0.01)
  expect(topShare(parseCards('As Kd'))).toBeLessThan(0.06)
  expect(topShare(parseCards('7c 2d'))).toBeGreaterThan(0.9)
  expect(topShare(parseCards('Ks Kd'))).toBeLessThan(topShare(parseCards('Qs Qd')))
  expect(topShare(parseCards('Js Ts'))).toBeLessThan(topShare(parseCards('Jd Tc')))
})
