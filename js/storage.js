/**
 * StudyFlow – Storage Module
 * Manages all LocalStorage persistence for the app.
 * Exposes: window.storage
 */
(function () {
  'use strict';

  const DATA_KEY = 'studyflow_v1';
  const BACKUP_KEY = 'studyflow_v1_backup_pre_recurrence';

  // ── Default Data Shape ────────────────────────────────────────────────────
  function defaultData() {
    return {
      version: 1,
      schemaVersion: 1,
      settings: {
        lang: 'en',
        theme: 'light',
        pomodoroWork: 25,
        pomodoroBreak: 5,
        pomodoroLongBreak: 15,
        pomodoroSessionsBeforeLong: 4,
        notificationsEnabled: false,
      },
      profile: {
        name: '',
        onboardingDone: false,
        curriculum: {
          stage: null,
          grade: null,
          system: null,
          track: null,
          term: null,
        },
      },
      subjects: [],
      // { id, name, nameAr, color, notes, source: 'auto'|'manual', curriculumId? }

      schedule: {},
      // { 'monday': { going: true, start: '08:00', end: '14:00' } }

      lessons: [],
      // { id, subjectId, day, start, end, location, type, recurrence, startDate, date }
      // type: 'school' | 'private' | 'hobby'

      hobbies: [],
      // { id, name, day, start, end, recurrence, startDate, date }

      tasks: [],
      // { id, title, subjectId, date, time, priority, done, notes, createdAt }

      exams: [],
      // { id, subjectId, date, time, location, importance, notes }

      studySessions: [],
      // { id, subjectId, subject, title, examId, examTitle, date, start, end, durationMinutes, pomodoroCount, isGenerated }

      pomodoroLog: [],
      // { id, subjectId, date, duration, completedAt }

      activityDates: [],

      streaks: {
        current: 0,
        longest: 0,
        lastActiveDate: null,
      },
    };
  }

  // ── Helpers ───────────────────────────────────────────────────────────────
  function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  function today() {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function daysFromNow(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ── Core CRUD ─────────────────────────────────────────────────────────────

  /** Parse and return the full data object from LocalStorage. */
  function getAll() {
    try {
      const raw = localStorage.getItem(DATA_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw);
      // Merge with defaults to ensure new keys exist after updates
      const data = deepMerge(defaultData(), parsed);

      // Migrate legacy recurrence strings to the unified object model.
      // Back up the untouched payload first, then persist once (idempotent).
      if (window.recurrence && typeof window.recurrence.migrateData === 'function') {
        const result = window.recurrence.migrateData(data);
        if (result.changed) {
          try {
            if (!localStorage.getItem(BACKUP_KEY)) localStorage.setItem(BACKUP_KEY, raw);
            localStorage.setItem(DATA_KEY, JSON.stringify(data));
          } catch (e) {
            console.warn('[storage] recurrence migration persist failed', e);
          }
        }
      }
      const palette = [
        'var(--color-primary)',
        'var(--color-secondary)',
        'var(--text-base)',
        'var(--text-muted)',
      ];
      const validColors = new Set(palette);
      data.subjects.forEach((subject, index) => {
        if (!validColors.has(subject.color)) subject.color = palette[index % palette.length];
      });
      data.studySessions.forEach(session => {
        if (session.subjectColor && !validColors.has(session.subjectColor)) {
          const subject = data.subjects.find(item => item.id === session.subjectId);
          session.subjectColor = subject ? subject.color : palette[0];
        }
      });
      data.pomodoroLog.forEach(session => {
        if (session.subjectColor && !validColors.has(session.subjectColor)) {
          const subject = data.subjects.find(item => item.name === session.subject);
          session.subjectColor = subject ? subject.color : palette[0];
        }
      });
      return data;
    } catch (e) {
      console.error('[storage] getAll parse error', e);
      return defaultData();
    }
  }

  /** JSON-stringify and save the full data object to LocalStorage. */
  function saveAll(data) {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify(data));
    } catch (e) {
      console.error('[storage] saveAll error', e);
    }
  }

  /** Return a single section (top-level key) of the data. */
  function get(section) {
    return getAll()[section];
  }

  /** Update a single section and persist. */
  function set(section, value) {
    const data = getAll();
    data[section] = value;
    saveAll(data);
  }

  /**
   * Shallow deep-merge: fills in missing keys from defaults without
   * overwriting user data that already exists.
   */
  function deepMerge(defaults, stored) {
    const result = Object.assign({}, defaults);
    for (const key of Object.keys(stored)) {
      if (
        stored[key] !== null &&
        typeof stored[key] === 'object' &&
        !Array.isArray(stored[key]) &&
        typeof defaults[key] === 'object' &&
        !Array.isArray(defaults[key])
      ) {
        result[key] = deepMerge(defaults[key], stored[key]);
      } else {
        result[key] = stored[key];
      }
    }
    return result;
  }

  // ── Export / Import / Reset ───────────────────────────────────────────────

  /** Returns the full data as a pretty-printed JSON string. */
  function exportData() {
    return JSON.stringify(getAll(), null, 2);
  }

  /**
   * Parse and import a JSON string.
   * Returns true on success, false on failure.
   */
  function sanitizeRecurrence(r) {
    if (!r || typeof r !== 'object') return { freq: 'none', end: { type: 'never' } };
    const freq = ['none', 'daily', 'weekly', 'monthly', 'yearly', 'schoolDays'].includes(r.freq) ? r.freq : 'none';
    const interval = Math.min(365, Math.max(1, Number(r.interval) || 1));
    let end = r.end;
    if (!end || typeof end !== 'object') end = { type: 'never' };
    if (end.type === 'count') {
      end.count = Math.min(10000, Math.max(1, Number(end.count) || 1));
    }
    return { ...r, freq, interval, end };
  }

  function importData(jsonString) {
    try {
      if (typeof jsonString !== 'string' || jsonString.length > 10 * 1024 * 1024) return false;
      const parsed = JSON.parse(jsonString);
      if (typeof parsed !== 'object' || parsed === null) return false;
      if (parsed.version === undefined) return false;
      if (Object.prototype.hasOwnProperty.call(parsed, '__proto__') || Object.prototype.hasOwnProperty.call(parsed, 'constructor')) return false;

      ['lessons', 'privateLessons', 'hobbies', 'tasks', 'exams'].forEach(key => {
        if (Array.isArray(parsed[key])) {
          parsed[key] = parsed[key].map(item => {
            if (!item || typeof item !== 'object') return item;
            if (item.recurrence) item.recurrence = sanitizeRecurrence(item.recurrence);
            return item;
          });
        }
      });

      saveAll(deepMerge(defaultData(), parsed));
      return true;
    } catch (e) {
      console.error('[storage] importData error', e);
      return false;
    }
  }

  /** Clear all data and reset to defaults. */
  function resetData() {
    saveAll(defaultData());
  }

  // ── Demo Data ─────────────────────────────────────────────────────────────

  /**
   * Populate the store with realistic demo data for a secondary-school student.
   * Existing data is overwritten.
   */
  function loadDemoData() {
    const data = defaultData();

    data.profile = { name: 'Alex', onboardingDone: true };
    data.settings = {
      lang: localStorage.getItem('studyflow_lang') || 'en',
      theme: 'light',
      pomodoroWork: 25,
      pomodoroBreak: 5,
      pomodoroLongBreak: 15,
      pomodoroSessionsBeforeLong: 4,
      notificationsEnabled: false,
    };

    // ── Subjects ──────────────────────────────────────────────────────────
    const subjects = [
      { id: 'sub_math',    name: 'Mathematics',      color: 'var(--color-primary)', notes: 'Focus on calculus and algebra' },
      { id: 'sub_phys',    name: 'Physics',           color: 'var(--color-secondary)', notes: 'Lab reports every other week' },
      { id: 'sub_chem',    name: 'Chemistry',         color: 'var(--text-muted)', notes: 'Organic chemistry chapter' },
      { id: 'sub_eng',     name: 'English',           color: 'var(--text-base)', notes: 'Essay due end of month' },
      { id: 'sub_hist',    name: 'History',           color: 'var(--color-primary)', notes: 'WWI & WWII chapters' },
      { id: 'sub_bio',     name: 'Biology',           color: 'var(--color-secondary)', notes: 'Cell biology unit' },
      { id: 'sub_cs',      name: 'Computer Science',  color: 'var(--text-muted)', notes: 'Python projects' },
    ];
    data.subjects = subjects;

    // ── School Schedule ───────────────────────────────────────────────────
    data.schedule = {
      monday:    { going: true,  start: '08:00', end: '14:00' },
      tuesday:   { going: true,  start: '08:00', end: '14:00' },
      wednesday: { going: true,  start: '08:00', end: '13:00' },
      thursday:  { going: true,  start: '08:00', end: '14:00' },
      friday:    { going: false, start: '08:00', end: '12:00' },
      saturday:  { going: false, start: '08:00', end: '12:00' },
      sunday:    { going: false, start: '08:00', end: '12:00' },
    };

    // ── Lessons ───────────────────────────────────────────────────────────
    data.lessons = [
      { id: generateId(), subjectId: 'sub_math', day: 'monday',    start: '08:00', end: '09:00', location: 'Room 201', type: 'school' },
      { id: generateId(), subjectId: 'sub_phys', day: 'monday',    start: '09:00', end: '10:00', location: 'Lab B',    type: 'school' },
      { id: generateId(), subjectId: 'sub_eng',  day: 'monday',    start: '10:30', end: '11:30', location: 'Room 105', type: 'school' },
      { id: generateId(), subjectId: 'sub_hist', day: 'monday',    start: '12:00', end: '13:00', location: 'Room 302', type: 'school' },
      { id: generateId(), subjectId: 'sub_chem', day: 'tuesday',   start: '08:00', end: '09:30', location: 'Lab A',    type: 'school' },
      { id: generateId(), subjectId: 'sub_math', day: 'tuesday',   start: '09:30', end: '10:30', location: 'Room 201', type: 'school' },
      { id: generateId(), subjectId: 'sub_bio',  day: 'tuesday',   start: '11:00', end: '12:00', location: 'Lab C',    type: 'school' },
      { id: generateId(), subjectId: 'sub_cs',   day: 'wednesday', start: '08:00', end: '10:00', location: 'CS Lab',   type: 'school' },
      { id: generateId(), subjectId: 'sub_phys', day: 'wednesday', start: '10:00', end: '11:00', location: 'Lab B',    type: 'school' },
      { id: generateId(), subjectId: 'sub_eng',  day: 'thursday',  start: '08:00', end: '09:00', location: 'Room 105', type: 'school' },
      { id: generateId(), subjectId: 'sub_math', day: 'thursday',  start: '09:00', end: '10:00', location: 'Room 201', type: 'school' },
      { id: generateId(), subjectId: 'sub_hist', day: 'thursday',  start: '10:30', end: '11:30', location: 'Room 302', type: 'school' },
      { id: generateId(), subjectId: 'sub_bio',  day: 'thursday',  start: '12:00', end: '13:00', location: 'Lab C',    type: 'school' },
      // Private lessons
      { id: generateId(), subjectId: 'sub_math', day: 'wednesday', start: '17:00', end: '18:30', location: 'Home',     type: 'private' },
      { id: generateId(), subjectId: 'sub_phys', day: 'friday',    start: '10:00', end: '11:30', location: 'Tutoring Center', type: 'private' },
    ];

    // ── Hobbies ───────────────────────────────────────────────────────────
    data.hobbies = [
      { id: generateId(), name: 'Football Practice', day: 'tuesday',  start: '17:00', end: '19:00' },
      { id: generateId(), name: 'Guitar Lesson',     day: 'thursday', start: '17:00', end: '18:00' },
      { id: generateId(), name: 'Chess Club',        day: 'wednesday',start: '15:00', end: '16:30' },
      { id: generateId(), name: 'Morning Jog',       day: 'saturday', start: '07:00', end: '08:00' },
    ];

    // ── Tasks ─────────────────────────────────────────────────────────────
    data.tasks = [
      { id: generateId(), title: 'Complete calculus worksheet',   subjectId: 'sub_math', date: today(),          time: '18:00', priority: 'high',   done: false, notes: 'Pages 45-48', createdAt: new Date().toISOString() },
      { id: generateId(), title: 'Read Chapter 7 – Thermodynamics', subjectId: 'sub_phys', date: today(),        time: '20:00', priority: 'medium', done: false, notes: '', createdAt: new Date().toISOString() },
      { id: generateId(), title: 'Write essay draft – Shakespeare', subjectId: 'sub_eng', date: daysFromNow(2),  time: '17:00', priority: 'high',   done: false, notes: '500 words min', createdAt: new Date().toISOString() },
      { id: generateId(), title: 'Lab report – acid-base reactions', subjectId: 'sub_chem', date: daysFromNow(3), time: '19:00', priority: 'high', done: false, notes: 'Include graphs', createdAt: new Date().toISOString() },
      { id: generateId(), title: 'Revise WWI causes',              subjectId: 'sub_hist', date: daysFromNow(5),  time: '', priority: 'low',    done: false, notes: '', createdAt: new Date().toISOString() },
      { id: generateId(), title: 'Finish Python OOP project',      subjectId: 'sub_cs',   date: daysFromNow(7),  time: '', priority: 'medium', done: false, notes: 'GitHub submission', createdAt: new Date().toISOString() },
      { id: generateId(), title: 'Draw cell division diagrams',    subjectId: 'sub_bio',  date: daysFromNow(4),  time: '', priority: 'medium', done: false, notes: '', createdAt: new Date().toISOString() },
      // Completed tasks
      { id: generateId(), title: 'Complete algebra homework',      subjectId: 'sub_math', date: daysFromNow(-2), time: '', priority: 'medium', done: true,  notes: '', createdAt: new Date(Date.now() - 86400000 * 3).toISOString() },
      { id: generateId(), title: 'Read Chapter 5 – Waves',         subjectId: 'sub_phys', date: daysFromNow(-1), time: '', priority: 'low',    done: true,  notes: '', createdAt: new Date(Date.now() - 86400000 * 2).toISOString() },
      { id: generateId(), title: 'Vocabulary list – Unit 4',       subjectId: 'sub_eng',  date: daysFromNow(-1), time: '', priority: 'low',    done: true,  notes: '', createdAt: new Date(Date.now() - 86400000 * 2).toISOString() },
    ];

    // ── Exams ─────────────────────────────────────────────────────────────
    data.exams = [
      { id: generateId(), subjectId: 'sub_math', date: daysFromNow(14), time: '09:00', location: 'Hall A',  importance: 'high', notes: 'Chapters 5-9: Calculus & Trigonometry' },
      { id: generateId(), subjectId: 'sub_phys', date: daysFromNow(10), time: '11:00', location: 'Hall B',  importance: 'high', notes: 'Thermodynamics & Waves' },
      { id: generateId(), subjectId: 'sub_eng',  date: daysFromNow(7),  time: '10:00', location: 'Room 101',importance: 'mid',  notes: 'Literature essay + Grammar' },
      { id: generateId(), subjectId: 'sub_chem', date: daysFromNow(21), time: '09:00', location: 'Lab A',   importance: 'high', notes: 'Organic chemistry + periodic table' },
      { id: generateId(), subjectId: 'sub_hist', date: daysFromNow(18), time: '13:00', location: 'Room 302',importance: 'mid',  notes: 'WWI, WWII, Cold War' },
      { id: generateId(), subjectId: 'sub_bio',  date: daysFromNow(28), time: '10:00', location: 'Lab C',   importance: 'mid',  notes: 'Cell biology & genetics' },
      { id: generateId(), subjectId: 'sub_cs',   date: daysFromNow(35), time: '14:00', location: 'CS Lab',  importance: 'low',  notes: 'OOP concepts, data structures basics' },
    ];

    // ── Pomodoro Log (past week) ──────────────────────────────────────────
    const pomLog = [];
    const subIds = ['sub_math', 'sub_phys', 'sub_eng', 'sub_chem', 'sub_bio', 'sub_cs'];
    for (let i = 6; i >= 0; i--) {
      const sessionsPerDay = Math.floor(Math.random() * 5) + 1;
      for (let s = 0; s < sessionsPerDay; s++) {
        pomLog.push({
          id: generateId(),
          subjectId: subIds[Math.floor(Math.random() * subIds.length)],
          date: daysFromNow(-i),
          duration: 25,
          completedAt: new Date(Date.now() - i * 86400000 - s * 1800000).toISOString(),
        });
      }
    }
    data.pomodoroLog = pomLog;

    // ── Study Sessions (generated) ────────────────────────────────────────
    const sessions = [];
    for (let i = 6; i >= 0; i--) {
      const count = Math.floor(Math.random() * 3) + 1;
      for (let s = 0; s < count; s++) {
        const startHour = 15 + s * 2;
        sessions.push({
          id: generateId(),
          subjectId: subIds[Math.floor(Math.random() * subIds.length)],
          date: daysFromNow(-i),
          start: `${String(startHour).padStart(2, '0')}:00`,
          end:   `${String(startHour + 1).padStart(2, '0')}:30`,
          pomodoroCount: 2 + s,
          isGenerated: false,
        });
      }
    }
    data.studySessions = sessions;

    // ── Streaks ───────────────────────────────────────────────────────────
    data.streaks = { current: 7, longest: 14, lastActiveDate: today() };

    saveAll(data);
  }

  // ── Expose public API ─────────────────────────────────────────────────────
  window.storage = {
    DATA_KEY,
    getAll,
    saveAll,
    get,
    set,
    exportData,
    importData,
    resetData,
    loadDemoData,
    // expose helper so other modules can use it
    generateId,
  };
})();
