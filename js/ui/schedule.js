/**
 * StudyFlow – Schedule & Timetable UI
 * Exports window.scheduleUI
 */
(function () {
  'use strict';

  /* ─── constants ─────────────────────────────────────── */
  const HOUR_START = 6;
  const HOUR_END   = 23;
  const DAYS_EN    = ['Saturday','Sunday','Monday','Tuesday','Wednesday','Thursday','Friday'];
  const DAY_KEYS   = ['saturday','sunday','monday','tuesday','wednesday','thursday','friday'];
  const TYPE_COLORS = {
    school:  'bg-[var(--color-secondary-light)] border-[var(--color-secondary)] text-[var(--text-base)] dark:bg-[var(--bg-muted)] dark:border-[var(--color-secondary)] dark:text-[var(--color-cream)]',
    lesson:  'bg-[var(--color-primary-light)] border-[var(--color-primary)] text-[var(--text-base)] dark:bg-[var(--bg-muted)] dark:border-[var(--color-primary)] dark:text-[var(--color-cream)]',
    hobby:   'bg-[var(--bg-base)] border-[var(--text-subtle)] text-[var(--text-base)] dark:bg-[var(--text-base)] dark:border-[var(--text-subtle)] dark:text-[var(--color-cream)]',
    task:    'bg-[var(--color-secondary-light)] border-[var(--color-secondary-hover)] text-[var(--text-base)] dark:bg-[var(--bg-muted)] dark:border-[var(--color-secondary)] dark:text-[var(--color-cream)]',
    study:   'bg-[var(--bg-muted)] border-[var(--text-muted)] text-[var(--text-base)] dark:bg-[var(--bg-surface)] dark:border-[var(--text-muted)] dark:text-[var(--color-cream)]',
  };

  /* ─── state ──────────────────────────────────────────── */
  let activeTab      = 'week';   // 'week' | 'today' | 'manage'
  let weekOffset     = 0;
  let _detailCleanup = null;
  let _pendingEdit   = null;     // { type, id, date } when editing one occurrence
  let currentTimeInterval = null;

  /* ─── helpers ────────────────────────────────────────── */
  function t(key, vars) {
    return window.i18n ? window.i18n.t(key, vars) : key;
  }

  function getData() {
    return window.storage ? window.storage.getAll() : {};
  }

  function getTodayKey() {
    return DAY_KEYS[(new Date().getDay() + 1) % 7];
  }

  function occursOn(item, dateStr) {
    return window.state && typeof window.state._occursOn === 'function'
      ? window.state._occursOn(item, dateStr)
      : item.day === DAY_KEYS[(new Date(`${dateStr}T12:00:00`).getDay() + 1) % 7];
  }

  function dateDayKey(dateStr) {
    const date = new Date(`${dateStr}T12:00:00`);
    return DAY_KEYS[(date.getDay() + 1) % 7];
  }

  function timeToMinutes(hhmm) {
    if (!hhmm) return 0;
    const match = /^(\d{2}):(\d{2})$/.exec(hhmm);
    if (!match) return NaN;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : NaN;
  }

  function minutesToTime(mins) {
    const h = Math.floor(mins / 60).toString().padStart(2, '0');
    const m = (mins % 60).toString().padStart(2, '0');
    return `${h}:${m}`;
  }

  function localDateString(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function getWeekStart(offset = weekOffset) {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - ((date.getDay() + 1) % 7) + offset * 7);
    return date;
  }

  function renderWeekNavigation() {
    const start = getWeekStart();
    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    const range = `${window.components.formatDate(localDateString(start))} – ${window.components.formatDate(localDateString(end))}`;
    return `
      <div class="flex items-center justify-between gap-3 mb-4">
        <button class="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-label="${t('stats.prevWeek')}" title="${t('stats.prevWeek')}"
                onclick="scheduleUI._changeWeek(-1)">‹</button>
        <button class="text-sm font-semibold text-gray-700 dark:text-gray-200 hover:text-indigo-600"
                aria-label="${t('today')}" onclick="scheduleUI._changeWeek(0)">
          ${weekOffset === 0 ? (t('thisWeek') || range) : range}
        </button>
        <button class="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
                aria-label="${t('stats.nextWeek')}" title="${t('stats.nextWeek')}"
                onclick="scheduleUI._changeWeek(1)">›</button>
      </div>`;
  }

  function recurrenceLabel(item) {
    const rule = window.recurrence
      ? window.recurrence.normalizeRecurrence(item)
      : { freq: 'weekly', interval: 1 };
    switch (rule.freq) {
      case 'none': return t('once');
      case 'daily':
        return rule.interval > 1 ? t('repeat.everyNDays', { n: rule.interval }) : t('daily');
      case 'monthly':
        return rule.interval > 1 ? t('repeat.everyNMonths', { n: rule.interval }) : t('monthly');
      case 'yearly':
        return rule.interval > 1 ? t('repeat.everyNYears', { n: rule.interval }) : t('yearly');
      case 'weekly':
      default:
        if (rule.interval === 2) return t('biweekly');
        if (rule.interval > 1) return t('repeat.everyNWeeks', { n: rule.interval });
        return t('weekly');
    }
  }

  function recurrenceSuffix(item) {
    const rule = window.recurrence
      ? window.recurrence.normalizeRecurrence(item)
      : { freq: 'weekly', interval: 1 };
    if (rule.freq === 'none' && (item.date || rule.startDate)) return ` (${item.date || rule.startDate})`;
    if (rule.freq === 'weekly' && rule.interval === 2 && rule.startDate) return ` (${rule.startDate})`;
    if (rule.end && rule.end.type === 'until' && rule.end.until) return ` → ${rule.end.until}`;
    if (rule.end && rule.end.type === 'count') return ` ×${rule.end.count}`;
    return '';
  }

  function seriesTimesSummary(item) {
    const rule = window.recurrence ? window.recurrence.normalizeRecurrence(item) : null;
    if (!rule || rule.freq !== 'weekly' || !rule.byDay.length) {
      const dayName = t('day_' + item.day) || DAYS_EN[DAY_KEYS.indexOf(item.day)] || item.day;
      return `${dayName} ${window.components.formatTimeRange(item.start, item.end)}`;
    }
    return rule.byDay.map(day => {
      const times = rule.timesByDay[day] || {};
      return `${t('day_' + day)} ${window.components.formatTimeRange(times.start || item.start, times.end || item.end)}`;
    }).join(' · ');
  }

  function sameRecurrence(left, right) {
    if (!window.recurrence) return JSON.stringify(left.recurrence) === JSON.stringify(right.recurrence);
    return JSON.stringify(window.recurrence.normalizeRecurrence(left)) ===
      JSON.stringify(window.recurrence.normalizeRecurrence(right));
  }

  function repeatFields(type) {
    return `
      <div class="space-y-2 rounded-xl border border-gray-200 dark:border-gray-700 p-3" data-repeat-extra>
        <div class="flex items-center gap-2 text-sm">
          <span class="font-medium">${t('repeat.summary')}</span>
          <input type="number" min="1" value="1" id="${type}-interval"
                 class="w-16 border rounded-lg px-2 py-1 dark:bg-gray-800 dark:border-gray-600"
                 aria-label="${t('repeat.summary')}">
          <span id="${type}-interval-unit" class="text-gray-500 dark:text-gray-400">${t('repeat.unitWeeks')}</span>
        </div>
        <div id="${type}-weekdays" class="hidden flex flex-wrap gap-1">
          ${DAY_KEYS.map(k => `
            <label class="relative cursor-pointer">
              <input type="checkbox" data-repeat-day value="${k}" class="peer sr-only"
                     onchange="scheduleUI._updateRecurrenceFields('${type}')">
              <span title="${t('day_' + k)}" class="w-10 h-10 rounded-full border border-gray-300 dark:border-gray-600 inline-flex items-center justify-center text-xs font-medium text-gray-600 dark:text-gray-300 peer-checked:bg-indigo-600 peer-checked:text-white peer-checked:border-indigo-600 peer-focus-visible:ring-2 peer-focus-visible:ring-indigo-500">${t('days.short.' + k)}</span>
            </label>`).join('')}
        </div>
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <select id="${type}-end-type" aria-label="${t('repeat.summary')}" onchange="scheduleUI._updateRepeatEnd('${type}')"
                  class="border rounded-lg px-2 py-1 dark:bg-gray-800 dark:border-gray-600">
            <option value="never">${t('repeat.forever')}</option>
            <option value="until">${t('repeat.until')}</option>
            <option value="count">${t('repeat.count')}</option>
          </select>
          <input type="date" id="${type}-end-until" aria-label="${t('repeat.until')}" class="hidden border rounded-lg px-2 py-1 dark:bg-gray-800 dark:border-gray-600">
          <input type="number" min="1" value="10" id="${type}-end-count" aria-label="${t('repeat.count')}"
                 class="hidden w-20 border rounded-lg px-2 py-1 dark:bg-gray-800 dark:border-gray-600">
        </div>
      </div>`;
  }

  function dayTimesFields(type) {
    return `
      <div id="${type}-day-times" class="hidden space-y-2 rounded-xl border border-gray-200 dark:border-gray-700 p-3">
        <p class="text-xs text-gray-500 dark:text-gray-400">${t('schedule.daySpecificTimes')}</p>
        ${DAY_KEYS.map(day => `
          <div data-day-time-row="${day}" class="hidden grid grid-cols-3 items-center gap-2">
            <span class="text-xs font-medium">${t('day_' + day)}</span>
            ${window.components.timePicker(`${type}-start-${day}`, '16:00', { label: `${t('startTime')} – ${t('day_' + day)}` })}
            ${window.components.timePicker(`${type}-end-${day}`, '17:00', { label: `${t('endTime')} – ${t('day_' + day)}` })}
          </div>`).join('')}
      </div>`;
  }

  /** Collect all events for a given day key */
  function getEventsForDay(dayKey, data, dateStr) {
    const events = [];
    if (!dateStr) {
      const today = new Date();
      const dayIndex = DAY_KEYS.indexOf(dayKey);
      const diff = dayIndex - ((today.getDay() + 1) % 7);
      const targetDate = new Date(today);
      targetDate.setDate(today.getDate() + diff);
      dateStr = localDateString(targetDate);
    }

    // School blocks (weekly recurring; occurrences include splits/overrides)
    (window.state && window.state._getSchoolOccurrences
      ? window.state._getSchoolOccurrences(dateStr, data)
      : []).forEach(school => {
      events.push({
        type: 'school',
        label: school.label || t('school') || 'School',
        start: school.start || '08:00',
        end:   school.end   || '14:00',
        location: '',
        id: school.id,
        occurrenceDate: dateStr,
        raw: school,
      });
    });

    // Private lessons; older backups may contain aliases in both arrays.
    const seenLessons = new Set();
    [...(data.lessons || []), ...(data.privateLessons || [])].forEach(l => {
      const lessonKey = l.id || `${l.day}|${l.start}|${l.end}|${l.subject || l.subjectId || l.name}`;
      if (seenLessons.has(lessonKey)) return;
      seenLessons.add(lessonKey);
      if (occursOn(l, dateStr)) {
        const occ = window.state && window.state._occurrenceFor
          ? window.state._occurrenceFor(l, dateStr) : l;
        const subject = (data.subjects || []).find(item =>
          item.id === (occ.subjectId || occ.subject) || item.name === occ.subject
        );
        const subjectLabel = subject
          ? ((window.curriculum && window.curriculum.subjectDisplayName(subject, (window.i18n && window.i18n.currentLang) || 'en')) || subject.name)
          : '';
        events.push({
          type: 'lesson',
          label: occ.name || subjectLabel || occ.subject || t('common.lesson') || 'Lesson',
          start: occ.start,
          end:   occ.end,
          location: occ.location || '',
          id: occ.id,
          occurrenceDate: dateStr,
          raw: occ,
        });
      }
    });

    // Hobbies
    (data.hobbies || []).forEach(h => {
      if (occursOn(h, dateStr)) {
        const occ = window.state && window.state._occurrenceFor
          ? window.state._occurrenceFor(h, dateStr) : h;
        events.push({
          type: 'hobby',
          label: occ.name,
          start: occ.start,
          end:   occ.end,
          location: '',
          id: occ.id,
          occurrenceDate: dateStr,
          raw: occ,
        });
      }
    });

    // Tasks with times on matching date (including recurring occurrences)
    (data.tasks || []).forEach(tk => {
      if (!tk.time) return;
      const matches = window.recurrence && window.recurrence.normalizeRecurrence(tk).freq !== 'none'
        ? occursOn(tk, dateStr)
        : tk.date === dateStr;
      if (!matches) return;
      const occ = window.state && window.state._occurrenceFor
        ? window.state._occurrenceFor(tk, dateStr) : tk;
      const start = occ.time || tk.time;
      events.push({
        type: 'task',
        label: occ.title || tk.title,
        start,
        end:   minutesToTime(timeToMinutes(start) + 30),
        location: '',
        id: tk.id,
        occurrenceDate: dateStr,
        raw: occ,
      });
    });

    // Study sessions
    (data.studySessions || []).filter(s => s.date === dateStr).forEach(s => {
      const start = s.start || s.time || '09:00';
      events.push({
        type: 'study',
        label: s.title || s.subject || 'Study',
        start,
        end: s.end || minutesToTime(timeToMinutes(start) + (s.duration || 60)),
        location: '',
        id: s.id,
        occurrenceDate: dateStr,
        raw: s,
      });
    });

    return events.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
  }

  /* ─── renderEventCard ────────────────────────────────── */
  function renderEventCard(item, type) {
    const color = TYPE_COLORS[type] || TYPE_COLORS.task;
    const safeLoc = window.components && window.components.escapeHtml ? window.components.escapeHtml(item.location) : item.location;
    const safeLabel = window.components && window.components.escapeHtml ? window.components.escapeHtml(item.label) : item.label;
    const loc   = item.location ? `<span class="text-xs ml-1">📍${safeLoc}</span>` : '';
    return `
      <div class="event-card h-full overflow-hidden border-l-4 rounded-lg px-2 py-1 cursor-pointer text-xs select-none ${color}"
           data-id="${item.id || ''}" data-type="${type}" data-date="${item.occurrenceDate || ''}"
           onclick="scheduleUI._onCardClick(this)">
        <div class="font-semibold truncate">${safeLabel}</div>
        <div class="opacity-80">${window.components.formatTimeRange(item.start, item.end)}${loc}</div>
      </div>`;
  }

  /* ─── Week View ──────────────────────────────────────── */
  function renderWeekView(data) {
    const today = new Date();
    const todayDate = localDateString(today);
    const weekStart = getWeekStart();

    const timeSlots = [];
    for (let h = HOUR_START; h < HOUR_END; h++) {
      timeSlots.push(`${String(h).padStart(2,'0')}:00`);
    }

    // Build columns. Events are absolutely positioned so each occurrence is a
    // single block spanning its real duration (previously school was repeated
    // once per hour row).
    const ROW_H = 3; // rem per hour
    const HEADER_H = 3.25; // rem
    const bodyRem = (HOUR_END - HOUR_START) * ROW_H;

    const columns = DAY_KEYS.map((key, idx) => {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + idx);
      const dateStr = `${d.getDate()}/${d.getMonth()+1}`;
      const dateKey = localDateString(d);
      const isToday = dateKey === todayDate;
      const events  = getEventsForDay(key, data, dateKey);

      const hourLines = [];
      for (let h = HOUR_START; h <= HOUR_END; h++) {
        hourLines.push(
          `<div class="absolute inset-x-0 border-t border-gray-100 dark:border-gray-700" style="top:${(h - HOUR_START) * ROW_H}rem"></div>`
        );
      }

      const blocks = events.map(ev => {
        const rawStart = timeToMinutes(ev.start);
        const rawEnd   = timeToMinutes(ev.end);
        if (!Number.isFinite(rawStart) || !Number.isFinite(rawEnd)) return '';
        const startM = Math.max(HOUR_START * 60, Math.min(HOUR_END * 60, rawStart));
        const endM   = Math.max(startM + 15, Math.min(HOUR_END * 60, rawEnd));
        const top    = ((startM - HOUR_START * 60) / 60) * ROW_H;
        const height = Math.max(((endM - startM) / 60) * ROW_H, 1.5);
        return `<div class="absolute inset-x-0.5 overflow-hidden" style="top:${top}rem;height:${height}rem;z-index:1">
          ${renderEventCard(ev, ev.type)}
        </div>`;
      }).join('');

      return `
        <div class="day-col flex flex-col flex-1 min-w-[8rem] ${isToday ? 'bg-indigo-50 dark:bg-indigo-950 rounded-xl' : ''}">
          <div class="day-header sticky top-0 z-10 text-center py-2 font-semibold text-sm
                      ${isToday ? 'text-indigo-600 dark:text-indigo-300' : 'text-gray-600 dark:text-gray-400'}
                      bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-700" style="height:${HEADER_H}rem">
            ${t('day_' + key.slice(0,3)) || DAYS_EN[idx].slice(0,3)}<br>
            <span class="text-xs font-normal">${dateStr}</span>
          </div>
          <div class="relative" style="height:${bodyRem}rem">
            ${hourLines.join('')}
            ${blocks}
          </div>
        </div>`;
    }).join('');

    // Time gutter
    const timeGutter = timeSlots.map(slot =>
      `<div class="text-right pr-2 text-xs text-gray-400 dark:text-gray-600"
           style="height:${ROW_H}rem;line-height:${ROW_H}rem">${window.components.formatTime(slot)}</div>`
    ).join('');

    return `
      <div class="week-view-container overflow-x-auto -mx-2">
        <div class="week-grid flex" style="min-width:640px">
          <div class="time-gutter flex flex-col min-w-[3.5rem]">
            <div style="height:${HEADER_H}rem"></div>
            ${timeGutter}
          </div>
          <div class="days-grid flex flex-1 gap-1">
            ${columns}
          </div>
        </div>
      </div>`;
  }

  /* ─── Today View ─────────────────────────────────────── */
  function renderTodayView(data) {
    const todayKey = getTodayKey();
    const now      = new Date();
    const events   = getEventsForDay(todayKey, data, localDateString(now));
    const nowMins  = now.getHours() * 60 + now.getMinutes();
    const nowPct   = Math.max(0, Math.min(100,
      ((nowMins - HOUR_START * 60) / ((HOUR_END - HOUR_START) * 60)) * 100
    ));

    if (events.length === 0) {
      return `
        <div class="flex flex-col items-center justify-center py-20 text-gray-400 dark:text-gray-600">
          <div class="text-6xl mb-4">🗓️</div>
          <p class="text-lg">${t('noEventsToday') || 'No events today – enjoy your free time!'}</p>
        </div>`;
    }

    const timeSlots = [];
    for (let h = HOUR_START; h <= HOUR_END; h++) {
      timeSlots.push(h);
    }

    // Build timeline
    const totalMins = (HOUR_END - HOUR_START) * 60;
    let html = `<div class="today-timeline relative max-w-2xl mx-auto">`;

    // Current time line
    html += `
      <div id="current-time-line" class="absolute timeline-line h-0.5 bg-red-400 dark:bg-red-500 z-20 pointer-events-none"
           style="top:${nowPct}%">
        <div class="absolute -top-1.5 w-3 h-3 rounded-full bg-red-400 dark:bg-red-500 timeline-dot"></div>
        <div class="absolute -top-4 text-xs text-red-500 font-semibold
           timeline-time">${window.components.formatTime(`${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`)}</div>
      </div>`;

    // Hour rows
    timeSlots.forEach(h => {
      const topPct = ((h - HOUR_START) / (HOUR_END - HOUR_START)) * 100;
      html += `
        <div class="absolute schedule-hour-line border-t border-gray-100 dark:border-gray-800" style="top:${topPct}%">
          <span class="absolute text-xs text-gray-400 dark:text-gray-600 -top-2 schedule-hour-label w-14 text-end pe-2">
            ${window.components.formatTime(`${String(h).padStart(2,'0')}:00`)}
          </span>
        </div>`;
    });

    // Event cards
    events.forEach(ev => {
      const startMins = timeToMinutes(ev.start) - HOUR_START * 60;
      const endMins   = timeToMinutes(ev.end)   - HOUR_START * 60;
      const topPct    = (startMins / totalMins) * 100;
      const heightPct = Math.max(2, ((endMins - startMins) / totalMins) * 100);
      const color     = TYPE_COLORS[ev.type] || TYPE_COLORS.task;
      const loc       = ev.location ? `📍 ${ev.location}` : '';

      html += `
        <div class="absolute schedule-event-card border-l-4 rounded-xl px-3 py-2 cursor-pointer shadow-sm
                    ${color} hover:shadow-md transition-shadow z-10"
             style="top:${topPct}%;height:${heightPct}%;min-height:2.5rem;overflow:hidden"
             data-id="${ev.id || ''}" data-type="${ev.type}" data-date="${ev.occurrenceDate || ''}"
             onclick="scheduleUI._onCardClick(this)">
          <div class="font-semibold text-sm truncate">${ev.label}</div>
          <div class="text-xs opacity-80">${window.components.formatTimeRange(ev.start, ev.end)} ${loc}</div>
        </div>`;
    });

    html += `</div>`;

    return `<div class="today-view" style="height:${(HOUR_END - HOUR_START) * 3.5}rem;position:relative;padding-inline-start:1rem">${html}</div>`;
  }

  /* ─── Manage Schedule ────────────────────────────────── */
  function renderManageView(data) {
    const lang = (window.i18n && i18n.currentLang) || 'en';
    // School days table
    const schoolRows = DAY_KEYS.map((key, idx) => {
      const d   = (data.schedule || {})[key] || {};
      const chk = d.going ? 'checked' : '';
      return `
        <tr class="border-t border-gray-100 dark:border-gray-700">
          <td class="py-2 pr-4 font-medium text-sm">${t('day_' + key) || DAYS_EN[idx]}</td>
          <td class="py-2">
            <input type="checkbox" class="rounded accent-indigo-600" ${chk}
                   onchange="scheduleUI._toggleSchoolDay('${key}', this.checked)">
          </td>
          <td class="py-2">
            ${window.components.timePicker(`school-start-${key}`, d.start || '08:00', {
              label: t('startTime') || 'Start',
              inputAttrs: `onchange="scheduleUI._setSchoolTime('${key}', 'start', this.value)"`
            })}
          </td>
          <td class="py-2">
            ${window.components.timePicker(`school-end-${key}`, d.end || '14:00', {
              label: t('endTime') || 'End',
              inputAttrs: `onchange="scheduleUI._setSchoolTime('${key}', 'end', this.value)"`
            })}
          </td>
          <td class="py-2 text-end">
            ${d.going ? `<button class="text-indigo-500 hover:text-indigo-700 text-sm px-2"
                onclick="scheduleUI._openSchoolModal('school_${key}', '')"
                title="${t('edit') || 'Edit'}">✎</button>` : ''}
          </td>
        </tr>`;
    }).join('');

    // Lessons list (merge legacy privateLessons for older backups)
    const seenLessonIds = new Set();
    const lessonSources = [...(data.lessons || []), ...(data.privateLessons || [])].filter(l => {
      if (l.id && seenLessonIds.has(l.id)) return false;
      if (l.id) seenLessonIds.add(l.id);
      return true;
    });
    const lessonsList = lessonSources.map(l => {
      const subj = (data.subjects || []).find(s =>
        s.id === (l.subjectId || l.subject) || s.name === l.subject
      );
      const subjectLabel = subj
        ? ((window.curriculum && window.curriculum.subjectDisplayName(subj, lang)) || subj.name)
        : (l.name || l.subject || t('common.lesson') || 'Lesson');
      return `
      <div class="lesson-row flex items-center gap-2 py-2 border-t border-gray-100 dark:border-gray-700">
        <div class="flex-1 text-sm">
          <span class="font-semibold">${subjectLabel}</span>
          <span class="text-gray-500 ml-2">${seriesTimesSummary(l)} · ${recurrenceLabel(l)}${recurrenceSuffix(l)}</span>
          ${l.location ? `<span class="text-gray-400 ml-1 text-xs">📍${l.location}</span>` : ''}
        </div>
        <button class="text-indigo-500 hover:text-indigo-700 text-sm px-2"
                onclick="scheduleUI._editLesson('${l.id}')">✏️</button>
        <button class="text-red-400 hover:text-red-600 text-sm px-2"
                onclick="scheduleUI._deleteLesson('${l.id}')">🗑️</button>
      </div>`;
    }).join('') || `<div class="text-gray-400 py-4 text-sm">${t('noLessons') || 'No private lessons added yet.'}</div>`;

    // Hobbies list
    const hobbiesList = (data.hobbies || []).map(h => {
      return `
      <div class="hobby-row flex items-center gap-2 py-2 border-t border-gray-100 dark:border-gray-700">
        <div class="flex-1 text-sm">
          <span class="font-semibold">${h.name}</span>
          <span class="text-gray-500 ml-2">${seriesTimesSummary(h)} · ${recurrenceLabel(h)}${recurrenceSuffix(h)}</span>
        </div>
        <button class="text-indigo-500 hover:text-indigo-700 text-sm px-2"
                onclick="scheduleUI._editHobby('${h.id}')">✏️</button>
        <button class="text-red-400 hover:text-red-600 text-sm px-2"
                onclick="scheduleUI._deleteHobby('${h.id}')">🗑️</button>
      </div>`;
    }).join('') || `<div class="text-gray-400 py-4 text-sm">${t('noHobbies') || 'No hobbies added yet.'}</div>`;

    return `
      <div class="manage-view space-y-8 max-w-3xl mx-auto">

        <!-- School Days -->
        <section class="card">
          <h3 class="font-bold text-lg mb-4">🏫 ${t('schoolDays') || 'School Days'}</h3>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="text-gray-500 dark:text-gray-400 text-left">
                  <th class="pb-2">${t('day') || 'Day'}</th>
                  <th class="pb-2">${t('going') || 'Going'}</th>
                  <th class="pb-2">${t('startTime') || 'Start'}</th>
                  <th class="pb-2">${t('endTime') || 'End'}</th>
                  <th class="pb-2 text-end">${t('edit') || 'Edit'}</th>
                </tr>
              </thead>
              <tbody>${schoolRows}</tbody>
            </table>
          </div>
        </section>

        <!-- Private Lessons -->
        <section class="card">
          <div class="flex justify-between items-center mb-4">
            <h3 class="font-bold text-lg">📚 ${t('privateLessons') || 'Private Lessons'}</h3>
            <button class="btn-primary text-sm"
                    onclick="scheduleUI._openLessonModal()">
              + ${t('addLesson') || 'Add Lesson'}
            </button>
          </div>
          ${lessonsList}
        </section>

        <!-- Hobbies -->
        <section class="card">
          <div class="flex justify-between items-center mb-4">
            <h3 class="font-bold text-lg">🎸 ${t('hobbies') || 'Hobbies'}</h3>
            <button class="btn-primary text-sm"
                    onclick="scheduleUI._openHobbyModal()">
              + ${t('addHobby') || 'Add Hobby'}
            </button>
          </div>
          ${hobbiesList}
        </section>
      </div>`;
  }

  function renderScheduleModals(data) {
    const lang = (window.i18n && i18n.currentLang) || 'en';
    const subjects = (data.subjects || []).map(s => {
      const name = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
      return `<option value="${s.id}">${name}</option>`;
    }).join('');
    const recurrenceOptions = ['none', 'daily', 'weekly', 'monthly', 'yearly', 'schoolDays'].map(value =>
      `<option value="${value}">${t('repeat.' + value)}</option>`
    ).join('');
    return `
      <!-- School Hours Modal -->
      <div id="school-modal" role="dialog" aria-modal="true" class="fixed inset-0 bg-black/50 z-[900] hidden items-center justify-center p-4">
        <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
          <h4 class="font-bold text-lg mb-4" id="school-modal-title">${t('schoolDays') || 'School Days'}</h4>
          <input type="hidden" id="school-id">
          <input type="hidden" id="school-day">
          <div class="space-y-3">
            <div id="school-day-label" class="text-sm text-gray-500 dark:text-gray-400"></div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium mb-1">${t('startTime') || 'Start'}</label>
                ${window.components.timePicker('school-start', '08:00', { label: t('startTime') || 'Start' })}
              </div>
              <div>
                <label class="block text-sm font-medium mb-1">${t('endTime') || 'End'}</label>
                ${window.components.timePicker('school-end', '14:00', { label: t('endTime') || 'End' })}
              </div>
            </div>
            <div>
              <label for="school-recurrence" class="block text-sm font-medium mb-1">${t('recurrence')}</label>
              <select id="school-recurrence" onchange="scheduleUI._updateRecurrenceFields('school')"
                      class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                ${recurrenceOptions}
              </select>
            </div>
            <div id="school-recurrence-date-wrap">
              <label for="school-recurrence-date" class="block text-sm font-medium mb-1">${t('firstOccurrence')}</label>
              <input type="date" id="school-recurrence-date" onchange="scheduleUI._setRecurrenceDate('school')"
                     class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
            </div>
            ${repeatFields('school')}
          </div>
          <div class="flex gap-3 mt-6">
            <button class="flex-1 btn-primary" onclick="scheduleUI._saveSchool()">${t('save') || 'Save'}</button>
            <button class="flex-1 border rounded-lg py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
                    onclick="scheduleUI._closeModal('school-modal')">${t('cancel') || 'Cancel'}</button>
          </div>
        </div>
      </div>

      <!-- Lesson Modal -->
      <div id="lesson-modal" role="dialog" aria-modal="true" class="fixed inset-0 bg-black/50 z-[900] hidden items-center justify-center p-4">
        <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
          <h4 class="font-bold text-lg mb-4" id="lesson-modal-title">${t('addLesson') || 'Add Lesson'}</h4>
          <input type="hidden" id="lesson-id">
          <div class="space-y-3">
            <div>
              <label for="lesson-subject" class="block text-sm font-medium mb-1">${t('subject') || 'Subject'}</label>
              <select id="lesson-subject" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                <option value="">${t('selectSubject') || '— Select subject —'}</option>
                ${subjects}
              </select>
            </div>
            <input type="hidden" id="lesson-day" value="${DAY_KEYS[0]}">
            <div>
              <label for="lesson-recurrence" class="block text-sm font-medium mb-1">${t('recurrence')}</label>
              <select id="lesson-recurrence" onchange="scheduleUI._updateRecurrenceFields('lesson')" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                ${recurrenceOptions}
              </select>
            </div>
            <div id="lesson-recurrence-date-wrap">
              <label for="lesson-recurrence-date" class="block text-sm font-medium mb-1">${t('firstOccurrence')}</label>
              <input type="date" id="lesson-recurrence-date" onchange="scheduleUI._setRecurrenceDate('lesson')" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
            </div>
            ${repeatFields('lesson')}
            <div id="lesson-common-times" class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium mb-1">${t('startTime') || 'Start'}</label>
                ${window.components.timePicker('lesson-start', '16:00', { label: t('startTime') || 'Start' })}
              </div>
              <div>
                <label class="block text-sm font-medium mb-1">${t('endTime') || 'End'}</label>
                ${window.components.timePicker('lesson-end', '17:00', { label: t('endTime') || 'End' })}
              </div>
            </div>
            ${dayTimesFields('lesson')}
            <div>
              <label for="lesson-location" class="block text-sm font-medium mb-1">${t('location') || 'Location'}</label>
              <input type="text" id="lesson-location" placeholder="${t('locationPlaceholder') || 'e.g. Room 204'}"
                     class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
            </div>
            <div id="lesson-conflict-warning" class="hidden bg-amber-50 dark:bg-amber-950 border border-amber-300 rounded-lg p-3 text-sm text-amber-700 dark:text-amber-300">
              ⚠️ <span id="lesson-conflict-msg"></span>
            </div>
          </div>
          <div class="flex gap-3 mt-6">
            <button class="flex-1 btn-primary" onclick="scheduleUI._saveLesson()">${t('save') || 'Save'}</button>
            <button class="flex-1 border rounded-lg py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
                    onclick="scheduleUI._closeModal('lesson-modal')">${t('cancel') || 'Cancel'}</button>
          </div>
        </div>
      </div>

      <!-- Hobby Modal -->
      <div id="hobby-modal" role="dialog" aria-modal="true" class="fixed inset-0 bg-black/50 z-[900] hidden items-center justify-center p-4">
        <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
          <h4 class="font-bold text-lg mb-4" id="hobby-modal-title">${t('addHobby') || 'Add Hobby'}</h4>
          <input type="hidden" id="hobby-id">
          <div class="space-y-3">
            <div>
              <label for="hobby-name" class="block text-sm font-medium mb-1">${t('hobbyName') || 'Hobby Name'}</label>
              <input type="text" id="hobby-name" placeholder="${t('hobbyNamePlaceholder') || 'e.g. Guitar, Swimming'}"
                     class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
            </div>
            <input type="hidden" id="hobby-day" value="${DAY_KEYS[0]}">
            <div>
              <label for="hobby-recurrence" class="block text-sm font-medium mb-1">${t('recurrence')}</label>
              <select id="hobby-recurrence" onchange="scheduleUI._updateRecurrenceFields('hobby')" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                ${recurrenceOptions}
              </select>
            </div>
            <div id="hobby-recurrence-date-wrap">
              <label for="hobby-recurrence-date" class="block text-sm font-medium mb-1">${t('firstOccurrence')}</label>
              <input type="date" id="hobby-recurrence-date" onchange="scheduleUI._setRecurrenceDate('hobby')" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
            </div>
            ${repeatFields('hobby')}
            <div id="hobby-common-times" class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium mb-1">${t('startTime') || 'Start'}</label>
                ${window.components.timePicker('hobby-start', '18:00', { label: t('startTime') || 'Start' })}
              </div>
              <div>
                <label class="block text-sm font-medium mb-1">${t('endTime') || 'End'}</label>
                ${window.components.timePicker('hobby-end', '19:00', { label: t('endTime') || 'End' })}
              </div>
            </div>
            ${dayTimesFields('hobby')}
            <div id="hobby-conflict-warning" class="hidden bg-amber-50 dark:bg-amber-950 border border-amber-300 rounded-lg p-3 text-sm text-amber-700 dark:text-amber-300">
              ⚠️ <span id="hobby-conflict-msg"></span>
            </div>
          </div>
          <div class="flex gap-3 mt-6">
            <button class="flex-1 btn-primary" onclick="scheduleUI._saveHobby()">${t('save') || 'Save'}</button>
            <button class="flex-1 border rounded-lg py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
                    onclick="scheduleUI._closeModal('hobby-modal')">${t('cancel') || 'Cancel'}</button>
          </div>
        </div>
      </div>`;
  }

  function ensureScheduleModals(data, forceRefresh = false) {
    let host = document.getElementById('schedule-modals-host');
    if (!host) {
      host = document.createElement('div');
      host.id = 'schedule-modals-host';
      document.body.appendChild(host);
    }
    if (forceRefresh || !document.getElementById('lesson-modal')) {
      host.innerHTML = renderScheduleModals(data || getData());
    }
  }

  function refreshActiveView() {
    if (document.querySelector('.schedule-page')) {
      render();
      return;
    }
    const host = document.getElementById('schedule-modals-host');
    if (host) host.remove();
    if (window.dashboardUI && (window.location.hash.includes('dashboard') ||
        (window.state && window.state.getCurrentPage && window.state.getCurrentPage() === 'dashboard'))) {
      window.dashboardUI.render();
    }
  }

  /* ─── Tab bar ────────────────────────────────────────── */
  function renderTabBar() {
    const tabs = [
      { key: 'week',   label: `📅 ${t('weekView')   || 'Week View'}` },
      { key: 'today',  label: `📍 ${t('todayView')  || 'Today View'}` },
      { key: 'manage', label: `⚙️ ${t('manageSchedule') || 'Manage'}` },
    ];
    return `
      <div class="flex gap-1 bg-gray-100 dark:bg-gray-800 rounded-xl p-1 mb-6">
        ${tabs.map(tab => `
          <button class="flex-1 py-2 px-3 rounded-lg text-sm font-medium transition-all
                         ${activeTab === tab.key
                           ? 'bg-white dark:bg-gray-700 shadow text-indigo-600 dark:text-indigo-300'
                           : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-gray-100'}"
                  onclick="scheduleUI._setTab('${tab.key}')">
            ${tab.label}
          </button>`).join('')}
      </div>`;
  }

  /* ─── Main render ────────────────────────────────────── */
  function render() {
    const app  = document.getElementById('main-content') || document.getElementById('app');
    if (!app) return;
    const data = getData();

    let content = '';
    if (activeTab === 'week')   content = renderWeekView(data);
    else if (activeTab === 'today')  content = renderTodayView(data);
    else if (activeTab === 'manage') content = renderManageView(data);

    app.innerHTML = `
      <div class="schedule-page max-w-7xl mx-auto px-4 py-6">
        <div class="flex items-center justify-between mb-6">
          <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100">
            📅 ${t('schedule') || 'Schedule'}
          </h1>
        </div>
        ${renderTabBar()}
        ${activeTab === 'week' ? renderWeekNavigation() : ''}
        <div id="schedule-content">
          ${content}
        </div>
      </div>`;

    ensureScheduleModals(data, true);

    // Start current-time updater for today view
    if (currentTimeInterval) clearInterval(currentTimeInterval);
    if (activeTab === 'today') {
      currentTimeInterval = setInterval(_updateTimeLine, 60000);
    }
  }

  /* ─── internal actions ───────────────────────────────── */
  function _setTab(tab) {
    activeTab = tab;
    if (currentTimeInterval) { clearInterval(currentTimeInterval); currentTimeInterval = null; }
    render();
  }

  function _changeWeek(offset) {
    weekOffset = offset === 0 ? 0 : weekOffset + offset;
    render();
  }

  function _updateTimeLine() {
    const line = document.getElementById('current-time-line');
    if (!line) return;
    const now     = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const pct     = Math.max(0, Math.min(100,
      ((nowMins - HOUR_START * 60) / ((HOUR_END - HOUR_START) * 60)) * 100
    ));
    line.style.top = `${pct}%`;
    const label = line.querySelector('.timeline-time');
    if (label && window.components) {
      label.textContent = window.components.formatTime(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      );
    }
  }

  function _toggleSchoolDay(dayKey, going) {
    const data = getData();
    if (!data.schedule) data.schedule = {};
    if (!data.schedule[dayKey]) data.schedule[dayKey] = {};
    const proposed = { ...data.schedule[dayKey], going };
    if (going && proposed.start && proposed.end && schoolHoursOverlap(data, dayKey, proposed)) {
      if (window.components) window.components.showToast(t('schedule.schoolHoursOverlap') || t('timeConflict') || 'School hours overlap an existing commitment.', 'warning');
      render();
      return;
    }
    if (going && !proposed.recurrence) {
      proposed.recurrence = { freq: 'weekly', interval: 1, byDay: [dayKey], end: { type: 'never' }, exceptions: [], overrides: {}, startDate: null };
    }
    if (!going) {
      data.schoolEvents = (data.schoolEvents || []).filter(ev => ev.day !== dayKey);
    }
    data.schedule[dayKey] = proposed;
    window.storage && window.storage.saveAll(data);
  }

  function schoolHoursOverlap(data, dayKey, school) {
    const schoolStart = timeToMinutes(school.start);
    const schoolEnd = timeToMinutes(school.end);
    const commitments = [...(data.lessons || []), ...(data.privateLessons || []), ...(data.hobbies || [])];
    const recurringOverlap = commitments.some(item => item.day === dayKey &&
      !(schoolEnd <= timeToMinutes(item.start) || schoolStart >= timeToMinutes(item.end)));
    if (recurringOverlap) return true;
    return (data.studySessions || []).some(session => {
      const sessionDay = DAY_KEYS[(new Date(`${session.date}T12:00:00`).getDay() + 1) % 7];
      return sessionDay === dayKey && !(schoolEnd <= timeToMinutes(session.start) || schoolStart >= timeToMinutes(session.end));
    });
  }

  function _setSchoolTime(dayKey, field, value) {
    const data = getData();
    if (!data.schedule) data.schedule = {};
    if (!data.schedule[dayKey]) data.schedule[dayKey] = {};
    const proposed = { ...data.schedule[dayKey], [field]: value };
    if (proposed.start && proposed.end && timeToMinutes(proposed.start) >= timeToMinutes(proposed.end)) {
      if (window.components) window.components.showToast(t('schedule.endTimeAfterStart') || t('invalidTime') || 'End time must be after start time.', 'warning');
      render();
      return;
    }
    if (proposed.going && schoolHoursOverlap(data, dayKey, proposed)) {
      if (proposed[field] !== data.schedule[dayKey][field]) {
        if (window.components) window.components.showToast(t('schedule.schoolHoursOverlap') || t('timeConflict') || 'School hours overlap an existing commitment.', 'warning');
        render();
        return;
      }
    }
    if (!proposed.recurrence) {
      proposed.recurrence = { freq: 'weekly', interval: 1, byDay: [dayKey], end: { type: 'never' }, exceptions: [], overrides: {}, startDate: null };
    }
    data.schedule[dayKey] = proposed;
    (data.schoolEvents || []).filter(ev => ev.day === dayKey).forEach(ev => { ev[field] = value; });
    window.storage && window.storage.saveAll(data);
  }

  function schoolItemForId(id, data) {
    const day = String(id || '').replace(/^school_/, '');
    if (data.schedule && data.schedule[day]) {
      return { ...data.schedule[day], day, id: data.schedule[day].id || `school_${day}` };
    }
    return (data.schoolEvents || []).find(ev => ev.id === id) || null;
  }

  function _openSchoolModal(id, date) {
    ensureScheduleModals();
    const modal = document.getElementById('school-modal');
    if (!modal) return;
    if (!date) _pendingEdit = null;
    const data = getData();
    const rawItem = id ? schoolItemForId(id, data) : null;
    const item = (rawItem && date && window.state && window.state._occurrenceFor)
      ? window.state._occurrenceFor(rawItem, date) : rawItem;
    const day = (item && item.day) || DAY_KEYS[0];
    document.getElementById('school-id').value = id || '';
    document.getElementById('school-day').value = day;
    document.getElementById('school-day-label').textContent = t('day_' + day) || day;
    window.components.setTimePicker('school-start', (item && item.start) || '08:00');
    window.components.setTimePicker('school-end', (item && item.end) || '14:00');
    loadRecurrence('school', {
      ...(rawItem || {}),
      day,
      recurrence: (rawItem && rawItem.recurrence) || { freq: 'weekly', interval: 1, byDay: [day], end: { type: 'never' }, startDate: date || localDateString(new Date()) }
    });
    if (date) document.getElementById('school-recurrence-date').value = date;
    document.getElementById('school-modal-title').textContent = t('schoolDays') || 'School Days';
    _updateRecurrenceFields('school');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (modal._focusCleanup) modal._focusCleanup();
    modal._focusCleanup = window.components.setupDialogFocus(modal, () => _closeModal('school-modal'));
  }

  function _saveSchool() {
    const id = document.getElementById('school-id').value;
    const day = document.getElementById('school-day').value;
    const start = document.getElementById('school-start').value;
    const end = document.getElementById('school-end').value;
    const rule = buildRecurrence('school', id ? schoolItemForId(id, getData()) : null);
    if (!start || !end || timeToMinutes(start) >= timeToMinutes(end)) {
      if (window.components) window.components.showToast(t('schedule.endTimeAfterStart'), 'warning');
      return;
    }
    const data = getData();
    if (!data.schedule) data.schedule = {};
    const base = data.schedule[day] || {};
    const scopedDate = (_pendingEdit && _pendingEdit.type === 'school' && _pendingEdit.id === id) ? _pendingEdit.date : null;
    const record = { name: t('schedule.school') || 'School', day, start, end, going: true, recurrence: rule, startDate: rule.startDate };

    const apply = scope => {
      const events = data.schoolEvents || [];
      const eventIndex = id ? events.findIndex(ev => ev.id === id) : -1;
      if (eventIndex !== -1) {
        const ev = events[eventIndex];
        if (scopedDate && window.recurrence.normalizeRecurrence(ev).freq !== 'none') {
          const added = window.recurrence.applyEditScope(ev, scopedDate, scope,
            scope === 'one' ? { start, end } : { ...record });
          events[eventIndex] = ev;
          if (added) events.push({ ...added, type: 'school' });
        } else {
          events[eventIndex] = { ...ev, ...record };
        }
        data.schoolEvents = events;
      } else if (id && String(id).startsWith('school_') && data.schedule[day]) {
        if (scopedDate && window.recurrence.normalizeRecurrence({ ...base, day }).freq !== 'none') {
          const baseItem = { ...base, day, id: `school_${day}` };
          const added = window.recurrence.applyEditScope(baseItem, scopedDate, scope, scope === 'one'
            ? { start, end }
            : { ...record });
          data.schedule[day] = { ...baseItem };
          if (added) {
            data.schoolEvents = events;
            events.push({ ...added, id: `school_${day}_${Date.now()}`, type: 'school' });
          }
        } else {
          data.schedule[day] = { ...base, ...record };
        }
      } else {
        data.schedule[day] = { ...base, ...record };
      }
      _pendingEdit = null;
      window.storage && window.storage.saveAll(data);
      _closeModal('school-modal');
      refreshActiveView();
    };

    const targetItem = id ? schoolItemForId(id, data) : null;
    const repeats = targetItem ? window.recurrence.normalizeRecurrence(targetItem).freq !== 'none' : false;
    if (id && scopedDate && repeats) {
      window.components.showScopeDialog({
        title: t('repeat.editScope'),
        message: t('day_' + day) || day,
      }).then(scope => { if (scope) apply(scope); });
      return;
    }
    apply('all');
  }

  function _deleteSchool(id, date, data) {
    const events = data.schoolEvents || [];
    const eventIndex = events.findIndex(ev => ev.id === id);
    const event = eventIndex !== -1 ? events[eventIndex] : null;
    const day = event ? event.day : String(id || '').replace(/^school_/, '');
    const base = data.schedule && data.schedule[day];
    if (!base && !event) return;
    const seriesItem = event || { ...base, day, id: `school_${day}` };
    const repeats = window.recurrence.normalizeRecurrence(seriesItem).freq !== 'none';
    const finish = scope => {
      if (event) {
        if (scope === 'all') {
          data.schoolEvents = events.filter(ev => ev.id !== event.id);
        } else {
          window.recurrence.applyDeleteScope(event, date, scope);
          data.schoolEvents = events;
        }
      } else if (scope === 'all') {
        data.schedule[day] = { ...base, going: false };
        data.schoolEvents = events.filter(ev => ev.day !== day);
      } else {
        const current = { ...base, day, id: `school_${day}` };
        window.recurrence.applyDeleteScope(current, date, scope);
        data.schedule[day] = current;
      }
      window.storage && window.storage.saveAll(data);
      _closeDetail();
      refreshActiveView();
    };
    if (!repeats || !date) {
      window.components.showConfirm({
        title: t('confirmDelete') || 'Delete',
        message: t('confirmDelete') || 'Delete school hours?',
      }).then(ok => { if (ok) finish('all'); });
      return;
    }
    window.components.showScopeDialog({
      title: t('repeat.deleteScope'),
      message: t('day_' + day) || day,
    }).then(scope => { if (scope) finish(scope); });
  }

  function _openLessonModal(id) {
    ensureScheduleModals();
    const modal = document.getElementById('lesson-modal');
    if (!modal) return;
    if (id) {
      const data   = getData();
      const lesson = [...(data.lessons || []), ...(data.privateLessons || [])].find(l => l.id === id);
      if (lesson) {
        const scopedDate = (_pendingEdit && _pendingEdit.type === 'lesson' && _pendingEdit.id === id) ? _pendingEdit.date : '';
        const occ = (scopedDate && window.state && window.state._occurrenceFor)
          ? window.state._occurrenceFor(lesson, scopedDate) : lesson;
        document.getElementById('lesson-id').value         = lesson.id;
        document.getElementById('lesson-subject').value    = occ.subjectId || occ.subject ||
          lesson.subjectId || lesson.subject || '';
        document.getElementById('lesson-day').value        = lesson.day;
        window.components.setTimePicker('lesson-start', occ.start);
        window.components.setTimePicker('lesson-end', occ.end);
        document.getElementById('lesson-location').value   = occ.location || '';
        loadRecurrence('lesson', lesson);
        if (scopedDate) {
          const scopedDay = dateDayKey(scopedDate);
          window.components.setTimePicker(`lesson-start-${scopedDay}`, occ.start);
          window.components.setTimePicker(`lesson-end-${scopedDay}`, occ.end);
        }
        document.getElementById('lesson-modal-title').textContent = t('editLesson') || 'Edit Lesson';
      }
    } else {
      document.getElementById('lesson-id').value       = '';
      document.getElementById('lesson-subject').value  = '';
      window.components.setTimePicker('lesson-start', '16:00');
      window.components.setTimePicker('lesson-end', '17:00');
      document.getElementById('lesson-location').value = '';
      loadRecurrence('lesson', { day: DAY_KEYS[0], recurrence: { freq: 'weekly', interval: 1, byDay: [DAY_KEYS[0]], end: { type: 'never' }, startDate: localDateString(new Date()) } });
      document.getElementById('lesson-modal-title').textContent = t('addLesson') || 'Add Lesson';
    }
    _updateRecurrenceFields('lesson');
    document.getElementById('lesson-conflict-warning').classList.add('hidden');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (modal._focusCleanup) modal._focusCleanup();
    modal._focusCleanup = window.components.setupDialogFocus(modal, () => _closeModal('lesson-modal'));
  }

  function checkedRepeatDays(type) {
    return Array.from(document.querySelectorAll(`#${type}-weekdays input[data-repeat-day]:checked`)).map(i => i.value);
  }

  function setRepeatDays(type, days) {
    const set = new Set(days || []);
    document.querySelectorAll(`#${type}-weekdays input[data-repeat-day]`).forEach(input => {
      input.checked = set.has(input.value);
    });
  }

  function _updateRecurrenceFields(type) {
    const recurrence = document.getElementById(`${type}-recurrence`).value;
    const dateInput = document.getElementById(`${type}-recurrence-date`);
    const dayInput = document.getElementById(`${type}-day`);
    const daysWrap = document.getElementById(`${type}-weekdays`);
    const intervalInput = document.getElementById(`${type}-interval`);
    const showDays = recurrence === 'weekly' || recurrence === 'schoolDays';
    const repeating = recurrence !== 'none';

    dateInput.required = false;
    dateInput.min = localDateString(new Date());
    if (!dateInput.value) dateInput.value = localDateString(new Date());
    daysWrap.classList.toggle('hidden', !showDays);
    dayInput.disabled = recurrence !== 'weekly';

    if (recurrence === 'schoolDays') {
      setRepeatDays(type, DAY_KEYS.slice());
    } else if (recurrence === 'weekly' && checkedRepeatDays(type).length === 0) {
      setRepeatDays(type, [dayInput.value || DAY_KEYS[0]]);
    }

    const dayTimes = document.getElementById(`${type}-day-times`);
    const commonTimes = document.getElementById(`${type}-common-times`);
    if (dayTimes && commonTimes) {
      const useDayTimes = recurrence === 'weekly';
      dayTimes.classList.toggle('hidden', !useDayTimes);
      commonTimes.classList.toggle('hidden', useDayTimes);
      const selectedDays = new Set(checkedRepeatDays(type));
      dayTimes.querySelectorAll('[data-day-time-row]').forEach(row => {
        row.classList.toggle('hidden', !selectedDays.has(row.dataset.dayTimeRow));
      });
    }

    const units = {
      none: 'repeat.unitDays',
      daily: 'repeat.unitDays',
      weekly: 'repeat.unitWeeks',
      schoolDays: 'repeat.unitWeeks',
      monthly: 'repeat.unitMonths',
      yearly: 'repeat.unitYears'
    };
    document.getElementById(`${type}-interval-unit`).textContent = t(units[recurrence] || 'repeat.unitWeeks');
    intervalInput.disabled = !repeating || recurrence === 'schoolDays';
    if (intervalInput.disabled) intervalInput.value = '1';
    _updateRepeatEnd(type);
  }

  function _updateRepeatEnd(type) {
    const value = document.getElementById(`${type}-end-type`).value;
    const until = document.getElementById(`${type}-end-until`);
    const count = document.getElementById(`${type}-end-count`);
    until.classList.toggle('hidden', value !== 'until');
    count.classList.toggle('hidden', value !== 'count');
    until.min = localDateString(new Date());
    if (value === 'until' && !until.value) until.value = localDateString(new Date());
  }

  function _setRecurrenceDate(type) {
    const date = document.getElementById(`${type}-recurrence-date`).value;
    if (!date) return;
    document.getElementById(`${type}-day`).value = dateDayKey(date);
    if (document.getElementById(`${type}-recurrence`).value === 'weekly' && checkedRepeatDays(type).length === 0) {
      setRepeatDays(type, [dateDayKey(date)]);
    }
  }

  function buildRecurrence(type, existing) {
    const picked = document.getElementById(`${type}-recurrence`).value;
    const freq = picked === 'schoolDays' ? 'weekly' : picked;
    let byDay = [];
    if (picked === 'schoolDays') byDay = DAY_KEYS.slice();
    else if (freq === 'weekly') byDay = checkedRepeatDays(type);
    if (freq === 'weekly' && byDay.length === 0) {
      byDay = [document.getElementById(`${type}-day`).value || DAY_KEYS[0]];
    }
    const startDate = document.getElementById(`${type}-recurrence-date`).value ||
      (existing && (existing.startDate || existing.date)) ||
      localDateString(new Date());
    const endType = document.getElementById(`${type}-end-type`)?.value || 'never';
    const end = { type: endType };
    if (endType === 'until') end.until = document.getElementById(`${type}-end-until`).value || startDate;
    if (endType === 'count') end.count = Math.max(1, parseInt(document.getElementById(`${type}-end-count`).value, 10) || 1);
    const interval = freq === 'none' || picked === 'schoolDays'
      ? 1
      : Math.max(1, parseInt(document.getElementById(`${type}-interval`).value, 10) || 1);
    const timesByDay = {};
    if (freq === 'weekly' && type !== 'school' && picked !== 'schoolDays') {
      byDay.forEach(day => {
        timesByDay[day] = {
          start: document.getElementById(`${type}-start-${day}`).value,
          end: document.getElementById(`${type}-end-${day}`).value,
        };
      });
    }
    return {
      freq,
      interval,
      byDay: freq === 'weekly' ? byDay : [],
      monthDay: existing && existing.recurrence && existing.recurrence.monthDay ? existing.recurrence.monthDay : undefined,
      nth: existing && existing.recurrence && existing.recurrence.nth ? existing.recurrence.nth : undefined,
      end,
      exceptions: (existing && existing.recurrence && existing.recurrence.exceptions) || [],
      overrides: (existing && existing.recurrence && existing.recurrence.overrides) || {},
      timesByDay,
      startDate
    };
  }

  function loadRecurrence(type, item) {
    const rule = window.recurrence && item
      ? window.recurrence.normalizeRecurrence(item)
      : { freq: item && item.recurrence === 'once' ? 'none' : 'weekly', interval: 1, byDay: [], end: { type: 'never' } };
    const isSchoolDays = rule.freq === 'weekly' && Array.isArray(rule.byDay) && rule.byDay.length === 7 &&
      !Object.keys(rule.timesByDay || {}).length;
    let value = isSchoolDays ? 'schoolDays' : rule.freq;
    if (!['none', 'daily', 'weekly', 'monthly', 'yearly', 'schoolDays'].includes(value)) value = 'weekly';
    if (item && item.day) document.getElementById(`${type}-day`).value = item.day;
    document.getElementById(`${type}-recurrence`).value = value;
    document.getElementById(`${type}-interval`).value = rule.interval || 1;
    setRepeatDays(type, (rule.byDay && rule.byDay.length) ? rule.byDay : (item && item.day ? [item.day] : []));
    const end = rule.end || { type: 'never' };
    document.getElementById(`${type}-end-type`).value = end.type || 'never';
    document.getElementById(`${type}-end-until`).value = end.until || '';
    document.getElementById(`${type}-end-count`).value = end.count || 10;
    document.getElementById(`${type}-recurrence-date`).value =
      rule.startDate || (item && item.date) || localDateString(new Date());
    if (type !== 'school') {
      DAY_KEYS.forEach(day => {
        const times = (rule.timesByDay || {})[day] || {};
        window.components.setTimePicker(`${type}-start-${day}`, times.start || (item && item.start) || (type === 'lesson' ? '16:00' : '18:00'));
        window.components.setTimePicker(`${type}-end-${day}`, times.end || (item && item.end) || (type === 'lesson' ? '17:00' : '19:00'));
      });
    }
  }

  function timesForDay(rule, day, fallbackStart, fallbackEnd) {
    const dayTimes = rule.freq === 'weekly' && rule.timesByDay ? rule.timesByDay[day] : null;
    return {
      start: (dayTimes && dayTimes.start) || fallbackStart,
      end: (dayTimes && dayTimes.end) || fallbackEnd,
    };
  }

  function getScheduledTimes(rule, fallbackStart, fallbackEnd) {
    const days = rule.freq === 'weekly'
      ? rule.byDay
      : [rule.byDay[0] || dateDayKey(rule.startDate)];
    return days.map(day => ({ day, ...timesForDay(rule, day, fallbackStart, fallbackEnd) }));
  }

  function _closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    modal.style.display = 'none';
    if (modal._focusCleanup) {
      modal._focusCleanup();
      modal._focusCleanup = null;
    }
    if (id === 'event-detail-modal' && _detailCleanup) {
      _detailCleanup();
      _detailCleanup = null;
    }
  }

  function _closeDetail() {
    _closeModal('event-detail-modal');
  }

  function _saveLesson() {
    const subject    = document.getElementById('lesson-subject').value;
    const fallbackStart = document.getElementById('lesson-start').value;
    const fallbackEnd   = document.getElementById('lesson-end').value;
    const location   = document.getElementById('lesson-location').value.trim();
    const id         = document.getElementById('lesson-id').value;
    const data       = getData();
    const existing   = id ? [...(data.lessons || []), ...(data.privateLessons || [])].find(l => l.id === id) : null;
    const rule       = buildRecurrence('lesson', existing);
    const scheduledTimes = getScheduledTimes(rule, fallbackStart, fallbackEnd);
    const primaryTime = scheduledTimes[0] || { day: dateDayKey(rule.startDate), start: fallbackStart, end: fallbackEnd };
    const eventDay = primaryTime.day;

    if (!scheduledTimes.length || scheduledTimes.some(times => !times.start || !times.end)) {
      window.components.showToast(t('schedule.enterStartEnd') || t('timeRequired') || 'Please enter start and end times.', 'error');
      return;
    }
    if (scheduledTimes.some(times => !Number.isFinite(timeToMinutes(times.start)) ||
        !Number.isFinite(timeToMinutes(times.end)) || timeToMinutes(times.start) >= timeToMinutes(times.end))) {
      window.components.showToast(t('schedule.endTimeAfterStart') || t('invalidTime') || 'End time must be after start time.', 'error');
      return;
    }
    if (rule.freq === 'weekly' && rule.byDay.length === 0) {
      if (window.components) window.components.showToast(t('recurrenceDateRequired'), 'warning');
      return;
    }

    // Check conflict
    for (const times of scheduledTimes) {
      const conflict = window.scheduler && window.scheduler.checkConflict
        ? window.scheduler.checkConflict({ day: times.day, start: times.start, end: times.end }, id || null)
        : null;
      if (conflict && conflict.conflict) {
        document.getElementById('lesson-conflict-msg').textContent = conflict.message || t('timeConflict') || 'Time conflict detected.';
        document.getElementById('lesson-conflict-warning').classList.remove('hidden');
        return;
      }
    }

    if (!data.lessons) data.lessons = [];
    const duplicateLesson = [...data.lessons, ...(data.privateLessons || [])].some(lesson => lesson.id !== id &&
      lesson.day === eventDay && lesson.start === primaryTime.start && lesson.end === primaryTime.end &&
      sameRecurrence(lesson, { day: eventDay, startDate: rule.startDate, recurrence: rule }) &&
      (lesson.subject || lesson.subjectId || lesson.name || '') === subject);
    if (duplicateLesson) {
      if (window.components) window.components.showToast(t('schedule.lessonExists'), 'warning');
      return;
    }

    const subjectName = subject
      ? (document.getElementById('lesson-subject').selectedOptions[0]?.textContent || subject)
      : '';
    const record = {
      subject,
      name: subjectName || undefined,
      day: eventDay,
      start: primaryTime.start,
      end: primaryTime.end,
      location,
      recurrence: rule,
      startDate: rule.startDate,
      date: rule.freq === 'none' ? rule.startDate : undefined
    };
    const scopedDate = _pendingEdit && _pendingEdit.type === 'lesson' && _pendingEdit.id === id
      ? _pendingEdit.date : null;

    const apply = scope => {
      if (!id) {
        data.lessons.push({ id: `lesson_${Date.now()}`, ...record });
      } else if (scopedDate && existing) {
        const scopedTime = scheduledTimes.find(times => times.day === dateDayKey(scopedDate)) || primaryTime;
        const override = { start: scopedTime.start, end: scopedTime.end, location, name: subjectName || undefined };
        const followingChanges = { ...record, recurrence: rule };
        const added = window.recurrence.applyEditScope(existing, scopedDate, scope, scope === 'one' ? override : followingChanges);
        if (added) data.lessons.push(added);
      } else {
        const idx = data.lessons.findIndex(l => l.id === id);
        if (idx !== -1) data.lessons[idx] = { ...data.lessons[idx], ...record };
        else {
          const legacyIdx = (data.privateLessons || []).findIndex(l => l.id === id);
          if (legacyIdx !== -1) data.privateLessons[legacyIdx] = { ...data.privateLessons[legacyIdx], ...record };
        }
      }
      _pendingEdit = null;
      window.storage && window.storage.saveAll(data);
      _closeModal('lesson-modal');
      refreshActiveView();
    };

    if (id && scopedDate && window.recurrence.normalizeRecurrence(existing).freq !== 'none') {
      window.components.showScopeDialog({
        title: t('repeat.editScope'),
        message: subjectName || t('editLesson'),
      }).then(scope => { if (scope) apply(scope); });
      return;
    }
    apply('all');
  }

  function _editLesson(id)   { _pendingEdit = null; _openLessonModal(id); }
  function _deleteLesson(id) {
    window.components.showConfirm({
      title: t('confirmDelete') || 'Delete',
      message: t('schedule.deleteLessonConfirm') || t('confirmDelete') || 'Delete this lesson?',
    }).then(ok => {
      if (!ok) return;
      const data = getData();
      data.lessons = (data.lessons || []).filter(l => l.id !== id);
      data.privateLessons = (data.privateLessons || []).filter(l => l.id !== id);
      window.storage && window.storage.saveAll(data);
      render();
    });
  }

  function _openHobbyModal(id) {
    ensureScheduleModals();
    const modal = document.getElementById('hobby-modal');
    if (!modal) return;
    if (id) {
      const data  = getData();
      const hobby = (data.hobbies || []).find(h => h.id === id);
      if (hobby) {
        const scopedDate = (_pendingEdit && _pendingEdit.type === 'hobby' && _pendingEdit.id === id) ? _pendingEdit.date : '';
        const occ = (scopedDate && window.state && window.state._occurrenceFor)
          ? window.state._occurrenceFor(hobby, scopedDate) : hobby;
        document.getElementById('hobby-id').value    = hobby.id;
        document.getElementById('hobby-name').value  = occ.name;
        document.getElementById('hobby-day').value   = hobby.day;
        window.components.setTimePicker('hobby-start', occ.start);
        window.components.setTimePicker('hobby-end', occ.end);
        loadRecurrence('hobby', hobby);
        if (scopedDate) {
          const scopedDay = dateDayKey(scopedDate);
          window.components.setTimePicker(`hobby-start-${scopedDay}`, occ.start);
          window.components.setTimePicker(`hobby-end-${scopedDay}`, occ.end);
        }
        document.getElementById('hobby-modal-title').textContent = t('editHobby') || 'Edit Hobby';
      }
    } else {
      document.getElementById('hobby-id').value    = '';
      document.getElementById('hobby-name').value  = '';
      window.components.setTimePicker('hobby-start', '18:00');
      window.components.setTimePicker('hobby-end', '19:00');
      loadRecurrence('hobby', { day: DAY_KEYS[0], recurrence: { freq: 'weekly', interval: 1, byDay: [DAY_KEYS[0]], end: { type: 'never' }, startDate: localDateString(new Date()) } });
      document.getElementById('hobby-modal-title').textContent = t('addHobby') || 'Add Hobby';
    }
    _updateRecurrenceFields('hobby');
    document.getElementById('hobby-conflict-warning').classList.add('hidden');
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    if (modal._focusCleanup) modal._focusCleanup();
    modal._focusCleanup = window.components.setupDialogFocus(modal, () => _closeModal('hobby-modal'));
  }

  function _saveHobby() {
    const name  = document.getElementById('hobby-name').value.trim();
    const fallbackStart = document.getElementById('hobby-start').value;
    const fallbackEnd   = document.getElementById('hobby-end').value;
    const id    = document.getElementById('hobby-id').value;
    const data  = getData();
    const existing = id ? (data.hobbies || []).find(h => h.id === id) : null;
    const rule  = buildRecurrence('hobby', existing);
    const scheduledTimes = getScheduledTimes(rule, fallbackStart, fallbackEnd);
    const primaryTime = scheduledTimes[0] || { day: dateDayKey(rule.startDate), start: fallbackStart, end: fallbackEnd };
    const eventDay = primaryTime.day;

    if (!name) { window.components.showToast(t('schedule.hobbyNameRequired') || t('hobbyNameRequired') || 'Hobby name is required.', 'error'); return; }
    if (!scheduledTimes.length || scheduledTimes.some(times => !times.start || !times.end)) {
      window.components.showToast(t('schedule.enterStartEnd') || t('timeRequired') || 'Please enter start and end times.', 'error');
      return;
    }
    if (scheduledTimes.some(times => !Number.isFinite(timeToMinutes(times.start)) ||
        !Number.isFinite(timeToMinutes(times.end)) || timeToMinutes(times.start) >= timeToMinutes(times.end))) {
      window.components.showToast(t('schedule.endTimeAfterStart') || t('invalidTime') || 'End time must be after start time.', 'error');
      return;
    }

    for (const times of scheduledTimes) {
      const conflict = window.scheduler && window.scheduler.checkConflict
        ? window.scheduler.checkConflict({ day: times.day, start: times.start, end: times.end }, id || null)
        : null;
      if (conflict && conflict.conflict) {
        document.getElementById('hobby-conflict-msg').textContent = conflict.message || t('timeConflict') || 'Time conflict detected.';
        document.getElementById('hobby-conflict-warning').classList.remove('hidden');
        return;
      }
    }

    if (!data.hobbies) data.hobbies = [];
    const duplicateHobby = data.hobbies.some(hobby => hobby.id !== id && hobby.day === eventDay &&
      hobby.start === primaryTime.start && hobby.end === primaryTime.end &&
      sameRecurrence(hobby, { day: eventDay, startDate: rule.startDate, recurrence: rule }) &&
      String(hobby.name || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase());
    if (duplicateHobby) {
      if (window.components) window.components.showToast(t('schedule.hobbyExists'), 'warning');
      return;
    }

    const record = {
      name,
      day: eventDay,
      start: primaryTime.start,
      end: primaryTime.end,
      recurrence: rule,
      startDate: rule.startDate,
      date: rule.freq === 'none' ? rule.startDate : undefined
    };
    const scopedDate = _pendingEdit && _pendingEdit.type === 'hobby' && _pendingEdit.id === id
      ? _pendingEdit.date : null;
    const apply = scope => {
      if (!id) {
        data.hobbies.push({ id: `hobby_${Date.now()}`, ...record });
      } else if (scopedDate && existing) {
        const scopedTime = scheduledTimes.find(times => times.day === dateDayKey(scopedDate)) || primaryTime;
        const override = { start: scopedTime.start, end: scopedTime.end, name };
        const followingChanges = { ...record, recurrence: rule };
        const added = window.recurrence.applyEditScope(existing, scopedDate, scope, scope === 'one' ? override : followingChanges);
        if (added) data.hobbies.push(added);
      } else {
        const idx = data.hobbies.findIndex(h => h.id === id);
        if (idx !== -1) data.hobbies[idx] = { ...data.hobbies[idx], ...record };
      }
      _pendingEdit = null;
      window.storage && window.storage.saveAll(data);
      _closeModal('hobby-modal');
      refreshActiveView();
    };

    if (id && scopedDate && window.recurrence.normalizeRecurrence(existing).freq !== 'none') {
      window.components.showScopeDialog({
        title: t('repeat.editScope'),
        message: name,
      }).then(scope => { if (scope) apply(scope); });
      return;
    }
    apply('all');
  }

  function _editHobby(id)   { _pendingEdit = null; _openHobbyModal(id); }
  function _deleteHobby(id) {
    window.components.showConfirm({
      title: t('confirmDelete') || 'Delete',
      message: t('schedule.deleteHobbyConfirm') || t('confirmDelete') || 'Delete this hobby?',
    }).then(ok => {
      if (!ok) return;
      const data = getData();
      data.hobbies = (data.hobbies || []).filter(h => h.id !== id);
      window.storage && window.storage.saveAll(data);
      render();
    });
  }

  function findSeries(type, id, data) {
    if (type === 'lesson') return [...(data.lessons || []), ...(data.privateLessons || [])].find(l => l.id === id);
    if (type === 'hobby') return (data.hobbies || []).find(h => h.id === id);
    if (type === 'task') return (data.tasks || []).find(t => t.id === id);
    return null;
  }

  function removeSeries(type, id, data) {
    if (type === 'lesson') {
      data.lessons = (data.lessons || []).filter(l => l.id !== id);
      data.privateLessons = (data.privateLessons || []).filter(l => l.id !== id);
    } else if (type === 'hobby') {
      data.hobbies = (data.hobbies || []).filter(h => h.id !== id);
    } else if (type === 'task') {
      data.tasks = (data.tasks || []).filter(t => t.id !== id);
    }
  }

  function _deleteOccurrence(type, id, date) {
    const data = getData();
    if (type === 'study') {
      window.components.showConfirm({
        title: t('confirmDelete') || 'Delete',
        message: t('confirmDelete') || 'Delete this study session?',
      }).then(ok => {
        if (!ok) return;
        data.studySessions = (data.studySessions || []).filter(s => s.id !== id);
        window.storage && window.storage.saveAll(data);
        _closeDetail();
        refreshActiveView();
      });
      return;
    }

    if (type === 'school') {
      _deleteSchool(id, date, data);
      return;
    }

    const item = findSeries(type, id, data);
    if (!item) return;
    const rule = window.recurrence.normalizeRecurrence(item);
    const repeats = rule.freq !== 'none';
    const finish = scope => {
      if (!scope) return;
      if (scope !== 'all' && !date) scope = 'all';
      const result = window.recurrence.applyDeleteScope(item, date, scope);
      if (result.remove) removeSeries(type, id, data);
      window.storage && window.storage.saveAll(data);
      _closeDetail();
      refreshActiveView();
    };
    if (!repeats || !date) {
      window.components.showConfirm({
        title: t('confirmDelete') || 'Delete',
        message: t('confirmDelete') || 'Delete?',
      }).then(ok => { if (ok) finish('all'); });
      return;
    }
    window.components.showScopeDialog({
      title: t('repeat.deleteScope'),
      message: item.title || item.name || item.subject || '',
    }).then(finish);
  }

  function _editOccurrence(type, id, date) {
    _closeDetail();
    _pendingEdit = date ? { type, id, date } : null;
    if (type === 'lesson') _openLessonModal(id);
    else if (type === 'hobby') _openHobbyModal(id);
    else if (type === 'task') window.tasksUI && window.tasksUI._openEditModal(id, date);
    else if (type === 'school') _openSchoolModal(id, date);
  }

  function _editSeries(type, id, date) { _editOccurrence(type, id, date); }

  function findEventSource(type, id, data) {
    if (type === 'lesson') return [...(data.lessons || []), ...(data.privateLessons || [])].find(l => l.id === id);
    if (type === 'hobby') return (data.hobbies || []).find(h => h.id === id);
    if (type === 'task') return (data.tasks || []).find(t => t.id === id);
    if (type === 'school') {
      const schoolDays = Object.entries(data.schedule || {}).map(([day, d]) => ({ ...d, day, id: d.id || `school_${day}` }));
      return schoolDays.find(s => s.id === id) || (data.schoolEvents || []).find(s => s.id === id);
    }
    if (type === 'study') return (data.studySessions || []).find(s => s.id === id);
    return null;
  }

  function _onCardClick(el) {
    const id   = el.dataset.id;
    const type = el.dataset.type;
    const data = getData();
    const occurrenceDate = el.dataset.date || '';
    const item = findEventSource(type, id, data);

    const modal   = document.getElementById('event-detail-modal');
    const content = document.getElementById('event-detail-content');
    if (!modal || !content) return;

    if (item) {
      const rule = window.recurrence ? window.recurrence.normalizeRecurrence(item) : { freq: 'none' };
      const occ = (occurrenceDate && window.state && window.state._occurrenceFor)
        ? window.state._occurrenceFor(item, occurrenceDate) : item;
      const canEdit = ['lesson', 'hobby', 'school', 'task'].includes(type);
      const actions = canEdit
        ? `<div class="flex gap-2 mt-4">
             <button id="event-detail-edit" class="flex-1 btn-primary text-sm"
                     onclick="scheduleUI._editOccurrence('${type}','${item.id}','${occurrenceDate}')">${t('edit') || 'Edit'}</button>
             <button id="event-detail-delete" class="flex-1 border border-red-300 text-red-500 rounded-xl py-2 text-sm"
                     onclick="scheduleUI._deleteOccurrence('${type}','${item.id}','${occurrenceDate}')">${t('delete') || 'Delete'}</button>
           </div>`
        : `<div class="mt-4"><button class="w-full border border-red-300 text-red-500 rounded-xl py-2 text-sm"
                     onclick="scheduleUI._deleteOccurrence('${type}','${item.id}','${occurrenceDate}')">${t('delete') || 'Delete'}</button></div>`;
      const rawTitle = occ.label || occ.title || occ.name || `${type} ${rule.freq !== 'none' ? `· ${recurrenceLabel(item)}` : ''}`;
      const title = window.components && window.components.escapeHtml ? window.components.escapeHtml(rawTitle) : rawTitle;
      const startTime = occ.start || occ.time;
      const endTime = occ.end || (occ.time ? minutesToTime(timeToMinutes(occ.time) + 30) : '');
      const safeLoc = occ.location ? (window.components && window.components.escapeHtml ? window.components.escapeHtml(occ.location) : occ.location) : '';
      const safeNotes = occ.notes ? (window.components && window.components.escapeHtml ? window.components.escapeHtml(occ.notes) : occ.notes) : '';
      content.innerHTML = `
        <h3 id="event-detail-title" class="font-bold text-lg mb-3">${title}</h3>
        <p class="text-sm text-gray-600 dark:text-gray-400 mb-1"><strong>${t('type') || 'Type'}:</strong> ${t('eventType.' + type) || type}</p>
        ${startTime ? `<p class="text-sm text-gray-600 dark:text-gray-400 mb-1"><strong>${t('time') || 'Time'}:</strong> ${window.components.formatTimeRange(startTime, endTime)}</p>` : ''}
        ${occurrenceDate ? `<p class="text-sm text-gray-600 dark:text-gray-400 mb-1"><strong>${t('date') || 'Date'}:</strong> ${window.components.formatDate(occurrenceDate)}</p>` : ''}
        ${rule.freq !== 'none' ? `<p class="text-sm text-gray-600 dark:text-gray-400 mb-1"><strong>${t('repeat.summary')}:</strong> ${recurrenceLabel(item)}</p>` : ''}
        ${safeLoc ? `<p class="text-sm text-gray-600 dark:text-gray-400 mb-1"><strong>${t('location') || 'Location'}:</strong> ${safeLoc}</p>` : ''}
        ${safeNotes ? `<p class="text-sm text-gray-600 dark:text-gray-400 mt-2">${safeNotes}</p>` : ''}
        ${actions}`;
    } else {
      content.innerHTML = `<p class="text-sm text-gray-600">${el.querySelector('.font-semibold')?.textContent || ''}</p>`;
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
    modal.style.display = 'flex';
    const box = document.getElementById('event-detail-box');
    if (_detailCleanup) _detailCleanup();
    _detailCleanup = window.components && window.components.setupDialogFocus
      ? window.components.setupDialogFocus(box, _closeDetail)
      : null;
  }

  /* ─── public API ─────────────────────────────────────── */
  window.scheduleUI = {
    render,
    renderEventCard,
    _setTab,
    _changeWeek,
    _updateTimeLine,
    _toggleSchoolDay,
    _setSchoolTime,
    _openSchoolModal,
    _saveSchool,
    _openLessonModal,
    _updateRecurrenceFields,
    _updateRepeatEnd,
    _setRecurrenceDate,
    _closeModal,
    _closeDetail,
    _saveLesson,
    _editLesson,
    _deleteLesson,
    _openHobbyModal,
    _saveHobby,
    _editHobby,
    _deleteHobby,
    _onCardClick,
    _deleteOccurrence,
    _editOccurrence,
    _editSeries,
  };
})();
