import { describe, expect, it } from 'vitest'
import {
  apply, checkOrder, crossing, forecast, generateMap, hops, hushTimes, jumpInfo, legalOrders, neighbours, newGame,
  parseSeed, rules, seedCode, threshold, twoRoutes, T, BREAKS, type Lane, type OrderSpec, type State, type Sys,
} from '../src/core/index.ts'
import { playRandom } from '../sim/bots.ts'

const order = (s: State, order: OrderSpec, probe = 1) => apply(s, { type: 'order', probe, order })
const end = (s: State) => apply(s, { type: 'endTurn' })

const sys = (id: number, o: Partial<Sys> = {}): Sys => ({
  id, name: `S${id}`, x: 0, y: 0, rich: 2, slots: 3, bright: false, relic: false, anchor: false, known: true,
  surveyed: false, structs: [], gate: 0, fellOn: null, ...o,
})

/** A line: Home 0 - 1 - Anchor 2 - 3 - origin 4. */
function line(o: Partial<State> = {}, len = 1): State {
  const lanes: Lane[] = [0, 1, 2, 3].map(i => ({ a: i, b: i + 1, len }))
  return {
    ...newGame(1), systems: [sys(0, { structs: ['extractor', 'collector'] }), sys(1), sys(2, { anchor: true }), sys(3), sys(4)],
    lanes, home: 0, origin: 4, matter: 500, energy: 500, data: 0, ...o,
  }
}
const at = (s: State, where: number): State => ({ ...s, probes: s.probes.map(p => ({ ...p, at: where })) })

describe('map generator', () => {
  it('keeps every guarantee over many seeds', () => {
    for (let seed = 1; seed <= 600; seed++) {
      const drift = (seed % 8) + 1
      const m = generateMap({ rng: seed }, rules(drift))
      const n = m.systems.length
      expect(n).toBeGreaterThanOrEqual(22)
      expect(n).toBeLessThanOrEqual(28)
      const d = hops(n, m.lanes, [m.home])
      expect(d.every(x => x < Infinity)).toBe(true)
      expect(d[m.origin]).toBeGreaterThanOrEqual(6)
      expect(d[m.origin]).toBeLessThanOrEqual(8)
      const anchors = m.systems.filter(y => y.anchor)
      expect(anchors.length).toBeGreaterThanOrEqual(drift >= 3 ? 1 : 2)
      expect(anchors.length).toBeLessThanOrEqual(drift >= 3 ? 2 : 3)
      for (const a of anchors) {
        expect(twoRoutes(n, m.lanes, m.home, a.id)).toBe(true)
        expect(d[a.id] / d[m.origin]).toBeGreaterThanOrEqual(T.anchorLo)
        expect(d[a.id] / d[m.origin]).toBeLessThanOrEqual(T.anchorHi)
      }
      expect(neighbours(m.lanes, m.home).some(x => m.systems[x.id].rich === 2)).toBe(true)
      expect(m.lanes.every(l => l.len >= 1 && l.len <= 3)).toBe(true)
    }
  })
  it('is a pure function of the seed', () => {
    expect(newGame(99, 3)).toEqual(newGame(99, 3))
    expect(newGame(99, 3)).not.toEqual(newGame(100, 3))
  })
  it('round-trips seed codes', () => {
    for (const n of [0, 7, 123456, 0xffffffff]) expect(parseSeed(seedCode(n))).toBe(n)
  })
})

describe('orders', () => {
  it('charges at once, resolves on End Turn, and undoes exactly', () => {
    const s = line()
    const a = order(s, { k: 'build', what: 'array', at: 0 })
    expect(a.matter).toBe(500 - T.cost.array.m)
    expect(a.systems[0].structs).toHaveLength(2)
    expect(apply(a, { type: 'undo' })).toEqual(s)
    expect(end(a).systems[0].structs).toContain('array')
  })
  it('does not reveal a Survey until the turn ends', () => {
    const s = line()
    s.systems[1].known = false
    const a = order(s, { k: 'survey' })
    expect(a.systems[1].known).toBe(false)
    expect(a.data).toBe(0)
    const b = end(a)
    expect(b.systems[1].known).toBe(true)
    expect(b.data).toBe(T.surveyData)
  })
  it('takes as many turns to jump as the lane is long', () => {
    let s = order(line({}, 3), { k: 'jump', to: 1 })
    expect(s.energy).toBe(497)
    s = end(s)
    expect(s.probes[0].eta).toBe(4)
    expect(legalOrders(s, 1)).toEqual([])
    s = end(end(s))
    expect(s.probes[0]).toMatchObject({ at: 1, eta: null })
  })
  it('replicates in two turns, or one at a Foundry', () => {
    let s = end(order(line(), { k: 'replicate' }))
    expect(s.probes).toHaveLength(1)
    expect(end(s).probes).toHaveLength(2)
    s = line()
    s.systems[0].structs = ['foundry']
    expect(end(order(s, { k: 'replicate' })).probes).toHaveLength(2)
  })
  it('enforces slots, one-per-system and Anchor-only rules', () => {
    let s = line({ probes: [1, 2].map(id => ({ ...newGame(1).probes[0], id, at: 1 })) })
    s = order(s, { k: 'build', what: 'foundry', at: 1 })
    expect(checkOrder(s, 2, { k: 'build', what: 'foundry', at: 1 }).reason).toBe('One per system')
    expect(checkOrder(s, 2, { k: 'build', what: 'gate', at: 1 }).reason).toBe('Anchors only')
    expect(checkOrder(line(), 1, { k: 'build', what: 'array', at: 1 }).reason).toBe('Out of reach')
    const full = line()
    full.systems[0].structs = ['array', 'array', 'array']
    expect(checkOrder(full, 1, { k: 'build', what: 'array', at: 0 }).reason).toBe('No free slot')
  })
  it('explains what is missing, and ignores illegal actions', () => {
    const s = line({ matter: 5 })
    expect(checkOrder(s, 1, { k: 'build', what: 'extractor', at: 0 }).reason).toBe('Need 1 more Matter')
    expect(order(s, { k: 'build', what: 'extractor', at: 0 })).toBe(s)
  })
  it('cancels one probe and keeps the others', () => {
    let s = line({ probes: [1, 2].map(id => ({ ...newGame(1).probes[0], id })) })
    s = order(s, { k: 'build', what: 'array', at: 0 }, 1)
    const only2 = order(line({ probes: s.probes.map(p => ({ ...p, orders: [] })) }), { k: 'jump', to: 1 }, 2)
    s = order(s, { k: 'jump', to: 1 }, 2)
    expect(apply(s, { type: 'cancel', probe: 1 })).toEqual(only2)
  })
})

describe('economy', () => {
  it('produces at the start of the turn and charges upkeep after the first probe', () => {
    const base = newGame(1).probes[0]
    const s = end(line({ matter: 0, energy: 0, probes: [1, 2].map(id => ({ ...base, id })) }))
    expect(s.matter).toBe(2)
    expect(s.energy).toBe(T.collector - 1)
  })
  it('puts the newest probes to sleep when Energy runs out', () => {
    const base = newGame(1).probes[0]
    const s = end(line({ energy: 0, probes: [1, 2, 3, 4, 5].map(id => ({ ...base, id })) }))
    expect(s.energy).toBe(0)
    expect(s.probes.map(p => p.dormant)).toEqual([false, false, false, true, true])
    expect(legalOrders(s, 5)).toEqual([])
  })
  it('offers a pick at each threshold and never repeats one taken', () => {
    let s = end(line({ data: threshold(newGame(1)) }))
    expect(s.phase).toBe('pick')
    expect(new Set(s.offer).size).toBe(3)
    expect(end(s)).toBe(s)
    const took = s.offer[0]
    s = apply(s, { type: 'pick', id: took })
    expect(s.phase).toBe('play')
    for (let i = 0; i < 30 && s.phase !== 'lost'; i++) {
      s = end({ ...s, data: s.data + 40 })
      while (s.phase === 'pick') {
        expect(s.offer).not.toContain(took)
        s = apply(s, { type: 'pick', id: s.offer[0] })
      }
    }
    expect(new Set(s.breaks).size).toBe(s.breaks.length)
  })
  it('grants a pick for a Relic, once', () => {
    const s = line()
    s.systems[0].relic = true
    const a = end(order(s, { k: 'survey' }))
    expect(a.phase).toBe('pick')
    expect(a.pending).toBe(1)
  })
})

describe('the Hush', () => {
  it('falls exactly on the turns it announces', () => {
    for (let seed = 1; seed <= 40; seed++) {
      let s = newGame(seed, (seed % 8) + 1)
      const promised = hushTimes(s)
      while (s.phase === 'play') s = end(s)
      for (const y of s.systems) if (y.fellOn !== null) expect(y.fellOn).toBe(promised[y.id])
      expect(s.phase).toBe('lost')
    }
  })
  it('crosses faster after the speed-up', () => {
    const s = line()
    const w = T.hush.wake
    const t = hushTimes(s)
    expect(t[4]).toBe(w)
    expect(t[3]).toBe(w + crossing(s, 1, w))
    expect(crossing(s, 2, T.hush.speedup)).toBe(crossing(s, 2, T.hush.speedup - 1) - 1)
  })
  it('is delayed once by a Bulwark, and shows it before End Turn', () => {
    const s = at(line(), 3)
    const before = hushTimes(s)
    const after = hushTimes(order(s, { k: 'build', what: 'bulwark', at: 3 }))
    expect(after[3]).toBe(before[3] + T.bulwark.delay)
    expect(after[2]).toBe(before[2] + T.bulwark.delay)
  })
  it('never arrives sooner anywhere because of a Bulwark', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const s = newGame(seed, (seed % 8) + 1)
      const before = hushTimes(s)
      for (const y of s.systems) {
        const systems = s.systems.map(z => (z.id === y.id ? { ...z, structs: ['bulwark' as const] } : z))
        const after = hushTimes({ ...s, systems })
        for (const z of s.systems) expect(after[z.id]).toBeGreaterThanOrEqual(before[z.id])
      }
    }
  })
  it('destroys structures and probes, and closes the system', () => {
    let s = at(line(), 4)
    s.systems[4].structs = ['array']
    s.probes.push({ ...s.probes[0], id: 2, at: 3 })
    while (s.turn < T.hush.wake) s = end(s.phase === 'pick' ? apply(s, { type: 'pick', id: s.offer[0] }) : s)
    expect(s.systems[4]).toMatchObject({ fellOn: T.hush.wake, structs: [] })
    expect(s.probes.map(p => p.id)).toEqual([2])
    if (s.phase === 'pick') s = apply(s, { type: 'pick', id: s.offer[0] })
    expect(checkOrder(s, 2, { k: 'jump', to: 4 }).reason).toBe('Silenced')
  })
  it('loses a probe that lands on or after the turn its target falls', () => {
    let s = at(line({ turn: T.hush.wake - 1 }), 3)
    s = end(order(s, { k: 'jump', to: 4 }))
    expect(s.phase).toBe('lost')
    expect(s.result?.reason).toBe('probes')
  })
})

describe('winning and losing', () => {
  it('wins on the fourth stage and scores margin and evacuation', () => {
    const base = { ...newGame(1).probes[0], at: 2 }
    let s = line({ drift: 2, probes: [1, 2, 3, 4, 5].map(id => ({ ...base, id })) })
    for (const p of [1, 2, 3, 4]) s = order(s, { k: 'build', what: 'gate', at: 2 }, p)
    s = order(s, { k: 'jump', to: 1 }, 5)
    expect(s.matter).toBe(500 - T.gate.reduce((n, g) => n + g.m, 0))
    const margin = hushTimes(s)[2] - s.turn
    s = end(s)
    expect(s.phase).toBe('won')
    expect(s.result).toMatchObject({ margin, evacuated: 4, score: 200 + 10 * margin + 100 })
  })
  it('is lost when every Anchor falls', () => {
    let s = line()
    while (s.phase === 'play') s = end(s)
    expect(s.result?.reason).toBe('anchors')
  })
})

describe('breakthroughs', () => {
  const w = (b: State['breaks'], o: Partial<State> = {}) => line({ breaks: b, ...o })
  it('ships at least 24 across three branches with a third build-defining', () => {
    const all = Object.values(BREAKS)
    expect(all.length).toBeGreaterThanOrEqual(24)
    expect(new Set(all.map(b => b.branch)).size).toBe(3)
    expect(all.filter(b => 'major' in b).length / all.length).toBeGreaterThanOrEqual(0.3)
  })
  it('changes yields', () => {
    expect(forecast(w(['deepBore'])).matter).toBe(3)
    expect(forecast(w(['sunLoom'])).energy).toBe(T.collector + 1)
    const s = w(['twinFurnace'])
    s.systems[1].structs = ['foundry']
    expect(forecast(s).matter).toBe(4)
    const q = w(['quietListening', 'emberHarvest'])
    q.systems[0].structs = ['extractor', 'array']
    expect(forecast(q)).toMatchObject({ matter: 2, data: T.array + 1 })
    q.systems[2].fellOn = 1
    expect(forecast(q)).toMatchObject({ matter: 4, data: T.array + 2 })
  })
  it('changes jumps', () => {
    expect(jumpInfo(line({ breaks: ['slipstream'] }, 3), 0, 1)).toEqual({ turns: 2, energy: 2 })
    expect(jumpInfo(line({ breaks: ['freeFall'] }, 3), 0, 1)).toEqual({ turns: 3, energy: 0 })
    const s = line({ breaks: ['massDriver'] }, 3)
    s.systems[0].structs = ['foundry']
    expect(jumpInfo(s, 0, 1)!.turns).toBe(1)
    const v = end(order(w(['splitWake']), { k: 'jump', to: 1 }))
    expect(v.systems[1].surveyed).toBe(true)
  })
  it('lets one probe act twice with Forked Thought', () => {
    let s = w(['forkedThought'], { probes: [1, 2].map(id => ({ ...newGame(1).probes[0], id })) })
    s = order(s, { k: 'survey' }, 1)
    s = order(s, { k: 'jump', to: 1 }, 1)
    expect(s.probes[0].orders).toHaveLength(2)
    s = order(s, { k: 'build', what: 'array', at: 0 }, 2)
    expect(checkOrder(s, 2, { k: 'hold' }).ok).toBe(false)
    const t = end(s)
    expect(t.systems[0].surveyed).toBe(true)
    expect(t.probes[0].at).toBe(1)
  })
  it('lets Shepherd build next door, and Lifeboat escape', () => {
    expect(checkOrder(w(['shepherd']), 1, { k: 'build', what: 'array', at: 1 }).ok).toBe(true)
    expect(checkOrder(w(['shepherd']), 1, { k: 'build', what: 'array', at: 2 }).ok).toBe(false)
    const s = end(at(w(['lifeboat'], { turn: T.hush.wake - 1 }), 4))
    expect(s.probes[0].at).toBe(3)
  })
  it('refunds half with Salvage Doctrine', () => {
    const s = w(['salvage'], { turn: T.hush.wake - 1, matter: 0 })
    s.systems[4].structs = ['array', 'foundry']
    expect(end(s).matter).toBe(11 + 2)
  })
})

describe('determinism and safety', () => {
  it('replays identically and survives a save round trip', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const a = playRandom(seed, 1)
      const b = playRandom(seed, 1, s => JSON.parse(JSON.stringify(s)))
      expect(b).toEqual(a)
    }
  })
  it('never mutates its input and never overspends', () => {
    playRandom(5, 1, s => {
      expect(Math.min(s.matter, s.energy, s.data)).toBeGreaterThanOrEqual(0)
      for (const y of s.systems) expect(y.structs.length).toBeLessThanOrEqual(y.slots + 1)
      const freeze = (o: object) => { Object.freeze(o); for (const v of Object.values(o)) if (v && typeof v === 'object') freeze(v) }
      freeze(s)
      return s
    })
  })
})
