# Roadmap

Known issues and candidate work items, to be tackled one at a time.
Priorities: **P1** = bug or core-use-case gap, **P2** = structure/a11y,
**P3** = polish.

Direction (decided 2026-09-06): stay a single static page — zero backend.
Ship a curated library of read-only built-ins, model sessions as finite
sequences of work/rest intervals (presets store the fully-expanded run, not
opaque tiles + a total), and make the app shareable by link. Exercise
figures are deferred (roadmap below) until the core model is settled.

## Active

Nothing right now — next up is URL share + host (see Suggested order).

## Ideas (backlog)

1. **P2 — Exercise visuals** — optional `media` per interval (bundled
   figure id or image URL); run screen shows a figure/animation of the
   current move during its interval. Ship bundled silhouettes for the
   13 mobility moves; generic presets just don't set it. Deferred until the
   work/rest model is stable.
2. **P2 — Zero-backend URL share + public host** — compact-encode presets
   into the URL hash (upgrades the JSON copy/paste to a paste-able link),
   and deploy the static build on a free tier (Cloudflare Pages / Netlify /
   Vercel). Fold PWA in here: manifest, service worker, completion
   notification, offline. localStorage stays the per-browser store; a link
   shares a snapshot. No accounts, no server sync, no session history.
3. **Explicitly out of scope** — accounts, server sync, session history,
   server-side persistence. The app stays a single static page.

## Suggested order

1. ~~Library (categories + read-only built-ins)~~ — done 2026-09-06.
2. ~~Work/rest + round builder~~ — done 2026-09-06.
3. URL share + host — needs the settled preset shape to encode.
4. Exercise visuals — last; richest once the model is stable.

## Done

- **2026-12-26** — Jump rope 45s on / 30s off. Changed the built-in Jump
  rope preset's work intervals from 30s to 45s while keeping ten rounds
  and 30s rests, making the session 12:30. Type-check, tests and the build
  green.

- **2026-12-17** — Start cue. A fresh Start now arms a four-second
  countdown before the first interval: the same three ticks plus held
  tone that close an interval, with the big clock counting 0:04 → 0:01
  and the caption reading "get ready". The first interval starts and
  announces on the boundary; resuming from pause still starts
  immediately. The start cue can be cancelled with the main button, Skip
  stays disabled, and the active-session guards cover preset picking and
  editor entry. Type-check, tests and the build green.
  Browser-smoked the 0:04 → 0:01 lead-in, cancel, and immediate
  pause/resume; the instrumented start cues fired 440 Hz three times at
  one-second spacing and then 880 Hz held for the final second.

- **2026-12-17** — Jump rope back to ten rounds. Restored the built-in
  Jump rope preset to ten rounds of 30s on / 30s off (ten minutes flat);
  the seven-round trim was a misread of the request and the warmup /
  cooldown additions don't need it. Type-check, tests and the build green.

- **2026-12-15** — Jump rope warmup and cooldown. Added the pre-jump
  dynamic warmup (10 intervals / 6:00: march, ankles and leg swings split
  left/right, arms, wrists, calves, squats, shadow rope) and the
  post-workout static stretch block as the Jump rope cooldown (13
  intervals / 6:30, every one-sided hold split left/right so the spoken
  label calls the switch). Trimmed the Jump rope built-in from ten rounds
  to seven (30s on / 30s off) to match the current safe re-entry stage;
  the remaining progression stays in the round builder rather than
  shipping a wall of presets. Type-check, tests and the build green.

- **2026-12-02** — Phone fixes: the countdown stays on screen and the cues
  are audible. The run-screen clock was sized by viewport height alone
  (`clamp(4.5rem, 26vh, 12rem)`), which on an iPhone 15 Pro asked for 192px
  digits — wide enough that "59:59" ran 26px past the right edge, where
  `overflow-x: hidden` clipped the seconds. It is now capped by width too
  (`min(…, (100dvw - 40px) / 2.95)`, the ≈2.8em a five-glyph clock occupies
  at this weight and tracking), so a tall narrow screen trades height for
  width while wide screens keep the height-driven size; the H:MM:SS ramp
  gets the same cap. The `time-long` class moved off
  `intervalRemaining >= 3600` — the clock ceils, so it read "1:00:00" at the
  big size for a second at every hour mark — onto a getter keyed on the
  rendered string. Separately, the voice announced every interval on iOS
  while the timer's own tones (3-2-1 ticks, final-stretch beep) stayed
  silent: WebKit routes a page's Web Audio through the ambient audio
  category unless the page asks for playback, and ambient is muted by the
  Ring/Silent switch. `claimAudioSession()` now pins
  `navigator.audioSession.type = 'playback'` for the length of a session
  (iOS 16.4+, cycling through `ambient` first because WebKit dedups an
  unchanged category and can wedge a tab on the stale one — WebKit bug
  323104), re-arms it on `pageshow`, and releases it to `auto` on
  pause/reset; cues also no longer depend on a gesture-gated resume, since a
  `suspended`/`interrupted` context froze `currentTime` or rejected the
  resume and swallowed the tone. Tones schedule synchronously while running
  (keeping the ticks a true second apart), resume-then-schedule otherwise,
  and a `statechange` listener picks the context back up when iOS returns
  it. Measured no clock overflow from 320 to 1440px wide; cue path verified
  against a stubbed AudioContext/navigator.audioSession (a 6s interval emits
  three 440Hz 100ms ticks then the 880Hz 1s held tone). Type-check, 67 tests
  and the build green; the on-device iPhone check of the audio path is still
  owed.

- **2026-11-15** — Skip control. A "Skip" button on the run screen jumps the
  session to the next interval: the elapsed baseline moves to the next
  boundary (`engine.nextBoundary`, pure and covered by four new tests) and
  every derived piece — strip, bar, count, cues — recomputes from the wall
  clock as if time had passed naturally. Works while running and while
  paused; the interval landed on is announced at the tap (advance()'s guard
  would wait for a tick a paused session doesn't have, and start()'s resume
  path would swallow the cue). Skipping the final interval completes the
  session. Type-check, 67 tests and the build green; browser-smoked skip
  mid-work, during rest, while paused, and on the last interval.

- **2026-11-11** — Workouts-only library. Dropped the bundled Pomodoro
  classic, Focus and White rice presets along with their Productivity /
  Cooking categories; the built-ins are now Mobility routine, Running
  warmup, Running cooldown and Jump rope, all under Workouts. Extracted the
  library (and its interval data) out of the Alpine component into
  `src/presets.ts` — exported `BUILTIN_PRESETS`, `BUILTIN_IDS` and
  `DEFAULT_PRESET` — so preset data is testable; new
  `tests/presets.test.ts`. The round builder now honors a rest time of 0s
  (`Number(x) || 30` silently turned it into 30 and lied in the summary),
  and its expansion moved into a pure `roundPlan()` helper. Type-check, 63
  tests and the build are green; browser-smoked the library, timer screen
  and editor.
- **2026-09-06** — Model rework: a session is a finite sequence of
  intervals, and a preset is a template storing that fully-expanded run —
  no tiling, no `totalSeconds`, no hidden repetition. `Preset` (template)
  and `Session` (the concrete run, with `presetId` provenance and room for
  future notes/when/where) are now distinct types instead of an alias. The
  engine drops its whole tiling layer (`patternLength`, modulo indexing,
  tile-based progress) for a linear walk over the list; `progressCount`
  and `kindSplit` read the expanded sequence directly. The strip therefore
  shows every interval (Jump rope renders all 20 half-minutes). The editor
  holds expanded rows — the round builder writes each round's rows out, and
  the "total session" field is gone (duration is the sum of rows). Stored
  presets are validated strictly against the current expanded schema —
  legacy loaders were deleted, so anything that isn't that shape is simply
  dropped. Verified in-browser (run, accounting, round builder expansion,
  save/reload); type-check, 46 tests, build green.
- **2026-09-06** — Intervals express intent. `Interval` gained an optional
  `kind` ('work' default / 'rest'); the run screen renders rest dimmed and
  neutral on the plan strip and mini strips, keeps the clock calm while a
  rest interval runs, and skips minute-mark chatter during rest. The session
  meta shows the whole-session work/rest split, and `intervalProgress`
  counts work intervals only, not rest gaps. The editor gained a per-row
  Work/Rest toggle and quick-add rest (after a row or at the end). Built-in
  Jump rope / Pomodoro / Focus breaks are tagged rest (White rice left
  plain). `engine` got `isRest`, `kindOf` and `kindSplit`, and
  `progressCount` is rest-aware. Verified in-browser; type-check, tests,
  build green.
- **2026-09-06** — Design pass: split the two views into three. The timer
  no longer lives on the home screen — a compact **Library** launcher
  (single-row presets grouped by category, filter chips) is the landing
  view with no timers on it. Picking a preset goes to a dedicated
  **Timer** screen that stages the plan then runs; finishing or resetting
  returns to the Library. The running session got a proper header: a small
  category eyebrow above a larger, centered preset name with tuned spacing
  (title was small, left-aligned and crowding the clock).
- **2026-09-06** — Preset library with categories. `Preset` gained a
  `category`; the run screen groups picks under high-level, user-extensible
  categories (Workouts / Productivity / Cooking / …) with filter chips, the
  editor has a category field with suggestions, and a bundled library of
  read-only built-ins (Mobility, Jump rope, Pomodoro classic, Focus, White
  rice) now ships in code. `savedPresets` holds only user presets (built-ins
  survive deletes and re-seed on a wiped/corrupt store); editing a built-in
  forks it into an editable user copy. Legacy stores drop duplicate
  built-in ids at load. Verified in-browser (grouping, filter, fork-on-edit,
  delete user-only, timer smoke); type-check, 40 tests, build stay green.
- **2026-09-06** — Polish batch. Draft rows now carry stable per-row ids
  (`DraftInterval`) so splicing never rebinds x-for keys; `window.confirm`
  is gone — deleting a preset asks inline with keyboard-friendly, focused
  confirm/cancel. Announcement preferences (voice / tones / buzz) are
  toggleable in the editor and persist per-browser; a named interval is
  spoken, and one with no label plays a single fixed tone. Preset
  import/export lets the whole list be copied as pretty JSON with a
  same-view paste import that validates shapes (garbage is rejected) and
  re-ids on arrival. All verified in-browser; type-check, 40 tests, and the
  build stay green.
- **2026-09-06** — Corrupt-preset self-heal. A mangled `timer-presets`
  payload (invalid JSON, or parsed to a non-array) now reseeds the default
  preset instead of leaving `savedPresets = []`, so one bad payload
  can no longer permanently wipe the list. Deliberately empty arrays are
  preserved — deleting every preset stays possible. Verified in-browser.
- **2026-09-05** — TypeScript. Renamed `src/*.js` → `.ts`, strict
  `tsconfig.json` (`noEmit` + `moduleResolution: bundler`), new
  `src/types.ts` with the shared `Interval`/`Preset`/`Session` shapes, and a
  `npm run type-check` script (runs `tsc --noEmit`). The Alpine component is
  now `function timerApp(): TimerApp` (`AlpineComponent<T>`), engine and
  heartbeat got real signatures, and the localStorage preset payload is
  validated with type guards instead of `any`. Behavior-identical: 40 tests
  pass, build emits the worker chunk, and the dev server smoke-tested
  start/pause/accumulate/reset/editor end-to-end.
- **2026-09-05** — Pause/resume fidelity. `advance()` now bails out unless
  the status is `RUNNING`, so a worker beat posted just before
  `heartbeat.stop()`'s terminate cannot land on a paused timer, compute a
  huge elapsed from the stale `startTimestamp`, and fire a spurious
  "Time is up!". Also fixed pause/resume accumulation: `pause()` was
  overwriting `baseElapsed` with only the time since the last resume,
  dropping all previously elapsed time on the second pause (sessions ran
  long). It now adds to the running total. Both verified in-browser.
- **2026-09-05** — UI rethink. Dropped the two competing progress rings for
  a single focused run screen: one big interval countdown, a plan strip
  (the interval pattern rendered as colored segments — current one drains
  as it counts down), and a thin session progress bar with time left.
  Controls are now a rectangular text Start/Pause plus a Reset ghost button
  (the ±1m steppers are gone — adjust duration in the editor). Preset
  picking moved to the run screen as cards with a mini pattern preview;
  the settings modal/split became a flat two-section editor (draft form +
  pattern preview + saved preset list, each row showing its mini strip).
  Removed glassmorphism, glow blobs, round control buttons and the ring
  math; replaced with a flat minimal theme using `light-dark()`.
  Fixed along the way: the P3 "adjust while paused" bug is moot (steppers
  removed), and the dropdown preset picker was deleted.
- **2026-09-05** — Look rework, same palette: one shape grammar (circles
  for icon-only controls, rounded rects from a two-step radius scale for
  anything with text — `--radius-sm` 12px / `--radius-lg` 20px). The play
  button is a true circle echoing the rings; ±1m and reset are icon
  circles in the controls row (reset disabled while IDLE); preset chips
  are rounded rects that only apply — managing happens in settings. The
  settings modal became a dedicated view (topbar swaps between timer and
  settings, with a live remaining-time indicator while a session is
  active); overlay, focus-trap and Escape handling deleted along with it.
  Also fixed: idle rings no longer render in warning amber, footer
  dropped as redundant, gear entry point disabled while running, spacing
  normalized to a 4px rhythm, and the ringCircumference/x-init/dead-CSS
  housekeeping items.
- **2026-09-04** — Hidden-tab reliability: a dedicated Web Worker
  heartbeat (worker timers escape tab throttling) now drives state
  re-syncs while `requestAnimationFrame` is suspended, with a
  `setInterval` fallback where Workers are unavailable. Beats only say
  "time has passed" — all state stays derived from the wall clock. The
  tick loop split into `advance()` (recompute) and `tick()` (advance +
  schedule rAF). Verified by completing a session with rAF disabled.
- **2026-09-04** — Extracted the timer math into `src/engine.ts`, a pure
  ES module (tiling, interval state, progress counting, minute marks,
  ring/format helpers), with 33 Vitest cases in `tests/engine.test.ts`.
  Introduced Vite along the way: `npm run dev|build|test`, Alpine.js from
  npm (vendored copy deleted), sources under `src/` — the codebase is now
  one rename away from TypeScript. `file://` double-click is replaced by
  `npm run dev` or the self-contained `dist/` build.
- **2026-09-04** — Removed all duration caps: sessions and intervals are
  unlimited (the old save path silently capped the total at 60 minutes
  while the UI allowed 120). Kept the sanity floors — 1 min session,
  5 s per interval — and added H:MM:SS formatting past one hour.
