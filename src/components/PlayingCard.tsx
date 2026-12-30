import type { CSSProperties } from 'react'
import { type Card, isRed, rankLabel, rankOf, suitGlyph } from '../engine/cards'

// Pip positions (x%, y%) for number cards; pips below the middle are drawn upside down.
const PIPS: Record<string, [number, number][]> = {
  '2': [[50, 18], [50, 82]],
  '3': [[50, 18], [50, 50], [50, 82]],
  '4': [[30, 18], [70, 18], [30, 82], [70, 82]],
  '5': [[30, 18], [70, 18], [50, 50], [30, 82], [70, 82]],
  '6': [[30, 18], [70, 18], [30, 50], [70, 50], [30, 82], [70, 82]],
  '7': [[30, 18], [70, 18], [50, 34], [30, 50], [70, 50], [30, 82], [70, 82]],
  '8': [[30, 18], [70, 18], [50, 34], [30, 50], [70, 50], [50, 66], [30, 82], [70, 82]],
  '9': [[30, 18], [70, 18], [30, 39], [70, 39], [50, 50], [30, 61], [70, 61], [30, 82], [70, 82]],
  '10': [[30, 18], [70, 18], [50, 29], [30, 39], [70, 39], [30, 61], [70, 61], [50, 71], [30, 82], [70, 82]],
}

const FACE_GLYPH: Record<string, string> = { J: '♞', Q: '♛', K: '♚' }

interface Props {
  card: Card
  faceDown?: boolean
  delay?: number
  /** Where the card flies in from, relative to its resting spot. */
  from?: { x: number; y: number }
  size?: 'sm' | 'md' | 'xs'
  /** Dim cards that don't play in the winning hand at showdown. */
  dim?: boolean
  glow?: boolean
}

export function PlayingCard({ card, faceDown = false, delay = 0, from = { x: 0, y: -260 }, size = 'md', dim, glow }: Props) {
  const style = {
    '--deal-delay': `${delay}ms`,
    '--from-x': `${from.x}px`,
    '--from-y': `${from.y}px`,
  } as CSSProperties
  const rank = rankLabel(card)
  const suit = suitGlyph(card)
  return (
    <div className={`card card-${size} ${dim ? 'is-dim' : ''} ${glow ? 'is-glow' : ''}`} style={style}>
      <div className={`card-inner ${faceDown ? 'is-down' : ''}`}>
        <div className={`card-face card-front ${isRed(card) ? 'red' : 'black'}`}>
          <Corner rank={rank} suit={suit} />
          <div className="card-center">
            {rankOf(card) === 12 ? (
              <span className="pip-ace">{suit}</span>
            ) : FACE_GLYPH[rank] ? (
              <div className="face-frame">
                <span className="face-glyph">{FACE_GLYPH[rank]}</span>
                <span className="face-letter">{rank}</span>
                <span className="face-suit">{suit}</span>
              </div>
            ) : (
              PIPS[rank].map(([x, y], i) => (
                <span key={i} className={`pip ${y > 50 ? 'flip' : ''} ${rank === '9' || rank === '10' ? 'pip-sm' : ''}`} style={{ left: `${x}%`, top: `${y}%` }}>
                  {suit}
                </span>
              ))
            )}
          </div>
          <Corner rank={rank} suit={suit} bottom />
        </div>
        <div className="card-face card-back">
          <div className="card-back-pattern" />
        </div>
      </div>
    </div>
  )
}

function Corner({ rank, suit, bottom }: { rank: string; suit: string; bottom?: boolean }) {
  return (
    <div className={`corner ${bottom ? 'corner-bottom' : ''}`}>
      <span className="corner-rank">{rank}</span>
      <span className="corner-suit">{suit}</span>
    </div>
  )
}

/** An inline text label for a card, colored by suit: "A♠". */
export function CardText({ card }: { card: Card }) {
  return <span className={`card-text ${isRed(card) ? 'red' : ''}`}>{rankLabel(card) + suitGlyph(card)}</span>
}

const CHIP_COLORS = [
  { v: 500, c: '#6c3fa0' },
  { v: 100, c: '#22252b' },
  { v: 25, c: '#1e8a52' },
  { v: 5, c: '#c0392b' },
  { v: 1, c: '#e8e2d0' },
]

/** A small stack of chips on the felt for a bet or the pot. */
export function ChipStack({ amount, max = 7 }: { amount: number; max?: number }) {
  const chips: string[] = []
  let rest = amount
  for (const { v, c } of CHIP_COLORS) {
    while (rest >= v && chips.length < max) {
      chips.push(c)
      rest -= v
    }
  }
  return (
    <span className="chip-stack" aria-hidden>
      {chips.reverse().map((c, i) => (
        <i key={i} style={{ '--c': c, bottom: `${i * 4}px` } as CSSProperties} />
      ))}
    </span>
  )
}
