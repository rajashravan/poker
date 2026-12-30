// Light table sounds, synthesized with Web Audio so there are no audio files to ship.

let ctx: AudioContext | undefined
let master: GainNode | undefined
let muted = false

const VOLUME = 0.35

function audio(): { ac: AudioContext; out: GainNode } | undefined {
  if (muted) return undefined
  try {
    if (!ctx) {
      ctx = new AudioContext()
      master = ctx.createGain()
      master.gain.value = VOLUME
      master.connect(ctx.destination)
    }
    // Browsers start the context suspended until the page gets a click or key press.
    if (ctx.state === 'suspended') void ctx.resume()
    return { ac: ctx, out: master! }
  } catch {
    return undefined
  }
}

export function setMuted(m: boolean) {
  muted = m
}

let noiseBuf: AudioBuffer | undefined
function noise(ac: AudioContext) {
  if (!noiseBuf) {
    noiseBuf = ac.createBuffer(1, ac.sampleRate * 0.5, ac.sampleRate)
    const d = noiseBuf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  }
  return noiseBuf
}

/** A filtered noise burst: card slides, swishes. */
function burst(at: number, dur: number, freq: number, q: number, gain: number, type: BiquadFilterType = 'bandpass') {
  const a = audio()
  if (!a) return
  const { ac, out } = a
  const t = ac.currentTime + at
  const src = ac.createBufferSource()
  src.buffer = noise(ac)
  const f = ac.createBiquadFilter()
  f.type = type
  f.frequency.setValueAtTime(freq, t)
  f.Q.value = q
  const g = ac.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  src.connect(f).connect(g).connect(out)
  src.start(t)
  src.stop(t + dur + 0.02)
}

/** A short tone with a quick decay: clicks, chimes. */
function tone(at: number, freq: number, dur: number, gain: number, type: OscillatorType = 'sine') {
  const a = audio()
  if (!a) return
  const { ac, out } = a
  const t = ac.currentTime + at
  const o = ac.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  const g = ac.createGain()
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.004)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(out)
  o.start(t)
  o.stop(t + dur + 0.02)
}

export const sound = {
  /** One card sliding onto the felt. */
  card(at = 0) {
    burst(at, 0.07, 3200, 0.9, 0.5)
    burst(at + 0.01, 0.05, 900, 1.2, 0.18)
  },
  cards(n: number, gap = 0.09) {
    for (let i = 0; i < n; i++) sound.card(i * gap)
  },
  /** Chips clacking into the pot; more chips for bigger bets. */
  chips(count = 2) {
    for (let i = 0; i < count; i++) {
      const at = i * 0.045 + Math.random() * 0.015
      tone(at, 2400 + Math.random() * 900, 0.05, 0.12, 'triangle')
      burst(at, 0.03, 5000, 2, 0.12)
    }
  },
  /** Two soft knocks on the table. */
  check() {
    for (const at of [0, 0.11]) {
      tone(at, 150, 0.08, 0.35)
      burst(at, 0.04, 400, 1, 0.25, 'lowpass')
    }
  },
  /** Cards pushed away. */
  fold() {
    burst(0, 0.18, 1400, 0.6, 0.22)
  },
  /** Gentle cue that it's your turn. */
  turn() {
    tone(0, 880, 0.25, 0.07)
    tone(0.09, 1320, 0.3, 0.05)
  },
  /** Short rising arpeggio when you win a pot. */
  win() {
    ;[523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(i * 0.08, f, 0.35, 0.09, 'triangle'))
    sound.chips(5)
  },
}
