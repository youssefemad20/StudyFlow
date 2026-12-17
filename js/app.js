/**
 * StudyFlow – Main Application Entry Point
 * window.app
 */
(function () {
  'use strict';

  // ─── Register Service Worker ────────────────────────────────────────────────
  function initServiceWorker() {
    if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
      window.addEventListener('load', () => {
        navigator.serviceWorker
          .register('./sw.js')
          .then(reg => {
            console.log('[StudyFlow] Service Worker registered with scope:', reg.scope);
          })
          .catch(err => {
            console.warn('[StudyFlow] SW registration failed:', err);
          });
      });
    }
  }

  // ─── Bind UI Modules to window.ui ──────────────────────────────────────────
  function registerUIModules() {
    if (!window.ui) window.ui = {};
    window.ui.dashboard  = window.dashboardUI;
    window.ui.ai         = window.aiAssistant;
    window.ui.schedule   = window.scheduleUI;
    window.ui.tasks      = window.tasksUI;
    window.ui.exams      = window.examsUI;
    window.ui.pomodoro   = window.pomodoroUI;
    window.ui.stats      = window.statsUI;
    window.ui.settings   = window.settingsUI;
    window.ui.onboarding = window.onboardingUI;
  }

  // ─── Theme & Language Initialization ───────────────────────────────────────
  function applyInitialSettings() {
    const data = (window.storage && window.storage.getAll()) || {};
    const settings = data.settings || {};

    // 1. Language - Always Arabic
    if (window.i18n && typeof window.i18n.setLanguage === 'function') {
      window.i18n.setLanguage('ar');
    } else {
      document.documentElement.lang = 'ar';
      document.documentElement.dir = 'rtl';
      document.documentElement.classList.add('rtl');
    }

    // 2. Theme (Dark / Light)
    const savedTheme = settings.theme || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', savedTheme === 'dark');
  }

  // ─── Application Shell ─────────────────────────────────────────────────────
  function setupShell() {
    const app = document.getElementById('app');
    if (!app) return;

    // Shell: sidebar + content as flex siblings (desktop); drawer overlay on mobile
    app.innerHTML = `
      <div id="shell" class="min-h-screen flex bg-[var(--bg-base)] text-[var(--text-base)] transition-colors duration-200">
        <div id="sidebar-slot" class="sidebar-slot" aria-hidden="false"></div>
        <div id="content-column" class="content-column flex-1 min-w-0 flex flex-col">
          <main id="main-content"
            class="flex-1 w-full pb-8 transition-all duration-200 ease-out focus:outline-none"
            tabindex="-1">
          </main>
        </div>
      </div>
    `;

    // Render navigation (sidebar for desktop + bottom nav for mobile)
    if (window.components && typeof window.components.renderNav === 'function') {
      window.components.renderNav();
    }

    // Render Quick-Add Floating Action Button (FAB)
    if (window.components && typeof window.components.quickAddButton === 'function') {
      window.components.quickAddButton();
    }
  }

  // ─── Determine Initial Page ─────────────────────────────────────────────────
  function getInitialPage() {
    const hash = window.location.hash.replace('#', '').trim().toLowerCase();
    const validPages = ['dashboard', 'ai', 'schedule', 'tasks', 'exams', 'pomodoro', 'stats', 'settings'];
    if (validPages.includes(hash)) {
      return hash;
    }
    return 'dashboard';
  }

  // ─── App Init Sequence ─────────────────────────────────────────────────────
  function init() {
    // Capture the deep link BEFORE applyInitialSettings(): changing language
    // re-renders the current (default = dashboard) page and rewrites the hash,
    // which would otherwise clobber a bookmarked/refreshed deep link.
    const initialPage = getInitialPage();
    initServiceWorker();
    registerUIModules();
    // Touch storage once at startup so schema migrations (and their backup)
    // run before any view renders.
    if (window.storage && typeof window.storage.getAll === 'function') {
      window.storage.getAll();
    }
    applyInitialSettings();

    const data = (window.storage && window.storage.getAll()) || {};
    const profile = data.profile || {};
    const onboardingDone = Boolean(profile.onboardingDone);

    if (!onboardingDone && window.onboardingUI) {
      // Launch Onboarding Wizard
      window.onboardingUI.render();
    } else {
      // Launch Main App
      setupShell();

      if (window.state && typeof window.state.navigate === 'function') {
        window.state.navigate(initialPage);
      }

      // Compute & persist streak on startup
      if (window.state && typeof window.state.updateStreak === 'function') {
        window.state.updateStreak();
      }

      // Schedule reminders (lessons, tasks, exams)
      if (window.notifications && typeof window.notifications.scheduleAllReminders === 'function') {
        window.notifications.scheduleAllReminders();
      }
    }

    // ── Global Event Listeners ──

    // Hash change routing (back/forward buttons)
    window.addEventListener('hashchange', () => {
      const page = getInitialPage();
      if (window.state && window.state.current && window.state.current.page !== page) {
        // If main-content doesn't exist (e.g. was on onboarding), recreate shell
        if (!document.getElementById('main-content')) {
          setupShell();
        }
        window.state.navigate(page);
      }
    });

    // Keyboard accessibility: Escape closes modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (window.components && typeof window.components.hideModal === 'function') {
          window.components.hideModal();
        }
      }
    });

    // Reschedule notifications when window regains visibility
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        if (window.notifications && typeof window.notifications.scheduleAllReminders === 'function') {
          window.notifications.scheduleAllReminders();
        }
        if (window.state && typeof window.state.updateStreak === 'function') {
          window.state.updateStreak();
        }
      }
    });
  }

  // ─── Start on DOMContentLoaded ──────────────────────────────────────────────
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // ─── Public API ─────────────────────────────────────────────────────────────
  window.app = {
    init,
    setupShell,
    getInitialPage,
  };

  console.log('[StudyFlow] app.js initialized');
})();

