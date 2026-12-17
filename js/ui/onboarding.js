/**
 * StudyFlow – Onboarding Wizard UI
 * window.onboardingUI
 */
(function () {
  'use strict';

  /* ─── Wizard state ─── */
  let _step = 0;
  const TOTAL_STEPS = 7;

  const _data = {
    name: '',
    lang: 'ar',
    curriculum: {
      stage: null,
      grade: null,
      system: null,
      track: null,
      elective: null,
      term: null,
    },
    subjects: [],
    schedule: {},
    privateLessons: [],
    hobbies: [],
  };

  /* ─── Helpers ─── */
  const t = (key, vars) => (window.i18n && window.i18n.t(key, vars)) || key;
  const cp = (cid, cur, fn) => window.components && window.components.colorPicker(cid, cur, fn);

  const WEEKDAYS = ['saturday','sunday','monday','tuesday','wednesday','thursday','friday'];

  function uid() {
    return Math.random().toString(36).slice(2, 10);
  }

  function dayForDate(dateStr) {
    const date = new Date(`${dateStr}T12:00:00`);
    return ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'][date.getDay()];
  }

  function localDateString(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function weekdayPicker(type) {
    return `
      <div id="${type}-weekday-picker" class="flex flex-wrap gap-2" role="group" aria-label="${t('onboarding.chooseDays')}">
        ${WEEKDAYS.map((day, index) => `
          <button type="button" data-day="${day}" aria-pressed="${index === 0}"
            aria-label="${t(`days.${day}`)}" title="${t(`days.${day}`)}"
            class="w-10 h-10 rounded-full border inline-flex items-center justify-center text-xs font-semibold transition-colors
              ${index === 0 ? 'bg-primary text-white border-primary' : 'bg-white dark:bg-gray-800 border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-300'}"
            onclick="onboardingUI._toggleWeekday('${type}', '${day}')">${t(`days.short.${day}`)}</button>
        `).join('')}
      </div>`;
  }

  function weekdayTimeRows(type, start, end) {
    return WEEKDAYS.map((day, index) => `
      <div id="${type}-day-row-${day}" class="${index === 0 ? '' : 'hidden'} rounded-xl border border-gray-200 dark:border-gray-700 p-3">
        <div class="font-semibold text-sm mb-2">${t(`days.${day}`)}</div>
        <div class="grid grid-cols-2 gap-2">
          ${window.components.timePicker(`ob-${type}-start-${day}`, start, { label: `${t('startTime')} – ${t(`days.${day}`)}` })}
          ${window.components.timePicker(`ob-${type}-end-${day}`, end, { label: `${t('endTime')} – ${t(`days.${day}`)}` })}
        </div>
      </div>
    `).join('');
  }

  function recurringItemSummary(item) {
    const rule = window.recurrence ? window.recurrence.normalizeRecurrence(item) : null;
    if (!rule) return `${t(`days.${item.day}`)} · ${window.components.formatTimeRange(item.start, item.end)}`;
    if (rule.freq === 'none') {
      return `${t('once')} · ${window.components.formatDate(item.date || rule.startDate)} · ${window.components.formatTimeRange(item.start, item.end)}`;
    }
    const frequency = rule.interval > 1
      ? t('repeat.everyNWeeks', { n: rule.interval })
      : t('weekly');
    const days = rule.byDay.map(day => {
      const times = rule.timesByDay[day] || {};
      return `${t(`days.${day}`)} ${window.components.formatTimeRange(times.start || item.start, times.end || item.end)}`;
    });
    return `${frequency} · ${days.join(' · ')}`;
  }

  /* ─── Progress bar ─── */
  function progressBar() {
    const pct = Math.round((_step / (TOTAL_STEPS - 1)) * 100);
    return `
      <div class="mb-6">
        <div class="flex justify-between text-xs text-gray-500 dark:text-gray-400 mb-1">
          <span>${t('onboarding.step')} ${_step + 1} ${t('onboarding.of')} ${TOTAL_STEPS}</span>
          <span>${pct}%</span>
        </div>
        <div class="h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
          <div class="h-full bg-indigo-500 rounded-full transition-all duration-500"
               style="width:${pct}%"></div>
        </div>
      </div>`;
  }

  /* ─── Navigation buttons ─── */
  function navButtons(opts = {}) {
    const { backHidden = false, nextLabel = t('onboarding.next'), nextId = 'ob-next' } = opts;
    return `
      <div class="flex gap-3 mt-6 pt-4 border-t border-gray-100 dark:border-gray-700">
        ${backHidden ? '' : `
          <button id="ob-back"
            class="flex-1 px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600
                   text-sm font-medium text-gray-700 dark:text-gray-200
                   hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors">
            ${t('onboarding.back')} →
          </button>`}
        <button id="${nextId}"
          class="flex-1 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700
                 text-white text-sm font-semibold transition-colors shadow-sm">
          ${nextLabel}
        </button>
      </div>`;
  }

  /* ─── Step 0: Welcome ─── */
  function stepWelcome() {
    return `
      <div class="text-center mb-8">
        <div class="text-6xl mb-4">📚</div>
        <h1 class="text-2xl font-bold text-gray-900 dark:text-white mb-2">${t('onboarding.welcomeTitle')}</h1>
        <p class="text-gray-500 dark:text-gray-400 text-sm">${t('onboarding.welcomeSubtitle')}</p>
      </div>
      <div class="space-y-4">
        <div>
          <label for="ob-name" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            ${t('onboarding.yourName')} <span class="text-red-500">*</span>
          </label>
          <input id="ob-name" type="text" value="${_data.name}"
            placeholder="${t('onboarding.namePlaceholder')}"
            class="w-full px-4 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600
                   bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm
                   focus:outline-none focus:ring-2 focus:ring-indigo-500 transition" />
        </div>
      </div>
      ${navButtons({ backHidden: true, nextLabel: t('onboarding.letsStart') })}`;
  }

  function bindWelcome() {
    document.getElementById('ob-name').addEventListener('input', e => { _data.name = e.target.value.trim(); });
    document.getElementById('ob-next').addEventListener('click', () => {
      if (!_data.name) {
        window.components && window.components.showToast(t('validation.nameRequired'), 'error');
        return;
      }
      goNext();
    });
  }

  /* ─── Step 1: Curriculum ─── */
  function curriculumSelectHtml() {
    const cur = window.curriculum;
    if (!cur) return `<p class="text-sm text-red-500">${t('curriculum.unavailable')}</p>`;

    const lang = (_data.lang === 'ar') ? 'ar' : 'en';
    const stages = cur.getStages();
    const systems = cur.getSystems();
    const grades = _data.curriculum.stage ? cur.getGrades(_data.curriculum.stage) : [];
    const tracks = cur.getTracks(_data.curriculum.stage, _data.curriculum.grade);
    const terms = cur.getTerms();
    const needsTrack = cur.trackRequired(_data.curriculum.stage, _data.curriculum.grade);
    const electives = (cur.getElectives && cur.getElectives(_data.curriculum.stage, _data.curriculum.grade, _data.curriculum.track)) || [];

    const optLabel = (item) => (lang === 'ar' ? item.ar : item.en);

    return `
      <div class="space-y-4">
        <div>
          <label for="ob-stage" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            ${t('curriculum.stage')} <span class="text-red-500">*</span>
          </label>
          <select id="ob-stage"
            class="w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
            <option value="">${t('curriculum.selectStage')}</option>
            ${stages.map(s => `<option value="${s.id}" ${_data.curriculum.stage === s.id ? 'selected' : ''}>${optLabel(s)}</option>`).join('')}
          </select>
        </div>
        ${_data.curriculum.stage === 'baccalaureate' ? `
        <div class="bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-700 rounded-xl px-4 py-3 text-xs text-amber-800 dark:text-amber-300">
          🎓 <strong>البكالوريا المصرية:</strong> الصف الأول سنة تمهيدية موحدة (لم يتم التحديد بعد). يبدأ التخصص واختيار المسار من الصف الثاني الثانوي بين ٤ مسارات (طب وعلوم حياة، هندسة وحاسب، أعمال، آداب وفنون).
        </div>` : ''}
        <div>
          <label for="ob-grade" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            ${t('curriculum.grade')} <span class="text-red-500">*</span>
          </label>
          <select id="ob-grade" ${grades.length ? '' : 'disabled'}
            class="w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:opacity-50">
            <option value="">${t('curriculum.selectGrade')}</option>
            ${grades.map(g => `<option value="${g}" ${Number(_data.curriculum.grade) === g ? 'selected' : ''}>${t('curriculum.gradeN', { n: g })}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            ${t('curriculum.system')} <span class="text-red-500">*</span>
          </label>
          <div class="flex gap-2">
            ${systems.map(sys => `
              <button type="button" data-system="${sys.id}" class="ob-system-btn flex-1 py-2 rounded-xl border text-sm font-medium transition-colors
                ${_data.curriculum.system === sys.id ? 'bg-indigo-600 text-white border-indigo-600' : 'border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-200'}">
                ${optLabel(sys)}
              </button>`).join('')}
          </div>
        </div>
        <div id="ob-track-wrap" class="${needsTrack ? '' : 'hidden'}">
          <label for="ob-track" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            ${t('curriculum.track')} <span class="text-red-500">*</span>
          </label>
          <select id="ob-track"
            class="w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
            <option value="">${t('curriculum.selectTrack')}</option>
            ${tracks.map(tr => `<option value="${tr.id}" ${_data.curriculum.track === tr.id ? 'selected' : ''}>${optLabel(tr)}</option>`).join('')}
          </select>
          ${_data.curriculum.stage === 'baccalaureate' && _data.curriculum.grade === 3 ? `
          <p class="mt-2 text-xs text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg px-3 py-2">
            📌 ${t('curriculum.bacNote')}
          </p>` : ''}
        </div>
        ${electives.length > 0 ? `
        <div id="ob-elective-wrap">
          <label for="ob-elective" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            مادة التخصص الاختيارية لهذا المسار <span class="text-red-500">*</span>
          </label>
          <select id="ob-elective"
            class="w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
            <option value="">— اختر مادة التخصص من بين المادتين —</option>
            ${electives.map(el => `<option value="${el.id}" ${_data.curriculum.elective === el.id ? 'selected' : ''}>${optLabel(el)}</option>`).join('')}
          </select>
          <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
            💡 في الصف الثاني بكالوريا، تختار مادة واحدة تخصصية تُضاف للمجموع وفقاً لمسارك.
          </p>
        </div>` : ''}
        ${!needsTrack && Number(_data.curriculum.grade) === 1 ? `
        <div class="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl text-xs text-gray-500 dark:text-gray-400 flex items-center justify-between">
          <span>${t('curriculum.track')}:</span>
          <span class="font-medium text-gray-700 dark:text-gray-300 bg-gray-200 dark:bg-gray-600 px-2 py-0.5 rounded">لم يتم التحديد بعد (سنة تمهيدية عامة)</span>
        </div>` : ''}
        <div>
          <label for="ob-term" class="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
            ${t('curriculum.term')} <span class="text-xs text-gray-400">(${t('curriculum.optional')})</span>
          </label>
          <select id="ob-term"
            class="w-full px-3 py-2.5 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500">
            <option value="">${t('curriculum.selectTerm')}</option>
            ${terms.map(tm => `<option value="${tm.id}" ${Number(_data.curriculum.term) === tm.id ? 'selected' : ''}>${optLabel(tm)}</option>`).join('')}
          </select>
        </div>
      </div>`;
  }

  function stepCurriculum() {
    return `
      <div class="mb-6">
        <h2 class="text-xl font-bold text-gray-900 dark:text-white mb-1">${t('curriculum.title')}</h2>
        <p class="text-sm text-gray-500 dark:text-gray-400">${t('curriculum.subtitle')}</p>
      </div>
      <div id="ob-curriculum-fields">
        ${curriculumSelectHtml()}
      </div>
      ${navButtons({})}`;
  }

  function refreshCurriculumFields() {
    const wrap = document.getElementById('ob-curriculum-fields');
    if (!wrap) return;
    wrap.innerHTML = curriculumSelectHtml();
    bindCurriculumFields();
  }

  function bindCurriculumFields() {
    const stageEl = document.getElementById('ob-stage');
    const gradeEl = document.getElementById('ob-grade');
    const trackEl = document.getElementById('ob-track');
    const electiveEl = document.getElementById('ob-elective');
    const termEl = document.getElementById('ob-term');

    stageEl?.addEventListener('change', () => {
      _data.curriculum.stage = stageEl.value || null;
      _data.curriculum.grade = null;
      _data.curriculum.track = null;
      _data.curriculum.elective = null;
      refreshCurriculumFields();
    });
    gradeEl?.addEventListener('change', () => {
      _data.curriculum.grade = gradeEl.value ? Number(gradeEl.value) : null;
      _data.curriculum.track = null;
      _data.curriculum.elective = null;
      refreshCurriculumFields();
    });
    document.querySelectorAll('.ob-system-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        _data.curriculum.system = btn.getAttribute('data-system');
        refreshCurriculumFields();
      });
    });
    trackEl?.addEventListener('change', () => {
      _data.curriculum.track = trackEl.value || null;
      _data.curriculum.elective = null;
      refreshCurriculumFields();
    });
    electiveEl?.addEventListener('change', () => {
      _data.curriculum.elective = electiveEl.value || null;
    });
    termEl?.addEventListener('change', () => {
      _data.curriculum.term = termEl.value ? Number(termEl.value) : null;
    });
  }

  function bindCurriculum() {
    bindCurriculumFields();
    document.getElementById('ob-back').addEventListener('click', goPrev);
    document.getElementById('ob-next').addEventListener('click', () => {
      const cur = window.curriculum;
      const selection = {
        stage: _data.curriculum.stage,
        grade: _data.curriculum.grade,
        system: _data.curriculum.system,
        track: _data.curriculum.track,
        elective: _data.curriculum.elective,
        term: _data.curriculum.term,
      };
      const result = cur ? cur.validateSelection(selection) : { ok: false, errorKey: 'curriculum.unavailable' };
      if (!result.ok) {
        window.components && window.components.showToast(t(result.errorKey), 'error');
        return;
      }
      const auto = cur.resolveSubjects(selection);
      _data.subjects = cur.mergeSubjects(
        _data.subjects.filter(s => s.source === 'manual'),
        auto
      );
      goNext();
    });
  }

  /* ─── Step 2: Subjects (auto-filled, editable) ─── */
  function subjectItem(s) {
    const lang = (_data.lang === 'ar') ? 'ar' : 'en';
    const rawLabel = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
    const label = window.components && window.components.escapeHtml ? window.components.escapeHtml(rawLabel) : rawLabel;
    const badge = s.source === 'auto'
      ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300">${t('curriculum.auto')}</span>`
      : '';
    return `
      <div class="subject-item flex items-center gap-3 p-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl" data-id="${s.id}">
        <div class="w-5 h-5 rounded-full flex-shrink-0" style="background:${s.color}"></div>
        <span class="flex-1 text-sm font-medium text-gray-800 dark:text-gray-200">${label}</span>
        ${badge}
        <button class="remove-subject text-gray-400 hover:text-red-500 transition-colors text-lg leading-none" data-id="${s.id}">×</button>
      </div>`;
  }

  function stepSubjects() {
    return `
      <div class="mb-6">
        <h2 class="text-xl font-bold text-gray-900 dark:text-white mb-1">${t('onboarding.subjectsTitle')}</h2>
        <p class="text-sm text-gray-500 dark:text-gray-400">${t('curriculum.subjectsHint')}</p>
      </div>
      <!-- Add subject form -->
      <div class="flex gap-2 mb-4">
        <input id="new-subject-name" type="text" aria-label="${t('onboarding.subjectName')}" placeholder="${t('onboarding.subjectName')}"
          class="flex-1 px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600
                 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white
                 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <button id="add-subject-btn"
          class="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold transition-colors">
          ${t('onboarding.add')}
        </button>
      </div>
      <div id="subject-color-picker" class="mb-4"></div>
      <!-- Subject list -->
      <div id="subjects-list" class="space-y-2 max-h-48 overflow-y-auto">
        ${_data.subjects.map(subjectItem).join('')}
      </div>
      ${navButtons({})}`;
  }

  let _newSubjectColor = 'var(--color-primary)';

  function bindSubjects() {
    cp('subject-color-picker', _newSubjectColor, c => { _newSubjectColor = c; });

    document.getElementById('add-subject-btn').addEventListener('click', () => {
      const nameEl = document.getElementById('new-subject-name');
      const name = nameEl.value.trim();
      if (!name) return;
      _data.subjects.push({
        id: uid(),
        name,
        nameAr: name,
        color: _newSubjectColor,
        notes: '',
        source: 'manual',
      });
      nameEl.value = '';
      refreshSubjectList();
    });

    document.getElementById('new-subject-name').addEventListener('keydown', e => {
      if (e.key === 'Enter') document.getElementById('add-subject-btn').click();
    });

    refreshSubjectList();

    document.getElementById('ob-back').addEventListener('click', goPrev);
    document.getElementById('ob-next').addEventListener('click', () => {
      if (_data.subjects.length < 1) {
        window.components && window.components.showToast(t('validation.subjectRequired'), 'error');
        return;
      }
      goNext();
    });
  }

  function refreshSubjectList() {
    const list = document.getElementById('subjects-list');
    if (!list) return;
    list.innerHTML = _data.subjects.map(subjectItem).join('');
    list.querySelectorAll('.remove-subject').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        _data.subjects = _data.subjects.filter(s => s.id !== id);
        refreshSubjectList();
      });
    });
  }

  /* ─── Step 2: School Schedule ─── */
  function stepSchedule() {
    return `
      <div class="mb-6">
        <h2 class="text-xl font-bold text-gray-900 dark:text-white mb-1">${t('onboarding.scheduleTitle')}</h2>
        <p class="text-sm text-gray-500 dark:text-gray-400">${t('onboarding.scheduleSubtitle')}</p>
      </div>
      <div class="space-y-3 max-h-80 overflow-y-auto pl-1 pr-1">
        ${WEEKDAYS.map(day => {
          const cfg = _data.schedule[day] || { going: false, start: '08:00', end: '14:00' };
          return `
            <div class="flex flex-wrap items-center justify-between gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-700/50" data-day="${day}">
              <div class="w-20 shrink-0">
                <span class="text-xs font-semibold text-gray-700 dark:text-gray-300 capitalize">${t(`days.${day}`)}</span>
              </div>
              <label class="flex items-center gap-2 cursor-pointer select-none shrink-0">
                <div class="relative">
                  <input type="checkbox" class="day-toggle sr-only" data-day="${day}" ${cfg.going ? 'checked' : ''}>
                  <div class="toggle-track w-10 h-5 rounded-full transition-colors ${cfg.going ? 'bg-indigo-500' : 'bg-gray-300 dark:bg-gray-600'}"></div>
                  <div class="toggle-thumb absolute top-0.5 start-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${cfg.going ? 'translate-x-5 rtl:-translate-x-5' : ''}"></div>
                </div>
                <span class="text-xs text-gray-600 dark:text-gray-400">${cfg.going ? t('schedule.going') : t('schedule.notGoing')}</span>
              </label>
              <div class="time-inputs flex items-center gap-1 shrink-0 ${cfg.going ? '' : 'opacity-0 pointer-events-none'}" data-day="${day}">
                ${window.components.timePicker(`ob-sched-start-${day}`, cfg.start, { label: t('startTime') })}
                <span class="text-xs text-gray-400">–</span>
                ${window.components.timePicker(`ob-sched-end-${day}`, cfg.end, { label: t('endTime') })}
              </div>
            </div>`;
        }).join('')}
      </div>
      ${navButtons({})}`;
  }

  function bindSchedule() {
    WEEKDAYS.forEach(day => {
      const toggle = document.querySelector(`.day-toggle[data-day="${day}"]`);
      const timeInputs = document.querySelector(`.time-inputs[data-day="${day}"]`);
      const track = toggle?.parentElement.querySelector('.toggle-track');
      const thumb = toggle?.parentElement.querySelector('.toggle-thumb');
      const label = toggle?.parentElement.querySelector('span');

      toggle?.addEventListener('change', () => {
        const going = toggle.checked;
        const current = _data.schedule[day] || {};
        _data.schedule[day] = {
          ...current,
          going,
          start: current.start || '08:00',
          end: current.end || '14:00',
        };
        if (track) { track.classList.toggle('bg-indigo-500', going); track.classList.toggle('bg-gray-300', !going); track.classList.toggle('dark:bg-gray-600', !going); }
        if (thumb) { 
          const isRtl = document.documentElement.dir === 'rtl';
          thumb.classList.toggle(isRtl ? '-translate-x-5' : 'translate-x-5', going); 
        }
        if (label) label.textContent = going ? t('schedule.going') : t('schedule.notGoing');
        if (timeInputs) { timeInputs.classList.toggle('opacity-0', !going); timeInputs.classList.toggle('pointer-events-none', !going); }
      });

      document.getElementById(`ob-sched-start-${day}`)?.addEventListener('change', e => {
        _data.schedule[day] = { ...(_data.schedule[day] || {}), start: e.target.value };
      });
      document.getElementById(`ob-sched-end-${day}`)?.addEventListener('change', e => {
        _data.schedule[day] = { ...(_data.schedule[day] || {}), end: e.target.value };
      });
    });

    document.getElementById('ob-back').addEventListener('click', goPrev);
    document.getElementById('ob-next').addEventListener('click', goNext);
  }

  /* ─── Step 3: Private Lessons ─── */
  function lessonItem(l) {
    const safeName = window.components && window.components.escapeHtml ? window.components.escapeHtml(l.name) : l.name;
    return `
      <div class="flex items-center gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/50 rounded-xl" data-id="${l.id}">
        <span class="flex-1 text-sm">${safeName} · ${recurringItemSummary(l)}</span>
        <button class="remove-lesson text-gray-400 hover:text-red-500 text-lg leading-none" data-id="${l.id}">×</button>
      </div>`;
  }

  function stepPrivateLessons() {
    return `
      <div class="mb-6">
        <h2 class="text-xl font-bold text-gray-900 dark:text-white mb-1">${t('onboarding.lessonsTitle')}</h2>
        <p class="text-sm text-gray-500 dark:text-gray-400">${t('onboarding.lessonsSubtitle')}</p>
      </div>
      <div class="space-y-3 mb-3">
        <input id="lesson-name" type="text" aria-label="${t('onboarding.lessonName')}" placeholder="${t('onboarding.lessonName')}"
          class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select id="lesson-recurrence" aria-label="${t('recurrence')}" onchange="onboardingUI._updateRecurrenceDate('lesson')"
            class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white">
            <option value="weekly">${t('weekly')}</option>
            <option value="biweekly">${t('biweekly')}</option>
            <option value="once">${t('once')}</option>
          </select>
          <div id="lesson-single-time-wrap" class="hidden grid grid-cols-2 gap-2">
            ${window.components.timePicker('lesson-start', '16:00', { label: t('startTime') })}
            ${window.components.timePicker('lesson-end', '17:00', { label: t('endTime') })}
          </div>
          <div id="lesson-recurrence-date-wrap" class="hidden">
            <label for="lesson-recurrence-date" class="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">${t('firstOccurrence')}</label>
            <input id="lesson-recurrence-date" type="date" aria-label="${t('firstOccurrence')}"
              class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white" />
          </div>
        </div>
        <div id="lesson-weekday-wrap">
          <p class="text-xs font-medium text-gray-600 dark:text-gray-300 mb-2">${t('onboarding.chooseDays')}</p>
          ${weekdayPicker('lesson')}
        </div>
        <div id="lesson-day-times" class="space-y-2">
          ${weekdayTimeRows('lesson', '16:00', '17:00')}
        </div>
      </div>
      <button id="add-lesson-btn"
        class="w-full py-2 rounded-xl border-2 border-dashed border-indigo-300 dark:border-indigo-700 text-indigo-600 dark:text-indigo-400 text-sm font-medium hover:bg-indigo-50 dark:hover:bg-indigo-900/20 transition-colors mb-4">
        + ${t('onboarding.addLesson')}
      </button>
      <div id="lessons-list" class="space-y-2 max-h-40 overflow-y-auto">
        ${_data.privateLessons.map(lessonItem).join('')}
      </div>
      ${navButtons({ nextLabel: t('onboarding.next') })}`;
  }

  function bindPrivateLessons() {
    document.getElementById('add-lesson-btn').addEventListener('click', () => {
      const name  = document.getElementById('lesson-name').value.trim();
      if (!name) return;
      const schedule = collectOnboardingSchedule('lesson');
      if (!schedule) return;
      _data.privateLessons.push({ id: uid(), name, ...schedule });
      refreshLessonList();
      document.getElementById('lesson-name').value = '';
    });
    refreshLessonList();
    document.getElementById('ob-back').addEventListener('click', goPrev);
    document.getElementById('ob-next').addEventListener('click', goNext);
  }

  function refreshLessonList() {
    const list = document.getElementById('lessons-list');
    if (!list) return;
    list.innerHTML = _data.privateLessons.map(lessonItem).join('');
    list.querySelectorAll('.remove-lesson').forEach(btn => {
      btn.addEventListener('click', () => {
        _data.privateLessons = _data.privateLessons.filter(l => l.id !== btn.getAttribute('data-id'));
        refreshLessonList();
      });
    });
  }

  /* ─── Step 4: Hobbies ─── */
  function hobbyItem(h) {
    const safeName = window.components && window.components.escapeHtml ? window.components.escapeHtml(h.name) : h.name;
    return `
      <div class="flex items-center gap-2 p-2.5 bg-gray-50 dark:bg-gray-700/50 rounded-xl" data-id="${h.id}">
        <span class="flex-1 text-sm">${safeName} · ${recurringItemSummary(h)}</span>
        <button class="remove-hobby text-gray-400 hover:text-red-500 text-lg leading-none" data-id="${h.id}">×</button>
      </div>`;
  }

  function stepHobbies() {
    return `
      <div class="mb-6">
        <h2 class="text-xl font-bold text-gray-900 dark:text-white mb-1">${t('onboarding.hobbiesTitle')}</h2>
        <p class="text-sm text-gray-500 dark:text-gray-400">${t('onboarding.hobbiesSubtitle')}</p>
      </div>
      <div class="space-y-3 mb-3">
        <input id="hobby-name" type="text" aria-label="${t('onboarding.hobbyName')}" placeholder="${t('onboarding.hobbyName')}"
          class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500" />
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select id="hobby-recurrence" aria-label="${t('recurrence')}" onchange="onboardingUI._updateRecurrenceDate('hobby')"
            class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white">
            <option value="weekly">${t('weekly')}</option>
            <option value="biweekly">${t('biweekly')}</option>
            <option value="once">${t('once')}</option>
          </select>
          <div id="hobby-single-time-wrap" class="hidden grid grid-cols-2 gap-2">
            ${window.components.timePicker('hobby-start', '18:00', { label: t('startTime') })}
            ${window.components.timePicker('hobby-end', '19:00', { label: t('endTime') })}
          </div>
          <div id="hobby-recurrence-date-wrap" class="hidden">
            <label for="hobby-recurrence-date" class="block text-xs font-medium text-gray-600 dark:text-gray-300 mb-1">${t('firstOccurrence')}</label>
            <input id="hobby-recurrence-date" type="date" aria-label="${t('firstOccurrence')}"
              class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-sm text-gray-900 dark:text-white" />
          </div>
        </div>
        <div id="hobby-weekday-wrap">
          <p class="text-xs font-medium text-gray-600 dark:text-gray-300 mb-2">${t('onboarding.chooseDays')}</p>
          ${weekdayPicker('hobby')}
        </div>
        <div id="hobby-day-times" class="space-y-2">
          ${weekdayTimeRows('hobby', '18:00', '19:00')}
        </div>
      </div>
      <button id="add-hobby-btn"
        class="w-full py-2 rounded-xl border-2 border-dashed border-purple-300 dark:border-purple-700 text-purple-600 dark:text-purple-400 text-sm font-medium hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-colors mb-4">
        + ${t('onboarding.addHobby')}
      </button>
      <div id="hobbies-list" class="space-y-2 max-h-40 overflow-y-auto">
        ${_data.hobbies.map(hobbyItem).join('')}
      </div>
      ${navButtons({ nextLabel: t('onboarding.next') })}`;
  }

  function bindHobbies() {
    document.getElementById('add-hobby-btn').addEventListener('click', () => {
      const name  = document.getElementById('hobby-name').value.trim();
      if (!name) return;
      const schedule = collectOnboardingSchedule('hobby');
      if (!schedule) return;
      _data.hobbies.push({ id: uid(), name, ...schedule });
      refreshHobbyList();
      document.getElementById('hobby-name').value = '';
    });
    refreshHobbyList();
    document.getElementById('ob-back').addEventListener('click', goPrev);
    document.getElementById('ob-next').addEventListener('click', goNext);
  }

  function refreshHobbyList() {
    const list = document.getElementById('hobbies-list');
    if (!list) return;
    list.innerHTML = _data.hobbies.map(hobbyItem).join('');
    list.querySelectorAll('.remove-hobby').forEach(btn => {
      btn.addEventListener('click', () => {
        _data.hobbies = _data.hobbies.filter(h => h.id !== btn.getAttribute('data-id'));
        refreshHobbyList();
      });
    });
  }

  function selectedWeekdays(type) {
    return Array.from(document.querySelectorAll(`#${type}-weekday-picker [data-day][aria-pressed="true"]`))
      .map(button => button.dataset.day);
  }

  function _toggleWeekday(type, day) {
    const button = document.querySelector(`#${type}-weekday-picker [data-day="${day}"]`);
    const row = document.getElementById(`${type}-day-row-${day}`);
    if (!button || !row) return;
    const selected = button.getAttribute('aria-pressed') !== 'true';
    button.setAttribute('aria-pressed', String(selected));
    button.classList.toggle('bg-primary', selected);
    button.classList.toggle('text-white', selected);
    button.classList.toggle('border-primary', selected);
    button.classList.toggle('bg-white', !selected);
    button.classList.toggle('dark:bg-gray-800', !selected);
    button.classList.toggle('border-gray-300', !selected);
    button.classList.toggle('dark:border-gray-600', !selected);
    button.classList.toggle('text-gray-600', !selected);
    button.classList.toggle('dark:text-gray-300', !selected);
    row.classList.toggle('hidden', !selected);
  }

  function collectOnboardingSchedule(type) {
    const recurrence = document.getElementById(`${type}-recurrence`).value;
    const recurrenceDate = document.getElementById(`${type}-recurrence-date`).value;
    if (recurrence !== 'weekly' && !recurrenceDate) {
      window.components && window.components.showToast(t('recurrenceDateRequired'), 'warning');
      return null;
    }

    const days = recurrence === 'once' ? [dayForDate(recurrenceDate)] : selectedWeekdays(type);
    if (!days.length) {
      window.components && window.components.showToast(t('onboarding.chooseAtLeastOneDay'), 'warning');
      return null;
    }

    const timesByDay = {};
    let invalidTime = false;
    days.forEach(day => {
      const start = recurrence === 'once'
        ? document.getElementById(`${type}-start`).value
        : document.getElementById(`ob-${type}-start-${day}`).value;
      const end = recurrence === 'once'
        ? document.getElementById(`${type}-end`).value
        : document.getElementById(`ob-${type}-end-${day}`).value;
      const matchStart = /^([01]\d|2[0-3]):[0-5]\d$/.test(start);
      const matchEnd = /^([01]\d|2[0-3]):[0-5]\d$/.test(end);
      if (!matchStart || !matchEnd) {
        invalidTime = true;
        return;
      }
      const startMinutes = Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
      const endMinutes = Number(end.slice(0, 2)) * 60 + Number(end.slice(3));
      if (endMinutes <= startMinutes) {
        invalidTime = true;
        return;
      }
      timesByDay[day] = { start, end };
    });
    if (invalidTime) {
      window.components && window.components.showToast(t('invalidTime'), 'warning');
      return null;
    }

    const firstDay = days[0];
    const firstTime = timesByDay[firstDay];
    const startDate = recurrence === 'once' || recurrence === 'biweekly'
      ? recurrenceDate
      : localDateString(new Date());
    const rule = {
      freq: recurrence === 'once' ? 'none' : 'weekly',
      interval: recurrence === 'biweekly' ? 2 : 1,
      byDay: recurrence === 'once' ? [] : days,
      timesByDay: recurrence === 'once' ? {} : timesByDay,
      end: { type: 'never' },
      exceptions: [],
      overrides: {},
      startDate,
    };
    return {
      day: firstDay,
      start: firstTime.start,
      end: firstTime.end,
      recurrence: rule,
      startDate,
      date: recurrence === 'once' ? recurrenceDate : undefined,
    };
  }

  function _updateRecurrenceDate(type) {
    const recurrence = document.getElementById(`${type}-recurrence`).value;
    const dateInput = document.getElementById(`${type}-recurrence-date`);
    document.getElementById(`${type}-recurrence-date-wrap`).classList.toggle('hidden', recurrence === 'weekly');
    dateInput.required = recurrence !== 'weekly';
    document.getElementById(`${type}-weekday-wrap`).classList.toggle('hidden', recurrence === 'once');
    document.getElementById(`${type}-day-times`).classList.toggle('hidden', recurrence === 'once');
    document.getElementById(`${type}-single-time-wrap`).classList.toggle('hidden', recurrence !== 'once');
    const today = new Date();
    dateInput.min = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }

  /* ─── Step 5: Ready ─── */
  function stepReady() {
    const subjectsHtml = _data.subjects.map(s => {
      const label = (window.curriculum && window.curriculum.subjectDisplayName &&
        window.curriculum.subjectDisplayName(s, _data.lang)) || s.name;
      return `<span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs text-white font-medium" style="background:${s.color}">${label}</span>`;
    }).join(' ');

    const goingDays = WEEKDAYS.filter(d => _data.schedule[d]?.going);

    return `
      <div class="text-center mb-8">
        <div class="text-6xl mb-4">🎉</div>
        <h2 class="text-2xl font-bold text-gray-900 dark:text-white mb-2">${t('onboarding.readyTitle')}</h2>
        <p class="text-gray-500 dark:text-gray-400 text-sm">${t('onboarding.readySubtitle')}</p>
      </div>
      <div class="space-y-3 mb-6 text-sm">
        <div class="flex items-start gap-3 p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl">
          <span class="text-xl">👤</span>
          <div>
            <span class="font-semibold text-gray-800 dark:text-gray-200">${_data.name}</span>
          </div>
        </div>
        ${_data.subjects.length ? `
        <div class="flex items-start gap-3 p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl">
          <span class="text-xl">📚</span>
          <div class="flex flex-wrap gap-1">${subjectsHtml}</div>
        </div>` : ''}
        ${goingDays.length ? `
        <div class="flex items-start gap-3 p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl">
          <span class="text-xl">🏫</span>
          <span class="text-gray-700 dark:text-gray-300">${goingDays.map(d => t(`days.${d}`)).join(', ')}</span>
        </div>` : ''}
        ${_data.privateLessons.length ? `
        <div class="flex items-start gap-3 p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl">
          <span class="text-xl">📖</span>
          <span class="text-gray-700 dark:text-gray-300">${_data.privateLessons.length} ${t('onboarding.privateLessons')}</span>
        </div>` : ''}
        ${_data.hobbies.length ? `
        <div class="flex items-start gap-3 p-3 bg-indigo-50 dark:bg-indigo-900/20 rounded-xl">
          <span class="text-xl">🎮</span>
          <span class="text-gray-700 dark:text-gray-300">${_data.hobbies.length} ${t('onboarding.hobbies')}</span>
        </div>` : ''}
      </div>
      ${navButtons({ nextLabel: `🚀 ${t('onboarding.letsGo')}`, nextId: 'ob-finish' })}`;
  }

  function bindReady() {
    document.getElementById('ob-back').addEventListener('click', goPrev);
    document.getElementById('ob-finish').addEventListener('click', finish);
  }

  /* ─── Step definitions ─── */
  const STEPS = [
    { render: stepWelcome,        bind: bindWelcome        },
    { render: stepCurriculum,     bind: bindCurriculum     },
    { render: stepSubjects,       bind: bindSubjects       },
    { render: stepSchedule,       bind: bindSchedule       },
    { render: stepPrivateLessons, bind: bindPrivateLessons },
    { render: stepHobbies,        bind: bindHobbies        },
    { render: stepReady,          bind: bindReady          },
  ];

  /* ─── Transitions ─── */
  function renderStep(dir = 1) {
    const container = document.getElementById('ob-step-container');
    if (!container) return;

    // Slide out
    container.style.transform = dir > 0 ? 'translateX(-40px)' : 'translateX(40px)';
    container.style.opacity   = '0';

    setTimeout(() => {
      const step = STEPS[_step];
      container.innerHTML = progressBar() + step.render();
      // Slide in
      container.style.transform = dir > 0 ? 'translateX(40px)' : 'translateX(-40px)';
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          container.style.transform = 'translateX(0)';
          container.style.opacity   = '1';
        });
      });
      step.bind();
    }, 150);
  }

  function goNext() { if (_step < TOTAL_STEPS - 1) { _step++; renderStep(1); } }
  function goPrev() { if (_step > 0) { _step--; renderStep(-1); } }

  /* ─── Finish ─── */
  function finish() {
    if (!window.storage) return;

    const existing = window.storage.getAll();
    existing.profile = {
      name: _data.name,
      onboardingDone: true,
      curriculum: {
        stage: _data.curriculum.stage,
        grade: _data.curriculum.grade,
        system: _data.curriculum.system,
        track: _data.curriculum.track,
        elective: _data.curriculum.elective,
        term: _data.curriculum.term,
      },
    };
    existing.subjects    = _data.subjects;
    existing.schedule    = _data.schedule;

    // Promote onboarding private lessons into the canonical `lessons` array so
    // every screen (management, scheduler, notifications, dashboard) sees them.
    // Keep `privateLessons` for backward compatibility with older backups.
    const privateLessons = _data.privateLessons || [];
    const existingLessons = existing.lessons || [];
    const promoted = privateLessons.map(lesson => {
      const match = (_data.subjects || []).find(subject =>
        subject.id === lesson.subjectId ||
        (subject.name && lesson.name &&
          subject.name.trim().toLowerCase() === lesson.name.trim().toLowerCase()));
      return {
        ...lesson,
        type: 'private',
        name: lesson.name,
        subjectId: match ? match.id : '',
        subject: match ? match.id : lesson.name,
      };
    });
    existing.lessons = [...existingLessons, ...promoted];
    // Clear the legacy array now that everything lives in `lessons`, otherwise
    // deleted/edited lessons would resurface from stale copies.
    existing.privateLessons = [];
    existing.hobbies     = _data.hobbies;
    if (existing.settings) existing.settings.lang = _data.lang;

    window.storage.saveAll(existing);
    document.body.classList.remove('onboarding-active');
    if (window.app && typeof window.app.setupShell === 'function') {
      window.app.setupShell();
    }
    if (window.state) window.state.navigate('dashboard');
  }

  /* ─── Main render ─── */
  function render() {
    _step = 0;

    document.body.classList.add('onboarding-active');

    const app = document.getElementById('app');
    if (!app) return;

    app.innerHTML = `
      <div class="min-h-screen bg-brown-50 dark:bg-brown-900 flex items-center justify-center p-4">
        <div class="w-full max-w-lg">
          <div id="ob-step-container"
               class="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 sm:p-7 transition-all duration-150"
               style="will-change:transform,opacity;">
            <!-- Step content injected here -->
          </div>
        </div>
      </div>`;

    renderStep(1);
  }

  /* ─── Export ─── */
  window.onboardingUI = { render, _updateRecurrenceDate, _toggleWeekday };
})();
