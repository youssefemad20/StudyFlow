/**
 * StudyFlow – Notifications Module
 * window.notifications
 */
(function () {
  'use strict';

  /* ─── Internal state ─── */
  const _pendingTimeouts = new Set();

  /* ─── Helpers ─── */
  const t = key => (window.i18n && window.i18n.t(key)) || key;

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  }

  const DAY_KEYS = ['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
  function todayKey() { return DAY_KEYS[new Date().getDay()]; }

  /** Convert HH:MM time-string to today's Date object */
  function todayAt(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const d = new Date();
    d.setHours(h, m, 0, 0);
    return d;
  }

  /** ms until 15 minutes before `hhmm` today (negative = already past) */
  function msUntil15MinBefore(hhmm) {
    return todayAt(hhmm).getTime() - Date.now() - 15 * 60 * 1000;
  }

  /* ─── Browser Permission ─── */
  async function requestPermission() {
    if (!('Notification' in window)) {
      console.warn('[notifications] Browser does not support notifications.');
      return 'denied';
    }
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied')  return 'denied';
    return Notification.requestPermission();
  }

  /* ─── Single notification ─── */
  function scheduleNotification(title, body, delayMs) {
    if (delayMs < 0) return; // already past

    const tid = setTimeout(() => {
      _pendingTimeouts.delete(tid);
      _fireNotification(title, body);
    }, delayMs);

    _pendingTimeouts.add(tid);
    return tid;
  }

  function _fireNotification(title, body) {
    const plainText = value => String(value || '').replace(/(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*)/gu, '').replace(/\s{2,}/g, ' ').trim();
    title = plainText(title);
    body = plainText(body);

    // In-app always
    showInAppReminder({ label: title, detail: body });

    // Browser notification if permitted
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, {
          body,
          icon: 'icons/icon-192.png',
          badge: 'icons/icon-192.png',
          tag: title, // prevent duplicate stacking
        });
      } catch (err) {
        console.warn('[notifications] Failed to show notification:', err);
      }
    }
  }

  /* ─── In-app reminder banner ─── */
  function showInAppReminder(item) {
    const bannerId = 'in-app-reminder';
    let banner = document.getElementById(bannerId);

    if (!banner) {
      banner = document.createElement('div');
      banner.id = bannerId;
      banner.className = `reminder-banner fixed top-4 md:w-80 z-[60]
        bg-indigo-600 text-white rounded-2xl shadow-2xl p-4 flex items-start gap-3
        transform -translate-y-16 opacity-0 transition-all duration-300`;
      document.body.appendChild(banner);
    }

    banner.innerHTML = `
      <span class="text-2xl flex-shrink-0">⏰</span>
      <div class="flex-1 min-w-0">
        <div class="font-semibold text-sm truncate">${item.label || ''}</div>
        <div class="text-xs text-indigo-200 mt-0.5">${item.detail || t('notifications.starting15')}</div>
      </div>
      <button id="reminder-close" class="text-indigo-200 hover:text-white transition-colors leading-none text-xl">×</button>`;

    // Slide in
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        banner.classList.remove('-translate-y-16', 'opacity-0');
      });
    });

    const dismiss = () => {
      banner.classList.add('-translate-y-16', 'opacity-0');
      banner.addEventListener('transitionend', () => banner.remove(), { once: true });
    };

    document.getElementById('reminder-close')?.addEventListener('click', dismiss);

    // Auto-dismiss after 8 s
    const tid = setTimeout(dismiss, 8000);
    _pendingTimeouts.add(tid);
  }

  /* ─── Schedule all reminders for today ─── */
  function scheduleAllReminders() {
    cancelAllNotifications();
    const data = (window.storage && window.storage.getAll()) || {};
    const settings = data.settings || {};

    // Respect user preference
    if (!settings.notificationsEnabled) return;

    const day  = todayKey();
    const iso  = todayISO();
    const now  = Date.now();

    /* 1. School schedule (recurring occurrences) */
    const schoolBlocks = (window.state && window.state._getSchoolOccurrences)
      ? window.state._getSchoolOccurrences(iso, data)
      : [];
    schoolBlocks.forEach(school => {
      const delay = msUntil15MinBefore(school.start);
      if (delay >= 0) {
        scheduleNotification(
          t('notifications.schoolTitle'),
          `${t('notifications.startingAt')} ${window.components.formatTime(school.start)}`,
          delay
        );
      }
    });

    /* 2. Private lessons today */
    const lessonKeys = new Set();
    [...(data.lessons || []), ...(data.privateLessons || [])].filter(lesson => {
      const key = lesson.id || `${lesson.day}|${lesson.start}|${lesson.end}|${lesson.subject || lesson.subjectId || lesson.name}`;
      if (lessonKeys.has(key)) return false;
      lessonKeys.add(key);
      return window.state && window.state._occursOn
        ? window.state._occursOn(lesson, iso)
        : lesson.day === day;
    }).forEach(lesson => {
      const delay = msUntil15MinBefore(lesson.start);
      if (delay >= 0) {
        scheduleNotification(
          lesson.name,
          `${t('notifications.lessonAt')} ${window.components.formatTime(lesson.start)}`,
          delay
        );
      }
    });

    /* 3. Hobbies today */
    (data.hobbies || []).filter(h => window.state && window.state._occursOn
      ? window.state._occursOn(h, iso)
      : h.day === day).forEach(hobby => {
      const delay = msUntil15MinBefore(hobby.start);
      if (delay >= 0) {
        scheduleNotification(
          hobby.name,
          `${t('notifications.hobbyAt')} ${window.components.formatTime(hobby.start)}`,
          delay
        );
      }
    });

    /* 4. Tasks with times, due today */
    (data.tasks || []).filter(task => {
      if (!task.time) return false;
      const rule = window.recurrence ? window.recurrence.normalizeRecurrence(task) : null;
      if (rule && rule.freq !== 'none') {
        return window.recurrence.occursOn(task, iso) && !(task.completedDates || {})[iso];
      }
      return task.date === iso && !task.done;
    }).forEach(task => {
      const delay = msUntil15MinBefore(task.time);
      if (delay >= 0) {
        scheduleNotification(
          task.title,
          `${t('notifications.taskDue')} ${window.components.formatTime(task.time)}`,
          delay
        );
      }
    });

    /* 5. Exams 1 day away (fire immediately if it is 1 day away and notification not yet sent) */
    const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowISO = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth()+1).padStart(2,'0')}-${String(tomorrow.getDate()).padStart(2,'0')}`;

    (data.exams || []).filter(e => e.date === tomorrowISO).forEach(exam => {
      // Show at 8 AM today as a heads-up, or immediately if past 8 AM
      const fireAt = new Date(); fireAt.setHours(8, 0, 0, 0);
      const delay = Math.max(0, fireAt.getTime() - now);
      const subject = (data.subjects || []).find(item => item.id === exam.subjectId);
      scheduleNotification(
        `${t('notifications.examTomorrow')}: ${exam.title || subject?.name || t('exams_title')}`,
        t('notifications.examWarning'),
        delay
      );
    });
  }

  /* ─── Cancel all ─── */
  function cancelAllNotifications() {
    _pendingTimeouts.forEach(tid => clearTimeout(tid));
    _pendingTimeouts.clear();
  }

  /* ─── Export ─── */
  window.notifications = {
    requestPermission,
    scheduleNotification,
    scheduleAllReminders,
    showInAppReminder,
    cancelAllNotifications,
  };
})();
