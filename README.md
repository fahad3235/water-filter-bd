# Water Filter BD

Offline bilingual (EN/বাংলা) household water filter & purifier maintenance
tracker for Bangladesh — track your RO / UV / UF / carbon / gravity / tap
purifiers, know exactly when each cartridge is due, log every replacement
with its cost, and keep a TDS (total dissolved solids) log with WHO
palatability bands. No build step, no dependencies, no network requests:
open `index.html` and it works. All data stays in your browser
(localStorage). Ships empty — every entry is yours.

## Features

1. **Dashboard** — filter units, cartridges due soon (≤14 days), overdue,
   total spent on cartridges, latest filtered-water TDS with its band, and a
   reminders list sorted by due date (overdue first).
2. **Filter units** — CRUD for purifiers (name, type, brand, location,
   install date, note) with strict validation (install date must be a real
   date, never in the future), search, and a due/overdue-only filter.
3. **Cartridges** — per-unit cartridge register (name, life in months
   1–60, last-changed date, optional typical cost, note). Six one-tap
   quick-add templates (Sediment 6 mo, Activated Carbon 6 mo, RO Membrane
   24 mo, UV Lamp 12 mo, Post-Carbon 12 mo, Mineral 12 mo) with typical
   lives labelled as general manufacturer guidance — always follow your
   purifier manual. Due dates use real calendar-month math (31 Jan + 1 mo
   → 28 Feb). Statuses: On schedule / Due soon / Overdue.
4. **Replacement log** — log a cartridge change (date, cost in whole taka,
   shop/technician, note); the cartridge's last-changed date and next due
   date update automatically; per-cartridge and total spend are tracked.
5. **TDS log** — TDS readings in ppm (0–10,000, tap or filtered) with WHO
   drinking-water palatability bands (Excellent <300, Good 300–600, Fair
   600–900, Poor 900–1200, Unacceptable >1200) and a latest-vs-previous
   trend line for filtered water. Bands are taste guidance only — see
   Limitations.
6. **Bilingual EN/বাংলা** — full UI translation with Bengali digits,
   persisted; JSON export / strict validated import; typed-DELETE erase;
   responsive down to 390px; zero network requests.

## Stack

Vanilla HTML + CSS + JavaScript. No frameworks, no build step, no
dependencies. Pure-logic module (`js/filter.js`) is shared by the browser
app and the Node test suite (UMD).

## Prerequisites

Any modern browser. For the tests: Node.js 18+ (uses only built-in
modules). For the headless-Chrome smoke test: the Playwright-cached
`headless_shell` binary used by the factory harness.

## Install & run

```sh
# Just open it — no install needed:
open index.html        # or double-click it in your file manager

# Serve locally (optional):
python3 -m http.server 8000
# then visit http://localhost:8000
```

## Development commands

```sh
node tests/test.js          # Node unit tests (106 checks)
node tests/smoke.mjs 1280   # headless-Chrome smoke, desktop 1280x800
node tests/smoke.mjs 390    # headless-Chrome smoke, mobile 390x844
```

## Data model

Stored in `localStorage` under key `waterFilterBD.v1`:

```json
{
  "app": "water-filter-bd", "version": 1, "lang": "en",
  "units":   [{ "id", "name", "type", "brand", "location", "installDate", "note" }],
  "stages":  [{ "id", "unitId", "name", "lifeMonths", "lastChanged", "costPerChange", "note" }],
  "changes": [{ "id", "stageId", "date", "cost", "shop", "note" }],
  "readings":[{ "id", "date", "tds", "source", "note" }]
}
```

Export downloads this exact JSON; import validates it strictly (correct
`app`/`version`, all arrays present, every unit/stage/change/reading
well-formed, stage→unit and change→stage references resolve) and rejects
anything else without touching existing data.

## Testing

- **Unit tests** — `node tests/test.js`: 106/106 pass. Covers date
  validation (incl. 2026-02-30 and leap years), calendar-month addition
  with day clamping, due-date/status boundaries (due today, 14 vs 15 days,
  overdue), stage sorting, all five TDS band boundaries, every validator's
  pass/fail cases, aggregates (totals, latest reading incl. same-date
  tie-break), strict import validation, Bengali-digit/taka formatting, and
  full EN↔BN i18n key parity.
- **Headless-Chrome smoke** — `node tests/smoke.mjs`: 64/64 pass at
  1280×800 and 64/64 at 390×844. Verified live in the page: load state,
  unit validation (future install date rejected), unit add + search,
  quick-add cartridges with real due dates (sediment overdue by 135 days,
  RO membrane due 2028-01-15), custom-stage validation, replacement
  logging moving the due date and clearing the overdue stat, TDS validation
  / bands / trend, reading delete, export toast, bad-import rejection,
  good-import replacement, reload persistence, Bangla toggle with Bengali
  digits, typed-DELETE erase, no horizontal overflow, 0 console errors,
  0 failed network requests at both widths. Screenshots read and verified:
  `tests/smoke-1280.png`, `tests/smoke-390.png` (the "All data erased."
  toast visible in both shots is the final erase step of the test itself).

## Deployment

GitHub Pages (static site, `main` branch, root). No build step.

## Limitations

- **TDS bands are palatability guidance, not a safety verdict.** The WHO
  bands describe taste/acceptability; low TDS does not prove water is
  microbiologically safe, and high TDS does not prove it is unsafe. Only a
  laboratory test can judge safety. The app states this in the TDS tab and
  the README.
- **Typical cartridge lives are general guidance.** The quick-add
  templates use commonly cited manufacturer lives; your purifier's manual
  and your water quality decide the real interval — every value is
  editable.
- Data lives only in the browser's localStorage on one device: no sync,
  no backup unless you export the JSON yourself.
- No reminders outside the app (no push notifications); the dashboard
  shows what is due when you open it.

## Status

Factory run #464 (2026-11-27, 18:00 Asia/Dhaka). Complete and verified —
see `TEST_RESULTS.md`.
