/**
 * StudyFlow – Tasks UI
 * Exports window.tasksUI
 */
(function () {
  'use strict';

  /* ─── state ──────────────────────────────────────────── */
  let filter = { day: 'all', subject: '', status: 'all', priority: '' };
  let editingTaskId = null;
  let editingOccurrenceDate = null;

  /* ─── helpers ────────────────────────────────────────── */
  function t(key, vars) {
    return window.i18n ? window.i18n.t(key, vars) : key;
  }
  function getData() {
    return window.storage ? window.storage.getAll() : {};
  }
  function saveData(data) {
    window.storage && window.storage.saveAll(data);
  }
  function uid() { return `task_${Date.now()}_${Math.random().toString(36).slice(2,7)}`; }

  function todayStr() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }
  function shiftStr(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function tomorrowStr() { return shiftStr(1); }
  function weekEndStr() { return shiftStr(7); }

  function groupLabel(dateStr) {
    if (dateStr === todayStr())    return t('today')    || 'Today';
    if (dateStr === tomorrowStr()) return t('tomorrow') || 'Tomorrow';
    if (dateStr <= weekEndStr())   return t('thisWeek') || 'This Week';
    return t('later') || 'Later';
  }

  function getPriorityConfig() {
    return {
      high:   { label: t('high')   || 'High',   color: 'bg-red-100   text-red-700   dark:bg-red-900   dark:text-red-300',   dot: 'bg-red-500'   },
      medium: { label: t('medium') || 'Medium', color: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-300', dot: 'bg-amber-500' },
      low:    { label: t('low')    || 'Low',    color: 'bg-orange-100 text-orange-800 dark:bg-orange-900 dark:text-orange-200', dot: 'bg-orange-500' },
    };
  }

  function priorityBadge(priority) {
    const config = getPriorityConfig();
    const cfg = config[priority] || config.low;
    return `<span class="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${cfg.color}">
      <span class="w-1.5 h-1.5 rounded-full ${cfg.dot}"></span>${cfg.label}
    </span>`;
  }

  function subjectPill(subjectId, subjects) {
    const s = (subjects || []).find(s => s.id === subjectId || s.name === subjectId);
    if (!s) return '';
    const lang = (window.i18n && i18n.currentLang) || 'en';
    const name = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
    return `<span class="text-xs px-2 py-0.5 rounded-full font-medium"
            style="background:color-mix(in srgb, ${s.color} 14%, transparent);color:color-mix(in srgb, ${s.color} 58%, #000)">${name}</span>`;
  }

  function taskRule(task) {
    return window.recurrence
      ? window.recurrence.normalizeRecurrence(task)
      : { freq: task.recurrence === 'none' ? 'none' : 'none' };
  }

  function isRecurringTask(task) {
    return taskRule(task).freq !== 'none';
  }

  function taskRecurrenceLabel(task) {
    const rule = taskRule(task);
    const unitKeys = {
      daily: 'repeat.everyNDays',
      weekly: 'repeat.everyNWeeks',
      monthly: 'repeat.everyNMonths',
      yearly: 'repeat.everyNYears',
    };
    let label = rule.interval > 1
      ? t(unitKeys[rule.freq], { n: rule.interval })
      : t('repeat.' + rule.freq);
    if (rule.freq === 'weekly' && rule.byDay.length) {
      label += ` · ${rule.byDay.map(day => t('day_' + day)).join(', ')}`;
    }
    if (rule.end.type === 'until' && rule.end.until) label += ` · ${rule.end.until}`;
    if (rule.end.type === 'count') label += ` · ${t('repeat.countTimes', { n: rule.end.count })}`;
    return label;
  }

  function addDays(dateStr, days) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d + days);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  }

  function occurrenceInRange(task, from, to) {
    if (!isRecurringTask(task)) return task.date;
    const rule = taskRule(task);
    let cursor = rule.startDate || task.date || from;
    if (cursor < from) cursor = from;
    for (let i = 0; i < 1000 && cursor <= to; i++) {
      if (window.recurrence.occursOn(task, cursor)) return cursor;
      cursor = addDays(cursor, 1);
    }
    return null;
  }

  function isTaskDone(task, date) {
    if (isRecurringTask(task)) {
      const map = task.completedDates || {};
      return Boolean(map[date]);
    }
    return Boolean(task.done);
  }

  /* ─── Filter tasks ───────────────────────────────────── */
  function applyFilter(tasks) {
    const today = todayStr();
    const weekEnd = weekEndStr();
    return tasks.filter(task => {
      const taskSubj = task.subjectId || task.subject;
      let occDate;
      if (filter.day === 'today') occDate = occurrenceInRange(task, today, today);
      else if (filter.day === 'week') occDate = occurrenceInRange(task, today, weekEnd);
      else occDate = isRecurringTask(task) ? (taskRule(task).startDate || task.date) : task.date;
      if (!occDate) return false;
      task.__occDate = occDate;
      if (filter.subject && taskSubj !== filter.subject)      return false;
      if (filter.status === 'pending' && isTaskDone(task, occDate)) return false;
      if (filter.status === 'done'    && !isTaskDone(task, occDate)) return false;
      if (filter.priority && task.priority !== filter.priority) return false;
      return true;
    });
  }

  /* ─── Group tasks ────────────────────────────────────── */
  function groupTasks(tasks) {
    const sorted = [...tasks].sort((a, b) => {
      const dateCmp = (a.__occDate || a.date || '').localeCompare(b.__occDate || b.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (a.time || '').localeCompare(b.time || '');
    });
    const groups = {};
    sorted.forEach(task => {
      const label = groupLabel(task.__occDate || task.date || '');
      if (!groups[label]) groups[label] = [];
      groups[label].push(task);
    });
    return groups;
  }

  /* ─── Render filter bar ──────────────────────────────── */
  function renderFilterBar(subjects) {
    const lang = (window.i18n && i18n.currentLang) || 'en';
    const subjectOptions = subjects.map(s => {
      const name = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
      return `<option value="${s.id}" ${filter.subject === s.id ? 'selected' : ''}>${name}</option>`;
    }).join('');

    const dayBtns = [
      { key: 'today', label: t('today') || 'Today' },
      { key: 'week',  label: t('thisWeek') || 'This Week' },
      { key: 'all',   label: t('all') || 'All' },
    ].map(b => `
      <button class="px-3 py-1.5 rounded-lg text-sm font-medium transition-all
                     ${filter.day === b.key
                       ? 'bg-indigo-600 text-white shadow'
                       : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}"
              onclick="tasksUI._setFilter('day','${b.key}')">${b.label}</button>
    `).join('');

    const priorityBtns = [
      { key: '',       label: t('anyPriority') || 'Any' },
      { key: 'high',   label: t('high')   || 'High' },
      { key: 'medium', label: t('medium') || 'Medium' },
      { key: 'low',    label: t('low')    || 'Low' },
    ].map(b => `
      <button class="px-3 py-1.5 rounded-lg text-sm font-medium transition-all
                     ${filter.priority === b.key
                       ? 'bg-indigo-600 text-white shadow'
                       : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'}"
              onclick="tasksUI._setFilter('priority','${b.key}')">${b.label}</button>
    `).join('');

    return `
      <div class="filter-bar flex flex-wrap gap-3 items-center mb-6 p-4 bg-gray-50 dark:bg-gray-800/50 rounded-2xl">
        <div class="flex gap-1">${dayBtns}</div>
        <select class="border rounded-lg px-3 py-1.5 text-sm dark:bg-gray-800 dark:border-gray-600"
                aria-label="${t('tasks_filter_subject')}"
                onchange="tasksUI._setFilter('subject', this.value)">
          <option value="" ${!filter.subject ? 'selected' : ''}>${t('allSubjects') || 'All Subjects'}</option>
          ${subjectOptions}
        </select>
        <select class="border rounded-lg px-3 py-1.5 text-sm dark:bg-gray-800 dark:border-gray-600"
                aria-label="${t('tasks_filter_status')}"
                onchange="tasksUI._setFilter('status', this.value)">
          <option value="all"     ${filter.status==='all'     ? 'selected':''}>${t('tasks_filter_all') || 'All'}</option>
          <option value="pending" ${filter.status==='pending' ? 'selected':''}>${t('tasks_filter_pending') || 'Pending'}</option>
          <option value="done"    ${filter.status==='done'    ? 'selected':''}>${t('tasks_filter_done') || 'Done'}</option>
        </select>
        <div class="flex gap-1">${priorityBtns}</div>
      </div>`;
  }

  /* ─── Render single task row ─────────────────────────── */
  function renderTaskRow(task, subjects) {
    const occDate   = task.__occDate || task.date;
    const done      = isTaskDone(task, occDate);
    const badge     = priorityBadge(task.priority || 'low');
    const pill      = subjectPill(task.subjectId || task.subject, subjects);
    const timeLabel = task.time ? `<span class="text-xs text-gray-400 dark:text-gray-500">🕐 ${window.components.formatTime(task.time)}</span>` : '';
    const repeatLabel = isRecurringTask(task) ? `<span class="text-xs text-gray-400 dark:text-gray-500" title="${t('recurrence')}">🔁 ${taskRecurrenceLabel(task)}</span>` : '';

    return `
      <div class="task-row flex items-center gap-3 p-3 rounded-xl border border-transparent
                  hover:border-gray-200 dark:hover:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-800/50
                  transition-all group"
           id="task-${task.id}">
        <input type="checkbox" ${done ? 'checked' : ''} aria-label="${done ? t('tasks_mark_undone') : t('tasks_mark_done')}"
               class="w-5 h-5 rounded accent-indigo-600 cursor-pointer flex-shrink-0"
               onchange="tasksUI._toggleDone('${task.id}', this.checked, '${occDate}')">
        <div class="flex-1 min-w-0 cursor-pointer" onclick="tasksUI._openEditModal('${task.id}', '${occDate}')">
          <div class="flex flex-wrap items-center gap-2">
             <span class="font-medium text-sm ${done ? 'line-through text-gray-400' : 'text-gray-900 dark:text-gray-100'}">
               ${window.components && window.components.escapeHtml ? window.components.escapeHtml(task.title) : task.title}
             </span>
             ${badge}
             ${pill}
             ${timeLabel}
             ${repeatLabel}
           </div>
           ${task.notes ? `<div class="text-xs text-gray-400 dark:text-gray-500 truncate mt-0.5">${window.components && window.components.escapeHtml ? window.components.escapeHtml(task.notes) : task.notes}</div>` : ''}
        </div>
      </div>`;
  }

  /* ─── Render task groups ─────────────────────────────── */
  function renderTaskGroups(tasks, subjects) {
    const groups = groupTasks(tasks);
    const keys   = ['Today', 'Tomorrow', 'This Week', 'Later'];

    let html = '';
    const orderedKeys = [...new Set([...keys, ...Object.keys(groups)])];
    orderedKeys.forEach(gk => {
      if (!groups[gk] || groups[gk].length === 0) return;
      html += `
        <div class="task-group mb-6">
          <h3 class="text-sm font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wide mb-3">
            ${gk} <span class="normal-case font-normal">(${groups[gk].length})</span>
          </h3>
          <div class="space-y-1">
            ${groups[gk].map(t => renderTaskRow(t, subjects)).join('')}
          </div>
        </div>`;
    });
    return html || '';
  }

  /* ─── Empty state ────────────────────────────────────── */
  function renderEmptyState() {
    return `
      <div class="flex flex-col items-center justify-center py-20 text-center">
        <div class="text-7xl mb-4">✅</div>
        <h3 class="text-xl font-semibold text-gray-700 dark:text-gray-300 mb-2">
          ${t('noTasksTitle') || 'All caught up!'}
        </h3>
        <p class="text-gray-500 dark:text-gray-500 mb-6 max-w-xs">
          ${t('noTasksMsg') || "You have no tasks here. Add a new task to get started."}
        </p>
        <button class="btn-primary" onclick="tasksUI._openAddModal()">
          + ${t('addTask') || 'Add Task'}
        </button>
      </div>`;
  }

  /* ─── Task Modal ─────────────────────────────────────── */
  function renderTaskModal(subjects) {
    const lang = (window.i18n && i18n.currentLang) || 'en';
    const subjectOptions = subjects.map(s => {
      const name = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
      return `<option value="${s.id}">${name}</option>`;
    }).join('');
    const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

    return `
      <div id="task-modal" role="dialog" aria-modal="true" aria-labelledby="task-modal-title" class="fixed inset-0 bg-black/50 z-[900] hidden items-center justify-center p-4">
        <div class="bg-white dark:bg-gray-900 rounded-2xl shadow-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
          <div class="flex justify-between items-center mb-5">
            <h4 class="font-bold text-lg" id="task-modal-title">${t('addTask') || 'Add Task'}</h4>
            <button class="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 text-2xl leading-none"
                    aria-label="${t('common.close') || 'Close'}" onclick="tasksUI._closeModal()">&times;</button>
          </div>
          <input type="hidden" id="task-modal-id">
          <div class="space-y-4">
            <!-- Title -->
            <div>
              <label for="task-modal-title-input" class="block text-sm font-medium mb-1">${t('title') || 'Title'} <span class="text-red-500">*</span></label>
              <input type="text" id="task-modal-title-input"
                     placeholder="${t('taskTitlePlaceholder') || 'e.g. Finish math homework'}"
                     aria-describedby="task-modal-error"
                     class="w-full border rounded-xl px-3 py-2.5 dark:bg-gray-800 dark:border-gray-600 focus:ring-2 focus:ring-indigo-500 outline-none">
              <p id="task-modal-error" class="hidden mt-1 text-xs text-red-600 dark:text-red-400" role="alert"></p>
            </div>
            <!-- Subject -->
            <div>
              <label for="task-modal-subject" class="block text-sm font-medium mb-1">${t('subject') || 'Subject'}</label>
              <select id="task-modal-subject" class="w-full border rounded-xl px-3 py-2.5 dark:bg-gray-800 dark:border-gray-600">
                <option value="">${t('noSubject') || '— No subject —'}</option>
                ${subjectOptions}
              </select>
            </div>
            <!-- Date + Time -->
            <div class="grid grid-cols-2 gap-3">
              <div>
                <label for="task-modal-date" class="block text-sm font-medium mb-1">${t('date') || 'Date'}</label>
                <input type="date" id="task-modal-date" onchange="tasksUI._updateRecurrenceFields()"
                       class="w-full border rounded-xl px-3 py-2.5 dark:bg-gray-800 dark:border-gray-600">
              </div>
              <div>
                <label class="block text-sm font-medium mb-1">${t('time') || 'Time'}</label>
                ${window.components.timePicker('task-modal-time', '', { optional: true, label: t('time') || 'Time' })}
              </div>
            </div>
            <!-- Repeat -->
            <div>
              <label for="task-modal-recurrence" class="block text-sm font-medium mb-1">${t('recurrence')}</label>
              <select id="task-modal-recurrence" onchange="tasksUI._updateRecurrenceFields()" class="w-full border rounded-xl px-3 py-2.5 dark:bg-gray-800 dark:border-gray-600">
                ${['none', 'daily', 'weekly', 'monthly', 'yearly', 'custom'].map(v => `<option value="${v}">${t('repeat.' + v)}</option>`).join('')}
              </select>
              <div id="task-modal-custom-recurrence" class="hidden mt-3 space-y-3 rounded-xl border border-gray-200 dark:border-gray-700 p-3">
                <div class="grid grid-cols-2 gap-3">
                  <label class="text-sm">
                    <span class="block mb-1">${t('repeat.frequency')}</span>
                    <select id="task-modal-custom-frequency" onchange="tasksUI._updateRecurrenceFields()" class="w-full border rounded-lg px-2 py-2 dark:bg-gray-800 dark:border-gray-600">
                      ${['daily', 'weekly', 'monthly', 'yearly'].map(v => `<option value="${v}">${t('repeat.' + v)}</option>`).join('')}
                    </select>
                  </label>
                  <label class="text-sm">
                    <span class="block mb-1">${t('repeat.interval')}</span>
                    <span class="flex items-center gap-2">
                      <input type="number" id="task-modal-interval" min="1" value="1" class="w-20 border rounded-lg px-2 py-2 dark:bg-gray-800 dark:border-gray-600">
                      <span id="task-modal-interval-unit" class="text-gray-500 dark:text-gray-400">${t('repeat.unitWeeks')}</span>
                    </span>
                  </label>
                </div>
                <fieldset id="task-modal-weekdays" class="hidden">
                  <legend class="text-sm font-medium mb-2">${t('repeat.weekdays')}</legend>
                  <div class="flex flex-wrap gap-2">
                    ${weekdays.map(day => `
                      <label class="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg border border-gray-200 dark:border-gray-700 text-xs cursor-pointer">
                        <input type="checkbox" data-task-repeat-day value="${day}" class="accent-indigo-600">
                        <span>${t('day_' + day)}</span>
                      </label>`).join('')}
                  </div>
                </fieldset>
                <div>
                  <label for="task-modal-end-type" class="block text-sm font-medium mb-1">${t('repeat.end')}</label>
                  <select id="task-modal-end-type" onchange="tasksUI._updateRecurrenceFields()" class="w-full border rounded-lg px-2 py-2 dark:bg-gray-800 dark:border-gray-600">
                    <option value="never">${t('repeat.forever')}</option>
                    <option value="until">${t('repeat.until')}</option>
                    <option value="count">${t('repeat.count')}</option>
                  </select>
                  <input type="date" id="task-modal-end-until" aria-label="${t('repeat.until')}" class="hidden mt-2 w-full border rounded-lg px-2 py-2 dark:bg-gray-800 dark:border-gray-600">
                  <input type="number" id="task-modal-end-count" min="1" value="10" aria-label="${t('repeat.countTimes', { n: 10 })}" class="hidden mt-2 w-24 border rounded-lg px-2 py-2 dark:bg-gray-800 dark:border-gray-600">
                </div>
              </div>
            </div>
            <!-- Priority -->
            <div>
              <label class="block text-sm font-medium mb-2">${t('priority') || 'Priority'}</label>
              <div class="flex gap-2" id="task-modal-priority-btns">
                ${['low','medium','high'].map(p => {
                  const dotColor = { low: 'bg-emerald-500', medium: 'bg-amber-500', high: 'bg-red-500' }[p];
                  const label = { low: (t('low') || 'Low'), medium: (t('medium') || 'Medium'), high: (t('high') || 'High') }[p];
                  return `
                  <button class="flex-1 py-2 rounded-xl border-2 font-medium text-sm transition-all flex items-center justify-center gap-1.5
                                 priority-btn" data-priority="${p}"
                          onclick="tasksUI._selectPriority('${p}')">
                    <span class="w-2.5 h-2.5 rounded-full ${dotColor} inline-block flex-shrink-0"></span>
                    <span>${label}</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
            <!-- Notes -->
            <div>
              <label for="task-modal-notes" class="block text-sm font-medium mb-1">${t('notes') || 'Notes'}</label>
              <textarea id="task-modal-notes" rows="3"
                        placeholder="${t('notesPlaceholder') || 'Optional notes...'}"
                        class="w-full border rounded-xl px-3 py-2.5 dark:bg-gray-800 dark:border-gray-600 resize-none"></textarea>
            </div>
          </div>
          <div class="flex gap-3 mt-6">
            <button class="flex-1 btn-primary" onclick="tasksUI._saveTask()">${t('save') || 'Save'}</button>
            <button id="task-modal-delete-btn"
                    class="hidden px-4 border border-red-300 text-red-500 rounded-xl hover:bg-red-50 dark:hover:bg-red-950 text-sm"
                    onclick="tasksUI._deleteTask()">${t('delete') || 'Delete'}</button>
            <button class="flex-1 border rounded-xl py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
                    onclick="tasksUI._closeModal()">${t('cancel') || 'Cancel'}</button>
          </div>
        </div>
      </div>`;
  }

  /* ─── Main render ────────────────────────────────────── */
  function render() {
    const app = document.getElementById('main-content') || document.getElementById('app');
    if (!app) return;
    const data     = getData();
    const subjects = data.subjects || [];
    const tasks    = applyFilter(data.tasks || []);

    const todayTasks    = (data.tasks || []).filter(t => t.date === todayStr());
    const doneTodayCount = todayTasks.filter(t => t.done).length;
    const pendingToday  = todayTasks.filter(t => !t.done).length;

    app.innerHTML = `
      <div class="tasks-page max-w-3xl mx-auto px-4 py-6">
        <!-- Header -->
        <div class="flex items-center justify-between mb-6">
          <div>
            <h1 class="text-2xl font-bold text-gray-900 dark:text-gray-100">
              ✅ ${t('tasks') || 'Tasks'}
            </h1>
            ${todayTasks.length > 0 ? `
              <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
                ${pendingToday} ${t('pending') || 'pending'} · ${doneTodayCount} ${t('done') || 'done'} ${t('today') || 'today'}
              </p>` : ''}
          </div>
          <div class="flex items-center gap-2">
            <button class="px-3.5 py-2 rounded-xl bg-gradient-to-r from-primary to-accent hover:from-primary-hover hover:to-accent-hover text-white text-xs sm:text-sm font-bold shadow-sm flex items-center gap-1.5 transition-all"
                    onclick="if(window.state) window.state.navigate('ai'); else if(window.aiAssistant) window.aiAssistant.open();">
              <span>✨</span> ${t('ai.title') || 'المساعد الذكي'}
            </button>
            <button class="btn-primary flex items-center gap-2"
                    onclick="tasksUI._openAddModal()">
              <span class="text-lg">+</span> ${t('addTask') || 'Add Task'}
            </button>
          </div>
        </div>

        <!-- Bulk actions -->
        <div class="flex flex-wrap gap-2 mb-4">
          <button class="text-sm px-3 py-1.5 rounded-lg border border-indigo-200 text-indigo-600
                         dark:border-indigo-800 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950 transition-colors"
                  onclick="tasksUI._markAllTodayDone()">
            ✅ ${t('markTodayDone') || "Mark today's tasks done"}
          </button>
          <button class="text-sm px-3 py-1.5 rounded-lg border border-gray-200 text-gray-600
                         dark:border-gray-700 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
                  onclick="tasksUI._clearCompleted()">
            🗑️ ${t('clearCompleted') || 'Clear completed'}
          </button>
        </div>

        <!-- Filter bar -->
        ${renderFilterBar(subjects)}

        <!-- Task list -->
        <div id="task-list">
          ${tasks.length > 0
            ? renderTaskGroups(tasks, subjects)
            : renderEmptyState()}
        </div>
      </div>

      ${renderTaskModal(subjects)}`;

    _applyPriorityStyles();
  }

  /* ─── Priority button styling ────────────────────────── */
  let selectedPriority = 'medium';

  function _selectPriority(p) {
    selectedPriority = p;
    _applyPriorityStyles();
  }

  function _applyPriorityStyles() {
    document.querySelectorAll('.priority-btn').forEach(btn => {
      const p = btn.dataset.priority;
      const isSelected = p === selectedPriority;
      btn.className = btn.className.replace(/ border-(indigo|gray)-[0-9]+| bg-[a-z]+-[0-9]+| text-[a-z]+-[0-9]+/g, '');
      if (isSelected) {
        const colorMap = { low: 'border-orange-500 bg-orange-50 text-orange-800 dark:bg-orange-950 dark:text-orange-200',
                           medium: 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
                           high:   'border-red-500   bg-red-50   text-red-700   dark:bg-red-950   dark:text-red-300' };
        btn.classList.add(...colorMap[p].split(/\s+/).filter(Boolean));
      } else {
        btn.classList.add('border-gray-200', 'dark:border-gray-700', 'text-gray-600', 'dark:text-gray-400');
      }
    });
  }

  /* ─── Modal open/close ───────────────────────────────── */
  function _openAddModal() {
    editingTaskId = null;
    editingOccurrenceDate = null;
    selectedPriority = 'medium';
    const modal = document.getElementById('task-modal');
    if (!modal) return;
    document.getElementById('task-modal-title').textContent = t('addTask') || 'Add Task';
    document.getElementById('task-modal-id').value           = '';
    document.getElementById('task-modal-title-input').value  = '';
    document.getElementById('task-modal-subject').value      = '';
    document.getElementById('task-modal-date').value         = todayStr();
    window.components.setTimePicker('task-modal-time', '');
    document.getElementById('task-modal-notes').value        = '';
    document.getElementById('task-modal-recurrence').value   = 'none';
    document.getElementById('task-modal-custom-frequency').value = 'weekly';
    document.getElementById('task-modal-interval').value = '1';
    document.getElementById('task-modal-end-type').value = 'never';
    document.getElementById('task-modal-end-until').value = '';
    document.getElementById('task-modal-end-count').value = '10';
    document.querySelectorAll('#task-modal-weekdays [data-task-repeat-day]').forEach(input => { input.checked = false; });
    _updateRecurrenceFields();
    document.getElementById('task-modal-delete-btn').classList.add('hidden');
    document.getElementById('task-modal-error')?.classList.add('hidden');
    document.getElementById('task-modal-title-input').classList.remove('border-red-500');
    _applyPriorityStyles();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
    document.getElementById('task-modal-title-input').focus();
  }

  function _openEditModal(id, date) {
    const data = getData();
    const task = (data.tasks || []).find(t => t.id === id);
    if (!task) return;
    editingTaskId    = id;
    editingOccurrenceDate = date || null;
    selectedPriority = task.priority || 'medium';
    const modal      = document.getElementById('task-modal');
    if (!modal) return;
    document.getElementById('task-modal-title').textContent          = t('editTask') || 'Edit Task';
    document.getElementById('task-modal-id').value                   = task.id;
    document.getElementById('task-modal-title-input').value          = task.title;
    document.getElementById('task-modal-subject').value              = task.subjectId || task.subject || '';
    document.getElementById('task-modal-date').value                 = task.date || '';
    window.components.setTimePicker('task-modal-time', task.time || '');
    document.getElementById('task-modal-notes').value                = task.notes || '';
    const taskRule = window.recurrence ? window.recurrence.normalizeRecurrence(task) : null;
    const customRule = taskRule && (taskRule.interval > 1 || taskRule.end.type !== 'never' ||
      taskRule.byDay.length > 1 || taskRule.monthDay || taskRule.nth);
    document.getElementById('task-modal-recurrence').value = customRule ? 'custom' : (taskRule ? taskRule.freq : 'none');
    document.getElementById('task-modal-custom-frequency').value = taskRule && taskRule.freq !== 'none' ? taskRule.freq : 'weekly';
    document.getElementById('task-modal-interval').value = taskRule ? taskRule.interval : 1;
    document.getElementById('task-modal-end-type').value = taskRule ? taskRule.end.type : 'never';
    document.getElementById('task-modal-end-until').value = taskRule && taskRule.end.until ? taskRule.end.until : '';
    document.getElementById('task-modal-end-count').value = taskRule && taskRule.end.count ? taskRule.end.count : 10;
    document.querySelectorAll('#task-modal-weekdays [data-task-repeat-day]').forEach(input => {
      input.checked = Boolean(taskRule && taskRule.byDay.includes(input.value));
    });
    _updateRecurrenceFields();
    document.getElementById('task-modal-delete-btn').classList.remove('hidden');
    document.getElementById('task-modal-error')?.classList.add('hidden');
    document.getElementById('task-modal-title-input').classList.remove('border-red-500');
    _applyPriorityStyles();
    modal.classList.remove('hidden');
    modal.classList.add('flex');
  }

  function _closeModal() {
    const modal = document.getElementById('task-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.classList.remove('flex');
    editingTaskId = null;
    editingOccurrenceDate = null;
  }

  /* ─── Save task ──────────────────────────────────────── */
  function _saveTask() {
    const title   = document.getElementById('task-modal-title-input').value.trim();
    const subject = document.getElementById('task-modal-subject').value;
    const date    = document.getElementById('task-modal-date').value;
    const time    = document.getElementById('task-modal-time').value;
    const notes   = document.getElementById('task-modal-notes').value.trim();
    const priority = selectedPriority;
    const repeatSelection = document.getElementById('task-modal-recurrence').value;
    const data    = getData();
    const existing = editingTaskId ? (data.tasks || []).find(t => t.id === editingTaskId) : null;
    const oldRule = existing && window.recurrence ? window.recurrence.normalizeRecurrence(existing) : null;
    const repeat = repeatSelection === 'custom'
      ? document.getElementById('task-modal-custom-frequency').value
      : repeatSelection;
    const endType = repeatSelection === 'custom' ? document.getElementById('task-modal-end-type').value : 'never';
    const startDate = date || todayStr();
    const end = { type: endType };
    if (endType === 'until') end.until = document.getElementById('task-modal-end-until').value || startDate;
    if (endType === 'count') end.count = Math.max(1, parseInt(document.getElementById('task-modal-end-count').value, 10) || 1);
    let byDay = [];
    if (repeat === 'weekly') {
      byDay = repeatSelection === 'custom'
        ? Array.from(document.querySelectorAll('#task-modal-weekdays [data-task-repeat-day]:checked')).map(input => input.value)
        : [new Date(`${startDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()];
      if (!byDay.length) byDay = [new Date(`${startDate}T12:00:00`).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()];
    }
    const recurrence = {
      freq: repeat,
      interval: repeatSelection === 'custom' ? Math.max(1, parseInt(document.getElementById('task-modal-interval').value, 10) || 1) : 1,
      byDay,
      end,
      exceptions: (oldRule && oldRule.exceptions) || [],
      overrides: (oldRule && oldRule.overrides) || {},
      startDate
    };

    if (!title) {
      const input = document.getElementById('task-modal-title-input');
      const error = document.getElementById('task-modal-error');
      input.classList.add('border-red-500');
      if (error) {
        error.textContent = t('titleRequired') || 'Task title is required.';
        error.classList.remove('hidden');
      }
      input.focus();
      return;
    }
    document.getElementById('task-modal-title-input').classList.remove('border-red-500');
    document.getElementById('task-modal-error')?.classList.add('hidden');

    if (!data.tasks) data.tasks = [];

    const duplicate = data.tasks.some(task => task.id !== editingTaskId &&
      String(task.title || '').trim().toLocaleLowerCase() === title.toLocaleLowerCase() &&
      (task.subjectId || task.subject || '') === subject &&
      (task.date || '') === date && (task.time || '') === time);
    if (duplicate) {
      if (window.components) window.components.showToast(t('tasks.duplicate'), 'warning');
      return;
    }

    const record = { title, subject, subjectId: subject, date, time, notes, priority, recurrence };
    const apply = scope => {
      if (!editingTaskId) {
        data.tasks.push({ id: uid(), ...record, completedDates: {}, done: false, createdAt: new Date().toISOString() });
      } else if (editingOccurrenceDate && existing && window.recurrence.normalizeRecurrence(existing).freq !== 'none') {
        const override = { title, time, notes, priority, subjectId: subject, subject };
        const added = window.recurrence.applyEditScope(existing, editingOccurrenceDate, scope, scope === 'one' ? override : record);
        if (added) data.tasks.push({ ...added, id: uid() });
      } else {
        const idx = data.tasks.findIndex(t => t.id === editingTaskId);
        if (idx !== -1) data.tasks[idx] = { ...data.tasks[idx], ...record };
      }
      saveData(data);
      _closeModal();
      render();
    };

    if (editingTaskId && editingOccurrenceDate && existing &&
        window.recurrence.normalizeRecurrence(existing).freq !== 'none') {
      window.components.showScopeDialog({
        title: t('repeat.editScope'),
        message: title,
      }).then(scope => { if (scope) apply(scope); });
      return;
    }
    apply('all');
  }

  function _updateRecurrenceFields() {
    const recurrence = document.getElementById('task-modal-recurrence');
    const customPanel = document.getElementById('task-modal-custom-recurrence');
    if (!recurrence || !customPanel) return;
    const custom = recurrence.value === 'custom';
    customPanel.classList.toggle('hidden', !custom);
    if (!custom) return;

    const frequency = document.getElementById('task-modal-custom-frequency').value;
    const units = {
      daily: 'repeat.unitDays',
      weekly: 'repeat.unitWeeks',
      monthly: 'repeat.unitMonths',
      yearly: 'repeat.unitYears',
    };
    document.getElementById('task-modal-interval-unit').textContent = t(units[frequency]) || '';
    document.getElementById('task-modal-weekdays').classList.toggle('hidden', frequency !== 'weekly');
    const endType = document.getElementById('task-modal-end-type').value;
    const until = document.getElementById('task-modal-end-until');
    until.classList.toggle('hidden', endType !== 'until');
    document.getElementById('task-modal-end-count').classList.toggle('hidden', endType !== 'count');
    until.min = document.getElementById('task-modal-date').value || todayStr();
  }

  /* ─── Delete task ────────────────────────────────────── */
  function _deleteTask() {
    if (!editingTaskId) return;
    const data = getData();
    const task = (data.tasks || []).find(t => t.id === editingTaskId);
    if (!task) return;
    const repeats = window.recurrence.normalizeRecurrence(task).freq !== 'none';
    const finish = scope => {
      const result = window.recurrence.applyDeleteScope(task, editingOccurrenceDate, scope);
      if (result.remove) data.tasks = (data.tasks || []).filter(t => t.id !== editingTaskId);
      saveData(data);
      _closeModal();
      render();
    };
    if (!repeats || !editingOccurrenceDate) {
      window.components.showConfirm({
        title: t('confirmDelete') || 'Delete',
        message: t('confirmDeleteTask') || 'Delete this task? This cannot be undone.',
      }).then(ok => { if (ok) finish('all'); });
      return;
    }
    window.components.showScopeDialog({
      title: t('repeat.deleteScope'),
      message: task.title,
    }).then(scope => { if (scope) finish(scope); });
  }

  /* ─── Toggle done ────────────────────────────────────── */
  function _toggleDone(id, done, date) {
    const data = getData();
    const task = (data.tasks || []).find(t => t.id === id);
    if (!task) return;
    const day = date || todayStr();
    if (isRecurringTask(task)) {
      task.completedDates = { ...(task.completedDates || {}), [day]: done };
    } else {
      task.done = done;
      task.completedAt = done ? day : null;
    }
    if (done) data.activityDates = [...new Set([...(data.activityDates || []), day])];
    saveData(data);
    if (window.state && window.state.updateStreak) window.state.updateStreak();

    // Animate
    const row = document.getElementById(`task-${id}`);
    if (row) {
      row.style.transition = 'opacity 0.4s, transform 0.4s';
      if (done) {
        row.style.opacity   = '0.5';
        row.querySelectorAll('span.font-medium').forEach(el => el.classList.add('line-through'));
      } else {
        row.style.opacity = '1';
        row.querySelectorAll('span.font-medium').forEach(el => el.classList.remove('line-through'));
      }
    }
    // Re-render after animation
    setTimeout(() => render(), 500);
  }

  /* ─── Bulk actions ───────────────────────────────────── */
  function _markAllTodayDone() {
    const data = getData();
    const today = todayStr();
    (data.tasks || []).filter(t => isRecurringTask(t)
      ? (window.recurrence.occursOn(t, today) && !isTaskDone(t, today))
      : (t.date === today && !t.done)).forEach(t => {
      if (isRecurringTask(t)) {
        t.completedDates = { ...(t.completedDates || {}), [today]: true };
      } else {
        t.done = true;
        t.completedAt = today;
      }
    });
    if (data.tasks.some(t => isRecurringTask(t)
      ? Boolean((t.completedDates || {})[today])
      : (t.date === today && t.done))) {
      data.activityDates = [...new Set([...(data.activityDates || []), todayStr()])];
    }
    saveData(data);
    if (window.state && window.state.updateStreak) window.state.updateStreak();
    render();
  }

  function _clearCompleted() {
    window.components.showConfirm({
      title: t('confirmClearCompleted') || 'Clear completed',
      message: t('confirmClearCompleted') || 'Remove all completed tasks?',
    }).then(ok => {
      if (!ok) return;
      const data = getData();
      data.tasks = (data.tasks || []).filter(t => !t.done);
      saveData(data);
      render();
    });
  }

  /* ─── Filter setter ──────────────────────────────────── */
  function _setFilter(key, value) {
    filter[key] = value;
    render();
  }

  /* ─── public API ─────────────────────────────────────── */
  window.tasksUI = {
    render,
    _openAddModal,
    _openEditModal,
    _closeModal,
    _saveTask,
    _updateRecurrenceFields,
    _deleteTask,
    _toggleDone,
    _markAllTodayDone,
    _clearCompleted,
    _setFilter,
    _selectPriority,
  };
})();
