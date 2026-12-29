import {
  apply, checkOrder, forecast, hushTimes, idleProbes, int, jumpInfo, legalOrders, neighbours, newGame, pick, slotsOf,
  pendingAt, T, type BreakId, type BuildKind, type OrderSpec, type Probe, type State,
} from '../src/core/index.ts'

type Hook = (s: State) => State
const LIMIT = 200

/** Picks any legal action, uniformly. */
export function playRandom(seed: number, drift: number, hook: Hook = s => s): State {
  const h = { rng: seed ^ 0x5bd1e995 }
  let s = hook(newGame(seed, drift))
  while (s.turn < LIMIT && (s.phase === 'play' || s.phase === 'pick')) {
    if (s.phase === 'pick') { s = hook(apply(s, { type: 'pick', id: pick(h, s.offer) })); continue }
    for (const p of idleProbes(s)) {
      const o = legalOrders(s, p.id)
      if (o.length) s = hook(apply(s, { type: 'order', probe: p.id, order: o[int(h, 0, o.length - 1)] }))
    }
    s = hook(apply(s, { type: 'endTurn' }))
  }
  return s
}

/** Turns to reach every system from one, and the first step on the way, avoiding systems that fall first. */
function paths(s: State, from: number, fall: number[]): { turns: number[]; step: number[] } {
  const n = s.systems.length
  const turns = Array<number>(n).fill(Infinity), step = Array<number>(n).fill(-1), done = Array<boolean>(n).fill(false)
  turns[from] = 0
  for (;;) {
    let u = -1
    for (let i = 0; i < n; i++) if (!done[i] && turns[i] < Infinity && (u < 0 || turns[i] < turns[u])) u = i
    if (u < 0) return { turns, step }
    done[u] = true
    for (const nb of neighbours(s.lanes, u)) {
      const t = turns[u] + jumpInfo(s, u, nb.id)!.turns
      if (t < turns[nb.id] && s.turn + t + 1 < fall[nb.id]) { turns[nb.id] = t; step[nb.id] = u === from ? nb.id : step[u] }
    }
  }
}

/**
 * The greedy bot's taste in breakthroughs, by branch-blind rough value. Picks are otherwise random
 * among offers of equal value, so no pick is favoured by its place in the list.
 */
const TASTE: Partial<Record<BreakId, number>> = {
  deepBore: 2, coldAssembly: 2, stackedHulls: 2, keystone: 2, leanMinds: 2, modular: 2, sunLoom: 2, forkedThought: 2,
  shepherd: 2, freeFall: 2, resonance: 2, slipstream: 2, splitWake: 2, quietListening: 2, secondDraft: 2, chorus: 2,
}

export interface GreedyOptions { cap: number; arrays: number; crew: number }
export const GREEDY: GreedyOptions = { cap: 7, arrays: 3, crew: 2 }

/** A simple priority list, as the brief describes. No lookahead. */
export function playGreedy(seed: number, drift: number, opt = GREEDY): State {
  const h = { rng: seed ^ 0x2545f491 }
  let s = newGame(seed, drift)
  while (s.turn < LIMIT && (s.phase === 'play' || s.phase === 'pick')) {
    if (s.phase === 'pick') {
      const best = Math.max(...s.offer.map(id => TASTE[id] ?? 1))
      s = apply(s, { type: 'pick', id: pick(h, s.offer.filter(id => (TASTE[id] ?? 1) === best)) })
      continue
    }
    s = apply(greedyOrders(s, opt), { type: 'endTurn' })
  }
  return s
}

export function greedyOrders(s0: State, opt = GREEDY): State {
  let s = s0
  const fall = hushTimes(s)
  const started = s.systems.filter(y => y.anchor && y.fellOn === null).sort((a, b) => b.gate - a.gate || fall[b.id] - fall[a.id])
  const goal = started[0].id
  const left = T.gate.slice(s.systems[goal].gate)
  const twoStages = left.slice(0, 2)
  const canStart = s.systems[goal].gate > 0
    || (s.matter >= twoStages.reduce((n, g) => n + g.m, 0) && s.energy >= twoStages.reduce((n, g) => n + g.e, 0))

  // The probes nearest the goal form the Gate crew once the economy is up.
  const f = forecast(s)
  const urgent = fall[goal] - s.turn < 16
  const late = canStart || urgent || s.probes.length >= opt.cap - 2
  const dist = new Map(s.probes.map(p => [p.id, paths(s, p.at, fall).turns[goal]]))
  const crew = late ? [...s.probes].sort((a, b) => dist.get(a.id)! - dist.get(b.id)!).slice(0, opt.crew).map(p => p.id) : []
  const saving = late && s.probes.some(p => p.at === goal && p.eta === null)
  const reserve = saving && left.length ? left[0] : { m: 0, e: 0 }

  const count = (k: BuildKind) => s.systems.reduce((n, y) => n + y.structs.filter(x => x === k).length + pendingAt(s, y.id).filter(x => x === k).length, 0)
  const targeted = new Set<number>(s.probes.filter(p => p.eta !== null).map(p => p.at))
  const tryOrder = (p: Probe, order: OrderSpec): boolean => {
    const t = apply(s, { type: 'order', probe: p.id, order })
    if (t === s) return false
    s = t
    return true
  }
  const afford = (m: number, e = 0) => s.matter - m >= reserve.m && s.energy - e >= Math.min(reserve.e, s.energy)

  for (const p0 of idleProbes(s)) {
    const p = p0
    const y = s.systems[p.at]
    const path = paths(s, p.at, fall)

    if (p.at === goal && canStart && tryOrder(p, { k: 'build', what: 'gate', at: goal })) continue
    // Leave before the Hush arrives.
    if (fall[p.at] - s.turn <= 3 && p.at !== goal) {
      const out = neighbours(s.lanes, p.at).filter(n => fall[n.id] > s.turn + 4).sort((a, b) => fall[b.id] - fall[a.id])[0]
      if (out && tryOrder(p, { k: 'jump', to: out.id })) continue
    }
    if (crew.includes(p.id) && p.at !== goal && path.step[goal] >= 0 && tryOrder(p, { k: 'jump', to: path.step[goal] })) continue
    if (p.at === goal && fall[goal] - s.turn < 8 && fall[goal] - s.turn > 0 && tryOrder(p, { k: 'build', what: 'bulwark', at: goal })) continue

    const lasting = fall[p.at] - s.turn
    const free = y.known && y.structs.length + pendingAt(s, p.at).filter(k => k !== 'gate').length < slotsOf(s, y)
    const net = f.energy + 2 * pendingCount(s, 'collector') - f.owing.length
    if (free && lasting > 6) {
      if ((net < 2 || energyIsShort(s, left, net)) && afford(T.cost.collector.m) && tryOrder(p, { k: 'build', what: 'collector', at: p.at })) continue
      if (count('extractor') < 2 && tryOrder(p, { k: 'build', what: 'extractor', at: p.at })) continue
    }
    if (!y.surveyed && tryOrder(p, { k: 'survey' })) continue
    if (s.probes.length + s.probes.filter(q => q.repl !== null || q.orders.some(o => o.k === 'replicate')).length < opt.cap
      && !late && lasting > 4 && net > 0 && tryOrder(p, { k: 'replicate' })) continue
    if (free && lasting > 8) {
      if (count('array') < opt.arrays && count('extractor') >= 2 * count('array') + 2 && afford(T.cost.array.m) && tryOrder(p, { k: 'build', what: 'array', at: p.at })) continue
      if (afford(T.cost.extractor.m) && tryOrder(p, { k: 'build', what: 'extractor', at: p.at })) continue
      if (!late) { tryOrder(p, { k: 'hold' }); continue }
    }
    if (crew.includes(p.id)) { tryOrder(p, { k: 'hold' }); continue }
    // Otherwise move to the nearest useful system, leaning toward the goal.
    let best = -1, bestScore = -Infinity
    const toGoal = paths(s, goal, fall).turns
    for (const z of s.systems) {
      if (z.id === p.at || path.step[z.id] < 0 || targeted.has(z.id) || fall[z.id] - s.turn - path.turns[z.id] < 8) continue
      const room = z.known ? z.slots - z.structs.length : 2
      const value = room * (z.known ? z.rich : 1.5) + (z.surveyed ? 0 : 2)
      if (room <= 0 && z.surveyed) continue
      const score = value - 2.5 * path.turns[z.id] - 0.4 * Math.min(12, toGoal[z.id])
      if (score > bestScore) { bestScore = score; best = z.id }
    }
    if (best >= 0 && checkOrder(s, p.id, { k: 'jump', to: path.step[best] }).ok && s.energy > 1) {
      targeted.add(best)
      tryOrder(p, { k: 'jump', to: path.step[best] })
      continue
    }
    tryOrder(p, { k: 'hold' })
  }
  return s
}

/** Which resource will hold up the rest of the Gate longer at current income? */
function energyIsShort(s: State, left: readonly { m: number; e: number }[], net: number): boolean {
  const f = forecast(s)
  const wait = (need: number, income: number) => need / Math.max(1, income)
  return wait(left.reduce((n, g) => n + g.e, 0) - s.energy, net) > wait(left.reduce((n, g) => n + g.m, 0) - s.matter, f.matter)
}

const pendingCount = (s: State, k: BuildKind) => s.probes.reduce((n, p) => n + p.orders.filter(o => o.k === 'build' && o.what === k).length, 0)
