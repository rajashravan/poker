import { type ReactNode, useEffect, useState } from 'react'
import { handCodeName, parseCards } from '../engine/cards'
import { CATEGORIES, SEVEN_CARD_ODDS } from '../engine/evaluate'
import { BOTS, type Settings, STYLES } from '../engine/game'
import { gridCode, STARTING_HANDS, TIERS, tierOf } from '../engine/preflop'
import type { Stats } from '../state/stats'
import { PlayingCard } from './PlayingCard'

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={`modal ${wide ? 'wide' : ''}`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

export function Toggle({ on, onChange, label, small }: { on: boolean; onChange: (v: boolean) => void; label: ReactNode; small?: boolean }) {
  return (
    <label className={`switch ${small ? 'small' : ''}`}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="switch-track" />
      <span className="switch-label">{label}</span>
    </label>
  )
}

const EXAMPLES = ['Ah Kd 9s 6c 3h', 'Qs Qd 9c 6h 2s', 'Js Jh 5d 5c Ks', '7s 7h 7d Kc 2h', '9c Td Js Qh Kd', '2h 7h 9h Jh Kh', 'Ts Th Td 4c 4s', 'As Ah Ad Ac 8d', '5s 6s 7s 8s 9s']
const BLURBS = [
  'No pair. Your highest card plays.',
  'Two cards of the same rank.',
  'Two different pairs.',
  'Three cards of the same rank. Also called trips or a set.',
  'Five cards in a row, any suits. Aces play high or low (A-2-3-4-5).',
  'Five cards of the same suit.',
  'Three of a kind plus a pair.',
  'All four cards of one rank.',
  'A straight, all in one suit. A-K-Q-J-10 is a royal flush.',
]

export function HandRankingsModal({ onClose }: { onClose: () => void }) {
  return (
    <Modal title="Hand rankings" onClose={onClose} wide>
      <p className="muted">
        You make the best five-card hand from your two cards and the five on the board. Higher hands beat lower ones; within a rank, higher cards win, then the
        next-highest (the kicker). The odds show how often you finish with each hand by the river.
      </p>
      <div className="rankings">
        {[8, 7, 6, 5, 4, 3, 2, 1, 0].map((cat, i) => (
          <div key={cat} className="ranking">
            <span className="ranking-n">{i + 1}</span>
            <div className="ranking-text">
              <b>{CATEGORIES[cat]}</b>
              <span className="muted small">{BLURBS[cat]}</span>
            </div>
            <div className="ranking-cards">
              {parseCards(EXAMPLES[cat]).map((c) => (
                <PlayingCard key={c} card={c} size="xs" />
              ))}
            </div>
            <span className="ranking-odds">{(SEVEN_CARD_ODDS[cat] * 100).toFixed(SEVEN_CARD_ODDS[cat] < 0.01 ? 2 : 1)}%</span>
          </div>
        ))}
      </div>
    </Modal>
  )
}

export function StartingHandsModal({ onClose, highlight }: { onClose: () => void; highlight?: string }) {
  const [hover, setHover] = useState<string | undefined>(highlight)
  const info = hover ? STARTING_HANDS.get(hover) : undefined
  return (
    <Modal title="Starting hands" onClose={onClose} wide>
      <p className="muted">
        All 169 starting hands, ranked. Suited hands (both cards the same suit) are above the diagonal, offsuit below, pairs on it. The later you act, the more hands
        you can raise with: players behind you have fewer chances to hold something better.{highlight && ' Your current hand is outlined.'}
      </p>
      <div className="hands-layout">
        <div className="hand-grid">
          {Array.from({ length: 13 }, (_, row) =>
            Array.from({ length: 13 }, (_, col) => {
              const code = gridCode(row, col)
              const h = STARTING_HANDS.get(code)!
              return (
                <button
                  key={code}
                  className={`hg tier-bg-${tierOf(h.top)} ${code === highlight ? 'hg-hl' : ''}`}
                  onMouseEnter={() => setHover(code)}
                  onFocus={() => setHover(code)}
                  title={`${code}: top ${Math.round(h.top * 100)}%`}
                >
                  {code}
                </button>
              )
            }),
          )}
        </div>
        <div className="hands-side">
          {info && (
            <div className="coach-card compact">
              <div className="situation">{info.code}</div>
              <p className="muted small">{handCodeName(info.code)}</p>
              <p>
                Top <b>{Math.round(info.top * 100)}%</b> of hands · {TIERS[tierOf(info.top)].label}
              </p>
              <p className="muted small">{TIERS[tierOf(info.top)].note}.</p>
            </div>
          )}
          <div className="tier-legend">
            {TIERS.map((t, i) => (
              <div key={t.label} className="tier-row">
                <i className={`tier-bg-${i}`} />
                <span>
                  <b>{t.label}</b> <span className="muted small">top {Math.round(t.max * 100)}%</span>
                  <br />
                  <span className="muted small">{t.note}</span>
                </span>
              </div>
            ))}
          </div>
          <p className="footnote">Ranking from the Chen formula, a simple point system for starting hands. Treat it as a guide, not a law.</p>
        </div>
      </div>
    </Modal>
  )
}

const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '—')

export function StatsModal({ stats, onClose, onReset }: { stats: Stats; onClose: () => void; onReset: () => void }) {
  const good = stats.correct + stats.close
  return (
    <Modal title="Your progress" onClose={onClose} wide>
      <div className="stat-tiles">
        <div className="tile">
          <span className="tile-big">{pct(good, stats.decisions)}</span>
          <span className="tile-label">good decisions ({stats.decisions} graded)</span>
        </div>
        <div className="tile">
          <span className="tile-big">{stats.hands}</span>
          <span className="tile-label">hands played, {pct(stats.handsWon, stats.hands)} won</span>
        </div>
        <div className="tile">
          <span className={`tile-big ${stats.net < 0 ? 'neg' : ''}`}>
            {stats.net < 0 ? '−' : '+'}${Math.abs(stats.net).toLocaleString()}
          </span>
          <span className="tile-label">net chips</span>
        </div>
        <div className="tile">
          <span className="tile-big">{pct(stats.vpip, stats.hands)}</span>
          <span className="tile-label">VPIP: hands you played voluntarily (good: 20–30%)</span>
        </div>
        <div className="tile">
          <span className="tile-big">{pct(stats.pfr, stats.hands)}</span>
          <span className="tile-label">PFR: hands you raised before the flop (good: close to VPIP)</span>
        </div>
      </div>

      <div className="section-title">Accuracy by street</div>
      <div className="cat-bars">
        {(['preflop', 'flop', 'turn', 'river'] as const).map((st) => {
          const b = stats.byStreet[st]
          const r = b.n ? b.correct / b.n : 0
          return (
            <div key={st} className="cat-bar">
              <span>{st === 'preflop' ? 'Before the flop' : st[0].toUpperCase() + st.slice(1)}</span>
              <div className="cat-track">
                <i className={r >= 0.85 ? 'good' : r >= 0.65 ? 'ok' : 'weak'} style={{ width: `${r * 100}%` }} />
              </div>
              <span className="cat-val">
                {b.n ? `${Math.round(r * 100)}%` : '—'} <span className="muted small">({b.n})</span>
              </span>
            </div>
          )
        })}
      </div>
      {stats.chipsLost > 0 && <p className="muted small">Chips given up by calling or folding against the odds: about ${Math.round(stats.chipsLost).toLocaleString()}.</p>}

      <div className="section-title">Recent mistakes</div>
      {stats.mistakes.length === 0 ? (
        <p className="muted">None yet. Keep going.</p>
      ) : (
        <div className="mistake-list">
          {stats.mistakes.slice(0, 15).map((m, i) => (
            <div key={i} className="mistake">
              <b>{m.label}</b>
              <span>
                You chose {m.chosen}; coach: {m.bestText}. {m.note}
              </span>
            </div>
          ))}
        </div>
      )}
      <div className="modal-actions">
        <button className="btn btn-ghost" onClick={onReset}>
          Reset progress
        </button>
      </div>
    </Modal>
  )
}

interface SettingsProps {
  settings: Settings
  midHand: boolean
  onChange: (s: Settings) => void
  onClose: () => void
  onResetStack: () => void
  onAddToHomeScreen?: () => void
}

export function SettingsModal({ settings, midHand, onChange, onClose, onResetStack, onAddToHomeScreen }: SettingsProps) {
  const set = (patch: Partial<Settings>) => onChange({ ...settings, ...patch })
  return (
    <Modal title="Table settings" onClose={onClose}>
      {midHand && <p className="warn small">Changes to the table take effect from the next hand.</p>}
      <div className="settings">
        <div className="setting">
          <div>
            <div className="setting-label">Opponents</div>
            <div className="muted small">Fewer players means you can play more hands.</div>
          </div>
          <div className="seg-control">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} className={settings.opponents === n ? 'on' : ''} onClick={() => set({ opponents: n })}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="setting">
          <div>
            <div className="setting-label">Blinds</div>
            <div className="muted small">Bigger blinds make every hand matter more.</div>
          </div>
          <div className="seg-control">
            {[10, 20, 50].map((bb) => (
              <button key={bb} className={settings.bigBlind === bb ? 'on' : ''} onClick={() => set({ bigBlind: bb })}>
                ${bb / 2}/${bb}
              </button>
            ))}
          </div>
        </div>
        <div className="setting">
          <div>
            <div className="setting-label">Fast bots</div>
            <div className="muted small">Bots act quicker.</div>
          </div>
          <Toggle on={settings.fast} onChange={(fast) => set({ fast })} label="" />
        </div>
      </div>

      <div className="section-title">Who's at the table</div>
      <ul className="opp-list">
        {BOTS.slice(0, settings.opponents).map((b) => {
          const st = STYLES[b.style]
          return (
            <li key={b.name}>
              <div className="opp-top">
                <b>{b.name}</b> <em className={`style-tag st-${st.key}`}>{st.label}</em>
              </div>
              <div className="muted small">{st.blurb}</div>
            </li>
          )
        })}
      </ul>

      <div className="modal-actions">
        {onAddToHomeScreen && (
          <button className="btn btn-ghost" onClick={onAddToHomeScreen}>
            Add to Home Screen
          </button>
        )}
        <button className="btn btn-ghost" onClick={onResetStack} disabled={midHand}>
          Reset my stack to ${settings.startingStack.toLocaleString()}
        </button>
      </div>
    </Modal>
  )
}
