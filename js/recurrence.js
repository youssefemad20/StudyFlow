/**
 * recurrence.js — Unified recurrence engine for StudyFlow
 * Exports window.recurrence
 */
(function () {
  'use strict';

  const FREQ = { NONE: 'none', DAILY: 'daily', WEEKLY: 'weekly', MONTHLY: 'monthly', YEARLY: 'yearly' };
  const DAY_NAMES = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const MAX_SPAN_DAYS = 1000;

  function pad(n) { return String(n).padStart(2, '0'); }

  function toDateStr(d) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function parseDate(dateStr) {
    if (!dateStr) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr));
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0, 0);
    return Number.isNaN(d.getTime()) ? null : d;
  }

  function daysBetween(a, b) {
    return Math.round((b - a) / 86400000);
  }

  function dayName(date) { return DAY_NAMES[date.getDay()]; }

  function legacyToFreq(value) {
    switch (value) {
      case 'once': return FREQ.NONE;
      case 'daily': return FREQ.DAILY;
      case 'monthly': return FREQ.MONTHLY;
      case 'yearly': return FREQ.YEARLY;
      case 'biweekly': return FREQ.WEEKLY;
      case 'weekly':
      default: return FREQ.WEEKLY;
    }
  }

  function defaultFreqFor(item, fallback) {
    if (fallback) return fallback;
    if (item.day) return FREQ.WEEKLY;
    if (item.date) return FREQ.NONE;
    return FREQ.WEEKLY;
  }

  function normalizeRecurrence(item, fallbackFreq) {
    item = item || {};
    const raw = item.recurrence;
    const legacyInterval = raw === 'biweekly' ? 2 : 1;
    const startDate = item.startDate || item.date || null;

    if (raw && typeof raw === 'object') {
      const freq = Object.values(FREQ).includes(raw.freq) ? raw.freq : defaultFreqFor(item, fallbackFreq);
      return {
        freq,
        interval: Math.max(1, parseInt(raw.interval, 10) || 1),
        byDay: Array.isArray(raw.byDay) && raw.byDay.length
          ? raw.byDay.filter(d => DAY_NAMES.includes(d))
          : (item.day ? [item.day] : []),
        monthDay: raw.monthDay || null,
        nth: raw.nth || null,
        end: normalizeEnd(raw.end),
        exceptions: Array.isArray(raw.exceptions) ? raw.exceptions.slice() : [],
        overrides: (raw.overrides && typeof raw.overrides === 'object') ? raw.overrides : {},
        startDate: raw.startDate || startDate,
      };
    }

    return {
      freq: raw ? legacyToFreq(raw) : defaultFreqFor(item, fallbackFreq),
      interval: legacyInterval,
      byDay: item.day ? [item.day] : [],
      monthDay: null,
      nth: null,
      end: { type: 'never' },
      exceptions: [],
      overrides: {},
      startDate,
    };
  }

  function normalizeEnd(end) {
    if (!end || typeof end !== 'object') return { type: 'never' };
    const type = ['never', 'until', 'count'].includes(end.type) ? end.type : 'never';
    return {
      type,
      until: type === 'until' ? (end.until || null) : null,
      count: type === 'count' ? Math.max(1, parseInt(end.count, 10) || 1) : null,
    };
  }

  function matchesDay(rule, date) {
    const dn = dayName(date);
    if (rule.freq === FREQ.WEEKLY) {
      if (!rule.byDay.length) return true;
      return rule.byDay.includes(dn);
    }
    if (rule.freq === FREQ.MONTHLY) {
      if (rule.nth) {
        const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
        const nth = rule.nth === -1
          ? date.getDate() + 7 > lastDay
          : Math.ceil(date.getDate() / 7) === rule.nth;
        const dayOk = !rule.byDay.length || rule.byDay.includes(dn);
        return nth && dayOk;
      }
      const anchor = rule.startDate ? parseDate(rule.startDate) : null;
      const dom = rule.monthDay || (anchor ? anchor.getDate() : 1);
      return date.getDate() === dom;
    }
    if (rule.freq === FREQ.YEARLY) {
      const anchor = rule.startDate ? parseDate(rule.startDate) : null;
      if (!anchor) return false;
      return date.getMonth() === anchor.getMonth() && date.getDate() === anchor.getDate();
    }
    return true;
  }

  function intervalMatches(rule, date, anchor) {
    if (!anchor) return true;
    const diffDays = daysBetween(anchor, date);
    if (diffDays < 0) return false;
    if (rule.freq === FREQ.DAILY) return diffDays % rule.interval === 0;
    if (rule.freq === FREQ.WEEKLY) return Math.floor(diffDays / 7) % rule.interval === 0;
    if (rule.freq === FREQ.MONTHLY) {
      const months = (date.getFullYear() - anchor.getFullYear()) * 12 + (date.getMonth() - anchor.getMonth());
      return months >= 0 && months % rule.interval === 0;
    }
    if (rule.freq === FREQ.YEARLY) {
      const years = date.getFullYear() - anchor.getFullYear();
      return years >= 0 && years % rule.interval === 0;
    }
    return true;
  }

  function withinEnd(rule, item, dateStr, date) {
    const end = rule.end || { type: 'never' };
    if (end.type === 'until') return !end.until || dateStr <= end.until;
    if (end.type === 'count') {
      const anchor = parseDate(rule.startDate);
      if (!anchor) return true;
      return countOccurrences(rule, item, anchor, date) <= end.count;
    }
    return true;
  }

  function countOccurrences(rule, item, from, to) {
    // Count matching dates inclusively between from and to (bounded).
    let count = 0;
    const cursor = new Date(from);
    let guard = 0;
    while (cursor <= to && guard++ < MAX_SPAN_DAYS) {
      const key = toDateStr(cursor);
      if (matchesDay(rule, cursor) && intervalMatches(rule, cursor, parseDate(rule.startDate)) &&
          !rule.exceptions.includes(key)) {
        count++;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return count;
  }

  function occursOn(item, dateStr) {
    if (!item || !dateStr) return false;
    const date = parseDate(dateStr);
    if (!date) return false;
    const rule = normalizeRecurrence(item);

    if (rule.exceptions.includes(dateStr)) return false;
    if (rule.freq === FREQ.NONE) {
      return (item.date || rule.startDate) === dateStr;
    }

    const anchor = parseDate(rule.startDate);
    if (!matchesDay(rule, date)) return false;
    if (!intervalMatches(rule, date, anchor)) return false;
    return withinEnd(rule, item, dateStr, date);
  }

  function occurrenceFor(item, dateStr) {
    const rule = normalizeRecurrence(item);
    const override = (rule.overrides && rule.overrides[dateStr]) || {};
    return {
      ...item,
      ...override,
      id: item.id,
      occurrenceDate: dateStr,
      date: dateStr,
      recurrenceRule: rule,
    };
  }

  function expandOccurrences(item, from, to, opts = {}) {
    const start = parseDate(from);
    const end = parseDate(to);
    if (!start || !end || end < start) return [];
    const out = [];
    const cursor = new Date(start);
    let guard = 0;
    const limit = opts.limit || MAX_SPAN_DAYS;
    while (cursor <= end && guard++ < limit) {
      const key = toDateStr(cursor);
      if (occursOn(item, key)) {
        out.push(occurrenceFor(item, key));
        if (opts.max && out.length >= opts.max) break;
      }
      cursor.setDate(cursor.getDate() + 1);
    }
    return out;
  }

  /**
   * Idempotently convert every legacy recurrence string to the object form.
   * Returns { changed, count, version }.
   */
  function migrateData(data) {
    if (!data || typeof data !== 'object') return { changed: false, count: 0 };
    if (Number(data.schemaVersion || 0) >= 2) return { changed: false, count: 0 };
    let changed = false;
    let count = 0;
    const arrays = [
      { list: data.lessons, fallback: null },
      { list: data.privateLessons, fallback: null },
      { list: data.hobbies, fallback: null },
      { list: data.tasks, fallback: FREQ.NONE },
    ];
    arrays.forEach(({ list, fallback }) => {
      if (!Array.isArray(list)) return;
      list.forEach(item => {
        if (!item) return;
        if (typeof item.recurrence === 'string' || !item.recurrence) {
          item.recurrence = normalizeRecurrence(item, fallback);
          changed = true;
          count++;
        } else if (typeof item.recurrence === 'object') {
          // Fill missing keys without discarding user data.
          const normalized = normalizeRecurrence(item, fallback);
          if (JSON.stringify(normalized) !== JSON.stringify(item.recurrence)) {
            item.recurrence = normalized;
            changed = true;
          }
        }
      });
    });
    if (changed) data.schemaVersion = 2;
    return { changed, count };
  }

  window.recurrence = {
    FREQ,
    normalizeRecurrence,
    occursOn,
    occurrenceFor,
    expandOccurrences,
    migrateData,
    _toDateStr: toDateStr,
    _parseDate: parseDate,
  };
})();
