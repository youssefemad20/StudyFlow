/**
 * StudyFlow – Dashboard Page
 * window.dashboardUI
 */
(function () {
  'use strict';

  let _clockInterval = null;
  let _renderedDate = null;

  const t = (key, vars) => (window.i18n && window.i18n.t(key, vars)) || key;

  /* ─── Greeting ─── */
  function greeting(name) {
    const h = new Date().getHours();
    let key;
    if (h < 12)      key = 'dashboard.goodMorning';
    else if (h < 17) key = 'dashboard.goodAfternoon';
    else             key = 'dashboard.goodEvening';
    const safeName = window.components && window.components.escapeHtml
      ? window.components.escapeHtml(name || t('dashboard.friend'))
      : (name || t('dashboard.friend'));
    return t(key).replace('{name}', safeName);
  }

  /* ─── Motivating messages (rotation) ─── */
  const MOTIVATIONS = [
    'dashboard.motivation1',
    'dashboard.motivation2',
    'dashboard.motivation3',
    'dashboard.motivation4',
  ];
  function motivationText() {
    return t(MOTIVATIONS[new Date().getDay() % MOTIVATIONS.length]);
  }

  /* ─── Today's day key ─── */
  const DAY_KEYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  function todayKey() { return DAY_KEYS[new Date().getDay()]; }
  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  /* ─── Collect today's timeline events ─── */
  function todayEvents(data) {
    const day = todayKey();
    const events = [];

    // School schedule (recurring occurrences)
    (window.state && window.state._getSchoolOccurrences
      ? window.state._getSchoolOccurrences(todayISO(), data)
      : []).forEach(school => {
      events.push({
        type: 'school',
        id: school.id,
        occurrenceDate: todayISO(),
        label: school.label || t('dashboard.school'),
        start: school.start || '08:00',
        end: school.end || '14:00',
        color: 'var(--color-primary)',
      });
    });

    // Private lessons for today (check both data.lessons and data.privateLessons)
    const lessonKeys = new Set();
    const allLessons = [...(data.lessons || []), ...(data.privateLessons || [])].filter(lesson => {
      const key = lesson.id || `${lesson.day}|${lesson.start}|${lesson.end}|${lesson.subject || lesson.subjectId || lesson.name}`;
      if (lessonKeys.has(key)) return false;
      lessonKeys.add(key);
      return true;
    });
    const lang = (window.i18n && window.i18n.getCurrentLang && window.i18n.getCurrentLang()) || 'ar';
    allLessons.filter(l => window.state && window.state._occursOn
      ? window.state._occursOn(l, todayISO())
      : l.day === day).forEach(l => {
      const occ = window.state && window.state._occurrenceFor
        ? window.state._occurrenceFor(l, todayISO()) : l;
      const subj = (data.subjects || []).find(s => s.id === occ.subjectId || s.name === occ.subject);
      const subjName = subj ? ((window.curriculum && window.curriculum.subjectDisplayName(subj, lang)) || subj.name) : (occ.subject || 'Lesson');
      const label = occ.name || subjName;
      const color = subj ? subj.color : 'var(--color-secondary)';
      events.push({ type: 'lesson', id: occ.id, occurrenceDate: todayISO(), label, start: occ.start, end: occ.end, color });
    });

    // Hobbies for today
    (data.hobbies || []).filter(h => window.state && window.state._occursOn
      ? window.state._occursOn(h, todayISO())
      : h.day === day).forEach(h => {
      const occ = window.state && window.state._occurrenceFor
        ? window.state._occurrenceFor(h, todayISO()) : h;
      events.push({ type: 'hobby', id: occ.id, occurrenceDate: todayISO(), label: occ.name, start: occ.start, end: occ.end, color: 'var(--color-secondary)' });
    });

    // Study sessions for today
    (data.studySessions || []).filter(s => s.date === todayISO()).forEach(s => {
      const subj = (data.subjects || []).find(sub => sub.id === s.subjectId);
      const subjName = subj ? ((window.curriculum && window.curriculum.subjectDisplayName(subj, lang)) || subj.name) : (t('exams.studyPlan') || 'Study Session');
      events.push({
        type: 'study',
        id: s.id,
        occurrenceDate: todayISO(),
        label: `📖 ${subjName}`,
        start: s.start,
        end: s.end,
        color: subj ? subj.color : 'var(--color-primary)'
      });
    });

    // Drop malformed events and sort by start time
    return events
      .filter(ev => typeof ev.start === 'string' && /^\d{1,2}:\d{2}$/.test(ev.start))
      .sort((a, b) => a.start.localeCompare(b.start));
  }

  /* ─── Next-up: nearest event starting within 2 hours ─── */
  function nextUpEvent(events) {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    return events.find(ev => {
      if (typeof ev.start !== 'string') return false;
      const [h, m] = ev.start.split(':').map(Number);
      if (!Number.isFinite(h) || !Number.isFinite(m)) return false;
      const evMins = h * 60 + m;
      return evMins > nowMins && evMins - nowMins <= 120;
    }) || null;
  }

  /* ─── Countdown label ─── */
  function countdown(startHHMM) {
    const now = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const [h, m] = startHHMM.split(':').map(Number);
    const diff = h * 60 + m - nowMins;
    if (diff <= 0) return t('dashboard.now');
    if (diff < 60) return `${diff} ${t('dashboard.minutesAway')}`;
    const hrs = Math.floor(diff / 60);
    const mins = diff % 60;
    return `${hrs}h ${mins}m ${t('dashboard.away')}`;
  }

  /* ─── Days until date ─── */
  function daysUntil(isoDate) {
    const serial = dateStr => {
      const [year, month, day] = dateStr.split('-').map(Number);
      return Date.UTC(year, month - 1, day) / 86400000;
    };
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return serial(isoDate) - serial(today);
  }

  /* ─── Streak ─── */
  function getStreak(data) {
    return (data.streaks && data.streaks.current) || 0;
  }

  /* ─── Full render ─── */
  function render() {
    // Clear clock interval if re-rendering
    if (_clockInterval) { clearInterval(_clockInterval); _clockInterval = null; }
    _renderedDate = todayISO();

    const data = (window.storage && window.storage.getAll()) || {};
    const profile = data.profile || {};

    // Fresh install CTA
    if (!profile.onboardingDone) {
      renderCTA();
      return;
    }

    const name     = profile.name || '';
    const events   = todayEvents(data);
    const nextUp   = nextUpEvent(events);
    const streak   = getStreak(data);
    const iso      = todayISO();

    // Today's tasks (due today, not done) — includes recurring occurrences
    const tasks = (data.tasks || []).filter(task => {
      const rule = window.recurrence ? window.recurrence.normalizeRecurrence(task) : null;
      if (rule && rule.freq !== 'none') {
        return window.recurrence.occursOn(task, iso) && !(task.completedDates || {})[iso];
      }
      return task.date === iso && !task.done;
    });
    // Upcoming exams (sorted by date, not past)
    const exams = (data.exams || [])
      .filter(e => daysUntil(e.date) >= 0)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 5);

    const lang = (window.i18n && window.i18n.getCurrentLang && window.i18n.getCurrentLang()) || 'ar';
    const dateLabel = new Date().toLocaleDateString('ar-EG',
      { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });

    const main = document.getElementById('main-content') || document.getElementById('app');
    if (!main) return;

    main.innerHTML = `
      <div class="max-w-2xl mx-auto px-4 py-6 space-y-5 pb-24 md:pb-6">

        <!-- Header -->
        <div class="flex items-start justify-between">
          <div>
            <h1 class="text-2xl font-bold text-gray-900 dark:text-white" id="dash-greeting">${greeting(name)}</h1>
            <p class="text-sm text-gray-500 dark:text-gray-400 mt-0.5" id="dash-date">${dateLabel}</p>
          </div>
          <div class="flex items-center gap-3">
            <button id="dash-settings-btn"
              title="${t('nav.settings') || 'الإعدادات'}"
              class="p-2 rounded-xl border border-[var(--border-color)] bg-white dark:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-primary hover:border-primary transition-colors shadow-xs"
              aria-label="${t('nav.settings') || 'الإعدادات'}">
              <svg class="app-icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="3"></circle>
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
              </svg>
            </button>
            <div class="text-end">
              <span class="text-2xl font-mono font-bold text-[var(--color-primary)] dark:text-[var(--color-cream)]" id="dash-clock">--:--</span>
            </div>
          </div>
        </div>

        <!-- AI Assistant Banner Card -->
        <div class="card p-4.5 bg-gradient-to-r from-primary-50 via-white to-accent-50 dark:from-brown-800 dark:via-brown-800 dark:to-brown-750 border-2 border-primary-200 dark:border-primary-800 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5">
          <div class="flex items-center gap-3">
            <div class="w-11 h-11 rounded-2xl bg-gradient-to-tr from-primary to-accent flex items-center justify-center text-white text-xl shadow-md flex-shrink-0">
              ✨
            </div>
            <div>
              <h2 class="font-display font-bold text-base text-brown-900 dark:text-cream-50 flex items-center gap-2">
                <span>${t('ai.title') || 'المساعد الذكي'}</span>
                <span class="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-primary text-white font-bold tracking-wider">AI</span>
              </h2>
              <p class="text-xs text-brown-600 dark:text-brown-300 mt-0.5">${t('ai.subtitle') || 'تخطيط المذاكرة الذكي وتحويل النصوص إلى مهام'}</p>
            </div>
          </div>
          <button id="dash-ai-btn" class="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-primary to-accent hover:from-primary-hover hover:to-accent-hover text-white font-display font-bold text-xs shadow-md flex items-center justify-center gap-1.5 transition-all hover:scale-105 active:scale-95 flex-shrink-0">
            <span>✨</span>
            <span>${t('ai.openPlanner') || 'فتح المساعد الذكي'}</span>
          </button>
        </div>

        <!-- Streak card (Solid warm orange accent, flat & crisp) -->
        <div class="card text-white p-4 flex items-center gap-4 border shadow-sm" style="background-color:rgb(var(--warm-orange-700));border-color:rgb(var(--warm-orange-800))">
          <span class="text-4xl streak-flame">🔥</span>
          <div class="flex-1">
            <div class="text-xl font-bold font-display text-white">${streak}
${t('dashboard.dayStreak')}</div>
            <div class="text-sm text-white">${motivationText()}</div>
          </div>
        </div>

        <!-- Next up -->
        ${nextUp ? `
        <div class="card p-4 border-l-4 shadow-xs" style="border-inline-start-color:${nextUp.color}">
          <div class="text-xs font-semibold text-[var(--text-muted)] dark:text-[var(--text-muted)] uppercase tracking-wide mb-1">${t('dashboard.nextUp')}</div>
          <div class="flex items-center gap-3">
            <div class="flex-1">
              <div class="font-semibold text-[var(--text-base)] dark:text-[var(--color-cream)]">${nextUp.label}</div>
              <div class="text-sm text-[var(--text-muted)] dark:text-[var(--text-muted)]">${window.components.formatTimeRange(nextUp.start, nextUp.end)}</div>
            </div>
            <span class="px-3 py-1 rounded-md text-xs font-bold text-white shadow-xs" style="background:${nextUp.color}">${countdown(nextUp.start)}</span>
          </div>
        </div>` : ''}

        <!-- Today's schedule -->
        <div class="card p-4 shadow-xs">
          <h2 class="text-sm font-semibold font-display text-[var(--text-base)] dark:text-[var(--color-cream)] mb-3">${t('dashboard.todaySchedule')}</h2>
          ${events.length === 0
            ? `<p class="text-sm text-[var(--text-muted)] dark:text-[var(--text-muted)] italic">${t('dashboard.noEventsToday')}</p>`
            : `<ol class="relative border-l-2 border-[var(--border-color)] dark:border-[var(--border-color)] ml-2 space-y-3">
                ${events.map(ev => `
                  <li class="ml-4 ${ev.id ? 'cursor-pointer hover:bg-[var(--bg-muted)] rounded-lg' : ''}"
                      ${ev.id ? `data-id="${ev.id}" data-type="${ev.type}" data-date="${ev.occurrenceDate || ''}" onclick="scheduleUI._onCardClick(this)"` : ''}>
                    <span class="absolute -left-[9px] flex h-4 w-4 rounded-full ring-2 ring-white dark:ring-[var(--bg-surface)]"
                          style="background:${ev.color}; top:auto;"></span>
                    <div class="flex items-center gap-2">
                      <span class="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)] w-28">${window.components.formatTimeRange(ev.start, ev.end)}</span>
                      <span class="text-sm font-medium text-[var(--text-base)] dark:text-[var(--color-cream)]">${ev.label}</span>
                      <span class="ml-auto text-xs px-2 py-0.5 rounded-md text-white font-medium" style="background:color-mix(in srgb, ${ev.color} 62%, #000)">${t(`eventType.${ev.type}`)}</span>
                    </div>
                  </li>`).join('')}
              </ol>`}
        </div>

        <!-- Tasks due today -->
        <div class="card p-4 shadow-xs">
          <h2 class="text-sm font-semibold font-display text-[var(--text-base)] dark:text-[var(--color-cream)] mb-3">${t('dashboard.tasksDueToday')}</h2>
          ${tasks.length === 0
            ? `<p class="text-sm text-[var(--text-muted)] dark:text-[var(--text-muted)] italic">${t('dashboard.noTasksToday')}</p>`
            : `<ul class="space-y-2">
                ${tasks.map(task => `
                  <li class="flex items-center gap-3 p-2 rounded-lg hover:bg-[var(--bg-muted)] dark:hover:bg-[var(--bg-muted)] transition-colors">
                    <input type="checkbox" data-task-id="${task.id}" aria-label="${t('tasks_mark_done')}"
                      class="task-checkbox w-4 h-4 rounded text-[var(--color-primary)] accent-[var(--color-primary)] cursor-pointer" />
                    <span class="flex-1 text-sm text-[var(--text-base)] dark:text-[var(--color-cream)]">${task.title}</span>
                    ${window.components ? window.components.priorityBadge(task.priority) : ''}
                    ${window.components ? window.components.subjectBadge(task.subjectId) : ''}
                  </li>`).join('')}
              </ul>`}
        </div>

        <!-- Exam countdowns -->
        ${exams.length > 0 ? `
        <div class="card p-4 shadow-xs">
          <h2 class="text-sm font-semibold font-display text-[var(--text-base)] dark:text-[var(--color-cream)] mb-3">${t('dashboard.examCountdowns')}</h2>
          <ul class="space-y-2">
            ${exams.map(exam => {
              const days = daysUntil(exam.date);
              let isDone = exam.done === true;
              if (!isDone && exam.done !== false && days === 0 && exam.time) {
                const m = /^(\d{1,2}):(\d{2})$/.exec(exam.time);
                if (m) {
                  const now = new Date();
                  if (Number(m[1]) * 60 + Number(m[2]) <= now.getHours() * 60 + now.getMinutes()) {
                    isDone = true;
                  }
                }
              }
              const urgency = isDone
                ? 'bg-emerald-600'
                : days <= 1 ? 'bg-[var(--color-primary)]' : days <= 3 ? 'bg-[var(--color-secondary)]' : 'bg-[var(--text-muted)]';
              const subj = (data.subjects || []).find(s => s.id === exam.subjectId || s.name === exam.subject);
              const subjName = subj ? ((window.curriculum && window.curriculum.subjectDisplayName(subj, lang)) || subj.name) : (exam.subject || 'Exam');
              const title = exam.title || subjName;
              const color = subj ? subj.color : 'var(--color-primary)';
              const badgeText = isDone
                ? `✓ ${t('exams_passed') || 'انتهى'}`
                : (days === 0 ? t('dashboard.today') : days === 1 ? t('dashboard.tomorrow') : `${days}d`);
              return `
                <li class="flex items-center gap-3 p-2 rounded-lg hover:bg-[var(--bg-muted)] dark:hover:bg-[var(--bg-muted)] transition-colors ${isDone ? 'opacity-70' : ''}">
                  <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background-color: ${color}"></span>
                  <div class="flex-1 min-w-0">
                    <div class="text-sm font-medium text-[var(--text-base)] dark:text-[var(--color-cream)] truncate ${isDone ? 'line-through' : ''}">${title}</div>
                    <div class="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)]">${window.components ? window.components.formatDate(exam.date) : exam.date}${exam.time ? ' · ' + window.components.formatTime(exam.time) : ''}</div>
                  </div>
                  <span class="px-2.5 py-0.5 rounded-md text-xs font-bold text-white shrink-0 ${urgency}">
                    ${badgeText}
                  </span>
                </li>`;
            }).join('')}
          </ul>
        </div>` : ''}

      </div>`;

    // Wire task checkboxes
    main.querySelectorAll('.task-checkbox').forEach(cb => {
      cb.addEventListener('change', () => {
        if (!window.storage) return;
        const id = cb.getAttribute('data-task-id');
        const all = window.storage.getAll();
        const task = (all.tasks || []).find(tk => tk.id === id);
        if (task) {
          const rule = window.recurrence ? window.recurrence.normalizeRecurrence(task) : null;
          if (rule && rule.freq !== 'none') {
            task.completedDates = { ...(task.completedDates || {}), [iso]: cb.checked };
          } else {
            task.done = cb.checked;
          }
          window.storage.saveAll(all);
          if (cb.checked) {
            const li = cb.closest('li');
            if (li) {
              li.style.opacity = '0.4';
              li.style.textDecoration = 'line-through';
            }
            window.components && window.components.showToast(t('dashboard.taskDone'), 'success');
          }
        }
      });
    });

    // Wire Settings Button
    main.querySelector('#dash-settings-btn')?.addEventListener('click', () => {
      if (window.state && typeof window.state.navigate === 'function') {
        window.state.navigate('settings');
      }
    });

    // Wire AI Assistant Banner Button -> navigate to dedicated single page
    main.querySelector('#dash-ai-btn')?.addEventListener('click', () => {
      if (window.state && typeof window.state.navigate === 'function') {
        window.state.navigate('ai');
      } else if (window.aiAssistant) {
        window.aiAssistant.open();
      }
    });

    // Render FAB
    window.components && window.components.quickAddButton();

    // Live clock
    updateClock();
    _clockInterval = setInterval(updateClock, 60000);
  }

  function updateClock() {
    const el = document.getElementById('dash-clock');
    if (!el) { clearInterval(_clockInterval); return; }
    if (_renderedDate && todayISO() !== _renderedDate) {
      render();
      return;
    }
    const now = new Date();
    const hhmm = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    el.textContent = (window.components && window.components.formatTime)
      ? window.components.formatTime(hhmm)
      : hhmm;
  }

  /* ─── Fresh install CTA ─── */
  function renderCTA() {
    const main = document.getElementById('main-content') || document.getElementById('app');
    if (!main) return;
    main.innerHTML = `
      <div class="min-h-screen flex items-center justify-center p-6">
        <div class="text-center max-w-xs">
          <img src="icons/studyflow-logo-full.svg" width="204" height="48" class="mx-auto mb-6" alt="StudyFlow" />
          <p class="text-gray-500 dark:text-gray-400 text-sm mb-8">${t('dashboard.ctaMessage')}</p>
          <button id="start-onboarding"
            class="px-8 py-3 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-semibold text-sm shadow-md transition-colors">
            🚀 ${t('dashboard.ctaButton')}
          </button>
        </div>
      </div>`;

    document.getElementById('start-onboarding')?.addEventListener('click', () => {
      if (window.state) window.state.navigate('onboarding');
    });
  }

  /* ─── Export ─── */
  window.dashboardUI = { render };
})();
