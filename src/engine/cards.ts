/** A card is 0..51: rank = card >> 2 (0 = deuce … 12 = ace), suit = card & 3. */
export type Card = number

export const RANK_CHARS = '23456789TJQKA'
export const SUIT_GLYPHS = ['♠', '♥', '♦', '♣'] as const
const RANK_NAMES = ['Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King', 'Ace']
const RANK_PLURALS = ['Twos', 'Threes', 'Fours', 'Fives', 'Sixes', 'Sevens', 'Eights', 'Nines', 'Tens', 'Jacks', 'Queens', 'Kings', 'Aces']

export const rankOf = (c: Card) => c >> 2
export const suitOf = (c: Card) => c & 3
export const makeCard = (rank: number, suit: number): Card => (rank << 2) | suit
export const isRed = (c: Card) => suitOf(c) === 1 || suitOf(c) === 2

/** Rank as printed on the card: 2–10, J, Q, K, A. */
export const rankLabel = (c: Card) => (rankOf(c) === 8 ? '10' : RANK_CHARS[rankOf(c)])
export const suitGlyph = (c: Card) => SUIT_GLYPHS[suitOf(c)]
export const cardLabel = (c: Card) => rankLabel(c) + suitGlyph(c)
export const rankName = (r: number) => RANK_NAMES[r]
export const rankPlural = (r: number) => RANK_PLURALS[r]

/** Parses "As", "Td", "10h" … into a card. Handy for tests. */
export function parseCard(s: string): Card {
  const suit = 'shdc'.indexOf(s[s.length - 1].toLowerCase())
  const r = s.slice(0, -1).toUpperCase()
  const rank = r === '10' ? 8 : RANK_CHARS.indexOf(r)
  if (suit < 0 || rank < 0) throw new Error(`Bad card: ${s}`)
  return makeCard(rank, suit)
}
export const parseCards = (s: string) => s.trim().split(/\s+/).filter(Boolean).map(parseCard)

export function newDeck(): Card[] {
  return Array.from({ length: 52 }, (_, i) => i)
}

export type Rng = () => number

/** Small, fast, seedable RNG so the coach's simulated odds don't jitter between renders. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A well-shuffled deck for real play. */
export function shuffledDeck(rng: Rng = cryptoRandom): Card[] {
  const d = newDeck()
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[d[i], d[j]] = [d[j], d[i]]
  }
  return d
}

function cryptoRandom(): number {
  const buf = new Uint32Array(1)
  globalThis.crypto.getRandomValues(buf)
  return buf[0] / 4294967296
}

/** Starting-hand class like "AKs", "QQ" or "T9o" (high card first). */
export function handCode(hole: readonly Card[]): string {
  const [a, b] = hole
  const hi = Math.max(rankOf(a), rankOf(b))
  const lo = Math.min(rankOf(a), rankOf(b))
  if (hi === lo) return RANK_CHARS[hi] + RANK_CHARS[lo]
  return RANK_CHARS[hi] + RANK_CHARS[lo] + (suitOf(a) === suitOf(b) ? 's' : 'o')
}

/** "Ace-King suited", "Pocket Queens", "Ten-Nine offsuit". */
export function handCodeName(code: string): string {
  const hi = RANK_CHARS.indexOf(code[0])
  const lo = RANK_CHARS.indexOf(code[1])
  if (hi === lo) return `Pocket ${rankPlural(hi)}`
  return `${rankName(hi)}-${rankName(lo)} ${code[2] === 's' ? 'suited' : 'offsuit'}`
}
