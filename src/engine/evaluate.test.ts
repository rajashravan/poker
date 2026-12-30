import { describe as suite, expect, it } from 'vitest'
import { parseCards } from './cards'
import { bestFive, categoryOf, describe, score } from './evaluate'

const s = (cards: string) => score(parseCards(cards))
const cat = (cards: string) => categoryOf(s(cards))

suite('score', () => {
  it('finds every category in 7 cards', () => {
    expect(cat('As Ks Qs Js Ts 2d 3c')).toBe(8)
    expect(cat('9h 9d 9s 9c 2d 3c 5h')).toBe(7)
    expect(cat('9h 9d 9s 4c 4d 3c 5h')).toBe(6)
    expect(cat('2h 7h 9h Jh Kh 3c 5d')).toBe(5)
    expect(cat('5d 6c 7h 8s 9d Kc 2h')).toBe(4)
    expect(cat('Ah 2d 3c 4s 5h Kd 9c')).toBe(4)
    expect(cat('Qh Qd Qs 4c 8d 3c 5h')).toBe(3)
    expect(cat('Qh Qd 4s 4c 8d 3c 5h')).toBe(2)
    expect(cat('Qh Qd 4s 9c 8d 3c 2h')).toBe(1)
    expect(cat('Ah Jd 4s 9c 8d 3c 2h')).toBe(0)
  })

  it('ranks the wheel below a six-high straight', () => {
    expect(s('Ah 2d 3c 4s 5h')).toBeLessThan(s('2d 3c 4s 5h 6d'))
  })

  it('treats a straight flush wheel as a straight flush, five high', () => {
    expect(describe(s('Ah 2h 3h 4h 5h Kd'))).toBe('Straight flush, Five high')
  })

  it('compares kickers', () => {
    expect(s('Ah Ad Kc 7s 5d 3c 2h')).toBeGreaterThan(s('Ah Ad Qc 7s 5d 3c 2h'))
    expect(s('Ks Kd 9c 9h Ah')).toBeGreaterThan(s('Ks Kd 9c 9h Qh'))
  })

  it('uses the best kicker with three pairs', () => {
    // Pairs of K, 9, 5 plus an ace: two pair kings and nines, ace kicker.
    expect(s('Ks Kd 9c 9h 5d 5c Ah')).toBe(s('Ks Kd 9c 9h Ah'))
    expect(s('Ks Kd 9c 9h 5d 5c 2h')).toBe(s('Ks Kd 9c 9h 5d'))
  })

  it('picks the best full house from two sets of trips', () => {
    expect(describe(s('8s 8d 8c Js Jd Jc 2h'))).toBe('Full house, Jacks full of Eights')
  })

  it('splits when the board plays', () => {
    const board = 'As Ks Qd Jc Th'
    expect(s(`${board} 2c 3d`)).toBe(s(`${board} 4h 5h`))
  })

  it('picks the higher flush', () => {
    expect(s('2h 7h 9h Jh Kh Ah 3c')).toBeGreaterThan(s('2h 7h 9h Jh Kh Qh 3c'))
  })
})

suite('describe and bestFive', () => {
  it('names hands in plain English', () => {
    expect(describe(s('As Ks Qs Js Ts'))).toBe('Royal flush')
    expect(describe(s('Kh Kd 4s 4c 8d'))).toBe('Two pair, Kings and Fours')
    expect(describe(s('Qh Qd 4s 9c 8d'))).toBe('Pair of Queens')
    expect(describe(s('5d 6c 7h 8s 9d'))).toBe('Straight, Nine high')
  })

  it('returns the five cards that play', () => {
    const cards = parseCards('As Ks Qs Js Ts 2d 3c')
    expect(bestFive(cards).sort()).toEqual(parseCards('As Ks Qs Js Ts').sort())
  })
})
