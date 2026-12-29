import type { BreakId } from './breakthroughs.ts'

export type StructKind = 'extractor' | 'collector' | 'array' | 'foundry' | 'bulwark'
export type BuildKind = StructKind | 'gate'

export interface Sys {
  id: number
  name: string
  /** Portrait coordinates: Home at the bottom, the Hush origin at the top. */
  x: number
  y: number
  rich: number
  slots: number
  bright: boolean
  relic: boolean
  anchor: boolean
  /** Richness, slots, star and relic are visible to the player. */
  known: boolean
  /** A probe has completed a Survey here. */
  surveyed: boolean
  structs: StructKind[]
  gate: number
  /** Turn the Hush took it, or null while it lives. */
  fellOn: number | null
}

export interface Lane { a: number; b: number; len: number }

export type OrderSpec =
  | { k: 'jump'; to: number }
  | { k: 'survey' }
  | { k: 'build'; what: BuildKind; at: number }
  | { k: 'replicate' }
  | { k: 'hold' }

/** An accepted order, with what was paid for it so it can be refunded. */
export type Order = OrderSpec & { m: number; e: number }

export interface Probe {
  id: number
  /** Current system, or the destination while in flight. */
  at: number
  from: number | null
  /** Turn it left and turn it arrives, while in flight. */
  left: number | null
  eta: number | null
  /** Turn at whose start the replication finishes. */
  repl: number | null
  dormant: boolean
  orders: Order[]
}

export interface TurnReport {
  matter: number
  energy: number
  data: number
  lost: number[]
  probesLost: number
  dormant: number
  salvaged: number
}

export interface Result {
  won: boolean
  reason: 'gate' | 'anchors' | 'probes'
  score: number
  margin: number
  evacuated: number
}

export interface State {
  v: 1
  seed: number
  drift: number
  daily: string | null
  rng: number
  turn: number
  phase: 'play' | 'pick' | 'won' | 'lost'
  matter: number
  energy: number
  data: number
  home: number
  origin: number
  systems: Sys[]
  lanes: Lane[]
  probes: Probe[]
  nextProbe: number
  /** Probe ids in the order their orders were given this turn. */
  log: number[]
  breaks: BreakId[]
  offer: BreakId[]
  pending: number
  thresholdsHit: number
  /** Gross production per turn: matter + energy + data. */
  history: number[]
  report: TurnReport | null
  result: Result | null
}

export type Action =
  | { type: 'order'; probe: number; order: OrderSpec }
  | { type: 'undo' }
  | { type: 'cancel'; probe: number }
  | { type: 'endTurn' }
  | { type: 'pick'; id: BreakId }
