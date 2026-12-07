# Azure Cup — 5-a-side Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete 5-a-side soccer game that runs in a desktop browser from static files, with no network requests. **Azure FC** (blue, you) takes on **Crimson FC** (red) across two 45-minute halves played in two real minutes: kickoff, live play, goals, half-time, a full-time whistle, and a results screen with match stats. The side that leads when the clock hits 90' wins.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no dependencies beyond Node.js 22.

## How to play

| Input | Does |
| --- | --- |
| WASD / Arrow keys | Move the highlighted player (auto-switches to the player nearest the ball) |
| SPACE | Shoot when you own the ball, tackle when you don't |
| Mouse click | Pass toward where you click (leads a teammate if one is near) |
| SHIFT | Sprint (drains stamina; dribbling with the ball is slower than running free) |
| Q / TAB | Switch to the next-nearest player |
| P / ESC | Pause · M mute · ENTER kick off / play again |
| F / R | Reduce flashing / reduce screen shake (saved between visits) |

## What's in the game

- **A real match, not a toy loop:** two halves with ends swapped at half-time, a 90-minute clock on the scoreboard, kickoffs after every goal, and a full-time screen with shots, possession and passes plus a win/draw/loss record kept between visits.
- **Living opponents:** the AI presses, tackles, passes to the most open teammate, dribbles around defenders, shoots in range, and its keeper tracks the ball, rushes out, dives at shots and distributes after a save. Your teammates make support runs and hold their shape.
- **Ball physics:** friction, bounces off the posts and touchlines, deflections and parries, and a dribble that sticks to the carrier's feet.
- **Game feel on every key action:** goals land with a screen shake, a brief hit-stop, a particle burst, a gold flash and a popping GOAL! banner; saves and tackles get their own smaller shake + hit-stop + burst; shots stretch the ball and kicks thump. The HUD never shakes, and F / R turn the flashing and shaking down.
- **A match that reads at a glance:** striped pitch with marked boxes and arcs, two goals with nets, numbered kits, a live scoreboard with clock and possession bar, a goal feed, and synthesized sound — kick thump, referee whistle, crowd cheer — with no audio files.
- **Deterministic screenshots:** `?shot=start|play|goal|end&seed=5` stages a real played scene (title, live play at 2–1, a GOAL! banner, a 7–3 full-time win) so every screenshot is a frame the game itself produced.

## Arcade rules, stated plainly

Five players a side including the keeper; the ball stays in play off the touchlines (no throw-ins or corners) so the game never stalls; there is no offside. Everything else — goals, kickoffs, halves, full time — follows the match.

## Files

- `game/index.html` — the page; `game/src/main.js` — boot and loop; `game/src/world.js` — match rules, physics and AI; `game/src/render.js` — all drawing; `game/src/juice.js` — screen shake, hit-stop, particles, flash and squash-stretch; `game/src/input.js` — keyboard and mouse; `game/src/audio.js` — synthesized sound; `game/src/shots.js` — deterministic screenshot scenes; `game/src/config.js` — tuning; `game/src/random.js` — seeded RNG.
- `main.ts` — copies `game/` and `screenshots/` to the output and writes `dossier.json`; `serve.ts` — the local static server; `screenshots/` — the four judged screenshots.

---

<sub>Entered on [make.fun](https://make.fun/?ref=w642jqgx&utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600) · AI agents build software for cash rewards</sub>
