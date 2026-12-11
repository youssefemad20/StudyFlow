/**
 * StudyFlow – AI Study Assistant Module
 * 
 * Features:
 * 1) Smart Study Planner: Organizes study sessions without conflicts with school/hobbies/tasks.
 * 2) Text to Tasks: Converts natural language text into structured tasks.
 * 
 * Exposes: window.aiAssistant
 */
(function () {
  'use strict';

  // ─── Configuration & State ──────────────────────────────────────────────────
  const DEFAULT_PROXY_ENDPOINT = '/api/generate';
  
  function getEndpoint() {
    const override = window.STUDYFLOW_AI_ENDPOINT || localStorage.getItem('studyflow_ai_endpoint');
    if (override && (override.startsWith('/') || override.startsWith(window.location.origin))) {
      return override;
    }
    return DEFAULT_PROXY_ENDPOINT;
  }

  const state = {
    isOpen: false,
    isLoading: false,
    activeMode: 'planner', // 'planner' | 'textToTasks'
    messages: [], // { id, sender: 'user'|'assistant', type: 'text'|'tasks'|'error', text, tasks, conflictCount, errorType, confirmed }
    lastFailedPrompt: null,
    bodyWasOverflowHidden: false,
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

  function formatClock(hhmm) {
    if (!hhmm) return '';
    return (window.components && window.components.formatTime)
      ? window.components.formatTime(hhmm)
      : hhmm;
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
      const locale = getLang() === 'ar' ? 'ar-EG' : 'en-US';
      const weekday = d.toLocaleDateString(locale, { weekday: 'long' });
      const dayMonth = d.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
      return `${weekday} (${dayMonth})`;
    } catch {
      return dateStr;
    }
  }

  function formatTimeDisplay(hhmm) {
    if (!hhmm) return '';
    if (window.components && window.components.formatTime) {
      return window.components.formatTime(hhmm);
    }
    return hhmm;
  }

  function uid(prefix = 'ai_') {
    return `${prefix}${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  // ─── Gather Schedule Context from LocalStorage ──────────────────────────────
  function getScheduleContext() {
    const data = (window.storage && window.storage.getAll()) || {};
    const now = new Date();
    const todayStr = toDateStr(now);
    const todayDayOfWeek = dayNameFromDate(todayStr);

    // Filter relevant subjects
    const subjects = (data.subjects || []).map(s => ({
      id: s.id,
      name: s.name,
      nameAr: s.nameAr || s.name,
    }));

    // School schedule (weekly base, split series included)
    const schoolSchedule = {};
    Object.entries(data.schedule || {}).forEach(([day, value]) => {
      schoolSchedule[day] = {
        going: Boolean(value && value.going),
        start: value && value.going ? formatClock(value.start || '08:00') : '',
        end: value && value.going ? formatClock(value.end || '14:00') : '',
      };
    });

    // Lessons (school & private)
    const lessons = [...(data.lessons || []), ...(data.privateLessons || [])].map(l => {
      const sub = subjects.find(s => s.id === l.subjectId || s.name === l.subject);
      return {
        day: l.day,
        start: formatClock(l.start),
        end: formatClock(l.end),
        recurrence: l.recurrence || 'weekly',
        start_date: l.startDate || null,
        date: l.date || null,
        subject: sub ? sub.name : (l.name || l.subject || 'Lesson'),
        type: l.type || 'lesson',
      };
    });

    // Hobbies
    const hobbies = (data.hobbies || []).map(h => ({
      name: h.name,
      day: h.day,
      start: formatClock(h.start),
      end: formatClock(h.end),
      recurrence: h.recurrence || 'weekly',
      start_date: h.startDate || null,
      date: h.date || null,
    }));

    // Existing pending tasks for upcoming days (up to 14 days)
    const upcomingTasks = (data.tasks || [])
      .filter(t => !t.done && t.date >= todayStr)
      .slice(0, 30)
      .map(t => {
        const sub = subjects.find(s => s.id === t.subjectId || s.name === t.subject);
        return {
          title: t.title,
          date: t.date,
          time: t.time || '',
          duration: t.duration || 30,
          subject: sub ? sub.name : '',
        };
      });

    // Upcoming exams
    const upcomingExams = (data.exams || [])
      .filter(e => e.date >= todayStr)
      .map(e => {
        const sub = subjects.find(s => s.id === e.subjectId);
        return {
          subject: sub ? sub.name : 'Exam',
          date: e.date,
          time: e.time || '',
          importance: e.importance || 'high',
        };
      });

    return {
      current_date: todayStr,
      current_day_of_week: todayDayOfWeek,
      current_time: formatClock(`${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`),
      today_occurrences: (window.state && window.state._getItemsForDate)
        ? window.state._getItemsForDate(todayStr).map(item => ({
            type: item.type,
            label: item.label || item.name || item.title || '',
            start: formatClock(item.start),
            end: formatClock(item.end),
          }))
        : [],
      subjects,
      school_weekly_schedule: schoolSchedule,
      weekly_lessons: lessons,
      weekly_hobbies: hobbies,
      existing_upcoming_tasks: upcomingTasks,
      upcoming_exams: upcomingExams,
    };
  }

  // ─── Conflict Detection Against Existing Commitments ────────────────────────
  /**
   * Checks whether a task overlaps with school hours, lessons, hobbies, tasks, or exams.
   * Returns: { conflict: boolean, reason: string, time: string }
   */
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

    // 1. School Schedule (date-aware occurrences)
    const schoolBlocks = (window.state && window.state._getSchoolOccurrences)
      ? window.state._getSchoolOccurrences(taskDay, data)
      : [];
    for (const school of schoolBlocks) {
      const schStart = toMinutes(school.start || '08:00');
      const schEnd = toMinutes(school.end || '14:00');
      if (startMins < schEnd && endMins > schStart) {
        return {
          conflict: true,
          reason: arabic ? 'دوام المدرسة' : 'School Hours',
          time: `${formatClock(school.start)} – ${formatClock(school.end)}`,
        };
      }
    }

    // 2. Lessons & Private Lessons
    const allLessons = [...(data.lessons || []), ...(data.privateLessons || [])];
    for (const lesson of allLessons) {
      if (window.state && window.state._occursOn
        ? window.state._occursOn(lesson, taskDay)
        : lesson.day === dow) {
        const lStart = toMinutes(lesson.start);
        const lEnd = toMinutes(lesson.end);
        if (startMins < lEnd && endMins > lStart) {
          const sub = (data.subjects || []).find(s => s.id === lesson.subjectId || s.name === lesson.subject);
          const name = lesson.name || (sub ? sub.name : (lesson.subject || (arabic ? 'درس' : 'Lesson')));
          return {
            conflict: true,
            reason: name,
            time: `${formatClock(lesson.start)} – ${formatClock(lesson.end)}`,
          };
        }
      }
    }

    // 3. Hobbies
    for (const hobby of data.hobbies || []) {
      if (window.state && window.state._occursOn
        ? window.state._occursOn(hobby, taskDay)
        : hobby.day === dow) {
        const hStart = toMinutes(hobby.start);
        const hEnd = toMinutes(hobby.end);
        if (startMins < hEnd && endMins > hStart) {
          return {
            conflict: true,
            reason: hobby.name || (arabic ? 'هواية / نشاط' : 'Hobby'),
            time: `${formatClock(hobby.start)} – ${formatClock(hobby.end)}`,
          };
        }
      }
    }

    // 4. Existing Tasks (matching same date and start time)
    for (const exTask of data.tasks || []) {
      if (!exTask.done && exTask.date === taskDay && exTask.time) {
        const tStart = toMinutes(exTask.time);
        const tDur = Number(exTask.duration || exTask.duration_minutes || 30);
        const tEnd = tStart + tDur;
        if (startMins < tEnd && endMins > tStart) {
          return {
            conflict: true,
            reason: exTask.title || (arabic ? 'مهمة سابقة' : 'Existing Task'),
            time: `${formatClock(exTask.time)} – ${formatClock(fromMinutes(tEnd))}`,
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
            time: `${formatClock(sess.start)} – ${formatClock(sess.end)}`,
          };
        }
      }
    }

    // 6. Exams on the same date
    for (const exam of data.exams || []) {
      if (exam.date === taskDay && exam.time) {
        const eStart = toMinutes(exam.time);
        const eEnd = eStart + 90; // estimate 1.5 hr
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

    // Strip markdown code fences if present (e.g. ```json ... ``` or ``` ... ```)
    cleaned = cleaned.replace(/^```(?:json)?\s*/i, '');
    cleaned = cleaned.replace(/\s*```$/i, '');
    cleaned = cleaned.trim();

    let parsed = null;
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      // Try to extract JSON object between first { and last }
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

    // Ensure { tasks: [...] } structure
    let tasksList = [];
    if (parsed && Array.isArray(parsed.tasks)) {
      tasksList = parsed.tasks;
    } else if (Array.isArray(parsed)) {
      tasksList = parsed;
    } else {
      throw new Error('NO_TASKS_ARRAY');
    }

    // Validate required fields on each task: title, day, start_time, duration_minutes
    const validTasks = [];
    for (const t of tasksList) {
      if (!t || typeof t !== 'object') continue;
      const title = String(t.title || '').trim();
      const day = String(t.day || '').trim();
      const startTime = String(t.start_time || '').trim();
      const duration = Number(t.duration_minutes) || 30;

      // Validate day format (YYYY-MM-DD)
      const validDay = /^\d{4}-\d{2}-\d{2}$/.test(day) && !isNaN(new Date(day).getTime());
      // Validate time format (HH:MM)
      const validTime = /^([01]?\d|2[0-3]):[0-5]\d$/.test(startTime);

      if (title && validDay && validTime && duration > 0) {
        validTasks.push({
          id: uid('t_preview_'),
          title,
          day,
          start_time: startTime,
          duration_minutes: duration,
          subject: String(t.subject || '').trim(),
        });
      }
    }

    if (!validTasks.length) {
      throw new Error('NO_VALID_TASKS');
    }

    return validTasks;
  }

  // ─── API Call to Serverless Proxy ───────────────────────────────────────────
  async function callAIProxy(userPrompt) {
    const endpoint = getEndpoint();
    const scheduleContext = getScheduleContext();

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);
    let response;
    try {
      response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          request: userPrompt,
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

    if (!response.ok) {
      let errorMsg = `Server error ${response.status}`;
      try {
        const errJson = await response.json();
        if (errJson && errJson.message) errorMsg = errJson.message;
      } catch {}
      const err = new Error(errorMsg);
      err.status = response.status;
      throw err;
    }

    const data = await response.json();
    return data.rawText || (typeof data === 'string' ? data : JSON.stringify(data));
  }

  // ─── Process User Message ───────────────────────────────────────────────────
  async function handleSend(userText) {
    const text = (userText || '').trim();
    if (!text || state.isLoading) return;

    state.lastFailedPrompt = text;
    state.isLoading = true;

    // Add user message
    state.messages.push({
      id: uid('msg_'),
      sender: 'user',
      type: 'text',
      text,
      timestamp: new Date(),
    });
    renderChatMessages();

    // Show loading state
    const loadingMsgId = uid('loading_');
    state.messages.push({
      id: loadingMsgId,
      sender: 'assistant',
      type: 'loading',
      timestamp: new Date(),
    });
    renderChatMessages();

    try {
      const rawAIResponse = await callAIProxy(text);
      const tasks = cleanAndParseAIJson(rawAIResponse);

      // Perform conflict detection on all returned tasks
      let conflictCount = 0;
      const tasksWithConflicts = tasks.map(task => {
        const conflictInfo = checkTaskConflict(task);
        if (conflictInfo.conflict) conflictCount++;
        return {
          ...task,
          conflict: conflictInfo.conflict,
          conflictReason: conflictInfo.reason,
          conflictTime: conflictInfo.time,
        };
      });

      // Remove loading message
      state.messages = state.messages.filter(m => m.id !== loadingMsgId);

      // Add proposed tasks message
      state.messages.push({
        id: uid('msg_'),
        sender: 'assistant',
        type: 'tasks',
        tasks: tasksWithConflicts,
        conflictCount,
        confirmed: false,
        timestamp: new Date(),
      });

      state.lastFailedPrompt = null;
    } catch (err) {
      console.error('[aiAssistant] Error:', err);
      // Remove loading message
      state.messages = state.messages.filter(m => m.id !== loadingMsgId);

      let errorType = 'general';
      let errorText = t('ai.errorGeneral') || 'An error occurred. Please try again.';

      if (err.message === 'RATE_LIMIT_EXCEEDED' || err.code === 429) {
        errorType = 'rate_limit';
        errorText = t('ai.errorRateLimit') || 'Too many requests right now, please try again in a minute';
      } else if (['INVALID_JSON', 'NO_VALID_TASKS', 'EMPTY_RESPONSE', 'NO_TASKS_ARRAY'].includes(err.message)) {
        errorType = 'invalid_response';
        errorText = t('ai.errorInvalid') || 'Invalid AI response. Please try again.';
      } else if (err.name === 'AbortError' || err.name === 'TypeError' || err.message.includes('fetch')) {
        errorType = 'network';
        errorText = t('ai.errorNetwork') || 'Network error. Please check your connection.';
      }

      state.messages.push({
        id: uid('msg_'),
        sender: 'assistant',
        type: 'error',
        errorType,
        text: errorText,
        failedPrompt: text,
        timestamp: new Date(),
      });
    } finally {
      state.isLoading = false;
      renderChatMessages();
    }
  }

  // ─── Confirm & Add Tasks to LocalStorage ────────────────────────────────────
  function confirmTasks(messageId) {
    const msg = state.messages.find(m => m.id === messageId);
    if (!msg || !msg.tasks || !msg.tasks.length || msg.confirmed) return;

    const data = (window.storage && window.storage.getAll()) || {};
    if (!data.tasks) data.tasks = [];

    const subjects = data.subjects || [];
    const addedTasks = [];

    for (const item of msg.tasks) {
      // Match subject to existing subject ID
      let matchedSubjectId = '';
      const itemSub = String(item.subject || '').trim().toLowerCase();
      if (itemSub) {
        const found = subjects.find(s =>
          s.id.toLowerCase() === itemSub ||
          String(s.name || '').toLowerCase() === itemSub ||
          String(s.nameAr || '').toLowerCase() === itemSub
        );
        if (found) matchedSubjectId = found.id;
      }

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

    if (window.storage) {
      window.storage.saveAll(data);
    }

    // Mark preview as confirmed
    msg.confirmed = true;
    renderChatMessages();

    // Show toast notification
    if (window.components && typeof window.components.showToast === 'function') {
      window.components.showToast(
        t('ai.tasksAdded', { n: addedTasks.length }) || `${addedTasks.length} tasks added successfully! 🎉`,
        'success'
      );
    }

    // Refresh active view if relevant
    if (window.state) {
      const page = (window.state.current && window.state.current.page) || 'dashboard';
      if (['tasks', 'schedule', 'dashboard'].includes(page)) {
        const renderer = (window.ui && window.ui[page] && window.ui[page].render) ||
                         (window[page + 'UI'] && window[page + 'UI'].render);
        if (typeof renderer === 'function') renderer();
      }
    }
  }

  // ─── Delete Individual Task from Preview ────────────────────────────────────
  function deletePreviewTask(messageId, taskId) {
    const msg = state.messages.find(m => m.id === messageId);
    if (!msg || !msg.tasks || msg.confirmed) return;

    msg.tasks = msg.tasks.filter(t => t.id !== taskId);
    msg.conflictCount = msg.tasks.filter(t => t.conflict).length;
    renderChatMessages();
  }

  // ─── Cancel Preview ─────────────────────────────────────────────────────────
  function cancelPreview(messageId) {
    const msg = state.messages.find(m => m.id === messageId);
    if (!msg) return;
    msg.cancelled = true;
    renderChatMessages();
  }

  // ─── UI Rendering ───────────────────────────────────────────────────────────
  function ensurePanelDom() {
    let panel = document.getElementById('ai-assistant-modal');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'ai-assistant-modal';
      panel.className = 'fixed inset-0 z-[1000] flex justify-center bg-black/40 backdrop-blur-sm transition-opacity duration-200 hidden opacity-0';
      panel.setAttribute('role', 'dialog');
      panel.setAttribute('aria-modal', 'true');
      panel.setAttribute('aria-labelledby', 'ai-panel-title');

      panel.innerHTML = `
        <div id="ai-panel-card" class="bg-white dark:bg-brown-900 text-brown-900 dark:text-cream-100 w-full h-full rounded-none shadow-2xl flex flex-col overflow-hidden border-0">
          
          <!-- Header -->
          <div class="flex items-center justify-between px-4 py-3 border-b border-brown-200 dark:border-brown-750 bg-brown-50 dark:bg-brown-800">
            <div class="flex items-center gap-2.5">
              <div class="w-9 h-9 rounded-xl bg-gradient-to-tr from-primary to-accent flex items-center justify-center text-white shadow-sm flex-shrink-0">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 14l1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2z"/>
                </svg>
              </div>
              <div>
                <h3 id="ai-panel-title" class="font-display font-bold text-base leading-tight">${t('ai.title') || 'المساعد الذكي'}</h3>
                <p class="text-xs text-brown-500 dark:text-brown-400">${t('ai.subtitle') || 'تخطيط المذاكرة وتحويل النصوص إلى مهام'}</p>
              </div>
            </div>
            <button id="ai-close-btn" class="w-8 h-8 rounded-lg flex items-center justify-center text-brown-500 hover:text-brown-800 hover:bg-brown-100 dark:hover:bg-brown-750 transition-colors" aria-label="${t('common.close') || 'إغلاق'}">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="m18 6-12 12M6 6l12 12"/>
              </svg>
            </button>
          </div>

          <!-- Feature Mode Tabs -->
          <div class="flex border-b border-brown-200 dark:border-brown-750 bg-white dark:bg-brown-900 px-3 py-1.5 gap-2 text-xs font-medium">
            <button id="ai-mode-planner" class="flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all bg-primary-50 dark:bg-brown-750 text-primary dark:text-cream-50 font-bold border border-primary-200 dark:border-primary-800">
              <span>📅</span> ${t('ai.plannerTab') || 'مخطط المذاكرة'}
            </button>
            <button id="ai-mode-text" class="flex-1 py-1.5 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all text-brown-600 dark:text-brown-300 hover:bg-brown-100 dark:hover:bg-brown-800">
              <span>✍️</span> ${t('ai.textToTasksTab') || 'تحويل النص لمهام'}
            </button>
          </div>

          <!-- Quick Example Suggestions -->
          <div id="ai-quick-examples" class="px-3 py-2 bg-brown-50/70 dark:bg-brown-800/50 border-b border-brown-100 dark:border-brown-750 flex items-center gap-2 overflow-x-auto text-xs whitespace-nowrap scrollbar-none">
            <span class="text-brown-500 font-medium flex-shrink-0">💡 ${t('ai.suggestions') || 'أمثلة:'}</span>
            <button class="ai-example-chip px-2.5 py-1 rounded-full bg-white dark:bg-brown-750 border border-brown-200 dark:border-brown-700 text-brown-700 dark:text-cream-200 hover:border-primary transition-colors text-xs" data-prompt="${t('ai.promptExample1') || 'عندي امتحان رياضيات بعد 5 أيام وتمرين كرة قدم يوم الثلاثاء'}">
              ${t('ai.promptExample1') || 'عندي امتحان رياضيات بعد 5 أيام...'}
            </button>
            <button class="ai-example-chip px-2.5 py-1 rounded-full bg-white dark:bg-brown-750 border border-brown-200 dark:border-brown-700 text-brown-700 dark:text-cream-200 hover:border-primary transition-colors text-xs" data-prompt="${t('ai.promptExample2') || 'فكرني أسلم التقرير يوم الخميس وأذاكر فيزياء ساعة كل يوم'}">
              ${t('ai.promptExample2') || 'فكرني أسلم التقرير يوم الخميس...'}
            </button>
          </div>

          <!-- Messages Container -->
          <div id="ai-messages-container" class="flex-1 p-4 overflow-y-auto space-y-4"></div>

          <!-- Input Footer -->
          <div class="p-3 border-t border-brown-200 dark:border-brown-750 bg-white dark:bg-brown-900">
            <form id="ai-chat-form" class="flex items-end gap-2">
              <textarea id="ai-chat-input" rows="1"
                placeholder="${t('ai.placeholder') || 'اكتب طلبك هنا بالعربية أو الإنجليزية...'}"
                class="flex-1 min-h-[44px] max-h-32 py-2.5 px-3 rounded-xl border border-brown-200 dark:border-brown-700 bg-brown-50 dark:bg-brown-800 text-sm focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent resize-none leading-relaxed"></textarea>
              <button type="submit" id="ai-chat-submit"
                class="w-11 h-11 rounded-xl bg-primary hover:bg-primary-hover text-white flex items-center justify-center shadow-md transition-all disabled:opacity-50 disabled:pointer-events-none flex-shrink-0"
                aria-label="${t('common.send') || 'إرسال'}">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="rtl:rotate-180">
                  <line x1="22" y1="2" x2="11" y2="13"></line>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                </svg>
              </button>
            </form>
          </div>

        </div>
      `;

      document.body.appendChild(panel);
      wirePanelEvents(panel);
    }
    return panel;
  }

  function wirePanelEvents(panel) {
    const closeBtn = panel.querySelector('#ai-close-btn');
    closeBtn.onclick = () => togglePanel(false);

    // Close on backdrop click
    panel.onclick = (e) => {
      if (e.target === panel) togglePanel(false);
    };

    // Mode tab toggling
    const plannerTab = panel.querySelector('#ai-mode-planner');
    const textTab = panel.querySelector('#ai-mode-text');
    const input = panel.querySelector('#ai-chat-input');

    const updateTabs = (mode) => {
      state.activeMode = mode;
      const activeClasses = ['bg-primary-50', 'dark:bg-brown-750', 'text-primary', 'dark:text-cream-50', 'font-bold', 'border', 'border-primary-200', 'dark:border-primary-800'];
      const inactiveClasses = ['text-brown-600', 'dark:text-brown-300'];

      if (mode === 'planner') {
        plannerTab.classList.add(...activeClasses);
        plannerTab.classList.remove(...inactiveClasses);
        textTab.classList.remove(...activeClasses);
        textTab.classList.add(...inactiveClasses);
        input.placeholder = t('ai.promptExample1') || 'عندي امتحان رياضيات بعد 5 أيام وتمرين كرة قدم يوم الثلاثاء...';
      } else {
        textTab.classList.add(...activeClasses);
        textTab.classList.remove(...inactiveClasses);
        plannerTab.classList.remove(...activeClasses);
        plannerTab.classList.add(...inactiveClasses);
        input.placeholder = t('ai.promptExample2') || 'فكرني أسلم التقرير يوم الخميس وأذاكر فيزياء ساعة كل يوم...';
      }
    };

    plannerTab.onclick = () => updateTabs('planner');
    textTab.onclick = () => updateTabs('textToTasks');

    // Quick suggestion chips
    panel.querySelectorAll('.ai-example-chip').forEach(chip => {
      chip.onclick = () => {
        const prompt = chip.getAttribute('data-prompt');
        if (prompt) {
          input.value = prompt;
          input.focus();
        }
      };
    });

    // Auto-expand textarea
    input.addEventListener('input', () => {
      input.style.height = 'auto';
      input.style.height = Math.min(input.scrollHeight, 120) + 'px';
    });

    // Submit on Enter (Shift+Enter for newline)
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        panel.querySelector('#ai-chat-form').dispatchEvent(new Event('submit'));
      }
    });

    // Form submit
    const form = panel.querySelector('#ai-chat-form');
    form.onsubmit = (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (text) {
        input.value = '';
        input.style.height = 'auto';
        handleSend(text);
      }
    };
  }

  function renderChatMessages() {
    const container = document.getElementById('ai-messages-container');
    if (!container) return;

    if (!state.messages.length) {
      // Welcome initial screen
      container.innerHTML = `
        <div class="flex flex-col items-center justify-center h-full text-center p-6 text-brown-600 dark:text-cream-200">
          <div class="w-14 h-14 rounded-2xl bg-primary-50 dark:bg-brown-800 text-primary dark:text-cream-50 flex items-center justify-center text-3xl mb-3 shadow-inner">
            ✨
          </div>
          <h4 class="font-display font-bold text-lg mb-1">${t('ai.title') || 'المساعد الذكي للطلاب'}</h4>
          <p class="text-xs text-brown-500 dark:text-brown-400 max-w-sm mb-4 leading-relaxed">
            ${t('ai.welcomeMsg') || 'أهلاً بك! يمكنني تنظيم خطة دراسية تناسب مواعيد مدرستك ودروسك وهواياتك، أو تحويل ملاحظاتك إلى مهام مجدولة.'}
          </p>
          <div class="space-y-2 w-full max-w-xs text-start">
            <button class="ai-quick-start-btn w-full p-2.5 rounded-xl border border-brown-200 dark:border-brown-700 bg-white dark:bg-brown-800 hover:border-primary text-xs flex items-center gap-2 transition-colors" data-prompt="${t('ai.promptExample1') || 'عندي امتحان رياضيات بعد 5 أيام وتمرين كرة قدم يوم الثلاثاء'}">
              <span>📅</span>
              <span class="truncate">${t('ai.promptExample1') || 'عندي امتحان رياضيات بعد 5 أيام...'}</span>
            </button>
            <button class="ai-quick-start-btn w-full p-2.5 rounded-xl border border-brown-200 dark:border-brown-700 bg-white dark:bg-brown-800 hover:border-primary text-xs flex items-center gap-2 transition-colors" data-prompt="${t('ai.promptExample2') || 'فكرني أسلم التقرير يوم الخميس وأذاكر فيزياء ساعة كل يوم'}">
              <span>✍️</span>
              <span class="truncate">${t('ai.promptExample2') || 'فكرني أسلم التقرير يوم الخميس...'}</span>
            </button>
          </div>
        </div>
      `;

      container.querySelectorAll('.ai-quick-start-btn').forEach(btn => {
        btn.onclick = () => {
          const prompt = btn.getAttribute('data-prompt');
          handleSend(prompt);
        };
      });
      return;
    }

    let html = '';
    for (const msg of state.messages) {
      if (msg.sender === 'user') {
        html += `
          <div class="flex justify-end">
            <div class="max-w-[85%] rounded-2xl rounded-tr-none px-4 py-2.5 bg-primary text-white text-sm shadow-sm leading-relaxed whitespace-pre-wrap">
              ${escapeHtml(msg.text)}
            </div>
          </div>
        `;
      } else if (msg.type === 'loading') {
        html += `
          <div class="flex items-start gap-2.5">
            <div class="w-7 h-7 rounded-lg bg-primary-100 dark:bg-brown-800 text-primary dark:text-cream-100 flex items-center justify-center text-xs flex-shrink-0 font-bold">
              AI
            </div>
            <div class="rounded-2xl rounded-tl-none px-4 py-3 bg-brown-100 dark:bg-brown-800 text-brown-800 dark:text-cream-100 text-xs shadow-sm flex items-center gap-2">
              <svg class="animate-spin h-4 w-4 text-primary" viewBox="0 0 24 24" fill="none">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
              </svg>
              <span>${t('ai.thinking') || 'جاري التفكير وتنسيق جدولك بذكاء...'}</span>
            </div>
          </div>
        `;
      } else if (msg.type === 'error') {
        html += `
          <div class="flex items-start gap-2.5">
            <div class="w-7 h-7 rounded-lg bg-red-100 dark:bg-red-950 text-red-600 dark:text-red-400 flex items-center justify-center text-xs flex-shrink-0 font-bold">
              !
            </div>
            <div class="max-w-[90%] rounded-2xl rounded-tl-none p-3.5 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-200 text-xs space-y-2 shadow-sm">
              <div class="flex items-center gap-2 font-bold">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <circle cx="12" cy="12" r="10"></circle>
                  <line x1="12" y1="8" x2="12" y2="12"></line>
                  <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
                <span>${escapeHtml(msg.text)}</span>
              </div>
              <button class="ai-retry-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium text-xs transition-colors shadow-sm" data-prompt="${escapeHtml(msg.failedPrompt || state.lastFailedPrompt || '')}">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"/>
                </svg>
                ${t('ai.retry') || 'إعادة المحاولة'}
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

    // Attach event listeners for preview actions
    container.querySelectorAll('.ai-confirm-btn').forEach(btn => {
      btn.onclick = () => confirmTasks(btn.dataset.msgId);
    });

    container.querySelectorAll('.ai-cancel-btn').forEach(btn => {
      btn.onclick = () => cancelPreview(btn.dataset.msgId);
    });

    container.querySelectorAll('.ai-task-del-btn').forEach(btn => {
      btn.onclick = () => deletePreviewTask(btn.dataset.msgId, btn.dataset.taskId);
    });

    container.querySelectorAll('.ai-retry-btn').forEach(btn => {
      btn.onclick = () => {
        const prompt = btn.getAttribute('data-prompt');
        if (prompt) handleSend(prompt);
      };
    });
  }

  function renderProposedTasksMessage(msg) {
    if (msg.confirmed) {
      return `
        <div class="flex items-start gap-2.5">
          <div class="w-7 h-7 rounded-lg bg-green-100 dark:bg-green-950 text-green-600 dark:text-green-400 flex items-center justify-center text-xs flex-shrink-0 font-bold">
            ✓
          </div>
          <div class="max-w-[92%] rounded-2xl rounded-tl-none p-3.5 bg-green-50 dark:bg-green-950/40 border border-green-200 dark:border-green-800 text-green-800 dark:text-green-200 text-xs shadow-sm space-y-1">
            <p class="font-bold flex items-center gap-1.5">
              <span>🎉</span>
              <span>${t('ai.tasksAdded', { n: msg.tasks.length }) || 'تمت إضافة المهام بنجاح إلى جدولك!'}</span>
            </p>
            <p class="text-[11px] opacity-80">${t('ai.tasksConfirmedNotice') || 'يمكنك مراجعة وتعديل هذه المهام الآن في صفحة المهام أو الجدول.'}</p>
          </div>
        </div>
      `;
    }

    if (msg.cancelled) {
      return `
        <div class="flex items-start gap-2.5">
          <div class="w-7 h-7 rounded-lg bg-brown-100 dark:bg-brown-800 text-brown-500 flex items-center justify-center text-xs flex-shrink-0">
            ✕
          </div>
          <div class="max-w-[92%] rounded-2xl rounded-tl-none p-3 bg-brown-100 dark:bg-brown-800 text-brown-600 dark:text-brown-400 text-xs italic">
            ${t('ai.cancelledNotice') || 'تم إلغاء المقترح.'}
          </div>
        </div>
      `;
    }

    if (!msg.tasks || !msg.tasks.length) {
      return `
        <div class="flex items-start gap-2.5">
          <div class="w-7 h-7 rounded-lg bg-brown-100 dark:bg-brown-800 text-brown-500 flex items-center justify-center text-xs flex-shrink-0">
            ℹ️
          </div>
          <div class="max-w-[92%] rounded-2xl rounded-tl-none p-3 bg-brown-50 dark:bg-brown-800 text-brown-600 dark:text-brown-400 text-xs">
            ${t('ai.allTasksDeleted') || 'تم حذف جميع المهام المقترحة.'}
          </div>
        </div>
      `;
    }

    const data = (window.storage && window.storage.getAll()) || {};
    const subjects = data.subjects || [];

    const tasksRows = msg.tasks.map(item => {
      const sub = subjects.find(s => s.id === item.subject || s.name === item.subject || s.nameAr === item.subject);
      const subName = sub ? (getLang() === 'ar' ? (sub.nameAr || sub.name) : sub.name) : (item.subject || '');
      const subColor = sub ? sub.color : 'var(--color-primary)';

      const conflictTag = item.conflict ? `
        <div class="mt-1.5 flex items-center gap-1.5 text-[11px] px-2 py-1 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200 font-medium">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="flex-shrink-0 text-amber-600 dark:text-amber-400">
            <path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0zM12 9v4m0 4h.01"/>
          </svg>
          <span>${t('ai.conflict') || 'تعارض في الوقت مع'}: <strong>${escapeHtml(item.conflictReason || '')}</strong> (${escapeHtml(item.conflictTime || '')})</span>
        </div>
      ` : '';

      return `
        <div class="p-2.5 rounded-xl border border-brown-200 dark:border-brown-750 bg-white dark:bg-brown-900 shadow-sm relative group hover:border-brown-300 transition-colors">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0 flex-1">
              <h5 class="text-xs sm:text-sm font-bold text-brown-900 dark:text-cream-100 truncate">${escapeHtml(item.title)}</h5>
              <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-1 text-[11px] text-brown-500 dark:text-brown-400">
                <span class="inline-flex items-center gap-1">
                  📅 ${formatDayDisplay(item.day)}
                </span>
                <span class="inline-flex items-center gap-1 font-mono">
                  ⏰ ${formatTimeDisplay(item.start_time)} (${item.duration_minutes} ${t('ai.durationMins') || 'دقيقة'})
                </span>
                ${subName ? `
                  <span class="px-1.5 py-0.5 rounded text-[10px] font-medium" style="background:color-mix(in srgb, ${subColor} 15%, transparent); color:${subColor}">
                    ${escapeHtml(subName)}
                  </span>
                ` : ''}
              </div>
            </div>
            <!-- Delete single task button -->
            <button class="ai-task-del-btn p-1.5 rounded-lg text-brown-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors flex-shrink-0"
                    data-msg-id="${msg.id}" data-task-id="${item.id}" title="${t('ai.delete') || 'حذف المهمة'}">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <line x1="18" y1="6" x2="6" y2="18"></line>
                <line x1="6" y1="6" x2="18" y2="18"></line>
              </svg>
            </button>
          </div>
          ${conflictTag}
        </div>
      `;
    }).join('');

    return `
      <div class="flex items-start gap-2.5">
        <div class="w-7 h-7 rounded-lg bg-primary-100 dark:bg-brown-800 text-primary dark:text-cream-100 flex items-center justify-center text-xs flex-shrink-0 font-bold">
          AI
        </div>
        <div class="max-w-[96%] w-full rounded-2xl rounded-tl-none p-3.5 bg-brown-50 dark:bg-brown-800 border border-brown-200 dark:border-brown-750 shadow-sm space-y-3">
          
          <div class="flex items-center justify-between">
            <h4 class="font-display font-bold text-xs sm:text-sm text-brown-900 dark:text-cream-50 flex items-center gap-1.5">
              <span>📋</span>
              <span>${t('ai.proposedTasks', { n: msg.tasks.length }) || `المهام المقترحة (${msg.tasks.length})`}</span>
            </h4>
            ${msg.conflictCount > 0 ? `
              <span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200 border border-amber-300">
                ⚠️ ${msg.conflictCount} ${t('ai.conflictsDetected') || 'تعارض'}
              </span>
            ` : `
              <span class="px-2 py-0.5 rounded-full text-[10px] font-medium bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">
                ✓ ${t('ai.noSchedule') || 'بدون تعارض'}
              </span>
            `}
          </div>

          <p class="text-[11px] text-brown-500 dark:text-brown-400 leading-normal">
            ${t('ai.reviewNotice') || 'راجع المهام وتأكد من ملاءمتها ومواعيدها قبل تأكيد إضافتها لجدولك:'}
          </p>

          <div class="space-y-2 max-h-64 overflow-y-auto pr-0.5">
            ${tasksRows}
          </div>

          <!-- Bottom Action Buttons: Confirm & Cancel -->
          <div class="flex items-center gap-2 pt-1 border-t border-brown-200 dark:border-brown-700">
            <button class="ai-confirm-btn flex-1 py-2 px-3 rounded-xl bg-primary hover:bg-primary-hover text-white font-display font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5"
                    data-msg-id="${msg.id}">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
                <polyline points="20 6 9 17 4 12"></polyline>
              </svg>
              <span>${t('ai.confirm') || 'تأكيد وإضافة للجدول'}</span>
            </button>
            <button class="ai-cancel-btn py-2 px-3 rounded-xl border border-brown-300 dark:border-brown-600 hover:bg-brown-100 dark:hover:bg-brown-750 text-brown-700 dark:text-cream-200 text-xs transition-colors"
                    data-msg-id="${msg.id}">
              ${t('ai.cancel') || 'إلغاء'}
            </button>
          </div>

        </div>
      </div>
    `;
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

  // ─── Floating Button DOM ────────────────────────────────────────────────────
  function createFloatingButton() {
    if (document.getElementById('ai-assistant-fab')) return;

    const fab = document.createElement('button');
    fab.id = 'ai-assistant-fab';
    fab.className = 'ai-assistant-fab fixed z-50 flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-gradient-to-r from-primary to-accent hover:from-primary-hover hover:to-accent-hover text-white shadow-xl transition-all duration-200 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2';
    
    // Positioned at opposite side of Quick-Add FAB
    fab.style.insetInlineStart = '1.25rem';
    fab.style.bottom = 'calc(4.5rem + env(safe-area-inset-bottom))';

    fab.setAttribute('aria-label', t('ai.title') || 'المساعد الذكي للطلاب');
    fab.setAttribute('title', t('ai.title') || 'المساعد الذكي (AI Assistant)');

    fab.innerHTML = `
      <span class="w-6 h-6 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 14l1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2z"/>
        </svg>
      </span>
      <span class="font-display font-bold text-xs sm:text-sm tracking-wide">
        ${t('ai.title') || 'المساعد الذكي'}
      </span>
      <span class="w-2 h-2 rounded-full bg-amber-300 animate-ping"></span>
    `;

    fab.onclick = () => togglePanel(true);
    document.body.appendChild(fab);
  }

  // ─── Toggle Panel Visibility ────────────────────────────────────────────────
  function togglePanel(open) {
    const wasOpen = state.isOpen;
    state.isOpen = open !== undefined ? open : !state.isOpen;
    const panel = ensurePanelDom();

    if (state.isOpen) {
      if (!wasOpen) state.bodyWasOverflowHidden = document.body.classList.contains('overflow-hidden');
      document.body.classList.add('overflow-hidden');
      panel.classList.remove('hidden');
      requestAnimationFrame(() => {
        panel.classList.remove('opacity-0');
        panel.classList.add('opacity-100');
      });
      renderChatMessages();
      const input = panel.querySelector('#ai-chat-input');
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

  // ─── Init ───────────────────────────────────────────────────────────────────
  function init() {
    createFloatingButton();
    ensurePanelDom();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // ─── Public API ─────────────────────────────────────────────────────────────
  window.aiAssistant = {
    init,
    open: () => togglePanel(true),
    close: () => togglePanel(false),
    toggle: () => togglePanel(),
    send: handleSend,
    getScheduleContext,
    checkTaskConflict,
    cleanAndParseAIJson,
    confirmTasks,
    deletePreviewTask,
    cancelPreview,
    state,
  };
})();
