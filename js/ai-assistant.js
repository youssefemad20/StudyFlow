/**
 * StudyFlow – AI Study Assistant Module (Single Page + Floating Quick Drawer)
 *
 * Features:
 * 1) Smart Study Planner: Organizes study sessions without conflicts with school/hobbies/tasks.
 * 2) Text to Tasks: Converts natural language text into structured tasks.
 * 3) Smart Presets & Inline Task Editing + Conflict Resolution before saving.
 *
 * Exposes: window.aiAssistant
 */
(function () {
  'use strict';

  const DEFAULT_PROXY_ENDPOINT = '/api/generate';
  const SESSION_MESSAGES_KEY = 'studyflow_ai_messages_v1';

  function getEndpoint() {
    return window.STUDYFLOW_AI_ENDPOINT ||
           localStorage.getItem('studyflow_ai_endpoint') ||
           DEFAULT_PROXY_ENDPOINT;
  }

  function loadStoredMessages() {
    try {
      const raw = sessionStorage.getItem(SESSION_MESSAGES_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter(m => m && m.type !== 'loading') : [];
    } catch {
      return [];
    }
  }

  function saveStoredMessages(messages) {
    try {
      const clean = (messages || []).filter(m => m && m.type !== 'loading').slice(-20);
      sessionStorage.setItem(SESSION_MESSAGES_KEY, JSON.stringify(clean));
    } catch {}
  }

  const state = {
    isOpen: false,
    isLoading: false,
    activeMode: 'planner', // 'planner' | 'textToTasks' | 'booster'
    preferredTime: 'auto', // 'auto' | 'afternoon' | 'evening'
    preferredDuration: 45, // 30 | 45 | 60
    editingTaskKey: null,  // `${msgId}::${taskId}`
    editingExamKey: null,  // `${msgId}::${examId}`
    showProxyPopover: false,
    messages: loadStoredMessages(),
    lastFailedPrompt: null,
  };

  // ─── Helpers ────────────────────────────────────────────────────────────────
  function t(key, vars) {
    if (window.i18n && typeof window.i18n.t === 'function') {
      return window.i18n.t(key, vars);
    }
    return key;
  }

  function getLang() {
    return (window.i18n && window.i18n.currentLang) || 'ar';
  }

  function toMinutes(hhmm) {
    if (!hhmm) return 0;
    const match = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm).trim());
    if (!match) return 0;
    return Number(match[1]) * 60 + Number(match[2]);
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

  function dayNameFromDate(dateStr) {
    const parts = String(dateStr).split('-');
    if (parts.length !== 3) return 'monday';
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    return ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'][d.getDay()] || 'monday';
  }

  function formatDayDisplay(dateStr) {
    try {
      const parts = String(dateStr).split('-');
      if (parts.length !== 3) return dateStr;
      const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
      const locale = getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US';
      const weekday = d.toLocaleDateString(locale, { weekday: 'long' });
      const dayMonth = d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
      return `${weekday} (${dayMonth})`;
    } catch {
      return dateStr;
    }
  }

  function formatTimeDisplay(hhmm) {
    if (!hhmm) return '';
    try {
      const [h, m] = hhmm.split(':').map(Number);
      const locale = getLang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US';
      return new Date(1970, 0, 1, h, m).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    } catch {
      return hhmm;
    }
  }

  function uid(prefix = 'ai_') {
    return `${prefix}${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function isValidDate(value) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    if (!match) return false;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    return date.getFullYear() === Number(match[1]) &&
      date.getMonth() === Number(match[2]) - 1 &&
      date.getDate() === Number(match[3]);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function getSubjectName(sub) {
    if (!sub) return '';
    const lang = getLang();
    return (window.curriculum && window.curriculum.subjectDisplayName(sub, lang)) ||
           (lang === 'ar' ? (sub.nameAr || sub.name) : sub.name) || '';
  }

  function matchSubject(subjects, query) {
    const needle = String(query || '').trim().toLowerCase();
    if (!needle) return null;
    return subjects.find(subject => {
      const values = [subject.id, subject.name, subject.nameAr]
        .map(value => String(value || '').toLowerCase())
        .filter(Boolean);
      return values.some(value => value === needle || value.includes(needle) || needle.includes(value));
    }) || null;
  }

  function normalizeAIText(value) {
    return String(value || '')
      .toLocaleLowerCase()
      .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
      .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي');
  }

  function addLocalDays(date, days) {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days, 12);
  }

  function formatLocalDate(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function parseExamDate(text) {
    const normalized = normalizeAIText(text);
    const today = new Date();
    const isoDate = normalized.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    if (isoDate) {
      const date = `${isoDate[1]}-${String(Number(isoDate[2])).padStart(2, '0')}-${String(Number(isoDate[3])).padStart(2, '0')}`;
      return isValidDate(date) ? date : '';
    }

    const numericDate = normalized.match(/(?:^|\D)(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?(?!\d)/);
    if (numericDate) {
      let month = Number(numericDate[1]);
      let day = Number(numericDate[2]);
      let year = Number(numericDate[3] || today.getFullYear());
      if (getLang() === 'ar' || month > 12) [day, month] = [month, day];
      if (numericDate[3] && year < 100) year += 2000;
      let date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      if (!numericDate[3] && isValidDate(date) && date < formatLocalDate(today)) {
        date = `${year + 1}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
      return isValidDate(date) ? date : '';
    }

    const relativeDays = normalized.match(/(?:بعد|in)\s*(\d+)\s*(?:يوم|ايام|day|days)/);
    if (relativeDays) return formatLocalDate(addLocalDays(today, Number(relativeDays[1])));
    if (/(بعد\s*بكره|بعد\s*غد|day after tomorrow)/.test(normalized)) {
      return formatLocalDate(addLocalDays(today, 2));
    }
    if (/(بكره|غدا|غداً|tomorrow)/.test(normalized)) {
      return formatLocalDate(addLocalDays(today, 1));
    }
    if (/(النهارده|اليوم|today)/.test(normalized)) return formatLocalDate(today);
    if (/(بعد\s*اسبوع|الأسبوع القادم|الاسبوع القادم|next week)/.test(normalized)) {
      return formatLocalDate(addLocalDays(today, 7));
    }

    const weekdays = [
      { day: 0, names: ['الاحد', 'sunday'] },
      { day: 1, names: ['الاثنين', 'الاتنين', 'monday'] },
      { day: 2, names: ['الثلاثاء', 'التلات', 'tuesday'] },
      { day: 3, names: ['الاربعاء', 'الاربع', 'wednesday'] },
      { day: 4, names: ['الخميس', 'thursday'] },
      { day: 5, names: ['الجمعة', 'الجمعه', 'friday'] },
      { day: 6, names: ['السبت', 'saturday'] },
    ];
    const weekday = weekdays.find(entry => entry.names.some(name => normalized.includes(name)));
    if (!weekday) return '';

    let delta = (weekday.day - today.getDay() + 7) % 7;
    const nextWeek = /(الجاي|القادم|المقبل|اللي جاي|next|coming)/.test(normalized);
    if (nextWeek && delta === 0) delta = 7;
    return formatLocalDate(addLocalDays(today, delta));
  }

  function parseExamTime(text) {
    const normalized = normalizeAIText(text);
    const match = normalized.match(/(?:الساعه|الساعة|at)\s*(\d{1,2})(?::(\d{2}))?\s*(صباحا|صباح|مساء|مساءً|pm|am)?/);
    if (!match) return '';
    let hour = Number(match[1]);
    const minute = Number(match[2] || 0);
    if (hour > 23 || minute > 59) return '';
    const period = match[3] || '';
    if ((period.startsWith('م') || period === 'pm') && hour < 12) hour += 12;
    if ((period.startsWith('ص') || period === 'am') && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  }

  function parseExplicitExam(text) {
    const normalized = normalizeAIText(text);
    const marker = /(امتحان|اختبار|exam|test)/i.exec(normalized);
    const date = parseExamDate(text);
    if (!marker || !date) return null;

    const data = (window.storage && window.storage.getAll()) || {};
    const subjects = data.subjects || [];
    const knownSubject = subjects
      .map(subject => ({
        subject,
        names: [subject.name, subject.nameAr].map(normalizeAIText).filter(name => name.length > 1),
      }))
      .filter(entry => entry.names.some(name => normalized.includes(name)))
      .sort((left, right) => Math.max(...right.names.map(name => name.length)) - Math.max(...left.names.map(name => name.length)))[0];

    const examTail = normalized.slice(marker.index + marker[0].length);
    const dateStart = examTail.search(/(?:يوم|نهار|today|tomorrow|بعد|in\s+\d|next\s+week|الاحد|الاثنين|الاتنين|الثلاثاء|التلات|الاربعاء|الاربع|الخميس|الجمعة|الجمعه|السبت|sunday|monday|tuesday|wednesday|thursday|friday|saturday|\d{1,2}[\/.-]\d{1,2}|20\d{2}-\d{1,2}-\d{1,2})/);
    const subjectText = dateStart >= 0 ? examTail.slice(0, dateStart) : normalized;
    const candidate = subjectText
      .replace(/^(?:عندي|لدي|عندنا|i have|i've got)\s*/, '')
      .replace(/(?:امتحان|اختبار|exam|test)/g, ' ')
      .replace(/(?:يوم|نهار|today|tomorrow|بعد|in\s+\d+\s*(?:يوم|ايام|day|days)|next\s+week|الاحد|الاثنين|الاتنين|الثلاثاء|التلات|الاربعاء|الاربع|الخميس|الجمعة|الجمعه|السبت|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\s*/g, ' ')
      .replace(/(?:الجايه?|القادمه?|المقبله?|اللي\s*جايه?|next|coming)/g, ' ')
      .replace(/(?:20\d{2}-\d{1,2}-\d{1,2}|\d{1,2}[\/.-]\d{1,2}(?:[\/.-]\d{2,4})?)/g, ' ')
      .replace(/(?:الساعة|الساعه|ساعه|at)\s*\d{1,2}(?::\d{2})?\s*(?:صباحا|صباح|مساء|pm|am)?/g, ' ')
      .replace(/^(?:في|ماده|عن|ال)\s*/, '')
      .replace(/[،,:؛.!؟?\d]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const subject = knownSubject
      ? getSubjectName(knownSubject.subject)
      : candidate;
    const title = subject
      ? (getLang() === 'ar' ? `امتحان ${subject}` : `${subject} exam`)
      : (getLang() === 'ar' ? 'امتحان' : 'Exam');

    return {
      id: uid('e_preview_'),
      title,
      subject,
      day: date,
      time: parseExamTime(text),
      location: '',
      importance: 2,
      notes: '',
    };
  }

  function requestsStudyPlan(text) {
    return /(ذاكر|مذاكره|مراجعه|خطه|خطة|استعد|study|revise|revision|review|prepare|plan)/i.test(normalizeAIText(text));
  }

  function requestsExamsPage(text) {
    const normalized = normalizeAIText(text);
    const mentionsPage = /(صفحه|قسم|page|section)/.test(normalized);
    const mentionsExams = /(اختبار|امتحان|exams?|tests?)/.test(normalized);
    const navigationOrAdd = /(افتح|وريني|اعرض|اذهب|روح|ضيف|اضف|سجل|حط|انقل|open|show|view|add|put)/.test(normalized);
    return mentionsPage && mentionsExams && navigationOrAdd;
  }

  function findRecentExam(messages) {
    for (let index = (messages || []).length - 1; index >= 0; index--) {
      const message = messages[index];
      if (message && message.type === 'tasks' && Array.isArray(message.exams) && message.exams.length) {
        return message.exams[0];
      }
      if (message && message.sender === 'user') {
        const exam = parseExplicitExam(message.text);
        if (exam) return exam;
      }
    }
    return null;
  }

  function isExamSaved(candidate) {
    const data = (window.storage && window.storage.getAll()) || {};
    const wanted = normalizeAIText(candidate.subject || candidate.title);
    return (data.exams || []).some(exam => {
      if (exam.date !== candidate.day) return false;
      if (candidate.time && (exam.time || '') !== candidate.time) return false;
      const subject = (data.subjects || []).find(item => item.id === exam.subjectId);
      const actual = normalizeAIText(subject ? getSubjectName(subject) : (exam.subject || exam.title || ''));
      return actual === wanted || (!actual && !wanted);
    });
  }

  function getUpcomingExam() {
    const data = (window.storage && window.storage.getAll()) || {};
    const today = toDateStr(new Date());
    const exam = (data.exams || []).filter(item => item.date >= today).sort((left, right) => left.date.localeCompare(right.date))[0];
    if (!exam) return null;
    const subject = (data.subjects || []).find(item => item.id === exam.subjectId);
    const subjectName = subject ? getSubjectName(subject) : (exam.subject || exam.title || '');
    return {
      id: uid('e_preview_'),
      title: subjectName ? (getLang() === 'ar' ? `امتحان ${subjectName}` : `${subjectName} exam`) : (getLang() === 'ar' ? 'امتحان' : 'Exam'),
      subject: subjectName,
      day: exam.date,
      time: exam.time || '',
      location: exam.location || '',
      importance: exam.importance || 2,
      notes: exam.notes || '',
    };
  }

  function isExamOnlyTask(task, exam) {
    const title = normalizeAIText(task.title);
    const isExamTitle = /(امتحان|اختبار|exam|test)/.test(title);
    const isPreparation = /(مراجعه|مذاكره|تحضير|حل|تدريب|review|study|prep|practice)/.test(title);
    return task.day === exam.day && isExamTitle && !isPreparation;
  }

  // ─── Gather Schedule Context from LocalStorage ──────────────────────────────
  function getScheduleContext() {
    const data = (window.storage && window.storage.getAll()) || {};
    const now = new Date();
    const todayStr = toDateStr(now);
    const todayDayOfWeek = dayNameFromDate(todayStr);

    const subjects = (data.subjects || []).map(s => ({
      id: s.id,
      name: s.name,
      nameAr: s.nameAr || s.name,
    }));

    const schoolSchedule = data.schedule || {};

    const expandCommitments = (items, labelForItem) => items.flatMap(item => {
      const rule = window.recurrence && window.recurrence.normalizeRecurrence(item);
      if (rule && rule.freq === 'weekly' && rule.byDay.length) {
        return rule.byDay.map(day => ({
          day,
          start: (rule.timesByDay[day] && rule.timesByDay[day].start) || item.start,
          end: (rule.timesByDay[day] && rule.timesByDay[day].end) || item.end,
          ...labelForItem(item),
        }));
      }
      return [{
        day: item.day || '',
        date: item.date || (rule && rule.startDate) || '',
        start: item.start,
        end: item.end,
        recurrence: rule ? rule.freq : 'weekly',
        ...labelForItem(item),
      }];
    });

    const lessons = expandCommitments(
      [...(data.lessons || []), ...(data.privateLessons || [])],
      lesson => {
        const sub = subjects.find(s => s.id === lesson.subjectId || s.name === lesson.subject);
        return {
          subject: sub ? sub.name : (lesson.name || lesson.subject || 'Lesson'),
          type: lesson.type || 'lesson',
        };
      }
    );

    const hobbies = expandCommitments(data.hobbies || [], hobby => ({ name: hobby.name }));

    const upcomingTasks = (data.tasks || [])
      .filter(task => !task.done && task.date >= todayStr)
      .slice(0, 30)
      .map(task => {
        const sub = subjects.find(s => s.id === task.subjectId || s.name === task.subject);
        return {
          title: task.title,
          date: task.date,
          time: task.time || '',
          duration: task.duration || 30,
          subject: sub ? sub.name : '',
        };
      });

    const upcomingExams = (data.exams || [])
      .filter(e => !e.done && e.date >= todayStr)
      .map(e => {
        const sub = subjects.find(s => s.id === e.subjectId);
        return {
          id: e.id,
          title: e.title || '',
          subjectId: e.subjectId || '',
          subject: sub ? sub.name : 'Exam',
          subjectAr: sub ? (sub.nameAr || sub.name) : 'امتحان',
          date: e.date,
          time: e.time || '',
          importance: e.importance || 'high',
          notes: e.notes || '',
        };
      });

    return {
      current_date: todayStr,
      current_day_of_week: todayDayOfWeek,
      current_time: `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`,
      subjects,
      school_weekly_schedule: schoolSchedule,
      weekly_lessons: lessons,
      weekly_hobbies: hobbies,
      existing_upcoming_tasks: upcomingTasks,
      upcoming_exams: upcomingExams,
    };
  }

  function getContextSummaryStats() {
    const data = (window.storage && window.storage.getAll()) || {};
    const todayStr = toDateStr(new Date());
    const schoolDaysCount = Object.values(data.schedule || {}).filter(d => d && d.going).length;
    const subjectsCount = (data.subjects || []).length;
    const hobbiesCount = (data.hobbies || []).length;
    const upcomingExams = (data.exams || []).filter(e => e.done !== true && e.date >= todayStr);
    return { schoolDaysCount, subjectsCount, hobbiesCount, upcomingExams, subjects: data.subjects || [] };
  }

  // ─── Conflict Detection Against Existing Commitments ────────────────────────
  function checkTaskConflict(task) {
    if (!task || !task.day || !task.start_time) {
      return { conflict: false };
    }

    const data = (window.storage && window.storage.getAll()) || {};
    const taskDay = task.day;
    const dow = dayNameFromDate(taskDay);
    const startMins = toMinutes(task.start_time);
    const durMins = Number(task.duration_minutes) || 45;
    const endMins = startMins + durMins;
    const arabic = getLang() === 'ar';

    // 1. School Schedule
    const school = data.schedule && data.schedule[dow];
    if (school && school.going) {
      const schStart = toMinutes(school.start || '08:00');
      const schEnd = toMinutes(school.end || '14:00');
      if (startMins < schEnd && endMins > schStart) {
        return {
          conflict: true,
          reason: arabic ? 'دوام المدرسة' : 'School Hours',
          time: `${school.start || '08:00'} – ${school.end || '14:00'}`,
        };
      }
    }

    // 2. Lessons & Private Lessons
    const allLessons = [...(data.lessons || []), ...(data.privateLessons || [])];
    for (const lesson of allLessons) {
      if (lesson.day === dow) {
        const lStart = toMinutes(lesson.start);
        const lEnd = toMinutes(lesson.end);
        if (startMins < lEnd && endMins > lStart) {
          const sub = (data.subjects || []).find(s => s.id === lesson.subjectId || s.name === lesson.subject);
          const name = lesson.name || (sub ? getSubjectName(sub) : (lesson.subject || (arabic ? 'درس' : 'Lesson')));
          return {
            conflict: true,
            reason: name,
            time: `${lesson.start} – ${lesson.end}`,
          };
        }
      }
    }

    // 3. Hobbies
    for (const hobby of data.hobbies || []) {
      if (hobby.day === dow) {
        const hStart = toMinutes(hobby.start);
        const hEnd = toMinutes(hobby.end);
        if (startMins < hEnd && endMins > hStart) {
          return {
            conflict: true,
            reason: hobby.name || (arabic ? 'هواية / نشاط' : 'Hobby'),
            time: `${hobby.start} – ${hobby.end}`,
          };
        }
      }
    }

    // 4. Existing Tasks
    for (const exTask of data.tasks || []) {
      if (!exTask.done && exTask.date === taskDay && exTask.time) {
        const tStart = toMinutes(exTask.time);
        const tDur = Number(exTask.duration || exTask.duration_minutes || 30);
        const tEnd = tStart + tDur;
        if (startMins < tEnd && endMins > tStart) {
          return {
            conflict: true,
            reason: exTask.title || (arabic ? 'مهمة سابقة' : 'Existing Task'),
            time: `${exTask.time} – ${fromMinutes(tEnd)}`,
          };
        }
      }
    }

    // 5. Existing Study Sessions
    for (const sess of data.studySessions || []) {
      if (sess.date === taskDay && sess.start && sess.end) {
        const sStart = toMinutes(sess.start);
        const sEnd = toMinutes(sess.end);
        if (startMins < sEnd && endMins > sStart) {
          return {
            conflict: true,
            reason: arabic ? 'جلسة مذاكرة سابقة' : 'Study Session',
            time: `${sess.start} – ${sess.end}`,
          };
        }
      }
    }

    // 6. Exams on the same date
    for (const exam of data.exams || []) {
      if (exam.date === taskDay && exam.time) {
        const eStart = toMinutes(exam.time);
        const eEnd = eStart + 90;
        if (startMins < eEnd && endMins > eStart) {
          return {
            conflict: true,
            reason: arabic ? 'موعد امتحان' : 'Exam',
            time: exam.time,
          };
        }
      }
    }

    return { conflict: false };
  }

  // ─── JSON Validation & Cleaning ─────────────────────────────────────────────
  function cleanAndParseAIJson(rawText) {
    if (!rawText) throw new Error('EMPTY_RESPONSE');

    let cleaned = String(rawText).trim();
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '');
    cleaned = cleaned.replace(/\s*```$/i, '');
    cleaned = cleaned.trim();

    let parsed = null;
    try {
      parsed = JSON.parse(cleaned);
    } catch (e) {
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        try {
          parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
        } catch {
          throw new Error('INVALID_JSON');
        }
      } else {
        throw new Error('INVALID_JSON');
      }
    }

    let tasksList = [];
    let examsList = [];
    if (parsed && (Array.isArray(parsed.tasks) || Array.isArray(parsed.exams))) {
      tasksList = Array.isArray(parsed.tasks) ? parsed.tasks : [];
      examsList = Array.isArray(parsed.exams) ? parsed.exams : [];
    } else if (Array.isArray(parsed)) {
      tasksList = parsed;
    } else {
      throw new Error('NO_TASKS_ARRAY');
    }

    const validTasks = [];
    for (const item of tasksList) {
      if (!item || typeof item !== 'object') continue;
      const title = String(item.title || '').trim();
      const day = String(item.day || '').trim();
      let startTime = String(item.start_time || '').trim();
      const duration = Number(item.duration_minutes) || 30;

      // Normalize H:MM -> HH:MM
      if (/^\d:\d{2}$/.test(startTime)) {
        startTime = '0' + startTime;
      }

      const validDay = isValidDate(day);
      const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(startTime);

      if (title && validDay && validTime && duration > 0) {
        validTasks.push({
          id: uid('t_preview_'),
          title,
          day,
          start_time: startTime,
          duration_minutes: duration,
          subject: String(item.subject || '').trim(),
          examId: String(item.exam_id || item.examId || '').trim(),
        });
      }
    }

    const validExams = [];
    for (const item of examsList) {
      if (!item || typeof item !== 'object') continue;
      const subject = String(item.subject || item.title || '').trim();
      const date = String(item.date || item.day || '').trim();
      let time = String(item.time || '').trim();
      if (/^\d:\d{2}$/.test(time)) time = '0' + time;
      if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) continue;
      if (!subject || !isValidDate(date)) continue;
      validExams.push({
        id: uid('e_preview_'),
        title: String(item.title || subject).trim(),
        subject,
        day: date,
        time,
        location: String(item.location || '').trim(),
        importance: Math.min(3, Math.max(1, Number(item.importance) || 2)),
        notes: String(item.notes || '').trim(),
      });
    }

    if (!validTasks.length && !validExams.length) {
      throw new Error('NO_VALID_TASKS');
    }

    return { tasks: validTasks, exams: validExams };
  }

  // ─── API Call to Serverless Proxy ───────────────────────────────────────────
  async function callAIProxy(userPrompt) {
    const endpoint = getEndpoint();
    const scheduleContext = getScheduleContext();

    // Append soft preferences hint if user chose custom preferences
    let finalPrompt = userPrompt;
    const hints = [];
    if (state.preferredDuration) {
      hints.push(`default session length around ${state.preferredDuration} minutes`);
    }
    if (state.preferredTime === 'afternoon') {
      hints.push('prefer scheduling between 14:30 and 18:00 when free');
    } else if (state.preferredTime === 'evening') {
      hints.push('prefer scheduling between 18:00 and 22:00 when free');
    }
    if (hints.length) {
      finalPrompt += `\n(Preferences: ${hints.join('; ')})`;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 120000);
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          request: finalPrompt,
          schedule: scheduleContext,
        }),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeoutId);
    }

    if (response.status === 429) {
      const err = new Error('RATE_LIMIT_EXCEEDED');
      err.code = 429;
      throw err;
    }

    const contentType = response.headers.get('content-type') || '';
    if ((response.status === 404 || response.status === 405) && !contentType.includes('application/json')) {
      const err = new Error('PROXY_NOT_FOUND');
      err.code = response.status;
      throw err;
    }

    if (!response.ok) {
      let errorMsg = `Server error ${response.status}`;
      let errorCode = '';
      try {
        const errJson = await response.json();
        if (errJson) {
          errorCode = errJson.error || '';
          if (errJson.message) errorMsg = errJson.message;
        }
      } catch {}
      const err = new Error(errorMsg);
      err.status = response.status;
      err.errorCode = errorCode;
      throw err;
    }

    const data = await response.json();
    return {
      rawText: data.rawText || (typeof data === 'string' ? data : JSON.stringify(data)),
      model: data.model || '',
    };
  }

  async function generateExamStudyPlan(exams) {
    const data = (window.storage && window.storage.getAll()) || {};
    const today = toDateStr(new Date());
    const upcomingExams = (exams || []).filter(exam =>
      exam && exam.done !== true && isValidDate(exam.date) && exam.date > today
    );
    if (!upcomingExams.length) throw new Error('NO_UPCOMING_EXAMS');

    const subjects = data.subjects || [];
    const examDetails = upcomingExams.map(exam => {
      const subject = subjects.find(item => item.id === exam.subjectId);
      return {
        id: exam.id,
        title: exam.title || '',
        subject: subject ? getSubjectName(subject) : (exam.subject || exam.title || 'Exam'),
        subjectAr: subject ? (subject.nameAr || subject.name) : (exam.subject || exam.title || 'امتحان'),
        date: exam.date,
        time: exam.time || '',
        importance: exam.importance || 2,
        notes: exam.notes || '',
      };
    });
    const planLanguage = getLang() === 'ar' ? 'Arabic' : 'English';

    const prompt = [
      'Create a personalized study plan using ONLY the upcoming exams listed below and the schedule context.',
      'Return only JSON in this shape: {"tasks":[{"title":"specific revision activity","day":"YYYY-MM-DD","start_time":"HH:MM","duration_minutes":45,"subject":"exact exam subject","exam_id":"exact exam id"}],"exams":[]}.',
      'Each task must be a concrete revision or practice session for one listed exam. Set subject and exam_id exactly from that exam.',
      `Write session titles in ${planLanguage} and use the exact subject spelling provided for that language.`,
      'Schedule sessions only on dates from today up to, but not including, that exam date. Respect the exam subject, title, date, time, importance, and notes.',
      'Avoid school, lessons, hobbies, existing tasks, and existing study sessions. Do not schedule more than 3 sessions per day; leave breaks and free time. Use 25–60 minute sessions and do not invent exams.',
      `Upcoming exams: ${JSON.stringify(examDetails)}`,
    ].join('\n');

    const result = await callAIProxy(prompt);
    const parsed = cleanAndParseAIJson(result.rawText);
    const sessions = [];
    const countsByDay = new Map();
    const plannedByDay = new Map();

    for (const task of parsed.tasks) {
      const matchesSubject = item => {
        const subject = subjects.find(candidate => candidate.id === item.subjectId);
        const aliases = [
          subject && getSubjectName(subject),
          subject && subject.name,
          subject && subject.nameAr,
          item.subject,
          item.title,
        ].filter(Boolean);
        return aliases.some(alias => normalizeAIText(alias) === normalizeAIText(task.subject));
      };
      const examById = upcomingExams.find(item => item.id === task.examId);
      const exam = examById
        ? (task.day < examById.date && matchesSubject(examById) ? examById : null)
        : upcomingExams
          .filter(item => task.day < item.date)
          .sort((a, b) => a.date.localeCompare(b.date))
          .find(matchesSubject);
      if (!exam || task.day < today) continue;

      const duration = Number(task.duration_minutes);
      const startMinutes = toMinutes(task.start_time);
      const endMinutes = startMinutes + duration;
      if (!Number.isInteger(duration) || duration < 25 || duration > 90 ||
          !Number.isFinite(startMinutes) || startMinutes < 0 || endMinutes > 24 * 60) continue;

      const dayCount = countsByDay.get(task.day) || 0;
      if (dayCount >= 3) continue;

      const daySessions = plannedByDay.get(task.day) || [];
      if (daySessions.some(session => startMinutes < session.end && endMinutes > session.start)) continue;

      if (window.scheduler && typeof window.scheduler.checkConflict === 'function') {
        const conflict = window.scheduler.checkConflict(
          { day: task.day, start: task.start_time, end: fromMinutes(endMinutes) },
          null,
          false
        );
        if (conflict && conflict.conflict) continue;
      }

      const overlapsTask = (data.tasks || []).some(existing => {
        const repeats = window.recurrence &&
          window.recurrence.normalizeRecurrence(existing).freq !== 'none' &&
          window.state && window.state._occursOn &&
          window.state._occursOn(existing, task.day);
        if (existing.done || (existing.date !== task.day && !repeats) || !existing.time) return false;
        const existingStart = toMinutes(existing.time);
        const existingEnd = existingStart + (Number(existing.duration || existing.duration_minutes) || 30);
        return startMinutes < existingEnd && endMinutes > existingStart;
      });
      const overlapsExam = (data.exams || []).some(existing => {
        if (existing.date !== task.day) return false;
        if (!existing.time) return true;
        const existingStart = toMinutes(existing.time);
        return startMinutes < existingStart + 90 && endMinutes > existingStart;
      });
      if (overlapsTask || overlapsExam) continue;

      const subject = subjects.find(item => item.id === exam.subjectId);
      const subjectName = subject ? getSubjectName(subject) : (exam.subject || exam.title || task.subject);
      sessions.push({
        id: uid('study_'),
        subjectId: exam.subjectId || '',
        subject: subjectName,
        title: task.title,
        examId: exam.id,
        examTitle: exam.title || subjectName,
        date: task.day,
        start: task.start_time,
        end: fromMinutes(endMinutes),
        durationMinutes: duration,
        pomodoroCount: Math.max(1, Math.ceil(duration / 25)),
        isGenerated: true,
      });
      countsByDay.set(task.day, dayCount + 1);
      daySessions.push({ start: startMinutes, end: endMinutes });
      plannedByDay.set(task.day, daySessions);
    }

    if (!sessions.length) throw new Error('NO_VALID_STUDY_SESSIONS');
    return { sessions, model: result.model };
  }

  // ─── Process User Message ───────────────────────────────────────────────────
  async function handleSend(userText) {
    const text = (userText || '').trim();
    if (!text || state.isLoading) return;

    const previousMessages = state.messages.slice();
    const explicitExam = parseExplicitExam(text);
    state.lastFailedPrompt = text;
    state.isLoading = true;

    state.messages.push({
      id: uid('msg_'),
      sender: 'user',
      type: 'text',
      text,
      timestamp: new Date().toISOString(),
    });

    const loadingMsgId = uid('loading_');
    state.messages.push({
      id: loadingMsgId,
      sender: 'assistant',
      type: 'loading',
      timestamp: new Date().toISOString(),
    });
    renderActiveMessages();

    try {
      const examPageRequest = requestsExamsPage(text);
      const recentExam = examPageRequest && !explicitExam ? findRecentExam(previousMessages) : null;
      const pageExam = explicitExam || recentExam || (examPageRequest ? getUpcomingExam() : null);
      if (examPageRequest && (!pageExam || isExamSaved(pageExam))) {
        state.messages = state.messages.filter(message => message.id !== loadingMsgId);
        state.lastFailedPrompt = null;
        saveStoredMessages(state.messages);
        if (window.state && typeof window.state.navigate === 'function') {
          window.state.navigate('exams');
        } else if (window.components && typeof window.components.showToast === 'function') {
          window.components.showToast(t('ai.examsPageOpened') || 'Open the exams page to manage your exams.', 'info');
        }
        return;
      }
      const directExam = explicitExam || (recentExam && !isExamSaved(recentExam) ? recentExam : null);
      let proposals;
      let model = 'local';
      let notice = '';

      if (directExam && !requestsStudyPlan(text)) {
        proposals = { tasks: [], exams: [directExam] };
      } else {
        try {
          const result = await callAIProxy(text);
          model = result.model;
          proposals = cleanAndParseAIJson(result.rawText);
        } catch (error) {
          if (!directExam) throw error;
          proposals = { tasks: [], exams: [] };
          model = 'local exam fallback';
          notice = t('ai.examOnlyFallback') || 'I prepared the exam entry, but could not generate the study plan. Please retry the study-plan request.';
        }
      }

      if (directExam) {
        const examExistsInProposal = proposals.exams.some(exam =>
          exam.day === directExam.day &&
          normalizeAIText(exam.subject || exam.title) === normalizeAIText(directExam.subject || directExam.title)
        );
        if (!examExistsInProposal) proposals.exams.push(directExam);
        proposals.tasks = proposals.tasks.filter(task => !isExamOnlyTask(task, directExam));
      }

      let conflictCount = 0;
      const tasksWithConflicts = proposals.tasks.map(task => {
        const conflictInfo = checkTaskConflict(task);
        if (conflictInfo.conflict) conflictCount++;
        return {
          ...task,
          conflict: conflictInfo.conflict,
          conflictReason: conflictInfo.reason,
          conflictTime: conflictInfo.time,
        };
      });

      state.messages = state.messages.filter(m => m.id !== loadingMsgId);
      state.messages.push({
        id: uid('msg_'),
        sender: 'assistant',
        type: 'tasks',
        tasks: tasksWithConflicts,
        exams: proposals.exams,
        notice,
        conflictCount,
        model,
        confirmed: false,
        timestamp: new Date().toISOString(),
      });

      state.lastFailedPrompt = null;
      saveStoredMessages(state.messages);
    } catch (err) {
      console.error('[aiAssistant] Error:', err);
      state.messages = state.messages.filter(m => m.id !== loadingMsgId);

      let errorType = 'general';
      let errorText = t('ai.errorGeneral') || 'An error occurred. Please try again.';

      if (err.message === 'RATE_LIMIT_EXCEEDED' || err.code === 429) {
        errorType = 'rate_limit';
        errorText = t('ai.errorRateLimit') || 'Too many requests right now, please try again in a minute';
      } else if (err.message === 'PROXY_NOT_FOUND') {
        errorType = 'proxy_missing';
        errorText = t('ai.errorProxyMissing') || 'AI server endpoint not reachable. Start with "node server.js".';
      } else if (['INVALID_JSON', 'NO_VALID_TASKS', 'EMPTY_RESPONSE', 'NO_TASKS_ARRAY'].includes(err.message)) {
        errorType = 'invalid_response';
        errorText = t('ai.errorInvalid') || 'Invalid AI response. Please try again.';
      } else if (err.name === 'AbortError' || err.name === 'TypeError' || (err.message && err.message.includes('fetch'))) {
        errorType = 'network';
        errorText = t('ai.errorNetwork') || 'Network error. Please check your connection.';
      } else if (err.errorCode === 'CONFIG_ERROR') {
        errorText = err.message;
      }

      state.messages.push({
        id: uid('msg_'),
        sender: 'assistant',
        type: 'error',
        errorType,
        text: errorText,
        failedPrompt: text,
        timestamp: new Date().toISOString(),
      });
      saveStoredMessages(state.messages);
    } finally {
      state.isLoading = false;
      renderActiveMessages();
    }
  }

  // ─── Confirm & Add Tasks to LocalStorage ────────────────────────────────────
  function confirmTasks(messageId, safeOnly = false) {
    const msg = state.messages.find(m => m.id === messageId);
    if (!msg || msg.confirmed) return;
    if (!window.storage || typeof window.storage.saveAll !== 'function') {
      if (window.components && typeof window.components.showToast === 'function') {
        window.components.showToast(t('ai.saveUnavailable') || 'Could not save the proposed items. Please try again.', 'error');
      }
      return;
    }

    const proposedTasks = msg.tasks || [];
    const proposedExams = msg.exams || [];
    const toAdd = safeOnly ? proposedTasks.filter(item => !item.conflict) : proposedTasks;
    if (!toAdd.length && !proposedExams.length) return;

    const data = (window.storage && window.storage.getAll()) || {};
    if (!data.tasks) data.tasks = [];
    if (!data.exams) data.exams = [];

    const subjects = data.subjects || [];
    const addedTasks = [];
    const addedExams = [];

    for (const item of toAdd) {
      const foundSubject = matchSubject(subjects, item.subject);
      const matchedSubjectId = foundSubject ? foundSubject.id : '';

      const newTask = {
        id: window.storage && typeof window.storage.generateId === 'function'
          ? window.storage.generateId()
          : uid('task_'),
        title: item.title,
        subject: matchedSubjectId,
        subjectId: matchedSubjectId,
        date: item.day,
        time: item.start_time,
        duration: Number(item.duration_minutes) || 30,
        priority: 'medium',
        done: false,
        notes: `${t('ai.title') || 'AI Assistant'} (${item.duration_minutes} ${t('ai.durationMins') || 'min'})`,
        createdAt: new Date().toISOString(),
      };

      data.tasks.push(newTask);
      addedTasks.push(newTask);
    }

    for (const item of proposedExams) {
      const foundSubject = matchSubject(subjects, item.subject);
      const duplicate = data.exams.some(exam => {
        if (exam.date !== item.day) return false;
        if (item.time && (exam.time || '') !== item.time) return false;
        if (foundSubject && exam.subjectId === foundSubject.id) return true;
        const existingSubject = subjects.find(subject => subject.id === exam.subjectId);
        const existingName = existingSubject ? getSubjectName(existingSubject) : (exam.subject || exam.title || '');
        return normalizeAIText(existingName) === normalizeAIText(item.subject || item.title);
      });
      if (duplicate) continue;
      const newExam = {
        id: window.storage && typeof window.storage.generateId === 'function'
          ? window.storage.generateId()
          : uid('exam_'),
        subjectId: foundSubject ? foundSubject.id : '',
        subject: foundSubject ? getSubjectName(foundSubject) : item.subject,
        date: item.day,
        time: item.time || '',
        location: item.location || '',
        importance: item.importance || 2,
        notes: item.notes || (item.title !== item.subject ? item.title : ''),
        createdAt: new Date().toISOString(),
      };
      data.exams.push(newExam);
      addedExams.push(newExam);
    }

    if (window.storage) {
      window.storage.saveAll(data);
    }

    msg.confirmed = true;
    msg.confirmedCount = addedTasks.length + addedExams.length;
    state.editingTaskKey = null;
    saveStoredMessages(state.messages);
    renderActiveMessages();

    if (window.components && typeof window.components.showToast === 'function') {
      window.components.showToast(
        msg.confirmedCount
          ? (t('ai.itemsAdded', { n: msg.confirmedCount }) || `${msg.confirmedCount} items added successfully!`)
          : (t('ai.itemsAlreadyPresent') || 'These exam entries are already in your exams.'),
        msg.confirmedCount ? 'success' : 'info'
      );
    }

    if (window.notifications && typeof window.notifications.scheduleAllReminders === 'function') {
      window.notifications.scheduleAllReminders();
    }

    if (window.state) {
      const page = (window.state.current && window.state.current.page) || 'dashboard';
      if (['tasks', 'exams', 'schedule', 'dashboard'].includes(page)) {
        const renderer = (window.ui && window.ui[page] && window.ui[page].render) ||
                         (window[page + 'UI'] && window[page + 'UI'].render);
        if (typeof renderer === 'function') renderer();
      }
    }
  }

  function deletePreviewTask(messageId, taskId) {
    const msg = state.messages.find(m => m.id === messageId);
    if (!msg || !msg.tasks || msg.confirmed) return;

    msg.tasks = msg.tasks.filter(item => item.id !== taskId);
    msg.conflictCount = msg.tasks.filter(item => item.conflict).length;
    if (state.editingTaskKey === `${messageId}::${taskId}`) {
      state.editingTaskKey = null;
    }
    saveStoredMessages(state.messages);
    renderActiveMessages();
  }

  function saveInlineTaskEdit(messageId, taskId, updates) {
    const msg = state.messages.find(m => m.id === messageId);
    if (!msg || !msg.tasks || msg.confirmed) return;
    const item = msg.tasks.find(tk => tk.id === taskId);
    if (!item) return;

    if (updates.title && updates.title.trim()) item.title = updates.title.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(updates.day || '')) item.day = updates.day;
    if (/^([01]\d|2[0-3]):[0-5]\d$/.test(updates.start_time || '')) item.start_time = updates.start_time;
    const dur = Number(updates.duration_minutes);
    if (dur > 0 && dur <= 600) item.duration_minutes = dur;

    const conflictInfo = checkTaskConflict(item);
    item.conflict = conflictInfo.conflict;
    item.conflictReason = conflictInfo.reason;
    item.conflictTime = conflictInfo.time;
    msg.conflictCount = msg.tasks.filter(tk => tk.conflict).length;

    state.editingTaskKey = null;
    saveStoredMessages(state.messages);
    renderActiveMessages();
  }

  function deletePreviewExam(messageId, examId) {
    const msg = state.messages.find(message => message.id === messageId);
    if (!msg || !msg.exams || msg.confirmed) return;
    msg.exams = msg.exams.filter(exam => exam.id !== examId);
    if (state.editingExamKey === `${messageId}::${examId}`) state.editingExamKey = null;
    saveStoredMessages(state.messages);
    renderActiveMessages();
  }

  function saveInlineExamEdit(messageId, examId, updates) {
    const msg = state.messages.find(message => message.id === messageId);
    if (!msg || !msg.exams || msg.confirmed) return;
    const exam = msg.exams.find(item => item.id === examId);
    if (!exam) return;

    const subject = String(updates.subject || '').trim();
    const date = String(updates.day || '').trim();
    const time = String(updates.time || '').trim();
    if (!subject || !isValidDate(date) || (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))) {
      if (window.components && typeof window.components.showToast === 'function') {
        window.components.showToast(t('ai.invalidExamDetails') || 'Enter an exam subject, a valid date, and an optional valid time.', 'warning');
      }
      return;
    }
    const today = toDateStr(new Date());
    const currentTime = new Date();
    if (date < today || (date === today && time &&
        Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) <= currentTime.getHours() * 60 + currentTime.getMinutes())) {
      if (window.components && typeof window.components.showToast === 'function') {
        window.components.showToast(t('ai.pastExamDate') || 'Choose a future exam date and time.', 'warning');
      }
      return;
    }

    exam.subject = subject;
    exam.title = String(updates.title || '').trim() || (getLang() === 'ar' ? `امتحان ${subject}` : `${subject} exam`);
    exam.day = date;
    exam.time = time;
    exam.location = String(updates.location || '').trim();
    exam.importance = Math.min(3, Math.max(1, Number(updates.importance) || 2));
    exam.notes = String(updates.notes || '').trim();
    state.editingExamKey = null;
    saveStoredMessages(state.messages);
    renderActiveMessages();
  }

  function cancelPreview(messageId) {
    const msg = state.messages.find(m => m.id === messageId);
    if (!msg) return;
    msg.cancelled = true;
    state.editingTaskKey = null;
    state.editingExamKey = null;
    saveStoredMessages(state.messages);
    renderActiveMessages();
  }

  function clearHistory() {
    state.messages = [];
    state.editingTaskKey = null;
    state.editingExamKey = null;
    saveStoredMessages(state.messages);
    renderActiveMessages();
  }

  // ─── Workspace Markup Builder (shared between Single Page & Floating Drawer) ─
  function buildWorkspaceHtml(prefix, isSinglePage) {
    const ctx = getContextSummaryStats();
    const arabic = getLang() === 'ar';

    const examChips = ctx.upcomingExams.slice(0, 3).map(ex => {
      const sub = ctx.subjects.find(s => s.id === ex.subjectId);
      const subName = sub ? getSubjectName(sub) : (ex.title || (arabic ? 'امتحان' : 'Exam'));
      const prompt = arabic
        ? `خطط لي مذاكرة لامتحان ${subName} قبل يوم ${ex.date} بدون تعارض مع جدولي`
        : `Plan a study schedule for my ${subName} exam before ${ex.date} without schedule conflicts`;
      return `<button type="button" class="ai-chip-btn ai-exam-chip" data-prompt="${escapeHtml(prompt)}">
        🎯 ${escapeHtml(t('ai.examChipPrefix') || 'خطة لامتحان:')} ${escapeHtml(subName)}
      </button>`;
    }).join('');

    return `
      <!-- Header -->
      <div class="ai-header">
        <div class="ai-brand">
          <div class="ai-brand-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 14l1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2z"/>
            </svg>
          </div>
          <div class="min-w-0">
            <h1 id="${prefix}-title" class="font-display font-bold text-base sm:text-lg leading-tight truncate">${t('ai.title') || 'المساعد الذكي'}</h1>
            <p class="text-xs text-brown-500 dark:text-brown-400 truncate">${t('ai.subtitle') || 'تخطيط المذاكرة الذكي وتحويل النصوص إلى مهام'}</p>
          </div>
        </div>
        <div class="ai-header-actions">
          <button type="button" class="ai-icon-btn ai-clear-btn" title="${t('ai.clearChat') || 'محادثة جديدة'}">
            <span>↺</span>
            <span class="hidden sm:inline">${t('ai.clearChat') || 'محادثة جديدة'}</span>
          </button>
          <button type="button" class="ai-icon-btn ai-proxy-btn" title="${t('ai.proxySettings') || 'رابط البروكسي'}">
            <span>⚙️</span>
          </button>
          ${!isSinglePage ? `
            <button type="button" class="ai-icon-btn ai-expand-btn" title="${t('ai.openFullPage') || 'فتح كصفحة كاملة'}">
              <span>⤢</span>
              <span class="hidden sm:inline">${t('ai.openFullPage') || 'صفحة كاملة'}</span>
            </button>
            <button type="button" class="ai-icon-btn ai-close-btn" aria-label="${t('common.close') || 'إغلاق'}">
              ✕
            </button>
          ` : ''}
        </div>
      </div>

      <!-- Proxy URL Config Bar (collapsible) -->
      <div class="ai-proxy-config ${state.showProxyPopover ? '' : 'hidden'} px-4 py-2.5 bg-brown-100 dark:bg-brown-800 border-b border-brown-200 dark:border-brown-700 text-xs space-y-2">
        <p class="text-brown-600 dark:text-brown-300 font-medium">${t('ai.proxyHint')}</p>
        <div class="flex gap-2">
          <input type="url" class="ai-proxy-input flex-1 px-2.5 py-1.5 rounded-lg border border-brown-300 text-xs"
                 value="${escapeHtml(localStorage.getItem('studyflow_ai_endpoint') || '')}"
                 placeholder="/api/generate" dir="ltr" />
          <button type="button" class="ai-proxy-save btn-primary" style="min-height:2rem;padding:0.25rem 0.75rem;font-size:0.75rem;">
            ${t('save') || 'حفظ'}
          </button>
        </div>
      </div>

      <!-- Context Awareness Strip -->
      <div class="ai-context-bar">
        <span class="ai-ctx-pill">📚 ${t('ai.ctxSubjects', { n: ctx.subjectsCount })}</span>
        <span class="ai-ctx-pill">🏫 ${t('ai.ctxSchool', { n: ctx.schoolDaysCount })}</span>
        <span class="ai-ctx-pill">🎸 ${t('ai.ctxHobbies', { n: ctx.hobbiesCount })}</span>
        <span class="ai-ctx-pill">🎯 ${t('ai.ctxExams', { n: ctx.upcomingExams.length })}</span>
      </div>

      <!-- 3-Mode Tabs -->
      <div class="ai-tabs" role="tablist">
        <button type="button" role="tab" class="ai-tab-btn ${state.activeMode === 'planner' ? 'is-active' : ''}" data-mode="planner">
          <span>📅</span>
          <span>${t('ai.plannerTab') || 'مخطط المذاكرة'}</span>
        </button>
        <button type="button" role="tab" class="ai-tab-btn ${state.activeMode === 'textToTasks' ? 'is-active' : ''}" data-mode="textToTasks">
          <span>✏️</span>
          <span>${t('ai.textToTasksTab') || 'تحويل النص لمهام'}</span>
        </button>
        <button type="button" role="tab" class="ai-tab-btn ${state.activeMode === 'booster' ? 'is-active' : ''}" data-mode="booster">
          <span>⚡</span>
          <span>${t('ai.quickBoosterTab') || 'اقتراحات ذكية'}</span>
        </button>
      </div>

      <!-- Preferences + Upcoming Exam Quick Chips -->
      <div class="ai-prefs-bar">
        <div class="ai-pref-group">
          <span class="ai-pref-label">${t('ai.prefTime') || 'الوقت:'}</span>
          ${['auto', 'afternoon', 'evening'].map(p => `
            <button type="button" class="ai-chip-btn ai-pref-time-btn ${state.preferredTime === p ? 'is-selected' : ''}" data-pref-time="${p}">
              ${t('ai.prefTime' + p.charAt(0).toUpperCase() + p.slice(1))}
            </button>
          `).join('')}
        </div>
        <div class="ai-pref-group">
          <span class="ai-pref-label">${t('ai.prefDuration') || 'الجلسة:'}</span>
          ${[30, 45, 60].map(dur => `
            <button type="button" class="ai-chip-btn ai-pref-dur-btn ${state.preferredDuration === dur ? 'is-selected' : ''}" data-pref-dur="${dur}">
              ${dur}${arabic ? 'د' : 'm'}
            </button>
          `).join('')}
        </div>
        ${examChips ? `<div class="ai-pref-group w-full pt-1 border-t border-brown-200 dark:border-brown-700">${examChips}</div>` : ''}
      </div>

      <!-- Messages Stream -->
      <div class="ai-messages" id="${prefix}-messages"></div>

      <!-- Composer Footer -->
      <div class="ai-composer">
        <form class="ai-composer-form">
          <textarea class="ai-composer-input" rows="1"
            placeholder="${getPlaceholderForMode(state.activeMode)}"></textarea>
          <button type="submit" class="ai-send-btn" aria-label="${t('common.send') || 'إرسال'}" ${state.isLoading ? 'disabled' : ''}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="rtl:rotate-180">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </button>
        </form>
      </div>
    `;
  }

  function getPlaceholderForMode(mode) {
    if (mode === 'textToTasks') return t('ai.promptExample2') || 'فكرني أسلم التقرير يوم الخميس...';
    if (mode === 'booster') return t('ai.promptExample3') || 'نظم لي وقت فراغي النهارده...';
    return t('ai.placeholder') || 'اكتب طلبك هنا بالعربية أو الإنجليزية...';
  }

  function wireWorkspaceEvents(root, isSinglePage) {
    if (!root) return;

    root.querySelector('.ai-close-btn')?.addEventListener('click', () => togglePanel(false));

    root.querySelector('.ai-expand-btn')?.addEventListener('click', () => {
      togglePanel(false);
      if (window.state) window.state.navigate('ai');
    });

    root.querySelector('.ai-clear-btn')?.addEventListener('click', clearHistory);

    root.querySelector('.ai-proxy-btn')?.addEventListener('click', () => {
      state.showProxyPopover = !state.showProxyPopover;
      root.querySelector('.ai-proxy-config')?.classList.toggle('hidden', !state.showProxyPopover);
    });

    root.querySelector('.ai-proxy-save')?.addEventListener('click', () => {
      const val = root.querySelector('.ai-proxy-input')?.value.trim() || '';
      if (val) localStorage.setItem('studyflow_ai_endpoint', val);
      else localStorage.removeItem('studyflow_ai_endpoint');
      state.showProxyPopover = false;
      root.querySelector('.ai-proxy-config')?.classList.add('hidden');
      if (window.components) window.components.showToast(t('ai.proxySaved') || 'Saved!', 'success');
    });

    // Mode switching
    const input = root.querySelector('.ai-composer-input');
    root.querySelectorAll('.ai-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.activeMode = btn.dataset.mode;
        root.querySelectorAll('.ai-tab-btn').forEach(b => b.classList.toggle('is-active', b.dataset.mode === state.activeMode));
        if (input) input.placeholder = getPlaceholderForMode(state.activeMode);
        renderMessagesInContainer(root.querySelector('.ai-messages'));
      });
    });

    // Time preference chips
    root.querySelectorAll('.ai-pref-time-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.preferredTime = btn.dataset.prefTime;
        root.querySelectorAll('.ai-pref-time-btn').forEach(b => b.classList.toggle('is-selected', b.dataset.prefTime === state.preferredTime));
      });
    });

    // Duration preference chips
    root.querySelectorAll('.ai-pref-dur-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.preferredDuration = Number(btn.dataset.prefDur);
        root.querySelectorAll('.ai-pref-dur-btn').forEach(b => b.classList.toggle('is-selected', Number(b.dataset.prefDur) === state.preferredDuration));
      });
    });

    // Quick exam chips
    root.querySelectorAll('.ai-exam-chip').forEach(chip => {
      chip.addEventListener('click', () => {
        const prompt = chip.getAttribute('data-prompt');
        if (prompt && input) {
          input.value = prompt;
          input.focus();
        }
      });
    });

    // Auto-expand textarea + Enter submit
    if (input) {
      input.addEventListener('input', () => {
        input.style.height = 'auto';
        input.style.height = Math.min(input.scrollHeight, 120) + 'px';
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          root.querySelector('.ai-composer-form')?.dispatchEvent(new Event('submit'));
        }
      });
    }

    root.querySelector('.ai-composer-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input ? input.value.trim() : '';
      if (text) {
        input.value = '';
        input.style.height = 'auto';
        handleSend(text);
      }
    });

    renderMessagesInContainer(root.querySelector('.ai-messages'));
  }

  // ─── Render Messages Stream ─────────────────────────────────────────────────
  function renderActiveMessages() {
    const singleContainer = document.getElementById('ai-page-messages');
    const drawerContainer = document.getElementById('ai-drawer-messages');
    if (singleContainer) renderMessagesInContainer(singleContainer);
    if (drawerContainer) renderMessagesInContainer(drawerContainer);

    document.querySelectorAll('.ai-send-btn').forEach(btn => {
      btn.disabled = state.isLoading;
    });
  }

  function renderMessagesInContainer(container) {
    if (!container) return;

    if (!state.messages.length) {
      const ctx = getContextSummaryStats();
      const arabic = getLang() === 'ar';

      const starterPrompts = [
        {
          icon: '📅',
          title: t('ai.plannerTab') || 'مخطط المذاكرة',
          prompt: t('ai.promptExample1') || 'عندي امتحان رياضيات بعد 5 أيام وتمرين كرة قدم يوم الثلاثاء',
        },
        {
          icon: '✏️',
          title: t('ai.textToTasksTab') || 'تحويل النص لمهام',
          prompt: t('ai.promptExample2') || 'فكرني أسلم التقرير يوم الخميس وأذاكر فيزياء ساعة كل يوم',
        },
        {
          icon: '⚡',
          title: arabic ? 'تنظيم اليوم بذكاء' : 'Plan Free Slots Today',
          prompt: t('ai.promptExample3') || 'نظم لي وقت فراغي النهارده بجلسات مذاكرة قصيرة مع استراحات',
        },
      ];

      if (ctx.upcomingExams.length > 0) {
        const firstExam = ctx.upcomingExams[0];
        const sub = ctx.subjects.find(s => s.id === firstExam.subjectId);
        const subName = sub ? getSubjectName(sub) : (firstExam.title || 'Exam');
        starterPrompts.push({
          icon: '🎯',
          title: arabic ? `مراجعة ${subName}` : `Revise ${subName}`,
          prompt: arabic
            ? `اعمل لي خطة مراجعة لامتحان ${subName} يوم ${firstExam.date} مع مراعاة المدرسة والهوايات`
            : `Create a study plan for my ${subName} exam on ${firstExam.date} around school and hobbies`,
        });
      }

      container.innerHTML = `
        <div class="ai-welcome">
          <div class="w-12 h-12 rounded-2xl bg-primary-50 dark:bg-brown-800 text-primary dark:text-cream-100 flex items-center justify-center text-2xl mx-auto mb-3 shadow-sm">
            ✨
          </div>
          <h2 class="font-display font-bold text-lg text-brown-900 dark:text-cream-50 mb-1.5">
            ${t('ai.title') || 'المساعد الذكي للطلاب'}
          </h2>
          <p class="text-xs sm:text-sm text-brown-500 dark:text-brown-400 leading-relaxed max-w-md mx-auto">
            ${t('ai.welcomeMsg')}
          </p>
          <div class="ai-welcome-grid">
            ${starterPrompts.map(item => `
              <button type="button" class="ai-starter-card ai-quick-start-btn" data-prompt="${escapeHtml(item.prompt)}">
                <span class="text-lg flex-shrink-0">${item.icon}</span>
                <div class="min-w-0 flex-1">
                  <div class="text-xs font-bold text-brown-900 dark:text-cream-100 mb-0.5">${escapeHtml(item.title)}</div>
                  <div class="text-[11px] text-brown-500 dark:text-brown-400 line-clamp-2">${escapeHtml(item.prompt)}</div>
                </div>
              </button>
            `).join('')}
          </div>
        </div>
      `;

      container.querySelectorAll('.ai-quick-start-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const prompt = btn.getAttribute('data-prompt');
          if (prompt) handleSend(prompt);
        });
      });
      return;
    }

    let html = '';
    for (const msg of state.messages) {
      if (msg.sender === 'user') {
        html += `
          <div class="ai-msg-row is-user">
            <div class="ai-user-bubble">${escapeHtml(msg.text)}</div>
          </div>
        `;
      } else if (msg.type === 'loading') {
        html += `
          <div class="ai-msg-row">
            <div class="ai-avatar">AI</div>
            <div class="ai-bot-card flex items-center gap-2.5 text-xs font-medium text-brown-700 dark:text-cream-100" style="width:auto;">
              <svg class="animate-spin h-4 w-4 text-primary flex-shrink-0" viewBox="0 0 24 24" fill="none">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>${t('ai.thinking') || 'جاري التفكير وتنسيق جدولك بذكاء...'}</span>
            </div>
          </div>
        `;
      } else if (msg.type === 'error') {
        html += `
          <div class="ai-msg-row" role="alert">
            <div class="ai-avatar" style="background:#dc2626;">!</div>
            <div class="ai-bot-card ai-error-card">
              <div class="ai-error-copy flex items-start gap-2 text-xs font-bold mb-2">
                <span>⚠️</span>
                <span>${escapeHtml(msg.text)}</span>
              </div>
              <button type="button" class="ai-retry-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-xs transition-colors shadow-sm"
                      style="min-height:2rem;"
                      data-prompt="${escapeHtml(msg.failedPrompt || state.lastFailedPrompt || '')}">
                <span>↺</span>
                <span>${t('ai.retry') || 'إعادة المحاولة'}</span>
              </button>
            </div>
          </div>
        `;
      } else if (msg.type === 'tasks') {
        html += renderProposedTasksMessage(msg);
      }
    }

    container.innerHTML = html;
    container.scrollTop = container.scrollHeight;

    container.querySelectorAll('.ai-confirm-btn').forEach(btn => {
      btn.addEventListener('click', () => confirmTasks(btn.dataset.msgId, false));
    });
    container.querySelectorAll('.ai-confirm-safe-btn').forEach(btn => {
      btn.addEventListener('click', () => confirmTasks(btn.dataset.msgId, true));
    });
    container.querySelectorAll('.ai-cancel-btn').forEach(btn => {
      btn.addEventListener('click', () => cancelPreview(btn.dataset.msgId));
    });
    container.querySelectorAll('.ai-task-del-btn').forEach(btn => {
      btn.addEventListener('click', () => deletePreviewTask(btn.dataset.msgId, btn.dataset.taskId));
    });
    container.querySelectorAll('.ai-task-edit-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = `${btn.dataset.msgId}::${btn.dataset.taskId}`;
        state.editingTaskKey = state.editingTaskKey === key ? null : key;
        renderActiveMessages();
      });
    });
    container.querySelectorAll('.ai-exam-del-btn').forEach(btn => {
      btn.addEventListener('click', () => deletePreviewExam(btn.dataset.msgId, btn.dataset.examId));
    });
    container.querySelectorAll('.ai-exam-edit-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = `${btn.dataset.msgId}::${btn.dataset.examId}`;
        state.editingExamKey = state.editingExamKey === key ? null : key;
        renderActiveMessages();
      });
    });
    container.querySelectorAll('.ai-inline-exam-edit-form').forEach(form => {
      form.addEventListener('submit', event => {
        event.preventDefault();
        saveInlineExamEdit(form.dataset.msgId, form.dataset.examId, {
          title: form.querySelector('[name="title"]')?.value,
          subject: form.querySelector('[name="subject"]')?.value,
          day: form.querySelector('[name="day"]')?.value,
          time: form.querySelector('[name="time"]')?.value,
          location: form.querySelector('[name="location"]')?.value,
          importance: form.querySelector('[name="importance"]')?.value,
          notes: form.querySelector('[name="notes"]')?.value,
        });
      });
    });
    container.querySelectorAll('.ai-inline-edit-form').forEach(form => {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        saveInlineTaskEdit(form.dataset.msgId, form.dataset.taskId, {
          title: form.querySelector('[name="title"]')?.value,
          day: form.querySelector('[name="day"]')?.value,
          start_time: form.querySelector('[name="start_time"]')?.value,
          duration_minutes: form.querySelector('[name="duration_minutes"]')?.value,
        });
      });
    });
    container.querySelectorAll('.ai-retry-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const prompt = btn.getAttribute('data-prompt');
        if (prompt) handleSend(prompt);
      });
    });
    container.querySelectorAll('.ai-go-tasks-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        togglePanel(false);
        if (window.state) window.state.navigate('tasks');
      });
    });
    container.querySelectorAll('.ai-go-exams-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        togglePanel(false);
        if (window.state) window.state.navigate('exams');
      });
    });
    container.querySelectorAll('.ai-go-schedule-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        togglePanel(false);
        if (window.state) window.state.navigate('schedule');
      });
    });
  }

  function renderProposedTasksMessage(msg) {
    if (msg.confirmed) {
      const count = msg.confirmedCount === undefined
        ? (msg.tasks || []).length + (msg.exams || []).length
        : msg.confirmedCount;
      return `
        <div class="ai-msg-row">
          <div class="ai-avatar" style="background:${count ? '#059669' : '#64748b'};">${count ? '✓' : 'i'}</div>
          <div class="ai-bot-card space-y-2" style="border-color:rgb(16 185 129 / 0.4);">
            <p class="font-bold text-xs sm:text-sm text-brown-900 dark:text-cream-50 flex items-center gap-1.5">
              <span>🎉</span>
              <span>${count
                ? (t('ai.itemsAdded', { n: count }) || `${count} items added to your schedule!`)
                : (t('ai.itemsAlreadyPresent') || 'These exam entries are already in your exams.')}</span>
            </p>
            <p class="text-xs text-brown-500 dark:text-brown-400">${t('ai.itemsConfirmedNotice') || t('ai.tasksConfirmedNotice')}</p>
            <div class="flex flex-wrap gap-2 pt-1">
              ${(msg.tasks || []).length ? `<button type="button" class="ai-go-tasks-btn btn-primary" style="min-height:2rem;padding:0.35rem 0.75rem;font-size:0.75rem;">✅ ${t('ai.viewTasks') || 'فتح صفحة المهام'}</button>` : ''}
              ${(msg.exams || []).length ? `<button type="button" class="ai-go-exams-btn btn-primary" style="min-height:2rem;padding:0.35rem 0.75rem;font-size:0.75rem;">🎯 ${t('ai.viewExams') || 'View exams'}</button>` : ''}
              <button type="button" class="ai-go-schedule-btn btn-secondary" style="min-height:2rem;padding:0.35rem 0.75rem;font-size:0.75rem;">
                📅 ${t('ai.viewSchedule') || 'فتح الجدول'}
              </button>
            </div>
          </div>
        </div>
      `;
    }

    if (msg.cancelled) {
      return `
        <div class="ai-msg-row">
          <div class="ai-avatar" style="background:var(--text-muted);">✕</div>
          <div class="ai-bot-card text-xs text-brown-500 dark:text-brown-400 italic" style="width:auto;">
            ${t('ai.cancelledNotice') || 'تم إلغاء المقترح.'}
          </div>
        </div>
      `;
    }

    const tasks = msg.tasks || [];
    const exams = msg.exams || [];
    if (!tasks.length && !exams.length) {
      return `
        <div class="ai-msg-row">
          <div class="ai-avatar" style="background:var(--text-muted);">i</div>
          <div class="ai-bot-card text-xs text-brown-500 dark:text-brown-400" style="width:auto;">
            ${t('ai.allTasksDeleted') || 'تم حذف جميع المهام المقترحة.'}
          </div>
        </div>
      `;
    }

    const data = (window.storage && window.storage.getAll()) || {};
    const subjects = data.subjects || [];
    const totalMinutes = tasks.reduce((sum, item) => sum + (Number(item.duration_minutes) || 0), 0);
    const safeCount = tasks.filter(item => !item.conflict).length;

    const tasksRows = tasks.map(item => {
      const sub = subjects.find(s =>
        s.id === item.subject ||
        String(s.name || '').toLowerCase() === String(item.subject || '').toLowerCase() ||
        String(s.nameAr || '').toLowerCase() === String(item.subject || '').toLowerCase()
      );
      const subName = sub ? getSubjectName(sub) : (item.subject || '');
      const subColor = sub ? sub.color : 'var(--color-primary)';
      const isEditing = state.editingTaskKey === `${msg.id}::${item.id}`;

      const conflictTag = item.conflict ? `
        <div class="mt-2 flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 font-medium">
          <span>⚠️</span>
          <span>${t('ai.conflict') || 'تعارض مع'}: <strong>${escapeHtml(item.conflictReason || '')}</strong> (${escapeHtml(item.conflictTime || '')})</span>
        </div>
      ` : '';

      const editForm = isEditing ? `
        <form class="ai-inline-edit ai-inline-edit-form" data-msg-id="${msg.id}" data-task-id="${item.id}">
          <div class="ai-edit-full">
            <input type="text" name="title" value="${escapeHtml(item.title)}" required />
          </div>
          <div>
            <input type="date" name="day" value="${escapeHtml(item.day)}" required />
          </div>
          <div class="flex gap-1">
            ${window.components.timePicker(`ai-edit-time-${item.id}`, item.start_time, {
              label: t('time') || 'Time',
              inputAttrs: 'name="start_time"',
            })}
            <input type="number" name="duration_minutes" min="5" max="360" value="${Number(item.duration_minutes) || 30}" style="width:4.25rem;" />
          </div>
          <div class="ai-edit-full flex justify-end gap-2">
            <button type="submit" class="btn-primary" style="min-height:1.9rem;padding:0.25rem 0.75rem;font-size:0.75rem;">
              ✓ ${t('ai.saveEdit') || 'تطبيق'}
            </button>
          </div>
        </form>
      ` : '';

      return `
        <div class="ai-task-item ${item.conflict ? 'has-conflict' : ''}">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-center gap-2">
                <h5 class="text-xs sm:text-sm font-bold text-brown-900 dark:text-cream-100">${escapeHtml(item.title)}</h5>
                ${subName ? `
                  <span class="px-2 py-0.5 rounded-md text-[10px] font-bold text-white" style="background-color:color-mix(in srgb, ${subColor} 65%, #000);">
                    ${escapeHtml(subName)}
                  </span>
                ` : ''}
              </div>
              <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1.5 text-[11px] text-brown-500 dark:text-brown-400">
                <span>📅 ${formatDayDisplay(item.day)}</span>
                <span class="font-mono">⏰ ${formatTimeDisplay(item.start_time)} · ${item.duration_minutes} ${t('ai.durationMins') || 'دقيقة'}</span>
              </div>
            </div>
            <div class="flex items-center gap-1 flex-shrink-0">
              <button type="button" class="ai-task-edit-btn ai-icon-btn" style="padding:0.2rem 0.45rem;"
                      data-msg-id="${msg.id}" data-task-id="${item.id}" title="${t('ai.edit') || 'تعديل'}">
                ✏️
              </button>
              <button type="button" class="ai-task-del-btn ai-icon-btn" style="padding:0.2rem 0.45rem;"
                      data-msg-id="${msg.id}" data-task-id="${item.id}" title="${t('ai.delete') || 'حذف'}">
                ✕
              </button>
            </div>
          </div>
          ${conflictTag}
          ${editForm}
        </div>
      `;
    }).join('');
    const examRows = exams.map(item => {
      const isEditing = state.editingExamKey === `${msg.id}::${item.id}`;
      const editForm = isEditing ? `
        <form class="ai-inline-exam-edit-form mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2" data-msg-id="${escapeHtml(msg.id)}" data-exam-id="${escapeHtml(item.id)}">
          <input type="text" name="title" value="${escapeHtml(item.title || '')}" placeholder="${escapeHtml(t('ai.examTitle') || 'Exam title')}" />
          <input type="text" name="subject" value="${escapeHtml(item.subject || '')}" required placeholder="${escapeHtml(t('exams_field_subject') || 'Subject')}" />
          <input type="date" name="day" value="${escapeHtml(item.day || '')}" required aria-label="${escapeHtml(t('exams_field_date') || 'Date')}" />
          <input type="time" name="time" value="${escapeHtml(item.time || '')}" aria-label="${escapeHtml(t('exams_field_time') || 'Time')}" />
          <input type="text" name="location" value="${escapeHtml(item.location || '')}" placeholder="${escapeHtml(t('exams_field_location') || 'Location')}" />
          <select name="importance" aria-label="${escapeHtml(t('exams_field_importance') || 'Importance')}">
            <option value="1" ${Number(item.importance) === 1 ? 'selected' : ''}>★☆☆ ${escapeHtml(t('exams_importance_low'))}</option>
            <option value="2" ${Number(item.importance || 2) === 2 ? 'selected' : ''}>★★☆ ${escapeHtml(t('exams_importance_mid'))}</option>
            <option value="3" ${Number(item.importance) === 3 ? 'selected' : ''}>★★★ ${escapeHtml(t('exams_importance_high'))}</option>
          </select>
          <textarea name="notes" rows="2" class="sm:col-span-2" placeholder="${escapeHtml(t('exams_field_notes') || 'Notes')}">${escapeHtml(item.notes || '')}</textarea>
          <div class="sm:col-span-2 flex justify-end">
            <button type="submit" class="btn-primary" style="min-height:1.9rem;padding:0.25rem 0.75rem;font-size:0.75rem;">✓ ${escapeHtml(t('ai.saveEdit') || 'Save')}</button>
          </div>
        </form>
      ` : '';
      return `
        <div class="ai-task-item ai-exam-item">
          <div class="flex items-start justify-between gap-2">
            <div class="flex items-start gap-2 min-w-0 flex-1">
              <span aria-hidden="true">🎯</span>
              <div class="min-w-0 flex-1">
                <h5 class="text-xs sm:text-sm font-bold text-brown-900 dark:text-cream-50">${escapeHtml(item.title || item.subject)}</h5>
                <div class="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[11px] text-brown-500 dark:text-brown-400">
                  <span>${escapeHtml(item.subject)}</span>
                  <span>📅 ${formatDayDisplay(item.day)}</span>
                  ${item.time ? `<span>⏰ ${formatTimeDisplay(item.time)}</span>` : ''}
                  ${item.location ? `<span>📍 ${escapeHtml(item.location)}</span>` : ''}
                  <span>${escapeHtml(t('exams.importanceLabel') || 'Importance')}: ${escapeHtml((t('exams_importance_' + ({1:'low',2:'mid',3:'high'}[Number(item.importance) || 2])) || ''))}</span>
                </div>
                ${item.notes ? `<p class="mt-1 text-[11px] text-brown-500 dark:text-brown-400">${escapeHtml(item.notes)}</p>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-1 flex-shrink-0">
              <button type="button" class="ai-exam-edit-btn ai-icon-btn" data-msg-id="${escapeHtml(msg.id)}" data-exam-id="${escapeHtml(item.id)}" title="${escapeHtml(t('ai.edit') || 'Edit')}">✏️</button>
              <button type="button" class="ai-exam-del-btn ai-icon-btn" data-msg-id="${escapeHtml(msg.id)}" data-exam-id="${escapeHtml(item.id)}" title="${escapeHtml(t('ai.delete') || 'Delete')}">✕</button>
            </div>
          </div>
          ${editForm}
        </div>
      `;
    }).join('');

    return `
      <div class="ai-msg-row">
        <div class="ai-avatar">AI</div>
        <div class="ai-bot-card space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2">
              <h4 class="font-display font-bold text-xs sm:text-sm text-brown-900 dark:text-cream-50">
                📋 ${t('ai.proposedItems', { n: tasks.length + exams.length }) || t('ai.proposedTasks', { n: tasks.length + exams.length })}
              </h4>
              <span class="text-[11px] text-brown-500 dark:text-brown-400">
                ${tasks.length ? `(${t('ai.totalDuration', { n: totalMinutes })})` : ''}
              </span>
            </div>
            ${tasks.length && msg.conflictCount > 0 ? `
              <span class="ai-badge-warn">⚠️ ${t('ai.conflictsDetected', { n: msg.conflictCount })}</span>
            ` : tasks.length ? `
              <span class="ai-badge-ok">${t('ai.noSchedule') || 'بدون تعارض ✓'}</span>
            ` : ''}
          </div>

          <p class="text-[11px] text-brown-500 dark:text-brown-400">
            ${t('ai.reviewNotice')}
          </p>
          ${msg.notice ? `<p class="text-xs text-amber-700 dark:text-amber-300">${escapeHtml(msg.notice)}</p>` : ''}

          <div class="space-y-2 max-h-80 overflow-y-auto">
            ${examRows}
            ${tasksRows}
          </div>

          <div class="flex flex-wrap items-center gap-2 pt-2 border-t border-brown-200 dark:border-brown-700">
            <button type="button" class="ai-confirm-btn btn-primary flex-1" data-msg-id="${msg.id}" style="min-height:2.25rem;font-size:0.8rem;">
              ✓ ${t('ai.confirm') || 'تأكيد وإضافة الكل'}
            </button>
            ${tasks.length && msg.conflictCount > 0 && safeCount > 0 ? `
              <button type="button" class="ai-confirm-safe-btn btn-secondary" data-msg-id="${msg.id}" style="min-height:2.25rem;font-size:0.75rem;">
                ${t('ai.confirmSafeOnly', { n: safeCount })}
              </button>
            ` : ''}
            <button type="button" class="ai-cancel-btn btn-secondary" data-msg-id="${msg.id}" style="min-height:2.25rem;font-size:0.8rem;">
              ${t('ai.cancel') || 'إلغاء'}
            </button>
          </div>
        </div>
      </div>
    `;
  }

  // ─── Single Page Renderer (`#ai` inside `#main-content`) ─────────────────────
  function render() {
    // Close floating drawer if navigating to dedicated single page
    if (state.isOpen) togglePanel(false);

    const main = document.getElementById('main-content') || document.getElementById('app');
    if (!main) return;

    main.innerHTML = `
      <div class="ai-page">
        <div id="ai-page-shell" class="ai-shell-card">
          ${buildWorkspaceHtml('ai-page', true)}
        </div>
      </div>
    `;

    wireWorkspaceEvents(document.getElementById('ai-page-shell'), true);
  }

  // ─── Compact Floating Quick Drawer ──────────────────────────────────────────
  function ensurePanelDom() {
    let panel = document.getElementById('ai-assistant-modal');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'ai-assistant-modal';
      panel.className = 'hidden opacity-0';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-labelledby', 'ai-drawer-title');

      panel.innerHTML = `<div id="ai-panel-card"></div>`;
      panel.addEventListener('click', (e) => {
        if (e.target === panel) togglePanel(false);
      });
      document.body.appendChild(panel);
    }
    return panel;
  }

  function refreshDrawerBody() {
    const card = document.getElementById('ai-panel-card');
    if (!card) return;
    card.innerHTML = buildWorkspaceHtml('ai-drawer', false);
    wireWorkspaceEvents(card, false);
  }

  function createFloatingButton() {
    if (document.getElementById('ai-assistant-fab')) return;

    const fab = document.createElement('button');
    fab.id = 'ai-assistant-fab';
    fab.type = 'button';
    fab.className = 'ai-assistant-fab';
    fab.setAttribute('aria-label', t('ai.title') || 'المساعد الذكي للطلاب');
    fab.setAttribute('title', t('ai.title') || 'المساعد الذكي (AI Assistant)');

    fab.innerHTML = `
      <span class="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 14l1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2z"/>
        </svg>
      </span>
      <span class="font-display font-bold text-xs sm:text-sm">${t('ai.title') || 'المساعد الذكي'}</span>
    `;

    fab.addEventListener('click', () => togglePanel(true));
    document.body.appendChild(fab);
  }

  function togglePanel(open) {
    const wasOpen = state.isOpen;
    state.isOpen = open !== undefined ? open : !state.isOpen;
    const panel = ensurePanelDom();

    if (state.isOpen) {
      if (!wasOpen) state.bodyWasOverflowHidden = document.body.classList.contains('overflow-hidden');
      document.body.classList.add('overflow-hidden');
      refreshDrawerBody();
      panel.classList.remove('hidden');
      requestAnimationFrame(() => {
        panel.classList.remove('opacity-0');
        panel.classList.add('opacity-100');
      });
      const input = panel.querySelector('.ai-composer-input');
      if (input) setTimeout(() => input.focus(), 150);
    } else {
      if (!state.bodyWasOverflowHidden) document.body.classList.remove('overflow-hidden');
      panel.classList.add('opacity-0');
      panel.classList.remove('opacity-100');
      setTimeout(() => {
        if (!state.isOpen) panel.classList.add('hidden');
      }, 200);
    }
  }

  function init() {
    createFloatingButton();
    ensurePanelDom();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  window.aiAssistant = {
    init,
    render,
    open: () => togglePanel(true),
    close: () => togglePanel(false),
    toggle: () => togglePanel(),
    send: handleSend,
    getScheduleContext,
    checkTaskConflict,
    cleanAndParseAIJson,
    confirmTasks,
    deletePreviewTask,
    deletePreviewExam,
    saveInlineTaskEdit,
    saveInlineExamEdit,
    cancelPreview,
    clearHistory,
    state,
    generateExamStudyPlan,
  };
})();
