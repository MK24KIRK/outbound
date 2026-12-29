import { T, rules } from './config.ts'
import { hops } from './mapgen.ts'
import type { State } from './types.ts'

/** Turns to cross a lane when the Hush sets out on turn `start`. */
export function crossing(s: State, len: number, start: number): number {
  return len + (start >= rules(s.drift).speedup ? T.hush.fast : T.hush.slow)
}

export function bulwarkDelay(s: State): number {
  return rules(s.drift).bulwark + (s.breaks.includes('deepBulwarks') ? T.bulwark.deep - T.bulwark.delay : 0)
}

/**
 * The turn each system falls, by shortest arrival time. Systems already taken keep the turn they
 * fell on. A Bulwark ordered this turn counts at once, so the player sees its effect before committing.
 */
export function hushTimes(s: State): number[] {
  const n = s.systems.length
  const delay = bulwarkDelay(s)
  const held = s.systems.map(y => y.fellOn === null && y.structs.includes('bulwark'))
  for (const p of s.probes) for (const o of p.orders) if (o.k === 'build' && o.what === 'bulwark') held[o.at] = true

  const time = s.systems.map(y => y.fellOn ?? Infinity)
  if (time[s.origin] === Infinity) time[s.origin] = rules(s.drift).wake + (held[s.origin] ? delay : 0)
  const done = Array<boolean>(n).fill(false)
  for (;;) {
    let u = -1
    for (let i = 0; i < n; i++) if (!done[i] && time[i] < Infinity && (u < 0 || time[i] < time[u])) u = i
    if (u < 0) return time
    done[u] = true
    for (const l of s.lanes) {
      const v = l.a === u ? l.b : l.b === u ? l.a : -1
      if (v < 0 || done[v] || s.systems[v].fellOn !== null) continue
      const t = time[u] + crossing(s, l.len, time[u]) + (held[v] ? delay : 0)
      if (t < time[v]) time[v] = t
    }
  }
}

/** Lanes the Hush is crossing now, with progress 0..1 (1 means held at a Bulwark). */
export function hushFronts(s: State, turn = s.turn): { from: number; to: number; progress: number }[] {
  const r: { from: number; to: number; progress: number }[] = []
  for (const l of s.lanes) {
    for (const [u, v] of [[l.a, l.b], [l.b, l.a]]) {
      const fell = s.systems[u].fellOn
      if (fell === null || s.systems[v].fellOn !== null) continue
      r.push({ from: u, to: v, progress: Math.max(0, Math.min(1, (turn - fell) / crossing(s, l.len, fell))) })
    }
  }
  return r
}

/** Lanes between each system and the nearest one the Hush has taken. */
export function hushDistance(s: State): number[] {
  return hops(s.systems.length, s.lanes, s.systems.filter(y => y.fellOn !== null).map(y => y.id))
}
