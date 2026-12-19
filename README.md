# MONSUN POST — Archipelago Mail Pilot

[![Bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![Rank](https://make.fun/badge/best-flight-game-20261219-1200/rlnathya/best-flight-game-20261219-1200-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![Reward](https://make.fun/badge/best-flight-game-20261219-1200/rlnathya/best-flight-game-20261219-1200-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

**14 sorties, 42 stages, 3 storm fronts, 4 aircraft, 20 refits, 24 feats,
7 airfields** — fly the mail across Indonesia's Banda Sea before the
monsoon closes in. You are the archipelago post pilot: nutmeg contracts out
of Banda Neira, medevac blood packs to Sorong, airdrops to atolls with no
strip, night mail into Makassar, and a final charter as every front
converges at once.

The signature decision is the **Jendela Monsun** (Monsoon Window): a storm
front sweeps the sea and your destination airfield closes when the timer
runs out. **Push through** the front and land after closing for double pay
and a feat — or **divert** to any open strip and keep half. Every sortie is
that call, made with a fuel planner, a crosswind, six-part aircraft damage
(engine / wing / prop / gear / flap / hull) and a graded touchdown.

## Play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). No network, no build step — Three.js is vendored under
`game/vendor/`, all art is procedural, all sound is synthesised.

- **W/S** throttle · **mouse (hold) / arrow keys** fly · **A/D** rudder
- **SPACE** airdrop · **G** gear · **F** flaps · **B** brake
- **C** cockpit instruments · **P** pause · **M** mute · **ESC** board

Career progress (credits, aircraft, refits, feats, season log) saves in the
browser. Screenshot poses: `?shot=cover`, `?shot=cockpit`, `?shot=hangar`,
`?shot=board`.

## Layout

- `game/` — the static game (`src/data.js` content tables, `src/world.js`
  the 3D Banda Sea, `src/ui.js` screens/HUD/cockpit, `src/main.js` logic)
- `screenshots/` — real renders of the game
- `main.ts` — hand-in: copies `game/` + `screenshots/` to `/output` and
  writes `dossier.json` via `vendor/makefun-game.ts`
