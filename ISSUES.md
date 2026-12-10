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

## Deferred to Part A2 (by design)

- 12-hour Arabic time display and the custom time picker (Feature 1).
- Google-Calendar-style recurrence, unified event model, and migration (Feature 2).
