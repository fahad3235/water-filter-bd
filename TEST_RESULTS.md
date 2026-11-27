# TEST_RESULTS.md — Water Filter BD (factory run, 2026-11-27 18:00 Asia/Dhaka)

## Unit tests — `node tests/test.js`

**106 passed, 0 failed.**

Coverage: date validation (2026-02-30 rejected, 2028-02-29 leap accepted,
bad formats rejected); calendar-month addition with day clamping (31 Jan + 1
mo → 28 Feb 2026 / 29 Feb 2028; Dec rollover); due dates (6 mo from
2026-05-27 = 2026-11-27; RO membrane 24 mo); status boundaries (due today =
due_soon, 14 days = due_soon, 15 days = ok, 1 day past = overdue); stage
sorting (earliest due first, input unmutated); TDS band boundaries at 300 /
600 / 900 / 1200 ppm (299/300, 599/600, 899/900, 1199/1200); validators for
unit / stage / change / reading (every pass and fail case, incl. life 0/61/
6.5/abc, cost 0/1,000,001/12.5, TDS 10,001/−1, bad source, future dates);
aggregates (total spent ৳4,500; per-stage ৳2,000/৳2,500; latest reading incl.
same-date tie-break to the most recent entry; status counts 1/1/1/1);
templates (6, lives 1–60, sediment 6 / RO membrane 24 / UV lamp 12);
strict import validation (valid pass; wrong app, version 2, missing arrays,
unknown unit/stage refs, duplicate unit id, bad reading — all rejected);
formatting (Bengali digits, ৳1,200 / ৳১,২০০); i18n EN↔BN key parity with no
empty strings, template/type/band labels in both languages.

## Headless-Chrome smoke — `node tests/smoke.mjs 1280` and `390`

**64 passed, 0 failed at 1280×800. 64 passed, 0 failed at 390×844.**

Verified live in the page: title/heading/tagline, 5 tabs, 5 dashboard
stats, empty reminders state; unit validation (future install date 2027-01-01
rejected, nothing stored), unit add (Kitchen RO, Pureit, install 2026-01-15,
stored type ro), dashboard units stat 1; search (zzz hides, kitchen finds);
quick-add sediment (due 2026-07-15, overdue badge, stored life 6) and RO
membrane (due 2028-01-15); dashboard overdue 1 and reminder "overdue by 135
days"; custom stage validation (life 0 rejected, 2 stages kept), carbon stage
due 2026-12-01, dashboard due-soon 1; replacement log (change 2026-11-27,
৳1,200, Filter House — last-changed moved, due now 2027-05-27, overdue stat
0, spent ৳1,200); TDS (20,000 rejected; 88 ppm Excellent; tap 450 Good;
filtered 95 → trend "up 7 ppm"; dashboard latest TDS 95 ppm); reading delete
(2 remain); export toast; bad import rejected with units kept; good import
replaces units/readings (Imported RO, 1 reading); imported unit survives
reload; Bangla toggle (tagline কার্ট্রিজ, tab টিডিএস লগ, units stat ১,
language persisted) and back to English; erase via window.prompt (wrong word
keeps data, DELETE erases units/stages/changes/readings); no horizontal
overflow; 0 console errors; 0 failed network requests at both widths.

Screenshots read and verified: `tests/smoke-1280.png`, `tests/smoke-390.png`
(clean layout, correct figures; the "All data erased." toast visible in
both shots is the final erase step of the test itself).

## Repairs

2 real bugs found by tests and fixed in app code (test expectations were
also corrected once, after hand-verification):
1. `latestReading` tie-break: two filtered readings on the same date
   returned the older one (stable sort kept insertion order). Fixed to break
   ties toward the most recently added entry; unit test added.
2. Dashboard stats went stale after a language toggle while another tab
   was active (renderDashboard only ran on the dashboard tab). Fixed by
   rendering dashboard stats on every render; smoke check added.
