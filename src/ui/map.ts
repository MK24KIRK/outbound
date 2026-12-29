import {
  checkOrder, hushFronts, hushTimes, idleProbes, jumpInfo, laneBetween, MAP_W, neighbours, pendingAt, probeById, slotsOf,
  type State, type StructKind,
} from '../core/index.ts'

export interface MapView { selected: number | null; probe: number | null; aiming: boolean; animate: boolean; /** The active probe just changed. */ fresh: boolean }

const PIP: Record<StructKind, string> = {
  extractor: 'var(--matter)', collector: 'var(--energy)', array: 'var(--data)', foundry: 'var(--ink)', bulwark: 'var(--hush)',
}
const HEX = (r: number) => Array.from({ length: 6 }, (_, i) => {
  const a = (Math.PI / 3) * i - Math.PI / 2
  return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`
}).join(' ')

function arc(r: number, from: number, to: number): string {
  const p = (a: number) => `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`
  return `M${p(from)}A${r} ${r} 0 0 1 ${p(to)}`
}

/** The active probe wears a numbered badge, matching its button in the sheet. Nothing else on the map is solid like it. */
function badge(id: number, x: number, y: number, fresh: boolean): string {
  const w = 24 + String(id).length * 8
  return `<g transform="translate(${x} ${y})"><g class="active${fresh ? ' fresh' : ''}"><rect x="0" y="-10" width="${w}" height="20" rx="10"/><path d="M11 -6l-5 11 5-2.500 5 2.500z"/><text x="${(w + 13) / 2}" y="4.500">${id}</text></g></g>`
}

export function drawMap(s: State, v: MapView): string {
  const fall = hushTimes(s)
  const out: string[] = []
  const aimer = v.aiming && v.probe !== null ? probeById(s, v.probe) : undefined
  const targets = new Set(aimer ? neighbours(s.lanes, aimer.at).map(n => n.id) : [])

  for (const l of s.lanes) {
    const a = s.systems[l.a], b = s.systems[l.b]
    const dead = a.fellOn !== null && b.fellOn !== null
    const aimed = aimer && ((l.a === aimer.at && b.fellOn === null) || (l.b === aimer.at && a.fellOn === null))
    out.push(`<path class="lane${dead ? ' dead' : ''}${aimed ? ' aimed' : ''}" d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`)
    // Lane length, as one to three dots at the middle of the lane.
    const d = Math.hypot(b.x - a.x, b.y - a.y), ux = (b.x - a.x) / d, uy = (b.y - a.y) / d
    for (let i = 0; i < l.len; i++) {
      const k = (i - (l.len - 1) / 2) * 7
      out.push(`<circle class="len${dead ? ' dead' : ''}" cx="${(a.x + b.x) / 2 + ux * k}" cy="${(a.y + b.y) / 2 + uy * k}" r="2"/>`)
    }
  }

  const before = new Map(hushFronts(s, s.turn - 1).map(f => [`${f.from}-${f.to}`, f.progress]))
  for (const f of hushFronts(s)) {
    if (f.progress === 0) continue
    const a = s.systems[f.from], b = s.systems[f.to]
    const was = v.animate ? before.get(`${f.from}-${f.to}`) ?? 0 : f.progress
    const style = `--was:${was};--now:${f.progress}`
    const d = `M${a.x} ${a.y}L${b.x} ${b.y}`
    out.push(`<path class="front soft" pathLength="1" style="${style}" d="${d}"/><path class="front" pathLength="1" style="${style}" d="${d}"/>`)
  }

  for (const p of s.probes) for (const o of p.orders) {
    if (o.k !== 'jump' || !laneBetween(s, p.at, o.to)) continue
    const a = s.systems[p.at], b = s.systems[o.to]
    out.push(`<path class="plan" d="M${a.x} ${a.y}L${b.x} ${b.y}"/>`)
  }

  const active = v.probe !== null ? probeById(s, v.probe) : undefined
  const idle = new Set(idleProbes(s).map(p => p.id))
  const here = new Map<number, number>()
  for (const p of s.probes) if (p.eta === null) here.set(p.at, (here.get(p.at) ?? 0) + 1)

  for (const y of s.systems) {
    const dead = y.fellOn !== null
    const soon = !dead && fall[y.id] - s.turn <= 4
    const n = here.get(y.id) ?? 0
    const slots = slotsOf(s, y)
    const parts: string[] = []
    if (v.selected === y.id) parts.push('<circle class="sel" r="27"/>')
    if (targets.has(y.id) && !dead) parts.push('<circle class="target" r="27"/>')
    parts.push(y.anchor ? `<polygon class="body" points="${HEX(16)}"/>` : `<circle class="body${y.known ? '' : ' unknown'}" r="13"/>`)
    if (!dead && y.known) {
      if (y.bright) parts.push('<circle class="bright" r="10"/>')
      for (let i = 0; i < y.rich; i++) parts.push(`<circle class="rich" cx="${(i - (y.rich - 1) / 2) * 6}" cy="0" r="2.2"/>`)
      const pend = pendingAt(s, y.id).filter(k => k !== 'gate') as StructKind[]
      const all = [...y.structs, ...pend]
      const step = (Math.PI * 2) / slots
      for (let i = 0; i < slots; i++) {
        const from = -Math.PI / 2 + i * step + 0.16, to = -Math.PI / 2 + (i + 1) * step - 0.16
        parts.push(`<path class="pip${i < all.length ? ' full' : ''}${i >= y.structs.length && i < all.length ? ' pend' : ''}" d="${arc(20, from, to)}"${i < all.length ? ` style="stroke:${PIP[all[i]]}"` : ''}/>`)
      }
      if (y.relic && !y.surveyed) parts.push('<path class="relic" d="M-17 -24l5 5-5 5-5-5z"/>')
    }
    if (!dead && !y.known) parts.push('<text class="q" y="4">?</text>')
    const lit = active && active.eta === null && active.at === y.id ? active : undefined
    const waiting = s.probes.some(p => p.eta === null && p.at === y.id && idle.has(p.id))
    if (lit) {
      parts.push(badge(lit.id, 11, -21, v.fresh))
      if (n > 1) parts.push(`<text class="count" x="${38 + String(lit.id).length * 8}" y="-17">+${n - 1}</text>`)
    } else if (n) parts.push(`<path class="probe${waiting ? '' : ' done'}" d="M17 -27l-6 13 6-3 6 3z"/>${n > 1 ? `<text class="count" x="25" y="-15">×${n}</text>` : ''}`)

    const tag = y.anchor && !dead ? (y.gate ? `GATE ${y.gate}/4` : 'ANCHOR') : y.id === s.home && !dead ? 'HOME' : y.id === s.origin && !dead ? 'THE HUSH' : ''
    const top = n || (y.relic && !y.surveyed && y.known) ? -31 : -25
    // While aiming, targets carry their names so the map matches the list in the sheet.
    if (targets.has(y.id) && !dead) parts.push(`<text class="tag name" y="-32">${y.name}</text>`)
    else if (tag) parts.push(`<text class="tag${y.anchor ? ' anchor' : ''}" y="${top}">${tag}</text>`)
    let label = dead ? '' : `T${fall[y.id]}`
    let cls = soon ? 'fall soon' : 'fall'
    if (aimer && targets.has(y.id) && !dead) {
      const eta = s.turn + jumpInfo(s, aimer.at, y.id)!.turns
      const late = eta >= fall[y.id]
      label = late ? `lands T${eta}, falls T${fall[y.id]}` : `lands T${eta} · T${fall[y.id]}`
      cls = late ? 'fall soon' : 'fall land'
    }
    if (label) parts.push(`<text class="${cls}" y="35">${label}</text>`)
    const say = [y.name, tag.toLowerCase(), dead ? 'silenced' : `falls turn ${fall[y.id]}`, n ? `${n} probe${n > 1 ? 's' : ''}` : '', lit ? `probe ${lit.id} active` : ''].filter(Boolean).join(', ')
    out.push(`<g class="sys${dead ? ' dead' : ''}${v.animate && y.fellOn === s.turn ? ' falling' : ''}" transform="translate(${y.x} ${y.y})" role="button" tabindex="0" data-sys="${y.id}" data-key="sys${y.id}" aria-label="${say}">${parts.join('')}</g>`)
  }

  for (const p of s.probes) {
    if (p.eta === null || p.from === null || p.left === null) continue
    const a = s.systems[p.from], b = s.systems[p.at]
    const at = (t: number) => {
      const k = Math.max(0, Math.min(1, (t - p.left!) / (p.eta! - p.left!)))
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
    }
    const now = at(s.turn), was = v.animate ? at(s.turn - 1) : now
    const turn = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90
    out.push(`<g class="flight" style="--x0:${was.x}px;--y0:${was.y}px;--x1:${now.x}px;--y1:${now.y}px"><path class="probe" transform="rotate(${turn})" d="M0 -8l-6 14 6-3 6 3z"/>${p.id === active?.id ? badge(p.id, 11, -12, v.fresh) : ''}</g>`)
  }
  return out.join('')
}

/** Destinations for the sheet: every lane out, with timing and whether the order is allowed. */
export function destinations(s: State, probe: number) {
  const p = probeById(s, probe)!
  const fall = hushTimes(s)
  return neighbours(s.lanes, p.at).map(n => {
    const j = jumpInfo(s, p.at, n.id)!
    const check = checkOrder(s, probe, { k: 'jump', to: n.id })
    return { sys: s.systems[n.id], eta: s.turn + j.turns, fall: fall[n.id], late: s.turn + j.turns >= fall[n.id], energy: j.energy, check }
  }).sort((a, b) => a.sys.y - b.sys.y || a.sys.x - b.sys.x)
}

/** Pan, pinch and tap. Taps pick the nearest system within a thumb's width, whatever the zoom. */
export class Camera {
  x = 0
  y = 0
  k = 1
  private pointers = new Map<number, { x: number; y: number }>()
  private moved = 0
  private state: State | null = null

  constructor(private svg: SVGSVGElement, private world: SVGGElement, onTap: (sys: number | null) => void) {
    svg.addEventListener('pointerdown', e => {
      if (this.pointers.size === 0) this.moved = 0
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY })
      try { svg.setPointerCapture(e.pointerId) } catch { /* pointer already gone */ }
    })
    svg.addEventListener('pointermove', e => {
      const old = this.pointers.get(e.pointerId)
      if (!old) return
      const others = [...this.pointers].filter(([id]) => id !== e.pointerId).map(([, p]) => p)
      const now = { x: e.clientX, y: e.clientY }
      this.moved += Math.hypot(now.x - old.x, now.y - old.y)
      if (others.length) {
        const o = others[0]
        const box = svg.getBoundingClientRect()
        const was = Math.hypot(old.x - o.x, old.y - o.y), is = Math.hypot(now.x - o.x, now.y - o.y)
        this.x += (now.x - old.x) / 2
        this.y += (now.y - old.y) / 2
        this.zoom(is / Math.max(1, was), (now.x + o.x) / 2 - box.left, (now.y + o.y) / 2 - box.top)
      } else if (this.moved > 8) { this.x += now.x - old.x; this.y += now.y - old.y }
      this.pointers.set(e.pointerId, now)
      this.place()
    })
    const up = (e: PointerEvent) => {
      if (!this.pointers.delete(e.pointerId) || e.type === 'pointercancel') return
      if (this.moved <= 8 && this.pointers.size === 0) onTap(this.hit(e.clientX, e.clientY))
    }
    svg.addEventListener('pointerup', up)
    svg.addEventListener('pointercancel', up)
    svg.addEventListener('wheel', e => {
      e.preventDefault()
      const box = svg.getBoundingClientRect()
      if (e.ctrlKey || e.metaKey) this.zoom(Math.exp(-e.deltaY * 0.01), e.clientX - box.left, e.clientY - box.top)
      else { this.x -= e.deltaX; this.y -= e.deltaY }
      this.place()
    }, { passive: false })
  }

  setState(s: State): void { this.state = s }

  private hit(cx: number, cy: number): number | null {
    const box = this.svg.getBoundingClientRect()
    let best: number | null = null, near = 34
    for (const y of this.state?.systems ?? []) {
      const d = Math.hypot(y.x * this.k + this.x - (cx - box.left), y.y * this.k + this.y - (cy - box.top))
      if (d < near) { near = d; best = y.id }
    }
    return best
  }

  private zoom(by: number, cx: number, cy: number): void {
    const k = Math.max(0.4, Math.min(2.6, this.k * by))
    this.x = cx - ((cx - this.x) * k) / this.k
    this.y = cy - ((cy - this.y) * k) / this.k
    this.k = k
  }

  place(): void {
    const w = this.svg.clientWidth, h = this.svg.clientHeight
    const tall = Math.max(0, ...(this.state?.systems.map(y => y.y) ?? [0]))
    // Keep some of the map on screen however far it is dragged.
    this.x = Math.min(w * 0.7, Math.max(w * 0.3 - MAP_W * this.k, this.x))
    this.y = Math.min(h * 0.7, Math.max(h * 0.3 - tall * this.k, this.y))
    this.world.setAttribute('transform', `translate(${this.x.toFixed(1)} ${this.y.toFixed(1)}) scale(${this.k.toFixed(3)})`)
  }

  /** Fill the width, with one system in the lower part of the view. */
  home(sys: number): void {
    const w = this.svg.clientWidth, h = this.svg.clientHeight, y = this.state!.systems[sys]
    this.k = Math.min(1.35, w / (MAP_W + 16))
    this.x = (w - MAP_W * this.k) / 2
    this.y = h - 62 - y.y * this.k
    this.place()
  }

  fit(): void {
    const w = this.svg.clientWidth, h = this.svg.clientHeight
    const tall = Math.max(...this.state!.systems.map(y => y.y))
    this.k = Math.max(0.4, Math.min(w / (MAP_W + 16), h / (tall + 90)))
    this.x = (w - MAP_W * this.k) / 2
    this.y = (h - tall * this.k) / 2
    this.place()
  }

  /** Bring a system into view only if it is outside it. */
  reveal(sys: number): void {
    const y = this.state!.systems[sys], w = this.svg.clientWidth, h = this.svg.clientHeight
    const px = y.x * this.k + this.x, py = y.y * this.k + this.y
    if (px < 40) this.x += 40 - px
    if (px > w - 40) this.x -= px - (w - 40)
    if (py < 60) this.y += h * 0.4 - py
    if (py > h - 50) this.y -= py - h * 0.6
    this.place()
  }
}
