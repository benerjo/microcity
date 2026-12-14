---
name: playtest
description: Launch MicroCity in the built-in browser and check that it actually works - tests page, console errors, FPS, driving and collisions - optionally focused on a given feature.
---

# Playtest MicroCity

1. Start the server with `python tools/serve.py 8000` if it is not already running.
   Never stop a server or browser started by someone else.
   If browser tools are unavailable, report that the playtest could not be performed.
2. Open `http://localhost:8000/tests/` and read the page title / text: it must be `PASS n`.
   Report any failing test with its message.
3. Open the game offline and deterministic:
   `http://localhost:8000/?fixture=paris-small&debug=1`
   (use `?lat=..&lon=..&debug=1` only when the user asks for a live-data check).
4. Read console messages: any error or unhandled rejection is a failure.
5. If browser evaluation is available, inspect `window.__game` (chunks loaded, player
   position/speed, entity counts, FPS) instead of guessing from pixels. Report checks
   that the available browser tools cannot perform.
6. Drive: send key presses (hold `ArrowUp`, steer, `Space` for handbrake) and check through
   `window.__game` that the player moves, turns, and stops at buildings (position must never
   end up inside a building polygon). Take one or two screenshots to judge visuals.
7. If an argument names a feature, focus the checks on it.
8. Report concisely: PASS/FAIL per check, console errors verbatim, FPS observed, screenshots
   of anything visually wrong. Do not fix code in this skill unless asked.
