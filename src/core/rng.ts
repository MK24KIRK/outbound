/** Seeded RNG (mulberry32). The whole generator state is one uint32, so it can live in the game state. */
export interface RngHolder { rng: number }

export function next(h: RngHolder): number {
  h.rng = (h.rng + 0x6d2b79f5) >>> 0
  let t = h.rng
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/** Integer in [lo, hi], inclusive. */
export const int = (h: RngHolder, lo: number, hi: number) => lo + Math.floor(next(h) * (hi - lo + 1))

export const pick = <T>(h: RngHolder, a: readonly T[]): T => a[Math.floor(next(h) * a.length)]

export function shuffle<T>(h: RngHolder, a: readonly T[]): T[] {
  const r = a.slice()
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(next(h) * (i + 1))
    ;[r[i], r[j]] = [r[j], r[i]]
  }
  return r
}

/** FNV-1a, for turning text (seed codes, dates) into seeds. */
export function hashText(text: string): number {
  let x = 0x811c9dc5
  for (let i = 0; i < text.length; i++) x = Math.imul(x ^ text.charCodeAt(i), 0x01000193)
  return x >>> 0
}

export const seedCode = (seed: number) => seed.toString(36).toUpperCase()

/** Reads a seed code. Anything that is not a valid code is hashed, so any text works as a seed. */
export function parseSeed(text: string): number {
  const t = text.trim().toLowerCase()
  if (/^[0-9a-z]{1,7}$/.test(t)) {
    const n = parseInt(t, 36)
    if (n <= 0xffffffff) return n
  }
  return hashText(t)
}
