import { BREAK_IDS, type BreakId } from './breakthroughs.ts'
import { T, rules } from './config.ts'
import { hushDistance, hushTimes } from './hush.ts'
import { generateMap, hops, neighbours } from './mapgen.ts'
import { shuffle } from './rng.ts'
import type { Action, BuildKind, Order, OrderSpec, Probe, State, StructKind, Sys } from './types.ts'

export function newGame(seed: number, drift = 1, daily: string | null = null): State {
  const h = { rng: seed >>> 0 }
  const map = generateMap(h, rules(drift))
  return {
    v: 1, seed: seed >>> 0, drift, daily, rng: h.rng, turn: 1, phase: 'play',
    ...T.start, ...map,
    probes: [newProbe(1, map.home)], nextProbe: 2, log: [],
    breaks: [], offer: [], pending: 0, thresholdsHit: 0, history: [], report: null, result: null,
  }
}

const newProbe = (id: number, at: number): Probe =>
  ({ id, at, from: null, left: null, eta: null, repl: null, dormant: false, orders: [] })

function clone(s: State): State {
  return {
    ...s,
    systems: s.systems.map(y => ({ ...y, structs: y.structs.slice() })),
    probes: s.probes.map(p => ({ ...p, orders: p.orders.slice() })),
    log: s.log.slice(), breaks: s.breaks.slice(), offer: s.offer.slice(), history: s.history.slice(),
  }
}

export const has = (s: State, id: BreakId) => s.breaks.includes(id)
export const probeById = (s: State, id: number) => s.probes.find(p => p.id === id)
export const slotsOf = (s: State, y: Sys) => y.slots + (has(s, 'stackedHulls') ? 1 : 0)

/** What is being built at a system by orders not yet resolved. */
export function pendingAt(s: State, sys: number): BuildKind[] {
  const r: BuildKind[] = []
  for (const p of s.probes) for (const o of p.orders) if (o.k === 'build' && o.at === sys) r.push(o.what)
  return r
}

export function laneBetween(s: State, a: number, b: number) {
  return s.lanes.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a))
}

export function jumpInfo(s: State, from: number, to: number): { turns: number; energy: number } | null {
  const lane = laneBetween(s, from, to)
  if (!lane) return null
  const len = has(s, 'slipstream') ? Math.max(1, lane.len - 1) : lane.len
  const quick = has(s, 'massDriver') && s.systems[from].structs.includes('foundry')
  return { turns: quick ? 1 : len, energy: has(s, 'freeFall') ? 0 : len }
}

export function replicateInfo(s: State, at: number): { m: number; turns: number } {
  const f = s.systems[at].structs.includes('foundry')
  const m = f ? T.replicate.foundryM : T.replicate.m
  return { m: has(s, 'coldAssembly') ? Math.ceil(m / 2) : m, turns: f ? T.replicate.foundryTurns : T.replicate.turns }
}

export function buildCost(s: State, what: BuildKind, at: number): { m: number; e: number } {
  if (what !== 'gate') {
    const c = T.cost[what]
    return { m: Math.max(1, c.m - (has(s, 'modular') ? 2 : 0)), e: c.e }
  }
  const stage = s.systems[at].gate + pendingAt(s, at).filter(k => k === 'gate').length
  const c = T.gate[Math.min(stage, 3)]
  return { m: has(s, 'keystone') ? Math.ceil(c.m * 0.75) : c.m, e: c.e }
}

/** Whether this probe can be given another order this turn; a reason if not. */
export function busyReason(s: State, p: Probe): string | null {
  if (p.eta !== null) return `In flight until turn ${p.eta}`
  if (p.repl !== null) return `Replicating until turn ${p.repl}`
  if (p.dormant) return 'Dormant: not enough Energy for upkeep'
  if (p.orders.length === 0) return null
  const last = p.orders[p.orders.length - 1].k
  if (p.orders.length === 1 && has(s, 'forkedThought') && (last === 'survey' || last === 'build')
    && !s.probes.some(q => q.orders.length > 1)) return null
  return 'Order given'
}

export type Check = { ok: boolean; reason: string; m: number; e: number }

export function checkOrder(s: State, probe: number, o: OrderSpec): Check {
  let m = 0, e = 0
  const no = (reason: string): Check => ({ ok: false, reason, m, e })
  const p = probeById(s, probe)
  if (!p) return no('No such probe')
  if (s.phase !== 'play') return no('Not now')
  const here = s.systems[p.at]
  let rule: string | null = null
  switch (o.k) {
    case 'jump': {
      const j = jumpInfo(s, p.at, o.to)
      if (!j) return no('No lane')
      e = j.energy
      if (s.systems[o.to].fellOn !== null) rule = 'Silenced'
      break
    }
    case 'survey':
      if (here.surveyed || p.orders.some(q => q.k === 'survey')
        || s.probes.some(q => q.at === p.at && q.orders.some(r => r.k === 'survey'))) rule = 'Already surveyed'
      break
    case 'replicate':
      m = replicateInfo(s, p.at).m
      break
    case 'build': {
      const y = s.systems[o.at]
      if (!y) return no('No such system')
      ;({ m, e } = buildCost(s, o.what, o.at))
      const pend = pendingAt(s, o.at)
      if (o.at !== p.at && !(has(s, 'shepherd') && laneBetween(s, p.at, o.at))) rule = 'Out of reach'
      else if (y.fellOn !== null) rule = 'Silenced'
      else if (o.what === 'gate') {
        if (!y.anchor) rule = 'Anchors only'
        else if (y.gate + pend.filter(k => k === 'gate').length >= 4) rule = 'Final stage under way'
      } else if (!y.known) rule = 'Survey first'
      else if ((o.what === 'foundry' || o.what === 'bulwark') && (y.structs.includes(o.what) || pend.includes(o.what))) rule = 'One per system'
      else if (y.structs.length + pend.filter(k => k !== 'gate').length >= slotsOf(s, y)) rule = 'No free slot'
      break
    }
  }
  const busy = busyReason(s, p)
  if (busy) return no(busy)
  if (rule) return no(rule)
  if (m > s.matter) return no(`Need ${m - s.matter} more Matter`)
  if (e > s.energy) return no(`Need ${e - s.energy} more Energy`)
  return { ok: true, reason: '', m, e }
}

export function legalOrders(s: State, probe: number): OrderSpec[] {
  const p = probeById(s, probe)
  if (!p || busyReason(s, p)) return []
  const near = neighbours(s.lanes, p.at).map(n => n.id)
  const all: OrderSpec[] = [{ k: 'hold' }, { k: 'survey' }, { k: 'replicate' }, ...near.map(to => ({ k: 'jump', to }) as OrderSpec)]
  for (const at of has(s, 'shepherd') ? [p.at, ...near] : [p.at]) {
    for (const what of ['extractor', 'collector', 'array', 'foundry', 'bulwark', 'gate'] as BuildKind[]) all.push({ k: 'build', what, at })
  }
  return all.filter(o => checkOrder(s, probe, o).ok)
}

export const idleProbes = (s: State) => s.probes.filter(p => p.orders.length === 0 && busyReason(s, p) === null)

/** Per-turn production and the probes that owe upkeep, oldest first. */
export function forecast(s: State): { matter: number; energy: number; data: number; owing: Probe[] } {
  const near = has(s, 'emberHarvest') || has(s, 'quietListening') ? hushDistance(s) : null
  let matter = 0, energy = 0, data = 0
  for (const y of s.systems) {
    if (y.fellOn !== null) continue
    const close = near !== null && near[y.id] <= 2
    for (const k of y.structs) {
      if (k === 'extractor' || (k === 'foundry' && has(s, 'twinFurnace'))) {
        matter += (y.rich + (has(s, 'deepBore') ? 1 : 0)) * (close && has(s, 'emberHarvest') ? 2 : 1)
      } else if (k === 'collector') energy += T.collector + (y.bright ? 1 : 0) + (has(s, 'sunLoom') ? 1 : 0)
      else if (k === 'array') data += T.array + (has(s, 'quietListening') ? (close ? 2 : 1) : 0)
    }
  }
  if (has(s, 'chorus')) data += Math.floor(s.probes.length / 2)
  const free = Math.max(rules(s.drift).freeProbes, has(s, 'leanMinds') ? 3 : 0)
  let owing = s.probes.slice(free)
  if (has(s, 'coldTrail')) owing = owing.filter(p => p.eta === null)
  return { matter, energy, data, owing }
}

export function threshold(s: State, index = s.thresholdsHit): number {
  const n = T.thresholds.length
  const base = index < n ? T.thresholds[index] : T.thresholds[n - 1] + T.thresholdStep * (index - n + 1)
  return Math.ceil(base * rules(s.drift).thresholdScale)
}

function survey(s: State, at: number): void {
  const y = s.systems[at]
  if (y.fellOn !== null || y.surveyed) return
  y.surveyed = true
  s.data += T.surveyData + (has(s, 'chartists') ? 3 : 0)
  if (y.relic) s.pending++
  const d = hops(s.systems.length, s.lanes, [at])
  const range = has(s, 'longSight') ? 2 : 1
  for (const z of s.systems) if (d[z.id] <= range) z.known = true
}

function makeOffer(s: State): void {
  while (s.data >= threshold(s)) { s.thresholdsHit++; s.pending++ }
  if (s.pending <= 0) { s.offer = []; s.phase = 'play'; return }
  const pool = BREAK_IDS.filter(id => !has(s, id) && !(id === 'echoMap' && s.systems.every(y => y.known)))
  if (!pool.length) { s.pending = 0; s.offer = []; s.phase = 'play'; return }
  s.offer = shuffle(s, pool).slice(0, has(s, 'secondDraft') ? 4 : 3)
  s.phase = 'pick'
}

function giveOrder(s: State, probe: number, spec: OrderSpec): boolean {
  const c = checkOrder(s, probe, spec)
  if (!c.ok) return false
  s.matter -= c.m
  s.energy -= c.e
  probeById(s, probe)!.orders.push({ ...spec, m: c.m, e: c.e } as Order)
  s.log.push(probe)
  return true
}

function undoLast(s: State): { probe: number; order: Order } | null {
  const probe = s.log.pop()
  if (probe === undefined) return null
  const order = probeById(s, probe)!.orders.pop()!
  s.matter += order.m
  s.energy += order.e
  return { probe, order }
}

function finish(s: State, won: boolean, reason: 'gate' | 'anchors' | 'probes', margin = 0, evacuated = 0): void {
  s.phase = won ? 'won' : 'lost'
  s.result = { won, reason, margin, evacuated, score: won ? 100 * s.drift + 10 * margin + 25 * evacuated : 0 }
}

/** Where a probe in a falling system can escape to: the neighbour that lasts longest. */
function refuge(s: State, at: number, times: number[]): number | null {
  const open = neighbours(s.lanes, at).map(n => n.id).filter(id => times[id] > s.turn)
  return open.length ? open.reduce((a, b) => (times[b] > times[a] ? b : a)) : null
}

function endTurn(s: State): void {
  // 1. Orders resolve in the order they were given.
  const holding = has(s, 'patientHands')
    ? s.probes.filter(p => p.eta === null && p.repl === null && !p.dormant && p.orders.every(o => o.k === 'hold')).length : 0
  const taken = new Map<number, number>()
  for (const id of s.log) {
    const p = probeById(s, id)!
    const i = taken.get(id) ?? 0
    taken.set(id, i + 1)
    const o = p.orders[i]
    if (o.k === 'survey') survey(s, p.at)
    else if (o.k === 'build' && o.what !== 'gate') s.systems[o.at].structs.push(o.what)
    else if (o.k === 'build') {
      if (++s.systems[o.at].gate === 4) {
        const present = s.probes.filter(q => q.at === o.at && q.eta === null && !q.orders.some(r => r.k === 'jump')).length
        const margin = Math.max(0, hushTimes(s)[o.at] - s.turn)
        s.history.push(s.report ? s.report.matter + s.report.energy + s.report.data : 0)
        s.log = []
        for (const q of s.probes) q.orders = []
        return finish(s, true, 'gate', margin, present)
      }
    } else if (o.k === 'replicate') p.repl = s.turn + replicateInfo(s, p.at).turns
    else if (o.k === 'jump') {
      p.eta = s.turn + jumpInfo(s, p.at, o.to)!.turns
      p.left = s.turn
      p.from = p.at
      p.at = o.to
    }
  }
  for (const p of s.probes) p.orders = []
  s.log = []
  if (s.report) s.history.push(s.report.matter + s.report.energy + s.report.data)

  // 2. The Hush moves.
  s.turn++
  const times = hushTimes(s)
  const lost = s.systems.filter(y => y.fellOn === null && times[y.id] <= s.turn)
  let salvaged = 0
  for (const y of lost) {
    y.fellOn = times[y.id]
    if (has(s, 'salvage')) for (const k of y.structs) salvaged += T.cost[k].m / 2
    y.structs = []
    y.gate = 0
  }
  s.matter += Math.floor(salvaged)

  // 3. Probes land; anything in a silenced system is lost.
  const before = s.probes.length
  s.probes = s.probes.filter(p => {
    if (p.eta !== null) {
      if (p.eta > s.turn) return true
      p.eta = p.left = p.from = null
      if (s.systems[p.at].fellOn === null && has(s, 'splitWake')) survey(s, p.at)
    }
    if (s.systems[p.at].fellOn === null) return true
    const to = has(s, 'lifeboat') ? refuge(s, p.at, times) : null
    if (to === null) return false
    p.at = to
    p.repl = null
    return true
  })
  const probesLost = before - s.probes.length
  for (const p of s.probes.slice()) {
    if (p.repl !== null && p.repl <= s.turn) {
      p.repl = null
      s.probes.push(newProbe(s.nextProbe++, p.at))
    }
  }

  // 4. Production, then upkeep. The newest probes go dormant first.
  const f = forecast(s)
  f.matter += 2 * holding
  s.matter += f.matter
  s.data += f.data
  const cover = Math.floor((s.energy + f.energy) / T.upkeep)
  const awake = Math.min(f.owing.length, cover)
  s.energy += f.energy - awake * T.upkeep
  for (const p of s.probes) p.dormant = false
  for (const p of f.owing.slice(awake)) {
    p.dormant = true
    if (p.repl !== null) p.repl++
  }
  s.report = {
    matter: f.matter, energy: f.energy, data: f.data, lost: lost.map(y => y.id), probesLost,
    dormant: f.owing.length - awake, salvaged: Math.floor(salvaged),
  }

  if (!s.probes.length) return finish(s, false, 'probes')
  if (s.systems.every(y => !y.anchor || y.fellOn !== null)) return finish(s, false, 'anchors')
  makeOffer(s)
}

/** The whole game: state in, action in, new state out. An illegal action returns the same state. */
export function apply(state: State, a: Action): State {
  if (state.phase === 'won' || state.phase === 'lost') return state
  if (a.type === 'pick') {
    if (state.phase !== 'pick' || !state.offer.includes(a.id)) return state
    const s = clone(state)
    s.breaks.push(a.id)
    s.pending--
    if (a.id === 'echoMap') for (const y of s.systems) y.known = true
    if (has(s, 'resonance')) { s.matter += 8; s.energy += 4 }
    makeOffer(s)
    return s
  }
  if (state.phase !== 'play') return state
  const s = clone(state)
  switch (a.type) {
    case 'order':
      return giveOrder(s, a.probe, a.order) ? s : state
    case 'undo':
      return undoLast(s) ? s : state
    case 'cancel': {
      // Unwind everything, then give the other probes' orders again.
      if (!s.log.includes(a.probe)) return state
      const kept: { probe: number; order: Order }[] = []
      for (let u = undoLast(s); u; u = undoLast(s)) if (u.probe !== a.probe) kept.unshift(u)
      for (const { probe, order } of kept) {
        const { m: _m, e: _e, ...spec } = order
        giveOrder(s, probe, spec as OrderSpec)
      }
      return s
    }
    case 'endTurn':
      endTurn(s)
      return s
  }
}

export const STRUCTS: StructKind[] = ['extractor', 'collector', 'array', 'foundry', 'bulwark']
