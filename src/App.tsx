import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { CoachPanel } from './components/CoachPanel'
import { Controls } from './components/Controls'
import { HomeScreenIcon, HomeScreenModal } from './components/HomeScreen'
import { HandRankingsModal, SettingsModal, StartingHandsModal, StatsModal, Toggle } from './components/Modals'
import { Table } from './components/Table'
import { botMove } from './engine/bot'
import { cardLabel, handCode, mulberry32 } from './engine/cards'
import { advise, type Choice, choiceText, gradeChoice, rangeOf } from './engine/coach'
import { equity } from './engine/equity'
import { act, advance, applySettings, type GameState, legal, type Move, rebuyHero, type Settings, startHand } from './engine/game'
import { canAddToHomeScreen, isPhone } from './state/install'
import { loadGame, loadJSON, loadPrefs, saveGame, saveJSON, savePrefs } from './state/storage'
import { setMuted, sound } from './state/sound'
import { type Decision, emptyStats, recordDecision, recordHand, type Stats } from './state/stats'

type Ev = { type: 'start' } | { type: 'move'; move: Move } | { type: 'advance' } | { type: 'rebuy' } | { type: 'settings'; settings: Settings }

function reducer(s: GameState, e: Ev): GameState {
  switch (e.type) {
    case 'start':
      return s.phase === 'done' && s.players[0].stack > 0 ? startHand(s) : s
    case 'move':
      return act(s, e.move)
    case 'advance':
      return advance(s)
    case 'rebuy':
      return s.phase === 'done' ? rebuyHero(s) : s
    case 'settings':
      return s.phase === 'done' ? applySettings(s, e.settings) : s
  }
}

const STATS_KEY = 'river.stats.v1'
const money = (x: number) => `$${Math.round(x).toLocaleString()}`

export function App() {
  const [s, dispatch] = useReducer(reducer, undefined, loadGame)
  useEffect(() => saveGame(s), [s])
  const prefs = useMemo(loadPrefs, [])
  const [beginner, setBeginner] = useState(prefs.beginner)
  const [quiz, setQuiz] = useState(prefs.quiz)
  const [soundOn, setSoundOn] = useState(prefs.sound)
  useEffect(() => savePrefs({ beginner, quiz, sound: soundOn }), [beginner, quiz, soundOn])
  useEffect(() => setMuted(!soundOn), [soundOn])
  const [stats, setStats] = useState<Stats>(() => loadJSON(STATS_KEY, emptyStats()))
  useEffect(() => saveJSON(STATS_KEY, stats), [stats])
  const [pending, setPending] = useState<Settings>()
  const [modal, setModal] = useState<'hands' | 'rankings' | 'stats' | 'settings' | 'home'>()
  const [peek, setPeek] = useState(false)
  const [feedback, setFeedback] = useState<Decision>()
  const [handDecisions, setHandDecisions] = useState<Decision[]>([])

  const hero = s.players[0]
  const heroTurn = s.phase === 'betting' && s.toAct === 0
  const decisionKey = `${s.handNo}:${s.street}:${s.currentBet}:${s.toAct}:${s.log.length}`

  // The coach only runs on your turn; bots get their own (cheaper) advice inside botMove.
  const advice = useMemo(() => (heroTurn ? advise(s) : undefined), [heroTurn, decisionKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Live odds while others act.
  const live = useMemo(() => {
    if (s.phase === 'done' || hero.folded || hero.hole.length < 2 || heroTurn) return undefined
    const ranges = s.players.filter((p) => !p.isHero && !p.folded).map((p) => rangeOf(p, s))
    if (!ranges.length) return undefined
    return equity({ hole: hero.hole, board: s.board, ranges, iterations: 2000, rng: mulberry32(s.handNo * 31 + s.board.length) })
  }, [s.handNo, s.board.length, s.phase === 'done', hero.folded, heroTurn, s.log.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const [raiseTo, setRaiseTo] = useState(0)
  useEffect(() => {
    if (!heroTurn) return
    setPeek(false)
    const l = legal(s, 0)
    setRaiseTo(Math.max(l.minTo, Math.min(l.maxTo, advice?.raiseTo ?? l.minTo)))
  }, [decisionKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // Bots think, then act; finished betting rounds deal the next street after a beat.
  const fast = s.settings.fast
  useEffect(() => {
    if (s.phase === 'betting' && s.toAct > 0) {
      const t = setTimeout(() => dispatch({ type: 'move', move: botMove(s) }), (fast ? 280 : 650) + Math.random() * (fast ? 200 : 600))
      return () => clearTimeout(t)
    }
    if (s.phase === 'dealing') {
      const t = setTimeout(() => dispatch({ type: 'advance' }), fast ? 450 : 850)
      return () => clearTimeout(t)
    }
  }, [s, fast])

  // Table sounds: compare with the last state to hear what just happened.
  const prevState = useRef(s)
  useEffect(() => {
    const p = prevState.current
    prevState.current = s
    if (p === s) return
    if (s.handNo !== p.handNo) {
      sound.cards(s.players.length * 2, 0.06)
      return
    }
    if (s.board.length > p.board.length) sound.cards(s.board.length - p.board.length)
    const acted = s.log.slice(p.log.length).filter((e) => e.who >= 0).pop()
    if (acted) {
      const t = acted.text
      if (t.includes('Fold')) sound.fold()
      else if (t.includes('Check')) sound.check()
      else if (t.includes('All-in')) sound.chips(6)
      else if (/Raise|Bet/.test(t)) sound.chips(3)
      else if (t.includes('Call')) sound.chips(2)
    }
    if (s.phase === 'done' && p.phase !== 'done' && s.result && s.result.won[0] > 0) setTimeout(() => sound.win(), 250)
    if (s.phase === 'betting' && s.toAct === 0 && !(p.phase === 'betting' && p.toAct === 0)) setTimeout(() => sound.turn(), 200)
  }, [s])

  // Count each finished hand once.
  const counted = useRef(s.phase === 'done' ? s.handNo : 0)
  useEffect(() => {
    if (s.phase !== 'done' || !s.result || counted.current === s.handNo) return
    counted.current = s.handNo
    const net = hero.stack - s.heroStart
    setStats((st) =>
      recordHand(st, {
        net,
        won: s.result!.won[0] > 0,
        vpip: hero.preRaises + hero.preCalls + hero.limps > 0,
        pfr: hero.preRaises > 0,
        pot: s.result!.pots.reduce((t, p) => t + p.amount, 0),
      }),
    )
  }, [s.phase, s.handNo]) // eslint-disable-line react-hooks/exhaustive-deps

  const play = useCallback(
    (c: Choice, to?: number) => {
      if (!heroTurn) return
      const l = legal(s, 0)
      if (c === 'fold' && l.canCheck) c = 'check'
      if (advice && beginner) {
        const g = gradeChoice(advice, c)
        const facing = advice.toCall > 0 ? ` · facing ${money(advice.toCall)}` : ''
        const d: Decision = {
          t: Date.now(),
          hand: s.handNo,
          street: s.street,
          label: `${handCode(hero.hole)} (${hero.hole.map(cardLabel).join(' ')}) · ${s.street === 'preflop' ? 'Before the flop' : s.street[0].toUpperCase() + s.street.slice(1)}${facing}`,
          chosen: c,
          best: advice.best,
          bestText: choiceText(advice),
          grade: g.grade,
          chipsLost: g.chipsLost,
          note: g.note,
        }
        setStats((st) => recordDecision(st, d))
        setFeedback(d)
        setHandDecisions((h) => [...h, d])
      }
      const move: Move = c === 'raise' ? { type: 'raise', to: to ?? raiseTo } : { type: c }
      dispatch({ type: 'move', move })
    },
    [heroTurn, s, advice, beginner, hero.hole, raiseTo],
  )

  const next = useCallback(() => {
    if (s.phase !== 'done' || hero.stack === 0) return
    if (pending) {
      dispatch({ type: 'settings', settings: pending })
      setPending(undefined)
    }
    setFeedback(undefined)
    setHandDecisions([])
    dispatch({ type: 'start' })
  }, [s.phase, hero.stack, pending])

  // Keyboard shortcuts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal || e.metaKey || e.ctrlKey || e.altKey) return
      if ((e.target as HTMLElement)?.tagName === 'INPUT' && (e.target as HTMLInputElement).type !== 'range') return
      const k = e.key.toLowerCase()
      if (heroTurn) {
        const l = legal(s, 0)
        const bb = s.settings.bigBlind
        if (k === 'f') play('fold')
        else if (k === 'c' || k === 'k') play(l.canCheck ? 'check' : 'call')
        else if (k === 'r' || k === 'b') l.canRaise && play('raise')
        else if (k === 'arrowup' || k === 'arrowdown') {
          e.preventDefault()
          setRaiseTo((x) => Math.max(l.minTo, Math.min(l.maxTo, x + (k === 'arrowup' ? bb : -bb))))
        }
      } else if (s.phase === 'done' && (k === ' ' || k === 'enter')) {
        e.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [heroTurn, s, play, next, modal])

  const changeSettings = (st: Settings) => {
    if (s.phase === 'done') {
      dispatch({ type: 'settings', settings: st })
      setPending(undefined)
    } else setPending(st)
  }

  return (
    <div className={`app ${beginner ? 'with-coach' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">♠</span>
          <span className="brand-name">River</span>
          <span className="brand-sub">hold'em school</span>
        </div>
        <div className="topbar-right">
          <div className="bankroll">
            <span className="muted small">Your stack</span>
            <span className="bankroll-amt">{money(hero.stack)}</span>
          </div>
          <Toggle
            on={beginner}
            onChange={setBeginner}
            label={
              <>
                <span className="label-long">Beginner mode</span>
                <span className="label-short">Coach</span>
              </>
            }
          />
          <button className="icon-btn" onClick={() => setSoundOn((v) => !v)} title={soundOn ? 'Mute sounds' : 'Turn sounds on'} aria-pressed={soundOn}>
            <SpeakerIcon on={soundOn} />
          </button>
          {canAddToHomeScreen && isPhone && (
            <button className="icon-btn" onClick={() => setModal('home')} title="Add to Home Screen">
              <HomeScreenIcon />
            </button>
          )}
          <button className="icon-btn" onClick={() => setModal('hands')} title="Starting hands">
            ▦
          </button>
          <button className="icon-btn" onClick={() => setModal('rankings')} title="Hand rankings">
            ♛
          </button>
          <button className="icon-btn" onClick={() => setModal('stats')} title="Your progress">
            ◔
          </button>
          <button className="icon-btn" onClick={() => setModal('settings')} title="Settings">
            ⚙
          </button>
        </div>
      </header>

      <main className="main">
        <div className="table-wrap">
          <Table s={s} />
          <Controls
            s={s}
            advice={advice}
            showBest={beginner && (!quiz || peek)}
            raiseTo={raiseTo}
            onRaiseTo={setRaiseTo}
            onPlay={play}
            onNext={next}
            onRebuy={() => dispatch({ type: 'rebuy' })}
          />
        </div>
        {beginner && (
          <CoachPanel
            s={s}
            advice={advice}
            live={live}
            quiz={quiz}
            peek={peek}
            onPeek={() => setPeek(true)}
            onToggleQuiz={() => setQuiz((q) => !q)}
            feedback={feedback}
            handDecisions={handDecisions}
            stats={stats}
            onOpen={setModal}
          />
        )}
      </main>

      {modal === 'hands' && <StartingHandsModal onClose={() => setModal(undefined)} highlight={hero.hole.length === 2 && s.handNo > 0 ? handCode(hero.hole) : undefined} />}
      {modal === 'rankings' && <HandRankingsModal onClose={() => setModal(undefined)} />}
      {modal === 'stats' && <StatsModal stats={stats} onClose={() => setModal(undefined)} onReset={() => setStats(emptyStats())} />}
      {modal === 'settings' && (
        <SettingsModal
          settings={pending ?? s.settings}
          midHand={s.phase !== 'done'}
          onChange={changeSettings}
          onClose={() => setModal(undefined)}
          onResetStack={() => dispatch({ type: 'rebuy' })}
          onAddToHomeScreen={canAddToHomeScreen ? () => setModal('home') : undefined}
        />
      )}
      {modal === 'home' && <HomeScreenModal onClose={() => setModal(undefined)} />}
    </div>
  )
}

function SpeakerIcon({ on }: { on: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M2.5 6h2.5l3.5-3v10L5 10H2.5z" fill="currentColor" fillOpacity="0.25" />
      {on ? <path d="M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.8a6 6 0 0 1 0 8.4" /> : <path d="M11 6l3.5 4M14.5 6L11 10" />}
    </svg>
  )
}
