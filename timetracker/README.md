# Work Hours Tracker — On-Device Offline PWA

A zero-dependency, mobile-first work hours tracker built with native **Web Components**, **IndexedDB** + `localStorage`, and a custom HiDPI `<canvas>` chart. Runs 100% offline on a phone with no external CDNs.

## Features

- **100% Offline & Zero CDNs:** Self-contained CSS, inline SVG icons, native `<canvas>` bar chart with touch tooltips, and Service Worker caching (`sw.js`).
- **Mobile-First Ergonomics:** `>= 42px` touch targets, `16px` inputs (`inputmode="numeric"`) to prevent iOS Safari zoom, safe-area padding, and mobile-optimized section order (KPIs → Log Form → Daily Chart → Entries → Standard Hours & Holidays).
- **Live Shift Timer:** Start, pause, resume, and fill today's form automatically—persisted across browser/screen closes.
- **Flexible Entry & Auto-Fill:** Log via `Hrs & Mins` (with quick presets) or `Start / End` minus `Break`, while weekends and marked holidays automatically credit your daily standard hours.
- **Portability:** Export monthly CSVs or full JSON Backup/Restore.

## Structure

```text
timetracker/
├── index.html              # Generated self-contained offline PWA bundle
├── manifest.webmanifest    # PWA install metadata
├── sw.js                   # Cache-first Service Worker (timetracker-pwa-v1)
├── timetracker_icon.png    # 512x512 app icon
├── build.py                # Zero-dependency Python bundler for index.html
├── ARCHITECTURE.md         # Architecture, HLD & LLD with Mermaid diagrams
├── src/
│   ├── app.js              # Event wiring, CSV/JSON export & import, SW boot
│   ├── store.js            # TimeStore (IndexedDB + localStorage + live timer)
│   ├── utils.js            # Duration, date, weekend, and range helpers
│   ├── icons.js            # Inline SVG icons
│   ├── styles.css          # Mobile-first stylesheet
│   └── components/         # Native Web Components (<time-*>)
└── archive/                # Legacy work-hours-tracker.html and .docx
```

## Rebuild & Test Locally

```bash
python timetracker/build.py
python -m http.server 8766 --directory timetracker
```
