# Changelog

All notable changes to StudyFlow are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/); versions match the service-worker cache name.

## [v16] — Part A: bug-fix & test-hardening pass

### Fixed
- **BUG-1** – School day persisted with only `going:true` no longer crashes the dashboard; missing times fall back to `08:00–14:00` in onboarding, state, and dashboard.
- **BUG-2** – Closing a modal now clears `#modal-container`, so the `:empty` rule applies and the invisible overlay no longer swallows clicks.
- **BUG-3** – Priority class application tolerates irregular whitespace instead of throwing `DOMTokenList` errors.
- **BUG-4** – `lang` is declared once at the top of the exams renderer, fixing the `ReferenceError` in the study-plan section.
- **BUG-5** – Added the missing `ai.openPlanner` translation (EN/AR).
- **BUG-6** – Week view positions one absolutely-placed block per event, so school is no longer duplicated in every hour row.
- **BUG-7** – `body.onboarding-active` hides sidebar, bottom nav, FAB, and mobile toggle during the wizard.
- **BUG-8** – Stats now count legacy sessions (`phase !== 'break'`), match neglected subjects by `subjectId`/name, use the correct `{subject}` placeholder, and render the heatmap for the dates actually passed in.
- **BUG-9** – Task title validation is inline and accessible instead of a blocking `alert()`.
- **BUG-10** – Onboarding summary shows curriculum display names.
- **BUG-11** – Private lessons are promoted into the canonical `lessons[]` array on finish; legacy `privateLessons[]` are merged defensively in the schedule and cleared after migration.
- **BUG-12** – Added a cream plate behind the sidebar wordmark in dark mode.
- **BUG-13** – Added the modern `mobile-web-app-capable` meta tag.

### Added
- Playwright smoke test and regression suite (`tests/`), npm test scripts, and config.
- `ISSUES.md` tracking fixed bugs and accepted limitations.
- Service-worker cache bumped `studyflow-v15` → `studyflow-v16`.

### Changed
- README corrected to Arabic-first UI, 7-step onboarding, Saturday-first week, and Node server/testing instructions.

## [v15] — Initial audited baseline

- Pre-existing application state captured for comparison.
