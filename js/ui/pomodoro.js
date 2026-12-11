// Pomodoro Timer UI
// Exports: window.pomodoroUI

(function () {
  'use strict';

  let timerInterval = null;
  let timeLeft = 0;
  let totalTime = 0;
  let endTime = 0;
  let isRunning = false;
  let currentPhase = 'focus'; // 'focus' | 'break'
  let selectedSubject = null;
  let sessionsToday = 0;

  // --- Audio ---
  function playBeep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      gain.gain.setValueAtTime(0.3, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.2);
      osc.start(ctx.currentTime);
      osc.stop(ctx.currentTime + 1.2);
    } catch {
      // Audio not available
    }
  }

  // --- Timer math ---
  function getSettings() {
    const s = (window.storage && storage.get('settings')) || {};
    return {
      work: (s.pomodoroWork || 25) * 60,
      breakTime: (s.pomodoroBreak || 5) * 60,
    };
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  function getCircleParams() {
    const r = 90;
    const circumference = 2 * Math.PI * r;
    return { r, circumference };
  }

  function updateCircle() {
    const svg = document.getElementById('pomo-svg-circle');
    if (!svg) return;
    const { circumference } = getCircleParams();
    const progress = totalTime > 0 ? timeLeft / totalTime : 1;
    const offset = circumference * (1 - progress);
    svg.style.strokeDashoffset = offset;
  }

  function updateDisplay() {
    const countdownEl = document.getElementById('pomo-countdown');
    if (countdownEl) countdownEl.textContent = formatTime(timeLeft);
    updateCircle();
  }

  function getTodayKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  function countTodaySessions() {
    const log = (window.storage && storage.get('pomodoroLog')) || [];
    const today = getTodayKey();
    return log.filter(e => e.date === today && e.phase === 'focus').length;
  }

  function logSession(duration) {
    if (!window.storage) return;
    const log = storage.get('pomodoroLog') || [];
    const subjects = storage.get('subjects') || [];
    const subj = subjects.find(s => s.id === selectedSubject);
    const lang = (window.i18n && i18n.currentLang) || 'en';
    const subjName = subj
      ? ((window.curriculum && window.curriculum.subjectDisplayName(subj, lang)) || subj.name)
      : (window.i18n ? i18n.t('pomodoro.noSubject') : 'No subject');
    log.push({
      id: Date.now().toString(),
      date: getTodayKey(),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      duration,
      subjectId: selectedSubject,
      subject: subjName,
      subjectColor: subj ? subj.color : 'var(--color-primary)',
      phase: currentPhase,
    });
    storage.set('pomodoroLog', log);
  }

  function showToast(msg) {
    if (window.components && components.showToast) {
      components.showToast(msg);
    } else {
      // fallback
      const tc = document.getElementById('toast-container');
      if (tc) {
        const div = document.createElement('div');
        div.className = 'fixed bottom-6 end-6 bg-[var(--color-primary)] text-white px-5 py-3 rounded-lg shadow-md z-50 transition-all';
        div.textContent = msg;
        tc.appendChild(div);
        setTimeout(() => div.remove(), 3500);
      }
    }
  }

  function onPhaseComplete() {
    playBeep();
    logSession(currentPhase === 'focus' ? getSettings().work : getSettings().breakTime);
    clearInterval(timerInterval);
    timerInterval = null;
    isRunning = false;
    endTime = 0;
    if (window.state && window.state.updateStreak) window.state.updateStreak();

    if (currentPhase === 'focus') {
      sessionsToday = countTodaySessions();
      showToast(window.i18n ? i18n.t('pomodoro.greatJob') : 'Great job! Take a break. ☕');
      currentPhase = 'break';
      timeLeft = getSettings().breakTime;
      totalTime = timeLeft;
      const settings = (window.storage && storage.get('settings')) || {};
      if (settings.autoStartBreak) {
        startTimer();
      }
    } else {
      showToast(window.i18n ? i18n.t('pomodoro.breakOver') : 'Break over! Ready to focus? 🎯');
      currentPhase = 'focus';
      timeLeft = getSettings().work;
      totalTime = timeLeft;
    }

    updatePhaseIndicator();
    updateDisplay();
    updateButtons();
    renderTodaySessions();
    updateSessionCounter();
  }

  function tick() {
    if (!isRunning) return;
    const remaining = Math.max(0, Math.round((endTime - Date.now()) / 1000));
    timeLeft = remaining;
    updateDisplay();
    if (remaining <= 0) {
      endTime = 0;
      onPhaseComplete();
    }
  }

  function startTimer() {
    if (isRunning) return;
    isRunning = true;
    if (!endTime) endTime = Date.now() + timeLeft * 1000;
    updateButtons();
    updateDisplay();
    timerInterval = setInterval(tick, 250);
    tick();
  }

  function pauseTimer() {
    if (!isRunning) return;
    isRunning = false;
    if (endTime) {
      timeLeft = Math.max(0, Math.round((endTime - Date.now()) / 1000));
    }
    endTime = 0;
    clearInterval(timerInterval);
    timerInterval = null;
    updateDisplay();
    updateButtons();
  }

  function resetTimer() {
    clearInterval(timerInterval);
    timerInterval = null;
    isRunning = false;
    endTime = 0;
    currentPhase = 'focus';
    const s = getSettings();
    timeLeft = s.work;
    totalTime = s.work;
    updatePhaseIndicator();
    updateDisplay();
    updateButtons();
  }

  function updateButtons() {
    const startBtn = document.getElementById('pomo-start');
    const pauseBtn = document.getElementById('pomo-pause');
    if (startBtn) startBtn.classList.toggle('hidden', isRunning);
    if (pauseBtn) pauseBtn.classList.toggle('hidden', !isRunning);
  }

  function updatePhaseIndicator() {
    const phaseEl = document.getElementById('pomo-phase');
    if (!phaseEl) return;
    const t = window.i18n ? i18n.t : k => k;
    phaseEl.textContent = currentPhase === 'focus' ? (t('focus') || 'Focus 🎯') : (t('break') || 'Break ☕');
    phaseEl.className = currentPhase === 'focus'
      ? 'text-xl font-bold font-display text-[var(--color-primary)] mb-2'
      : 'text-xl font-bold font-display text-[var(--color-secondary)] mb-2';
  }

  function updateSessionCounter() {
    const el = document.getElementById('pomo-session-count');
    if (!el) return;
    sessionsToday = countTodaySessions();
    el.textContent = (window.i18n ? i18n.t('pomodoro.sessionOfToday', { n: sessionsToday + 1 }) : `Session ${sessionsToday + 1} of today`);
  }

  function renderTodaySessions() {
    const container = document.getElementById('pomo-today-sessions');
    if (!container) return;
    const log = (window.storage && storage.get('pomodoroLog')) || [];
    const today = getTodayKey();
    const todaySessions = log.filter(e => e.date === today && e.phase === 'focus').reverse();

    if (todaySessions.length === 0) {
      container.innerHTML = `<p class="text-[var(--text-muted)] dark:text-[var(--text-muted)] text-sm italic text-center py-4">${window.i18n ? i18n.t('pomodoro.noSessionsToday') : 'No sessions yet today. Start your first Pomodoro!'}</p>`;
      return;
    }

    const lang = (window.i18n && i18n.currentLang) || 'en';
    const subjects = (window.storage && storage.get('subjects')) || [];
    const minLabel = window.i18n ? i18n.t('lbl_minutes') : 'min';

    container.innerHTML = todaySessions.map(s => {
      const subj = subjects.find(sub => sub.id === s.subjectId || sub.name === s.subject);
      const displayName = subj
        ? ((window.curriculum && window.curriculum.subjectDisplayName(subj, lang)) || subj.name)
        : (s.subject || (window.i18n ? i18n.t('pomodoro.noSubject') : 'No Subject'));
      return `
      <div class="flex items-center gap-3 py-2 border-b border-[var(--bg-muted)] dark:border-[var(--bg-muted)] last:border-0">
        <span class="w-3 h-3 rounded-full flex-shrink-0" style="background:${s.subjectColor || 'var(--color-primary)'}"></span>
        <span class="text-sm font-medium text-[var(--text-base)] dark:text-[var(--color-cream)] flex-1">${escHtml(displayName)}</span>
        <span class="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)]">${escHtml(s.time)}</span>
        <span class="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)]">${Math.round((s.duration || 1500) / 60)} ${minLabel}</span>
      </div>`;
    }).join('');
  }

  function escHtml(str) {
    return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function buildSubjectOptions() {
    const subjects = (window.storage && storage.get('subjects')) || [];
    const lang = (window.i18n && i18n.currentLang) || 'en';
    const noSubjText = window.i18n ? i18n.t('pomodoro.noSubject') : '— No Subject —';
    const opts = `<option value="">${escHtml(noSubjText)}</option>` +
      subjects.map(s => {
        const name = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
        return `<option value="${s.id}" ${selectedSubject === s.id ? 'selected' : ''}>${escHtml(name)}</option>`;
      }).join('');
    return opts;
  }

  function render() {
    const container = document.getElementById('main-content');
    if (!container) return;

    const s = getSettings();
    timeLeft = timeLeft || s.work;
    totalTime = totalTime || s.work;

    const { r, circumference } = getCircleParams();
    const progress = totalTime > 0 ? timeLeft / totalTime : 1;
    const offset = circumference * (1 - progress);

    const phaseLabelFocus = window.i18n ? i18n.t('focus') : 'Focus 🎯';
    const phaseLabelBreak = window.i18n ? i18n.t('break') : 'Break ☕';
    const phaseLabel = currentPhase === 'focus' ? phaseLabelFocus : phaseLabelBreak;
    const phaseClass = currentPhase === 'focus'
      ? 'text-xl font-bold font-display text-[var(--color-primary)] mb-2'
      : 'text-xl font-bold font-display text-[var(--color-secondary)] mb-2';

    sessionsToday = countTodaySessions();

    container.innerHTML = `
      <div class="max-w-lg mx-auto px-4 py-6 space-y-6">
        <!-- Header -->
        <div class="flex items-center gap-3 mb-2">
          <span class="text-3xl">⏱️</span>
          <h1 class="text-2xl font-bold font-display text-[var(--text-base)] dark:text-[var(--color-cream)]">${window.i18n ? i18n.t('pomodoro.title') : 'Pomodoro Timer'}</h1>
        </div>

        <!-- Timer Card -->
        <div class="card flex flex-col items-center py-8">
          <!-- Phase Indicator -->
          <p id="pomo-phase" class="${phaseClass}">${phaseLabel}</p>

          <!-- SVG Circle Timer -->
          <div class="relative flex items-center justify-center my-4" style="width:220px;height:220px">
            <svg width="220" height="220" class="transform -rotate-90" aria-hidden="true">
              <!-- Background track -->
              <circle cx="110" cy="110" r="${r}" fill="none"
                class="stroke-[var(--border-color)] dark:stroke-[var(--bg-muted)]" stroke-width="10"/>
              <!-- Progress arc -->
              <circle id="pomo-svg-circle" cx="110" cy="110" r="${r}" fill="none"
                class="${currentPhase === 'focus' ? 'stroke-[var(--color-primary)]' : 'stroke-[var(--color-secondary)]'}"
                stroke-width="10"
                stroke-linecap="round"
                stroke-dasharray="${circumference}"
                stroke-dashoffset="${offset}"
                style="transition: stroke-dashoffset 1s linear;"/>
            </svg>
            <!-- Countdown display (centered) -->
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <span id="pomo-countdown" class="text-5xl font-mono font-bold text-[var(--text-base)] dark:text-[var(--color-cream)] tabular-nums">${formatTime(timeLeft)}</span>
              <span id="pomo-session-count" class="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)] mt-1">${window.i18n ? i18n.t('pomodoro.sessionOfToday', { n: sessionsToday + 1 }) : `Session ${sessionsToday + 1} of today`}</span>
            </div>
          </div>

          <!-- Subject Selector -->
          <div class="w-full max-w-xs mb-4">
            <label for="pomo-subject" class="block text-sm font-medium text-[var(--text-muted)] dark:text-[var(--text-muted)] mb-1">${window.i18n ? i18n.t('pomodoro.subject') : 'Subject'}</label>
            <select id="pomo-subject" class="w-full border border-[var(--border-color)] dark:border-[var(--border-color)] rounded-lg px-3 py-2 text-sm bg-white dark:bg-[var(--bg-surface)] text-[var(--text-base)] dark:text-[var(--color-cream)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]">
              ${buildSubjectOptions()}
            </select>
          </div>

          <!-- Control Buttons -->
          <div class="flex gap-3 mt-2">
            <button id="pomo-start"
              class="px-6 py-2.5 bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-semibold rounded-lg shadow-xs transition-all focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)] ${isRunning ? 'hidden' : ''}">
              ▶ ${window.i18n ? i18n.t('pomodoro.start') : 'Start'}
            </button>
            <button id="pomo-pause"
              class="px-6 py-2.5 bg-[var(--color-secondary)] hover:bg-[var(--color-secondary-hover)] text-white font-semibold rounded-lg shadow-xs transition-all focus:outline-none focus:ring-2 focus:ring-[var(--color-secondary)] ${!isRunning ? 'hidden' : ''}">
              ⏸ ${window.i18n ? i18n.t('pomodoro.pause') : 'Pause'}
            </button>
            <button id="pomo-reset"
              class="px-6 py-2.5 bg-[var(--bg-muted)] hover:bg-[var(--border-color)] dark:bg-[var(--bg-muted)] dark:hover:bg-[var(--border-strong)] text-[var(--text-base)] dark:text-[var(--color-cream)] font-semibold rounded-lg border border-[var(--border-color)] dark:border-[var(--border-color)] shadow-xs transition-all focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]">
              ↺ ${window.i18n ? i18n.t('pomodoro.reset') : 'Reset'}
            </button>
          </div>
        </div>

        <!-- Today's Sessions -->
        <div class="card">
          <h2 class="text-base font-semibold font-display text-[var(--text-base)] dark:text-[var(--color-cream)] mb-3">📋 ${window.i18n ? i18n.t('pomodoro.todaySessions') : "Today's Sessions"}</h2>
          <div id="pomo-today-sessions">
            <p class="text-[var(--text-muted)] dark:text-[var(--text-muted)] text-sm italic text-center py-4">${window.i18n ? i18n.t('pomodoro.noSessionsToday') : 'No sessions yet today. Start your first Pomodoro!'}</p>
          </div>
        </div>
      </div>
    `;

    // Bind events
    document.getElementById('pomo-start').addEventListener('click', startTimer);
    document.getElementById('pomo-pause').addEventListener('click', pauseTimer);
    document.getElementById('pomo-reset').addEventListener('click', resetTimer);
    document.getElementById('pomo-subject').addEventListener('change', e => {
      selectedSubject = e.target.value || null;
    });

    renderTodaySessions();
    updateCircle();
  }

  window.pomodoroUI = { render };
})();
