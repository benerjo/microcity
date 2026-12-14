---
name: next-milestone
description: Implement the next unfinished milestone (or a named one, e.g. "M3") from docs/ROADMAP.md for MicroCity, end to end - plan, code, tests, playtest and move it to the changelog.
---

# Implement the next roadmap milestone

1. Read `.github/copilot-instructions.md`, `docs/ROADMAP.md` and the relevant parts of `docs/ARCHITECTURE.md`
   and `docs/GAME_DESIGN.md`. If an argument names a milestone (e.g. `M3`), use it;
   otherwise take the first milestone in the roadmap (it only lists what is left).
2. Read the existing code the milestone touches. Write a short plan: modules to create or
   change, data formats, tests to add. If the milestone conflicts with the architecture
   doc, stop and ask before diverging.
3. Implement item by item, keeping the game runnable after each item:
   - pure logic first, with `tests/<module>.test.js` registered in `tests/all.js`;
   - then wiring into `src/main.js`, rendering and UI.
   Respect the project constraints (vanilla JS, no npm, English, keyboard only).
4. Verify:
   - run `python tools/run_tests.py`, or serve with `python tools/serve.py 8000` and
     open `/tests/`; the page title must be `PASS n`;
   - run the `/playtest` skill (or the `playtester` agent) with `?fixture=` for the features
     of this milestone; fix every console error. If browser tools are unavailable,
     report that the playtest was not performed.
5. Move the milestone from `docs/ROADMAP.md` to the top of `docs/CHANGELOG.md` (date, items
   done, notable measurements and decisions). Items not done stay in the roadmap, moved to a
   later milestone. Update `docs/ARCHITECTURE.md` if a module role or data format changed.
6. Report: what was done, what was verified and how, what is left or deferred. Then offer
   to commit: exactly one commit per milestone, message starting with `Mx:`.
