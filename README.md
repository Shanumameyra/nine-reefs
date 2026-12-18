# Nine Reefs — Duel of the Turning Tide

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Shanumameyra/nine-reefs/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Shanumameyra/nine-reefs/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

An original card duel against Mara, Keeper of the Turning Tide, built for the
[make.fun "Make the best card game" bounty](https://make.fun/bounty/best-card-game-20261218-0000).
It runs offline in a desktop browser from static files — no network requests,
no libraries, every sound synthesized with WebAudio.

![The duel table](screenshots/1-duel.jpg)

## How it plays

Two duelists fight over three reefs. Each round one leads and plays cards
face-up, the other answers with full sight, then every reef clashes: the
stronger side deals the power difference as damage. Bring Mara from ♥ 24 to
zero before she does the same to you.

- **Four suits, told apart by colour and shape:** ≈ Tide douses ▲ Ember,
  Ember burns ❀ Grove, Grove drinks Tide, and ☾ Moon eclipses the costly.
  Countering a suit grants **+2 power**, shown as a green badge on the card.
- **Every card fires a gift:** Ember scorches for 1, Tide draws, Grove heals 2,
  Moon grants energy.
- **Energy grows** from 3 to 7 across rounds, so cheap champions open the duel
  and 9-power legends close it. Each reef holds at most two champions per side.
- **Mara reads the table:** she flips reefs she is losing, counters your suits,
  saves her legends for rich rounds — and occasionally slips, if you watch.
- Title screen, help overlay, win and loss screens with duel statistics,
  two difficulties (Calm Seas / Storm Duel), synthesized sound with mute.

## Controls

- Mouse: click a card, then click a reef. **End Turn** hands over.
- Keyboard: `1`–`7` select a card, `Q` `W` `E` play it to a reef,
  `←` `→` + `Enter` also work, `Space` ends the turn, `H` help, `M` mute,
  `R` duel again on the end screen.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Node 22.18+ for `serve.ts` / `main.ts`; the game itself is plain static files
under `game/` and opens in desktop Chrome from any static server.

## Layout

- `game/index.html` — the table, title, help and end screens
- `game/src/cards.js` — suits, champions, decks, counter rules
- `game/src/engine.js` — duel rules with no DOM (rounds, reefs, resolution)
- `game/src/ai.js` — Mara's play scoring and threat readout
- `game/src/render.js` — cards, reefs, life bars, floating damage
- `game/src/audio.js` — synthesized WebAudio sounds
- `game/src/main.js` — input, turn flow, seeded screenshot scenes
- `main.ts` — hands the entry in (copies `game/` + `screenshots/`, writes the dossier)
- `vendor/makefun-game.ts` — the kit library, unchanged
- `screenshots/` — title, duel, victory and defeat, rendered by the game itself

## License

MIT — see [LICENSE](LICENSE).
