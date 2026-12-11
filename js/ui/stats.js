// Stats Page UI
// Exports: window.statsUI

(function () {
  'use strict';

  function t(key, vars) {
    return (window.i18n && window.i18n.t(key, vars)) || key;
  }

  // Week offset: 0 = this week, -1 = last week, etc.
  let weekOffset = 0;

  // --- Date helpers ---
  function formatWeekLabel(saturday, friday) {
    const lang = (window.i18n && window.i18n.getCurrentLang()) || 'en';
    const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
    const opts = { month: 'short', day: 'numeric' };
    const year = friday.getFullYear();
    return `${saturday.toLocaleDateString(locale, opts)} – ${friday.toLocaleDateString(locale, opts)}, ${year}`;
  }

  function isoDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function getWeekBounds(offset = 0) {
    const saturday = new Date();
    saturday.setHours(12, 0, 0, 0);
    saturday.setDate(saturday.getDate() - ((saturday.getDay() + 1) % 7) + offset * 7);
    const friday = new Date(saturday);
    friday.setDate(friday.getDate() + 6);
    return { saturday, friday };
  }

  function getDayName(isoStr) {
    const lang = (window.i18n && window.i18n.getCurrentLang()) || 'en';
    const locale = lang === 'ar' ? 'ar-EG' : 'en-US';
    const d = new Date(isoStr + 'T12:00:00');
    return d.toLocaleDateString(locale, { weekday: 'long' });
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getSubjectDisplayName(subj) {
    if (!subj) return t('stats.noSubject');
    const lang = (window.i18n && window.i18n.getCurrentLang()) || 'en';
    return (window.curriculum && window.curriculum.subjectDisplayName(subj, lang)) || subj.name || t('stats.noSubject');
  }

  // --- Compute stats for the current week ---
  function computeWeekStats() {
    const { saturday, friday } = getWeekBounds(weekOffset);
    const pomLog = (window.storage && storage.get('pomodoroLog')) || [];
    const tasks   = (window.storage && storage.get('tasks')) || [];
    const subjects = (window.storage && storage.get('subjects')) || [];

    // Filter sessions in this week
    const weekSessions = pomLog.filter(s => {
      const d = new Date(s.date + 'T12:00:00');
      // Older/demo logs may omit `phase`; only explicit breaks are excluded.
      return d >= saturday && d <= friday && s.phase !== 'break';
    });

    // Hours per subject
    const hoursMap = {};
    weekSessions.forEach(s => {
      const foundSub = subjects.find(sub => sub.id === s.subjectId || sub.name === s.subject);
      const key = getSubjectDisplayName(foundSub) || s.subject || t('stats.noSubject');
      if (!hoursMap[key]) hoursMap[key] = { hours: 0, color: s.subjectColor || 'var(--color-primary)' };
      hoursMap[key].hours += (s.duration || 1500) / 3600;
    });

    const weekStats = Object.entries(hoursMap).map(([subject, v]) => ({
      subject,
      hours: v.hours,
      color: v.color,
    }));

    // Tasks
    const weekTasks = tasks.filter(t => {
      const taskDate = t.date || t.dueDate;
      if (!taskDate) return false;
      const d = new Date(taskDate + 'T12:00:00');
      return d >= saturday && d <= friday;
    });
    const doneTasks  = weekTasks.filter(t => t.done).length;
    const totalTasks = weekTasks.length;

    // Most neglected subject (match by id first, then by name for legacy logs)
    const studiedIds = new Set();
    const studiedNames = new Set();
    weekSessions.forEach(s => {
      if (s.subjectId) studiedIds.add(s.subjectId);
      if (s.subject) studiedNames.add(s.subject);
    });
    const neglected = subjects.find(s => !studiedIds.has(s.id) && !studiedNames.has(s.name));

    // Streak heatmap (7 days starting Saturday)
    const streakData = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(saturday);
      d.setDate(saturday.getDate() + i);
      const key = isoDate(d);
      const active = weekSessions.some(s => s.date === key);
      streakData.push({ date: key, active });
    }

    // Best day
    const dayHours = {};
    weekSessions.forEach(s => {
      dayHours[s.date] = (dayHours[s.date] || 0) + (s.duration || 1500) / 3600;
    });
    let bestDay = null;
    let bestHours = 0;
    Object.entries(dayHours).forEach(([date, h]) => {
      if (h > bestHours) { bestHours = h; bestDay = date; }
    });

    // Sessions grouped by day
    const sessionsByDay = {};
    weekSessions.forEach(s => {
      if (!sessionsByDay[s.date]) sessionsByDay[s.date] = [];
      sessionsByDay[s.date].push(s);
    });

    return {
      weekStats, doneTasks, totalTasks,
      neglected, streakData, bestDay, bestHours,
      sessionsByDay, totalSessions: weekSessions.length,
      subjects,
    };
  }

  function renderSessionsByDay(sessionsByDay, subjects) {
    const days = Object.keys(sessionsByDay).sort();
    if (days.length === 0) {
      return `<p class="text-sm text-gray-400 dark:text-gray-500 italic">${t('stats.noPomodoroWeek')}</p>`;
    }
    return days.map(day => {
      const sessions = sessionsByDay[day];
      const sesHtml = sessions.map(s => {
        const foundSub = (subjects || []).find(sub => sub.id === s.subjectId || sub.name === s.subject);
        const subjName = getSubjectDisplayName(foundSub) || s.subject || t('stats.noSubject');
        return `
        <div class="flex items-center gap-2 py-1">
          <span class="w-2.5 h-2.5 rounded-full" style="background:${escHtml(s.subjectColor || 'var(--color-primary)')}"></span>
          <span class="text-sm text-gray-700 dark:text-gray-200 flex-1">${escHtml(subjName)}</span>
          <span class="text-xs text-gray-400 dark:text-gray-500">${escHtml(window.components && window.components.formatTime ? window.components.formatTime(s.time) : (s.time || ''))}</span>
          <span class="text-xs text-gray-500 dark:text-gray-400">${Math.round((s.duration || 1500) / 60)} ${t('lbl_minutes')}</span>
        </div>
      `;}).join('');
      return `
        <div class="mb-3">
          <p class="text-xs font-semibold text-primary uppercase tracking-wide mb-1">${getDayName(day)}, ${day}</p>
          ${sesHtml}
        </div>
      `;
    }).join('');
  }

  function render() {
    const container = document.getElementById('main-content');
    if (!container) return;

    const { saturday, friday } = getWeekBounds(weekOffset);
    const weekLabel = formatWeekLabel(saturday, friday);
    const stats = computeWeekStats();

    const neglectedHtml = stats.neglected
      ? `<div class="card border-l-4 border-amber-400 bg-amber-50 dark:bg-amber-900/20">
           <p class="text-sm font-semibold text-amber-800 dark:text-amber-300">⚠️ ${t('stats.neglectedTitle')}</p>
           <p class="text-sm text-amber-800 dark:text-amber-400 mt-1">${t('stats.neglectedMsg', { subject: escHtml(getSubjectDisplayName(stats.neglected)) })}</p>
           <p class="text-xs text-amber-800 dark:text-amber-500 mt-1">${t('stats.neglectedTip')}</p>
         </div>`
      : `<div class="card border-l-4 border-orange-400 bg-orange-50 dark:bg-orange-900/20">
          <p class="text-sm font-semibold text-orange-800 dark:text-orange-200">✅ ${t('stats.greatBalance')}</p>
          <p class="text-sm text-orange-700 dark:text-orange-300 mt-1">${t('stats.allStudied')}</p>
          </div>`;

    const bestDayHtml = stats.bestDay
      ? `<div class="card flex items-center gap-3">
           <span class="text-2xl">🏆</span>
           <div>
             <p class="text-sm font-semibold text-gray-700 dark:text-gray-200">${t('stats.bestDay')}</p>
             <p class="text-sm text-gray-500 dark:text-gray-400">${t('stats.bestDayMsg', { day: escHtml(getDayName(stats.bestDay)), hours: stats.bestHours.toFixed(1) })}</p>
           </div>
         </div>`
      : '';

    container.innerHTML = `
      <div class="max-w-2xl mx-auto px-4 py-6 space-y-5">
        <!-- Header -->
        <div class="flex items-center gap-3 mb-2">
          <span class="text-3xl">📊</span>
          <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100">${t('stats.weeklyTitle')}</h1>
        </div>

        <!-- Week Selector -->
        <div class="card flex items-center justify-between">
          <button id="stats-prev-week" aria-label="${t('stats.prevWeek')}"
            class="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400">
            ◀
          </button>
          <span class="text-sm font-semibold text-gray-700 dark:text-gray-200" id="stats-week-label">${escHtml(weekLabel)}</span>
          <button id="stats-next-week" aria-label="${t('stats.nextWeek')}"
            class="p-2 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 ${weekOffset >= 0 ? 'opacity-40 cursor-not-allowed' : ''}">
            ▶
          </button>
        </div>

        <!-- Summary Cards -->
        <div class="grid grid-cols-2 gap-4">
          <div class="card text-center">
            <p class="text-3xl font-bold text-indigo-600 dark:text-indigo-400">${stats.totalSessions}</p>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${t('stats.pomodoros')}</p>
          </div>
          <div class="card text-center">
            <p class="text-3xl font-bold text-orange-700 dark:text-orange-300">${stats.doneTasks}/${stats.totalTasks}</p>
            <p class="text-xs text-gray-500 dark:text-gray-400 mt-1">${t('stats.tasksDone')}</p>
          </div>
        </div>

        <!-- Hours per Subject Chart -->
        <div class="card">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200 mb-3">📚 ${t('stats.hoursPerSubject')}</h2>
          ${stats.weekStats.length > 0
            ? `<div style="position:relative;height:200px"><canvas id="stats-hours-chart"></canvas></div>`
            : `<p class="text-sm text-gray-400 dark:text-gray-500 italic text-center py-6">${t('stats.noSessionsWeek')}</p>`
          }
        </div>

        <!-- Task Completion Chart -->
        <div class="card">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200 mb-3">✅ ${t('stats.taskCompletion')}</h2>
          ${stats.totalTasks > 0
            ? `<div class="flex items-center gap-6">
                 <div style="width:160px;height:160px"><canvas id="stats-tasks-chart"></canvas></div>
                 <p class="text-sm text-gray-600 dark:text-gray-300">
                   ${t('stats.tasksCompletedWeek', { done: stats.doneTasks, total: stats.totalTasks })}
                 </p>
               </div>`
            : `<p class="text-sm text-gray-400 dark:text-gray-500 italic text-center py-6">${t('stats.noTasksWeek')}</p>`
          }
        </div>

        <!-- Activity Heatmap -->
        <div class="card">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200 mb-3">🔥 ${t('stats.heatmap')}</h2>
          <div id="stats-streak-chart" class="flex justify-center py-2"></div>
        </div>

        <!-- Most Neglected -->
        ${neglectedHtml}

        <!-- Best Day -->
        ${bestDayHtml}

        <!-- Pomodoro Sessions by Day -->
        <div class="card">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200 mb-3">⏱️ ${t('pomodoro.title')}</h2>
          <div id="stats-sessions-list">
            ${renderSessionsByDay(stats.sessionsByDay, stats.subjects)}
          </div>
        </div>
      </div>
    `;

    // Bind week navigation
    document.getElementById('stats-prev-week').addEventListener('click', () => {
      weekOffset--;
      render();
    });
    document.getElementById('stats-next-week').addEventListener('click', () => {
      if (weekOffset >= 0) return;
      weekOffset++;
      render();
    });

    // Render charts after DOM insertion
    if (stats.weekStats.length > 0 && window.charts) {
      charts.destroyAll();
      charts.renderHoursChart('stats-hours-chart', stats.weekStats);
    }
    if (stats.totalTasks > 0 && window.charts) {
      charts.renderTasksChart('stats-tasks-chart', stats.doneTasks, stats.totalTasks);
    }
    if (window.charts) {
      charts.renderStreakChart('stats-streak-chart', stats.streakData);
    }
  }

  window.statsUI = { render };
})();
