/**
 * state.js — Central state manager for StudyFlow
 * Exports window.state
 */

(function () {
  'use strict';

  // ─── Helpers ────────────────────────────────────────────────────────────────

  /** Format a Date as "YYYY-MM-DD" in local time */
  function toDateStr(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  /** Parse "HH:MM" → minutes since midnight */
  function toMinutes(hhmm) {
    if (!hhmm) return 0;
    const [h, m] = hhmm.split(':').map(Number);
    return h * 60 + (m || 0);
  }

  /** Convert minutes since midnight → "HH:MM" */
  function fromMinutes(mins) {
    const h = Math.floor(mins / 60) % 24;
    const m = mins % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /** Day-name (lowercase English) for a Date */
  function dayName(date) {
    return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
      date.getDay()
    ];
  }

  function occursOn(item, dateStr) {
    if (!item || !dateStr) return false;
    if (window.recurrence && typeof window.recurrence.occursOn === 'function') {
      return window.recurrence.occursOn(item, dateStr);
    }
    // Legacy fallback (only used if recurrence.js failed to load).
    if ((item.recurrence || 'weekly') === 'once') return item.date === dateStr;
    const date = new Date(`${dateStr}T12:00:00`);
    if (Number.isNaN(date.getTime()) || item.day !== dayName(date)) return false;
    if (item.recurrence !== 'biweekly' || !item.startDate) return true;
    const startDate = new Date(`${item.startDate}T12:00:00`);
    if (Number.isNaN(startDate.getTime()) || date < startDate) return false;
    return Math.round((date - startDate) / 86400000) % 14 === 0;
  }

  function occurrenceFor(item, dateStr) {
    if (window.recurrence && typeof window.recurrence.occurrenceFor === 'function') {
      return window.recurrence.occurrenceFor(item, dateStr);
    }
    return { ...item, occurrenceDate: dateStr, date: dateStr };
  }

  function expandOccurrences(item, from, to, opts) {
    if (window.recurrence && typeof window.recurrence.expandOccurrences === 'function') {
      return window.recurrence.expandOccurrences(item, from, to, opts);
    }
    return [];
  }

  // ─── Reactive current state ──────────────────────────────────────────────────

  const current = {
    page: 'dashboard',
    selectedDate: toDateStr(new Date()),
    pomodoroRunning: false,
    pomodoroSubjectId: null,
    pomodoroTimeLeft: null,  // seconds remaining in current interval
    pomodoroSession: 0,       // completed pomodoro count this sitting
    activeModal: null,
    sidebarOpen: false,
  };

  // ─── Navigation ─────────────────────────────────────────────────────────────

  /**
   * Navigate to a new page.
   * Updates current.page, refreshes nav highlight, and calls the page renderer.
   * @param {string} page — one of: dashboard | schedule | tasks | exams | pomodoro | stats | settings
   */
  function navigate(page, options) {
    const validPages = ['dashboard', 'ai', 'schedule', 'tasks', 'exams', 'pomodoro', 'stats', 'settings', 'onboarding'];
    if (!validPages.includes(page)) {
      console.warn(`[state] Unknown page: ${page}`);
      return;
    }
    current.page = page;
    document.body.classList.toggle('ai-page-active', page === 'ai');

    // Highlight nav items
    document.querySelectorAll('[data-nav]').forEach(el => {
      el.classList.toggle('active', el.dataset.nav === page);
    });

    // Ensure shell exists if navigating to a main page
    if (page !== 'onboarding' && !document.getElementById('main-content')) {
      if (window.app && typeof window.app.setupShell === 'function') {
        window.app.setupShell();
      }
    }

    // Update bottom nav & sidebar active states if components.renderNav exists
    if (page !== 'onboarding' && window.components && typeof window.components.renderNav === 'function') {
      window.components.renderNav();
    }

    // Delegate rendering to the appropriate ui module
    const renderFn = (window.ui && window.ui[page] && window.ui[page].render) ||
                     (window[page + 'UI'] && window[page + 'UI'].render);
    if (typeof renderFn === 'function') {
      renderFn(options);
    } else {
      // Fallback: update #main-content with a placeholder
      const main = document.getElementById('main-content');
      if (main) main.innerHTML = `<div class="p-6"><h2 class="text-2xl font-bold capitalize">${page}</h2></div>`;
    }

    // Scroll to top
    window.scrollTo({ top: 0, behavior: 'smooth' });

    // Update browser URL hash without reload
    if (history.replaceState) {
      history.replaceState(null, '', `#${page}`);
    }
  }

  // ─── Subject helpers ─────────────────────────────────────────────────────────

  const DEFAULT_COLOR = 'var(--color-primary)';

  /**
   * Find a subject by id.
   * @param {string} id
   * @returns {object|undefined}
   */
  function getSubjectById(id) {
    const subjects = (window.storage && window.storage.get('subjects')) || [];
    return subjects.find(s => s.id === id);
  }

  /**
  * Return the palette color token for a subject, falling back to the default.
   * @param {string} id
  * @returns {string} CSS color token
   */
  function getSubjectColor(id) {
    const subject = getSubjectById(id);
    return (subject && subject.color) ? subject.color : DEFAULT_COLOR;
  }

  // ─── Schedule queries ────────────────────────────────────────────────────────

  function schoolBaseItem(data, dow) {
    const value = (data.schedule || {})[dow];
    if (!value || !value.going) return null;
    return {
      ...value,
      id: value.id || `school_${dow}`,
      type: 'school',
      day: dow,
      name: (window.i18n && window.i18n.t('schedule.school')) || 'School',
      start: value.start || '08:00',
      end: value.end || '14:00',
    };
  }

  /**
   * Occurrences of school hours for a date. School days are weekly recurring
   * events: the base lives in `schedule[dow]`, extra series from splits live in
   * `schoolEvents[]`.
   */
  function getSchoolOccurrences(dateStr, dataArg) {
    const data = dataArg || (window.storage && window.storage.getAll()) || {};
    if (!dateStr) return [];
    const dow = dayName(new Date(dateStr + 'T00:00:00'));
    const out = [];
    const base = schoolBaseItem(data, dow);
    if (base && occursOn(base, dateStr)) {
      out.push({
        ...occurrenceFor(base, dateStr),
        id: base.id,
        type: 'school',
        label: base.name,
        color: 'var(--color-primary)',
      });
    }
    (data.schoolEvents || []).forEach(ev => {
      if (!ev || ev.going === false) return;
      if (occursOn(ev, dateStr)) {
        out.push({
          ...occurrenceFor(ev, dateStr),
          type: 'school',
          label: ev.name || ((window.i18n && window.i18n.t('schedule.school')) || 'School'),
          color: 'var(--color-primary)',
        });
      }
    });
    return out;
  }

  /**
   * Get all scheduled items for a specific date, sorted by start time.
   * Items include: lessons, hobbies, studySessions.
   * @param {string} dateStr �?" "YYYY-MM-DD"
   * @returns {Array}
   */
  function getItemsForDate(dateStr) {
    if (!window.storage) return [];
    const data = window.storage.getAll();
    const items = [];

    // School schedule blocks (weekly recurring, split-aware)
    getSchoolOccurrences(dateStr, data).forEach(school => {
      items.push(school);
    });

    // Private lessons; older backups may store aliases in both arrays.
    const seenLessons = new Set();
    [...(data.lessons || []), ...(data.privateLessons || [])].forEach(lesson => {
      const lessonKey = lesson.id || `${lesson.day}|${lesson.start}|${lesson.end}|${lesson.subject || lesson.subjectId || lesson.name}`;
      if (seenLessons.has(lessonKey)) return;
      seenLessons.add(lessonKey);
      if (occursOn(lesson, dateStr)) {
        const occurrence = occurrenceFor(lesson, dateStr);
        const subject = getSubjectById(occurrence.subjectId || occurrence.subject);
        items.push({
          ...occurrence,
          type: 'lesson',
          label: occurrence.name || (subject ? subject.name : (occurrence.subject || 'Lesson')),
          color: getSubjectColor(occurrence.subjectId || occurrence.subject),
        });
      }
    });

    // Hobbies
    (data.hobbies || []).forEach(hobby => {
      if (occursOn(hobby, dateStr)) {
        const occurrence = occurrenceFor(hobby, dateStr);
        items.push({
          ...occurrence,
          type: 'hobby',
          label: occurrence.name,
          color: 'var(--color-secondary)',
        });
      }
    });

    // Study sessions for this date
    (data.studySessions || []).forEach(session => {
      if (session.date === dateStr) {
        items.push({
          ...session,
          type: 'study',
          label: session.title || (() => {
            const subj = getSubjectById(session.subjectId);
            return subj ? subj.name : 'Study';
          })(),
          color: getSubjectColor(session.subjectId),
        });
      }
    });

    // Sort by start time
    items.sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
    return items;
  }

  /**
   * Returns sorted array of all events for today.
   * @returns {Array}
   */
  function getTodayItems() {
    return getItemsForDate(toDateStr(new Date()));
  }

  /**
   * Returns all events for seven consecutive dates starting at weekStart.
   * @param {string|Date} weekStart
   * @returns {Object} keyed by "YYYY-MM-DD"
   */
  function getWeekItems(weekStart) {
    const start = weekStart instanceof Date ? new Date(weekStart) : new Date(weekStart + 'T00:00:00');
    const result = {};
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      const key = toDateStr(d);
      result[key] = getItemsForDate(key);
    }
    return result;
  }

  /**
   * Filter tasks for a specific date.
   * @param {string} dateStr — "YYYY-MM-DD"
   * @returns {Array}
   */
  function getTasksForDay(dateStr) {
    const tasks = (window.storage && window.storage.get('tasks')) || [];
    return tasks.filter(t => t.date === dateStr);
  }

  // ─── Streak calculation ──────────────────────────────────────────────────────

  /**
   * Compute streak from pomodoroLog + task completions.
   * A day "counts" if at least one pomodoro was completed OR at least one task was marked done.
   * @returns {{ current: number, longest: number, lastActiveDate: string|null }}
   */
  function computeStreak() {
    if (!window.storage) return { current: 0, longest: 0, lastActiveDate: null };
    const data = window.storage.getAll();

    // Gather all active dates
    const activeDates = new Set();
    const todayStr = toDateStr(new Date());
    const dateSerial = dateStr => {
      const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
      return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / 86400000 : null;
    };

    (data.pomodoroLog || []).forEach(entry => {
      if (entry.phase !== 'break' && dateSerial(entry.date) !== null && entry.date <= todayStr) activeDates.add(entry.date);
    });

    (data.activityDates || []).forEach(date => {
      if (dateSerial(date) !== null && date <= todayStr) activeDates.add(date);
    });

    (data.tasks || []).filter(t => t.done && t.completedAt).forEach(t => {
      const completedDate = t.completedAt.includes('T')
        ? toDateStr(new Date(t.completedAt))
        : t.completedAt.slice(0, 10);
      if (dateSerial(completedDate) !== null && completedDate <= todayStr) activeDates.add(completedDate);
    });

    if (activeDates.size === 0) {
      return { current: 0, longest: 0, lastActiveDate: null };
    }

    // Sort dates ascending
    const sorted = Array.from(activeDates).sort();

    let currentStreak = 0;
    let longestStreak = 0;
    let runLength = 1;

    for (let i = 1; i < sorted.length; i++) {
      const diffDays = dateSerial(sorted[i]) - dateSerial(sorted[i - 1]);
      if (diffDays === 1) {
        runLength++;
      } else {
        longestStreak = Math.max(longestStreak, runLength);
        runLength = 1;
      }
    }
    longestStreak = Math.max(longestStreak, runLength);

    // Current streak: count backwards from today
    let checkDate = new Date(`${todayStr}T12:00:00`);
    if (!activeDates.has(todayStr)) checkDate.setDate(checkDate.getDate() - 1);
    currentStreak = 0;
    while (activeDates.has(toDateStr(checkDate))) {
      currentStreak++;
      checkDate.setDate(checkDate.getDate() - 1);
    }

    const lastActiveDate = sorted[sorted.length - 1];
    return { current: currentStreak, longest: longestStreak, lastActiveDate };
  }

  /**
   * Recompute and persist the streak to storage.
   */
  function updateStreak() {
    if (!window.storage) return;
    const streaks = computeStreak();
    window.storage.set('streaks', streaks);
    return streaks;
  }

  // ─── Export ──────────────────────────────────────────────────────────────────

  window.state = {
    current,
    getCurrentPage: () => current.page,
    navigate,
    getSubjectById,
    getSubjectColor,
    getTodayItems,
    getWeekItems,
    getTasksForDay,
    computeStreak,
    updateStreak,
    // Internal helpers exposed for testing / other modules
    _toDateStr: toDateStr,
    _toMinutes: toMinutes,
    _fromMinutes: fromMinutes,
    _dayName: dayName,
    _occursOn: occursOn,
    _occurrenceFor: occurrenceFor,
    _expandOccurrences: expandOccurrences,
    _getItemsForDate: getItemsForDate,
    _getSchoolOccurrences: getSchoolOccurrences,
    _schoolBaseItem: schoolBaseItem,
  };

  console.log('[StudyFlow] state.js loaded');
})();
