export type Branch = 'industry' | 'motion' | 'mind'

interface Def { name: string; branch: Branch; text: string; major?: boolean }

/** `major` marks build-defining picks: they change what a good turn looks like. */
export const BREAKS = {
  deepBore: { name: 'Deep Bore', branch: 'industry', text: 'Extractors yield +1 Matter.' },
  stackedHulls: { name: 'Stacked Hulls', branch: 'industry', text: 'Every system gains one slot.' },
  coldAssembly: { name: 'Cold Assembly', branch: 'industry', text: 'Replication costs half.', major: true },
  salvage: { name: 'Salvage Doctrine', branch: 'industry', text: 'When a system falls, recover half the Matter of its structures.' },
  twinFurnace: { name: 'Twin Furnace', branch: 'industry', text: 'Foundries also work as an Extractor.' },
  keystone: { name: 'Keystone Lattice', branch: 'industry', text: 'Gate stages cost 25% less Matter.' },
  sunLoom: { name: 'Sun Loom', branch: 'industry', text: 'Collectors yield +1 Energy.' },
  modular: { name: 'Modular Frames', branch: 'industry', text: 'Structures cost 2 less Matter.' },
  emberHarvest: { name: 'Ember Harvest', branch: 'industry', text: 'Extractors within 2 lanes of the Hush yield double.', major: true },

  slipstream: { name: 'Slipstream', branch: 'motion', text: 'Lanes count as 1 shorter for your jumps (minimum 1).' },
  freeFall: { name: 'Free Fall', branch: 'motion', text: 'Jumps cost no Energy.' },
  splitWake: { name: 'Split Wake', branch: 'motion', text: 'A probe Surveys for free whenever it finishes a jump.', major: true },
  longSight: { name: 'Long Sight', branch: 'motion', text: 'Surveys reveal systems two lanes away.' },
  lifeboat: { name: 'Lifeboat Protocol', branch: 'motion', text: 'Probes caught in a falling system escape to a safe neighbour.' },
  shepherd: { name: 'Shepherd', branch: 'motion', text: 'Probes can Build at a neighbouring system without travelling.', major: true },
  massDriver: { name: 'Mass Driver', branch: 'motion', text: 'Jumps that start at a Foundry take one turn, whatever the lane.', major: true },
  coldTrail: { name: 'Cold Trail', branch: 'motion', text: 'Probes in flight cost no upkeep.' },
  chartists: { name: 'Chartists', branch: 'motion', text: 'The first Survey of a system gives 3 more Data.' },

  quietListening: { name: 'Quiet Listening', branch: 'mind', text: 'Arrays yield +1 Data, or +2 within 2 lanes of the Hush.' },
  leanMinds: { name: 'Lean Minds', branch: 'mind', text: 'Your first three probes cost no upkeep.' },
  forkedThought: { name: 'Forked Thought', branch: 'mind', text: 'One probe each turn may take two actions.', major: true },
  deepBulwarks: { name: 'Deep Bulwarks', branch: 'mind', text: 'Bulwarks hold the Hush for 2 more turns.' },
  echoMap: { name: 'Echo Map', branch: 'mind', text: 'The whole cluster is revealed.' },
  secondDraft: { name: 'Second Draft', branch: 'mind', text: 'Every later breakthrough offers four choices.' },
  chorus: { name: 'Chorus', branch: 'mind', text: 'Every two probes yield 1 Data per turn.', major: true },
  patientHands: { name: 'Patient Hands', branch: 'mind', text: 'A probe that Holds yields 2 Matter.', major: true },
  resonance: { name: 'Resonance', branch: 'mind', text: 'This and every later breakthrough gives 8 Matter and 4 Energy.', major: true },
} as const satisfies Record<string, Def>

export type BreakId = keyof typeof BREAKS
export const BREAK_IDS = Object.keys(BREAKS) as BreakId[]
export const breakDef = (id: BreakId): Def => BREAKS[id]
