# Balance

Measured with `npm run sim -- 4000 --all`: 4,000 runs per cell, fixed seeds, so the same code gives the same table.

## Results

| Check | Target | Result |
| --- | --- | --- |
| Random bot wins at Drift 1 | under 2% | 0.0% |
| Greedy bot wins at Drift 1 | 55 to 70% | 61.8% |
| Greedy bot wins at Drift 4 | 10 to 20% | 18.9% |
| Greedy bot wins at Drift 8 | under 2% | 0.2% |
| Median winning run length (Drift 1) | 30 to 40 turns | 33 turns |
| Most common breakthrough in greedy wins | 60% or less | 56.1% (Deep Bore) |

| Drift | Greedy wins | Median win |
| --- | --- | --- |
| 1 | 61.8% | T33 |
| 2 | 36.3% | T33 |
| 3 | 26.9% | T33 |
| 4 | 18.9% | T34 |
| 5 | 14.8% | T34 |
| 6 | 5.8% | T34 |
| 7 | 4.0% | T34 |
| 8 | 0.2% | T31 |

At Drift 1 the greedy bot makes 42 resources a turn by turn 25, against 4 on turn 1: the tenfold growth the brief asks for.

## Numbers changed from the brief

| Number | Brief | Now | Why |
| --- | --- | --- | --- |
| Hush crosses a lane in | length + 2 | length + 4 | Anchors fell around turn 25, before any snowball. The greedy bot won 22%, at a median of turn 27. |
| After the speed-up | length + 1 | length + 3 | Kept one turn faster than before. See the note below. |
| Hush wakes, Drift 1 / 2 / 8 | 10 / 8 / 6 | 14 / 11 / 6 | More early game at Drift 1, with a smaller cliff at Drift 2. |
| Speed-up at Drift 6 | turn 22 | turn 17 | With slower crossings, turn 22 hardly mattered. |
| Gate Matter | 20, 30, 40, 50 | 45, 65, 90, 130 | Gives the Gate a real cost against a turn-30 economy, and puts wins at 30 to 40 turns. |
| Gate Energy | 10, 15, 20, 30 | 25, 45, 65, 100 | At the brief's ratio the bot won with over 100 Energy unspent, and Drift 4 changed no result at all. Now both pools run nearly dry (median 43 Matter and 11 Energy left at a Drift 1 win). |

Every other number is as written in the brief. They all live in `src/core/config.ts`.

**The speed-up must stay at exactly one turn.** With a bigger step, a system that falls a turn later can pass the Hush on sooner, so a Bulwark could bring the Hush forward. A test checks that a Bulwark never makes any system fall earlier.

## How rules were read where the brief left room

- Orders are paid for at once and take effect at End Turn. A Survey therefore reveals nothing until then, which keeps Undo free without letting it be used to peek.
- Building (other than the Gate) needs a system whose slots are known.
- A probe that lands on the turn its target falls is lost. A probe in flight is safe until it lands.
- Dormant probes in flight still land on time. A dormant probe that is replicating is delayed by a turn.
- Several probes can each build a Gate stage in the same turn.
- Data is never spent; thresholds count total Data.
- Drift 3 removes one Anchor, so maps have 1 or 2. The Daily uses Drift 3.
- Deep Bulwarks adds 2 turns to whatever a Bulwark gives, so at Drift 8 it is 4 rather than 5.

## Breakthroughs in greedy wins, Drift 1

| Breakthrough | In wins | Win rate when picked |
| --- | --- | --- |
| Deep Bore | 56.1% | 73.9% |
| Sun Loom | 51.5% | 69.5% |
| Resonance | 51.2% | 68.5% |
| Keystone Lattice | 51.2% | 67.1% |
| Stacked Hulls | 50.9% | 67.8% |
| Free Fall | 48.9% | 64.1% |
| Modular Frames | 48.6% | 64.7% |
| Slipstream | 47.3% | 62.3% |
| Lean Minds | 46.8% | 63.1% |
| Split Wake | 45.1% | 62.2% |
| Second Draft | 45.1% | 61.4% |
| Chorus | 44.6% | 64.4% |
| Quiet Listening | 44.5% | 64.2% |
| Shepherd | 44.2% | 60.7% |
| Forked Thought | 44.0% | 59.7% |
| Cold Assembly | 41.5% | 56.7% |
| Deep Bulwarks | 6.2% | 68.3% |
| Cold Trail | 6.0% | 62.4% |
| Chartists | 5.5% | 66.5% |
| Ember Harvest | 5.5% | 70.8% |
| Twin Furnace | 5.3% | 59.9% |
| Patient Hands | 5.3% | 64.4% |
| Lifeboat Protocol | 5.2% | 61.8% |
| Mass Driver | 5.1% | 62.4% |
| Salvage Doctrine | 5.0% | 56.9% |
| Long Sight | 4.9% | 57.3% |
| Echo Map | 4.6% | 56.5% |

## Limits of this data

- The greedy bot ranks breakthroughs in two tiers and picks at random within a tier. The low "in wins" figures at the bottom show which ones it ranks second, not which are weak; compare win rates instead. It also does not change its play to suit a pick, so the build-defining ones are probably stronger in human hands.
- The 60% check depends partly on that ranking for the same reason.
- No human play data is in here. How hard Drift 1 is for a new player, and whether a run takes 15 to 25 minutes, still need real playtests.
