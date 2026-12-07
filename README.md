# Little Games Park (小游戏乐园)

A small collection of browser games for kids, built to train thinking skills while
staying playful. Every game is a **single self-contained HTML file** — no build step,
no npm install, no CDN, no external images, fonts, or audio files. Copy a folder to a
USB stick or send it in a chat, then double-click `index.html` to play offline.

The UI text is Chinese (aimed at Chinese-speaking primary-school children), but nothing
in the code depends on a backend or on network access.

## Layout

```
games/
├── index.html          Launcher / game picker — the entry point
├── gobang/             Gomoku (五子棋) vs. the computer
├── sudoku/             Sudoku for 2nd graders (数独)
└── keyboardHero/       Touch-typing level campaign (键盘盲打)
```

Open `games/index.html` and click any card to enter that game. Inside each game, the
top bar has a **🕹️ Game Park** button that ends the current round and returns here.

## The games

### Gomoku — `gobang/`
Five-in-a-row against a computer opponent, sized for children.

- Three difficulties that change both board size and opponent strength:
  🐣 **Newbie** 11×11, 🐯 **Practice** 13×13, 🦁 **Challenge** 15×15.
- The low difficulty is deliberately beatable: the AI "zones out" often, misses
  blocks, and adds noise to its evaluation, so a young player wins frequently and
  stays motivated.
- Hints, limited per-game undo, and unlockable piece faces earned from cumulative wins.

### Sudoku — `sudoku/`
Logic puzzles for a 2nd-grade maths level, with a **detective** theme.

- Three difficulties: 🐢 **4×4** (digits 1–4), 🦊 **6×6** (1–6), 🦉 **9×9** (1–9).
- Puzzles are generated with a guaranteed unique solution, and tuned so that each one
  can be finished using only the two techniques taught in class — *naked single* and
  *hidden single*. A child never hits a wall that requires advanced strategies.
- **Two-tier help, designed against over-reliance:**
  - *🔍 Give me a clue (teaches the method)* explains the technique and highlights the
    cell, but does **not** fill the number in — the child still has to work it out.
  - *✨ Fill one number for me* does the work, but costs progressively more
    "independence energy" and is **disabled** once that energy runs out.
  - Asking for help three times in a row triggers a gentle nudge to try reasoning
    on its own first.
- Finishing with no assisted placements awards an **🎖️ Independence Detective Medal**,
  so thinking for yourself is worth more than completing the grid.

### Keyboard Hero — `keyboardHero/`
A touch-typing campaign that teaches correct finger placement.

- A world/level map (6 worlds, 18 levels) plus a finger-technique lesson mode and a
  free-practice dojo; three speed difficulties (🐢 low / ⚡ mid / 🔥 high).
- Each finger has its own colour, so children follow the colour instead of hunting keys.
- Tracks problem keys and offers a drill list for them; a blind-typing mode hides the
  letters on the on-screen keyboard.

## Adding a game

1. Create a subdirectory, e.g. `games/mygame/index.html`.
2. Append one entry to the `GAMES` array at the bottom of `games/index.html`
   (`name`, `sub`, `icon`, `href`, `accent`, `tint`, `desc`, `tags`, `meta`).
   The card grid and the game count both render from that array.
3. Add the 🕹️ lobby button to the new game, linking back to `../index.html`.

## Implementation notes

- Vanilla ES5-style JavaScript, no frameworks. Each file is split into one IIFE per
  concern (save/settings, engine, config, UI); the puzzle and AI engines are DOM-free and
  reachable from the console (`window.SDENG`, `window.GKAI`), which keeps them easy to test.
- Sound effects are synthesised live with the Web Audio API; spoken encouragement uses
  `SpeechSynthesis`. Both can be muted from the top bar (nothing is downloaded).
- Progress is stored in `localStorage` under `gk.save.v1`, `sd.save.v1`, and `kh.save.v1`
  respectively. Clearing site data resets a game; the launcher itself stores nothing.
- Layouts are responsive and touch-friendly (tablet and phone), using pointer events and
  `touch` handlers alongside mouse input.

## Running it

Serving over HTTP is the most reliable way (it keeps `localStorage` per-directory
consistent and avoids browser restrictions on `file://`):

```
cd games
python -m http.server 8000
# then open http://127.0.0.1:8000/index.html
```

Double-clicking `games/index.html` also works for local play.
