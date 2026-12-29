# OUTBOUND

A turn-based expansion game for one player. Spread through a star cluster, copy yourself, and finish a Gate before the Hush gets there. It runs in a browser, is laid out for a phone in portrait, and works offline.

Play it at https://mk24kirk.github.io/outbound/. Balance results are in `BALANCE.md`.

## Run

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on port 5173 |
| `npm test` | Unit tests for the rules |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve `dist/` on port 4173, with offline support on |
| `npm run phone` | Build, then serve on your Wi-Fi so a phone can open it at `http://<mac-name>.local:4173` (no offline support over plain http) |
| `npm run sim` | Balance report, 2,000 runs per cell |

## Simulate

```bash
npm run sim -- 4000 --all
```

`--all` covers all eight Drift levels, and `--brief` leaves out the breakthrough table. To try a number without editing code, pass its path in `src/core/config.ts`:

```bash
npm run sim -- 1000 --brief hush.slow=3 gate.3.m=110
```

## Host

Upload the contents of `dist/` to any static host. Paths are relative, so a subfolder works. Use HTTPS: browsers only allow offline support and installing on HTTPS or localhost. To install on a phone, open the page and choose Add to Home Screen.

## Layout

- `src/core/` holds the rules: no DOM, no timers, no `Math.random`. `apply(state, action)` returns a new state, and the seeded random generator lives in the state.
- `src/ui/` draws the state and turns taps into actions.
- `sim/` has the two bots and the balance report.
- `tests/` covers the rules.
- `vite.config.ts` also writes the manifest, icons and service worker at build time.

Saves, settings and unlocks are in the browser's localStorage, so clearing site data erases them.
