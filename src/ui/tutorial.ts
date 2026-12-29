import { hushTimes, type State } from '../core/index.ts'

/** A fixed map, chosen for a rich neighbour, a nearby Relic, two Anchors close to Home and room for mistakes. */
export const TUTORIAL_SEED = 124

export interface Step { title: string; text: string; done: (s: State) => boolean; /** Read, not done: waits for a tap. */ read?: boolean }

const structures = (s: State) => s.systems.reduce((n, y) => n + y.structs.length, 0)
const ordered = (s: State, k: string) => s.probes.some(p => p.orders.some(o => o.k === k))

export const STEPS: Step[] = [
  { title: 'Look around', text: 'You are one probe at Home. Tap Survey. It reveals this system and its neighbours, and earns Data.',
    done: s => s.systems[s.home].surveyed || ordered(s, 'survey') },
  { title: 'End the turn', text: 'Orders happen when you tap End turn. Until then you can undo them. End the turn now.',
    done: s => s.turn >= 2 },
  { title: 'Build income', text: 'Open Build and place an Extractor. It gives Matter every turn, even after your probe leaves. Then end the turn.',
    done: s => structures(s) >= 3 },
  { title: 'Copy yourself', text: 'Replicate makes a second probe for 12 Matter. Build or Hold until you can afford it. Extra probes each cost 1 Energy a turn, so add Collectors too.',
    done: s => s.probes.length >= 2 || s.probes.some(p => p.repl !== null) || ordered(s, 'replicate') },
  { title: 'Spread out', text: 'The numbered badge is the probe you are ordering. Tap a probe, then Jump, and pick a neighbour. More dots inside a system mean more Matter from each Extractor there.',
    done: s => s.probes.some(p => p.at !== s.home) },
  { title: 'Read the clock', text: 'The T number under each system is the exact turn the Hush takes it. It never lies. Everything there is lost on that turn, so leave before it.',
    done: () => false, read: true },
  { title: 'Finish the Gate', text: 'Get a probe to an Anchor (the hexagons) and build all four Gate stages before its T number. Later stages cost far more, so grow first. A Bulwark there buys time.',
    done: s => s.systems.some(y => y.gate > 0) || s.turn >= Math.max(...hushTimes(s).filter((_, i) => s.systems[i].anchor)) - 2 },
]
