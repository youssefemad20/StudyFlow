// Settings Page UI
// Exports: window.settingsUI

(function () {
  'use strict';

  function t(key, vars) {
    return (window.i18n && window.i18n.t(key, vars)) || key;
  }

  function escHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg, type) {
    if (window.components && components.showToast) {
      components.showToast(msg, type);
    } else {
      const tc = document.getElementById('toast-container');
      if (tc) {
        const div = document.createElement('div');
        div.className = 'fixed bottom-6 end-6 bg-primary text-white px-5 py-3 rounded-lg shadow-lg z-50';
        div.textContent = msg;
        tc.appendChild(div);
        setTimeout(() => div.remove(), 3000);
      }
    }
  }

  function lang() {
    return (window.i18n && window.i18n.getCurrentLang()) || document.documentElement.lang || 'en';
  }

  function loadDemoData() {
    if (window.storage && typeof window.storage.loadDemoData === 'function') {
      window.storage.loadDemoData();
    }
    showToast(t('settings.toastDemoLoaded'), 'success');
    setTimeout(() => {
      if (window.state) window.state.navigate('dashboard');
    }, 400);
  }

  function exportData() {
    if (!window.storage) return;
    const data = storage.getAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href     = url;
    a.download = `studyflow-backup-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast(t('toast_exported'), 'success');
  }

  function importData(file) {
    if (!file || !window.storage) return;
    const reader = new FileReader();
    reader.onload = e => {
      try {
        const data = JSON.parse(e.target.result);
        storage.saveAll(data);
        showToast(t('toast_imported'), 'success');
        render();
      } catch {
        showToast(t('settings.toastImportInvalid'), 'error');
      }
    };
    reader.readAsText(file);
  }

  function closeModal() {
    const mc = document.getElementById('modal-container');
    if (mc) { mc.innerHTML = ''; mc.classList.add('hidden'); }
  }

  function openEditSubjectModal(subjectId) {
    const subjects  = (window.storage && storage.get('subjects')) || [];
    const subj      = subjects.find(s => s.id === subjectId);
    if (!subj) return;
    let selectedColor = subj.color || 'var(--color-primary)';

    const mc = document.getElementById('modal-container');
    if (!mc) return;

    mc.innerHTML = `
      <div class="fixed inset-0 bg-black/50 z-[900] flex items-center justify-center p-4" id="edit-subj-overlay">
        <div class="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 w-full max-w-sm">
          <h3 class="text-lg font-bold text-gray-800 dark:text-gray-100 mb-4">${t('settings_edit_subject')}</h3>
          <label class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">${t('settings_subject_name')}</label>
          <input id="edit-subj-name" type="text" value="${escHtml(subj.name)}"
            class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 mb-3 text-sm bg-white dark:bg-gray-700 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"/>
          <label class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">${t('settings_subject_color')}</label>
          <div id="edit-subj-color-picker" class="mb-4"></div>
          <div class="flex gap-3 justify-end">
            <button id="edit-subj-cancel"
              class="px-4 py-2 text-sm bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors">
              ${t('btn_cancel')}
            </button>
            <button id="edit-subj-save"
              class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400">
              ${t('btn_save')}
            </button>
          </div>
        </div>
      </div>
    `;
    mc.classList.remove('hidden');
    window.components.colorPicker('edit-subj-color-picker', selectedColor, color => { selectedColor = color; });

    document.getElementById('edit-subj-cancel')?.addEventListener('click', closeModal);
    document.getElementById('edit-subj-overlay')?.addEventListener('click', e => {
      if (e.target.id === 'edit-subj-overlay') closeModal();
    });
    document.getElementById('edit-subj-save')?.addEventListener('click', () => {
      const newName  = document.getElementById('edit-subj-name').value.trim();
      const newColor = selectedColor;
      if (!newName) { showToast(t('settings.subjectNameRequired'), 'error'); return; }
      const updated = subjects.map(s => s.id === subjectId ? { ...s, name: newName, color: newColor } : s);
      storage.set('subjects', updated);
      closeModal();
      render();
      showToast(t('settings.toastSubjectUpdated'), 'success');
    });
  }

  function getCurriculumFromProfile(profile) {
    const c = (profile && profile.curriculum) || {};
    return {
      stage: c.stage || null,
      grade: c.grade != null ? Number(c.grade) : null,
      system: c.system || null,
      track: c.track || null,
      elective: c.elective || null,
      term: c.term != null ? Number(c.term) : null,
    };
  }

  let _draftCurriculum = null;

  function curriculumFieldsHtml(selection) {
    const cur = window.curriculum;
    if (!cur) return `<p class="text-sm text-red-500">${t('curriculum.unavailable')}</p>`;

    const L = lang() === 'ar' ? 'ar' : 'en';
    const stages = cur.getStages();
    const systems = cur.getSystems();
    const grades = selection.stage ? cur.getGrades(selection.stage) : [];
    const tracks = cur.getTracks(selection.stage, selection.grade);
    const terms = cur.getTerms();
    const needsTrack = cur.trackRequired(selection.stage, selection.grade);
    const electives = (cur.getElectives && cur.getElectives(selection.stage, selection.grade, selection.track)) || [];
    const optLabel = item => (L === 'ar' ? item.ar : item.en);

    return `
      <div class="space-y-3" id="settings-curriculum-fields">
        <div>
          <label for="set-stage" class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">${t('curriculum.stage')}</label>
          <select id="set-stage" class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200">
            <option value="">${t('curriculum.selectStage')}</option>
            ${stages.map(s => `<option value="${s.id}" ${selection.stage === s.id ? 'selected' : ''}>${optLabel(s)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="set-grade" class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">${t('curriculum.grade')}</label>
          <select id="set-grade" ${grades.length ? '' : 'disabled'} class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 disabled:opacity-50">
            <option value="">${t('curriculum.selectGrade')}</option>
            ${grades.map(g => `<option value="${g}" ${Number(selection.grade) === g ? 'selected' : ''}>${t('curriculum.gradeN', { n: g })}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">${t('curriculum.system')}</label>
          <div class="flex gap-2">
            ${systems.map(sys => `
              <button type="button" data-set-system="${sys.id}" class="set-system-btn flex-1 py-2 rounded-lg border text-sm font-medium transition-colors
                ${selection.system === sys.id ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600'}">
                ${optLabel(sys)}
              </button>`).join('')}
          </div>
        </div>
        <div id="set-track-wrap" class="${needsTrack ? '' : 'hidden'}">
          <label for="set-track" class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">${t('curriculum.track')}</label>
          <select id="set-track" class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200">
            <option value="">${t('curriculum.selectTrack')}</option>
            ${tracks.map(tr => `<option value="${tr.id}" ${selection.track === tr.id ? 'selected' : ''}>${optLabel(tr)}</option>`).join('')}
          </select>
        </div>
        ${electives.length > 0 ? `
        <div id="set-elective-wrap">
          <label for="set-elective" class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">
            مادة التخصص الاختيارية لهذا المسار
          </label>
          <select id="set-elective" class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200">
            <option value="">— اختر مادة التخصص من بين المادتين —</option>
            ${electives.map(el => `<option value="${el.id}" ${selection.elective === el.id ? 'selected' : ''}>${optLabel(el)}</option>`).join('')}
          </select>
        </div>` : ''}
        ${!needsTrack && Number(selection.grade) === 1 ? `
        <div class="p-2.5 bg-gray-50 dark:bg-gray-700/50 rounded-lg text-xs text-gray-500 dark:text-gray-400 flex items-center justify-between">
          <span>${t('curriculum.track')}:</span>
          <span class="font-medium text-gray-700 dark:text-gray-300 bg-gray-200 dark:bg-gray-600 px-2 py-0.5 rounded">لم يتم التحديد بعد (سنة تمهيدية عامة)</span>
        </div>` : ''}
        <div>
          <label for="set-term" class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">${t('curriculum.term')} <span class="text-xs text-gray-400">(${t('curriculum.optional')})</span></label>
          <select id="set-term" class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200">
            <option value="">${t('curriculum.selectTerm')}</option>
            ${terms.map(tm => `<option value="${tm.id}" ${Number(selection.term) === tm.id ? 'selected' : ''}>${optLabel(tm)}</option>`).join('')}
          </select>
        </div>
        <button id="set-curriculum-save" type="button"
          class="w-full py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-medium transition-colors">
          ${t('curriculum.apply')}
        </button>
      </div>`;
  }

  function refreshCurriculumSection() {
    const host = document.getElementById('settings-curriculum-host');
    if (!host || !_draftCurriculum) return;
    host.innerHTML = curriculumFieldsHtml(_draftCurriculum);
    bindCurriculumSection();
  }

  function bindCurriculumSection() {
    const stageEl = document.getElementById('set-stage');
    const gradeEl = document.getElementById('set-grade');
    const trackEl = document.getElementById('set-track');
    const electiveEl = document.getElementById('set-elective');
    const termEl = document.getElementById('set-term');

    stageEl?.addEventListener('change', () => {
      _draftCurriculum.stage = stageEl.value || null;
      _draftCurriculum.grade = null;
      _draftCurriculum.track = null;
      _draftCurriculum.elective = null;
      refreshCurriculumSection();
    });
    gradeEl?.addEventListener('change', () => {
      _draftCurriculum.grade = gradeEl.value ? Number(gradeEl.value) : null;
      _draftCurriculum.track = null;
      _draftCurriculum.elective = null;
      refreshCurriculumSection();
    });
    const settingsCurrHost = document.getElementById('settings-curriculum-host');
    (settingsCurrHost || document).querySelectorAll('.set-system-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        _draftCurriculum.system = btn.getAttribute('data-set-system');
        refreshCurriculumSection();
      });
    });
    trackEl?.addEventListener('change', () => {
      _draftCurriculum.track = trackEl.value || null;
      _draftCurriculum.elective = null;
      refreshCurriculumSection();
    });
    electiveEl?.addEventListener('change', () => {
      _draftCurriculum.elective = electiveEl.value || null;
    });
    termEl?.addEventListener('change', () => {
      _draftCurriculum.term = termEl.value ? Number(termEl.value) : null;
    });

    document.getElementById('set-curriculum-save')?.addEventListener('click', () => {
      const cur = window.curriculum;
      if (!cur) return;
      const selection = { ..._draftCurriculum };
      const result = cur.validateSelection(selection);
      if (!result.ok) {
        showToast(t(result.errorKey), 'error');
        return;
      }
      const profile = (window.storage && storage.get('profile')) || {};
      profile.curriculum = {
        stage: selection.stage,
        grade: selection.grade,
        system: selection.system,
        track: cur.trackRequired(selection.stage, selection.grade) ? selection.track : null,
        elective: selection.elective || null,
        term: selection.term,
      };
      storage.set('profile', profile);

      const existing = (window.storage && storage.get('subjects')) || [];
      const auto = cur.resolveSubjects(selection);
      const merged = cur.mergeSubjects(existing, auto);
      storage.set('subjects', merged);
      showToast(t('curriculum.toastApplied'), 'success');
      if (window.components && typeof window.components.buildSubjectMap === 'function') {
        window.components.buildSubjectMap();
      }
      render();
    });
  }

  function render() {
    const container = document.getElementById('main-content');
    if (!container) return;

    const settings = (window.storage && storage.get('settings')) || {};
    const profile  = (window.storage && storage.get('profile')) || {};
    const subjects  = (window.storage && storage.get('subjects')) || [];

    const isDark = document.documentElement.classList.contains('dark');

    const pomWork  = settings.pomodoroWork  || 25;
    const pomBreak = settings.pomodoroBreak || 5;
    const notifEnabled = !!settings.notificationsEnabled;

    _draftCurriculum = getCurriculumFromProfile(profile);

    const subjectsHtml = subjects.length === 0
      ? `<p class="text-sm text-gray-400 dark:text-gray-500 italic py-2">${t('settings.noSubjects')}</p>`
      : subjects.map(s => {
          const label = (window.curriculum && window.curriculum.subjectDisplayName(s, lang())) || s.name;
          const badge = s.source === 'auto'
            ? `<span class="text-[10px] px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600">${t('curriculum.auto')}</span>`
            : '';
          return `
          <div class="flex items-center gap-3 py-2 border-b border-gray-100 dark:border-gray-700 last:border-0">
            <span class="w-4 h-4 rounded-full flex-shrink-0" style="background:${escHtml(s.color || 'var(--color-primary)')}"></span>
            <span class="flex-1 text-sm font-medium text-gray-700 dark:text-gray-200">${escHtml(label)}</span>
            ${badge}
            <button data-edit-subj="${escHtml(s.id)}"
              class="text-xs text-indigo-500 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-200 px-2 py-1 rounded transition-colors">
              ${t('btn_edit')}
            </button>
            <button data-del-subj="${escHtml(s.id)}"
              class="text-xs text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300 px-2 py-1 rounded transition-colors">
              ${t('btn_delete')}
            </button>
          </div>
        `;
        }).join('');
    let newSubjectColor = 'var(--color-primary)';

    container.innerHTML = `
      <div class="max-w-lg mx-auto px-4 py-6 space-y-5">
        <div class="flex items-center gap-3 mb-2">
          <span class="text-3xl">⚙️</span>
          <h1 class="text-2xl font-bold text-gray-800 dark:text-gray-100">${t('settings_title')}</h1>
        </div>

        <div class="card space-y-3">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200">👤 ${t('settings.profile')}</h2>
          <div>
            <label class="block text-sm font-medium text-gray-600 dark:text-gray-300 mb-1">${t('settings.yourName')}</label>
            <input id="settings-name" type="text" value="${escHtml(profile.name || '')}"
              placeholder="${t('onboarding.namePlaceholder')}"
              class="w-full border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"/>
          </div>
        </div>

        <div class="card space-y-3">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200">🎓 ${t('curriculum.title')}</h2>
          <p class="text-xs text-gray-500 dark:text-gray-400">${t('curriculum.settingsHint')}</p>
          <div id="settings-curriculum-host">
            ${curriculumFieldsHtml(_draftCurriculum)}
          </div>
        </div>

        <div class="card space-y-3">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200">🎨 ${t('settings.appearance')}</h2>
          <div class="flex items-center justify-between">
            <span class="text-sm text-gray-600 dark:text-gray-300">${t('settings_theme')}</span>
            <div class="flex gap-2">
              <button data-theme="light"
                class="px-4 py-1.5 text-sm rounded-full border transition-colors ${!isDark ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:border-indigo-400'}">
                ☀️ ${t('settings_theme_light')}
              </button>
              <button data-theme="dark"
                class="px-4 py-1.5 text-sm rounded-full border transition-colors ${isDark ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 border-gray-300 dark:border-gray-600 hover:border-indigo-400'}">
                🌙 ${t('settings_theme_dark')}
              </button>
            </div>
          </div>
        </div>

        <div class="card space-y-3">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200">📚 ${t('settings_subjects')}</h2>
          <div id="subjects-list">
            ${subjectsHtml}
          </div>
          <div class="pt-2 border-t border-gray-100 dark:border-gray-700">
            <p class="text-sm font-medium text-gray-600 dark:text-gray-300 mb-2">${t('settings_add_subject')}</p>
            <div class="flex gap-2 items-center">
              <input id="new-subj-name" type="text" placeholder="${t('settings_subject_name_ph')}"
                class="flex-1 border border-gray-200 dark:border-gray-600 rounded-lg px-3 py-2 text-sm bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-200 focus:outline-none focus:ring-2 focus:ring-indigo-400"/>
              <div id="new-subj-color-picker" class="flex-shrink-0"></div>
              <button id="add-subj-btn"
                class="px-4 py-2 text-sm bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors font-medium focus:outline-none focus:ring-2 focus:ring-indigo-400">
                ${t('btn_add')}
              </button>
            </div>
          </div>
        </div>

        <div class="card space-y-4">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200">⏱️ ${t('settings_pomodoro')}</h2>
          <div class="flex items-center justify-between">
            <span class="text-sm text-gray-600 dark:text-gray-300">${t('settings_work_duration')}</span>
            <div class="flex items-center gap-3">
              <button data-pom-adj="work" data-dir="-1" aria-label="${t('settings_decrease')} ${t('settings_work_duration')}"
                class="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-lg font-bold transition-colors">−</button>
              <span id="pom-work-val" class="text-sm font-mono font-bold w-16 text-center text-gray-800 dark:text-gray-100">${pomWork} ${t('lbl_minutes')}</span>
              <button data-pom-adj="work" data-dir="1" aria-label="${t('settings_increase')} ${t('settings_work_duration')}"
                class="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-lg font-bold transition-colors">+</button>
            </div>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-sm text-gray-600 dark:text-gray-300">${t('settings_break_duration')}</span>
            <div class="flex items-center gap-3">
              <button data-pom-adj="break" data-dir="-1" aria-label="${t('settings_decrease')} ${t('settings_break_duration')}"
                class="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-lg font-bold transition-colors">−</button>
              <span id="pom-break-val" class="text-sm font-mono font-bold w-16 text-center text-gray-800 dark:text-gray-100">${pomBreak} ${t('lbl_minutes')}</span>
              <button data-pom-adj="break" data-dir="1" aria-label="${t('settings_increase')} ${t('settings_break_duration')}"
                class="w-8 h-8 flex items-center justify-center rounded-full bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-lg font-bold transition-colors">+</button>
            </div>
          </div>
        </div>

        <div class="card space-y-3">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200">🔔 ${t('settings_notifications')}</h2>
          <div class="flex items-center justify-between">
            <span class="text-sm text-gray-600 dark:text-gray-300">${t('settings_notif_enable')}</span>
            <label class="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" id="settings-notif-toggle" class="sr-only peer" aria-label="${t('settings_notif_enable')}" ${notifEnabled ? 'checked' : ''}/>
              <div class="w-11 h-6 bg-gray-200 dark:bg-gray-700 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-indigo-400 rounded-full peer peer-checked:bg-indigo-600 after:content-[''] after:absolute after:top-0.5 after:start-0.5 after:bg-white after:border after:border-gray-300 after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5 rtl:peer-checked:after:-translate-x-5"></div>
            </label>
          </div>
          <button id="settings-notif-request"
            class="text-sm text-indigo-600 dark:text-indigo-400 hover:underline focus:outline-none">
            🔑 ${t('settings.requestPermission')}
          </button>
        </div>

        <div class="card space-y-3">
          <h2 class="text-base font-semibold text-gray-700 dark:text-gray-200">💾 ${t('settings_data')}</h2>
          <div class="grid grid-cols-2 gap-3">
            <button id="settings-export"
              class="py-2 px-3 text-sm bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 rounded-lg font-medium transition-colors border border-indigo-200 dark:border-indigo-700">
              📤 ${t('settings_export')}
            </button>
            <label class="py-2 px-3 text-sm bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300 rounded-lg font-medium transition-colors border border-indigo-200 dark:border-indigo-700 text-center cursor-pointer">
              📥 ${t('settings_import')}
              <input id="settings-import" type="file" accept=".json" class="sr-only"/>
            </label>
            <button id="settings-demo"
              class="py-2 px-3 text-sm bg-green-50 dark:bg-green-900/30 hover:bg-green-100 dark:hover:bg-green-900/50 text-green-800 dark:text-green-300 rounded-lg font-medium transition-colors border border-green-200 dark:border-green-700">
              🧪 ${t('settings_demo_data')}
            </button>
            <button id="settings-reset"
              class="py-2 px-3 text-sm bg-red-50 dark:bg-red-900/30 hover:bg-red-100 dark:hover:bg-red-900/50 text-red-700 dark:text-red-300 rounded-lg font-medium transition-colors border border-red-200 dark:border-red-700">
              🗑️ ${t('settings_reset')}
            </button>
          </div>
          <p class="text-xs text-gray-400 dark:text-gray-500">${t('settings.dataHint')}</p>
        </div>
      </div>
      <div id="settings-reset-modal" class="fixed inset-0 z-[900] hidden items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="settings-reset-title">
        <div class="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl dark:bg-gray-900">
          <h2 id="settings-reset-title" class="mb-2 text-lg font-bold text-gray-900 dark:text-gray-100">${t('settings_reset_confirm')}</h2>
          <p class="mb-3 text-sm text-gray-600 dark:text-gray-300">${t('settings.resetPrompt')}</p>
          <input id="settings-reset-input" type="text" autocomplete="off" class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm dark:border-gray-600" aria-label="${t('settings.resetPrompt')}" />
          <p id="settings-reset-error" class="mt-2 hidden text-sm text-red-600 dark:text-red-400" role="alert"></p>
          <div class="mt-5 flex gap-3">
            <button id="settings-reset-confirm" class="flex-1 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700">${t('settings_reset')}</button>
            <button id="settings-reset-cancel" class="flex-1 rounded-lg border px-4 py-2 text-sm hover:bg-gray-50 dark:border-gray-600 dark:hover:bg-gray-800">${t('cancel')}</button>
          </div>
        </div>
      </div>
    `;

    if (window.components && window.components.colorPicker) {
      window.components.colorPicker('new-subj-color-picker', newSubjectColor, color => { newSubjectColor = color; });
    }
    if (window.curriculum) bindCurriculumSection();

    const nameInput = document.getElementById('settings-name');
    if (nameInput) {
      nameInput.addEventListener('change', () => {
        const prof = (window.storage && storage.get('profile')) || {};
        prof.name = nameInput.value.trim();
        storage.set('profile', prof);
        showToast(t('settings.toastNameSaved'), 'success');
      });
    }

    container.querySelectorAll('[data-theme]').forEach(btn => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.theme;
        document.documentElement.classList.toggle('dark', theme === 'dark');
        const s = storage.get('settings') || {};
        s.theme = theme;
        storage.set('settings', s);
        showToast(theme === 'dark' ? t('settings.toastDark') : t('settings.toastLight'), 'success');
        render();
      });
    });

    container.querySelectorAll('[data-edit-subj]').forEach(btn => {
      btn.addEventListener('click', () => openEditSubjectModal(btn.dataset.editSubj));
    });
    container.querySelectorAll('[data-del-subj]').forEach(btn => {
      btn.addEventListener('click', async () => {
        const ok = await window.components.showConfirm({
          title: t('confirmDelete') || 'Delete',
          message: t('settings.confirmDeleteSubject'),
        });
        if (!ok) return;
        const subjs = storage.get('subjects').filter(s => s.id !== btn.dataset.delSubj);
        storage.set('subjects', subjs);
        showToast(t('settings.toastSubjectDeleted'), 'success');
        render();
      });
    });

    document.getElementById('add-subj-btn').addEventListener('click', () => {
      const name  = document.getElementById('new-subj-name').value.trim();
      const color = newSubjectColor;
      if (!name) { showToast(t('settings.subjectNameRequired'), 'error'); return; }
      const subjs = (window.storage && storage.get('subjects')) || [];
      subjs.push({ id: Date.now().toString(), name, nameAr: name, color, notes: '', source: 'manual' });
      storage.set('subjects', subjs);
      showToast(t('settings.toastSubjectAdded'), 'success');
      render();
    });

    container.querySelectorAll('[data-pom-adj]').forEach(btn => {
      btn.addEventListener('click', () => {
        const type = btn.dataset.pomAdj;
        const dir  = parseInt(btn.dataset.dir, 10);
        const s    = (window.storage && storage.get('settings')) || {};
        if (type === 'work') {
          s.pomodoroWork = Math.max(1, Math.min(90, (s.pomodoroWork || 25) + dir));
          document.getElementById('pom-work-val').textContent = `${s.pomodoroWork} ${t('lbl_minutes')}`;
        } else {
          s.pomodoroBreak = Math.max(1, Math.min(30, (s.pomodoroBreak || 5) + dir));
          document.getElementById('pom-break-val').textContent = `${s.pomodoroBreak} ${t('lbl_minutes')}`;
        }
        storage.set('settings', s);
      });
    });

    document.getElementById('settings-notif-toggle').addEventListener('change', e => {
      const s = (window.storage && storage.get('settings')) || {};
      s.notificationsEnabled = e.target.checked;
      storage.set('settings', s);
      showToast(e.target.checked ? t('settings.toastNotifOn') : t('settings.toastNotifOff'), 'info');
    });

    document.getElementById('settings-notif-request').addEventListener('click', () => {
      if ('Notification' in window) {
        Notification.requestPermission().then(perm => {
          showToast(perm === 'granted' ? t('settings.toastPermGranted') : t('settings.toastPermDenied'), perm === 'granted' ? 'success' : 'error');
        });
      } else {
        showToast(t('settings.toastNotifUnsupported'), 'warning');
      }
    });

    document.getElementById('settings-export').addEventListener('click', exportData);

    document.getElementById('settings-import').addEventListener('change', e => {
      const file = e.target.files[0];
      if (file) importData(file);
    });

    document.getElementById('settings-demo').addEventListener('click', loadDemoData);

    const resetModal = document.getElementById('settings-reset-modal');
    const resetInput = document.getElementById('settings-reset-input');
    const closeResetModal = () => {
      resetModal.classList.add('hidden');
      resetModal.classList.remove('flex');
    };
    document.getElementById('settings-reset').addEventListener('click', () => {
      resetInput.value = '';
      document.getElementById('settings-reset-error').classList.add('hidden');
      resetModal.classList.remove('hidden');
      resetModal.classList.add('flex');
      resetInput.focus();
    });
    document.getElementById('settings-reset-cancel').addEventListener('click', closeResetModal);
    resetModal.addEventListener('click', event => {
      if (event.target === resetModal) closeResetModal();
    });
    resetInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') document.getElementById('settings-reset-confirm').click();
      if (event.key === 'Escape') closeResetModal();
    });
    document.getElementById('settings-reset-confirm').addEventListener('click', () => {
      const error = document.getElementById('settings-reset-error');
      if (resetInput.value !== 'RESET') {
        error.textContent = t('settings.toastResetCancelled');
        error.classList.remove('hidden');
        resetInput.focus();
        return;
      }
      try {
        if (!window.storage || typeof window.storage.resetData !== 'function') {
          throw new Error('Storage reset is unavailable.');
        }
        window.storage.resetData();
        closeResetModal();
        showToast(t('settings.toastReset'), 'success');
        setTimeout(() => location.reload(), 1200);
      } catch (error) {
        console.error('[settings] Data reset failed:', error);
        document.getElementById('settings-reset-error').textContent = t('settings.toastResetError');
        document.getElementById('settings-reset-error').classList.remove('hidden');
      }
    });
  }

  window.settingsUI = { render };
})();
