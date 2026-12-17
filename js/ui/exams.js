/**
 * StudyFlow – Exams & Smart Study Planner UI Module
 * window.examsUI
 */
(function () {
  'use strict';

  let _previewSessions = null;
  let _isGeneratingPlan = false;

  function t(key, vars) {
    if (window.i18n && typeof window.i18n.t === 'function') {
      return window.i18n.t(key, vars);
    }
    return key;
  }

  function getDaysDiff(targetDateStr) {
    const today = localDateString(new Date());
    return dateSerial(targetDateStr) - dateSerial(today);
  }

  function localDateString(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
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

  function isPastExam(date, time) {
    const targetDay = dateSerial(date);
    if (!Number.isFinite(targetDay)) return true;
    const todayDay = dateSerial(localDateString(new Date()));
    if (targetDay < todayDay) return true;
    if (targetDay > todayDay || !time) return false;
    const match = /^(\d{2}):(\d{2})$/.exec(time);
    if (!match) return true;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return true;
    const now = new Date();
    return hour * 60 + minute <= now.getHours() * 60 + now.getMinutes();
  }

  function getSessionDuration(session) {
    const storedDuration = Number(session.durationMinutes);
    if (Number.isFinite(storedDuration) && storedDuration > 0) return Math.round(storedDuration);
    const minutes = value => {
      const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || '');
      return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
    };
    const duration = minutes(session.end) - minutes(session.start);
    return Number.isFinite(duration) ? Math.max(0, duration) : 0;
  }

  function isExamsPageActive() {
    return !window.state ||
      typeof window.state.getCurrentPage !== 'function' ||
      window.state.getCurrentPage() === 'exams';
  }

  function hasDuplicateExam(exams, candidate, excludeId) {
    return exams.some(exam => exam.id !== excludeId && exam.subjectId === candidate.subjectId && exam.date === candidate.date && (exam.time || '') === candidate.time);
  }

  function isExamDone(exam) {
    if (!exam) return false;
    if (exam.done === true) return true;
    if (exam.done === false) return false;
    return isPastExam(exam.date, exam.time);
  }

  function getCountdownBadge(examOrDateStr) {
    const exam = typeof examOrDateStr === 'object' && examOrDateStr !== null
      ? examOrDateStr
      : { date: examOrDateStr };
    const diff = getDaysDiff(exam.date);
    if (isExamDone(exam)) {
      return {
        text: `✓ ${t('exams.doneBadge') || t('exams_passed')}`,
        colorClass: 'exam-done-badge font-bold',
        diff,
        isDone: true,
      };
    }
    if (diff < 0) {
      return {
        text: `✓ ${t('exams.doneBadge') || t('exams_passed')}`,
        colorClass: 'exam-done-badge font-bold',
        diff,
        isDone: true,
      };
    }
    if (diff === 0) {
      return {
        text: `⚡ ${t('exams_today')}`,
        colorClass: 'bg-red-500 text-white font-bold animate-pulse',
        diff,
      };
    }
    if (diff === 1) {
      return {
        text: `⏳ ${t('exams_tomorrow')}`,
        colorClass: 'bg-red-100 text-red-700 dark:bg-red-900/60 dark:text-red-300 font-semibold',
        diff,
      };
    }
    if (diff <= 3) {
      return {
        text: `🔥 ${t('exams_days_away', { n: diff })}`,
        colorClass: 'bg-orange-100 text-orange-700 dark:bg-orange-900/60 dark:text-orange-300 font-semibold',
        diff,
      };
    }
    if (diff <= 7) {
      return {
        text: `📅 ${t('exams_days_away', { n: diff })}`,
        colorClass: 'bg-[var(--color-secondary-light)] text-[rgb(var(--warm-orange-800))] dark:bg-[var(--bg-muted)] dark:text-[var(--color-secondary)] border border-[var(--color-secondary-border)] dark:border-[var(--color-secondary-hover)]',
        diff,
      };
    }
    return {
      text: `🗓️ ${t('exams_days_away', { n: diff })}`,
      colorClass: 'bg-[var(--bg-muted)] text-[var(--text-muted)] dark:bg-[var(--bg-muted)] dark:text-[var(--text-muted)] border border-[var(--border-color)] dark:border-[var(--border-color)]',
      diff,
    };
  }

  function renderStars(importance) {
    const num = Math.max(1, Math.min(3, Number(importance) || 1));
    const labels = [t('exams_importance_low'), t('exams_importance_mid'), t('exams_importance_high')];
    return `
      <span class="exam-importance importance-${num}">${t('exams.importanceLabel')}: ${labels[num - 1]}</span>
    `;
  }

  /**
   * Main render function
   */
  function render(options = {}) {
    const main = document.getElementById('main-content');
    if (!main) return;

    const data = (window.storage && window.storage.getAll()) || {};
    const exams = [...(data.exams || [])].sort((a, b) => {
      const aDone = isExamDone(a) ? 1 : 0;
      const bDone = isExamDone(b) ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return new Date(a.date) - new Date(b.date);
    });
    const studySessions = data.studySessions || [];
    const subjects = data.subjects || [];
    const lang = (window.i18n && i18n.currentLang) || 'en';

    let html = `
      <div class="exams-page p-4 sm:p-6 max-w-5xl mx-auto space-y-6">
        <!-- Header -->
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 class="text-2xl sm:text-3xl font-extrabold text-gray-900 dark:text-white flex items-center gap-2">
              <span>🎯</span>
              <span>${t('exams_title')}</span>
            </h1>
            <p class="text-sm text-gray-500 dark:text-gray-400 mt-1">
              ${t('exams.subtitle')}
            </p>
          </div>
          <div class="flex items-center gap-2">
            <button id="btn-add-exam"
              class="btn-primary inline-flex items-center justify-center gap-2">
              ${window.components ? window.components.icon('plus', 18) : ''}
              <span>${t('exams_add')}</span>
            </button>
          </div>
        </div>

        <!-- Exam Countdown Cards Grid -->
        <div>
          <h2 class="text-base font-bold font-display text-[var(--text-base)] dark:text-[var(--color-cream)] mb-3 flex items-center gap-2">
            <span>📅</span>
            <span>${t('exams_countdown_label')} (${exams.length})</span>
          </h2>
    `;

    if (exams.length === 0) {
      html += `
        <div class="bg-white dark:bg-[var(--bg-surface)] rounded-lg border border-[var(--border-color)] p-8 text-center">
          <div class="text-4xl mb-3">🎉</div>
          <p class="text-[var(--text-base)] dark:text-[var(--color-cream)] font-semibold mb-1">${t('exams_empty')}</p>
          <p class="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)] max-w-sm mx-auto mb-4">
            ${t('exams.emptyHint')}
          </p>
          <button id="btn-add-exam-empty" class="btn-primary">
            ${window.components ? window.components.icon('plus', 18) : ''} ${t('exams_add')}
          </button>
        </div>
      `;
    } else {
      html += `<div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">`;
      exams.forEach(exam => {
        const subject = subjects.find(s => s.id === exam.subjectId) || {
          name: exam.subject || exam.title || t('tasks_no_subject'),
          color: 'var(--color-primary)'
        };
        const subjName = (window.curriculum && window.curriculum.subjectDisplayName(subject, lang)) || subject.name;
        const badge = getCountdownBadge(exam);
        const done = Boolean(badge.isDone);
        const formattedDate = window.components ? window.components.formatDate(exam.date) : exam.date;

        html += `
          <div class="exam-card ${done ? 'exam-card-done' : ''} bg-white dark:bg-[var(--bg-surface)] rounded-lg p-4 sm:p-5 border border-[var(--border-color)] relative flex flex-col justify-between group">
            <div>
              <!-- Top row: subject pill + countdown badge -->
              <div class="flex items-start justify-between gap-2 mb-4">
                <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-sm font-semibold text-white ${done ? 'line-through opacity-85' : ''}"
                      style="background-color: color-mix(in srgb, ${subject.color} 62%, #000)">
                  ${done ? '<span>✓</span>' : ''}
                  <span>${subjName}</span>
                </span>
                <span class="exam-countdown inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold ${badge.colorClass}">
                  ${badge.text}
                </span>
              </div>

              <!-- Date & Location -->
              <div class="space-y-1 mb-3">
                <div class="text-sm font-bold font-display text-[var(--text-base)] dark:text-[var(--color-cream)] flex items-center gap-2 ${done ? 'opacity-80' : ''}">
                  <span>🗓️</span>
                  <span>${formattedDate}</span>
                  ${exam.time ? `<span class="text-xs font-normal text-[var(--text-muted)] dark:text-[var(--text-muted)]">⏰ ${window.components.formatTime(exam.time)}</span>` : ''}
                </div>
                ${exam.location ? `
                  <div class="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)] flex items-center gap-1.5">
                    <span>📍</span>
                    <span>${window.components && window.components.escapeHtml ? window.components.escapeHtml(exam.location) : exam.location}</span>
                  </div>
                ` : ''}
              </div>

              <!-- Importance -->
              <div class="mb-4">
                ${renderStars(exam.importance)}
              </div>

              <!-- Notes -->
              ${exam.notes ? `
                <p class="text-xs text-[var(--text-muted)] bg-[var(--bg-muted)] rounded-md p-2.5 border border-[var(--border-color)] line-clamp-2">
                  📝 ${window.components && window.components.escapeHtml ? window.components.escapeHtml(exam.notes) : exam.notes}
                </p>
              ` : ''}
            </div>

            <!-- Card Actions -->
            <div class="flex flex-wrap items-center justify-between gap-2 pt-3 mt-3 border-t border-[var(--border-color)]">
              <button data-toggle-exam-done="${exam.id}"
                class="${done ? 'btn-secondary' : 'exam-done-btn'}"
                title="${done ? (t('exams.markUndone') || 'Reopen') : (t('exams.markDone') || 'Mark as done')}">
                ${done ? `↺ ${t('exams.markUndone') || 'إعادة فتح'}` : `✓ ${t('exams.markDone') || 'تم الاختبار'}`}
              </button>
              <div class="flex items-center gap-2">
                <button data-edit-exam="${exam.id}"
                  class="btn-secondary">
                  ${t('btn_edit')}
                </button>
                <button data-delete-exam="${exam.id}"
                  class="btn-danger">
                  ${t('btn_delete')}
                </button>
              </div>
            </div>
          </div>
        `;
      });
      html += `</div>`;
    }

    html += `</div>`; // Close exam list

    // ──────────────── Smart Study Planner Section ────────────────
    const generatedSessions = _previewSessions || studySessions.filter(s => s.isGenerated);
    const hasGenerated = generatedSessions.length > 0;

    html += `
      <div class="bg-white dark:bg-[var(--bg-surface)] rounded-xl p-5 sm:p-6 border border-[var(--border-color)] dark:border-[var(--border-color)] shadow-xs space-y-5">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-[var(--color-primary-light)] text-[var(--color-primary)] dark:bg-[var(--bg-muted)] dark:text-[var(--color-cream)] border border-[var(--color-primary-border)] dark:border-[var(--color-primary-border)] mb-2">
              <span>${t('exams.studyPlan')}</span>
            </div>
            <h2 class="text-xl font-bold font-display text-[var(--text-base)] dark:text-[var(--color-cream)]">
              ${t('exams.planYourTime')}
            </h2>
            <p class="text-xs sm:text-sm text-[var(--text-muted)] dark:text-[var(--text-muted)] max-w-2xl mt-1">
              ${t('exams.planDesc')}
            </p>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <button id="btn-generate-plan"
              class="px-4 py-2.5 rounded-lg bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] text-white font-semibold text-xs sm:text-sm shadow-xs transition-all flex items-center gap-2 active:scale-95 disabled:opacity-60 disabled:cursor-wait"
              ${_isGeneratingPlan ? 'disabled aria-busy="true"' : ''}>
              <span>⚡</span>
              <span>${_isGeneratingPlan ? t('exams.generatingPlan') : (hasGenerated ? t('exams.regeneratePlan') : t('exams.generatePlan'))}</span>
            </button>
            ${hasGenerated ? `
              <button id="btn-clear-plan"
                class="px-3.5 py-2.5 rounded-lg bg-white dark:bg-[var(--bg-muted)] text-[var(--text-base)] dark:text-[var(--color-cream)] border border-[var(--border-color)] dark:border-[var(--border-color)] hover:bg-[var(--bg-muted)] dark:hover:bg-[var(--border-strong)] font-medium text-xs sm:text-sm transition-colors">
                ✕ ${t('exams.clearGenerated')}
              </button>
            ` : ''}
          </div>
        </div>
    `;

    if (_previewSessions && _previewSessions.length > 0) {
      html += `
        <div class="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div class="flex items-center gap-3">
            <span class="text-2xl">💡</span>
            <div>
              <p class="text-xs sm:text-sm font-bold text-amber-800 dark:text-amber-200">
                ${t('exams.previewReady', { n: _previewSessions.length })}
              </p>
              <p class="text-xs text-amber-700 dark:text-amber-300">
                ${t('exams.previewHint')}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <button id="btn-accept-preview"
              class="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow transition-all">
              ✓ ${t('exams.acceptPlan')}
            </button>
            <button id="btn-discard-preview"
              class="px-3 py-2 rounded-xl bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-semibold hover:bg-gray-300 transition-colors">
              ${t('exams.discard')}
            </button>
          </div>
        </div>
      `;
    }

    if (generatedSessions.length === 0) {
      html += `
        <div class="bg-white/80 dark:bg-gray-800/80 rounded-2xl p-6 text-center border border-dashed border-gray-300 dark:border-gray-700">
          <div class="text-4xl mb-2">📖</div>
          <p class="text-sm font-semibold text-gray-700 dark:text-gray-300">
            ${t('exams.noSessionsYet')}
          </p>
          <p class="text-xs text-gray-500 dark:text-gray-400 max-w-md mx-auto mt-1">
            ${t('exams.noSessionsHint')}
          </p>
        </div>
      `;
    } else {
      // Group sessions by date
      const grouped = {};
      generatedSessions.forEach(session => {
        if (!grouped[session.date]) grouped[session.date] = [];
        grouped[session.date].push(session);
      });

      const sortedDates = Object.keys(grouped).sort();

      html += `
        <div class="space-y-4 max-h-[460px] overflow-y-auto pr-1">
      `;

      sortedDates.forEach(dateStr => {
        const sessionsForDay = grouped[dateStr];
        const dayFormatted = window.components ? window.components.formatDate(dateStr) : dateStr;

        html += `
          <div class="bg-white dark:bg-gray-800 rounded-2xl p-4 border border-gray-100 dark:border-gray-700 shadow-2xs">
            <div class="flex items-center justify-between pb-2 mb-2 border-b border-gray-100 dark:border-gray-700">
              <div class="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-2">
                <span>🗓️</span>
                <span>${dayFormatted}</span>
                <span class="text-gray-400 font-normal">(${t('exams.sessionsCount', { n: sessionsForDay.length })})</span>
              </div>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
        `;

        sessionsForDay.forEach(sess => {
          const sub = subjects.find(s => s.id === sess.subjectId) || { name: t('tasks_no_subject'), color: 'var(--color-primary)' };
          const subDisplayName = (window.curriculum && window.curriculum.subjectDisplayName(sub, lang)) || sub.name;
          const exam = exams.find(item => item.id === sess.examId);
          const escapeHtml = value => window.components && window.components.escapeHtml
            ? window.components.escapeHtml(String(value || ''))
            : String(value || '');
          const sessionTitle = escapeHtml(sess.title || subDisplayName);
          const examTitle = escapeHtml(sess.examTitle || (exam && exam.title) || subDisplayName);
          const examDate = exam ? window.components.formatDate(exam.date) : '';
          const examTime = exam && exam.time ? window.components.formatTime(exam.time) : '';
          const duration = getSessionDuration(sess);
          
          // Check for conflicts
          let conflictWarning = '';
          if (window.scheduler && typeof window.scheduler.checkConflict === 'function') {
            const conf = window.scheduler.checkConflict(
              { day: sess.date, start: sess.start, end: sess.end },
              sess.id,
              Boolean(!sess.isGenerated)
            );
            if (conf && conf.conflict) {
              conflictWarning = `
                <div class="text-[11px] text-red-600 dark:text-red-400 mt-1 flex items-center gap-1 font-semibold">
                  <span>⚠️</span>
                  <span>${t('exams.overlapConflict')}</span>
                </div>
              `;
            }
          }

          html += `
            <div class="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-700/60 border border-gray-100 dark:border-gray-700 flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between gap-1 mb-1">
                  <span class="inline-block w-2.5 h-2.5 rounded-full" style="background-color: ${sub.color}"></span>
                  <span class="text-xs font-bold text-gray-900 dark:text-white truncate flex-1 ml-1.5" title="${sessionTitle}">${sessionTitle}</span>
                  <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-[var(--color-primary-light)] text-[var(--color-primary)] dark:bg-[var(--bg-muted)] dark:text-[var(--color-cream)] font-mono font-semibold">
                    ${duration}m
                  </span>
                </div>
                <div class="text-[11px] text-gray-500 dark:text-gray-400 mb-1">
                  ${t('exams.forExam')}: ${examTitle}${examDate ? ` · ${examDate}` : ''}${examTime ? ` · ${examTime}` : ''}
                </div>
                <div class="text-xs text-[var(--text-muted)] dark:text-[var(--text-muted)] font-medium">
                  ⏰ ${window.components.formatTimeRange(sess.start, sess.end)}
                </div>
                ${conflictWarning}
              </div>

              <div class="flex items-center justify-end gap-1 mt-2 pt-1.5 border-t border-[var(--bg-muted)] dark:border-[var(--bg-muted)]">
                <button data-start-pomodoro="${sub.id}"
                  class="text-[11px] px-2 py-0.5 rounded-md text-[var(--color-primary)] hover:bg-[var(--color-primary-light)] dark:hover:bg-[var(--bg-muted)] font-semibold transition-colors"
                  title="${t('exams.startPomodoroTitle')}">
                  🍅 ${t('exams.focus')}
                </button>
                <button data-delete-session="${sess.id}"
                  class="text-[11px] px-1.5 py-0.5 rounded-md text-[var(--color-primary)] hover:bg-[var(--color-primary-light)] dark:hover:bg-[var(--bg-muted)] transition-colors"
                  title="${t('exams.removeSessionTitle')}">
                  ✕
                </button>
              </div>
            </div>
          `;
        });

        html += `
            </div>
          </div>
        `;
      });

      html += `</div>`;
    }

    html += `
        </div>
      </div>
    `;

    main.innerHTML = html;

    // Attach event listeners
    attachEvents(options);

    // If options.openAdd is true, open modal immediately
    if (options.openAdd) {
      openAddModal();
    }
  }

  function attachEvents() {
    // Add exam buttons
    document.getElementById('btn-add-exam')?.addEventListener('click', () => openAddModal());
    document.getElementById('btn-add-exam-empty')?.addEventListener('click', () => openAddModal());

    // Toggle exam done
    document.querySelectorAll('[data-toggle-exam-done]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-toggle-exam-done');
        const exams = (window.storage && window.storage.get('exams')) || [];
        const target = exams.find(ex => ex.id === id);
        if (!target) return;
        const currentlyDone = isExamDone(target);
        target.done = !currentlyDone;
        window.storage.set('exams', exams);
        if (window.components) {
          window.components.showToast(
            target.done ? (t('exams.toastMarkedDone') || 'تم تحديد الاختبار كمنتهي ✓') : (t('exams.toastMarkedUndone') || 'تمت إعادة فتح الاختبار'),
            target.done ? 'success' : 'info'
          );
        }
        render();
      });
    });

    // Edit exam
    document.querySelectorAll('[data-edit-exam]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-edit-exam');
        openEditModal(id);
      });
    });

    // Delete exam
    document.querySelectorAll('[data-delete-exam]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-delete-exam');
        confirmDeleteExam(id);
      });
    });

    // Generate study plan
    document.getElementById('btn-generate-plan')?.addEventListener('click', () => {
      handleGenerateStudyPlan();
    });

    // Clear plan
    document.getElementById('btn-clear-plan')?.addEventListener('click', () => {
      handleClearStudyPlan();
    });

    // Preview accept
    document.getElementById('btn-accept-preview')?.addEventListener('click', () => {
      if (_previewSessions && window.scheduler) {
        window.scheduler.acceptStudyPlan(_previewSessions);
        _previewSessions = null;
        if (window.components) window.components.showToast(t('exams_title') + ': Plan saved!', 'success');
        render();
      }
    });

    // Preview discard
    document.getElementById('btn-discard-preview')?.addEventListener('click', () => {
      _previewSessions = null;
      render();
    });

    // Delete single session
    document.querySelectorAll('[data-delete-session]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-delete-session');
        handleDeleteSession(id);
      });
    });

    // Start Pomodoro directly from study session
    document.querySelectorAll('[data-start-pomodoro]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const subjectId = btn.getAttribute('data-start-pomodoro');
        if (window.state) {
          window.state.current.pomodoroSubjectId = subjectId;
          window.state.navigate('pomodoro');
        }
      });
    });
  }

  /**
   * Handle Smart Study Plan Generation
   */
  async function handleGenerateStudyPlan() {
    if (_isGeneratingPlan) return;
    if (!window.scheduler) {
      if (window.components) window.components.showToast(t('exams.schedulerMissing'), 'error');
      return;
    }

    const data = (window.storage && window.storage.getAll()) || {};
    const exams = data.exams || [];

    const today = localDateString(new Date());
    if (!exams.some(exam => exam.done !== true && !isPastExam(exam.date, exam.time) && exam.date > today)) {
      if (window.components) {
        window.components.showToast(t('exams.noStudyDaysLeft'), 'warning');
      }
      return;
    }

    if (!window.aiAssistant || typeof window.aiAssistant.generateExamStudyPlan !== 'function') {
      if (window.components) window.components.showToast(t('exams.aiUnavailable'), 'error');
      return;
    }

    _isGeneratingPlan = true;
    if (isExamsPageActive()) render();
    try {
      const result = await window.aiAssistant.generateExamStudyPlan(exams);
      _previewSessions = result.sessions;
    } catch (error) {
      console.error('[exams] AI study plan generation failed', error);
      if (window.components) {
        const message = error && error.message === 'NO_VALID_STUDY_SESSIONS'
          ? t('exams.noValidAiSessions')
          : error && error.message === 'NO_UPCOMING_EXAMS'
            ? t('exams.noStudyDaysLeft')
            : t('exams.aiPlanFailed');
        window.components.showToast(message, 'error');
      }
    } finally {
      _isGeneratingPlan = false;
      if (isExamsPageActive()) render();
    }
  }

  /**
   * Clear all generated study sessions
   */
  function handleClearStudyPlan() {
    if (!window.storage) return;
    const existing = (window.storage.get('studySessions') || []).filter(s => !s.isGenerated);
    window.storage.set('studySessions', existing);
    _previewSessions = null;
    if (window.components) {
      window.components.showToast(t('exams.clearedSessions'), 'info');
    }
    render();
  }

  /**
   * Delete a single session
   */
  function handleDeleteSession(id) {
    if (_previewSessions) {
      _previewSessions = _previewSessions.filter(s => s.id !== id);
      render();
      return;
    }

    if (!window.storage) return;
    const sessions = (window.storage.get('studySessions') || []).filter(s => s.id !== id);
    window.storage.set('studySessions', sessions);
    render();
  }

  /**
   * Open Modal to Add Exam
   */
  function openAddModal() {
    const subjects = (window.storage && window.storage.get('subjects')) || [];
    const lang = (window.i18n && i18n.currentLang) || 'en';

    let subjectOptions = subjects.map(s => {
      const name = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
      return `<option value="${s.id}">${name}</option>`;
    }).join('');

    if (subjects.length === 0) {
      subjectOptions = `<option value="">${t('tasks_no_subject')}</option>`;
    }

    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 7);
    const defaultDate = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`;
    const minDate = localDateString(new Date());

    const formHtml = `
      <form id="form-exam" class="space-y-4">
        <div>
          <label for="exam-subject" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            ${t('exams_field_subject')} *
          </label>
          <select id="exam-subject" required class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none">
            ${subjectOptions}
          </select>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="exam-date" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              ${t('exams_field_date')} *
            </label>
            <input type="date" id="exam-date" value="${defaultDate}" min="${minDate}" required
              class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              ${t('exams_field_time')} ${t('lbl_optional')}
            </label>
            ${window.components.timePicker('exam-time', '09:00', { optional: true, label: t('exams_field_time') })}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="exam-location" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              ${t('exams_field_location')}
            </label>
            <input type="text" id="exam-location" placeholder="${t('exams_field_location_ph')}"
              class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
          </div>

          <div>
            <label for="exam-importance" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              ${t('exams_field_importance')}
            </label>
            <select id="exam-importance" class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none">
              <option value="1">★☆☆ ${t('exams_importance_low')}</option>
              <option value="2" selected>★★☆ ${t('exams_importance_mid')}</option>
              <option value="3">★★★ ${t('exams_importance_high')}</option>
            </select>
          </div>
        </div>

        <div>
          <label for="exam-notes" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            ${t('exams_field_notes')}
          </label>
          <textarea id="exam-notes" rows="2" placeholder="${t('exams_field_notes_ph')}"
            class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none"></textarea>
        </div>
      </form>
    `;

    if (!window.components || !window.components.showModal) return;

    window.components.showModal({
      title: t('exams_add'),
      content: formHtml,
      confirmText: t('exams_btn_save'),
      cancelText: t('btn_cancel'),
      onConfirm: () => {
        const subjectId = document.getElementById('exam-subject')?.value || '';
        const date = document.getElementById('exam-date')?.value;
        const time = document.getElementById('exam-time')?.value || '';
        const location = document.getElementById('exam-location')?.value?.trim() || '';
        const importance = Number(document.getElementById('exam-importance')?.value) || 2;
        const notes = document.getElementById('exam-notes')?.value?.trim() || '';

        if (!date) {
          window.components.showToast(t('exams.selectDate'), 'warning');
          return false;
        }
        if (isPastExam(date, time)) {
          window.components.showToast(t('exams.dateInPast'), 'warning');
          return false;
        }

        const exams = (window.storage && window.storage.get('exams')) || [];
        if (hasDuplicateExam(exams, { subjectId, date, time })) {
          window.components.showToast(t('exams.duplicate'), 'warning');
          return false;
        }

        const newExam = {
          id: (window.storage && window.storage.generateId) ? window.storage.generateId() : Date.now().toString(36),
          subjectId,
          date,
          time,
          location,
          importance,
          notes,
          createdAt: new Date().toISOString(),
        };

        exams.push(newExam);
        window.storage.set('exams', exams);

        // Reschedule reminders
        if (window.notifications && typeof window.notifications.scheduleAllReminders === 'function') {
          window.notifications.scheduleAllReminders();
        }

        window.components.showToast(t('exams.toastSaved'), 'success');
        render();
        return true;
      },
    });
  }

  /**
   * Open Modal to Edit Exam
   */
  function openEditModal(examId) {
    const exams = (window.storage && window.storage.get('exams')) || [];
    const exam = exams.find(e => e.id === examId);
    if (!exam) return;

    const subjects = (window.storage && window.storage.get('subjects')) || [];
    const lang = (window.i18n && i18n.currentLang) || 'en';

    const subjectOptions = subjects.map(s => {
      const name = (window.curriculum && window.curriculum.subjectDisplayName(s, lang)) || s.name;
      return `<option value="${s.id}" ${s.id === exam.subjectId ? 'selected' : ''}>${name}</option>`;
    }).join('');

    const formHtml = `
      <form id="form-edit-exam" class="space-y-4">
        <div>
          <label for="edit-exam-subject" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            ${t('exams_field_subject')} *
          </label>
          <select id="edit-exam-subject" required class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none">
            ${subjectOptions}
          </select>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="edit-exam-date" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              ${t('exams_field_date')} *
            </label>
            <input type="date" id="edit-exam-date" value="${exam.date}" min="${localDateString(new Date())}" required
              class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
          </div>

          <div>
            <label class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              ${t('exams_field_time')}
            </label>
            ${window.components.timePicker('edit-exam-time', exam.time || '', { optional: true, label: t('exams_field_time') })}
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label for="edit-exam-location" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              ${t('exams_field_location')}
            </label>
            <input type="text" id="edit-exam-location" value="${exam.location || ''}" placeholder="${t('exams_field_location_ph')}"
              class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none" />
          </div>

          <div>
            <label for="edit-exam-importance" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
              ${t('exams_field_importance')}
            </label>
            <select id="edit-exam-importance" class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none">
              <option value="1" ${exam.importance == 1 ? 'selected' : ''}>★☆☆ ${t('exams_importance_low')}</option>
              <option value="2" ${exam.importance == 2 ? 'selected' : ''}>★★☆ ${t('exams_importance_mid')}</option>
              <option value="3" ${exam.importance == 3 ? 'selected' : ''}>★★★ ${t('exams_importance_high')}</option>
            </select>
          </div>
        </div>

        <div>
          <label for="edit-exam-notes" class="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            ${t('exams_field_notes')}
          </label>
          <textarea id="edit-exam-notes" rows="2" class="w-full px-3 py-2 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm focus:ring-2 focus:ring-indigo-500 outline-none">${exam.notes || ''}</textarea>
        </div>
      </form>
    `;

    if (!window.components || !window.components.showModal) return;

    window.components.showModal({
      title: t('exams_edit'),
      content: formHtml,
      confirmText: t('exams_btn_save'),
      cancelText: t('btn_cancel'),
      onConfirm: () => {
        const subjectId = document.getElementById('edit-exam-subject')?.value || '';
        const date = document.getElementById('edit-exam-date')?.value;
        const time = document.getElementById('edit-exam-time')?.value || '';
        const location = document.getElementById('edit-exam-location')?.value?.trim() || '';
        const importance = Number(document.getElementById('edit-exam-importance')?.value) || 2;
        const notes = document.getElementById('edit-exam-notes')?.value?.trim() || '';

        if (!date) {
          window.components.showToast(t('exams.selectDateShort'), 'warning');
          return false;
        }
        if ((date !== exam.date || time !== (exam.time || '')) && isPastExam(date, time)) {
          window.components.showToast(t('exams.dateInPast'), 'warning');
          return false;
        }
        if (hasDuplicateExam(exams, { subjectId, date, time }, examId)) {
          window.components.showToast(t('exams.duplicate'), 'warning');
          return false;
        }

        exam.subjectId = subjectId;
        exam.date = date;
        exam.time = time;
        exam.location = location;
        exam.importance = importance;
        exam.notes = notes;

        window.storage.set('exams', exams);

        if (window.notifications && typeof window.notifications.scheduleAllReminders === 'function') {
          window.notifications.scheduleAllReminders();
        }

        window.components.showToast(t('exams.toastUpdated'), 'success');
        render();
        return true;
      },
    });
  }

  /**
   * Confirm Delete Exam
   */
  function confirmDeleteExam(examId) {
    if (!window.components || !window.components.showModal) return;

    window.components.showModal({
      title: `🗑️ ${t('exams_btn_delete')}`,
      content: `<p class="text-sm text-gray-600 dark:text-gray-300">${t('confirm_delete')}</p>`,
      confirmText: t('exams_btn_delete'),
      cancelText: t('btn_cancel'),
      onConfirm: () => {
        let exams = (window.storage && window.storage.get('exams')) || [];
        exams = exams.filter(e => e.id !== examId);
        window.storage.set('exams', exams);

        // Also clean up any generated sessions linked to this exam
        let sessions = (window.storage && window.storage.get('studySessions')) || [];
        sessions = sessions.filter(s => s.examId !== examId);
        window.storage.set('studySessions', sessions);

        window.components.showToast(t('exams_title') + ': Deleted', 'info');
        render();
        return true;
      },
    });
  }

  // ── Export API ──
  window.examsUI = {
    render,
    openAddModal,
    openEditModal,
    handleGenerateStudyPlan,
  };

  // Register on window.ui if present
  if (!window.ui) window.ui = {};
  window.ui.exams = window.examsUI;

  console.log('[StudyFlow] exams.js loaded');
})();

