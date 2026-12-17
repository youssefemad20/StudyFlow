/**
 * scheduler.js — Smart study planner and conflict detector for StudyFlow
 * Exports window.scheduler
 */

(function () {
  'use strict';

  // ─── Constants ───────────────────────────────────────────────────────────────

  const POMODORO_DURATION = 25;   // minutes
  const POMODORO_BREAK    = 5;    // minutes
  const DAY_START         = 7 * 60;   // 07:00
  const DAY_END           = 22 * 60;  // 22:00
  const PLAN_HORIZON_DAYS = 30;   // how many days ahead to plan

  // ─── Shared helpers (duplicated here so scheduler.js is self-contained) ─────

  function toMinutes(hhmm) {
    if (!hhmm) return 0;
    const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm);
    if (!match) return NaN;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    return hours <= 23 && minutes <= 59 ? hours * 60 + minutes : NaN;
  }

  function fromMinutes(mins) {
    const h = Math.floor(Math.max(0, mins) / 60) % 24;
    const m = Math.max(0, mins) % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function toDateStr(date) {
    const y = date.getFullYear();
    const mo = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${mo}-${d}`;
  }

  function dateSerial(dateStr) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
    if (!match) return NaN;
    const serial = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    const date = new Date(serial);
    return date.getUTCFullYear() === Number(match[1]) && date.getUTCMonth() === Number(match[2]) - 1 && date.getUTCDate() === Number(match[3])
      ? serial / 86400000
      : NaN;
  }

  function dayName(date) {
    return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][
      date.getDay()
    ];
  }

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // ─── Build "busy blocks" for a given date or weekday ────────────────────────
  const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

  /**
   * Returns an array of {start, end, label, type, id} minute-pairs that are occupied on `dateOrDay`.
   * Accepts either "YYYY-MM-DD" or weekday string (e.g. "monday").
   * Considers: school day, lessons, hobbies, study sessions.
   * @param {string} dateOrDay — "YYYY-MM-DD" or "monday"
   * @param {string|null} excludeId — ignore an item with this id (for editing)
   * @returns {Array<{start:number, end:number, id:string, type:string, label:string}>}
   */
  function getBusyBlocks(dateOrDay, excludeId) {
    if (!window.storage) return [];
    const data = window.storage.getAll();
    const isWeekday = WEEKDAYS.includes(String(dateOrDay).toLowerCase());

    let dow = '';
    let dateStr = '';

    if (isWeekday) {
      dow = dateOrDay.toLowerCase();
    } else {
      dateStr = dateOrDay;
      const parsedDate = new Date(dateStr + 'T00:00:00');
      dow = isNaN(parsedDate.getTime()) ? 'monday' : dayName(parsedDate);
    }

    const blocks = [];

    // School schedule (date-aware recurring occurrences; weekday fallback)
    if (dateStr && window.state && window.state._getSchoolOccurrences) {
      window.state._getSchoolOccurrences(dateStr, data).forEach(school => {
        blocks.push({
          id: school.id,
          type: 'school',
          label: school.label || 'School Hours',
          start: toMinutes(school.start || '08:00'),
          end: toMinutes(school.end || '14:00'),
        });
      });
    } else {
      const schoolDay = (data.schedule || {})[dow];
      if (schoolDay && schoolDay.going) {
        blocks.push({
          id: schoolDay.id || `school-${dow}`,
          type: 'school',
          label: 'School Hours',
          start: toMinutes(schoolDay.start || '08:00'),
          end: toMinutes(schoolDay.end || '14:00'),
        });
      }
      (data.schoolEvents || []).filter(ev => ev.day === dow).forEach(ev => {
        blocks.push({
          id: ev.id,
          type: 'school',
          label: ev.name || 'School Hours',
          start: toMinutes(ev.start || '08:00'),
          end: toMinutes(ev.end || '14:00'),
        });
      });
    }

    // Lessons (check both data.lessons and data.privateLessons)
    const lessonKeys = new Set();
    const allLessons = [...(data.lessons || []), ...(data.privateLessons || [])].filter(lesson => {
      const key = lesson.id || `${lesson.day}|${lesson.start}|${lesson.end}|${lesson.subject || lesson.subjectId || lesson.name}`;
      if (lessonKeys.has(key)) return false;
      lessonKeys.add(key);
      return true;
    });
    allLessons.forEach(lesson => {
      const rule = window.recurrence
        ? window.recurrence.normalizeRecurrence(lesson)
        : { freq: lesson.recurrence === 'once' ? 'none' : 'weekly', byDay: [lesson.day], timesByDay: {} };
      const occurs = dateStr
        ? window.state && window.state._occursOn && window.state._occursOn(lesson, dateStr)
        : rule.freq !== 'none' && (rule.freq === 'weekly'
          ? rule.byDay.includes(dow)
          : lesson.day === dow);
      if (occurs && lesson.id !== excludeId) {
        const occurrence = dateStr && window.state && window.state._occurrenceFor
          ? window.state._occurrenceFor(lesson, dateStr)
          : { ...lesson, ...((rule.timesByDay && rule.timesByDay[dow]) || {}) };
        const subj = (data.subjects || []).find(s => s.id === lesson.subjectId || s.name === lesson.subject);
        const label = lesson.name || (subj ? `${subj.name} Lesson` : (lesson.subject || 'Lesson'));
        blocks.push({
          id: lesson.id,
          type: 'lesson',
          label,
          start: toMinutes(occurrence.start),
          end: toMinutes(occurrence.end),
        });
      }
    });

    // Hobbies
    (data.hobbies || []).forEach(hobby => {
      const rule = window.recurrence
        ? window.recurrence.normalizeRecurrence(hobby)
        : { freq: hobby.recurrence === 'once' ? 'none' : 'weekly', byDay: [hobby.day], timesByDay: {} };
      const occurs = dateStr
        ? window.state && window.state._occursOn && window.state._occursOn(hobby, dateStr)
        : rule.freq !== 'none' && (rule.freq === 'weekly'
          ? rule.byDay.includes(dow)
          : hobby.day === dow);
      if (occurs && hobby.id !== excludeId) {
        const occurrence = dateStr && window.state && window.state._occurrenceFor
          ? window.state._occurrenceFor(hobby, dateStr)
          : { ...hobby, ...((rule.timesByDay && rule.timesByDay[dow]) || {}) };
        blocks.push({
          id: hobby.id,
          type: 'hobby',
          label: hobby.name || 'Hobby',
          start: toMinutes(occurrence.start),
          end: toMinutes(occurrence.end),
        });
      }
    });

    // Study sessions
    (data.studySessions || []).forEach(session => {
      if (session.id !== excludeId) {
        const matchesDate = dateStr && session.date === dateStr;
        const matchesDow = !dateStr && isWeekday && session.date && dayName(new Date(session.date + 'T00:00:00')) === dow;
        if (matchesDate || matchesDow) {
          const subj = (data.subjects || []).find(s => s.id === session.subjectId);
          blocks.push({
            id: session.id,
            type: 'study',
            label: subj ? `Study: ${subj.name}` : 'Study Session',
            start: toMinutes(session.start),
            end: toMinutes(session.end),
            generated: Boolean(session.isGenerated),
          });
        }
      }
    });

    // Sort by start time
    blocks.sort((a, b) => a.start - b.start);
    return blocks;
  }

  // ─── Conflict detection ───────────────────────────────────────────────────────

  /**
   * Check whether a proposed [start, end] window on `day` conflicts with
   * any existing commitment (school, lessons, hobbies, study sessions).
   *
   * Supports:
   *  checkConflict(day, start, end, excludeId)
   *  checkConflict({ day, start, end }, excludeId)
   *
   * @returns {{ conflict: boolean, item: object|null, nearestFreeSlot: {start:string, end:string}|null, message: string }}
   */
  function checkConflict(dayOrObj, startArg, endArg, excludeIdArg, includeGeneratedArg = true) {
    let day = dayOrObj;
    let start = startArg;
    let end = endArg;
    let excludeId = excludeIdArg;
    let includeGenerated = includeGeneratedArg;

    if (dayOrObj && typeof dayOrObj === 'object') {
      day = dayOrObj.day;
      start = dayOrObj.start;
      end = dayOrObj.end;
      excludeId = startArg;
      includeGenerated = endArg !== false;
    }

    const startMins = toMinutes(start);
    const endMins   = toMinutes(end);
    if (!Number.isFinite(startMins) || !Number.isFinite(endMins) || endMins <= startMins) {
      return { conflict: true, item: { type: 'invalid', label: 'Invalid time range' }, nearestFreeSlot: null, message: 'End time must be after start time.' };
    }
    if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
      const now = new Date();
      const todayStr = toDateStr(now);
      if (day < todayStr || (day === todayStr && startMins <= now.getHours() * 60 + now.getMinutes())) {
        return { conflict: true, item: { type: 'past', label: 'Past time' }, nearestFreeSlot: null, message: 'Choose a time that has not passed.' };
      }
    }
    const blocks    = getBusyBlocks(day, excludeId).filter(block => includeGenerated || block.type !== 'study' || !block.generated);
    const duration  = endMins - startMins;

    let conflictItem = null;

    for (const block of blocks) {
      // Overlap condition: not (end <= block.start || start >= block.end)
      if (!(endMins <= block.start || startMins >= block.end)) {
        conflictItem = block;
        break;
      }
    }

    if (!conflictItem) {
      return { conflict: false, item: null, nearestFreeSlot: null, message: '' };
    }

    // Find nearest free slot of the same duration
    const nearestFreeSlot = _findNearestFreeSlot(day, duration, blocks) || null;
    const itemName = conflictItem.label || conflictItem.type || 'existing commitment';
    const timeRange = `${fromMinutes(conflictItem.start)} – ${fromMinutes(conflictItem.end)}`;
    let message = `Time conflict with "${itemName}" (${timeRange}).`;
    if (nearestFreeSlot) {
      message += ` Nearest free slot: ${nearestFreeSlot.start} – ${nearestFreeSlot.end}.`;
    }

    return { conflict: true, item: conflictItem, nearestFreeSlot, message };
  }

  /**
   * Internal helper: find the first free slot of `duration` minutes on a day
   * given pre-computed busy blocks.
   */
  function _findNearestFreeSlot(day, duration, blocks) {
    let cursor = DAY_START;
    for (const block of blocks) {
      if (block.start - cursor >= duration) {
        return { start: fromMinutes(cursor), end: fromMinutes(cursor + duration) };
      }
      if (block.end > cursor) cursor = block.end;
    }
    if (DAY_END - cursor >= duration) {
      return { start: fromMinutes(cursor), end: fromMinutes(cursor + duration) };
    }
    return null;
  }

  /**
   * Find all free time slots on `day` that are at least `minDuration` minutes long.
   *
   * @param {string} day         — "YYYY-MM-DD"
   * @param {number} minDuration — minimum slot length in minutes (default: 25)
   * @returns {Array<{start:string, end:string, durationMins:number}>}
   */
  function findFreeSlots(day, minDuration, includeGenerated = true) {
    const minDur = minDuration || POMODORO_DURATION;
    const blocks  = getBusyBlocks(day, null).filter(block => includeGenerated || block.type !== 'study' || !block.generated);
    const slots   = [];
    let cursor    = DAY_START;
    if (/^\d{4}-\d{2}-\d{2}$/.test(day) && day === toDateStr(new Date())) {
      const now = new Date();
      cursor = Math.max(cursor, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 5) * 5);
    }

    for (const block of blocks) {
      const gap = block.start - cursor;
      if (gap >= minDur) {
        slots.push({
          start: fromMinutes(cursor),
          end: fromMinutes(block.start),
          durationMins: gap,
        });
      }
      if (block.end > cursor) cursor = block.end;
    }

    const tailGap = DAY_END - cursor;
    if (tailGap >= minDur) {
      slots.push({
        start: fromMinutes(cursor),
        end: fromMinutes(DAY_END),
        durationMins: tailGap,
      });
    }

    return slots;
  }

  // ─── Smart study planner ──────────────────────────────────────────────────────

  /**
   * Generate a study plan for the given exams.
   *
   * Algorithm:
   *  1. For each exam compute an urgency weight = importance / max(1, daysLeft)
   *  2. Each day, distribute available Pomodoro slots across exams by weight
   *  3. Harder / closer exams get more blocks
   *
   * @param {Array} exams — array of { id, subjectId, date, importance, notes }
   * @returns {Array<{ id, subjectId, date, start, end, isGenerated, pomodoroCount }>}
   */
  function generateStudyPlan(exams) {
    if (!exams || exams.length === 0) return [];

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todaySerial = dateSerial(toDateStr(today));
    const sessions = [];

    // Filter exams that are still upcoming
    const upcomingExams = exams.filter(e => {
      return dateSerial(e.date) > todaySerial;
    });

    if (upcomingExams.length === 0) return [];

    for (let dayOffset = 0; dayOffset < PLAN_HORIZON_DAYS; dayOffset++) {
      const targetDate = new Date(today);
      targetDate.setDate(targetDate.getDate() + dayOffset);
      const dateStr = toDateStr(targetDate);

      // Filter exams not yet past on this day
      const relevantExams = upcomingExams.filter(e => {
        return dateSerial(e.date) > dateSerial(dateStr);
      });
      if (relevantExams.length === 0) continue;

      // Calculate weights for each exam
      const weighted = relevantExams.map(e => {
        const daysLeft = Math.max(1, dateSerial(e.date) - dateSerial(dateStr));
        const importance = Number(e.importance) || 5;
        const weight = importance / daysLeft;
        return { exam: e, daysLeft, importance, weight };
      });

      const totalWeight = weighted.reduce((s, w) => s + w.weight, 0);

      // Get free slots for this day
      const freeSlots = findFreeSlots(dateStr, POMODORO_DURATION + POMODORO_BREAK, false);

      // Collect all available Pomodoro windows from the free slots
      const pomWindows = [];
      for (const slot of freeSlots) {
        let cursor = toMinutes(slot.start);
        const slotEnd = toMinutes(slot.end);
        while (cursor + POMODORO_DURATION <= slotEnd) {
          pomWindows.push({ start: cursor, end: cursor + POMODORO_DURATION });
          cursor += POMODORO_DURATION + POMODORO_BREAK;
        }
      }

      if (pomWindows.length === 0) continue;

      // Distribute windows proportionally among exams
      let windowIdx = 0;
      for (const { exam, weight } of weighted) {
        const share = weight / totalWeight;
        const count = Math.max(1, Math.round(share * pomWindows.length));
        for (let k = 0; k < count && windowIdx < pomWindows.length; k++, windowIdx++) {
          const win = pomWindows[windowIdx];
          sessions.push({
            id: uid(),
            subjectId: exam.subjectId,
            examId: exam.id,
            date: dateStr,
            start: fromMinutes(win.start),
            end: fromMinutes(win.end),
            pomodoroCount: 1,
            isGenerated: true,
          });
        }
      }
    }

    return sessions;
  }

  /**
   * Persist generated study sessions to storage.
   * Merges with any manually-created (non-generated) sessions.
   * @param {Array} sessions — result of generateStudyPlan()
   */
  function acceptStudyPlan(sessions) {
    if (!window.storage) return;
    const existing = (window.storage.get('studySessions') || []).filter(s => !s.isGenerated);
    window.storage.set('studySessions', [...existing, ...sessions]);
  }

  /**
   * Clear all generated study sessions and re-run the planner from current exams.
   * @returns {Array} new sessions
   */
  function regenerateStudyPlan() {
    if (!window.storage) return [];
    const exams = window.storage.get('exams') || [];
    const manualSessions = (window.storage.get('studySessions') || []).filter(session => !session.isGenerated);
    window.storage.set('studySessions', manualSessions);
    const sessions = generateStudyPlan(exams);
    acceptStudyPlan(sessions);
    return sessions;
  }

  // ─── Weekly stats ─────────────────────────────────────────────────────────────

  /**
   * Compute a weekly summary for seven dates starting from `weekStart`.
   *
   * @param {string|Date} weekStart
   * @returns {{
   *   hoursPerSubject: Object,  // subjectId → hours
   *   tasksDoneBySubject: Object,
   *   tasksTotalBySubject: Object,
   *   mostNeglectedSubjectId: string|null,
   *   totalHours: number,
   *   totalTasksDone: number,
   *   totalTasks: number,
   *   pomodoroCount: number,
   * }}
   */
  function getWeeklyStats(weekStart) {
    if (!window.storage) {
      return {
        hoursPerSubject: {}, tasksDoneBySubject: {}, tasksTotalBySubject: {},
        mostNeglectedSubjectId: null, totalHours: 0,
        totalTasksDone: 0, totalTasks: 0, pomodoroCount: 0,
      };
    }

    const data = window.storage.getAll();
    const start = weekStart instanceof Date ? new Date(weekStart) : new Date(weekStart + 'T00:00:00');

    // Build the 7-day date strings
    const weekDates = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(start);
      d.setDate(d.getDate() + i);
      weekDates.push(toDateStr(d));
    }
    const dateSet = new Set(weekDates);

    const hoursPerSubject    = {};
    const tasksDoneBySubject = {};
    const tasksTotalBySubject = {};
    let pomodoroCount = 0;

    // Pomodoro log → hours per subject
    (data.pomodoroLog || []).filter(e => dateSet.has(e.date)).forEach(entry => {
      const sid = entry.subjectId || '__none__';
      hoursPerSubject[sid] = (hoursPerSubject[sid] || 0) + (entry.duration || POMODORO_DURATION) / 60;
      pomodoroCount++;
    });

    // Study sessions → hours per subject (non-pomodoro manual sessions)
    (data.studySessions || []).filter(s => dateSet.has(s.date) && !s.isGenerated).forEach(session => {
      const sid = session.subjectId || '__none__';
      const dur = toMinutes(session.end) - toMinutes(session.start);
      hoursPerSubject[sid] = (hoursPerSubject[sid] || 0) + dur / 60;
    });

    // Tasks for the week → done counts
    (data.tasks || []).filter(t => dateSet.has(t.date)).forEach(task => {
      const sid = task.subjectId || '__none__';
      tasksTotalBySubject[sid] = (tasksTotalBySubject[sid] || 0) + 1;
      if (task.done) {
        tasksDoneBySubject[sid] = (tasksDoneBySubject[sid] || 0) + 1;
      }
    });

    // Most neglected subject: subject with subjects but zero or fewest hours
    const subjects = data.subjects || [];
    let mostNeglectedSubjectId = null;
    if (subjects.length > 0) {
      let minHours = Infinity;
      subjects.forEach(s => {
        const h = hoursPerSubject[s.id] || 0;
        if (h < minHours) {
          minHours = h;
          mostNeglectedSubjectId = s.id;
        }
      });
    }

    const totalHours     = Object.values(hoursPerSubject).reduce((s, h) => s + h, 0);
    const totalTasksDone = Object.values(tasksDoneBySubject).reduce((s, n) => s + n, 0);
    const totalTasks     = Object.values(tasksTotalBySubject).reduce((s, n) => s + n, 0);

    return {
      hoursPerSubject,
      tasksDoneBySubject,
      tasksTotalBySubject,
      mostNeglectedSubjectId,
      totalHours: Math.round(totalHours * 100) / 100,
      totalTasksDone,
      totalTasks,
      pomodoroCount,
    };
  }

  // ─── Export ──────────────────────────────────────────────────────────────────

  window.scheduler = {
    checkConflict,
    findFreeSlots,
    generateStudyPlan,
    acceptStudyPlan,
    regenerateStudyPlan,
    getWeeklyStats,
    // Internal helpers exposed for other modules / testing
    _getBusyBlocks: getBusyBlocks,
    _toMinutes: toMinutes,
    _fromMinutes: fromMinutes,
    _toDateStr: toDateStr,
  };

  console.log('[StudyFlow] scheduler.js loaded');
})();
