/**
 * Balance report. Usage: npm run sim -- [runs per cell, default 2000] [--all] [--brief] [path=value ...]
 * --all covers every Drift level; path=value overrides a number in T, for example hush.slow=3.
 */
import { BREAK_IDS, breakDef, T, type State } from '../src/core/index.ts'
import { playGreedy, playRandom } from './bots.ts'

for (const arg of process.argv.slice(2).filter(a => a.includes('='))) {
  const [path, value] = arg.split('=')
  const keys = path.split('.')
  let at = T as unknown as Record<string, unknown>
  for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>
  const last = keys[keys.length - 1]
  if (typeof at?.[last] !== 'number') throw new Error(`No number at ${path}`)
  if (!Number.isFinite(Number(value))) throw new Error(`Bad value in ${arg}`)
  at[last] = Number(value)
}
const runs = Number(process.argv.slice(2).find(a => /^\d+$/.test(a)) ?? 2000)
const brief = process.argv.includes('--brief')
const all = process.argv.includes('--all')
const pct = (n: number, d: number) => `${((100 * n) / Math.max(1, d)).toFixed(1)}%`
const median = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)] ?? 0

const began = performance.now()
let played = 0
function batch(play: (seed: number, drift: number) => State, drift: number) {
  const out: State[] = []
  for (let i = 0; i < runs; i++) { out.push(play(Math.imul(i + 1, 2654435761) >>> 0, drift)); played++ }
  return out
}

console.log(`${runs} runs per cell\n`)
const rnd = batch(playRandom, 1).filter(s => s.phase === 'won').length
console.log(`Random bot, Drift 1: ${pct(rnd, runs)} wins (target under 2%)`)

const target: Record<number, string> = { 1: '55 to 70%', 4: '10 to 20%', 8: 'under 2%' }
for (const drift of all ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 4, 8]) {
  const res = batch(playGreedy, drift)
  const won = res.filter(s => s.phase === 'won')
  const lost = res.filter(s => s.phase === 'lost')
  console.log(`Greedy bot, Drift ${drift}: ${pct(won.length, runs)} wins${target[drift] ? ` (target ${target[drift]})` : ''}` +
    `; median win T${median(won.map(s => s.turn))}, median loss T${median(lost.map(s => s.turn))}`)
  console.log(`  left over at a win: ${median(won.map(s => s.matter))} Matter, ${median(won.map(s => s.energy))} Energy`)
  if (drift !== 1) continue
  const mean = (t: number) => { const a = res.filter(s => s.history.length > t).map(s => s.history[t]); return a.reduce((x, y) => x + y, 0) / a.length }
  console.log(`  production: T2 ${mean(0).toFixed(1)}, T10 ${mean(8).toFixed(1)}, T25 ${mean(23).toFixed(1)}`)
  console.log(`  median breakthroughs in a win: ${median(won.map(s => s.breaks.length))}`)
  if (brief) continue
  const share = BREAK_IDS.map(id => ({
    id, inWins: won.filter(s => s.breaks.includes(id)).length,
    picked: res.filter(s => s.breaks.includes(id)).length,
  })).sort((a, b) => b.inWins - a.inWins)
  console.log('  breakthrough          in wins   win rate when picked')
  for (const r of share) console.log(`  ${breakDef(r.id).name.padEnd(20)} ${pct(r.inWins, won.length).padStart(7)}   ${pct(r.inWins, r.picked).padStart(7)}`)
}
const mins = (performance.now() - began) / 60000
console.log(`\n${played} runs in ${(mins * 60).toFixed(1)}s (${Math.round(played / mins).toLocaleString('en-US')} per minute)`)
