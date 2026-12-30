import { type Advice, choiceText } from '../engine/coach'
import type { Equity } from '../engine/equity'
import { describe as describeHand, score } from '../engine/evaluate'
import { type GameState, positionOf, STYLES } from '../engine/game'
import { startingHand, TIERS, tierOf } from '../engine/preflop'
import type { Decision, Stats } from '../state/stats'
import { Toggle } from './Modals'
import { CardText } from './PlayingCard'

const pct = (x: number) => `${Math.round(x * 100)}%`

interface Props {
  s: GameState
  advice?: Advice
  live?: Equity
  quiz: boolean
  peek: boolean
  onPeek: () => void
  onToggleQuiz: () => void
  feedback?: Decision
  handDecisions: Decision[]
  stats: Stats
  onOpen: (m: 'hands' | 'rankings' | 'stats') => void
}

export function CoachPanel({ s, advice, live, quiz, peek, onPeek, onToggleQuiz, feedback, handDecisions, stats, onOpen }: Props) {
  const hero = s.players[0]
  const dealt = s.handNo > 0 && hero.hole.length === 2
  const heroTurn = s.phase === 'betting' && s.toAct === 0 && !!advice
  const hidden = quiz && !peek && heroTurn
  const done = s.phase === 'done'

  return (
    <aside className="coach">
      <header className="coach-head">
        <div>
          <div className="eyebrow">Coach</div>
          <h2>{heroTurn ? 'Your move' : done ? 'Hand review' : 'Your hand'}</h2>
        </div>
        <Toggle on={quiz} onChange={onToggleQuiz} label="Quiz me" small />
      </header>

      <div className="coach-body">
        {!dealt && (
          <div className="coach-card hero">
            <h3>Welcome to the table</h3>
            <p>You're playing no-limit Texas Hold'em against {s.players.length - 1} bots, each with their own style.</p>
            <p>When it's your turn, the coach works out your odds of winning, what the pot is offering you, and the play that makes the most money over time.</p>
            <p className="footnote">Turn on “Quiz me” to choose first and get graded.</p>
          </div>
        )}

        {dealt && <Situation s={s} />}

        {hidden && (
          <div className="coach-card quiz">
            <h3>Your call</h3>
            <p className="quiz-q">What's the best play here?</p>
            <p className="muted small">Pick an action below. The coach will grade it and explain.</p>
            <button className="link-btn" onClick={onPeek}>
              Show me the answer
            </button>
          </div>
        )}

        {heroTurn && !hidden && advice && <Recommendation a={advice} />}
        {heroTurn && !hidden && advice && <OddsCard a={advice} />}
        {heroTurn && !hidden && advice?.outs && advice.outs.total > 0 && <OutsCard a={advice} />}

        {!heroTurn && !done && dealt && !hero.folded && live && (
          <div className="coach-card compact">
            <h3>
              Your odds now <span className="muted small">vs their likely hands</span>
            </h3>
            <EquityBar e={live} />
          </div>
        )}

        {feedback && <FeedbackCard d={feedback} />}

        {done && handDecisions.length > 1 && (
          <div className="coach-card compact">
            <h3>This hand's decisions</h3>
            <ul className="review-list">
              {handDecisions.map((d, i) => (
                <li key={i} className={`grade-${d.grade}`}>
                  <span className="grade-icon sm">{d.grade === 'correct' ? '✓' : d.grade === 'close' ? '~' : '✕'}</span>
                  <span>
                    {d.street[0].toUpperCase() + d.street.slice(1)}: you chose <b>{d.chosen}</b>
                    {d.grade !== 'correct' && <span className="muted"> · coach: {d.bestText}</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {dealt && <Opponents s={s} advice={advice} />}

        {stats.decisions > 0 && (
          <div className="coach-card compact">
            <h3>
              Your progress
              <button className="link-btn" onClick={() => onOpen('stats')}>
                Details
              </button>
            </h3>
            <div className="stat-pair">
              <div>
                <span className="stat-big">{pct((stats.correct + stats.close) / stats.decisions)}</span>
                <span className="muted small">good decisions ({stats.decisions})</span>
              </div>
              <div>
                <span className="stat-big">{stats.streak}</span>
                <span className="muted small">in a row (best {stats.bestStreak})</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <footer className="coach-foot">
        <button className="link-btn" onClick={() => onOpen('hands')}>
          Starting hands
        </button>
        <button className="link-btn" onClick={() => onOpen('rankings')}>
          Hand rankings
        </button>
        <button className="link-btn" onClick={() => onOpen('stats')}>
          Progress
        </button>
      </footer>
    </aside>
  )
}

function Situation({ s }: { s: GameState }) {
  const hero = s.players[0]
  const pos = positionOf(s, 0)
  const sh = startingHand(hero.hole)
  const tier = tierOf(sh.top)
  const made = s.board.length >= 3 ? describeHand(score([...hero.hole, ...s.board])) : undefined
  return (
    <div className="coach-card hero">
      <div className="situation">
        <CardText card={hero.hole[0]} /> <CardText card={hero.hole[1]} />
        <span className="vs">{pos.name}</span>
      </div>
      {made ? (
        <p className="made">{made}</p>
      ) : (
        <p className="made">
          {sh.code} · <span className={`tier tier-${tier}`}>{TIERS[tier].label}</span> <span className="muted small">top {pct(sh.top)} of hands</span>
        </p>
      )}
      {hero.folded && <p className="muted small">You folded this hand.</p>}
    </div>
  )
}

function Recommendation({ a }: { a: Advice }) {
  return (
    <div className="coach-card">
      <h3>
        Coach's pick {a.borderline && <span className="close-tag">close call</span>}
      </h3>
      <div className="best-move">
        <strong>{choiceText(a)}</strong>
      </div>
      <ul className="why">
        {a.reasons.map((r, i) => (
          <li key={i}>{r}</li>
        ))}
      </ul>
    </div>
  )
}

export function EquityBar({ e }: { e: Equity }) {
  const w = e.win * 100
  const t = e.tie * 100
  return (
    <div className="eq">
      <div className="odds-bar">
        <i className="seg win" style={{ width: `${w}%` }}>
          {w >= 9 ? `${Math.round(w)}%` : ''}
        </i>
        <i className="seg push" style={{ width: `${t}%` }} />
        <i className="seg lose" style={{ width: `${100 - w - t}%` }}>
          {100 - w - t >= 9 ? `${Math.round(100 - w - t)}%` : ''}
        </i>
      </div>
      <div className="eq-legend">
        <span>
          <i className="dot win" /> Win {pct(e.win)}
        </span>
        {e.tie >= 0.005 && (
          <span>
            <i className="dot push" /> Split {pct(e.tie)}
          </span>
        )}
        <span>
          <i className="dot lose" /> Lose {pct(e.lose)}
        </span>
        <span className="muted">Equity {pct(e.equity)}</span>
      </div>
    </div>
  )
}

function OddsCard({ a }: { a: Advice }) {
  const have = a.equity.equity
  return (
    <div className="coach-card compact">
      <h3>
        The math <span className="muted small">vs their likely hands</span>
      </h3>
      <EquityBar e={a.equity} />
      {a.toCall > 0 && (
        <div className="gauge">
          <div className="gauge-track">
            <i className={`gauge-fill ${have >= a.needed ? 'good' : 'bad'}`} style={{ width: `${Math.min(100, have * 100)}%` }} />
            <i className="gauge-need" style={{ left: `${Math.min(100, a.needed * 100)}%` }} />
          </div>
          <div className="gauge-legend">
            <span>
              You have <b>{pct(have)}</b>
            </span>
            <span>
              Pot odds need <b>{pct(a.needed)}</b>
            </span>
          </div>
          <p className="footnote">
            Pot odds: you pay ${a.toCall.toLocaleString()} to win ${a.pot.toLocaleString()}, so you must win at least ${a.toCall.toLocaleString()} ÷ ${(a.pot + a.toCall).toLocaleString()} = {pct(a.needed)} of
            the time to break even.
          </p>
        </div>
      )}
    </div>
  )
}

function OutsCard({ a }: { a: Advice }) {
  const o = a.outs!
  return (
    <div className="coach-card compact">
      <h3>
        Outs <span className="muted small">cards that improve you</span>
      </h3>
      <div className="outs">
        {o.groups.map((g) => (
          <span key={g.label} className="mini">
            {g.label} <b>{g.count}</b>
          </span>
        ))}
        <span className="mini is-best">
          Total <b>{o.total}</b>
        </span>
      </div>
      <p className="footnote">Some outs may also help an opponent, so the real odds above can be lower than the rule of thumb.</p>
    </div>
  )
}

function FeedbackCard({ d }: { d: Decision }) {
  return (
    <div className={`coach-card feedback grade-${d.grade}`}>
      <div className="feedback-head">
        <span className="grade-icon">{d.grade === 'correct' ? '✓' : d.grade === 'close' ? '~' : '✕'}</span>
        <div>
          <strong>{d.grade === 'correct' ? 'Good play' : d.grade === 'close' ? 'Close' : 'Mistake'}</strong>
          <div className="muted small">{d.label}</div>
        </div>
      </div>
      <p>
        You chose <b>{d.chosen}</b>
        {d.grade !== 'correct' && (
          <>
            ; the coach picks <b>{d.bestText}</b>
          </>
        )}
        . {d.note}
      </p>
    </div>
  )
}

function Opponents({ s, advice }: { s: GameState; advice?: Advice }) {
  const opps = s.players.filter((p) => !p.isHero && !p.folded)
  if (!opps.length || s.phase === 'done') return null
  return (
    <div className="coach-card compact">
      <h3>
        Reading the table <span className="muted small">{opps.length} in the hand</span>
      </h3>
      <ul className="opp-list">
        {opps.map((p) => {
          const st = STYLES[p.style ?? 'reg']
          const range = advice?.opponents.find((o) => o.id === p.id)?.range
          return (
            <li key={p.id}>
              <div className="opp-top">
                <b>{p.name}</b> <em className={`style-tag st-${st.key}`}>{st.label}</em>
                {range !== undefined && range < 1 && <span className="muted small">likely top {pct(range)}</span>}
              </div>
              <div className="muted small">{st.tip}</div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
