# Recurrence Design Note

> Status: implemented in v17. The engine (`js/recurrence.js`), migration, repeat forms, recurring tasks,
> and delete scopes are live; per-occurrence edit overrides are supported by the model but not yet exposed in the UI.

## Goal
Replace the ad-hoc `recurrence: 'weekly'|'biweekly'|'once'` strings with a Google-Calendar-style
rule while keeping all existing views working and migrating old data safely.

## Data model
Each schedulable item (`lessons[]`, `hobbies[]`, `tasks[]`) gains an optional object:

```js
recurrence: {
  freq: 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly',
  interval: 1,                 // every N days/weeks/months/years
  byDay: ['saturday', ...],    // weekly (and monthly nth) weekdays
  monthDay: 15,                // monthly day-of-month (optional)
  nth: 2,                      // monthly nth weekday, -1 = last (optional)
  end: { type: 'never' | 'until' | 'count', until: 'YYYY-MM-DD', count: 10 },
  exceptions: ['YYYY-MM-DD'],  // deleted single occurrences
  overrides: {                 // edited single occurrences
    'YYYY-MM-DD': { start: '17:00', end: '18:00', title: '…', notes: '…' }
  },
  startDate: 'YYYY-MM-DD'      // anchor for interval/count math
}
```

Legacy strings normalize as: `once→none`, `weekly→weekly/1`, `biweekly→weekly/2`,
`daily/monthly/yearly` map directly. Items without a rule default to weekly on `item.day`.
All dates are local `YYYY-MM-DD` strings; no UTC/ISO conversion is used.

## Engine (`js/recurrence.js`)
- `normalizeRecurrence(item)` – any legacy/partial shape → complete rule.
- `occursOn(item, dateStr)` – true if the rule (and its `until`/`count` end) includes the date.
- `occurrenceFor(item, dateStr)` – clones the item and applies `overrides[dateStr]`
  (`start`, `end`, `title`, `notes`, `location`), adding `occurrenceDate`.
- `expandOccurrences(item, from, to)` – day-by-day expansion with a hard safety cap.
- `migrateData(data)` – idempotently converts every lesson/hobby/task.

All consumers (`state.getItemsForDate`, schedule, dashboard, scheduler, notifications)
already funnel through `state._occursOn`, so they inherit the new rules automatically.
Display code calls `state._occurrenceFor` so per-date overrides (time/title changes) win.

## Migration
`storage.getAll()` calls `migrateData`. On the first change it copies the untouched raw
payload to `studyflow_v1_backup_pre_recurrence` **before** rewriting `studyflow_v1`,
bumps `schemaVersion` to `2`, and saves. Running it again is a no-op.

## Edit / delete scopes
The event dialog offers: only this occurrence (write to `overrides`/`exceptions`),
this and following (truncate via `end.until` + create a new series), or all
(replace the rule). The Manage tab lists each series once, never its occurrences.

## Recurring tasks
Tasks keep one record with a rule plus `completedDates: { 'YYYY-MM-DD': true }`.
Completion is per-occurrence; the recurring task appears last inside a day and never
duplicates the source record.
