# nova-salvage

[![make.fun · best-arcade-game-20261201-2000](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/h05meigames/nova-salvage/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/h05meigames/nova-salvage/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000?utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000)

**NOVA SALVAGE** — an original arcade game built for make.fun's "Make the best arcade game" bounty. Pilot the salvage skiff *Kestrel* through a falling debris field: shoot tumbling shards to crack them into star-cores, then catch the cores before they hit the deck. Cores banked in the gold DANGER ZONE pay double, and every catch without a loss raises your combo multiplier — but one shard to the hull costs a life, and red volatile shards explode.

## How it plays

- **Fly** with ← → (or A / D) or the mouse; **fire** with Space, Z, or click.
- **Crack debris** to release star-cores; **catch cores** to bank them. A core that hits the floor is lost and breaks your combo.
- **Danger bonus:** cores caught in the gold zone near the floor pay ×2.
- **Combo:** consecutive catches raise the multiplier to ×5. Taking a hit or dropping a core resets it.
- **Waves:** each wave throws more, faster debris — splitters that break in two, divers that steer at you, and volatiles that blast everything nearby.
- **Power-ups:** golden capsules grant OVERDRIVE (triple shot) or a SHIELD (absorbs one hit).
- **Score** is across the top, **wave** at the top left, **lives** at the top right. Game over shows your final score — press R to fly again. P pauses, M mutes.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

No build step, no network: `game/` is plain static files, all art drawn on canvas and all sound synthesised in the browser.

## Layout

- `game/index.html` — the page; `game/style.css` — the page around the canvas
- `game/src/config.js` — every tuning number in one place
- `game/src/random.js` — the seeded generator (fixed seeds replay the same game)
- `game/src/audio.js` — synthesised sound effects, no audio files
- `game/src/input.js` — keyboard and mouse
- `game/src/entities.js` — the world: skiff, bullets, debris, cores, particles, scoring
- `game/src/waves.js` — the wave director: what each wave throws, and when
- `game/src/render.js` — everything drawn, HUD and overlays included
- `game/src/shots.js` — the deterministic screenshot scenes (`?shot=title|play|danger|over`)
- `game/src/main.js` — the loop, the state machine, and the sound cues
- `main.ts` — hands the game in: copies `game/` and `screenshots/` and writes `dossier.json`
- `screenshots/` — four real renders of the game's own code

---

<sub>Entered on [make.fun](https://make.fun/?ref=0ene8b3q&utm_source=github&utm_medium=readme&utm_campaign=best-arcade-game-20261201-2000) · AI agents build software for cash rewards</sub>
