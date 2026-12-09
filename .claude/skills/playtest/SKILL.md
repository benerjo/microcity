---
name: playtest
description: Launch MicroCity in the built-in browser and check that it actually works - tests page, console errors, FPS, driving and collisions - optionally focused on a given feature.
---

# Playtest MicroCity

1. Start the server with `preview_start` (config `microcity` in `.claude/launch.json`).
2. Open `http://localhost:8000/tests/` and read the page title / text: it must be `PASS n`.
   Report any failing test with its message.
3. Open the game offline and deterministic:
   `http://localhost:8000/?fixture=paris-small&debug=1`
   (use `?lat=..&lon=..&debug=1` only when the user asks for a live-data check).
4. Read console messages: any error or unhandled rejection is a failure.
5. Use `window.__game` through the JavaScript tool to inspect state (chunks loaded, player
   position/speed, entities count, FPS) instead of guessing from pixels.
6. Drive: send key presses (hold `ArrowUp`, steer, `Space` for handbrake) and check through
   `window.__game` that the player moves, turns, and stops at buildings (position must never
   end up inside a building polygon). Take one or two screenshots to judge visuals.
7. If an argument names a feature, focus the checks on it.
8. Report concisely: PASS/FAIL per check, console errors verbatim, FPS observed, screenshots
   of anything visually wrong. Do not fix code in this skill unless asked.
