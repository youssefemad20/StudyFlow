/**
 * StudyFlow – Shared UI Components
 * window.components
 */
(function () {
  'use strict';

  const ICONS = {
    home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-6v-7H10v7H4a1 1 0 0 1-1-1z"/>',
    calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h8"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6M12 2v3M19 5l-2 2"/>',
    chart: '<path d="M3 3v18h18M18 17V9M13 17V5M8 17v-3"/>',
    settings: '<path d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8z"/>',
    book: '<path d="M12 7v14M3 18V5a2 2 0 0 1 2-2h3a4 4 0 0 1 4 4 4 4 0 0 1 4-4h3a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-4a3 3 0 0 1-3-3 3 3 0 0 1-3 3H5a2 2 0 0 1-2-2z"/>',
    user: '<path d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z"/>',
    palette: '<path d="M12 22a10 10 0 1 1 10-10c0 2-1 3-3 3h-2a2 2 0 0 0-2 2c0 1 1 2 1 3s-2 2-4 2z"/><path d="M7.5 10h.01M10 6.5h.01M14 6.5h.01M17 10h.01"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/>',
    moon: '<path d="M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13z"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    pencil: '<path d="m16 5 3 3M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    close: '<path d="m18 6-12 12M6 6l12 12"/>',
    alert: '<path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3.1l-8-14a2 2 0 0 0-3.4 0zM12 9v4m0 4h.01"/>',
    lightbulb: '<path d="M9 18h6m-5 4h4m-5-8a6 6 0 1 1 6 0c-.8.6-1 1.2-1 2h-4c0-.8-.2-1.4-1-2z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
    pin: '<path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.5"/>',
    star: '<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9z"/>',
    coffee: '<path d="M10 2v2m4-2v2M4 7h15v8a5 5 0 0 1-5 5h-5a5 5 0 0 1-5-5zM19 9h1a2 2 0 1 1 0 4h-1M3 22h18"/>',
    flame: '<path d="M12 22a7 7 0 0 0 7-7c0-3-2-5-4-7 0 3-1 4-2 4 0-5-3-8-5-10 0 5-4 8-4 13a8 8 0 0 0 8 7z"/>',
    school: '<path d="m3 10 9-6 9 6-9 6zM5 12v5l7 4 7-4v-5M21 10v7"/>',
    music: '<path d="M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zm12-2a3 3 0 1 1-3-3 3 3 0 0 1 3 3z"/>',
    sparkle: '<path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2zM19 14l1.2 2.8L23 18l-2.8 1.2L19 22l-1.2-2.8L15 18l2.8-1.2z"/>',
    trophy: '<path d="M8 21h8m-4-4v4M7 4h10v5a5 5 0 0 1-10 0zM7 7H4v2a4 4 0 0 0 4 4m9-6h3v2a4 4 0 0 1-4 4"/>',
    left: '<path d="m15 18-6-6 6-6"/>',
    right: '<path d="m9 18 6-6-6-6"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/>',
    inbox: '<path d="M4 4h16l2 11v5H2v-5zM2 15h5l2 3h6l2-3h5"/>',
    save: '<path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2zM17 21v-8H7v8M7 3v5h8"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5m5-5v12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4m4-5 5 5 5-5m-5 5V3"/>',
    award: '<circle cx="12" cy="8" r="6"/><path d="m8.2 13-1.5 9 5.3-3 5.3 3-1.5-9"/>',
  };

  const EMOJI_ICONS = {
    '🏠': 'home', '📅': 'calendar', '📆': 'calendar', '🗓': 'calendar', '🗓️': 'calendar',
    '✅': 'check', '✔': 'check', '📝': 'file', '📄': 'file', '🍅': 'timer', '⏱': 'timer', '⏱️': 'timer',
    '📊': 'chart', '⚙': 'settings', '⚙️': 'settings', '📚': 'book', '📖': 'book', '👤': 'user', '🎨': 'palette',
    '☀': 'sun', '☀️': 'sun', '🌙': 'moon', '🔔': 'bell', '✏': 'pencil', '✏️': 'pencil', '🗑': 'trash', '🗑️': 'trash',
    '🕐': 'clock', '🕒': 'clock', '⏰': 'clock', '➕': 'plus', '+': 'plus', '−': 'minus', '✕': 'close', '×': 'close', '❌': 'close',
    '⚠': 'alert', '⚠️': 'alert', '💡': 'lightbulb', '🎯': 'target', '📍': 'pin', '⭐': 'star', '★': 'star', '☆': 'star',
    '☕': 'coffee', '🔥': 'flame', '🏫': 'school', '🎸': 'music', '✨': 'sparkle', '🎉': 'sparkle', '⚡': 'sparkle',
    '🏆': 'trophy', '◀': 'left', '▶': 'right', '📋': 'list', '📭': 'inbox', '💾': 'save', '📤': 'upload', '📥': 'download',
    '🎓': 'award', '🧠': 'sparkle', '🧪': 'file', '🔑': 'settings', '⏳': 'timer', '💪': 'award', '🧘': 'user',
    '🧹': 'trash', '🎁': 'sparkle', '🌟': 'star', '💬': 'file', '🛠': 'settings', '🛠️': 'settings',
  };

  function t(key, vars) {
    return window.i18n ? window.i18n.t(key, vars) : key;
  }

  function createIcon(name, size = 18) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    if (name === 'left' || name === 'right') svg.dataset.directional = 'true';
    svg.classList.add('app-icon');
    svg.innerHTML = ICONS[name] || ICONS.sparkle;
    return svg;
  }

  function iconMarkup(name, size = 18, className = '') {
    const directional = name === 'left' || name === 'right' ? ' data-directional="true"' : '';
    return `<svg class="app-icon ${className}"${directional} width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.sparkle}</svg>`;
  }

  function replaceEmojiInNode(node) {
    if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue || !node.parentElement) return;
    if (node.parentElement.closest('svg,script,style,textarea,input')) return;
    const pattern = /(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|[◀▶×✕✓✔★☆−]|\+(?![A-Za-z0-9])|\p{Extended_Pictographic}(?:\uFE0F|\uFE0E|\u200D\p{Extended_Pictographic}|\p{Emoji_Modifier})*)/gu;
    const matches = [...node.nodeValue.matchAll(pattern)];
    if (!matches.length) return;
    const fragment = document.createDocumentFragment();
    let offset = 0;
    matches.forEach(match => {
      fragment.append(document.createTextNode(node.nodeValue.slice(offset, match.index)));
      const baseGlyph = Object.keys(EMOJI_ICONS).find(glyph => glyph.codePointAt(0) === match[0].codePointAt(0));
      const iconName = EMOJI_ICONS[match[0]] || EMOJI_ICONS[baseGlyph] || 'sparkle';
      fragment.append(createIcon(iconName, 18));
      offset = match.index + match[0].length;
    });
    fragment.append(document.createTextNode(node.nodeValue.slice(offset)));
    node.replaceWith(fragment);
  }

  function replaceEmoji(root) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const textNodes = [];
    while (walker.nextNode()) textNodes.push(walker.currentNode);
    textNodes.forEach(replaceEmojiInNode);
  }

  const emojiObserver = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => {
      if (node.nodeType === Node.TEXT_NODE) replaceEmojiInNode(node);
      else if (node.nodeType === Node.ELEMENT_NODE) replaceEmoji(node);
    }));
  });
  emojiObserver.observe(document.documentElement, { childList: true, subtree: true });
  replaceEmoji(document.documentElement);

  /* ─────────────────────────── Toast ─────────────────────────── */

  const TOAST_STYLES = {
    success: 'bg-primary text-white border border-primary-600',
    error:   'bg-primary text-white border border-primary-700',
    warning: 'bg-accent text-white border border-accent-600',
    info:    'bg-brown-700 text-cream-100 border border-brown-600',
  };

  const TOAST_ICONS = {
    success: 'check',
    error:   'close',
    warning: 'alert',
    info:    'lightbulb',
  };

  function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const style = TOAST_STYLES[type] || TOAST_STYLES.info;
    const icon  = TOAST_ICONS[type]  || TOAST_ICONS.info;

    const toast = document.createElement('div');
    toast.className = `flex items-center gap-3 px-4 py-3 rounded-lg shadow-md ${style} text-sm font-medium
      transform translate-y-4 opacity-0 transition-all duration-300 ease-out max-w-sm w-full`;
    toast.setAttribute('role', 'alert');
    toast.innerHTML = `<span class="text-base leading-none">${iconMarkup(icon, 18)}</span><span class="flex-1">${message}</span>`;

    container.appendChild(toast);

    // Animate in
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        toast.classList.remove('translate-y-4', 'opacity-0');
      });
    });

    // Auto-dismiss after 3 s
    const dismiss = () => {
      toast.classList.add('opacity-0', 'translate-y-2');
      toast.addEventListener('transitionend', () => toast.remove(), { once: true });
    };
    const tid = setTimeout(dismiss, 3000);
    toast.addEventListener('click', () => { clearTimeout(tid); dismiss(); });
  }

  /* ─────────────────────────── Modal ─────────────────────────── */

  let _modalEscHandler = null;

  function showModal({ title = '', content = '', onConfirm = null, onCancel = null,
                       confirmText = 'Confirm', cancelText = 'Cancel' } = {}) {
    const container = document.getElementById('modal-container');
    if (!container) return;

    hideModal(); // ensure clean slate

    container.innerHTML = `
      <div id="modal-overlay"
           class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
        <div id="modal-box"
             role="dialog" aria-modal="true" aria-labelledby="modal-title"
             class="bg-white dark:bg-brown-800 border border-brown-200 dark:border-brown-750 rounded-lg shadow-lg w-full max-w-md
                    transform scale-90 opacity-0 transition-all duration-200 ease-out">
          <div class="p-6">
            <h2 id="modal-title" class="text-lg font-bold font-display text-brown-700 dark:text-cream-100 mb-4">${title}</h2>
            <div class="text-sm text-brown-500 dark:text-brown-200 mb-6">${content}</div>
            <div class="flex gap-3 justify-end">
              ${cancelText  ? `<button id="modal-cancel"  class="px-4 py-2 rounded-lg border border-brown-200 dark:border-brown-750 text-sm font-medium text-brown-700 dark:text-cream-100 hover:bg-brown-100 dark:hover:bg-brown-750 transition-colors">${cancelText}</button>` : ''}
              ${confirmText ? `<button id="modal-confirm" class="px-4 py-2 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-semibold transition-colors">${confirmText}</button>` : ''}
            </div>
          </div>
        </div>
      </div>`;

    // Animate in
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const box = document.getElementById('modal-box');
        if (box) { box.classList.remove('scale-90', 'opacity-0'); }
      });
    });

    // Event wiring
    const overlay = document.getElementById('modal-overlay');
    const confirmBtn = document.getElementById('modal-confirm');
    const cancelBtn  = document.getElementById('modal-cancel');

    if (confirmBtn) confirmBtn.addEventListener('click', () => {
      if (onConfirm && onConfirm() === false) return;
      hideModal();
    });
    if (cancelBtn)  cancelBtn.addEventListener('click',  () => { hideModal(); if (onCancel)  onCancel();  });
    overlay.addEventListener('click', e => { if (e.target === overlay) { hideModal(); if (onCancel) onCancel(); } });

    _modalEscHandler = e => { if (e.key === 'Escape') { hideModal(); if (onCancel) onCancel(); } };
    document.addEventListener('keydown', _modalEscHandler);

    // Focus trap – focus confirm or cancel
    setTimeout(() => { (confirmBtn || cancelBtn || overlay)?.focus(); }, 50);
  }

  function _focusable(root) {
    return Array.from(root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'))
      .filter(el => el.offsetParent !== null || el === document.activeElement);
  }

  /**
   * Trap Tab focus inside `root` and call onClose on Escape. Returns a cleanup function.
   */
  function setupDialogFocus(root, onClose) {
    if (!root) return () => {};
    const previous = document.activeElement;
    const items = _focusable(root);
    const first = items[0];
    if (first) first.focus();

    const onKey = e => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (onClose) onClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const list = _focusable(root);
      if (!list.length) return;
      const f = list[0];
      const l = list[list.length - 1];
      if (e.shiftKey && document.activeElement === f) {
        e.preventDefault();
        l.focus();
      } else if (!e.shiftKey && document.activeElement === l) {
        e.preventDefault();
        f.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (previous && typeof previous.focus === 'function') previous.focus();
    };
  }

  /**
   * Show a three-way recurring-event scope dialog.
   * Resolves with 'one' | 'following' | 'all' | null.
   */
  function showScopeDialog({ title, message, showOne = true, showFollowing = true } = {}) {
    return new Promise(resolve => {
      const container = document.getElementById('modal-container');
      if (!container) { resolve(null); return; }
      hideModal();
      container.innerHTML = `
        <div class="fixed inset-0 flex items-center justify-center p-4 bg-black/50">
          <div id="scope-dialog" role="dialog" aria-modal="true" aria-labelledby="scope-title"
               class="bg-white dark:bg-brown-800 border border-brown-200 dark:border-brown-750 rounded-lg shadow-lg w-full max-w-sm">
            <div class="p-6">
              <h2 id="scope-title" class="text-lg font-bold font-display text-brown-700 dark:text-cream-100 mb-2">${title || ''}</h2>
              <p class="text-sm text-brown-500 dark:text-brown-200 mb-5">${message || ''}</p>
              <div class="space-y-2">
                ${showOne ? `<button type="button" data-scope="one" class="w-full text-start px-4 py-3 rounded-lg border border-brown-200 dark:border-brown-750 hover:bg-brown-100 dark:hover:bg-brown-750 text-sm font-medium">${t('repeat.thisOnly')}</button>` : ''}
                ${showFollowing ? `<button type="button" data-scope="following" class="w-full text-start px-4 py-3 rounded-lg border border-brown-200 dark:border-brown-750 hover:bg-brown-100 dark:hover:bg-brown-750 text-sm font-medium">${t('repeat.thisAndFollowing')}</button>` : ''}
                <button type="button" data-scope="all" class="w-full text-start px-4 py-3 rounded-lg bg-primary hover:bg-primary-hover text-white text-sm font-semibold">${t('repeat.all')}</button>
                <button type="button" data-scope="cancel" class="w-full px-4 py-2 rounded-lg text-sm text-brown-500 dark:text-brown-200 hover:bg-brown-100 dark:hover:bg-brown-750">${t('cancel') || 'Cancel'}</button>
              </div>
            </div>
          </div>
        </div>`;
      const dialog = document.getElementById('scope-dialog');
      let cleanup = setupDialogFocus(dialog, () => finish(null));
      const finish = value => {
        cleanup();
        hideModal();
        resolve(value);
      };
      dialog.addEventListener('click', e => {
        const btn = e.target.closest('[data-scope]');
        if (!btn) return;
        const value = btn.dataset.scope;
        finish(value === 'cancel' ? null : value);
      });
    });
  }

  /**
   * Show an accessible confirm dialog. Resolves to true/false.
   * Uses the same styling and focus-trap as the scope dialog.
   */
  function showConfirm({ title = '', message = '', confirmText = null, cancelText = null, danger = true } = {}) {
    return new Promise(resolve => {
      const container = document.getElementById('modal-container');
      if (!container) { resolve(false); return; }
      hideModal();
      const confirmLabel = confirmText || t('confirm') || 'Confirm';
      const cancelLabel = cancelText || t('cancel') || 'Cancel';
      container.innerHTML = `
        <div class="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50">
          <div id="confirm-dialog" role="dialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message"
               class="bg-white dark:bg-brown-800 border border-brown-200 dark:border-brown-750 rounded-lg shadow-lg w-full max-w-sm">
            <div class="p-6">
              <h2 id="confirm-title" class="text-lg font-bold font-display text-brown-700 dark:text-cream-100 mb-2">${title || ''}</h2>
              <p id="confirm-message" class="text-sm text-brown-500 dark:text-brown-200 mb-5">${message || ''}</p>
              <div class="flex gap-3 justify-end">
                <button type="button" id="confirm-cancel" class="px-4 py-2 rounded-lg border border-brown-200 dark:border-brown-750 text-sm font-medium text-brown-700 dark:text-cream-100 hover:bg-brown-100 dark:hover:bg-brown-750 transition-colors">${cancelLabel}</button>
                <button type="button" id="confirm-ok" class="px-4 py-2 rounded-lg ${danger ? 'bg-red-600 hover:bg-red-700' : 'bg-primary hover:bg-primary-hover'} text-white text-sm font-semibold transition-colors">${confirmLabel}</button>
              </div>
            </div>
          </div>
        </div>`;
      const dialog = document.getElementById('confirm-dialog');
      const cleanup = setupDialogFocus(dialog, () => finish(false));
      const finish = value => { cleanup(); hideModal(); resolve(value); };
      document.getElementById('confirm-ok').addEventListener('click', () => finish(true));
      document.getElementById('confirm-cancel').addEventListener('click', () => finish(false));
    });
  }

  function hideModal() {
    // Clear the whole container, not just the overlay: leftover whitespace
    // text nodes keep `#modal-container:empty` from matching, leaving an
    // invisible full-screen layer that swallows every click.
    const container = document.getElementById('modal-container');
    if (container) {
      container.innerHTML = '';
    } else {
      const overlay = document.getElementById('modal-overlay');
      if (overlay) overlay.remove();
    }
    if (_modalEscHandler) {
      document.removeEventListener('keydown', _modalEscHandler);
      _modalEscHandler = null;
    }
  }

  /* ───────────────────────────── Nav ─────────────────────────── */

  const NAV_PAGES = [
    { id: 'dashboard', icon: 'home', labelKey: 'nav.dashboard' },
    { id: 'ai',        icon: 'sparkle', labelKey: 'ai.title' },
    { id: 'schedule',  icon: 'calendar', labelKey: 'nav.schedule' },
    { id: 'tasks',     icon: 'check', labelKey: 'nav.tasks' },
    { id: 'exams',     icon: 'file', labelKey: 'nav.exams' },
    { id: 'pomodoro',  icon: 'timer', labelKey: 'nav.pomodoro' },
    { id: 'stats',     icon: 'chart', labelKey: 'nav.stats' },
    { id: 'settings',  icon: 'settings', labelKey: 'nav.settings' },
  ];

  function renderNav() {
    const currentPage = (window.state && window.state.getCurrentPage()) || 'dashboard';
    const t = key => (window.i18n && window.i18n.t(key)) || key.split('.').pop();
    const collapsed = localStorage.getItem('studyflow_sidebar_collapsed') === 'true';
    const collapseLabel = collapsed
      ? t('nav.expandSidebar')
      : t('nav.collapseSidebar');
    const root = document.documentElement;
    root.dataset.sidebarCollapsed = String(collapsed);

    // ── Bottom nav (mobile) ──────────────────────────────────────
    const bottomNavId = 'bottom-nav';
    let bottomNav = document.getElementById(bottomNavId);
    if (!bottomNav) {
      bottomNav = document.createElement('nav');
      bottomNav.id = bottomNavId;
      bottomNav.className = 'md:hidden fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-brown-800 border-t border-brown-200 dark:border-brown-750 safe-area-inset-bottom';
      document.body.appendChild(bottomNav);
    } else {
      bottomNav.className = 'md:hidden fixed bottom-0 inset-x-0 z-40 bg-white dark:bg-brown-800 border-t border-brown-200 dark:border-brown-750 safe-area-inset-bottom';
    }

    bottomNav.innerHTML = `
      <ul class="flex items-center justify-around h-16 px-2">
        ${NAV_PAGES.map(p => `
          <li>
            <button data-page="${p.id}"
              class="flex flex-col items-center gap-0.5 px-2 py-1 rounded-md transition-colors
                     ${p.id === currentPage
                       ? 'text-primary font-bold'
                       : 'text-brown-500 dark:text-brown-200 hover:text-primary'}">
              ${iconMarkup(p.icon, 18)}
              <span class="text-[10px] font-medium">${t(p.labelKey)}</span>
            </button>
          </li>`).join('')}
      </ul>`;

    // ── Sidebar: sibling of content inside #sidebar-slot (desktop flex); drawer on mobile
    const sidebarId = 'sidebar-nav';
    let sidebar = document.getElementById(sidebarId);
    const sidebarSlot = document.getElementById('sidebar-slot');
    if (!sidebar) {
      sidebar = document.createElement('aside');
      sidebar.id = sidebarId;
    }
    if (sidebarSlot && sidebar.parentElement !== sidebarSlot) {
      sidebarSlot.appendChild(sidebar);
    } else if (!sidebarSlot && !sidebar.parentElement) {
      document.body.appendChild(sidebar);
    }
    sidebar.className = 'sidebar-drawer flex flex-col bg-white dark:bg-brown-800 border-e border-brown-200 dark:border-brown-750';
    sidebar.classList.toggle('is-open', document.body.classList.contains('sidebar-drawer-open'));
    sidebar.classList.toggle('is-collapsed', collapsed);

    let backdrop = document.getElementById('sidebar-backdrop');
    if (!backdrop) {
      backdrop = document.createElement('button');
      backdrop.id = 'sidebar-backdrop';
      backdrop.type = 'button';
      document.body.appendChild(backdrop);
    }
    backdrop.setAttribute('aria-label', t('nav.closeNav'));
    let mobileToggle = document.getElementById('mobile-sidebar-toggle');
    if (!mobileToggle) {
      mobileToggle = document.createElement('button');
      mobileToggle.id = 'mobile-sidebar-toggle';
      mobileToggle.type = 'button';
      document.body.appendChild(mobileToggle);
    }
    mobileToggle.className = 'mobile-sidebar-toggle';
    mobileToggle.setAttribute('aria-label', t('nav.openNav'));
    mobileToggle.setAttribute('aria-expanded', String(document.body.classList.contains('sidebar-drawer-open')));
    mobileToggle.innerHTML = iconMarkup('list', 20);

    sidebar.innerHTML = `
      <div class="sidebar-header flex items-center gap-2 p-4 border-b border-brown-100 dark:border-brown-750">
        ${collapsed
          ? '<img src="icons/studyflow-icon-icon.svg" width="22" height="22" class="sidebar-brand-icon" alt="StudyFlow" />'
          : '<img src="icons/studyflow-logo-full.svg" width="136" height="32" class="sidebar-label" alt="StudyFlow" />'}
        <button type="button" data-sidebar-collapse class="sidebar-collapse-button ms-auto" aria-label="${collapseLabel}" title="${collapseLabel}">
          ${iconMarkup(collapsed ? 'right' : 'left', 18)}
        </button>
      </div>
      <nav class="flex-1 px-2 py-3 overflow-y-auto">
        <ul class="space-y-1 list-none m-0 p-0">
          ${NAV_PAGES.map(p => `
            <li>
              <button data-page="${p.id}"
                class="sidebar-nav-item w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors
                       ${p.id === currentPage
                         ? 'bg-primary-50 dark:bg-brown-750 text-primary dark:text-cream-100 font-bold border border-primary-200 dark:border-primary-800'
                         : 'text-brown-700 dark:text-cream-100 hover:bg-brown-100 dark:hover:bg-brown-750'}">
                ${iconMarkup(p.icon, 18)}
                <span class="sidebar-label">${t(p.labelKey)}</span>
              </button>
            </li>`).join('')}
        </ul>
      </nav>`;

    const setDrawer = open => {
      document.body.classList.toggle('sidebar-drawer-open', open);
      sidebar.classList.toggle('is-open', open);
      backdrop.classList.toggle('is-visible', open);
      mobileToggle.setAttribute('aria-expanded', String(open));
    };

    mobileToggle.onclick = () => setDrawer(!document.body.classList.contains('sidebar-drawer-open'));
    backdrop.onclick = () => setDrawer(false);
    sidebar.querySelector('[data-sidebar-collapse]')?.addEventListener('click', () => {
      const next = root.dataset.sidebarCollapsed !== 'true';
      localStorage.setItem('studyflow_sidebar_collapsed', String(next));
      renderNav();
    });

    // Wire up navigation buttons in both navs
    [bottomNav, sidebar].forEach(el => {
      el.querySelectorAll('button[data-page]').forEach(btn => {
        btn.addEventListener('click', () => {
          const page = btn.getAttribute('data-page');
          setDrawer(false);
          if (page === 'ai') {
            if (window.aiAssistant) window.aiAssistant.open();
            return;
          }
          if (window.state) window.state.navigate(page);
        });
      });
    });
  }

  /* ─────────────────────── Date / Time helpers ────────────────── */

  function formatTime(hhmm) {
    if (!hhmm) return '';
    const [h, m] = String(hhmm).split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return hhmm;
    const lang = (window.i18n && window.i18n.getCurrentLang()) || 'en';
    const suffix = h < 12 ? (lang === 'ar' ? 'ص' : 'AM') : (lang === 'ar' ? 'م' : 'PM');
    const h12 = ((h + 11) % 12) + 1;
    const mStr = String(m).padStart(2, '0');
    return `${h12}:${mStr} ${suffix}`;
  }

  function formatTimeRange(start, end) {
    if (!start && !end) return '';
    if (!start) return formatTime(end);
    if (!end) return formatTime(start);
    return `${formatTime(start)} – ${formatTime(end)}`;
  }

  /* ── 12-hour time picker (stores 24h "HH:mm" in a hidden input) ── */
  function parseHHMM(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || '').trim());
    if (!m) return null;
    const h = Math.min(23, Math.max(0, parseInt(m[1], 10)));
    const min = Math.min(59, Math.max(0, parseInt(m[2], 10)));
    return { h, m: min };
  }

  function pad2(n) { return String(n).padStart(2, '0'); }

  function escapeHtml(str) {
    if (typeof str !== 'string') return String(str || '');
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function timePicker(id, value, opts = {}) {
    const tt = key => (window.i18n && window.i18n.t(key)) || key.split('.').pop();
    const parsed = parseHHMM(value);
    const h = parsed ? parsed.h : 0;
    const min = parsed ? parsed.m : 0;
    const h12 = ((h + 11) % 12) + 1;
    const mer = h < 12 ? 'am' : 'pm';
    const optional = !!opts.optional;
    const disabled = opts.disabled ? 'disabled' : '';
    const label = opts.label || tt('time.pick');
    const extra = opts.attrs || '';

    const hourOpts = [];
    if (optional) {
      hourOpts.push(`<option value="" ${parsed ? '' : 'selected'}>—</option>`);
    }
    for (let x = 1; x <= 12; x++) {
      hourOpts.push(`<option value="${x}" ${parsed && x === h12 ? 'selected' : ''}>${pad2(x)}</option>`);
    }
    const minuteOpts = [];
    for (let x = 0; x < 60; x++) {
      minuteOpts.push(`<option value="${x}" ${parsed && x === min ? 'selected' : ''}>${pad2(x)}</option>`);
    }

    const selectCls = 'tp-select border border-gray-300 dark:border-gray-600 rounded-lg px-1.5 py-1 text-sm bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:ring-2 focus:ring-primary outline-none';

    return `
      <div class="time-picker inline-flex items-center gap-1" data-time-picker ${extra}>
        <select data-tp-hour class="${selectCls}" aria-label="${label} – ${tt('time.hour')}" ${disabled}
                onchange="components.syncTimePicker(this)">${hourOpts.join('')}</select>
        <span class="opacity-60 text-sm">:</span>
        <select data-tp-minute class="${selectCls}" aria-label="${label} – ${tt('time.minute')}" ${disabled}
                onchange="components.syncTimePicker(this)">${minuteOpts.join('')}</select>
        <select data-tp-mer class="${selectCls}" aria-label="${label} – ${tt('time.meridiem')}" ${disabled}
                onchange="components.syncTimePicker(this)">
          <option value="am" ${mer === 'am' ? 'selected' : ''}>${tt('time.am')}</option>
          <option value="pm" ${mer === 'pm' ? 'selected' : ''}>${tt('time.pm')}</option>
        </select>
        <input type="hidden" id="${id}" value="${parsed ? pad2(h) + ':' + pad2(min) : ''}" ${opts.inputAttrs || ''}>
      </div>`;
  }

  function syncTimePicker(el) {
    const wrap = el && el.closest ? el.closest('[data-time-picker]') : null;
    if (!wrap) return;
    const hourEl = wrap.querySelector('[data-tp-hour]');
    const minEl = wrap.querySelector('[data-tp-minute]');
    const merEl = wrap.querySelector('[data-tp-mer]');
    const hidden = wrap.querySelector('input[type="hidden"]');
    if (!hidden) return;
    if (!hourEl.value) { hidden.value = ''; return; }
    let h = parseInt(hourEl.value, 10) % 12;
    if (merEl.value === 'pm') h += 12;
    hidden.value = `${pad2(h)}:${pad2(parseInt(minEl.value, 10))}`;
    // Notify listeners that read the hidden input (e.g. onboarding wizard).
    hidden.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function setTimePicker(id, value) {
    const hidden = document.getElementById(id);
    if (!hidden) return;
    const wrap = hidden.closest('[data-time-picker]');
    hidden.value = value || '';
    if (!wrap) return;
    const parsed = parseHHMM(value);
    const hourEl = wrap.querySelector('[data-tp-hour]');
    const minEl = wrap.querySelector('[data-tp-minute]');
    const merEl = wrap.querySelector('[data-tp-mer]');
    if (!parsed) {
      if (hourEl && hourEl.querySelector('option[value=""]')) hourEl.value = '';
      return;
    }
    if (hourEl) hourEl.value = String(((parsed.h + 11) % 12) + 1);
    if (minEl) minEl.value = String(parsed.m);
    if (merEl) merEl.value = parsed.h < 12 ? 'am' : 'pm';
  }

  function formatDate(isoDate) {
    if (!isoDate) return '';
    const lang = (window.i18n && window.i18n.getCurrentLang()) || 'en';
    try {
      return new Date(isoDate + 'T00:00:00').toLocaleDateString(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-US',
        { year: 'numeric', month: 'short', day: 'numeric' });
    } catch {
      return isoDate;
    }
  }

  function getDayName(dayIndex) {
    const lang = (window.i18n && window.i18n.getCurrentLang()) || 'en';
    try {
      const date = new Date(2024, 0, 7 + dayIndex); // 2024-01-07 is Sunday; +0=Sun,+1=Mon…
      return date.toLocaleDateString(lang === 'ar' ? 'ar-EG' : 'en-US', { weekday: 'long' });
    } catch {
      const names = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
      return names[dayIndex] || '';
    }
  }

  /* ──────────────────────── Color Picker ─────────────────────── */

  const PRESET_COLORS = [
    'var(--color-primary)',
    'var(--color-secondary)',
    'var(--text-base)',
    'var(--text-muted)',
  ];

  function colorPicker(containerId, currentColor, onChange) {
    const container = document.getElementById(containerId);
    if (!container) return;

    container.innerHTML = `
      <div class="flex flex-wrap gap-2 p-1" role="group" aria-label="Color picker">
        ${PRESET_COLORS.map(color => `
          <button type="button" data-color="${color}"
            class="w-7 h-7 rounded-full transition-all duration-150 hover:scale-105 focus:outline-none
                   focus:ring-2 focus:ring-offset-2 focus:ring-primary
                   ${color === currentColor ? 'ring-2 ring-offset-2 ring-brown-700 dark:ring-cream-50 scale-105' : ''}"
            style="background-color:${color};"
            aria-label="${color}"
            ${color === currentColor ? 'aria-pressed="true"' : ''}
          ></button>`).join('')}
      </div>`;

    container.querySelectorAll('button[data-color]').forEach(btn => {
      btn.addEventListener('click', () => {
        const color = btn.getAttribute('data-color');
        // Update selection ring
        container.querySelectorAll('button[data-color]').forEach(b => {
          b.classList.remove('ring-2','ring-offset-2','ring-brown-700','dark:ring-cream-50','scale-105');
          b.removeAttribute('aria-pressed');
        });
        btn.classList.add('ring-2','ring-offset-2','ring-brown-700','dark:ring-cream-50','scale-105');
        btn.setAttribute('aria-pressed', 'true');
        if (onChange) onChange(color);
      });
    });
  }

  /* ───────────────────────── Badges ──────────────────────────── */

  const PRIORITY_CONFIG = {
    low:    { label: 'Low',    classes: 'bg-[var(--bg-muted)] text-[var(--text-muted)] dark:bg-[var(--bg-muted)] dark:text-[var(--text-muted)] border border-[var(--border-color)] dark:border-[var(--border-color)]' },
    medium: { label: 'Medium', classes: 'bg-[var(--color-secondary-light)] text-[rgb(var(--warm-orange-800))] dark:bg-[var(--bg-muted)] dark:text-[var(--color-secondary)] border border-[var(--color-secondary-border)] dark:border-[var(--color-secondary-hover)]' },
    high:   { label: 'High',   classes: 'bg-[var(--color-primary-light)] text-[var(--color-primary)] dark:bg-[var(--bg-muted)] dark:text-[var(--color-primary)] border border-[var(--color-primary-border)] dark:border-[var(--color-primary-border)]' },
  };

  function priorityBadge(priority) {
    const cfg = PRIORITY_CONFIG[priority] || PRIORITY_CONFIG.medium;
    const label = window.i18n ? window.i18n.t(`priority.${priority}`) : cfg.label;
    return `<span class="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${cfg.classes}">${label}</span>`;
  }

  function subjectBadge(subjectId) {
    const subjects = (window.storage && window.storage.get('subjects')) || [];
    const subject = subjects.find(s => s.id === subjectId);
    if (!subject) return '';
    const lang = (window.i18n && i18n.currentLang) || 'en';
    const name  = (window.curriculum && window.curriculum.subjectDisplayName(subject, lang)) || subject.name || 'Unknown';
    const color = subject.color || 'var(--color-primary)';
    return `<span class="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold text-white shadow-xs"
                  style="background-color:color-mix(in srgb, ${color} 62%, #000);">${name}</span>`;
  }

  /* ───────────────────────── Empty State ─────────────────────── */

  function emptyState(message, icon = '📭') {
    return `
      <div class="flex flex-col items-center justify-center py-16 px-4 text-center">
        <div class="text-4xl mb-3 opacity-60">${icon}</div>
        <p class="text-[var(--text-muted)] dark:text-[var(--text-muted)] text-sm font-medium max-w-xs">${message}</p>
      </div>`;
  }

  /* ──────────────────── Quick-Add FAB ────────────────────────── */

  function quickAddButton() {
    const existing = document.getElementById('quick-add-fab');
    if (existing) existing.remove();

    const fab = document.createElement('div');
    fab.id = 'quick-add-fab';
    fab.className = 'quick-add-fab fixed z-50 flex flex-col-reverse items-end gap-2.5';

    const t = key => (window.i18n && window.i18n.t(key)) || key;

    fab.innerHTML = `
      <!-- Menu items (hidden by default) -->
      <div id="fab-menu" class="flex flex-col-reverse gap-2 origin-bottom transition-all duration-180 opacity-0 scale-95 pointer-events-none">
        <button data-fab-action="ai"
          class="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-gradient-to-r from-primary to-accent text-white shadow-md text-sm font-bold hover:brightness-110 transition-all">
          ${iconMarkup('sparkle', 18)} ${t('ai.title') || 'المساعد الذكي'}
        </button>
        <button data-fab-action="task"
          class="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[var(--bg-surface)] border border-[var(--border-color)] dark:border-[var(--border-color)] shadow-md text-sm font-medium text-[var(--text-base)] dark:text-[var(--color-cream)] hover:bg-[var(--color-primary-light)] dark:hover:bg-[var(--bg-muted)] transition-colors">
          ${iconMarkup('check', 18)} ${t('fab.addTask')}
        </button>
        <button data-fab-action="exam"
          class="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[var(--bg-surface)] border border-[var(--border-color)] dark:border-[var(--border-color)] shadow-md text-sm font-medium text-[var(--text-base)] dark:text-[var(--color-cream)] hover:bg-[var(--color-primary-light)] dark:hover:bg-[var(--bg-muted)] transition-colors">
          ${iconMarkup('file', 18)} ${t('fab.addExam')}
        </button>
        <button data-fab-action="pomodoro"
          class="flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white dark:bg-[var(--bg-surface)] border border-[var(--border-color)] dark:border-[var(--border-color)] shadow-md text-sm font-medium text-[var(--text-base)] dark:text-[var(--color-cream)] hover:bg-[var(--color-primary-light)] dark:hover:bg-[var(--bg-muted)] transition-colors">
          ${iconMarkup('timer', 18)} ${t('fab.startPomodoro')}
        </button>
      </div>
      <!-- Main FAB button -->
        <button id="fab-main"
          class="w-13 h-13 rounded-full bg-[var(--color-primary)] hover:bg-[var(--color-primary-hover)] shadow-lg text-white text-3xl flex items-center justify-center transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]"
          aria-label="${(window.i18n && window.i18n.t('fab.quickAdd')) || 'Quick add'}" aria-expanded="false" aria-haspopup="true">
          ${iconMarkup('plus', 24, 'transition-transform duration-180')}
        </button>`;

    document.body.appendChild(fab);

    const mainBtn = fab.querySelector('#fab-main');
    const menu    = fab.querySelector('#fab-menu');
    const icon    = fab.querySelector('#fab-main svg');
    let open = false;

    const toggle = (force) => {
      open = force !== undefined ? force : !open;
      mainBtn.setAttribute('aria-expanded', String(open));
      if (open) {
        menu.classList.remove('opacity-0','scale-95','pointer-events-none');
        menu.classList.add('opacity-100','scale-100');
        icon.style.transform = 'rotate(45deg)';
      } else {
        menu.classList.add('opacity-0','scale-95','pointer-events-none');
        menu.classList.remove('opacity-100','scale-100');
        icon.style.transform = '';
      }
    };

    mainBtn.addEventListener('click', e => { e.stopPropagation(); toggle(); });
    document.addEventListener('click', () => { if (open) toggle(false); });

    fab.querySelectorAll('[data-fab-action]').forEach(btn => {
      btn.addEventListener('click', e => {
        e.stopPropagation();
        toggle(false);
        const action = btn.getAttribute('data-fab-action');
        if (action === 'ai'       && window.aiAssistant) window.aiAssistant.open();
        if (action === 'task'     && window.state) window.state.navigate('tasks',     { openAdd: true });
        if (action === 'exam'     && window.state) window.state.navigate('exams',     { openAdd: true });
        if (action === 'pomodoro' && window.state) window.state.navigate('pomodoro');
      });
    });
  }

  /* ─────────────────────────── Export ────────────────────────── */

  window.components = {
    icon: iconMarkup,
    showToast,
    showModal,
    showConfirm,
    hideModal,
    showScopeDialog,
    setupDialogFocus,
    renderNav,
    formatTime,
    formatTimeRange,
    escapeHtml,
    timePicker,
    syncTimePicker,
    setTimePicker,
    formatDate,
    getDayName,
    colorPicker,
    priorityBadge,
    subjectBadge,
    emptyState,
    quickAddButton,
  };
})();
