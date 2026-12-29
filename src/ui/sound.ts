let ctx: AudioContext | null = null
let on = false

export function setSound(value: boolean): void { on = value }

function tone(freq: number, at: number, length: number, level: number, type: OscillatorType = 'sine', slideTo = freq): void {
  if (!ctx) return
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator(), gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  osc.frequency.exponentialRampToValueAtTime(slideTo, t + length)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(level, t + 0.015)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length)
  osc.connect(gain).connect(ctx.destination)
  osc.start(t)
  osc.stop(t + length + 0.05)
}

export function play(what: 'build' | 'breakthrough' | 'loss' | 'win'): void {
  if (!on) return
  ctx ??= new AudioContext()
  void ctx.resume()
  if (what === 'build') { tone(330, 0, 0.12, 0.08, 'triangle'); tone(495, 0.06, 0.16, 0.06, 'triangle') }
  if (what === 'breakthrough') [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.5, 0.06))
  if (what === 'loss') tone(196, 0, 0.9, 0.09, 'sine', 98)
  if (what === 'win') [262, 392, 523, 659, 1047].forEach((f, i) => tone(f, i * 0.13, 1.1, 0.06))
}
