# Issues

Status of the Stage-2 bug list from `PROJECT_BRIEF.md` and accepted limitations.

## Fixed in v16 (Part A)

| ID | Severity | Root cause | Fix / test |
|----|----------|------------|------------|
| BUG-1 | HIGH | Onboarding wrote `{going}` with no times; dashboard assumed strings | Defaults `08:00–14:00` in onboarding/state/dashboard; `regressions.spec.js › BUG-1` |
| BUG-2 | HIGH | `hideModal` removed only the overlay, leaving whitespace so `#modal-container:empty` failed | Clear `container.innerHTML`; `BUG-2` |
| BUG-3 | HIGH | `classList.add(...str.split(' '))` produced empty tokens | `split(/\s+/).filter(Boolean)`; `BUG-3` |
| BUG-4 | HIGH | `const lang` block-scoped in one `else`, used in another | Hoisted to `render()` top; `BUG-4` |
| BUG-5 | LOW | Missing `ai.openPlanner` key | Added EN/AR keys |
| BUG-6 | HIGH | Week view repeated each event in every overlapping hour row | Absolute positioning, one block per occurrence; `BUG-6` |
| BUG-7 | MED | Wizard rendered inside the app shell | `body.onboarding-active` CSS + class; `BUG-7` |
| BUG-8 | HIGH | `phase==='focus'` dropped legacy logs; name vs id mismatch; wrong placeholder; chart ignored dates | Fixed all four; `BUG-8` |
| BUG-9 | MED | Blocking `alert()` for empty title | Inline `role="alert"` message |
| BUG-10 | LOW | Summary used raw English subject names | `curriculum.subjectDisplayName` |
| BUG-11 | MED | `privateLessons[]` never reached `lessons[]` | Promote on finish; merge legacy defensively; clear after; `BUG-11` |
| BUG-12 | LOW | Dark wordmark invisible on dark sidebar | Cream plate in dark mode |
| BUG-13 | LOW | Deprecated meta | Added `mobile-web-app-capable`; `BUG-13` |

## Known / accepted limitations

- **Tailwind CDN production warning** — the app intentionally ships with no build step. Moving to a compiled Tailwind build is out of scope.
- **Warm palette aliases** — `indigo`, `blue`, `red`, etc. intentionally map to the warm red/orange tokens, so some controls look red. This is the established visual identity; changing it would violate the "keep my visual identity" rule.
- **Language toggle** — translations for both languages exist, but `js/app.js` forces Arabic at startup. Re-enabling an EN/AR toggle is a product decision.
- **English display in some legacy data** — demo/legacy subjects without Arabic names still show their stored name.
- **Playwright headless shell** — cannot be downloaded on this network; config uses the full `chromium` channel instead (tests are slower but complete).
- **Demo data overlap** — demo school block can overlap a CS lesson at 08:00–10:00; this is sample-data realism, not a scheduler bug.

## Implemented in v18 (Part A2 & Completion Patch)

- Arabic 12-hour display (Latin digits, no leading zero) and reusable time picker across all time inputs.
- Unified recurrence engine, legacy-string migration with backup (`schemaVersion: 2`), occurrence-aware schedule/dashboard/scheduler/notifications, and AI assistant context.
- Repeat UI with frequency, interval, weekdays, and end rules; recurring tasks with per-date completion; edit/delete scopes (`one`, `following`, `all`) for series.
- Global event detail modal and actions accessible from Week View, Today View, and Dashboard timeline.

## New limitations (v18)

- None in recurrence/scopes; all edit/delete scope options and global event details are fully operational and verified by 42 automated tests.

## Part B audit (B1/B2 hardening + B3–B6)

### Fixed

| Item | Result |
|------|--------|
| B1/B2 ESLint | 0 errors, 0 unused vars, redeclare clean; browser globals whitelisted; 132 style warnings (`no-shadow`, `no-use-before-define`) classified as noise |
| Static allowlist | Positive allowlist (`index.html`, `manifest.json`, `sw.js`, `js/`, `icons/`); 20 private paths return 403/404 |
| Proxy hardening | 1 MB body limit (413), 25 s upstream timeout, generic error messages, 40/min rate limit |
| CSP | Tailwind/Chart.js CDN + Google Fonts origins added; zero violations across all pages |
| XSS | AI reply and all user fields escaped; 50 KB payload bounded and responsive |
| B3 dates | Dashboard rolls date/timeline at midnight; week view is Saturday-first |
| B4 timers | Pomodoro timestamp-based (`endTime`), accurate across time jumps, pause/resume, exactly-once logging, resets on reload, continues across in-app navigation |
| B5 persistence | Corrupt JSON → safe defaults; missing keys filled; future schema boots; export/import deep-equal; reset works; quota errors caught |
| B6 PWA | Manifest installability valid; app shell reloads offline via service worker v19 |
| Minor | Stats pomodoro time renders as 12-hour; sidebar listener null-guarded |

### Verified

- `npx playwright test` — **74 passed**.
- Service worker `studyflow-v19`; `/api/generate` is never cached.

## Final run (B7-B10)

### Decisions made
- ESLint: 0 errors, 0 no-undef, 0 no-unused-vars, 0 no-redeclare, 0 no-use-before-define; 29 no-shadow warnings are noise (inner `t` fallback aliases shadow the module-level `t`). No code change required.
- Native dialogs: all native dialog calls found by scan (8 confirm() + 5 alert()) replaced with the shared accessible modal/toast; zero native alert/confirm/prompt remain.

### Step log
- Step 1 (ESLint): 0 errors, 29 shadow-only warnings; temp config removed.
- Step 2 (dialogs): added `showConfirm`; 8 confirm() + 5 alert() replaced; deep-link init-order bug fixed; `confirm-modal` 4/4.
- Step 3 (AI): 30 s client timeout; friendly localized error mapping; no raw server text; `ai-assistant` 10/10; SW v20.
- Step 4 (scheduler): `scheduler-b8` 8/8; no bug found.
- Step 5 (curriculum): exhaustive API sweep of **64/64** valid stage/grade/system/track/term/elective combinations returns non-empty, unique, well-formed subjects (16 elective combinations); 15 onboarding grades verified against `resolveSubjects`; 30 settings stage/grade/system applications verified; onboarding finish persists curriculum. **No wrong/missing subjects and no crashes found.** `curriculum-paths` 4/4.

- Step 6 (B10 UX/a11y/perf): axe (wcag2a/aa/21aa) audited on all 7 pages + onboarding steps 0-1 + opened task/exam modals: **0 violations** after fixes. Fixes: `for`/aria-labels on all form controls (settings curriculum selects, pomodoro steppers, notification toggle, task/schedule/exam/onboarding forms, task checkboxes); pomodoro stepper accessible names; `gray-400` alias darkened (brown-400 -> brown-500) for muted text; subject/event/exam pills darkened with `color-mix(62% + black)` so white text passes; priority/countdown orange text darkened to orange-800; stats amber tip darkened; settings delete buttons red-400 -> red-600; streak card orange-700 with white text; schedule location opacity removed; `overflow-x: clip` on html/body fixes off-canvas sidebar drawer causing 360px document overflow.
- Decisions (B10): `gray-400` now aliases brown-500 (same warm hue, one step darker) instead of chasing dozens of call sites; subject pills keep white text on a darkened (62% + black) subject color rather than switching to tinted pills.
- Perf (seeded stress): 500 tasks rendered in 999 ms (500 rows), 200 exams in 1025 ms (200 cards), no page errors. Lighthouse vs localhost (CDN Tailwind): Performance 47, Accessibility 98, Best Practices 100, SEO 100 (FCP 3.8s, LCP 3.8s, TBT 2140ms, CLS 0.104) -- re-measured after Step 7 compiled CSS.
- Responsive: no horizontal document overflow at 360/768/1280 on all 7 pages; mobile nav toggle >= 40px, sidebar items >= 36px. `b10-ux-a11y-perf` 12/12.

- Step 7 (compiled Tailwind): Tailwind v3.4 build (`npm run build:css`, `tailwind.config.js` mirroring the former inline CDN config, `src/tailwind.css` -> `css/app.css`, 57 KB minified). Removed `cdn.tailwindcss.com` script/config from `index.html`; CSP tightened (CDN + `'unsafe-eval'` removed from script-src/style-src; `'unsafe-inline'` kept for inline handlers/styles). `css/` added to the static allowlist and SW precache (v24); Tailwind CDN dropped from SW CDN cache. Verified: 0 CSP violations / 0 console errors in browser; B10 (12/12) + B3-B6 (22/22) pass on compiled CSS; offline shell still reloads via SW. Lighthouse after compile: Performance **90** (was 47), Accessibility 98, Best Practices 100, SEO 100; FCP 2.4s, TBT 210ms (was 2140ms), CLS 0.
- Decisions (Step 7): keep Chart.js on jsDelivr CDN (cached by SW) -- bundling it was out of scope; rebuild CSS manually via `npm run build:css` (documented in README).

- Step 8 (final pass): full suite **111 passed, 1 failed** -- the failure was `b1b2-audit` asserting the old Tailwind CDN origin in CSP; updated to assert the tightened policy (no `cdn.tailwindcss.com`, no `'unsafe-eval'`). Added `final-pass.spec.js` (fresh-user onboarding -> reload lands on dashboard with seeded subjects; returning-user deep link `#exams` survives reload; settings theme + name persist across reload): **3/3**. Suite total now **115 tests**.

- Step 9 (docs): README rewritten with build/run/test commands, data-model, and security sections; CHANGELOG v24 final-run entry added.
