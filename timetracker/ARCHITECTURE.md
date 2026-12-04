# Work Hours Tracker — Architecture, HLD & LLD

TimeTracker (`Work Hours Tracker`) is a **zero-dependency, mobile-first, 100% on-device Progressive Web App (PWA)** built with native **Web Components**, **IndexedDB** + `localStorage`, and a custom HiDPI `<canvas>` bar chart, bundled into a single self-contained [`index.html`](./index.html) via [`build.py`](./build.py).

---

## 1. Architectural Principles

1. **Zero External Runtime Dependencies:** No Tailwind CDN, Chart.js CDN, Lucide CDN, or Google Fonts. All styles, inline SVG icons, `<canvas>` charts, date/weekend calculations, and live shift timer logic run locally on-device.
2. **Mobile-First Ergonomics:**
   - `16px` input font sizes (`inputmode="numeric"`) prevent iOS Safari zoom on focus.
   - Touch targets `>= 42px`, safe-area viewport insets, and `overflow-x: hidden`.
   - Responsive grid reorders sections on phones (`KPIs → Log Form → Daily Chart → Entries → Standard Hours & Holidays`) while keeping a 2-column workspace on desktop (`>= 920px`).
3. **Dual Execution Mode:**
   - **PWA Mode (HTTP/HTTPS):** Registers [`sw.js`](./sw.js) and [`manifest.webmanifest`](./manifest.webmanifest) for offline Cache Storage, home-screen install, and `navigator.storage.persist()`.
   - **Standalone File Mode (`file://` / `content://`):** [`build.py`](./build.py) inlines CSS, the 512×512 icon, and an IIFE JS bundle directly into [`index.html`](./index.html), skipping Service Worker registration when opened directly as a local file.
4. **Unidirectional State + Event Bus:** Components mutate [`TimeStore`](./src/store.js) directly or dispatch bubbling `CustomEvent`s (`time:*`) handled by [`src/app.js`](./src/app.js), which drives modals, toasts, and file import/export.

---

## 2. High-Level Design (HLD)

### 2.1 System & Layer Architecture

```mermaid
flowchart TD
    User["Mobile / Desktop User"] --> Shell["index.html (Single-File App Shell)"]

    subgraph PWA["Offline Runtime Shell"]
        SW["sw.js (Cache-First Service Worker)"]
        Manifest["manifest.webmanifest + timetracker_icon.png"]
    end

    Shell -. "HTTPS / HTTP only" .-> PWA

    subgraph UI["Presentation Layer (Native Web Components)"]
        Header["<time-header>"]
        KPIs["<time-kpis>"]
        Log["<time-log-form> (Timer + Hrs/Mins + Range)"]
        Config["<time-config> (Targets + Holidays)"]
        Chart["<time-chart> (Native Canvas)"]
        Entries["<time-entries>"]
        Modals["<time-edit-modal> & <time-confirm-modal>"]
        Toast["<time-toast>"]
    end

    subgraph App["Application & Domain Layer"]
        Controller["app.js (Event Coordinator & Export/Import)"]
        Store["store.js (TimeStore + Month Summary Engine)"]
        Utils["utils.js (Date, Weekend, Duration, Range Math)"]
    end

    subgraph Data["On-Device Persistence"]
        IDB["IndexedDB: TimeTrackerDB / app_state"]
        LS["localStorage: work_hours_tracker_v2 + timer"]
    end

    Shell --> UI
    UI -- "CustomEvents (time:*)" --> Controller
    Controller --> Store
    Log --> Utils
    Store --> Utils
    Store -- "store.subscribe()" --> Header
    Store -- "store.subscribe()" --> KPIs
    Store -- "store.subscribe()" --> Log
    Store -- "store.subscribe()" --> Config
    Store -- "store.subscribe()" --> Chart
    Store -- "store.subscribe()" --> Entries
    Store <--> IDB
    Store <--> LS
```

### 2.2 Logging, Auto-Fill & Monthly Pace Flow

```mermaid
sequenceDiagram
    actor User
    participant Form as "<time-log-form>"
    participant Store as "TimeStore"
    participant Views as "KPIs / Chart / Entries"

    alt Live Shift Timer
        User->>Form: Tap Start (persists startedAt in localStorage)
        User->>Form: Tap Use Time
        Form->>Form: Fill Hrs & Mins from elapsed ms and reset timer
    end

    User->>Form: Submit Date, Duration (Direct or Start/End - Break), Note
    Form->>Store: addEntry({ id, date, minutes, note })
    Store->>Store: setViewForDate(date) & saveState() to IndexedDB + localStorage
    Store->>Store: notify("entries")
    Store-->>Views: Recalculate getMonthSummary() and re-render
```

---

## 3. Low-Level Design (LLD)

### 3.1 Module Inventory

| Layer | Source File | Responsibility |
| :--- | :--- | :--- |
| Build | [`build.py`](./build.py) | Strips ES `import`/`export`, embeds CSS + base64 icon, writes [`index.html`](./index.html) |
| PWA | [`sw.js`](./sw.js), [`manifest.webmanifest`](./manifest.webmanifest) | Offline asset caching (`timetracker-pwa-v1`) & standalone install metadata |
| Styling & Icons | [`src/styles.css`](./src/styles.css), [`src/icons.js`](./src/icons.js) | Mobile-first responsive CSS & inline SVG `icon(name, size, color)` |
| Utilities | [`src/utils.js`](./src/utils.js) | `getLocalDateISO`, `formatDuration`, `formatShortTick`, `formatTimerClock`, `isWeekendISO`, `computeRangeMinutes` |
| State & Storage | [`src/store.js`](./src/store.js) | `TimeStore` singleton, `IndexedDB` + `localStorage` (`v1`→`v2` migration), timer & `getMonthSummary()` |
| Coordinator | [`src/app.js`](./src/app.js) | Boot sequence, `time:*` listeners, CSV/JSON export & restore, `Escape` modal close, SW registration |
| Components | [`src/components/`](./src/components) | 9 custom elements encapsulating header, KPIs, log form/timer, config, chart, entries, modals, toasts |

### 3.2 Data Models & Storage Schema

```mermaid
classDiagram
    class Entry {
        +string id
        +string date
        +number minutes
        +string note
    }

    class Config {
        +string targetMode
        +number dailyStandardMins
        +number monthlyTargetMins
    }

    class TimerState {
        +boolean running
        +number|null startedAt
        +number accumulatedMs
    }

    class MonthSummary {
        +string prefix
        +string monthLabel
        +number daysInMonth
        +number totalLoggedMins
        +number autoFilledOffMins
        +number offDaysCount
        +number totalCreditedMins
        +number remainingOpenWorkdaysFromToday
        +number monthlyTargetMins
        +number remainingMins
        +number pct
    }

    class TimeStore {
        +number viewYear
        +number viewMonth
        +string inputMode
        +Config config
        +string[] holidays
        +Entry[] entries
        +TimerState timer
        +init()
        +getMonthSummary() MonthSummary
        +addEntry(entry)
        +updateEntry(id, patch)
        +deleteEntry(id)
        +startTimer()
        +pauseTimer()
        +resetTimer()
    }

    TimeStore o-- Entry
    TimeStore *-- Config
    TimeStore *-- TimerState
    TimeStore ..> MonthSummary : computes
```

**On-Device Storage Keys:**
- **IndexedDB:** Database `TimeTrackerDB` (v1), object store `app_state`, key `'state'` stores `{ config, holidays, entries }`.
- **`localStorage`:**
  - `work_hours_tracker_v2`: Synced copy/fallback of `{ config, holidays, entries }`.
  - `work_hours_tracker_v1`: Legacy decimal-hour format migrated automatically to integer `minutes` on startup if `v2`/IDB is empty.
  - `work_hours_tracker_timer_v1`: `{ running, startedAt, accumulatedMs }` so the live shift timer survives page/browser closes.

### 3.3 Core Formulas (`store.getMonthSummary()`)

1. **Per-Day Aggregation:** Sums `minutes` by `YYYY-MM-DD` for the active `viewYear`/`viewMonth`.
2. **Weekend & Holiday Auto-Fill:** For each day `d` (`1..daysInMonth`):
   - `isOff = isWeekendISO(iso) || holidaySet.has(iso)`
   - If `isOff`: `creditedForDay = max(logged, dailyStdMins)`, `autoFilledOffMins += max(0, creditedForDay - logged)`.
   - Else: `creditedForDay = logged`; if `iso >= todayISO && logged === 0`, increments `remainingOpenWorkdaysFromToday`.
3. **Targets & KPIs:**
   - `monthlyTargetMins`: `dailyStdMins * daysInMonth` when `targetMode === 'fullmonth'`, else `config.monthlyTargetMins`.
   - `monthlyAvgMins`: `round(totalLoggedMins / loggedDaysCount)`.
   - `remainingMins`: `monthlyTargetMins - totalCreditedMins`.
   - Daily Pace (when `remainingMins > 0` and `remainingOpenWorkdaysFromToday > 0`): `round(remainingMins / remainingOpenWorkdaysFromToday)`.

### 3.4 Component Event & Reactivity Matrix

| Component | Subscribes to `store` | Dispatches `CustomEvent` (`bubbles: true`) |
| :--- | :--- | :--- |
| `<time-header>` | Yes (month label) | None |
| `<time-kpis>` | Yes | None |
| `<time-log-form>` | Yes (`inputMode`, `timer`) | `time:toast` |
| `<time-config>` | Yes | `time:toast` |
| `<time-chart>` | Yes | None |
| `<time-entries>` | Yes | `time:export-csv`, `time:export-json`, `time:import-json`, `time:clear-month`, `time:edit-entry`, `time:delete-entry`, `time:toast` |
| `<time-edit-modal>` | No | `time:toast` |
| `<time-confirm-modal>` | No | None |
| `<time-toast>` | No | None (exposes `.show(message, type)`) |

### 3.5 Build & Service Worker Pipeline

1. **Build ([`build.py`](./build.py)):** Concatenates [`src/styles.css`](./src/styles.css), base64-encoded [`timetracker_icon.png`](./timetracker_icon.png), and the 12 JS modules in `MODULE_ORDER` into [`index.html`](./index.html) wrapped in `(() => { 'use strict'; ... })();`.
2. **Service Worker ([`sw.js`](./sw.js)):**
   - **Install:** Pre-caches `./`, `./index.html`, `./manifest.webmanifest`, `./timetracker_icon.png` into `timetracker-pwa-v1` and calls `skipWaiting()`.
   - **Fetch:** Serves cached `./index.html` for `navigate` requests when offline, and cache-first for `GET` assets.
