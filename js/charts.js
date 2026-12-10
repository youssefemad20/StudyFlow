// Charts Module
// Exports: window.charts

(function () {
  'use strict';

  const instances = {}; // id -> Chart instance

  function isDark() {
    return document.documentElement.classList.contains('dark');
  }

  function themeColors() {
    return {
      grid: colorWithAlpha('var(--text-base)', 0.08),
      text: resolveColor('var(--text-muted)'),
      bg: resolveColor('var(--bg-surface)'),
    };
  }

  function resolveColor(color) {
    const probe = document.createElement('span');
    probe.style.color = color;
    document.body.appendChild(probe);
    const resolved = getComputedStyle(probe).color;
    probe.remove();
    return resolved;
  }

  function colorWithAlpha(color, alpha) {
    const channels = resolveColor(color).match(/[\d.]+/g);
    return channels ? `rgba(${channels[0]}, ${channels[1]}, ${channels[2]}, ${alpha})` : color;
  }

  function destroyChart(id) {
    if (instances[id]) {
      instances[id].destroy();
      delete instances[id];
    }
  }

  function destroyAll() {
    Object.keys(instances).forEach(id => {
      try { instances[id].destroy(); } catch (_) {}
      delete instances[id];
    });
  }

  /**
   * Bar chart: hours studied per subject for the week.
   * @param {string} containerId  - id of a <canvas> element
   * @param {Array}  weekStats    - [{ subject, hours, color }]
   */
  function renderHoursChart(containerId, weekStats) {
    destroyChart(containerId);
    const canvas = document.getElementById(containerId);
    if (!canvas) return;
    if (typeof Chart === 'undefined') return;

    const tc = themeColors();
    const labels = (weekStats || []).map(s => s.subject || 'Unknown');
    const data   = (weekStats || []).map(s => +(s.hours || 0).toFixed(2));
    const colors = (weekStats || []).map(s => s.color || 'var(--color-primary)');

    instances[containerId] = new Chart(canvas, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: window.i18n ? i18n.t('stats.hoursPerSubject') : 'Hours studied',
          data,
          backgroundColor: colors.map(c => colorWithAlpha(c, 0.8)),
          borderColor: colors.map(resolveColor),
          borderWidth: 2,
          borderRadius: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.parsed.y.toFixed(1)} h`,
            },
          },
        },
        scales: {
          x: {
            ticks: { color: tc.text, font: { size: 11 } },
            grid: { color: tc.grid },
          },
          y: {
            beginAtZero: true,
            ticks: { color: tc.text, font: { size: 11 } },
            grid: { color: tc.grid },
          },
        },
      },
    });
  }

  /**
   * Doughnut chart: tasks done vs remaining.
   * @param {string} containerId
   * @param {number} done
   * @param {number} total
   */
  function renderTasksChart(containerId, done, total) {
    destroyChart(containerId);
    const canvas = document.getElementById(containerId);
    if (!canvas) return;
    if (typeof Chart === 'undefined') return;

    const remaining = Math.max(0, (total || 0) - (done || 0));
    const tc = themeColors();

    instances[containerId] = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels: [
          window.i18n ? i18n.t('tasks_filter_done') : 'Completed',
          window.i18n ? i18n.t('pending') : 'Remaining'
        ],
        datasets: [{
          data: [done || 0, remaining],
          backgroundColor: [resolveColor('var(--color-primary)'), resolveColor('var(--bg-muted)')],
          borderColor: [tc.bg, tc.bg],
          borderWidth: 2,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: true,
        cutout: '70%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { color: tc.text, font: { size: 11, family: 'Tajawal' }, padding: 12 },
          },
          tooltip: {
            callbacks: {
              label: ctx => `${ctx.label}: ${ctx.parsed}`,
            },
          },
        },
      },
    });
  }

  /**
   * 7-day activity heatmap using inline SVG.
   * @param {string} containerId - id of a <div> element
   * @param {Array}  streakData  - [{ date: 'YYYY-MM-DD', active: bool }] length 7, oldest first
   */
  function renderStreakChart(containerId, streakData) {
    const container = document.getElementById(containerId);
    if (!container) return;

    const data = streakData || [];
    const tc = themeColors();
    const size = 32;
    const gap  = 6;
    const totalW = 7 * (size + gap) - gap;

    const dayKeys = ['day_sun', 'day_mon', 'day_tue', 'day_wed', 'day_thu', 'day_fri', 'day_sat'];
    const daysEn = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const days = dayKeys.map((k, idx) => (window.i18n ? i18n.t(k) : daysEn[idx]));

    // Map date -> active
    const actMap = {};
    data.forEach(d => { actMap[d.date] = d.active; });

    // Render exactly the dates the caller computed (keeps the heatmap in sync
    // with the selected week header). Fall back to the last 7 days if empty.
    const today = new Date();
    const fallback = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      fallback.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    }
    const orderedKeys = (data.length ? data.map(d => d.date) : fallback);
    const squares = [];
    for (let i = 0; i < orderedKeys.length; i++) {
      const key = orderedKeys[i];
      const d = new Date(key + 'T12:00:00');
      const active = !!actMap[key];
      const dayLabel = days[d.getDay()];
      const x = i * (size + gap);
      const fill = resolveColor(active ? 'var(--color-primary)' : 'var(--bg-muted)');
      const stroke = resolveColor(active ? 'var(--color-primary-hover)' : 'var(--border-color)');
      squares.push(`
        <g>
          <rect x="${x}" y="18" width="${size}" height="${size}" rx="6"
            fill="${fill}" stroke="${stroke}" stroke-width="1.5"
            aria-label="${key} ${active ? 'active' : 'inactive'}"/>
          <text x="${x + size / 2}" y="13" text-anchor="middle"
            font-size="10" fill="${tc.text}" font-family="Tajawal, sans-serif">${dayLabel}</text>
        </g>
      `);
    }

    const svgH = size + 24;
    container.innerHTML = `
      <svg width="${totalW}" height="${svgH}" viewBox="0 0 ${totalW} ${svgH}"
        style="overflow:visible" aria-label="7-day activity heatmap">
        ${squares.join('')}
      </svg>
    `;
  }

  window.charts = {
    renderHoursChart,
    renderTasksChart,
    renderStreakChart,
    destroyAll,
  };
})();
