import { T, type Rules } from './config.ts'
import { int, next, pick, shuffle, type RngHolder } from './rng.ts'
import type { Lane, Sys } from './types.ts'

const NAMES = ('Alder Brink Cairn Dross Ember Fennel Garnet Hollow Isle Juniper Kestrel Larch Marrow Nettle Osier Plover ' +
  'Quarry Rowan Sable Tarn Umber Vesper Willow Yarrow Zephyr Bracken Cobalt Dunlin Eider Flint Gannet Heron Ivory ' +
  'Jasper Knoll Linnet Merle Onyx Petrel Reed Sorrel Teasel Vetch Wren').split(' ')

export interface GameMap { systems: Sys[]; lanes: Lane[]; home: number; origin: number }

export const MAP_W = 360
const ROW = 104

export function neighbours(lanes: readonly Lane[], id: number): { id: number; len: number }[] {
  const r: { id: number; len: number }[] = []
  for (const l of lanes) {
    if (l.a === id) r.push({ id: l.b, len: l.len })
    else if (l.b === id) r.push({ id: l.a, len: l.len })
  }
  return r
}

/** Number of lanes from the nearest source to each system; Infinity if unreachable. */
export function hops(n: number, lanes: readonly Lane[], from: readonly number[], blocked = -1): number[] {
  const d = Array<number>(n).fill(Infinity)
  let edge = from.filter(i => i !== blocked)
  for (const i of edge) d[i] = 0
  for (let k = 1; edge.length; k++) {
    const nextEdge: number[] = []
    for (const l of lanes) {
      for (const [u, v] of [[l.a, l.b], [l.b, l.a]]) {
        if (d[u] === k - 1 && d[v] === Infinity && v !== blocked) { d[v] = k; nextEdge.push(v) }
      }
    }
    edge = nextEdge
  }
  return d
}

/** Two routes that share no system in between: no single other system cuts Home off from the target. */
export function twoRoutes(n: number, lanes: readonly Lane[], from: number, to: number): boolean {
  if (hops(n, lanes, [from])[to] === Infinity) return false
  for (let cut = 0; cut < n; cut++) {
    if (cut !== from && cut !== to && hops(n, lanes, [from], cut)[to] === Infinity) return false
  }
  return true
}

/**
 * Systems sit in rows. Lanes only join a row to itself or to the next, so the shortest route
 * from Home to the origin is exactly the number of rows between them, by construction.
 */
function attempt(h: RngHolder, r: Rules): GameMap | null {
  const depth = int(h, 6, 8)
  const inner = depth - 1
  const total = Math.min(int(h, 22, 28), inner * 5 + 2)
  const sizes = Array<number>(inner).fill(3)
  let left = total - 2 - inner * 3
  while (left > 0) {
    const i = int(h, 0, inner - 1)
    if (sizes[i] < 5) { sizes[i]++; left-- }
  }
  while (left < 0) {
    const i = int(h, 0, inner - 1)
    if (sizes[i] > 2) { sizes[i]--; left++ }
  }

  const names = shuffle(h, NAMES)
  const systems: Sys[] = []
  const rows: number[][] = []
  for (let row = 0; row <= depth; row++) {
    const count = row === 0 || row === depth ? 1 : sizes[row - 1]
    const ids: number[] = []
    const gap = MAP_W / count
    // Richer ground lies toward the Hush: the best systems are the ones that fall first.
    const lean = 1 + T.richTilt * ((2 * row) / depth - 1)
    for (let i = 0; i < count; i++) {
      const id = systems.length
      const single = count === 1
      const x = single ? MAP_W / 2 : gap * (i + 0.5) + (next(h) - 0.5) * gap * 0.35
      const y = (depth - row) * ROW + (single ? 0 : (i % 2 ? 1 : -1) * 13 + (next(h) - 0.5) * 22)
      const roll = next(h)
      systems.push({
        id, name: names[id], x: Math.round(x), y: Math.round(y),
        rich: roll < r.rich3 * lean ? 3 : roll < (r.rich3 + T.rich2) * lean ? 2 : 1,
        slots: int(h, 2, 4),
        bright: next(h) < T.bright,
        relic: next(h) < T.relic,
        anchor: false, known: false, surveyed: false, structs: [], gate: 0, fellOn: null,
      })
      ids.push(id)
    }
    rows.push(ids)
  }

  const lanes: Lane[] = []
  const join = (a: number, b: number) => {
    const d = Math.hypot(systems[a].x - systems[b].x, systems[a].y - systems[b].y)
    const len = Math.max(1, Math.min(3, Math.round(d / 78 + (next(h) - 0.35) * 1.1)))
    lanes.push({ a, b, len })
  }
  for (let row = 0; row < depth; row++) {
    const a = rows[row], b = rows[row + 1]
    // Walk both rows left to right so lanes never cross, then thin out the spare ones.
    const pairs: [number, number][] = []
    let i = 0, j = 0
    pairs.push([a[0], b[0]])
    while (i < a.length - 1 || j < b.length - 1) {
      const fa = (i + 1) / a.length, fb = (j + 1) / b.length
      if (j === b.length - 1 || (i < a.length - 1 && fa <= fb)) i++
      else j++
      pairs.push([a[i], b[j]])
    }
    const deg = new Map<number, number>()
    for (const [p, q] of pairs) { deg.set(p, (deg.get(p) ?? 0) + 1); deg.set(q, (deg.get(q) ?? 0) + 1) }
    for (const [p, q] of pairs) {
      if (deg.get(p)! > 1 && deg.get(q)! > 1 && next(h) < 0.45) {
        deg.set(p, deg.get(p)! - 1); deg.set(q, deg.get(q)! - 1)
      } else join(p, q)
    }
    for (let k = 0; k + 1 < b.length; k++) if (next(h) < 0.38) join(b[k], b[k + 1])
  }

  const home = rows[0][0], origin = rows[depth][0]
  const middle = rows.flatMap((ids, row) => (row / depth >= T.anchorLo && row / depth <= T.anchorHi ? ids : []))
  const candidates = shuffle(h, middle.filter(id => twoRoutes(systems.length, lanes, home, id)))
  const want = int(h, 2, 3)
  const anchors: number[] = []
  for (const id of candidates) {
    if (anchors.length < want && !neighbours(lanes, id).some(n => anchors.includes(n.id))) anchors.push(id)
  }
  if (anchors.length < want) return null
  if (r.fewerAnchors) anchors.pop()
  for (const id of anchors) { systems[id].anchor = true; systems[id].relic = false }

  const near = neighbours(lanes, home).map(n => n.id)
  if (!near.some(id => systems[id].rich === 2)) systems[pick(h, near)].rich = 2

  Object.assign(systems[home], { rich: 2, slots: 4, bright: false, relic: false, known: true, structs: ['extractor', 'collector'] })
  systems[origin].relic = false
  return { systems, lanes, home, origin }
}

export function generateMap(h: RngHolder, r: Rules): GameMap {
  for (;;) {
    const m = attempt(h, r)
    if (m) return m
  }
}
