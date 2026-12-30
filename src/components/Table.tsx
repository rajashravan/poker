import type { CSSProperties } from 'react'
import { describe as describeHand, bestFive } from '../engine/evaluate'
import { type GameState, type Player, potTotal, STYLES } from '../engine/game'
import { ChipStack, PlayingCard } from './PlayingCard'

/** Seat spots around the oval (x%, y%), hero first, then clockwise (to the hero's left). */
const SPOTS: Record<string, [number, number]> = {
  hero: [50, 86],
  lb: [11, 64],
  lt: [14, 20],
  top: [50, 12],
  rt: [86, 20],
  rb: [89, 64],
}
const LAYOUT: Record<number, string[]> = {
  1: ['top'],
  2: ['lt', 'rt'],
  3: ['lb', 'top', 'rb'],
  4: ['lb', 'lt', 'rt', 'rb'],
  5: ['lb', 'lt', 'top', 'rt', 'rb'],
}

const CENTER: [number, number] = [50, 46]
const toward = ([x, y]: [number, number], t: number): [number, number] => [x + (CENTER[0] - x) * t, y + (CENTER[1] - y) * t]

export function Table({ s, onSeatInfo }: { s: GameState; onSeatInfo?: (p: Player) => void }) {
  const spots = ['hero', ...LAYOUT[s.players.length - 1]]
  const done = s.phase === 'done'
  const showdown = done && s.result && !s.result.byFold
  const pot = potTotal(s)
  const streetBets = s.players.reduce((t, p) => t + p.bet, 0)
  const middle = done ? 0 : pot - streetBets

  // At showdown, light up the winning cards.
  const winners = s.result?.pots[0]?.winners ?? []
  const winningCards = new Set<number>()
  if (showdown) for (const id of winners) for (const c of bestFive([...s.players[id].hole, ...s.board])) winningCards.add(c)

  return (
    <div className="felt">
      <div className="table-oval">
        <div className="table-rail" />
        <div className="table-cloth">
          <div className="felt-texture" />
          <div className="table-logo">River</div>
        </div>
      </div>

      <div className="board-area">
        <div className="pot-line">
          {middle > 0 && (
            <span className="pot-pill">
              <ChipStack amount={middle} /> Pot ${middle.toLocaleString()}
            </span>
          )}
          {done && s.result && (
            <span className="pot-pill won">
              {s.result.pots.length > 1 ? `${s.result.pots.length} pots` : 'Pot'} ${s.result.pots.reduce((t, p) => t + p.amount, 0).toLocaleString()}
            </span>
          )}
        </div>
        <div className="board">
          {[0, 1, 2, 3, 4].map((k) =>
            s.board[k] !== undefined ? (
              <PlayingCard
                key={`${s.handNo}-${k}`}
                card={s.board[k]}
                delay={k < 3 ? k * 120 : 0}
                from={{ x: 0, y: -120 }}
                dim={showdown && !winningCards.has(s.board[k])}
                glow={showdown && winningCards.has(s.board[k])}
              />
            ) : (
              <div key={k} className="card-slot" />
            ),
          )}
        </div>
        <div className="street-label">{s.handNo > 0 ? `Hand ${s.handNo} · ${done ? 'Finished' : s.street[0].toUpperCase() + s.street.slice(1)}` : ''}</div>
      </div>

      {s.players.map((p, idx) => {
        const spot = SPOTS[spots[idx]]
        const [bx, by] = toward(spot, p.isHero ? 0.42 : 0.4)
        const isWinner = done && (s.result?.won[p.id] ?? 0) > 0
        return (
          <div key={p.id}>
            <Seat
              p={p}
              s={s}
              style={{ left: `${spot[0]}%`, top: `${spot[1]}%` }}
              isButton={s.button === p.id}
              toAct={s.phase === 'betting' && s.toAct === p.id}
              reveal={p.isHero || (!!showdown && !p.folded)}
              winner={isWinner}
              winningCards={winningCards}
              onInfo={onSeatInfo}
            />
            {p.bet > 0 && !done && (
              <div className="seat-bet" style={{ left: `${bx}%`, top: `${by}%` }}>
                <ChipStack amount={p.bet} />
                <span>${p.bet.toLocaleString()}</span>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

interface SeatProps {
  p: Player
  s: GameState
  style: CSSProperties
  isButton: boolean
  toAct: boolean
  reveal: boolean
  winner: boolean
  winningCards: Set<number>
  onInfo?: (p: Player) => void
}

function Seat({ p, s, style, isButton, toAct, reveal, winner, winningCards, onInfo }: SeatProps) {
  const done = s.phase === 'done'
  const net = done ? (s.result?.won[p.id] ?? 0) - p.committed : 0
  const score = s.result?.scores[p.id]
  const showdown = done && s.result && !s.result.byFold
  const style_ = p.style ? STYLES[p.style] : undefined
  return (
    <div className={`seat ${p.isHero ? 'seat-hero' : ''} ${p.folded ? 'is-folded' : ''} ${toAct ? 'is-acting' : ''} ${winner ? 'is-winner' : ''}`} style={style}>
      <div className="seat-cards">
        {p.hole.map((c, k) => (
          <PlayingCard
            key={`${s.handNo}-${k}`}
            card={c}
            size={p.isHero ? 'md' : 'sm'}
            faceDown={!reveal}
            delay={k * 160 + p.id * 60}
            dim={!!showdown && !p.folded && !winningCards.has(c) && winner}
            glow={!!showdown && winningCards.has(c) && winner}
          />
        ))}
      </div>
      <button className="seat-plate" type="button" onClick={() => onInfo?.(p)} title={style_ ? `${style_.label}: ${style_.blurb}` : undefined}>
        <span className="seat-avatar">{p.isHero ? '★' : p.name[0]}</span>
        <span className="seat-info">
          <span className="seat-name">
            {p.name}
            {style_ && <em className={`style-tag st-${style_.key}`}>{style_.label}</em>}
          </span>
          <span className="seat-stack">{p.allIn && !done ? 'All-in' : `$${p.stack.toLocaleString()}`}</span>
        </span>
        {isButton && <span className="dealer-btn">D</span>}
      </button>
      <div className="seat-status">
        {done && winner ? (
          <span className="badge badge-win">Wins ${(s.result!.won[p.id]).toLocaleString()}</span>
        ) : done && showdown && !p.folded && score !== undefined ? (
          <span className="badge">{describeHand(score)}</span>
        ) : p.lastAction ? (
          <span className={`badge ${p.lastAction.startsWith('Fold') ? 'badge-fold' : p.lastAction.match(/Raise|Bet|All-in/) ? 'badge-raise' : ''}`}>{p.lastAction}</span>
        ) : null}
        {done && winner && showdown && score !== undefined && <span className="badge badge-hand">{describeHand(score)}</span>}
        {done && p.isHero && net !== 0 && !winner && <span className="badge badge-loss">−${(-net).toLocaleString()}</span>}
      </div>
    </div>
  )
}
