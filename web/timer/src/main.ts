/* ==========================================================================
   Timer — Interval Timer
   Alpine.js state management, wiring the pure timer engine (engine.ts)
   to the DOM.

   A "session" is a finite sequence of intervals run top to bottom — no
   tiling. A preset is a template storing that fully-expanded sequence;
   running one snapshots it into a Session (a concrete run).
   ========================================================================== */

import Alpine, { AlpineComponent } from 'alpinejs';

import * as TimerEngine from './engine';
import { createHeartbeat } from './heartbeat';
import type { HeartbeatController } from './heartbeat';
import { BUILTIN_IDS, BUILTIN_PRESETS, DEFAULT_PRESET, roundPlan } from './presets';
import type {
  AnnounceSettings,
  DraftInterval,
  Interval,
  IntervalKind,
  PatternSegment,
  Preset,
  Session,
  StripSegment,
  Theme,
  TimerStatus,
  Urgency,
  View,
} from './types';

const URGENCY_COLOR: Record<Urgency, string> = {
  normal: 'var(--accent)',
  warning: 'var(--warning)',
  danger: 'var(--danger)',
};

/* The one cue we play when an interval has no spoken label: a single,
   always-same tone we chose. Nothing is user-selectable anymore. */
const UNNAMED_CUE_FREQ = 520;
const UNNAMED_CUE_VOLUME = 0.4;

/* Tone for the moment a countdown enters its final 10 seconds. Always on. */
const FINAL_STRETCH_FREQ = 880;
const FINAL_STRETCH_DURATION = 160;

/* The countdown, the way interval timers do it: three identical ticks a
   second apart, then the last tone held for a full second an octave up. The
   held tone starts on T-1 and ends on the boundary, so the next interval's
   announcement follows it the moment it stops. Shares its pitch with the
   ten-second beep on purpose. */
const COUNTDOWN_TICK_FREQ = 440;
const COUNTDOWN_TICK_DURATION = 100;
const COUNTDOWN_LONG_FREQ = FINAL_STRETCH_FREQ;
const COUNTDOWN_LONG_DURATION = 1000;
const TICK_VOLUME = 0.4;

/* A fresh start is armed with the same four-cue countdown that closes an
   interval: three ticks, then the held tone ending on the first interval's
   boundary. */
const START_CUE_SECONDS = 4;

const DEFAULT_ANNOUNCE: AnnounceSettings = { voice: true, vibrate: true };

/* Monotonic id source for draft rows (stable x-for keys). */
let draftSeq = 0;
function nextDraftId(): number {
  return ++draftSeq;
}

/* Stable hue per pattern position (golden-angle spacing keeps adjacent
   segments distinct). Same position across presets → same hue. */
const GOLDEN = 137.508;
function segmentHue(index: number): number {
  return Math.round((index * GOLDEN) % 360);
}

/* Safari exposes the audio context under a vendor prefix. */
interface WebkitWindow extends Window {
  webkitAudioContext?: typeof AudioContext;
}

/* The W3C Audio Session API (Safari 16.4+) — the one iOS lever that decides
   whether the page's audio survives the Ring/Silent switch. Not in the DOM
   typings yet. */
interface PageAudioSession {
  type: string;
}
interface AudioSessionNavigator extends Navigator {
  audioSession?: PageAudioSession;
}

/* Type guards for the localStorage preset payload (user-writable data). */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isInterval(value: unknown): value is Interval {
  return isRecord(value) && typeof value.seconds === 'number';
}

/* Normalizes one stored interval, keeping only well-formed fields. kind is
   optional; anything else stored is dropped. */
function sanitizeInterval(value: Interval): Interval {
  const kind = value.kind === 'rest' ? 'rest' : undefined;
  return {
    seconds: Number.isFinite(value.seconds) ? Math.max(0, value.seconds) : 0,
    label: typeof value.label === 'string' ? value.label : '',
    ...(kind ? { kind } : {}),
  };
}

/** Validates one stored preset against the current expanded schema and
    returns a well-formed Preset, or null when the payload is anything else
    (legacy shapes, junk). A preset's intervals are always the full,
    expanded run — nothing tiles. */
function parsePreset(value: unknown): Preset | null {
  if (!isRecord(value)) return null;
  const id = typeof value.id === 'string' ? value.id : `c-${Date.now()}`;
  const name = typeof value.name === 'string' ? value.name : 'Preset';
  const category = typeof value.category === 'string' && value.category ? value.category : 'Other';
  if (!Array.isArray(value.intervals)) return null;
  const intervals = value.intervals.filter(isInterval).map(sanitizeInterval);
  return intervals.length ? { id, name, category, intervals } : null;
}

function timerApp(): TimerApp {
  return {
    /* --- Session definition (currently loaded) ----------------------- */
    session: {
      presetId: DEFAULT_PRESET.id,
      name: DEFAULT_PRESET.name,
      category: DEFAULT_PRESET.category,
      intervals: DEFAULT_PRESET.intervals.map((iv) => ({ ...iv })),
    },
    sessionRemaining: TimerEngine.totalDuration(DEFAULT_PRESET.intervals), // whole-session time left
    intervalIndex: 0,         // current interval (index into the session's list)
    intervalTotal: DEFAULT_PRESET.intervals[0].seconds, // duration of the current interval
    intervalRemaining: DEFAULT_PRESET.intervals[0].seconds, // time left in the current interval
    announcedIntervalIndex: null, // last interval index whose start was announced
    stretchBeeped: false,         // whether the final-10s beep already fired for this interval
    lastCountdownTick: null,      // last countdown cue beaten for this interval (4 | 3 | 2 | 1 | null)

    /* --- Timer state --- */
    status: 'IDLE',           // IDLE | GET_READY | RUNNING | PAUSED
    rafId: null,              // requestAnimationFrame id
    heartbeat: { start() {}, stop() {} }, // replaced by init()'s real heartbeat
    startTimestamp: null,     // Date.now() baseline for elapsed math
    baseElapsed: 0,           // seconds elapsed, frozen at pause
    leadInEndsAt: null,       // wall-clock timestamp the start cue ends
    leadInRemaining: 0,       // seconds left in the start cue
    lastSpokenMinute: null,   // last minute boundary already announced
    wakeLock: null,           // screen wake lock handle
    theme: 'dark',

    /* --- Presets & configuration --- */
    savedPresets: [],         // user presets only (built-ins live in code)
    view: 'library',          // 'library' | 'timer' | 'edit'
    returnView: 'library',    // where the back button in the editor goes
    categoryFilter: 'all',    // 'all' or a category name (library filter)
    rundownOpen: true,        // session rundown card on the staging screen
    draftPresetId: 'new',     // 'new' or an existing savedPresets id
    draftName: '',            // preset name being configured
    draftCategory: 'Other',   // preset category being configured
    draftIntervals: [{ id: nextDraftId(), seconds: 585, label: '' }],

    /* Round builder inputs (author "N × (work + rest)" rows). */
    draftRoundWork: 30,
    draftRoundRest: 30,
    draftRounds: 10,

    /* --- Announcements & sharing --- */
    announce: { ...DEFAULT_ANNOUNCE },
    deleteTarget: null,       // preset id awaiting in-app delete confirmation
    copiedPresets: false,     // transient "copied to clipboard" feedback
    importOpen: false,        // whether the import textarea is shown
    importText: '',           // JSON pasted into the import box
    importError: '',

    /* --- Audio (lazily created) -------------------------------------- */
    audioCtx: null,

    /* ------------------------------------------------------------------ */
    init() {
      const saved = localStorage.getItem('timer-theme');
      if (saved === 'light' || saved === 'dark') {
        this.theme = saved;
      } else {
        this.theme = window.matchMedia('(prefers-color-scheme: light)').matches
          ? 'light' : 'dark';
      }
      this.applyTheme();

      /* Load user presets. Built-ins live in code and always appear; the
         store holds only user-created or imported presets. A missing or
         corrupt store (or a stored entry that isn't the current expanded
         schema) simply yields an empty user list — the bundled library keeps
         the picks populated, so one mangled payload can't wipe the app. */
      let loaded: Preset[] | null = null;
      try {
        const raw = localStorage.getItem('timer-presets');
        if (raw !== null) {
          const parsed: unknown = JSON.parse(raw);
          loaded = Array.isArray(parsed)
            ? parsed.map(parsePreset).filter((p): p is Preset => p !== null)
            : null;
        }
      } catch {
        loaded = null;
      }
      /* Legacy stores had the default mobility routine persisted at
         p-mobility; it now ships as a built-in, so drop duplicates. */
      this.savedPresets = (loaded ?? []).filter((p) => !BUILTIN_IDS.has(p.id));

      /* Announcement preferences, with sensible defaults for first run. */
      try {
        const raw = localStorage.getItem('timer-announce');
        if (raw !== null) {
          const parsed: unknown = JSON.parse(raw);
          if (isRecord(parsed)) {
            this.announce = {
              voice: typeof parsed.voice === 'boolean' ? parsed.voice : DEFAULT_ANNOUNCE.voice,
              vibrate: typeof parsed.vibrate === 'boolean' ? parsed.vibrate : DEFAULT_ANNOUNCE.vibrate,
            };
          }
        }
      } catch { /* malformed prefs — defaults stand */ }

      /* Boot into a real preset: if the stored session's preset no longer
         exists (e.g. it was deleted), load the first one so the strip shows
         the first interval's label right away. */
      if (!this.presets.find((p) => p.id === this.session.presetId) && this.presets.length) {
        this.applyPreset(this.presets[0].id);
      }

      /* Page visibility: recompute from the wall clock and re-acquire the
         wake lock when the tab becomes visible again (mobile drops it).
         While hidden, the heartbeat keeps advancing instead of rAF. */
      this.heartbeat = createHeartbeat(() => this.advance());
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
          if (this.status === 'RUNNING' || this.status === 'GET_READY') {
            this.requestWakeLock();
            this.advance();
          }
        }
      });

      /* iOS can leave a restored tab's audio session on the muted ambient
         category after a bfcache restore or a GPU-process relaunch; re-arm
         it whenever the page is shown again with a session still live. */
      window.addEventListener('pageshow', () => {
        if (this.status !== 'IDLE') this.claimAudioSession();
      });
    },

    /* --- Pattern helpers ---------------------------------------------- */
    updateIntervalFromElapsed(elapsed: number) {
      const st = TimerEngine.intervalState(this.session.intervals, elapsed);
      if (!st) return;
      this.intervalIndex = st.index;
      this.intervalTotal = st.total;
      this.intervalRemaining = st.remaining;
    },

    /* --- Getters (reactively bound to the DOM) ------------------------ */
    get displayTime() {
      const seconds = this.status === 'GET_READY'
        ? this.leadInRemaining
        : this.intervalRemaining;
      return TimerEngine.formatClock(Math.ceil(Math.max(0, seconds)));
    },

    /* Whether the countdown reads H:MM:SS, which gets a smaller type ramp.
       Derived from the rendered string rather than the raw seconds: the
       clock ceils, so "1:00:00" appears while less than an hour is left —
       keyed on the seconds the wide clock would render for a second at the
       big size and run off a phone's edge. */
    get clockIsLong() {
      return this.displayTime.length >= 7;
    },

    get sessionDisplay() {
      return TimerEngine.formatClock(Math.ceil(Math.max(0, this.sessionRemaining)));
    },

    /* Whole-session length for the rundown header — it never counts down. */
    get sessionTotalDisplay() {
      return TimerEngine.formatClock(TimerEngine.totalDuration(this.session.intervals));
    },

    /* Current interval in the session's finite list. */
    get currentInterval() {
      return this.session.intervals[this.intervalIndex];
    },

    /* Whether the interval under way is a rest gap. */
    get isRestNow() {
      return this.currentInterval ? TimerEngine.isRest(this.currentInterval) : false;
    },

    /* Whole-session split, shown so a run advertises its rest budget. */
    get sessionKinds() {
      return TimerEngine.kindSplit(this.session.intervals);
    },

    get sessionKindsText() {
      const { work, rest } = this.sessionKinds;
      if (!rest) return '';
      return `${TimerEngine.formatClock(work)} work · ${TimerEngine.formatClock(rest)} rest`;
    },

    get intervalCaption() {
      if (this.status === 'GET_READY') return 'get ready';
      if (this.status === 'PAUSED') return 'paused';
      if (this.status === 'IDLE') {
        const first = (this.session.intervals[0]?.label || '').trim();
        return first || 'ready to start';
      }
      const iv = this.currentInterval;
      const label = (iv?.label || '').trim();
      if (!label) return iv && TimerEngine.isRest(iv) ? 'rest' : 'interval';
      return label;
    },

    /* Color for the big countdown: urgency-driven, idle stays calm. A rest
       interval stays calm (accent) — recovery doesn't turn amber/red. */
    get clockColor() {
      if (this.status === 'GET_READY') return 'var(--accent)';
      if (this.isRestNow) return 'var(--accent)';
      return URGENCY_COLOR[TimerEngine.urgency(this.intervalRemaining)];
    },

    /* Index of the current interval in the session's list — no wrapping;
       the list is the whole session, so this is a plain position. */
    get patternIndex() {
      return this.intervalIndex;
    },

    /* The plan strip: one segment per interval, labelled and hue-assigned by
       pattern position so Work→Rest stays visually distinct. */
    get patternStrip() {
      return TimerEngine.stripLayout(this.session.intervals)
        .map((seg, i) => ({ ...seg, hue: segmentHue(i) }));
    },

    /* Accessible description of the plan for the strip's aria-label. */
    get patternStripCaption() {
      return this.session.intervals
        .map((iv) => `${(iv.label || 'interval').trim()} ${iv.seconds}s`)
        .join(', ');
    },

    /* Percent of the whole session already elapsed, for the thin bar. */
    get sessionPercent() {
      const total = TimerEngine.totalDuration(this.session.intervals);
      return total ? 100 * (1 - this.sessionRemaining / total) : 0;
    },

    get playLabel() {
      if (this.status === 'RUNNING') return 'Pause';
      if (this.status === 'GET_READY') return 'Cancel';
      return this.status === 'PAUSED' ? 'Resume' : 'Start';
    },

    /* True while a session is active on the timer view — the whole app
       recedes and the running timer takes the stage. Not on the edit view,
       which still needs its topbar. */
    get sessionMode() {
      return this.view === 'timer' && this.status !== 'IDLE';
    },

    /* --- Strip styling -------------------------------------------------- */
    /* The strip segment for the current interval drains toward the right as
       it counts down (its right-anchored bright fill is the portion
       remaining), in step with the session bar growing left-to-right — both
       fronts sweep the same direction. Colors are theme-explicit so a theme
       toggle re-resolves them deterministically. Rest segments drop the
       golden-angle hue for a neutral gray — recovery reads as calm, not as
       another color on the work wheel. */
    segColor(hue: number, kind: IntervalKind = 'work') {
      if (kind === 'rest') {
        const g = 228; // hue stays neutral for rest
        return {
          base: this.theme === 'light' ? `hsl(${g} 8% 42% / 0.22)` : `hsl(${g} 12% 58% / 0.16)`,
          fill: this.theme === 'light' ? `hsl(${g} 7% 45%)` : `hsl(${g} 11% 60%)`,
          future: this.theme === 'light' ? `hsl(${g} 8% 42% / 0.09)` : `hsl(${g} 12% 58% / 0.07)`,
        };
      }
      return {
        base: this.theme === 'light' ? `hsl(${hue} 55% 34% / 0.26)` : `hsl(${hue} 40% 52% / 0.20)`,
        fill: this.theme === 'light' ? `hsl(${hue} 70% 42%)` : `hsl(${hue} 75% 62%)`,
        future: this.theme === 'light' ? `hsl(${hue} 55% 34% / 0.10)` : `hsl(${hue} 40% 52% / 0.09)`,
      };
    },

    segStyle(seg: PatternSegment, i: number) {
      const c = this.segColor(seg.hue, seg.kind);
      const running = this.status !== 'IDLE';
      const current = i === this.patternIndex;
      return {
        width: `${(seg.fraction * 100).toFixed(3)}%`,
        /* Idle segments show the full fill color, matching the mini strips
           on the preset picks; while running the current segment drains
           from its fill down to the dim base. */
        '--seg-base': running ? c.base : c.fill,
        '--seg-fill': c.fill,
        '--seg-future': c.future,
        '--fill': current && running
          ? (this.intervalTotal ? this.intervalRemaining / this.intervalTotal : 0)
          : 0,
      };
    },

    /* Mini strip for preset picks and editor previews. */
    miniStrip(preset: { intervals: Interval[] }): StripSegment[] {
      return TimerEngine.stripLayout(preset.intervals);
    },

    miniSegStyle(seg: StripSegment, i: number) {
      return {
        width: `${(seg.fraction * 100).toFixed(3)}%`,
        backgroundColor: this.segColor(segmentHue(i), seg.kind).fill,
      };
    },

    get draftStrip() {
      return this.miniStrip({ intervals: this.draftIntervals });
    },

    /* Rundown rows: each interval's name over its seconds, the first one
       flagged as the one the clock will open on. Unnamed intervals fall
       back to the strip's own naming. */
    rundownLabel(iv: Interval, i: number) {
      const name = iv.label || (iv.kind === 'rest' ? 'rest' : `interval ${i + 1}`);
      return i === 0 ? `${name} · up first` : name;
    },

    /* The rundown's hue dots match the plan strip segment by segment. */
    rundownDotStyle(iv: Interval, i: number) {
      return { backgroundColor: this.segColor(segmentHue(i), iv.kind).fill };
    },

    /* Label of the upcoming interval, shown as a teaser in the final
       seconds of the current one. Decision lives in the engine. */
    get nextLabel() {
      return TimerEngine.nextLabel(
        this.session.intervals,
        this.intervalIndex,
        this.intervalRemaining
      );
    },

    /* Tail-of-interval cue classes: one class per countdown cue, so each beat
       restarts the sweep under the clock. */
    get stagePulse(): string {
      if (this.status !== 'RUNNING' && this.status !== 'GET_READY') return '';
      return this.lastCountdownTick !== null ? `tick-${this.lastCountdownTick}` : '';
    },

    /* Interval count inside the session, e.g. "3 / 10", delegated to the
       engine. Empty for a session with fewer than two work intervals — a
       plain countdown has nothing to count. */
    get intervalProgress() {
      const total = TimerEngine.totalDuration(this.session.intervals);
      const elapsed = Math.max(0, total - this.sessionRemaining);
      const count = TimerEngine.progressCount(this.session.intervals, elapsed);
      return count ? `${count.current} / ${count.total}` : '';
    },

    /* All presets: built-ins first, then user presets in saved order. */
    get presets() {
      return [...BUILTIN_PRESETS, ...this.savedPresets];
    },

    /* Distinct visible categories in library order (built-ins define the
       leading order, then any user categories not already present). */
    get categories() {
      const seen = new Set<string>();
      for (const p of this.presets) {
        const cat = (p.category || '').trim() || 'Other';
        if (!seen.has(cat)) seen.add(cat);
      }
      return [...seen];
    },

    /* Category sections (unfiltered — the run screen applies the filter). */
    get presetGroups() {
      return this.categories.map((cat) => ({
        category: cat,
        presets: this.presets.filter((p) => ((p.category || '').trim() || 'Other') === cat),
      }));
    },

    get activePresetId() {
      const match = this.presets.find((p) => p.id === this.session.presetId);
      return match ? match.id : null;
    },

    /* True for built-in (bundled, read-only) presets. */
    isBuiltin(id: string) {
      return BUILTIN_IDS.has(id);
    },

    /* Normalize any (possibly missing) category for display/grouping. */
    presetCategory(preset: { category?: string }) {
      return (preset.category || '').trim() || 'Other';
    },

    /* Total minutes a preset's finite sequence runs, for library labels. */
    presetMinutes(preset: { intervals: Interval[] }) {
      return Math.round(TimerEngine.totalDuration(preset.intervals) / 60);
    },

    /* Set the run-screen category filter. */
    setFilter(cat: string) {
      this.categoryFilter = cat;
    },

    /* --- Controls ------------------------------------------------------ */
    togglePlay() {
      if (this.status === 'RUNNING') {
        this.pause();
      } else if (this.status === 'GET_READY') {
        /* The start cue is only a warning — no interval has begun — so the
           main button cancels it and lands back on the staging screen. */
        this.reset();
      } else {
        this.start();
      }
    },

    start() {
      if (this.status === 'RUNNING' || this.status === 'GET_READY') return;
      /* Create/resume the AudioContext inside the Start tap — beeps fire
         later from rAF, where browsers will not let a suspended context
         start, leaving the tone silent. It also claims the audio route for
         the length of the session (see claimAudioSession). */
      this.unlockAudio();
      const total = TimerEngine.totalDuration(this.session.intervals);

      /* A fresh start is armed: the first interval waits for the lead-in
         cue so it can begin on the boundary. Resuming from pause keeps its
         immediate, no-lead-in behavior. */
      if (this.status === 'IDLE') {
        this.baseElapsed = 0;
        this.sessionRemaining = total;
        this.beginLeadIn();
        return;
      }

      if (this.sessionRemaining <= 0) {
        this.baseElapsed = 0;
        this.sessionRemaining = total;
      }

      /* Baseline at the moment we (re)start: tick() computes elapsed as
         baseElapsed + time-since-this-timestamp, so pausing freezes progress
         and resuming must not double-count the paused time. */
      this.startTimestamp = Date.now();
      this.updateIntervalFromElapsed(this.baseElapsed);
      /* A fresh start (elapsed 0) must announce the first interval; on resume
         the current interval was already announced, so skip it. */
      this.announcedIntervalIndex = this.baseElapsed > 0 ? this.intervalIndex : null;
      /* A fresh start keeps the interval cues unsent; on resume they stay
         as they were so the 10s beep and the 3-2-1 ticks don't replay. */
      if (this.baseElapsed === 0) {
        this.stretchBeeped = false;
        this.lastCountdownTick = null;
      }
      this.lastSpokenMinute = Math.ceil(this.intervalRemaining / 60);
      this.status = 'RUNNING';
      this.requestWakeLock();
      this.heartbeat.start();
      this.tick();
    },

    /* Arm a fresh session: four seconds of the countdown cues before the
       first interval starts. The cues are driven off wall-clock time, so
       hiding the tab or a slow frame cannot push the boundary. */
    beginLeadIn() {
      this.status = 'GET_READY';
      this.leadInEndsAt = Date.now() + START_CUE_SECONDS * 1000;
      this.leadInRemaining = START_CUE_SECONDS;
      this.lastCountdownTick = null;
      this.requestWakeLock();
      this.heartbeat.start();
      this.tick();
    },

    /* The held last cue ends: start the first interval exactly on the
       boundary it was counting toward. */
    beginRunning() {
      const startedAt = this.leadInEndsAt ?? Date.now();
      this.leadInEndsAt = null;
      this.leadInRemaining = 0;
      this.status = 'RUNNING';
      this.startTimestamp = startedAt;
      this.announcedIntervalIndex = null;
      this.stretchBeeped = false;
      this.lastCountdownTick = null;
      this.updateIntervalFromElapsed(0);
      this.lastSpokenMinute = Math.ceil(this.intervalRemaining / 60);
      this.advance();
    },

    pause() {
      if (this.status !== 'RUNNING') return;
      this.status = 'PAUSED';
      cancelAnimationFrame(this.rafId ?? 0);
      this.rafId = null;
      /* Accumulate, don't overwrite: baseElapsed already holds every run
         before this one after a previous pause, so counting only since the
         last resume would lose it and the session would run too long. */
      this.baseElapsed += (Date.now() - (this.startTimestamp ?? Date.now())) / 1000;
      this.updateIntervalFromElapsed(this.baseElapsed);
      this.sessionRemaining = Math.max(
        0,
        TimerEngine.totalDuration(this.session.intervals) - this.baseElapsed
      );
      this.heartbeat.stop();
      this.stopWakeLock();
      /* Nothing is scheduled while paused, so let the user's music have the
         audio route back; resuming reclaims it inside the tap. */
      this.releaseAudioSession();
    },

    /* Jump to the next interval: the elapsed baseline moves to the next
       boundary and everything — strip, bar, count, cues — recomputes from
       the wall clock as if time had passed naturally. Works while running
       and while paused (a paused session just freezes at the new boundary);
       skipping the final interval ends the session. */
    skip() {
      if (this.status === 'IDLE' || this.status === 'GET_READY') return;
      /* A skip lands on the next interval with a cue at the tap, so it is a
         gesture that has to prime audio too — a session skipped out of pause
         had released the route. */
      this.unlockAudio();
      const total = TimerEngine.totalDuration(this.session.intervals);
      const elapsed = this.status === 'RUNNING'
        ? this.baseElapsed + (Date.now() - (this.startTimestamp ?? Date.now())) / 1000
        : this.baseElapsed;
      const boundary = TimerEngine.nextBoundary(this.session.intervals, elapsed);
      if (boundary >= total) {
        this.complete();
        return;
      }
      this.baseElapsed = boundary;
      this.startTimestamp = Date.now();
      this.sessionRemaining = total - boundary;
      this.updateIntervalFromElapsed(boundary);
      /* Announce the interval we land on at the tap: advance()'s guard
         would otherwise wait for the next tick, and a paused session has
         no tick at all — start()'s resume path would swallow the cue. */
      this.onIntervalChange(this.intervalIndex);
    },

    reset() {
      this.status = 'IDLE';
      cancelAnimationFrame(this.rafId ?? 0);
      this.rafId = null;
      this.baseElapsed = 0;
      const first = this.session.intervals[0];
      this.sessionRemaining = TimerEngine.totalDuration(this.session.intervals);
      this.intervalIndex = 0;
      this.intervalTotal = first ? first.seconds : 0;
      this.intervalRemaining = this.intervalTotal;
      this.lastSpokenMinute = null;
      this.announcedIntervalIndex = null;
      this.stretchBeeped = false;
      this.lastCountdownTick = null;
      this.leadInEndsAt = null;
      this.leadInRemaining = 0;
      this.heartbeat.stop();
      this.stopWakeLock();
      this.releaseAudioSession();
    },

    applyPreset(id: string) {
      if (this.status === 'RUNNING' || this.status === 'GET_READY') return;
      const preset = this.presets.find((p) => p.id === id);
      if (!preset) return;
      this.session = {
        presetId: preset.id,
        name: preset.name,
        category: preset.category,
        intervals: preset.intervals.map((iv) => ({ ...iv })),
      };
      this.status = 'IDLE';
      this.baseElapsed = 0;
      this.rundownOpen = true;
      this.sessionRemaining = TimerEngine.totalDuration(this.session.intervals);
      const first = this.session.intervals[0];
      this.intervalIndex = 0;
      this.intervalTotal = first ? first.seconds : 0;
      this.intervalRemaining = this.intervalTotal;
      this.lastSpokenMinute = null;
      this.announcedIntervalIndex = null;
      this.stretchBeeped = false;
      this.lastCountdownTick = null;
      this.leadInEndsAt = null;
      this.leadInRemaining = 0;
    },

    /* --- Engine -------------------------------------------------------- */
    /* Recompute all state from the wall clock. Idempotent: announcement
       guards (announcedIntervalIndex, lastSpokenMinute) make repeated
       calls safe, whether driven by rAF or by the heartbeat. The RUNNING
       guard makes stray beats harmless — a worker beat posted right before
       termination can still arrive after pause(), and without the guard it
       would compute a huge elapsed (startTimestamp is old) and complete() a
       session that was only paused. */
    advance() {
      if (this.status === 'GET_READY') {
        this.advanceLeadIn();
        return;
      }
      if (this.status !== 'RUNNING') return;
      const elapsed = this.baseElapsed + (Date.now() - (this.startTimestamp ?? Date.now())) / 1000;
      const total = TimerEngine.totalDuration(this.session.intervals);
      this.sessionRemaining = Math.max(0, total - elapsed);

      if (this.sessionRemaining <= 0) {
        this.complete();
        return;
      }

      const idx = TimerEngine.indexOfInterval(this.session.intervals, elapsed);
      if (idx !== this.announcedIntervalIndex) this.onIntervalChange(idx);

      this.updateIntervalFromElapsed(elapsed);
      /* Minute marks are for effort: a long rest stays quiet — its change
         cue already marks the start. */
      if (!this.isRestNow && this.intervalTotal >= 60) {
        this.checkMinuteMark(this.intervalRemaining);
      }
      /* One beep the moment an interval enters its final 10 seconds —
         never optional, so it sounds even with voice and buzz both off. */
      if (!this.stretchBeeped && TimerEngine.finalStretch(this.intervalTotal, this.intervalRemaining)) {
        this.stretchBeeped = true;
        this.playBeep(FINAL_STRETCH_FREQ, FINAL_STRETCH_DURATION, 'sine', 0.5);
      }
      /* The countdown: three short ticks then a held tone, each one also
         flashing the frame around the stage. */
      const tick = TimerEngine.countdownTick(this.intervalRemaining, this.lastCountdownTick);
      if (tick !== null) {
        this.lastCountdownTick = tick;
        this.playBeep(
          tick === 1 ? COUNTDOWN_LONG_FREQ : COUNTDOWN_TICK_FREQ,
          tick === 1 ? COUNTDOWN_LONG_DURATION : COUNTDOWN_TICK_DURATION,
          'sine',
          TICK_VOLUME
        );
      }
    },

    /* Tick the start cue. Same four-cue shape as an interval's close: the
       held tone starts at one second left and ends on the first interval. */
    advanceLeadIn() {
      if (this.status !== 'GET_READY' || this.leadInEndsAt === null) return;
      this.leadInRemaining = Math.max(0, (this.leadInEndsAt - Date.now()) / 1000);
      const tick = TimerEngine.countdownTick(this.leadInRemaining, this.lastCountdownTick);
      if (tick !== null) {
        this.lastCountdownTick = tick;
        this.playBeep(
          tick === 1 ? COUNTDOWN_LONG_FREQ : COUNTDOWN_TICK_FREQ,
          tick === 1 ? COUNTDOWN_LONG_DURATION : COUNTDOWN_TICK_DURATION,
          'sine',
          TICK_VOLUME
        );
      }
      if (this.leadInRemaining <= 0) this.beginRunning();
    },

    tick() {
      if (this.status !== 'RUNNING' && this.status !== 'GET_READY') return;
      this.advance();
      if (this.status !== 'RUNNING' && this.status !== 'GET_READY') return;
      this.rafId = requestAnimationFrame(() => this.tick());
    },

    /* Announce each interval as it starts. A named interval is spoken when
       voice is on; an interval with no label gets the one fixed cue tone we
       chose (nothing about it is user-selectable anymore). */
    onIntervalChange(idx: number) {
      this.announcedIntervalIndex = idx;
      this.intervalIndex = idx;
      /* A new interval's final stretch hasn't been announced yet. */
      this.stretchBeeped = false;
      this.lastCountdownTick = null;
      const iv = this.session.intervals[idx];
      const label = (iv?.label || '').trim();

      if (this.announce.voice && label) {
        this.speak(label);
      } else if (!label) {
        this.playBeep(UNNAMED_CUE_FREQ, 130, 'sine', UNNAMED_CUE_VOLUME);
      }
      if (this.announce.vibrate && navigator.vibrate) navigator.vibrate(40);
      this.lastSpokenMinute = Math.ceil(this.intervalTotal / 60);
    },

    /* Announce minute marks only inside intervals >= 60s. */
    checkMinuteMark(intervalRemaining: number) {
      const minutes = TimerEngine.minuteMark(
        this.intervalTotal,
        intervalRemaining,
        this.lastSpokenMinute
      );
      if (minutes === null) return;

      this.lastSpokenMinute = minutes;
      if (this.announce.voice) {
        const label = minutes === 1
          ? '1 minute remaining'
          : `${minutes} minutes remaining`;
        this.speak(label);
      }
      this.playBeep(800, 150, 'sine', 0.4);
      if (this.announce.vibrate && navigator.vibrate) navigator.vibrate(50);
    },

    complete() {
      this.intervalRemaining = 0;
      this.sessionRemaining = 0;
      this.status = 'IDLE';
      cancelAnimationFrame(this.rafId ?? 0);
      this.rafId = null;
      this.heartbeat.stop();
      this.stopWakeLock();
      this.view = 'library';
      this.leadInEndsAt = null;
      this.leadInRemaining = 0;

      if (this.announce.voice) this.speak('Time is up!');
      this.playBeep(520, 160, 'sine', 0.5);
      this.playBeep(780, 180, 'sine', 0.5);
      if (this.announce.vibrate && navigator.vibrate) {
        navigator.vibrate([120, 80, 120, 80, 240]);
      }
    },

    /* --- Presets & configuration -------------------------------------- */
    /* Open the edit view with a fresh draft. */
    openEdit() {
      if (this.status === 'RUNNING' || this.status === 'GET_READY') return;
      this.returnView = this.view;
      this.newDraft();
      this.view = 'edit';
    },

    /* Reset the draft form to a blank preset. */
    newDraft() {
      this.draftPresetId = 'new';
      this.draftName = '';
      this.draftCategory = 'Other';
      this.draftIntervals = [{ id: nextDraftId(), seconds: 60, label: '' }];
    },

    /* Open the config editor pre-loaded with an existing preset. User
       presets edit in place; built-ins are read-only, so editing one forks
       it into a new user copy (draftPresetId stays 'new'). The draft rows
       are the preset's already-expanded finite sequence. */
    openConfigFor(id: string) {
      const preset = this.presets.find((p) => p.id === id);
      if (!preset) {
        this.newDraft();
        return;
      }
      const isBuiltin = BUILTIN_IDS.has(id);
      this.draftPresetId = isBuiltin ? 'new' : id;
      this.draftName = preset.name;
      this.draftCategory = preset.category;
      this.draftIntervals = preset.intervals.map((iv) => ({
        id: nextDraftId(),
        seconds: iv.seconds,
        label: iv.label,
        ...(iv.kind ? { kind: iv.kind } : {}),
      }));
      this.view = 'edit';
    },

    draftIntervalAdjust(index: number, delta: number) {
      const iv = this.draftIntervals[index];
      if (!iv) return;
      const cur = Number.isFinite(iv.seconds) ? iv.seconds : 60;
      iv.seconds = Math.max(5, cur + delta);
    },

    addDraftInterval() {
      this.draftIntervals.push({ id: nextDraftId(), seconds: 60, label: '' });
    },

    /* Quick-add a rest interval after the current row's work, defaulting to
       the same length as the work that precedes it so a work/rest pair reads
       naturally. Falls back to 30s for a blank first row. */
    addDraftRestAfter(index: number) {
      const anchor = this.draftIntervals[index];
      const seconds = Math.max(5, anchor?.seconds ? anchor.seconds : 30);
      this.draftIntervals.splice(index + 1, 0, {
        id: nextDraftId(),
        seconds,
        label: 'rest',
        kind: 'rest',
      });
    },

    addDraftRest() {
      const last = this.draftIntervals[this.draftIntervals.length - 1];
      const seconds = Math.max(5, last?.seconds ? last.seconds : 30);
      this.draftIntervals.push({
        id: nextDraftId(),
        seconds,
        label: 'rest',
        kind: 'rest',
      });
    },

    removeDraftInterval(index: number) {
      this.draftIntervals.splice(index, 1);
      if (!this.draftIntervals.length) {
        this.draftIntervals.push({ id: nextDraftId(), seconds: 60, label: '' });
      }
    },

    setDraftKind(index: number, kind: IntervalKind) {
      const iv = this.draftIntervals[index];
      if (!iv) return;
      /* Rest is stored explicitly; work is the default, so a toggle back to
         work drops the field entirely. */
      if (kind === 'work') {
        delete iv.kind;
      } else {
        iv.kind = 'rest';
      }
    },

    /* --- Round builder ------------------------------------------------ */
    /* Author "X rounds of N-s work + M-s rest" by writing every round's
       intervals into the draft. The stored preset is the fully-expanded
       finite sequence — nothing is kept as a compact tiling unit. */
    buildRounds() {
      this.draftIntervals = roundPlan(
        this.draftRoundWork,
        this.draftRoundRest,
        this.draftRounds
      ).intervals.map((iv) => ({ id: nextDraftId(), ...iv }));
    },

    get roundSummary() {
      const { work, rest, rounds } = roundPlan(
        this.draftRoundWork,
        this.draftRoundRest,
        this.draftRounds
      );
      const total = rounds * (work + rest);
      return `${rounds} × (${work}s work${rest > 0 ? ` + ${rest}s rest` : ''}) = ${TimerEngine.formatClock(total)}`;
    },

    savePreset() {
      const intervals = this.draftIntervals.map((iv) => ({
        seconds: Number.isFinite(+iv.seconds)
          ? Math.max(5, Math.round(iv.seconds))
          : 60,
        label: (iv.label || '').trim(),
        ...(iv.kind === 'rest' ? { kind: iv.kind } : {}),
      }));

      const sum = intervals.reduce((acc, iv) => acc + iv.seconds, 0);
      const name = (this.draftName || '').trim() || `${Math.round(sum / 60)} min`;
      const category = (this.draftCategory || '').trim() || 'Other';

      if (this.draftPresetId !== 'new') {
        this.savedPresets = this.savedPresets.map((p) =>
          p.id === this.draftPresetId
            ? { id: p.id, name, category, intervals }
            : p
        );
        this.applyPreset(this.draftPresetId);
      } else {
        const id = `c-${Date.now()}`;
        this.savedPresets = [
          ...this.savedPresets,
          { id, name, category, intervals },
        ];
        this.applyPreset(id);
      }
      this.persistPresets();
      this.view = 'timer';
    },

    /* In-app delete confirmation (replaces the native window.confirm so the
       flow matches the rest of the UI and stays keyboard-accessible). */
    askDelete(id: string) {
      this.deleteTarget = id;
      this.$nextTick(() => {
        (this.$root as HTMLElement).querySelector<HTMLButtonElement>('.confirm-delete')?.focus();
      });
    },

    cancelDelete() {
      this.deleteTarget = null;
    },

    confirmDelete() {
      const id = this.deleteTarget;
      if (!id) return;

      const wasActive = this.session.presetId === id;
      this.savedPresets = this.savedPresets.filter((p) => p.id !== id);
      this.persistPresets();
      this.deleteTarget = null;

      if (wasActive && this.presets.length) {
        this.applyPreset(this.presets[0].id);
      } else if (wasActive) {
        this.reset();
      }
    },

    persistPresets() {
      localStorage.setItem('timer-presets', JSON.stringify(this.savedPresets));
    },

    /* Flip one announcement preference and keep it for next time. */
    setAnnounce(key: keyof AnnounceSettings, on: boolean) {
      this.announce[key] = on;
      localStorage.setItem('timer-announce', JSON.stringify(this.announce));
    },

    /* --- Import / export --------------------------------------------- */
    /* Copy the whole preset collection as pretty JSON, so a routine moves
       between devices by paste. Falls back to execCommand on http (clipboard
       API needs a secure context). */
    async copyPresets() {
      const json = JSON.stringify(this.savedPresets, null, 2);
      try {
        await navigator.clipboard.writeText(json);
      } catch {
        const ta = document.createElement('textarea');
        ta.value = json;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      this.copiedPresets = true;
    },

    /* Parse and append whatever was pasted: a single preset object or an
       array of them. Invalid entries are dropped via parsePreset. */
    async importPresets() {
      this.importError = '';
      let parsed: unknown;
      try {
        parsed = JSON.parse(this.importText);
      } catch {
        this.importError = 'That is not valid JSON.';
        return;
      }
      const list = Array.isArray(parsed) ? parsed : [parsed];
      /* Only accept well-formed preset shapes; parsePreset returns null for
         arbitrary JSON junk, so nothing gets fabricated. */
      const incoming = list
        .map(parsePreset)
        .filter((p): p is Preset => p !== null);
      if (!incoming.length) {
        this.importError = 'No valid presets found in that JSON.';
        return;
      }
      this.savedPresets = [
        ...this.savedPresets,
        ...incoming.map((p, i) => ({
          ...p,
          id: `c-${Date.now()}-${i}`,
        })),
      ];
      this.persistPresets();
      this.importText = '';
      this.importOpen = false;
      this.copiedPresets = false;
    },

    /* --- Audio --------------------------------------------------------- */
    /* A page on iOS gets its Web Audio routed through the ambient audio
       category unless it asks for playback, and ambient is hard-muted by the
       Ring/Silent switch. The speech synthesiser is not routed that way, so
       losing that bet has a precise symptom: the voice announces every
       interval while the timer's own tones stay silent. An interval timer's
       cues are the app, so claim playback for as long as a session runs.
       iOS 16.4+; a no-op everywhere else. */
    claimAudioSession() {
      const session = (navigator as AudioSessionNavigator).audioSession;
      if (!session) return;
      try {
        /* WebKit dedups the category and caches it in the web process, so
           re-asserting an unchanged 'playback' is a no-op — and a cache left
           stale by a GPU-process relaunch pins the tab to muted ambient while
           AudioContext.state still reads 'running' (WebKit bug 323104).
           Cycling through ambient first forces the real re-arm; on a healthy
           stack it costs one redundant IPC. */
        if (session.type === 'playback') session.type = 'ambient';
        session.type = 'playback';
      } catch {
        /* Unknown value or a locked session — keep the platform default. */
      }
    },

    /* Hand the audio route back once nothing is running, so an idle tab is
       not the reason the user's music is interrupted. */
    releaseAudioSession() {
      const session = (navigator as AudioSessionNavigator).audioSession;
      if (!session) return;
      try {
        session.type = 'auto';
      } catch {
        /* Nothing to release. */
      }
    },

    /* The tone context, created on demand. A context that is not running
       freezes currentTime, so scheduling against it puts the tone in the
       past and nothing sounds. iOS hands a context back as 'suspended' after
       backgrounding or an interruption (a call, Siri, the speech synth), so
       watch for that and resume it — a page that has been tapped once may do
       that from a timer. */
    toneContext(): AudioContext | null {
      try {
        const webkitWindow = window as WebkitWindow;
        const Ctx = window.AudioContext || webkitWindow.webkitAudioContext;
        if (!Ctx) return null;
        if (!this.audioCtx || this.audioCtx.state === 'closed') {
          const ctx = new Ctx();
          ctx.addEventListener('statechange', () => {
            if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
          });
          this.audioCtx = ctx;
        }
        return this.audioCtx;
      } catch (err) {
        console.warn('Audio failed:', err);
        return null;
      }
    },

    /* Prime Web Audio on a user gesture: a context born outside one starts
       suspended and its currentTime stays frozen, so later beeps scheduled
       against it never sound. A one-sample silent buffer unlocks iOS too. */
    unlockAudio() {
      this.claimAudioSession();
      const ctx = this.toneContext();
      if (!ctx) return;
      try {
        if (ctx.state !== 'running') {
          void ctx.resume().catch((err) => console.warn('Audio failed:', err));
        }
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, 22050);
        src.connect(ctx.destination);
        src.start(ctx.currentTime);
      } catch (err) {
        console.warn('Audio failed:', err);
      }
    },

    playBeep(freq: number, duration: number, type: OscillatorType = 'sine', volume = 0.5) {
      const ctx = this.toneContext();
      if (!ctx) return;

      const schedule = () => {
        try {
          if (ctx.state === 'closed') return;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const t = ctx.currentTime;

          osc.type = type;
          osc.frequency.value = freq;

          gain.gain.setValueAtTime(volume, t);
          gain.gain.exponentialRampToValueAtTime(0.001, t + duration / 1000);

          osc.connect(gain).connect(ctx.destination);
          osc.start(t);
          osc.stop(t + duration / 1000);
        } catch (err) {
          console.warn('Audio failed:', err);
        }
      };

      /* A running context is scheduled synchronously: the countdown's ticks
         are a second apart and a promise hop per cue is both late and one
         more way to drop one. */
      if (ctx.state === 'running') {
        schedule();
        return;
      }
      /* Suspended, or the iOS-only 'interrupted' state (a call, Siri, or the
         speech synthesiser holding the session): resume first, then schedule
         against the clock's new currentTime so the tone lands in the future
         instead of the past. */
      void ctx.resume().then(schedule).catch((err) => console.warn('Audio failed:', err));
    },

    /* --- Voice --------------------------------------------------------- */
    speak(text: string) {
      try {
        if (!('speechSynthesis' in window)) return;
        const synth = window.speechSynthesis;
        const utter = new SpeechSynthesisUtterance(text);
        utter.rate = 0.95;
        utter.pitch = 1;
        synth.speak(utter);
      } catch (err) {
        console.warn('Speech failed:', err);
      }
    },

    /* --- Wake lock ----------------------------------------------------- */
    async requestWakeLock() {
      try {
        if (!('wakeLock' in navigator) || this.wakeLock) return;
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        });
      } catch (err) {
        // Unsupported or denied — non-fatal, timer keeps running.
        this.wakeLock = null;
      }
    },

    async stopWakeLock() {
      try {
        if (this.wakeLock) {
          await this.wakeLock.release();
          this.wakeLock = null;
        }
      } catch (err) {
        this.wakeLock = null;
      }
    },

    /* --- Theme --------------------------------------------------------- */
    toggleTheme() {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('timer-theme', this.theme);
      this.applyTheme();
    },

    applyTheme() {
      const root = document.documentElement;
      root.classList.toggle('dark', this.theme === 'dark');
      root.classList.toggle('light', this.theme === 'light');
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', this.theme === 'dark' ? '#0B0C10' : '#F9F9FB');
    },
  };
}

/** The Alpine component's full reactive surface: state, getters and methods. */
export type TimerApp = AlpineComponent<TimerAppState>;

type TimerAppState = {
  session: Session;
  sessionRemaining: number;
  intervalIndex: number;
  intervalTotal: number;
  intervalRemaining: number;
  announcedIntervalIndex: number | null;
  stretchBeeped: boolean;
  lastCountdownTick: number | null;
  status: TimerStatus;
  rafId: number | null;
  heartbeat: HeartbeatController;
  startTimestamp: number | null;
  baseElapsed: number;
  leadInEndsAt: number | null;
  leadInRemaining: number;
  lastSpokenMinute: number | null;
  wakeLock: WakeLockSentinel | null;
  theme: Theme;
  savedPresets: Preset[];
  view: View;
  returnView: View;
  categoryFilter: string;
  rundownOpen: boolean;
  draftPresetId: string;
  draftName: string;
  draftCategory: string;
  draftIntervals: DraftInterval[];
  draftRoundWork: number;
  draftRoundRest: number;
  draftRounds: number;
  announce: AnnounceSettings;
  deleteTarget: string | null;
  copiedPresets: boolean;
  importOpen: boolean;
  importText: string;
  importError: string;
  audioCtx: AudioContext | null;

  /* Getters (readonly, reactively bound). */
  readonly displayTime: string;
  readonly clockIsLong: boolean;
  readonly sessionDisplay: string;
  readonly sessionTotalDisplay: string;
  readonly currentInterval: Interval | undefined;
  readonly isRestNow: boolean;
  readonly sessionKinds: { work: number; rest: number };
  readonly sessionKindsText: string;
  readonly intervalCaption: string;
  readonly clockColor: string;
  readonly patternIndex: number;
  readonly patternStrip: PatternSegment[];
  readonly patternStripCaption: string;
  readonly sessionPercent: number;
  readonly playLabel: string;
  readonly sessionMode: boolean;
  readonly draftStrip: StripSegment[];
  readonly nextLabel: string;
  readonly stagePulse: string;
  readonly intervalProgress: string;
  readonly presets: Preset[];
  readonly categories: string[];
  readonly presetGroups: { category: string; presets: Preset[] }[];
  readonly activePresetId: string | null;
  readonly roundSummary: string;

  /* Methods. */
  init(): void;
  updateIntervalFromElapsed(elapsed: number): void;
  segColor(hue: number, kind?: IntervalKind): { base: string; fill: string; future: string };
  segStyle(seg: PatternSegment, i: number): Record<string, string | number>;
  miniStrip(preset: { intervals: Interval[] }): StripSegment[];
  miniSegStyle(seg: StripSegment, i: number): Record<string, string>;
  rundownLabel(iv: Interval, i: number): string;
  rundownDotStyle(iv: Interval, i: number): Record<string, string>;
  togglePlay(): void;
  start(): void;
  beginLeadIn(): void;
  beginRunning(): void;
  pause(): void;
  skip(): void;
  reset(): void;
  applyPreset(id: string): void;
  advance(): void;
  advanceLeadIn(): void;
  tick(): void;
  onIntervalChange(idx: number): void;
  checkMinuteMark(intervalRemaining: number): void;
  complete(): void;
  openEdit(): void;
  newDraft(): void;
  openConfigFor(id: string): void;
  draftIntervalAdjust(index: number, delta: number): void;
  addDraftInterval(): void;
  addDraftRestAfter(index: number): void;
  addDraftRest(): void;
  removeDraftInterval(index: number): void;
  setDraftKind(index: number, kind: IntervalKind): void;
  buildRounds(): void;
  savePreset(): void;
  askDelete(id: string): void;
  cancelDelete(): void;
  confirmDelete(): void;
  persistPresets(): void;
  isBuiltin(id: string): boolean;
  presetCategory(preset: { category?: string }): string;
  presetMinutes(preset: { intervals: Interval[] }): number;
  setFilter(cat: string): void;
  setAnnounce(key: keyof AnnounceSettings, on: boolean): void;
  copyPresets(): Promise<void>;
  importPresets(): Promise<void>;
  unlockAudio(): void;
  claimAudioSession(): void;
  releaseAudioSession(): void;
  toneContext(): AudioContext | null;
  playBeep(freq: number, duration: number, type?: OscillatorType, volume?: number): void;
  speak(text: string): void;
  requestWakeLock(): Promise<void>;
  stopWakeLock(): Promise<void>;
  toggleTheme(): void;
  applyTheme(): void;
};

document.addEventListener('alpine:init', () => {
  Alpine.data('timerApp', timerApp);
});

Alpine.start();
