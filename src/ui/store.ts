import type { BreakId, State } from '../core/index.ts'

/** Everything that outlives a run. */
export interface Profile {
  unlocked: number
  codex: BreakId[]
  best: Record<string, number>
  daily: Record<string, number>
  sound: boolean
  runs: number
  wins: number
}
export interface Save { state: State; tutorial: number | null }

const PROFILE = 'outbound.profile.v1'
const RUN = 'outbound.run.v1'
const fresh = (): Profile => ({ unlocked: 1, codex: [], best: {}, daily: {}, sound: false, runs: 0, wins: 0 })

function read<X>(key: string): X | null {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null') as X | null } catch { return null }
}
/** Private browsing can refuse storage; the game still plays, it just will not be remembered. */
function write(key: string, value: unknown): boolean {
  try { localStorage.setItem(key, JSON.stringify(value)); return true } catch { return false }
}

export const loadProfile = (): Profile => ({ ...fresh(), ...(read<Partial<Profile>>(PROFILE) ?? {}) })
export const saveProfile = (p: Profile) => write(PROFILE, p)
export function loadRun(): Save | null {
  const s = read<Save>(RUN)
  return s?.state?.v === 1 && Array.isArray(s.state.systems) ? s : null
}
export const saveRun = (s: Save) => write(RUN, s)
export function clearRun(): void { try { localStorage.removeItem(RUN) } catch { /* nothing stored */ } }
