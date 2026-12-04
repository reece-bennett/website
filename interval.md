# Interval Timer Page Plan

## Goal

Create a mobile-first interval timer for HIIT workouts that remains easy to use while exercising.

## User experience

- The page opens with a large countdown and a clear work/rest state.
- Settings are for work duration, rest duration, and number of rounds.
- Start/pause and reset controls sit directly below the timer.
- The timer automatically advances between work and rest phases.
- After the final work phase, go directly to Complete without a rest phase.
- Round progress is always visible, such as "Round 2 of 8".
- Settings are disabled while the timer is running or paused and become available after reset or completion.
- Changing settings resets the timer to a ready state.
- Save valid work, rest, and round settings in browser local storage.
- Load saved settings on page startup, falling back to 30 seconds work, 15 seconds rest, and 8 rounds.
- Preserve an active workout when the browser tab is backgrounded or sleeping; use elapsed wall-clock time rather than decrementing an interval.

## Audio cues

- Play three beeps during the final three seconds before every work/rest state change.
- Flash the countdown digits at the same moment as each of the three beeps.
- Make each flash a brief, single-pulse change of the digits' opacity or accent color; do not animate the surrounding layout.
- Sync the final 3, 2, and 1-second flashes to the displayed countdown so both cues occur together.
- On state changes, distinguish the work and rest phases with a short completion tone.
- Audio is created with the Web Audio API, avoiding bundled audio assets.
- Respect browser audio policies by initializing audio only after the user presses Start.
- Provide a visible current phase and countdown as a fallback when audio is unavailable or muted.

## Controls

- Primary control: Start, then Pause when active.
- Pressing Start begins with a 5-second Ready countdown.
- Keep the phase label as "Ready" throughout the pre-countdown.
- Move into Work automatically when the pre-countdown reaches zero.
- Resume restarts the paused countdown without resetting progress.
- Reset returns to the first work phase and the configured work duration.
- On completion, show a complete state with an explicit Restart control.
- Optional keyboard support: Space starts, pauses, or resumes; R resets.

## Screen layout

```text
+----------------------------------+
| Interval Timer                   |
| Round 1 of 8                     |
|                                  |
|          WORK                    |
|          0:30                    |
|                                  |
| [ Pause ]          [ Reset ]     |
+----------------------------------+
| Work          [ 30 ] sec         |
| Rest          [ 15 ] sec         |
| Rounds        [ 8 ]              |
+----------------------------------+
```

- The timer occupies the primary visual area.
- Work and rest states use a calm, distinct visual treatment rather than flashing or harsh animation.
- Desktop uses a centered two-column layout: timer on the left and settings on the right.
- Mobile uses the stacked layout above and keeps controls near the thumb area.
- Use large, high-contrast labels and avoid relying on color alone to communicate state.

## Design direction

- Minimal and calm.
- Use warm neutral backgrounds, restrained borders, and one muted accent for active state.
- Use large tabular numerals for the countdown.
- Respect `prefers-reduced-motion`; phase transitions should not animate significantly.
- Follow the existing site's neutral color and typography conventions where practical.

## State model

Track:

- `phase`: `ready`, `getReady`, `work`, `rest`, `paused`, or `complete`
- `pausedPhase`: the active phase to restore when resuming
- `remainingSeconds`
- `currentRound`
- `workSeconds`
- `restSeconds`
- `rounds`

Phase progression:

```text
idle/work/round 1
  -> running work
  -> rest
  -> work/round 2
  -> ...
  -> complete after the final work or rest phase
```

The rules are:

- Work always starts round 1.
- Rest follows work until the configured round count is reached.
- The workout completes after the rest following the final work round.
- A zero-second rest value skips the rest phase.
- If rest is 0 and rounds > 1, advance directly to the next work round.

## Validation

- Work duration: 1-3600 seconds.
- Rest duration: 0-3600 seconds.
- Rounds: 1-99.
- Convert numeric text inputs to integer seconds on change or before starting.
- Prevent invalid values from starting; show an inline, associated error and retain the last valid setting.
- Add preset duration chips only if they do not make the main settings cluttered.

## Screen wake lock

- Request a Wake Lock while a workout is running.
- Release it on pause, completion, reset, and page visibility loss.
- Re-request it when the timer resumes or the page becomes visible, if supported.
- Gracefully ignore unsupported Wake Lock and continue using the timer normally.

## Implementation

- Add a standalone page at `html/interval.html`.
- Add page-specific styles to `css/interval.scss`
- Add timer behavior to `js/index.js` only if a shared pattern is needed; otherwise add a scoped `js/interval.js`.
- Keep timer state and countdown logic independent enough to test directly.
- The existing Gulp build automatically compiles HTML, SCSS, and JavaScript files.
- Include a fallback no-JavaScript message explaining that the timer requires JavaScript.

## Testing checklist

- Start, pause, resume, reset, and completion work across all rounds.
- Countdown remains correct after switching tabs and resuming.
- Final rest completion does not begin another work round.
- Zero rest skips rest correctly.
- Invalid settings cannot start the timer.
- Start initializes audio and does not produce browser console errors.
- Audio beeps occur at 3, 2, and 1 seconds before phase changes.
- Countdown digits flash once in sync with each of the 3, 2, and 1-second beeps.
- The countdown flash does not shift or resize any surrounding layout.
- Wake Lock is handled when unavailable or released by the browser.
- Mobile layout is usable at narrow widths and in landscape.
- Reduced-motion and keyboard-only interactions work.
