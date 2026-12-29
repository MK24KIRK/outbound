import type { BreakId, BuildKind } from '../core/index.ts'

const svg = (body: string, size: number, cls = '') =>
  `<svg class="glyph ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

/** One silhouette per structure, used in the sheet and (scaled down) as slot pips on the map. */
const STRUCT: Record<BuildKind, string> = {
  extractor: '<path d="M12 21 5 10h14z"/><path d="M12 3v7"/>',
  collector: '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M18.4 5.6 17 7M7 17l-1.4 1.4"/>',
  array: '<path d="M4 9a11 11 0 0 1 16 0M7.5 12.5a6 6 0 0 1 9 0"/><path d="M12 16v5"/><circle cx="12" cy="16" r="1"/>',
  foundry: '<path d="M4 20V10l5 3v-3l5 3V5h5v15z"/>',
  bulwark: '<path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.500 7-4.500 7-9V6z"/>',
  gate: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="4"/><path d="M12 1.500v4M12 18.500v4M1.500 12h4M18.500 12h4"/>',
}
export const structGlyph = (k: BuildKind, size = 22) => svg(STRUCT[k], size)

const UI = {
  jump: '<path d="M4 12h14M13 6l6 6-6 6"/>',
  survey: '<circle cx="12" cy="12" r="3"/><path d="M2.500 12C5 7.500 8.300 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.800 6.500-9.500 6.500S5 16.500 2.500 12z"/>',
  replicate: '<path d="M8 4 3 13h10z"/><path d="m16 11-5 9h10z"/>',
  hold: '<path d="M8 6v12M16 6v12"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5 5 0 0 1 0 10h-4"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  probe: '<path d="M12 4 5 19l7-3.500 7 3.500z" fill="currentColor" stroke="none"/>',
  fit: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
}
export const uiGlyph = (k: keyof typeof UI, size = 22) => svg(UI[k], size)

const BREAK: Record<BreakId, string> = {
  deepBore: '<path d="M12 3v18M8 7l4 4 4-4M8 12l4 4 4-4"/>',
  stackedHulls: '<path d="M4 8l8-4 8 4-8 4zM4 12l8 4 8-4M4 16l8 4 8-4"/>',
  coldAssembly: '<path d="M12 3v18M4.200 7.500l15.600 9M19.800 7.500l-15.600 9"/>',
  salvage: '<path d="M5 9a8 8 0 0 1 14 0M19 4v5h-5M19 15a8 8 0 0 1-14 0M5 20v-5h5"/>',
  twinFurnace: '<path d="M7 20V9l3-5 3 5v11zM13 20v-8l2.500-4 2.500 4v8z"/>',
  keystone: '<path d="M8 4h8l3 16h-5l-2-9-2 9H5z"/>',
  sunLoom: '<circle cx="12" cy="12" r="3"/><path d="M4 4v16M20 4v16M4 8h5M15 8h5M4 16h5M15 16h5"/>',
  modular: '<rect x="4" y="4" width="7" height="7"/><rect x="13" y="4" width="7" height="7"/><rect x="4" y="13" width="7" height="7"/><path d="M16.500 13v7M13 16.500h7"/>',
  emberHarvest: '<path d="M12 21c-4 0-6-2.500-6-6 0-4 4-6 4-11 4 2 8 6 8 11 0 3.500-2 6-6 6z"/>',
  slipstream: '<path d="M3 8h11M3 12h17M3 16h11M17 9l3 3-3 3"/>',
  freeFall: '<path d="M12 3v13M7 11l5 5 5-5M5 21h14"/>',
  splitWake: '<path d="M12 21V11M12 11 5 4M12 11l7-7"/><circle cx="12" cy="11" r="2"/>',
  longSight: '<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="5.500"/><circle cx="12" cy="12" r="9"/>',
  lifeboat: '<path d="M4 13h16l-3 6H7zM12 13V4l5 6h-5"/>',
  shepherd: '<path d="M9 21V8a4 4 0 1 1 8 0c0 2-1.500 3-3 3"/>',
  massDriver: '<path d="M3 9h12M3 15h12M7 6v12M12 6v12M17 8l4 4-4 4"/>',
  coldTrail: '<path d="M3 17c4 0 4-10 9-10s4 6 9 6" stroke-dasharray="2.500 3.500"/>',
  chartists: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2zM9 4v14M15 6v14"/>',
  quietListening: '<path d="M7 9a5 5 0 1 1 10 0c0 4-4 4-4 8a3 3 0 0 1-5 2"/><path d="M10 9a2 2 0 1 1 4 0"/>',
  leanMinds: '<circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/><path d="M4 18h16"/>',
  forkedThought: '<path d="M12 21v-7M12 14 6 8V3M12 14l6-6V3"/>',
  deepBulwarks: '<path d="M12 3 5 6v6c0 4.500 3 7.500 7 9 4-1.500 7-4.500 7-9V6z"/><path d="M12 7.500 9 9v3c0 2 1.200 3.500 3 4.300 1.800-.8 3-2.300 3-4.300V9z"/>',
  echoMap: '<circle cx="6" cy="17" r="1.500"/><circle cx="12" cy="7" r="1.500"/><circle cx="18" cy="15" r="1.500"/><path d="M7 15.700 11.200 8.300M13 8.200l4 5.600M7.500 16.800l9-1.500"/>',
  secondDraft: '<rect x="4" y="7" width="10" height="13"/><path d="M8 7V4h12v13h-6"/>',
  chorus: '<path d="M4 15c2-6 4-6 5.300 0s3.300 6 5.300 0 3.400-6 5.400 0M4 8h16"/>',
  patientHands: '<path d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9"/>',
  resonance: '<path d="M12 5v14M8 8v8M16 8v8M4 10.500v3M20 10.500v3"/>',
}
export const breakGlyph = (id: BreakId, size = 34) => svg(BREAK[id], size)
