# Aurora Rescue — Alpine Night Flight

[![make.fun competition](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/icandoitone/makefun-best-flight-game-20261220-1200-01/rank.svg)](https://make.fun/c/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/icandoitone/makefun-best-flight-game-20261220-1200-01/reward.svg)](https://make.fun/c/best-flight-game-20261220-1200)

Entered in [Make the best flight game](https://make.fun/c/best-flight-game-20261220-1200) on [make.fun](https://make.fun).

You fly the night shift in a rescue helicopter over a snowy fjord valley
under green and purple aurora ribbons. Five climbers are stranded on the
slopes, each with a blinking beacon. Hover low and steady to winch them
up — two at a time — and ferry them back to the glowing hospital helipad
before dawn breaks and the tank runs dry, in gusting mountain wind.

## How to play

- **W / S** (or Shift / Ctrl) — collective: climb and descend
- **↑ / ↓** — pitch forward and back
- **← / →** — roll left and right
- **A / D** — yaw with the tail rotor
- **Mouse drag** — steer · **P** pause · **M** mute · **R** restart
- Touch buttons appear on coarse-pointer devices.

Hold a steady hover 13–46 m above a climber, slower than 7.5 m/s, and
the winch does the rest. Land gently (or hover low) on the helipad to
drop survivors off and refuel. Smooth hovers, fast rescues and gentle
touchdowns score; hard arrivals bend the hull. Deliver all five before
the dawn timer for a rescue grade from S to D.

## Features

- Chase view over a seeded 3D valley: snow peaks, pine forests, a frozen
  fjord with aurora reflections, a lit village and a hospital helipad
- Lit instruments: compass tape, speed and altitude tapes, artificial
  horizon, round gauges, fuel and collective bars, live minimap
- Wind gusts, ground effect, rotor-wash snow, searchlight, winch cable
- Fully synthesised WebAudio: rotor chop following the collective,
  winch whir, chimes, warnings and a success fanfare — no audio files
- Plain canvas JavaScript, no libraries, no network requests; the whole
  game is static files under `game/`

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Staged screenshot scenes live at `?shot=1` … `?shot=4`.
`node main.ts` hands the entry in: it copies `game/` and `screenshots/`
to the output directory and writes `dossier.json`.

MIT licensed — see `LICENSE`.
