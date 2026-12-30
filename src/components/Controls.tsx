import type { Advice, Choice } from '../engine/coach'
import { type GameState, legal, potTotal } from '../engine/game'

interface Props {
  s: GameState
  advice?: Advice
  showBest: boolean
  raiseTo: number
  onRaiseTo: (x: number) => void
  onPlay: (c: Choice, to?: number) => void
  onNext: () => void
  onRebuy: () => void
}

export function Controls({ s, advice, showBest, raiseTo, onRaiseTo, onPlay, onNext, onRebuy }: Props) {
  const hero = s.players[0]
  if (s.phase === 'done' || s.handNo === 0) {
    if (hero.stack === 0)
      return (
        <div className="controls">
          <div className="broke">
            <span>You're out of chips.</span>
            <button className="btn btn-gold" onClick={onRebuy}>
              Rebuy ${s.settings.startingStack.toLocaleString()}
            </button>
          </div>
        </div>
      )
    return (
      <div className="controls">
        <HandSummary s={s} />
        <button className="btn btn-gold btn-deal" onClick={onNext} autoFocus>
          {s.handNo === 0 ? 'Deal the first hand' : 'Next hand'} <kbd>Space</kbd>
        </button>
      </div>
    )
  }

  if (s.phase !== 'betting' || s.toAct !== 0) {
    const who = s.toAct >= 0 ? s.players[s.toAct] : undefined
    return (
      <div className="controls">
        <span className="prompt-text waiting">{hero.folded ? 'You folded. ' : ''}{who ? `${who.name} is thinking…` : 'Dealing…'}</span>
      </div>
    )
  }

  const l = legal(s, 0)
  const pot = potTotal(s)
  const bb = s.settings.bigBlind
  const best = showBest ? advice?.best : undefined
  const clamp = (x: number) => Math.max(l.minTo, Math.min(l.maxTo, Math.round(x / bb) * bb || l.minTo))
  // Pot-sized raise: call first, then raise by the whole pot.
  const potRaise = (frac: number) => clamp(s.currentBet + (pot + l.toCall) * frac)
  const presets = l.isBet
    ? [
        { label: '⅓', to: clamp(pot / 3) },
        { label: '½', to: clamp(pot / 2) },
        { label: '⅔', to: clamp((pot * 2) / 3) },
        { label: 'Pot', to: clamp(pot) },
      ]
    : s.street === 'preflop'
      ? [
          { label: '2.5×', to: clamp(s.currentBet * 2.5) },
          { label: '3×', to: clamp(s.currentBet * 3) },
          { label: '4×', to: clamp(s.currentBet * 4) },
          { label: 'Pot', to: potRaise(1) },
        ]
      : [
          { label: '½', to: potRaise(0.5) },
          { label: '¾', to: potRaise(0.75) },
          { label: 'Pot', to: potRaise(1) },
        ]
  const allIn = raiseTo >= l.maxTo

  return (
    <div className="controls">
      <div className="action-row">
        <ActionButton label="Fold" k="F" best={best === 'fold'} onClick={() => onPlay('fold')} disabled={l.canCheck} />
        {l.canCheck ? (
          <ActionButton label="Check" k="C" best={best === 'check'} onClick={() => onPlay('check')} />
        ) : (
          <ActionButton label={l.toCall >= hero.stack ? `All-in $${l.toCall.toLocaleString()}` : `Call $${l.toCall.toLocaleString()}`} k="C" best={best === 'call'} onClick={() => onPlay('call')} />
        )}
        {l.canRaise && (
          <div className={`raise-box ${best === 'raise' ? 'is-best' : ''}`}>
            {best === 'raise' && <span className="best-tag">Coach</span>}
            <div className="raise-presets">
              {presets.map((p) => (
                <button key={p.label} className={`preset ${raiseTo === p.to ? 'on' : ''}`} onClick={() => onRaiseTo(p.to)}>
                  {p.label}
                </button>
              ))}
              <button className={`preset ${allIn ? 'on' : ''}`} onClick={() => onRaiseTo(l.maxTo)}>
                All-in
              </button>
            </div>
            <input
              className="raise-slider"
              type="range"
              min={l.minTo}
              max={l.maxTo}
              step={l.maxTo - l.minTo > bb * 4 ? bb : 1}
              value={raiseTo}
              onChange={(e) => onRaiseTo(Number(e.target.value))}
              aria-label="Raise amount"
            />
            <button className="btn btn-gold raise-go" onClick={() => onPlay('raise', raiseTo)}>
              {allIn ? 'All-in' : l.isBet ? 'Bet' : 'Raise to'} ${raiseTo.toLocaleString()} <kbd>R</kbd>
            </button>
          </div>
        )}
      </div>
      {showBest && advice && (
        <div className="ev-hint">
          {advice.toCall > 0 ? `Pot odds: you need ${Math.round(advice.needed * 100)}% · you have ${Math.round(advice.equity.equity * 100)}%` : `You win ${Math.round(advice.equity.equity * 100)}% of the time from here`}
        </div>
      )}
    </div>
  )
}

function ActionButton({ label, k, best, onClick, disabled }: { label: string; k: string; best: boolean; onClick: () => void; disabled?: boolean }) {
  return (
    <button className={`action-btn ${best ? 'is-best' : ''}`} onClick={onClick} disabled={disabled}>
      {best && <span className="best-tag">Coach</span>}
      <span className="action-label">
        {label}
        <kbd>{k}</kbd>
      </span>
    </button>
  )
}

function HandSummary({ s }: { s: GameState }) {
  if (!s.result) return <span className="prompt-text">Take a seat. Blinds are ${Math.floor(s.settings.bigBlind / 2)}/${s.settings.bigBlind}.</span>
  const net = s.players[0].stack - s.heroStart
  const winners = [...new Set(s.result.pots.flatMap((p) => p.winners))].map((id) => s.players[id].name)
  const text = winners.length === 1 ? (winners[0] === 'You' ? 'You win' : `${winners[0]} wins`) : `${winners.join(' and ')} split`
  return (
    <span className="hand-summary">
      <b>{text}</b>
      {s.result.byFold ? ' — everyone else folded.' : ' at showdown.'}
      <span className={net > 0 ? 'pos' : net < 0 ? 'neg' : 'muted'}>
        {' '}
        {net > 0 ? `+$${net.toLocaleString()}` : net < 0 ? `−$${(-net).toLocaleString()}` : '±$0'} this hand
      </span>
    </span>
  )
}
