import type { StructKind } from './types.ts'

/** Every tunable number in the game. BALANCE.md records why each differs from the brief. */
export const T = {
  start: { matter: 12, energy: 6, data: 0 },
  cost: {
    extractor: { m: 6, e: 0 },
    collector: { m: 6, e: 0 },
    array: { m: 8, e: 0 },
    foundry: { m: 14, e: 0 },
    bulwark: { m: 10, e: 4 },
  } as Record<StructKind, { m: number; e: number }>,
  gate: [
    { m: 45, e: 25 },
    { m: 65, e: 45 },
    { m: 90, e: 65 },
    { m: 130, e: 100 },
  ],
  replicate: { m: 12, turns: 2, foundryM: 8, foundryTurns: 1 },
  collector: 2,
  array: 2,
  surveyData: 3,
  upkeep: 1,
  thresholds: [10, 25, 45, 70, 100],
  thresholdStep: 35,
  /** `fast` must be `slow - 1`: a bigger step would let a later fall spread sooner, so Bulwarks could backfire. */
  hush: { wake: 14, wakeD2: 11, wakeD8: 6, slow: 4, fast: 3, speedup: 28, speedupD6: 17 },
  bulwark: { delay: 3, deep: 5, delayD8: 2 },
  rich3: 0.25,
  rich2: 0.4,
  relic: 1 / 6,
  bright: 0.35,
}

export const MAX_DRIFT = 8
export const DAILY_DRIFT = 3

export interface Rules {
  wake: number
  speedup: number
  bulwark: number
  freeProbes: number
  thresholdScale: number
  rich3: number
  fewerAnchors: boolean
}

export function rules(drift: number): Rules {
  return {
    wake: drift >= 8 ? T.hush.wakeD8 : drift >= 2 ? T.hush.wakeD2 : T.hush.wake,
    speedup: drift >= 6 ? T.hush.speedupD6 : T.hush.speedup,
    bulwark: drift >= 8 ? T.bulwark.delayD8 : T.bulwark.delay,
    freeProbes: drift >= 4 ? 0 : 1,
    thresholdScale: drift >= 7 ? 1.25 : 1,
    rich3: drift >= 5 ? T.rich3 / 2 : T.rich3,
    fewerAnchors: drift >= 3,
  }
}

export const DRIFT_TEXT = [
  'Baseline.',
  'The Hush wakes sooner.',
  'One fewer Anchor.',
  'Every probe costs upkeep, even the first.',
  'Rich systems are half as common.',
  'The Hush speeds up sooner.',
  'Breakthroughs need 25% more Data.',
  'Bulwarks hold for less time, and the Hush wakes sooner still.',
]
