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
            <label class="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-gray-200 dark:border-gray-700 text-xs cursor-pointer">
              <input type="checkbox" data-repeat-day value="${k}" class="accent-indigo-600">
              <span>${t('day_' + k)}</span>
            </label>`).join('')}
        </div>
        <div class="flex flex-wrap items-center gap-2 text-sm">
          <select id="${type}-end-type" onchange="scheduleUI._updateRepeatEnd('${type}')"
                  class="border rounded-lg px-2 py-1 dark:bg-gray-800 dark:border-gray-600">
            <option value="never">${t('repeat.forever')}</option>
            <option value="until">${t('repeat.until')}</option>
            <option value="count">${t('repeat.count')}</option>
          </select>
          <input type="date" id="${type}-end-until" class="hidden border rounded-lg px-2 py-1 dark:bg-gray-800 dark:border-gray-600">
          <input type="number" min="1" value="10" id="${type}-end-count"
                 class="hidden w-20 border rounded-lg px-2 py-1 dark:bg-gray-800 dark:border-gray-600">
        </div>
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

    // School block
    const schoolDay = (data.schedule || {})[dayKey];
    if (schoolDay && schoolDay.going) {
      events.push({
        type: 'school',
        label: t('school') || 'School',
        start: schoolDay.start || '08:00',
        end:   schoolDay.end   || '14:00',
        location: '',
      });
    }

    // Private lessons; older backups may contain aliases in both arrays.
    const seenLessons = new Set();
    [...(data.lessons || []), ...(data.privateLessons || [])].forEach(l => {
      const lessonKey = l.id || `${l.day}|${l.start}|${l.end}|${l.subject || l.subjectId || l.name}`;
      if (seenLessons.has(lessonKey)) return;
      seenLessons.add(lessonKey);
      if (occursOn(l, dateStr)) {
        const occ = window.state && window.state._occurrenceFor
          ? window.state._occurrenceFor(l, dateStr) : l;
        events.push({
          type: 'lesson',
          label: occ.name || occ.subject || 'Lesson',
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

    // Tasks with times on matching date
    (data.tasks || []).filter(tk => tk.date === dateStr && tk.time).forEach(tk => {
      events.push({
        type: 'task',
        label: tk.title,
        start: tk.time,
        end:   minutesToTime(timeToMinutes(tk.time) + 30),
        location: '',
        id: tk.id,
        raw: tk,
      });
    });

    // Study sessions
    (data.studySessions || []).filter(s => s.date === dateStr).forEach(s => {
      const start = s.start || s.time || '09:00';
      events.push({
        type: 'study',
        label: s.subject || 'Study',
        start,
        end: s.end || minutesToTime(timeToMinutes(start) + (s.duration || 60)),
        location: '',
        id: s.id,
        raw: s,
      });
    });

    return events.sort((a, b) => timeToMinutes(a.start) - timeToMinutes(b.start));
  }

  /* ─── renderEventCard ────────────────────────────────── */
  function renderEventCard(item, type) {
    const color = TYPE_COLORS[type] || TYPE_COLORS.task;
    const loc   = item.location ? `<span class="text-xs opacity-70 ml-1">📍${item.location}</span>` : '';
    return `
      <div class="event-card h-full overflow-hidden border-l-4 rounded-lg px-2 py-1 cursor-pointer text-xs select-none ${color}"
           data-id="${item.id || ''}" data-type="${type}" data-date="${item.occurrenceDate || ''}"
           onclick="scheduleUI._onCardClick(this)">
        <div class="font-semibold truncate">${item.label}</div>
        <div class="opacity-80">${window.components.formatTimeRange(item.start, item.end)}${loc}</div>
      </div>`;
  }

  /* ─── Week View ──────────────────────────────────────── */
  function renderWeekView(data) {
    const today = new Date();
    const todayKey = getTodayKey();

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
      const diff = idx - ((today.getDay() + 1) % 7);
      const d    = new Date(today);
      d.setDate(today.getDate() + diff);
      const dateStr = `${d.getDate()}/${d.getMonth()+1}`;
      const isToday = key === todayKey;
      const events  = getEventsForDay(key, data, localDateString(d));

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
            <span class="text-xs font-normal opacity-70">${dateStr}</span>
          </div>
          <div class="relative" style="height:${bodyRem}rem">
            ${hourLines.join('')}
            ${blocks}
          </div>
        </div>`;
    }).join('');

    // Time gutter
    const timeGutter = timeSlots.map(slot =>
      `<div class="text-right pr-2 text-xs text-gray-400 dark:text-gray-600" style="height:${ROW_H}rem;line-height:${ROW_H}rem">${slot}</div>`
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
        <div class="absolute -top-4 text-xs text-red-500 font-semibold timeline-time">${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}</div>
      </div>`;

    // Hour rows
    timeSlots.forEach(h => {
      const topPct = ((h - HOUR_START) / (HOUR_END - HOUR_START)) * 100;
      html += `
        <div class="absolute schedule-hour-line border-t border-gray-100 dark:border-gray-800" style="top:${topPct}%">
          <span class="absolute text-xs text-gray-400 dark:text-gray-600 -top-2 schedule-hour-label w-14 text-end pe-2">
            ${String(h).padStart(2,'0')}:00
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
             data-id="${ev.id || ''}" data-type="${ev.type}"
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
    const subjects = (data.subjects || []).map(s => {
      const name = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
      return `<option value="${s.id}">${name}</option>`;
    }).join('');

    const daysOptions = DAY_KEYS.map((k, i) =>
      `<option value="${k}">${t('day_' + k) || DAYS_EN[i]}</option>`
    ).join('');
    const recurrenceOptions = ['none', 'daily', 'weekly', 'monthly', 'yearly', 'schoolDays'].map(value =>
      `<option value="${value}">${t('repeat.' + value)}</option>`
    ).join('');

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
      const subj = (data.subjects || []).find(s => s.id === l.subject || s.name === l.subject);
      const subjectLabel = subj
        ? ((window.curriculum && window.curriculum.subjectDisplayName(subj, lang)) || subj.name)
        : (l.subject || l.name);
      const dayName = t('day_' + l.day) || DAYS_EN[DAY_KEYS.indexOf(l.day)] || l.day;
      return `
      <div class="lesson-row flex items-center gap-2 py-2 border-t border-gray-100 dark:border-gray-700">
        <div class="flex-1 text-sm">
          <span class="font-semibold">${subjectLabel}</span>
          <span class="text-gray-500 ml-2">${dayName} ${window.components.formatTimeRange(l.start, l.end)} · ${recurrenceLabel(l)}${recurrenceSuffix(l)}</span>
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
      const dayName = t('day_' + h.day) || DAYS_EN[DAY_KEYS.indexOf(h.day)] || h.day;
      return `
      <div class="hobby-row flex items-center gap-2 py-2 border-t border-gray-100 dark:border-gray-700">
        <div class="flex-1 text-sm">
          <span class="font-semibold">${h.name}</span>
          <span class="text-gray-500 ml-2">${dayName} ${window.components.formatTimeRange(h.start, h.end)} · ${recurrenceLabel(h)}${recurrenceSuffix(h)}</span>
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
      </div>

      <!-- Lesson Modal -->
      <div id="lesson-modal" class="fixed inset-0 bg-black/50 z-50 hidden items-center justify-center p-4">
        <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
          <h4 class="font-bold text-lg mb-4" id="lesson-modal-title">${t('addLesson') || 'Add Lesson'}</h4>
          <input type="hidden" id="lesson-id">
          <div class="space-y-3">
            <div>
              <label class="block text-sm font-medium mb-1">${t('subject') || 'Subject'}</label>
              <select id="lesson-subject" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                <option value="">${t('selectSubject') || '— Select subject —'}</option>
                ${subjects}
              </select>
            </div>
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium mb-1">${t('day') || 'Day'}</label>
                <select id="lesson-day" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                  ${daysOptions}
                </select>
              </div>
              <div>
                <label class="block text-sm font-medium mb-1">${t('recurrence')}</label>
                <select id="lesson-recurrence" onchange="scheduleUI._updateRecurrenceFields('lesson')" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                  ${recurrenceOptions}
                </select>
              </div>
            </div>
            <div id="lesson-recurrence-date-wrap">
              <label class="block text-sm font-medium mb-1">${t('firstOccurrence')}</label>
              <input type="date" id="lesson-recurrence-date" onchange="scheduleUI._setRecurrenceDate('lesson')" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
            </div>
            ${repeatFields('lesson')}
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium mb-1">${t('startTime') || 'Start'}</label>
                ${window.components.timePicker('lesson-start', '16:00', { label: t('startTime') || 'Start' })}
              </div>
              <div>
                <label class="block text-sm font-medium mb-1">${t('endTime') || 'End'}</label>
                ${window.components.timePicker('lesson-end', '17:00', { label: t('endTime') || 'End' })}
              </div>
            </div>
            <div>
              <label class="block text-sm font-medium mb-1">${t('location') || 'Location'}</label>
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
      <div id="hobby-modal" class="fixed inset-0 bg-black/50 z-50 hidden items-center justify-center p-4">
        <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] overflow-y-auto p-6">
          <h4 class="font-bold text-lg mb-4" id="hobby-modal-title">${t('addHobby') || 'Add Hobby'}</h4>
          <input type="hidden" id="hobby-id">
          <div class="space-y-3">
            <div>
              <label class="block text-sm font-medium mb-1">${t('hobbyName') || 'Hobby Name'}</label>
              <input type="text" id="hobby-name" placeholder="${t('hobbyNamePlaceholder') || 'e.g. Guitar, Swimming'}"
                     class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
            </div>
            <div>
              <label class="block text-sm font-medium mb-1">${t('day') || 'Day'}</label>
              <select id="hobby-day" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                ${daysOptions}
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium mb-1">${t('recurrence')}</label>
              <select id="hobby-recurrence" onchange="scheduleUI._updateRecurrenceFields('hobby')" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
                ${recurrenceOptions}
              </select>
            </div>
            <div id="hobby-recurrence-date-wrap">
              <label class="block text-sm font-medium mb-1">${t('firstOccurrence')}</label>
              <input type="date" id="hobby-recurrence-date" onchange="scheduleUI._setRecurrenceDate('hobby')" class="w-full border rounded-lg px-3 py-2 dark:bg-gray-800 dark:border-gray-600">
            </div>
            ${repeatFields('hobby')}
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label class="block text-sm font-medium mb-1">${t('startTime') || 'Start'}</label>
                ${window.components.timePicker('hobby-start', '18:00', { label: t('startTime') || 'Start' })}
              </div>
              <div>
                <label class="block text-sm font-medium mb-1">${t('endTime') || 'End'}</label>
                ${window.components.timePicker('hobby-end', '19:00', { label: t('endTime') || 'End' })}
              </div>
            </div>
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
      </div>

      <!-- Event Detail Modal -->
      <div id="event-detail-modal" class="fixed inset-0 bg-black/50 z-50 hidden items-center justify-center p-4">
        <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm p-6">
          <div id="event-detail-content"></div>
          <button class="mt-4 w-full border rounded-lg py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
                  onclick="scheduleUI._closeModal('event-detail-modal')">${t('close') || 'Close'}</button>
        </div>
      </div>`;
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
        <div id="schedule-content">
          ${content}
        </div>
      </div>`;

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

  function _updateTimeLine() {
    const line = document.getElementById('current-time-line');
    if (!line) return;
    const now     = new Date();
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const pct     = Math.max(0, Math.min(100,
      ((nowMins - HOUR_START * 60) / ((HOUR_END - HOUR_START) * 60)) * 100
    ));
    line.style.top = `${pct}%`;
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
    data.schedule[dayKey] = proposed;
    window.storage && window.storage.saveAll(data);
  }

  function _openLessonModal(id) {
    const modal = document.getElementById('lesson-modal');
    if (!modal) return;
    if (id) {
      const data   = getData();
      const lesson = [...(data.lessons || []), ...(data.privateLessons || [])].find(l => l.id === id);
      if (lesson) {
        document.getElementById('lesson-id').value         = lesson.id;
        document.getElementById('lesson-subject').value    = lesson.subject || '';
        document.getElementById('lesson-day').value        = lesson.day;
        window.components.setTimePicker('lesson-start', lesson.start);
        window.components.setTimePicker('lesson-end', lesson.end);
        document.getElementById('lesson-location').value   = lesson.location || '';
        loadRecurrence('lesson', lesson);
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
    return {
      freq,
      interval,
      byDay: freq === 'weekly' ? byDay : [],
      monthDay: existing && existing.recurrence && existing.recurrence.monthDay ? existing.recurrence.monthDay : undefined,
      nth: existing && existing.recurrence && existing.recurrence.nth ? existing.recurrence.nth : undefined,
      end,
      exceptions: (existing && existing.recurrence && existing.recurrence.exceptions) || [],
      overrides: (existing && existing.recurrence && existing.recurrence.overrides) || {},
      startDate
    };
  }

  function loadRecurrence(type, item) {
    const rule = window.recurrence && item
      ? window.recurrence.normalizeRecurrence(item)
      : { freq: item && item.recurrence === 'once' ? 'none' : 'weekly', interval: 1, byDay: [], end: { type: 'never' } };
    const isSchoolDays = rule.freq === 'weekly' && Array.isArray(rule.byDay) && rule.byDay.length === 7;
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
  }

  function _closeModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
  }

  function _saveLesson() {
    const subject    = document.getElementById('lesson-subject').value;
    const start      = document.getElementById('lesson-start').value;
    const end        = document.getElementById('lesson-end').value;
    const location   = document.getElementById('lesson-location').value.trim();
    const id         = document.getElementById('lesson-id').value;
    const data       = getData();
    const existing   = id ? [...(data.lessons || []), ...(data.privateLessons || [])].find(l => l.id === id) : null;
    const rule       = buildRecurrence('lesson', existing);
    const eventDay   = rule.byDay[0] || dateDayKey(rule.startDate);

    if (!start || !end) {
      alert(t('schedule.enterStartEnd') || t('timeRequired') || 'Please enter start and end times.');
      return;
    }
    if (!Number.isFinite(timeToMinutes(start)) || !Number.isFinite(timeToMinutes(end)) || timeToMinutes(start) >= timeToMinutes(end)) {
      alert(t('schedule.endTimeAfterStart') || t('invalidTime') || 'End time must be after start time.');
      return;
    }
    if (rule.freq === 'weekly' && rule.byDay.length === 0) {
      if (window.components) window.components.showToast(t('recurrenceDateRequired'), 'warning');
      return;
    }

    // Check conflict
    const conflict = window.scheduler && window.scheduler.checkConflict
      ? window.scheduler.checkConflict({ day: eventDay, start, end }, id || null)
      : null;
    if (conflict && conflict.conflict) {
      document.getElementById('lesson-conflict-msg').textContent = conflict.message || t('timeConflict') || 'Time conflict detected.';
      document.getElementById('lesson-conflict-warning').classList.remove('hidden');
      return;
    }

    if (!data.lessons) data.lessons = [];
    const duplicateLesson = [...data.lessons, ...(data.privateLessons || [])].some(lesson => lesson.id !== id &&
      lesson.day === eventDay && lesson.start === start && lesson.end === end &&
      JSON.stringify(window.recurrence ? window.recurrence.normalizeRecurrence(lesson) : lesson.recurrence) === JSON.stringify(rule) &&
      (lesson.subject || lesson.subjectId || lesson.name || '') === subject);
    if (duplicateLesson) {
      if (window.components) window.components.showToast(t('schedule.lessonExists'), 'warning');
      return;
    }

    const record = {
      subject,
      day: eventDay,
      start,
      end,
      location,
      recurrence: rule,
      startDate: rule.startDate,
      date: rule.freq === 'none' ? rule.startDate : undefined
    };
    if (id) {
      const idx = data.lessons.findIndex(l => l.id === id);
      if (idx !== -1) data.lessons[idx] = { ...data.lessons[idx], ...record };
      else {
        const legacyIdx = (data.privateLessons || []).findIndex(l => l.id === id);
        if (legacyIdx !== -1) data.privateLessons[legacyIdx] = { ...data.privateLessons[legacyIdx], ...record };
      }
    } else {
      data.lessons.push({ id: `lesson_${Date.now()}`, ...record });
    }
    window.storage && window.storage.saveAll(data);
    _closeModal('lesson-modal');
    render();
  }

  function _editLesson(id)   { _openLessonModal(id); }
  function _deleteLesson(id) {
    if (!confirm(t('schedule.deleteLessonConfirm') || t('confirmDelete') || 'Delete this lesson?')) return;
    const data = getData();
    data.lessons = (data.lessons || []).filter(l => l.id !== id);
    data.privateLessons = (data.privateLessons || []).filter(l => l.id !== id);
    window.storage && window.storage.saveAll(data);
    render();
  }

  function _openHobbyModal(id) {
    const modal = document.getElementById('hobby-modal');
    if (!modal) return;
    if (id) {
      const data  = getData();
      const hobby = (data.hobbies || []).find(h => h.id === id);
      if (hobby) {
        document.getElementById('hobby-id').value    = hobby.id;
        document.getElementById('hobby-name').value  = hobby.name;
        document.getElementById('hobby-day').value   = hobby.day;
        window.components.setTimePicker('hobby-start', hobby.start);
        window.components.setTimePicker('hobby-end', hobby.end);
        loadRecurrence('hobby', hobby);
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
  }

  function _saveHobby() {
    const name  = document.getElementById('hobby-name').value.trim();
    const start = document.getElementById('hobby-start').value;
    const end   = document.getElementById('hobby-end').value;
    const id    = document.getElementById('hobby-id').value;
    const data  = getData();
    const existing = id ? (data.hobbies || []).find(h => h.id === id) : null;
    const rule  = buildRecurrence('hobby', existing);
    const eventDay = rule.byDay[0] || dateDayKey(rule.startDate);

    if (!name) { alert(t('schedule.hobbyNameRequired') || t('hobbyNameRequired') || 'Hobby name is required.'); return; }
    if (!start || !end) { alert(t('schedule.enterStartEnd') || t('timeRequired') || 'Please enter start and end times.'); return; }
    if (!Number.isFinite(timeToMinutes(start)) || !Number.isFinite(timeToMinutes(end)) || timeToMinutes(start) >= timeToMinutes(end)) {
      alert(t('schedule.endTimeAfterStart') || t('invalidTime') || 'End time must be after start time.');
      return;
    }

    const conflict = window.scheduler && window.scheduler.checkConflict
      ? window.scheduler.checkConflict({ day: eventDay, start, end }, id || null)
      : null;
    if (conflict && conflict.conflict) {
      document.getElementById('hobby-conflict-msg').textContent = conflict.message || t('timeConflict') || 'Time conflict detected.';
      document.getElementById('hobby-conflict-warning').classList.remove('hidden');
      return;
    }

    if (!data.hobbies) data.hobbies = [];
    const duplicateHobby = data.hobbies.some(hobby => hobby.id !== id && hobby.day === eventDay &&
      hobby.start === start && hobby.end === end &&
      String(hobby.name || '').trim().toLocaleLowerCase() === name.toLocaleLowerCase());
    if (duplicateHobby) {
      if (window.components) window.components.showToast(t('schedule.hobbyExists'), 'warning');
      return;
    }

    const record = {
      name,
      day: eventDay,
      start,
      end,
      recurrence: rule,
      startDate: rule.startDate,
      date: rule.freq === 'none' ? rule.startDate : undefined
    };
    if (id) {
      const idx = data.hobbies.findIndex(h => h.id === id);
      if (idx !== -1) data.hobbies[idx] = { ...data.hobbies[idx], ...record };
    } else {
      data.hobbies.push({ id: `hobby_${Date.now()}`, ...record });
    }
    window.storage && window.storage.saveAll(data);
    _closeModal('hobby-modal');
    render();
  }

  function _editHobby(id)   { _openHobbyModal(id); }
  function _deleteHobby(id) {
    if (!confirm(t('schedule.deleteHobbyConfirm') || t('confirmDelete') || 'Delete this hobby?')) return;
    const data = getData();
    data.hobbies = (data.hobbies || []).filter(h => h.id !== id);
    window.storage && window.storage.saveAll(data);
    render();
  }

  function addDaysStr(dateStr, days) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function askScope(message, cb) {
    const overlay = document.createElement('div');
    overlay.className = 'fixed inset-0 z-[60] bg-black/50 flex items-center justify-center p-4';
    overlay.innerHTML = `
      <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-sm p-6">
        <p class="mb-4 text-sm">${message}</p>
        <div class="space-y-2">
          <button data-scope="one" class="w-full border rounded-xl py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800">${t('repeat.thisOnly')}</button>
          <button data-scope="following" class="w-full border rounded-xl py-2 text-sm hover:bg-gray-50 dark:hover:bg-gray-800">${t('repeat.thisAndFollowing')}</button>
          <button data-scope="all" class="w-full btn-primary py-2 text-sm">${t('repeat.all')}</button>
          <button data-scope="cancel" class="w-full py-2 text-sm text-gray-500">${t('cancel') || 'Cancel'}</button>
        </div>
      </div>`;
    overlay.addEventListener('click', ev => {
      const scope = ev.target.closest('[data-scope]')?.dataset.scope;
      if (!scope) return;
      overlay.remove();
      if (scope !== 'cancel') cb(scope);
    });
    document.body.appendChild(overlay);
  }

  function findSeries(type, id, data) {
    if (type === 'lesson') return [...(data.lessons || []), ...(data.privateLessons || [])].find(l => l.id === id);
    return (data.hobbies || []).find(h => h.id === id);
  }

  function removeSeries(type, id, data) {
    if (type === 'lesson') {
      data.lessons = (data.lessons || []).filter(l => l.id !== id);
      data.privateLessons = (data.privateLessons || []).filter(l => l.id !== id);
    } else {
      data.hobbies = (data.hobbies || []).filter(h => h.id !== id);
    }
  }

  function _deleteOccurrence(type, id, date) {
    const data = getData();
    const item = findSeries(type, id, data);
    if (!item) return;
    askScope(t('repeat.deleteScope') || 'Delete recurring event', scope => {
      const rule = window.recurrence.normalizeRecurrence(item);
      if (scope === 'all') {
        removeSeries(type, id, data);
      } else {
        rule.exceptions = [...(rule.exceptions || [])];
        if (scope === 'one') {
          if (date && !rule.exceptions.includes(date)) rule.exceptions.push(date);
        } else if (scope === 'following') {
          if (date) rule.end = { type: 'until', until: addDaysStr(date, -1) };
        }
        item.recurrence = rule;
      }
      window.storage && window.storage.saveAll(data);
      _closeModal('event-detail-modal');
      render();
    });
  }

  function _editSeries(type, id) {
    _closeModal('event-detail-modal');
    if (type === 'lesson') _openLessonModal(id);
    else _openHobbyModal(id);
  }

  function _onCardClick(el) {
    const id   = el.dataset.id;
    const type = el.dataset.type;
    const data = getData();
    let item   = null;

    if (type === 'lesson') item = [...(data.lessons || []), ...(data.privateLessons || [])].find(l => l.id === id);
    if (type === 'hobby')  item = (data.hobbies  || []).find(h => h.id === id);
    if (type === 'task')   item = (data.tasks    || []).find(t => t.id === id);

    const modal   = document.getElementById('event-detail-modal');
    const content = document.getElementById('event-detail-content');
    if (!modal || !content) return;

    if (item) {
      const occurrenceDate = el.dataset.date || '';
      const rule = window.recurrence ? window.recurrence.normalizeRecurrence(item) : { freq: 'none' };
      const actions = (type === 'lesson' || type === 'hobby') && rule.freq !== 'none'
        ? `<div class="flex gap-2 mt-4">
             <button class="flex-1 btn-primary text-sm" onclick="scheduleUI._editSeries('${type}','${item.id}')">${t('edit') || 'Edit'}</button>
             <button class="flex-1 border border-red-300 text-red-500 rounded-xl py-2 text-sm"
                     onclick="scheduleUI._deleteOccurrence('${type}','${item.id}','${occurrenceDate}')">${t('delete') || 'Delete'}</button>
           </div>`
        : '';
      content.innerHTML = `
        <h4 class="font-bold text-lg mb-3">${item.label || item.title || item.name || ''}</h4>
        <p class="text-sm text-gray-600 dark:text-gray-400 mb-1"><strong>${t('type') || 'Type'}:</strong> ${type}</p>
          ${item.start ? `<p class="text-sm text-gray-600 dark:text-gray-400 mb-1"><strong>${t('time') || 'Time'}:</strong> ${window.components.formatTimeRange(item.start, item.end)}</p>` : ''}
        ${item.location ? `<p class="text-sm text-gray-600 dark:text-gray-400 mb-1"><strong>${t('location') || 'Location'}:</strong> ${item.location}</p>` : ''}
        ${item.notes ? `<p class="text-sm text-gray-600 dark:text-gray-400 mt-2">${item.notes}</p>` : ''}
        ${actions}`;
    } else {
      content.innerHTML = `<p class="text-sm text-gray-600">${el.querySelector('.font-semibold')?.textContent || ''}</p>`;
    }

    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  /* ─── public API ─────────────────────────────────────── */
  window.scheduleUI = {
    render,
    renderEventCard,
    _setTab,
    _updateTimeLine,
    _toggleSchoolDay,
    _setSchoolTime,
    _openLessonModal,
    _updateRecurrenceFields,
    _updateRepeatEnd,
    _setRecurrenceDate,
    _closeModal,
    _saveLesson,
    _editLesson,
    _deleteLesson,
    _openHobbyModal,
    _saveHobby,
    _editHobby,
    _deleteHobby,
    _onCardClick,
    _deleteOccurrence,
    _editSeries,
  };
})();
