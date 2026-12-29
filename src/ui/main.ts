import './style.css'
import {
  apply, BREAK_IDS, breakDef, buildCost, busyReason, checkOrder, DAILY_DRIFT, DRIFT_TEXT, forecast, hashText, hushTimes,
  idleProbes, laneBetween, MAX_DRIFT, neighbours, newGame, parseSeed, probeById, replicateInfo, rules, seedCode, slotsOf, T,
  threshold, type Action, type BreakId, type BuildKind, type Order, type OrderSpec, type State,
} from '../core/index.ts'
import { breakGlyph, structGlyph, uiGlyph } from './glyphs.ts'
import { Camera, destinations, drawMap } from './map.ts'
import { play, setSound } from './sound.ts'
import { clearRun, loadProfile, loadRun, saveProfile, saveRun } from './store.ts'
import { STEPS, TUTORIAL_SEED } from './tutorial.ts'

type Screen = 'title' | 'setup' | 'codex' | 'guide' | 'pick' | 'end' | 'confirm' | null

const app = document.querySelector<HTMLDivElement>('#app')!
app.innerHTML = `
<div id="game">
  <header id="top"></header>
  <main id="field"><svg id="map" role="group" aria-label="Star map"><g id="world"></g></svg>
    <div id="tutor" hidden></div>
    <button id="fit" class="icon" data-act="fit" aria-label="Show whole map">${uiGlyph('fit')}</button>
    <div id="toast" role="status" aria-live="polite"></div></main>
  <section id="sheet"><div id="detail"></div><footer id="bar"></footer></section>
</div>
<div id="overlay" hidden></div>`
const $ = <E extends Element = HTMLElement>(q: string) => document.querySelector<E>(q)!

const profile = loadProfile()
setSound(profile.sound)

let state: State | null = null
let step: number | null = null
let selected: number | null = null
let probe: number | null = null
let mode: 'actions' | 'jump' | 'build' = 'actions'
let site: number | null = null
let nudged = false
let shownProbe: number | null = null
let screen: Screen = null
let back: Screen = null
let drift = profile.unlocked
let onConfirm: (() => void) | null = null
let confirmText = ''
let gained = { best: false, unlocked: false }
let toastTimer = 0

const camera = new Camera($<SVGSVGElement>('#map'), $<SVGGElement>('#world'), tapSystem)
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)
const esc = (t: string) => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const NAME: Record<BuildKind, string> = {
  extractor: 'Extractor', collector: 'Collector', array: 'Array', foundry: 'Foundry', bulwark: 'Bulwark', gate: 'Gate',
}

// ---- State changes -------------------------------------------------------------------------

function dispatch(a: Action): void {
  if (!state) return
  const before = state
  const after = apply(state, a)
  if (after === before) return
  state = after
  nudged = false
  const turned = after.turn !== before.turn
  if (a.type === 'pick') { remember(a.id); play('breakthrough') }
  if (a.type === 'order' && a.order.k === 'build') play('build')
  if (a.type === 'endTurn') {
    mode = 'actions'
    if (turned) summary(after)
    if (after.report?.lost.length && turned) play('loss')
  }
  if (step !== null) while (step < STEPS.length && STEPS[step].done(after)) step++
  if (step !== null && step >= STEPS.length) step = null

  if (after.phase === 'won' || after.phase === 'lost') {
    finishRun(after)
    screen = 'end'
  } else {
    saveRun({ state: after, tutorial: step })
    screen = after.phase === 'pick' ? 'pick' : null
  }
  if (probe !== null && !probeById(after, probe)) probe = null
  if (turned && after.phase !== 'won') followProbe()
  render(turned)
}

function remember(id: BreakId): void {
  if (!profile.codex.includes(id)) { profile.codex.push(id); saveProfile(profile) }
}

function finishRun(s: State): void {
  const r = s.result!
  gained = { best: false, unlocked: false }
  profile.runs++
  if (r.won) {
    play('win')
    profile.wins++
    if (s.daily) {
      if (r.score > (profile.daily[s.daily] ?? 0)) { profile.daily[s.daily] = r.score; gained.best = true }
    } else {
      if (r.score > (profile.best[s.drift] ?? 0)) { profile.best[s.drift] = r.score; gained.best = true }
      if (s.drift === profile.unlocked && s.drift < MAX_DRIFT) { profile.unlocked++; drift = profile.unlocked; gained.unlocked = true }
    }
  }
  saveProfile(profile)
  clearRun()
}

function start(seed: number, level: number, daily: string | null = null, tutorial = false): void {
  state = newGame(seed, level, daily)
  step = tutorial ? 0 : null
  mode = 'actions'
  nudged = false
  selected = state.home
  probe = state.probes[0].id
  screen = null
  saveRun({ state, tutorial: step })
  render()
  camera.home(state.home)
}

/** Starting over throws a run away, so ask first. */
function guard(text: string, go: () => void): void {
  if (!state || state.phase === 'won' || state.phase === 'lost' || state.turn === 1) return go()
  confirmText = text
  onConfirm = go
  back = screen
  show('confirm')
}

/** After a turn, move the selection on to a probe that needs an order. */
function followProbe(): void {
  if (!state) return
  const idle = idleProbes(state)
  const next = idle.find(p => p.id === probe) ?? idle.find(p => p.at === selected) ?? idle[0]
  if (next) select(next.at, next.id)
  else if (probe !== null) selected = probeById(state, probe)?.at ?? selected
}

function select(sys: number, id: number | null = null): void {
  selected = sys
  mode = 'actions'
  site = null
  const here = state!.probes.filter(p => p.at === sys)
  probe = id ?? (here.find(p => !p.orders.length && !busyReason(state!, p)) ?? here[0])?.id ?? null
  camera.setState(state!)
  camera.reveal(sys)
}

function give(order: OrderSpec): void {
  if (probe === null || !state) return
  const who = probe
  dispatch({ type: 'order', probe: who, order })
  if (!state || state.phase !== 'play') return
  mode = 'actions'
  // Next idle probe in the same system, if this one is finished.
  const p = probeById(state, who)
  if (p && busyReason(state, p)) {
    const next = idleProbes(state).find(q => q.at === p.at)
    if (next) probe = next.id
  }
  render()
}

function tapSystem(sys: number | null): void {
  if (!state || state.phase !== 'play') return
  if (sys === null) { if (mode === 'jump') { mode = 'actions'; render() } return }
  const p = probe !== null ? probeById(state, probe) : undefined
  if (mode === 'jump' && p && laneBetween(state, p.at, sys)) {
    const c = checkOrder(state, p.id, { k: 'jump', to: sys })
    if (c.ok) give({ k: 'jump', to: sys })
    else toast(c.reason)
    return
  }
  select(sys)
  render()
}

function endTurn(): void {
  if (!state) return
  const idle = idleProbes(state)
  if (idle.length && !nudged) {
    const i = idle.findIndex(p => p.id === probe)
    const next = idle[(i + 1) % idle.length]
    select(next.at, next.id)
    nudged = true
    render()
    return
  }
  dispatch({ type: 'endTurn' })
}

// ---- Rendering -----------------------------------------------------------------------------

function render(animate = false): void {
  const focus = (document.activeElement as HTMLElement | null)?.dataset?.key
  if (state) {
    camera.setState(state)
    $('#world').innerHTML = drawMap(state, { selected, probe, aiming: mode === 'jump', animate, fresh: probe !== shownProbe })
    shownProbe = probe
    $('#top').innerHTML = topBar(state)
    $('#detail').innerHTML = detail(state)
    $('#bar').innerHTML = bar(state)
    // Redrawing resets the row's scroll, which could leave the active probe out of sight.
    for (const on of document.querySelectorAll<HTMLElement>('.chips [aria-pressed=true]')) {
      const row = on.parentElement!
      row.scrollLeft = on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2
    }
    const tutor = $('#tutor')
    tutor.hidden = step === null
    if (step !== null) tutor.innerHTML = `<div><b>${STEPS[step].title}</b><span>${step + 1} of ${STEPS.length}</span><button data-act="skip" aria-label="Skip tutorial">Skip</button></div><p>${STEPS[step].text}</p>${STEPS[step].read ? '<button class="got" data-act="gotIt" data-key="gotIt">Got it</button>' : ''}`
  }
  const overlay = $('#overlay')
  overlay.hidden = screen === null
  $('#game').inert = screen !== null
  overlay.className = screen ?? ''
  if (screen) overlay.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-labelledby="dlg">${SCREENS[screen]()}</div>`
  else overlay.innerHTML = ''
  if (focus) document.querySelector<HTMLElement>(`[data-key="${focus}"]`)?.focus({ preventScroll: true })
}

function show(next: Screen): void {
  screen = next
  render()
  $('#overlay').scrollTop = 0
  if (next) $<HTMLElement>('#overlay').querySelector<HTMLElement>('h1,h2')?.focus()
}

function topBar(s: State): string {
  const f = forecast(s)
  const cell = (cls: string, name: string, value: string, delta: number) =>
    `<div class="res ${cls}"><span>${name}</span><b>${value}</b><i>${signed(delta)}</i></div>`
  return `<div class="turn"><span>Turn</span><b>${s.turn}</b></div>
    ${cell('m', 'Matter', String(s.matter), f.matter)}
    ${cell('e', 'Energy', String(s.energy), f.energy - f.owing.length * T.upkeep)}
    ${cell('d', 'Data', `${s.data}<small>/${threshold(s)}</small>`, f.data)}
    <button class="icon" data-act="menu" data-key="menu" aria-label="Menu">${uiGlyph('menu')}</button>`
}

function costText(c: { m: number; e: number }): string {
  const t = [c.m ? `<span class="m">${c.m} Matter</span>` : '', c.e ? `<span class="e">${c.e} Energy</span>` : ''].filter(Boolean)
  return t.length ? t.join(' ') : 'Free'
}

function orderText(s: State, o: Order): string {
  if (o.k === 'jump') return `Jump to ${s.systems[o.to].name}`
  if (o.k === 'build') return `Build ${NAME[o.what]}${o.what === 'gate' ? ' stage' : ''}`
  return { survey: 'Survey', replicate: 'Replicate', hold: 'Hold' }[o.k]
}

function detail(s: State): string {
  if (selected === null) return '<p class="hint">Tap a system to see it.</p>'
  const y = s.systems[selected]
  const falls = hushTimes(s)[y.id]
  const left = falls - s.turn
  const dead = y.fellOn !== null
  const here = s.probes.filter(p => p.at === y.id)
  const p = probe !== null ? here.find(q => q.id === probe) : undefined

  const kinds = new Map<BuildKind, number>()
  for (const k of y.structs) kinds.set(k, (kinds.get(k) ?? 0) + 1)
  const facts = dead ? 'Silenced. Nothing can enter.'
    : !y.known ? 'Unsurveyed. Survey here or next door to see it.'
      : `Richness ${y.rich} · ${y.structs.length} of ${slotsOf(s, y)} slots · ${y.bright ? 'Bright' : 'Dim'} star${y.relic && !y.surveyed ? ' · <span class="relic">Relic: Survey for a breakthrough</span>' : ''}`
  const head = `<div class="head"><h2>${y.name}${y.anchor ? '<em>Anchor</em>' : ''}${y.id === s.home ? '<em>Home</em>' : ''}</h2>
    <div class="falls${!dead && left <= 4 ? ' soon' : ''}">${dead ? `Fell on T${y.fellOn}` : `Falls T${falls} <span>in ${plural(left, 'turn')}</span>`}</div></div>
    <p class="facts">${facts}</p>`
  const built = kinds.size || y.gate ? `<div class="built">${[...kinds].map(([k, n]) => `<span class="k-${k}">${structGlyph(k, 18)}${NAME[k]}${n > 1 ? ` ×${n}` : ''}</span>`).join('')}${y.gate ? `<span class="k-gate">${structGlyph('gate', 18)}Gate ${y.gate} of 4</span>` : ''}</div>` : ''
  if (!here.length) return head + built + (dead ? '' : '<p class="hint">No probes here.</p>')

  // Choosing a destination or a structure needs the room, so the rows above step aside.
  if (p && mode !== 'actions' && !busyReason(s, p)) return head + actions(s, p.id)
  const chips = `<div class="chips">${here.map(q => {
    const note = q.eta !== null ? `lands T${q.eta}` : q.repl !== null ? `copying, T${q.repl}` : q.dormant ? 'dormant' : q.orders.length ? q.orders.map(o => orderText(s, o)).join(', then ') : 'idle'
    return `<button data-act="probe" data-id="${q.id}" data-key="p${q.id}" aria-pressed="${q.id === probe}" class="${q.orders.length || busyReason(s, q) ? 'set' : ''}"><b>Probe ${q.id}</b> ${note}</button>`
  }).join('')}</div>`
  return head + built + chips + (p ? actions(s, p.id) : '')
}

function actionButton(act: string, data: string, glyph: string, name: string, sub: string, reason: string, cls = ''): string {
  return `<button class="act ${cls}" data-act="${act}" ${data} data-key="${act}${data}" ${reason ? 'aria-disabled="true"' : ''}>${glyph}<b>${name}</b><small>${reason || sub}</small></button>`
}

function actions(s: State, id: number): string {
  const p = probeById(s, id)!
  const busy = busyReason(s, p)
  if (busy) {
    return p.orders.length
      ? `<div class="given"><span><b class="who">Probe ${id}</b> has its order. It happens when you end the turn.</span><button data-act="cancel" data-key="cancel">Change order</button></div>`
      : `<p class="hint"><b class="who">Probe ${id}</b>: ${busy}.</p>`
  }
  const backBtn = (title: string) => `<div class="sub"><button data-act="back" data-key="back">Back</button><span>${title}</span></div>`
  if (mode === 'jump') {
    return backBtn(`<b class="who">Probe ${id}</b>: jump to`) + `<div class="grid two">${destinations(s, id).map(d =>
      actionButton('jumpTo', `data-id="${d.sys.id}"`, '', d.sys.name,
        `Lands T${d.eta} · falls T${d.fall}<br>${d.late ? 'Arrives too late: probe lost' : d.energy ? `<span class="e">${d.energy} Energy</span>` : 'Free'}`,
        d.check.ok ? '' : d.check.reason, d.late && d.sys.fellOn === null ? 'late' : '')).join('')}</div>`
  }
  if (mode === 'build') {
    const at = site ?? p.at
    const sites = s.breaks.includes('shepherd')
      ? `<div class="chips">${[p.at, ...neighbours(s.lanes, p.at).map(n => n.id).filter(n => s.systems[n].fellOn === null)].map(n =>
        `<button data-act="site" data-id="${n}" data-key="site${n}" aria-pressed="${n === at}">${s.systems[n].name}</button>`).join('')}</div>` : ''
    const y = s.systems[at]
    const gain: Record<BuildKind, string> = {
      extractor: y.known ? `+${y.rich + (s.breaks.includes('deepBore') ? 1 : 0)} Matter` : 'Matter',
      collector: `+${T.collector + (y.known && y.bright ? 1 : 0) + (s.breaks.includes('sunLoom') ? 1 : 0)} Energy`,
      array: `+${T.array + (s.breaks.includes('quietListening') ? 1 : 0)} Data`, foundry: 'Faster copies',
      bulwark: `Hush +${rules(s.drift).bulwark + (s.breaks.includes('deepBulwarks') ? T.bulwark.deep - T.bulwark.delay : 0)} turns`, gate: `Stage ${Math.min(4, y.gate + 1)} of 4`,
    }
    const list: BuildKind[] = [...(y.anchor ? ['gate' as const] : []), 'extractor', 'collector', 'array', 'foundry', 'bulwark']
    return backBtn(`<b class="who">Probe ${id}</b>: build at ${y.name}`) + sites + `<div class="grid">${list.map(k => {
      const c = checkOrder(s, id, { k: 'build', what: k, at })
      return actionButton('buildThis', `data-what="${k}"`, `<span class="k-${k}">${structGlyph(k)}</span>`, NAME[k], `${gain[k]}<br>${costText(buildCost(s, k, at))}`, c.ok ? '' : `${c.reason}<br>${costText(c)}`)
    }).join('')}</div>`
  }
  const survey = checkOrder(s, id, { k: 'survey' })
  const copy = checkOrder(s, id, { k: 'replicate' })
  const r = replicateInfo(s, p.at)
  const moves = destinations(s, id)
  const canMove = moves.some(d => d.check.ok)
  return `<div class="grid">
    ${actionButton('jump', '', uiGlyph('jump'), 'Jump', 'Travel a lane', canMove ? '' : moves[0]?.check.reason ?? 'No lane')}
    ${actionButton('build', '', structGlyph('foundry'), 'Build', 'Use a slot here', '')}
    ${actionButton('survey', '', uiGlyph('survey'), 'Survey', `<span class="d">+${T.surveyData + (s.breaks.includes('chartists') ? 3 : 0)} Data</span>`, survey.ok ? '' : survey.reason)}
    ${actionButton('replicate', '', uiGlyph('replicate'), 'Replicate', `${costText({ m: r.m, e: 0 })}<br>${plural(r.turns, 'turn')}`, copy.ok ? '' : copy.reason)}
    ${actionButton('hold', '', uiGlyph('hold'), 'Hold', s.breaks.includes('patientHands') ? '<span class="m">+2 Matter</span>' : 'Do nothing', '')}
  </div>`
}

function bar(s: State): string {
  const idle = idleProbes(s).length
  const label = idle ? (nudged ? 'End turn anyway' : `${plural(idle, 'probe')} idle`) : 'End turn'
  return `<button data-act="undo" data-key="undo" ${s.log.length ? '' : 'disabled'}>${uiGlyph('undo', 20)}Undo</button>
    <button class="primary${idle && !nudged ? ' waiting' : ''}" data-act="endTurn" data-key="endTurn">${label}</button>`
}

function toast(html: string, ms = 950): void {
  const t = $('#toast')
  t.innerHTML = html
  t.classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => t.classList.remove('on'), ms)
}

function summary(s: State): void {
  const r = s.report!
  const gain = `<span class="m">+${r.matter}</span> <span class="e">+${r.energy}</span> <span class="d">+${r.data}</span>`
  const bad = [
    r.lost.length ? `Lost ${r.lost.length > 2 ? plural(r.lost.length, 'system') : r.lost.map(i => s.systems[i].name).join(' and ')}` : '',
    r.probesLost ? `${plural(r.probesLost, 'probe')} lost` : '',
    r.dormant ? `${plural(r.dormant, 'probe')} dormant: no Energy` : '',
    r.salvaged ? `Salvaged ${r.salvaged} Matter` : '',
  ].filter(Boolean)
  // Gains flash by; anything that went wrong stays long enough to read. Neither blocks play.
  toast(gain + (bad.length ? `<br>${bad.join(' · ')}` : ''), bad.length ? 2600 : 950)
}

// ---- Overlays ------------------------------------------------------------------------------

const title = (text: string) => `<h2 id="dlg" tabindex="-1">${text}</h2>`
const closer = (label = 'Back') => `<button data-act="close" data-key="close">${label}</button>`

function card(id: BreakId, tag: string, attrs = ''): string {
  const b = breakDef(id)
  return `<${tag} class="card ${b.branch}" ${attrs}>${breakGlyph(id)}<span><b>${b.name}</b><small>${b.text}</small><i>${b.branch[0].toUpperCase() + b.branch.slice(1)}${b.major ? ' · build-defining' : ''}</i></span></${tag}>`
}

function sparkline(h: number[]): string {
  if (h.length < 2) return ''
  const w = 300, t = 80, max = Math.max(...h, 1)
  const pt = h.map((v, i) => `${((i / (h.length - 1)) * w).toFixed(1)},${(t - (v / max) * (t - 6)).toFixed(1)}`)
  return `<figure><svg viewBox="0 -4 ${w} ${t + 8}" role="img" aria-label="Total production rose from ${h[0]} to a peak of ${max} per turn"><path class="base" d="M0 ${t}H${w}"/><polyline points="${pt.join(' ')}"/></svg>
    <figcaption><span>Turn 2: ${h[0]}</span><span>Production per turn, peak ${max}</span><span>Turn ${h.length + 1}: ${h[h.length - 1]}</span></figcaption></figure>`
}

const SCREENS: Record<Exclude<Screen, null>, () => string> = {
  title() {
    const live = state && (state.phase === 'play' || state.phase === 'pick')
    const day = today(), best = profile.daily[day]
    return `<h1 id="dlg" tabindex="-1">OUTBOUND</h1>
      <p>You are one probe at the edge of a small cluster. The Hush is crossing it, silencing every system it reaches. Spread, copy yourself, and finish the Gate first.</p>
      <div class="stack">
      ${live ? `<button class="primary" data-act="resume" data-key="resume">Resume, turn ${state!.turn}</button>` : ''}
      <button class="${live || !profile.runs ? '' : 'primary'}" data-act="setup" data-key="setup">New run</button>
      <button class="${live || profile.runs ? '' : 'primary'}" data-act="tutorial" data-key="tutorial">${profile.runs ? 'Play the tutorial' : 'Start with the tutorial'}</button>
      <button data-act="daily" data-key="daily">Daily run<small>${best ? `Best today ${best}` : `Same map for everyone, Drift ${DAILY_DRIFT}`}</small></button>
      <div class="pair"><button data-act="guide" data-key="guide">Field guide</button>
      <button data-act="codex" data-key="codex">Codex ${profile.codex.length}/${BREAK_IDS.length}</button></div>
      <button data-act="sound" data-key="sound" role="switch" aria-checked="${profile.sound}">Sound: ${profile.sound ? 'on' : 'off'}</button></div>
      ${live ? `<p class="fine">Seed ${seedCode(state!.seed)} · ${state!.daily ? 'Daily' : `Drift ${state!.drift}`}</p>${state!.breaks.length ? `<h3>Breakthroughs this run</h3><div class="cards">${state!.breaks.map(id => card(id, 'div')).join('')}</div>` : ''}` : ''}`
  },
  setup() {
    return `${title('New run')}
      <h3>Drift level</h3><div class="drifts" role="group" aria-label="Drift level">${DRIFT_TEXT.map((_, i) => {
        const n = i + 1, locked = n > profile.unlocked
        return `<button data-act="drift" data-id="${n}" data-key="d${n}" aria-pressed="${n === drift}" ${locked ? 'disabled' : ''} aria-label="Drift ${n}${locked ? ', locked' : ''}">${n}</button>`
      }).join('')}</div>
      <ul class="mods">${DRIFT_TEXT.slice(0, drift).map((t, i) => (i || drift === 1 ? `<li>${t}</li>` : '')).join('')}</ul>
      <p class="fine">${profile.best[drift] ? `Your best at Drift ${drift}: ${profile.best[drift]}. ` : ''}${profile.unlocked < MAX_DRIFT ? `Win at Drift ${profile.unlocked} to unlock ${profile.unlocked + 1}.` : ''}</p>
      <label for="seed">Seed <small>optional, to replay a map</small></label>
      <input id="seed" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="24">
      <div class="stack"><button class="primary" data-act="launch" data-key="launch">Launch</button>${closer()}</div>`
  },
  codex() {
    return `${title('Codex')}<p>${profile.codex.length} of ${BREAK_IDS.length} breakthroughs found across all runs.</p>
      ${(['industry', 'motion', 'mind'] as const).map(b => `<h3 class="${b}">${b[0].toUpperCase() + b.slice(1)}</h3><div class="cards">${BREAK_IDS.filter(id => breakDef(id).branch === b).map(id =>
        profile.codex.includes(id) ? card(id, 'div') : `<div class="card locked"><span><b>Not yet found</b></span></div>`).join('')}</div>`).join('')}
      <div class="stack sticky">${closer()}</div>`
  },
  guide() {
    const r = rules(state?.drift ?? 1)
    const row = (k: BuildKind, text: string, c: { m: number; e: number }) => `<li><span class="k-${k}">${structGlyph(k)}</span><span><b>${NAME[k]}</b> ${text}<small>${costText(c)}</small></span></li>`
    return `${title('Field guide')}
      <h3>The aim</h3><p>Build all four Gate stages at one Anchor before the Hush reaches it. You lose if every Anchor falls or you have no probes left.</p>
      <h3>Each turn</h3><p>Every probe takes one action. Orders happen when you end the turn, then structures produce. Structures keep working after the probe leaves.</p>
      <h3>Structures</h3><ul class="guide">
      ${row('extractor', 'gives Matter each turn, equal to the system’s richness.', T.cost.extractor)}
      ${row('collector', `gives ${T.collector} Energy each turn, ${T.collector + 1} at a bright star.`, T.cost.collector)}
      ${row('array', `gives ${T.array} Data each turn.`, T.cost.array)}
      ${row('foundry', `makes replication here cost ${T.replicate.foundryM} Matter and take ${plural(T.replicate.foundryTurns, 'turn')}. One per system.`, T.cost.foundry)}
      ${row('bulwark', `holds the Hush at this system for ${r.bulwark} more turns, once.`, T.cost.bulwark)}</ul>
      <h3>The Gate</h3><ul class="mods">${T.gate.map((g, i) => `<li>Stage ${i + 1}: ${costText(g)}</li>`).join('')}</ul>
      <h3>Probes and Energy</h3><p>${r.freeProbes ? 'Each probe after the first' : 'Every probe'} costs ${T.upkeep} Energy a turn. If you run out, the newest probes go dormant and skip their action.</p>
      <h3>Breakthroughs</h3><p>Data is never spent. Each time it passes the next mark you pick one of three permanent upgrades.</p>
      <h3>The Hush</h3><p>It wakes on turn ${r.wake} and spreads down every lane at once. Longer lanes, marked with more dots, take it longer. From turn ${r.speedup} it moves faster. The T number under each system is the exact turn it falls.</p>
      <h3>Score</h3><p>100 for each Drift level, 10 for each turn left before the Hush would have reached the Gate, and 25 for each probe at the Gate when it opens.</p>
      <div class="stack sticky">${closer()}</div>`
  },
  pick() {
    return `${title('Breakthrough')}<p>Choose one. It lasts for the whole run.</p>
      <div class="cards">${state!.offer.map(id => card(id, 'button', `data-act="pick" data-id="${id}" data-key="${id}"`)).join('')}</div>`
  },
  end() {
    const s = state!, r = s.result!
    const why = { gate: 'The Gate is open. You are through.', anchors: 'Every Anchor has fallen silent. There is nowhere left to build the Gate.', probes: 'Your last probe is gone.' }[r.reason]
    return `${title(r.won ? 'Through the Gate' : 'Silence')}<p>${why}</p>
      ${r.won ? `<table><tbody><tr><td>Drift ${s.drift}</td><td>${100 * s.drift}</td></tr><tr><td>${plural(r.margin, 'turn')} to spare</td><td>${10 * r.margin}</td></tr><tr><td>${plural(r.evacuated, 'probe')} at the Gate</td><td>${25 * r.evacuated}</td></tr></tbody><tfoot><tr><td>Score${gained.best ? ', a new best' : ''}</td><td>${r.score}</td></tr></tfoot></table>` : `<p class="fine">You reached turn ${s.turn}.</p>`}
      ${gained.unlocked ? `<p class="good">Drift ${profile.unlocked} unlocked: ${DRIFT_TEXT[profile.unlocked - 1]}</p>` : ''}
      ${sparkline(s.history)}
      ${s.breaks.length ? `<h3>Breakthroughs</h3><div class="cards small">${s.breaks.map(id => card(id, 'div')).join('')}</div>` : ''}
      <p class="fine">Seed ${seedCode(s.seed)} · ${s.daily ? `Daily ${s.daily}` : `Drift ${s.drift}`}</p>
      <div class="stack"><button class="primary" data-act="again" data-key="again">New run</button>
      <button data-act="replay" data-key="replay">Replay this map</button><button data-act="title" data-key="title">Main menu</button></div>`
  },
  confirm: () => `${title('Leave this run?')}<p>${esc(confirmText)}</p>
    <div class="stack"><button class="primary" data-act="keep" data-key="keep">Keep playing this run</button><button class="danger" data-act="abandon" data-key="abandon">Abandon it</button></div>`,
}

// ---- Input ---------------------------------------------------------------------------------

const ACTS: Record<string, (el: HTMLElement) => void> = {
  fit: () => camera.fit(),
  menu: () => show('title'),
  resume: () => show(state?.phase === 'pick' ? 'pick' : null),
  setup: () => { drift = Math.min(drift, profile.unlocked); show('setup') },
  codex: () => show('codex'),
  guide: () => show('guide'),
  close: () => show('title'),
  title: () => { state = null; show('title') },
  again: () => show('setup'),
  sound: () => { profile.sound = !profile.sound; setSound(profile.sound); saveProfile(profile); play('build'); render() },
  drift: el => {
    drift = Number(el.dataset.id)
    const typed = $<HTMLInputElement>('#seed').value
    render()
    $<HTMLInputElement>('#seed').value = typed
  },
  launch: () => {
    const typed = $<HTMLInputElement>('#seed').value.trim()
    // The only randomness outside core: choosing which seed to hand it.
    const seed = typed ? parseSeed(typed) : crypto.getRandomValues(new Uint32Array(1))[0]
    guard('Your current run will be lost.', () => start(seed, drift))
  },
  tutorial: () => guard('The tutorial starts a new run, and your current one will be lost.', () => start(TUTORIAL_SEED, 1, null, true)),
  daily: () => guard('The daily starts a new run, and your current one will be lost.', () => start(hashText(`outbound-daily-${today()}`), DAILY_DRIFT, today())),
  replay: () => start(state!.seed, state!.drift, state!.daily),
  keep: () => { onConfirm = null; show(back) },
  abandon: () => { const go = onConfirm; onConfirm = null; go?.() },
  gotIt: () => { step = step === null || step + 1 >= STEPS.length ? null : step + 1; saveRun({ state: state!, tutorial: step }); render() },
  skip: () => { step = null; saveRun({ state: state!, tutorial: null }); render() },
  pick: el => dispatch({ type: 'pick', id: el.dataset.id as BreakId }),
  endTurn,
  undo: () => { mode = 'actions'; dispatch({ type: 'undo' }) },
  cancel: () => { if (probe !== null) dispatch({ type: 'cancel', probe }) },
  probe: el => { probe = Number(el.dataset.id); mode = 'actions'; site = null; render() },
  back: () => { mode = 'actions'; site = null; render() },
  jump: () => { mode = 'jump'; render() },
  build: () => { mode = 'build'; site = null; render() },
  site: el => { site = Number(el.dataset.id); render() },
  survey: () => give({ k: 'survey' }),
  replicate: () => give({ k: 'replicate' }),
  hold: () => give({ k: 'hold' }),
  jumpTo: el => give({ k: 'jump', to: Number(el.dataset.id) }),
  buildThis: el => give({ k: 'build', what: el.dataset.what as BuildKind, at: site ?? probeById(state!, probe!)!.at }),
}

app.addEventListener('click', e => {
  const el = (e.target as Element).closest<HTMLElement>('[data-act]')
  if (!el || el.getAttribute('aria-disabled') === 'true') return
  ACTS[el.dataset.act!]?.(el)
})
app.addEventListener('keydown', e => {
  const sys = (e.target as Element).closest<SVGElement>('[data-sys]')
  if (sys && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); tapSystem(Number(sys.dataset.sys)) }
  if (e.key === 'Enter' && (e.target as Element).id === 'seed') ACTS.launch(app)
  if (e.key === 'Escape') {
    if (screen === 'codex' || screen === 'guide' || screen === 'setup') show('title')
    else if (screen === 'confirm') ACTS.keep(app)
    else if (screen === 'title' && state) ACTS.resume(app)
    else if (!screen && mode !== 'actions') ACTS.back(app)
  }
})
new ResizeObserver(() => { if (state) camera.place() }).observe($('#field'))

// ---- Start ---------------------------------------------------------------------------------

const saved = loadRun()
if (saved) {
  state = saved.state
  step = saved.tutorial
  screen = state.phase === 'pick' ? 'pick' : null
  const p = idleProbes(state)[0] ?? state.probes[0]
  selected = p.at
  probe = p.id
  render()
  camera.home(p.at)
} else show('title')

if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('./sw.js')
