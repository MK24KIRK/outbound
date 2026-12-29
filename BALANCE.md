# Balance

Measured with `npm run sim -- 2000 --all`: 2,000 runs per cell, fixed seeds, so the same code gives the same table.

## Results

| Check | Target | Result |
| --- | --- | --- |
| Random bot wins at Drift 1 | under 2% | 0.0% |
| Greedy bot wins at Drift 1 | 55 to 70% | 62.2% |
| Greedy bot wins at Drift 4 | 10 to 20% | 18.3% |
| Greedy bot wins at Drift 8 | under 2% | 0.1% |
| Median winning run length (Drift 1) | 30 to 40 turns | 33 turns |
| Most common breakthrough in greedy wins | 60% or less | 57.9% (Deep Bore) |

| Drift | Greedy wins | Median win |
| --- | --- | --- |
| 1 | 62.2% | T33 |
| 2 | 29.5% | T32 |
| 3 | 28.4% | T32 |
| 4 | 18.3% | T33 |
| 5 | 14.9% | T33 |
| 6 | 5.1% | T32 |
| 7 | 3.8% | T32 |
| 8 | 0.1% | T29 |

At Drift 1 the greedy bot makes 37 resources a turn by turn 25, against 4 on turn 1: about ninefold, a little short of the tenfold growth the brief asks for.

## A rule changed from the brief: where Anchors and rich systems sit

The brief puts Anchors in the middle third of the map and spreads richness evenly. With that layout the Hush almost never reached anything the player had built: the run was decided when it got to the Anchor, and the player's systems all lay on the Home side of it. In 1,000 greedy runs at Drift 1, 78% of wins lost no system with a structure on it. Faster Hush numbers did not help, because they only ended the run sooner. Bulwarks, Salvage Doctrine, Lifeboat Protocol and Ember Harvest had little to do.

Two changes to the map generator fix this:

- **Anchors sit 14% to 40% of the way from Home to the Hush origin** (`anchorLo`, `anchorHi`). Growing now means building past the Anchor, where the Hush arrives first. On a map seven lanes deep an Anchor can be next to Home.
- **Richness leans to the Hush side** (`richTilt`, 0.8). Systems next to Home are rarely rich and systems near the origin often are, so the best ground is the ground that falls first. Home's neighbours still always include a richness-2 system.

With these, the Hush takes at least one built-on system in 52% of greedy wins, 1.0 on average. The two-route guarantee to each Anchor is unchanged.

One thing got worse: the greedy bot now Holds for 45% of its orders in a win, up from 32%, because its Gate crew reaches the nearby Anchor early and waits there. Part of that is the bot's fixed rules, but a player will see some of it too.

## Numbers changed from the brief

| Number | Brief | Now | Why |
| --- | --- | --- | --- |
| Hush crosses a lane in | length + 2 | length + 3 | With Anchors near Home the Hush has further to go, so it can move faster than the earlier length + 4 and still leave time for a snowball. |
| After the speed-up | length + 1 | length + 2 | Kept one turn faster than before. See the note below. |
| Hush wakes, Drift 1 / 2 / 8 | 10 / 8 / 6 | 14 / 10 / 6 | More early game at Drift 1. At 11 for Drift 2 the bot won 24.3% at Drift 4, over the target. |
| Speed-up at Drift 6 | turn 22 | turn 17 | With slower crossings, turn 22 hardly mattered. |
| Gate Matter | 20, 30, 40, 50 | 36, 52, 72, 104 | Gives the Gate a real cost against a turn-30 economy, and puts wins at 30 to 40 turns. |
| Gate Energy | 10, 15, 20, 30 | 20, 36, 52, 80 | At the brief's ratio the bot won with over 100 Energy unspent. Now both pools run nearly dry (median 25 Matter and 9 Energy left at a Drift 1 win). |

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
| Deep Bore | 57.9% | 78.8% |
| Resonance | 48.4% | 69.4% |
| Keystone Lattice | 47.7% | 66.2% |
| Sun Loom | 47.5% | 67.8% |
| Modular Frames | 46.4% | 63.0% |
| Free Fall | 45.0% | 63.9% |
| Stacked Hulls | 44.9% | 65.5% |
| Lean Minds | 44.9% | 62.0% |
| Quiet Listening | 42.6% | 64.3% |
| Chorus | 41.7% | 63.4% |
| Second Draft | 41.5% | 59.9% |
| Slipstream | 40.7% | 60.3% |
| Split Wake | 40.5% | 59.3% |
| Shepherd | 40.5% | 60.6% |
| Forked Thought | 38.4% | 58.0% |
| Cold Assembly | 36.7% | 55.2% |
| Ember Harvest | 5.5% | 75.6% |
| Long Sight | 5.4% | 60.4% |
| Patient Hands | 5.1% | 70.3% |
| Cold Trail | 5.0% | 59.0% |
| Deep Bulwarks | 4.6% | 59.4% |
| Echo Map | 4.6% | 64.0% |
| Salvage Doctrine | 4.4% | 66.3% |
| Twin Furnace | 4.0% | 51.5% |
| Lifeboat Protocol | 3.9% | 59.8% |
| Chartists | 3.9% | 58.3% |
| Mass Driver | 3.7% | 50.5% |

## Limits of this data

- The greedy bot ranks breakthroughs in two tiers and picks at random within a tier. The low "in wins" figures at the bottom show which ones it ranks second, not which are weak; compare win rates instead. It also does not change its play to suit a pick, so the build-defining ones are probably stronger in human hands.
- The 60% check depends partly on that ranking for the same reason.
- The map still decides a lot: the greedy bot wins 37% on the third of maps whose last Anchor falls earliest and 80% on the third where it falls latest.
- The bot does not choose which systems to defend or give up, so whether losing them makes for good decisions is untested.
- No human play data is in here. How hard Drift 1 is for a new player, and whether a run takes 15 to 25 minutes, still need real playtests.
