# MotoTrack — Architecture, HLD & LLD

MotoTrack is built as a **zero-dependency, 100% on-device Progressive Web App (PWA)** using native **Web Components**, **IndexedDB**, and a **pure-JS 7-segment LCD reader**, bundled into a single self-contained [`index.html`](./index.html) via [`build.py`](./build.py).

---

## 1. Architectural Principles

1. **Zero External Runtime Dependencies:** No Tailwind CDN, Chart.js CDN, Lucide CDN, Google Fonts, or Tesseract CDN. All styles, inline SVG icons, `<canvas>` charts, EXIF parsing, and 7-segment OCR execute locally in the browser.
2. **Dual Execution Mode:**
   - **PWA Mode (HTTP/HTTPS, e.g., GitHub Pages):** Registers [`sw.js`](./sw.js) and links [`manifest.webmanifest`](./manifest.webmanifest) for home-screen installation, offline Cache Storage, and `navigator.storage.persist()`.
   - **Standalone File Mode (`file://` / `content://`):** Because [`build.py`](./build.py) inlines CSS, the 512×512 icon, and an IIFE JS bundle directly into [`index.html`](./index.html), the app renders and runs offline even without a web server (skipping Service Worker registration when `location.protocol` is `file:` or `content:`).
3. **Unidirectional State + Event Bus:** UI components (`<moto-*>`) dispatch bubbling `CustomEvent`s to [`src/app.js`](./src/app.js), which mutates the `MotoStore` singleton in [`src/store.js`](./src/store.js) and notifies subscribed views.
4. **Light-DOM Web Components:** Custom elements share the single inlined stylesheet ([`src/styles.css`](./src/styles.css)) without duplicating CSS inside Shadow DOMs, keeping bundle overhead minimal.

---

## 2. High-Level Design (HLD)

### 2.1 System & Layer Architecture

```mermaid
flowchart TD
    User["Mobile / Desktop User"] --> Shell["index.html (Single-File App Shell)"]

    subgraph PWA["Offline Runtime Shell"]
        SW["sw.js (Cache-First Service Worker)"]
        Manifest["manifest.webmanifest + mototrack_icon.png"]
    end

    Shell -. "HTTPS / HTTP only" .-> PWA

    subgraph UI["Presentation Layer (Native Web Components)"]
        Header["<moto-header>"]
        Stats["<moto-stats>"]
        Drop["<moto-dropzone>"]
        Chart["<moto-chart> (Native Canvas)"]
        Log["<moto-log>"]
        EntryM["<moto-entry-modal>"]
        SyncM["<moto-sync-modal>"]
        Light["<moto-lightbox>"]
        Toast["<moto-toast>"]
    end

    subgraph App["Application & Domain Layer"]
        Controller["app.js (Event Coordinator)"]
        Store["store.js (MotoStore + Mileage Engine)"]
        EXIF["exif.js (EXIF Parser + Image Resizer)"]
        OCR["ocr.js (7-Segment Adaptive Decoder)"]
    end

    subgraph Data["On-Device Persistence & Optional Sync"]
        IDB["IndexedDB: MotoTrackDB / app_state"]
        LS["localStorage (Fallback + Settings + Sync Cfg)"]
        Remote["Optional HTTPS Endpoint (POST / GET JSON)"]
    end

    Shell --> UI
    UI -- "CustomEvents (moto:*)" --> Controller
    Controller --> EXIF
    Controller --> OCR
    Controller --> Store
    EntryM -- "Re-scan Crop" --> OCR
    Store -- "store.subscribe()" --> Stats
    Store -- "store.subscribe()" --> Chart
    Store -- "store.subscribe()" --> Log
    Store <--> IDB
    Store <--> LS
    SyncM -. "Manual Push / Pull" .-> Remote
```

### 2.2 Photo Capture to Mileage Calculation Flow

```mermaid
sequenceDiagram
    actor User
    participant Drop as "<moto-dropzone>"
    participant App as "app.js"
    participant EXIF as "exif.js"
    participant OCR as "ocr.js"
    participant Store as "MotoStore"
    participant Modal as "<moto-entry-modal>"
    participant Views as "Stats / Chart / Log"

    User->>Drop: Select or drop cluster photo(s)
    Drop->>App: dispatch "moto:files-selected"
    loop For each image file
        App->>EXIF: extractExifDate(buf, lastModified, name)
        EXIF-->>App: Local ISO timestamp
        App->>EXIF: fileToResizedDataUrl(file, maxW=1100)
        EXIF-->>App: Resized JPEG dataUrl + offscreen canvas
        opt settings.autoOcr is true
            App->>OCR: detectOdoFromCanvas(canvas, latestOdo, roi)
            OCR-->>App: { odo, odoPreviewUrl }
        end
    end
    App->>Store: addEntries(newItems)
    Store->>Store: Persist to IndexedDB + notify("entries")
    Store-->>Views: Re-render KPIs, Canvas chart, and Log
    opt Single photo imported
        App->>Modal: open(newItem.id)
        User->>Modal: Verify/adjust ODO, enter Litres & Cost, Save
        Modal->>Store: updateEntry(id, payload)
        Store-->>Views: Recompute deltaKm, km/L, and cost/km
    end
```

---

## 3. Low-Level Design (LLD)

### 3.1 Module Inventory

| Layer | Source File | Responsibility |
| :--- | :--- | :--- |
| Build | [`build.py`](./build.py) | Strips ES `import`/`export`, embeds CSS + base64 icon, writes [`index.html`](./index.html) |
| PWA | [`sw.js`](./sw.js), [`manifest.webmanifest`](./manifest.webmanifest) | Offline asset caching (`mototrack-pwa-v1`) & standalone install metadata |
| Seed Data | [`src/sample-data.js`](./src/sample-data.js) | `DEFAULT_ENTRIES` (`test-1`: 35435.2, `test-2`: 35764.6, `test-3`: 36084.9) |
| Styling & Icons | [`src/styles.css`](./src/styles.css), [`src/icons.js`](./src/icons.js) | CSS custom properties, responsive grid, inline SVG `icon(name, size, color)` |
| Media & EXIF | [`src/exif.js`](./src/exif.js) | JPEG `APP1` (`0xFFE1`) TIFF/Exif IFD (`0x9003`/`0x9004`) parser & canvas resize |
| Vision / OCR | [`src/ocr.js`](./src/ocr.js) | Adaptive integral-image thresholding & 7-segment pattern matching |
| State & Storage | [`src/store.js`](./src/store.js) | `MotoStore` singleton, IndexedDB + `localStorage`, mileage/cost computation |
| Coordinator | [`src/app.js`](./src/app.js) | Boot sequence, global `moto:*` event listeners, CSV/JSON export & import, SW reg |
| Components | [`src/components/`](./src/components) | 9 custom elements encapsulating header, KPIs, dropzone, chart, log, modals, toasts |

### 3.2 Data Models & Storage Schema

```mermaid
classDiagram
    class Entry {
        +string id
        +number odo
        +string date
        +number|null litres
        +number|null cost
        +string|null image
        +string|null odoPreview
        +boolean ocrNeedsCheck
        +boolean isTest
    }

    class ComputedEntry {
        +boolean isBaseline
        +boolean odoWarning
        +number deltaKm
        +number|null mileage
        +number|null costPerKm
        +number|null prevLitres
    }

    class Settings {
        +boolean autoOcr
        +string currency
        +ROI roi
    }

    class ROI {
        +number x
        +number y
        +number w
        +number h
    }

    class SyncCfg {
        +string url
        +string token
    }

    class MotoStore {
        +Entry[] entries
        +string chartMode
        +Entry|null lastDeleted
        +SyncCfg syncCfg
        +Settings settings
        +init()
        +getComputedEntries() ComputedEntry[]
        +addEntries(newItems)
        +updateEntry(id, patch)
        +deleteEntry(id)
        +restoreDeleted()
        +saveEntries()
    }

    Entry <|-- ComputedEntry
    Settings *-- ROI
    MotoStore o-- Entry
    MotoStore *-- Settings
    MotoStore *-- SyncCfg
```

**On-Device Storage Keys:**
- **IndexedDB:** Database `MotoTrackDB` (v1), object store `app_state`, key `'entries'` holds the `Entry[]` array (including JPEG `data:image/...` strings).
- **`localStorage`:**
  - `mototrack_minimal_v3`: Fallback for `entries` if IndexedDB is unavailable.
  - `mototrack_settings_v1`: `Settings` JSON (`autoOcr`, `currency`, clamped `roi`).
  - `mototrack_sync_cfg_v1`: `SyncCfg` JSON (`url`, `token`).
- **Storage Persistence:** On startup and when opening `<moto-sync-modal>`, `store.refreshStorageInfo(true)` calls `navigator.storage.persist()` and `navigator.storage.estimate()`.

### 3.3 Core Algorithms & Formulas

#### A. Mileage & Cost Computation (`store.getComputedEntries()`)
1. Entries are sorted chronologically by `new Date(date).getTime()` (tie-breaker: ascending `odo`).
2. For index `idx > 0` with previous entry `prev`:
   - `rawDelta = +(item.odo - prev.odo).toFixed(1)`
   - `deltaKm = Math.max(0, rawDelta)`, `odoWarning = rawDelta <= 0`
   - `mileage = (deltaKm > 0 && prev.litres > 0) ? +(deltaKm / prev.litres).toFixed(2) : null`
   - `costPerKm = (deltaKm > 0 && prev.cost > 0) ? +(prev.cost / deltaKm).toFixed(2) : null`

#### B. Offline 7-Segment ODO Decoder ([`src/ocr.js`](./src/ocr.js))
1. **ROI Extraction:** Crops `canvas` using `clampRoi(roi)` (default `DEFAULT_ROI = { x: 0.65, y: 0.45, w: 0.25, h: 0.12 }`, tuned for TVS Apache clusters; adjustable via sliders in `<moto-entry-modal>`).
2. **Grayscale + Integral Image:** Computes luminance `0.299R + 0.587G + 0.114B` and a 2D prefix-sum table `integ` of size `(sw+1) × (sh+1)`.
3. **Multi-Threshold Sweep:** Runs `decodeWithThreshold()` across factors `[0.86, 0.82, 0.90]` with local window radius `r = 12`:
   - Segments horizontal digit band via row pixel counts (`rowMin = max(3, floor(maxR * 0.15))`, preferred band height `12..65 px`).
   - Splits individual characters via vertical column projections (`colSum >= 2`, width `>= 4 px`, height `>= 13 px`).
   - Narrow glyphs (`bwW / bh < 0.36`) map directly to `'1'`.
   - Wider glyphs sample 7 slanted segment boxes `(a..g)` against a `0.24` foreground density threshold and pick the closest match in `SEG7_TABLE` (Hamming distance `<= 1`).
   - Accepts `>= 5` digits (inserting `.` before the 6th digit if length is 6), prioritizing values within `[latestOdo, latestOdo + 3000]`.

#### C. Native Canvas Chart ([`src/components/moto-chart.js`](./src/components/moto-chart.js))
- Renders HiDPI (`devicePixelRatio` capped at `2`) smooth cubic Bezier curves (`bezierCurveTo`) with vertical linear-gradient area fills, 4 horizontal gridlines, up to 5 X-axis labels, and pointer/touch proximity tooltips (`bestDist <= 38 px`) across 3 modes: `mileage` (`km/L`), `odo` (`km`), and `cost` (`₹/km`).

### 3.4 Component Event & Reactivity Matrix

| Component | Subscribes to `store` | Dispatches `CustomEvent` (`bubbles: true`) |
| :--- | :--- | :--- |
| `<moto-header>` | No (listens to `online`/`offline`) | `moto:open-sync`, `moto:backup-json`, `moto:restore-json`, `moto:export-csv`, `moto:files-selected` |
| `<moto-stats>` | Yes | `moto:edit-entry` (`{ id: null }`) |
| `<moto-dropzone>` | No (updates `store.settings.autoOcr`) | `moto:files-selected` (`{ files }`) |
| `<moto-chart>` | Yes (calls `store.setChartMode`) | None |
| `<moto-log>` | Yes | `moto:edit-entry`, `moto:zoom-entry`, `moto:delete-entry`, `moto:save-inline-fuel`, `moto:clear-all`, `moto:reset-samples` |
| `<moto-entry-modal>` | No (reads/updates `store`) | `moto:toast` |
| `<moto-sync-modal>` | No (reads/updates `store`) | `moto:toast` |
| `<moto-lightbox>` | No | None (closed via backdrop click, X button, or `Escape`) |
| `<moto-toast>` | No | None (exposes `.show(msg, type, onUndo)`) |

### 3.5 Build & Service Worker Pipeline

1. **Build ([`build.py`](./build.py)):** Concatenates [`src/styles.css`](./src/styles.css), base64-encoded [`mototrack_icon.png`](./mototrack_icon.png), and the 15 JS modules in `MODULE_ORDER` into [`index.html`](./index.html) wrapped in `(() => { 'use strict'; ... })();`.
2. **Service Worker ([`sw.js`](./sw.js)):**
   - **Install:** Pre-caches `./`, `./index.html`, `./manifest.webmanifest`, `./mototrack_icon.png` into `mototrack-pwa-v1` and calls `skipWaiting()`.
   - **Activate:** Prunes old cache versions and calls `clients.claim()`.
   - **Fetch:** Cache-first for `GET` requests, falling back to network (and caching basic `200` responses) or `./index.html` when offline.
