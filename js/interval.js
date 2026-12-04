(() => {
  const STORAGE_KEY = "intervalTimerSettings";
  const defaultSettings = {
    work: 30,
    rest: 15,
    rounds: 8
  };

  const elements = {
    phase: document.getElementById("timer-phase"),
    round: document.getElementById("timer-round"),
    digits: document.getElementById("timer-digits"),
    startButton: document.getElementById("start-button"),
    resetButton: document.getElementById("reset-button"),
    workInput: document.getElementById("work-input"),
    restInput: document.getElementById("rest-input"),
    roundsInput: document.getElementById("rounds-input")
  };

  const state = {
    phase: "ready",
    pausedPhase: null,
    getReadySeconds: 5,
    currentRound: 1,
    workSeconds: defaultSettings.work,
    restSeconds: defaultSettings.rest,
    rounds: defaultSettings.rounds,
    remainingMs: defaultSettings.work * 1000,
    deadline: 0,
    cuesPlayed: new Set(),
    wakeLock: null
  };

  let timerId = null;
  let audioContext = null;

  function readSettings() {
    return {
      work: clampInteger(elements.workInput.value, 1, 3600),
      rest: clampInteger(elements.restInput.value, 0, 3600),
      rounds: clampInteger(elements.roundsInput.value, 1, 99)
    };
  }

  function clampInteger(value, min, max) {
    const number = Number.parseInt(value, 10);
    return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : min;
  }

  function loadSettings() {
    let settings = null;

    try {
      settings = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch (_) {
      settings = null;
    }

    const work = settings && Number.isInteger(settings.work)
      ? Math.min(3600, Math.max(1, settings.work))
      : defaultSettings.work;
    const rest = settings && Number.isInteger(settings.rest)
      ? Math.min(3600, Math.max(0, settings.rest))
      : defaultSettings.rest;
    const rounds = settings && Number.isInteger(settings.rounds)
      ? Math.min(99, Math.max(1, settings.rounds))
      : defaultSettings.rounds;

    elements.workInput.value = work;
    elements.restInput.value = rest;
    elements.roundsInput.value = rounds;
    state.workSeconds = work;
    state.restSeconds = rest;
    state.rounds = rounds;
    state.remainingMs = work * 1000;
  }

  function saveSettings(settings) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (_) {
      // Storage may be unavailable in private or restricted browser contexts.
    }
  }

  function validateSettings() {
    const values = readSettings();
    let valid = true;

    const checks = [
      [elements.workInput, values.work, 1, 3600],
      [elements.restInput, values.rest, 0, 3600],
      [elements.roundsInput, values.rounds, 1, 99]
    ];

    checks.forEach(([input, value, min, max]) => {
      const invalid = input.value.trim() === "" ||
        Number.parseInt(input.value, 10) !== value ||
        value < min ||
        value > max;
      if (invalid) {
        valid = false;
      }
    });

    if (valid) {
      state.workSeconds = values.work;
      state.restSeconds = values.rest;
      state.rounds = values.rounds;
      saveSettings(values);
    }
    return valid;
  }

  function formatTime(milliseconds) {
    const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${String(seconds).padStart(2, "0")}`;
  }

  function updateDisplay() {
    const labels = {
      ready: "Ready",
      getReady: "Get Ready",
      work: "Work",
      rest: "Rest",
      paused: "Paused",
      complete: "Complete"
    };

    const startButtonLabel = {
      ready: "Start",
      getReady: "Pause",
      work: "Pause",
      rest: "Pause",
      paused: "Resume",
      complete: "Restart"
    };

    elements.round.textContent = state.phase === "complete"
      ? `Finished ${state.rounds} rounds`
      : `Round ${state.currentRound} of ${state.rounds}`;
    elements.phase.textContent = labels[state.phase];
    elements.digits.textContent = state.phase === "complete" ? "0:00" : formatTime(state.remainingMs);
    elements.startButton.textContent = startButtonLabel[state.phase];
  }

  function setSettingsDisabled(disabled) {
    [elements.workInput, elements.restInput, elements.roundsInput].forEach(input => {
      input.disabled = disabled;
    });
  }

  function initializeAudio() {
    if (!audioContext) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioContext = new AudioContext();
    }
    if (audioContext && audioContext.state === "suspended") {
      audioContext.resume();
    }
  }

  function playBeep(kind = "countdown") {
    if (!audioContext) return;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    const now = audioContext.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.value = kind === "countdown" ? 660 : kind === "work" ? 880 : 440;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + (kind === "countdown" ? 0.08 : 0.22));
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + (kind === "countdown" ? 0.09 : 0.23));
  }

  function flashCountdown() {
    elements.digits.classList.remove("is-flashing");
    void elements.digits.offsetWidth;
    elements.digits.classList.add("is-flashing");
    window.setTimeout(() => elements.digits.classList.remove("is-flashing"), 180);
  }

  function playCountdownCue(secondsRemaining) {
    if (state.cuesPlayed.has(secondsRemaining)) return;
    state.cuesPlayed.add(secondsRemaining);
    playBeep("countdown");
    flashCountdown();
  }

  async function requestWakeLock() {
    if (!("wakeLock" in navigator)) return;
    try {
      state.wakeLock = await navigator.wakeLock.request("screen");
    } catch (_) {
      state.wakeLock = null;
    }
  }

  async function releaseWakeLock() {
    if (!state.wakeLock) return;
    try {
      await state.wakeLock.release();
    } catch (_) {
      // The browser may already have released it.
    }
    state.wakeLock = null;
  }

  function resetToIdle() {
    window.clearInterval(timerId);
    timerId = null;
    releaseWakeLock();
    state.phase = "ready";
    state.pausedPhase = null;
    state.currentRound = 1;
    state.remainingMs = state.workSeconds * 1000;
    state.cuesPlayed.clear();
    setSettingsDisabled(false);
    updateDisplay();
  }

  function complete() {
    window.clearInterval(timerId);
    timerId = null;
    releaseWakeLock();
    state.phase = "complete";
    state.pausedPhase = null;
    state.remainingMs = 0;
    setSettingsDisabled(false);
    playBeep("work");
    updateDisplay();
  }

  function advancePhase() {
    const previousPhase = state.phase;

    if (state.phase === "work") {
      if (state.currentRound >= state.rounds) {
        console.log("Completing interval timer after work phase");
        complete();
        return;
      }
      if (state.restSeconds > 0) {
        state.phase = "rest";
      } else {
        state.currentRound += 1;
        state.phase = "work";
      }
    } else if (state.phase === "rest") {
      state.currentRound += 1;
      state.phase = "work";
    }

    state.remainingMs = (state.phase === "work" ? state.workSeconds : state.restSeconds) * 1000;
    state.cuesPlayed.clear();
    playBeep(previousPhase === "work" ? "rest" : "work");
  }

  function tick() {
    const now = performance.now();

    if (state.phase === "getReady") {
      state.remainingMs = Math.max(0, state.deadline - now);
      const secondsRemaining = Math.ceil(state.remainingMs / 1000);
      if (secondsRemaining <= 3 && secondsRemaining > 0) {
        playCountdownCue(secondsRemaining);
      }

      if (now >= state.deadline) {
        state.phase = "work";
        state.remainingMs = state.workSeconds * 1000;
        state.deadline = now + state.remainingMs;
        state.cuesPlayed.clear();
        playBeep("work");
      }
      updateDisplay();
      return;
    }

    if (state.phase !== "work" && state.phase !== "rest") return;

    while ((state.phase === "work" || state.phase === "rest") && now >= state.deadline) {
      const previousDeadline = state.deadline;
      advancePhase();
      if (state.phase === "complete") return;
      state.deadline = previousDeadline + state.remainingMs;
    }

    if (state.phase !== "work" && state.phase !== "rest") return;
    state.remainingMs = Math.max(0, state.deadline - now);
    const secondsRemaining = Math.ceil(state.remainingMs / 1000);
    if (secondsRemaining <= 3 && secondsRemaining > 0) {
      playCountdownCue(secondsRemaining);
    }
    updateDisplay();
  }

  function start() {
    if (!validateSettings()) return;
    initializeAudio();
    state.phase = "getReady";
    state.pausedPhase = null;
    state.currentRound = 1;
    state.remainingMs = state.getReadySeconds * 1000;
    state.deadline = performance.now() + state.remainingMs;
    state.cuesPlayed.clear();
    setSettingsDisabled(true);
    requestWakeLock();
    updateDisplay();
    timerId = window.setInterval(tick, 100);
  }

  function pause() {
    if (state.phase !== "getReady" && state.phase !== "work" && state.phase !== "rest") return;
    state.remainingMs = Math.max(0, state.deadline - performance.now());
    window.clearInterval(timerId);
    timerId = null;
    state.pausedPhase = state.phase;
    state.phase = "paused";
    releaseWakeLock();
    updateDisplay();
  }

  function resume() {
    initializeAudio();
    state.phase = state.pausedPhase;
    state.pausedPhase = null;
    state.deadline = performance.now() + state.remainingMs;
    setSettingsDisabled(true);
    requestWakeLock();
    updateDisplay();
    timerId = window.setInterval(tick, 100);
  }

  function handleStartButton() {
    if (state.phase === "getReady" || state.phase === "work" || state.phase === "rest") {
      pause();
    } else if (state.phase === "paused") {
      resume();
    } else if (state.phase === "complete") {
      resetToIdle();
      start();
    } else if (state.phase === "ready") {
      start();
    }
  }

  elements.startButton.addEventListener("click", handleStartButton);
  elements.resetButton.addEventListener("click", () => resetToIdle());

  [elements.workInput, elements.restInput, elements.roundsInput].forEach(input => {
    input.addEventListener("focus", () => {
      input.select();
    });

    input.addEventListener("change", () => {
      if (state.phase === "ready") {
        if (validateSettings()) {
          resetToIdle();
        }
      }
    });
  });

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" &&
      (state.phase === "getReady" || state.phase === "work" || state.phase === "rest")) {
      if (!state.wakeLock) requestWakeLock();
      tick();
    } else if (document.visibilityState === "hidden" &&
      (state.phase === "getReady" || state.phase === "work" || state.phase === "rest")) {
      tick();
    }
  });

  document.addEventListener("keydown", event => {
    if (event.target instanceof HTMLInputElement) return;
    if (event.code === "Space") {
      event.preventDefault();
      handleStartButton();
    } else if (event.key.toLowerCase() === "r") {
      resetToIdle();
    }
  });

  loadSettings();
  resetToIdle();
})();
