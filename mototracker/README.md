# MotoTrack — On-Device Offline Bike Mileage Tracker

MotoTrack is a **zero-dependency, 100% on-device Progressive Web App (PWA)** built with native Web Components, IndexedDB, native `<canvas>` charts, and a pure-JS 7-segment LCD odometer reader. It runs offline on a phone with no APK install and no external CDNs.

## Features

- **100% Offline & Zero CDNs:** Self-contained CSS, inline SVG icons, native `<canvas>` charts, EXIF timestamp parser, and offline 7-segment OCR.
- **Photo-First Workflow:** Upload or snap refuel cluster photos, auto-extract capture date/time (EXIF `DateTimeOriginal`/`CreateDate` or filename fallback), and auto-read the odometer reading.
- **Adjustable ODO Crop:** Fine-tune the 7-segment crop box (`X`, `Y`, `Width`, `Height`) directly inside the entry modal and re-scan on-device.
- **Mileage & Fuel Cost Tracking:** Computes `(Current ODO - Previous ODO) / Previous Litres` (`km/L`) and optional `cost/km`, plotted across interactive Mileage, Odometer, and Cost/km charts.
- **On-Device Persistence & Portability:** Stores entries and resized photos in `IndexedDB` (`MotoTrackDB`) with `localStorage` fallback, requests `navigator.storage.persist()`, and supports CSV export, full JSON backup/restore (including photos), and an optional HTTPS sync endpoint.

## Running on Your Phone Offline

1. **PWA Mode (Recommended):** Host `mototracker/` over HTTPS (e.g., GitHub Pages), open it once in Chrome or Safari, and tap **Add to Home Screen**. The Service Worker (`sw.js`) caches all app assets for offline use.
2. **Direct File Mode:** Open `index.html` directly—all styles, icons, logic, and sample data are bundled into the single file with no external requests.

## Project Structure

```text
mototracker/
├── index.html              # Generated self-contained offline PWA bundle
├── manifest.webmanifest    # PWA install metadata
├── sw.js                   # Cache-first Service Worker (mototrack-pwa-v1)
├── mototrack_icon.png      # 512x512 app icon
├── build.py                # Zero-dependency Python bundler for index.html
├── ARCHITECTURE.md         # Architecture, HLD & LLD with Mermaid diagrams
├── src/
│   ├── app.js              # Event coordinator, CSV/JSON import-export, SW boot
│   ├── store.js            # MotoStore (IndexedDB + mileage/cost engine)
│   ├── ocr.js              # Pure-JS 7-segment adaptive LCD decoder
│   ├── exif.js             # JPEG EXIF date parser & image resizer
│   ├── icons.js            # Inline SVG icon helper
│   ├── sample-data.js      # 3 built-in sample cluster photos
│   ├── styles.css          # Self-contained dark/amber responsive styles
│   └── components/         # Native Web Components (<moto-*>)
└── archive/                # Legacy single-file HTML iterations
```

## Development & Rebuilding

Edit files under `src/`, then rebuild `index.html`:

```bash
python mototracker/build.py
```

To test locally with Service Worker support:

```bash
python -m http.server 8765 --directory mototracker
```
