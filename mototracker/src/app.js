import { extractExifDate, fileToResizedDataUrl } from './exif.js';
import { detectOdoFromCanvas } from './ocr.js';
import { store } from './store.js';

import './components/moto-toast.js';
import './components/moto-header.js';
import './components/moto-stats.js';
import './components/moto-dropzone.js';
import './components/moto-chart.js';
import './components/moto-log.js';
import './components/moto-entry-modal.js';
import './components/moto-sync-modal.js';
import './components/moto-lightbox.js';

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function handleFiles(files, dropzoneEl, entryModalEl, toastEl) {
  const images = (files || []).filter((f) => f.type.startsWith('image/'));
  if (!images.length) {
    dropzoneEl.setStatus('No valid image files found.');
    return;
  }

  const autoOcr = store.settings.autoOcr;
  const newItems = [];

  for (let i = 0; i < images.length; i++) {
    const file = images[i];
    dropzoneEl.setStatus(`Scanning ${i + 1}/${images.length}: ${file.name}...`);
    const buf = await file.arrayBuffer();
    const dateStr = extractExifDate(buf, file.lastModified, file.name);
    const { dataUrl, canvas } = await fileToResizedDataUrl(file);
    const latestExisting = store.getLatestOdo();

    let odoGuess = null;
    let odoPreviewUrl = null;
    if (autoOcr) {
      const res = await detectOdoFromCanvas(canvas, latestExisting, store.settings.roi);
      odoGuess = res.odo;
      odoPreviewUrl = res.odoPreviewUrl;
    }

    const id = `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    newItems.push({
      id,
      odo: odoGuess !== null ? odoGuess : latestExisting,
      date: dateStr,
      litres: null,
      cost: null,
      image: dataUrl,
      odoPreview: odoPreviewUrl,
      ocrNeedsCheck: odoGuess === null,
      isTest: false
    });
  }

  await store.addEntries(newItems);
  dropzoneEl.setStatus(`Imported ${newItems.length} photo(s). Confirm ODO and enter litres added.`);
  toastEl.show(`Imported ${newItems.length} photo(s)`, 'success');
  if (newItems.length === 1) {
    entryModalEl.open(newItems[0].id);
  }
}

async function boot() {
  const toastEl = document.querySelector('moto-toast');
  const dropzoneEl = document.querySelector('moto-dropzone');
  const entryModalEl = document.querySelector('moto-entry-modal');
  const syncModalEl = document.querySelector('moto-sync-modal');
  const lightboxEl = document.querySelector('moto-lightbox');

  await store.init();

  document.addEventListener('moto:toast', (e) => {
    toastEl.show(e.detail.msg, e.detail.type || 'info');
  });

  document.addEventListener('moto:files-selected', (e) => {
    handleFiles(e.detail.files, dropzoneEl, entryModalEl, toastEl);
  });

  document.addEventListener('moto:edit-entry', (e) => {
    entryModalEl.open(e.detail.id ?? null);
  });

  document.addEventListener('moto:open-sync', () => {
    syncModalEl.open();
  });

  document.addEventListener('moto:zoom-entry', (e) => {
    const item = store.entries.find((x) => x.id === e.detail.id);
    if (item?.image) lightboxEl.open(item.image);
  });

  document.addEventListener('moto:save-inline-fuel', async (e) => {
    const { id, litres, cost } = e.detail;
    await store.updateEntry(id, { litres, cost });
    toastEl.show(litres ? `Saved ${litres} L for next mileage calc` : 'Updated fuel entry', 'success');
  });

  document.addEventListener('moto:delete-entry', async (e) => {
    const removed = await store.deleteEntry(e.detail.id);
    if (removed) {
      toastEl.show('Entry deleted', 'info', async () => {
        await store.restoreDeleted();
        toastEl.show('Restored entry', 'success');
      });
    }
  });

  document.addEventListener('moto:clear-all', async () => {
    await store.clearAll();
    dropzoneEl.setStatus('Cleared! Add your next refuel photo to start fresh.');
    toastEl.show('Started fresh — ready for your next photo', 'info');
  });

  document.addEventListener('moto:reset-samples', async () => {
    await store.resetSamples();
    dropzoneEl.setStatus('Test data loaded (3 photos). Enter litres on a photo to test mileage.');
    toastEl.show('Loaded 3 test photos', 'info');
  });

  document.addEventListener('moto:export-csv', () => {
    const computed = store.getComputedEntries();
    const header = ['Date', 'ODO_km', 'Delta_km', 'Litres_Added', 'Mileage_kmL', 'Cost', 'Cost_Per_km'];
    const rows = computed.map((e) => [
      e.date,
      e.odo,
      e.deltaKm,
      e.litres ?? '',
      e.mileage ?? '',
      e.cost ?? '',
      e.costPerKm ?? ''
    ].join(','));
    const csv = [header.join(','), ...rows].join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), 'mototrack_mileage_log.csv');
    toastEl.show('Exported CSV', 'success');
  });

  document.addEventListener('moto:backup-json', () => {
    const payload = JSON.stringify({
      app: 'MotoTrack',
      version: 2,
      exportedAt: new Date().toISOString(),
      settings: store.settings,
      entries: store.entries
    }, null, 2);
    downloadBlob(
      new Blob([payload], { type: 'application/json' }),
      `mototrack_backup_${new Date().toISOString().slice(0, 10)}.json`
    );
    toastEl.show('Full backup downloaded (readings + photos)', 'success');
  });

  document.addEventListener('moto:restore-json', async (e) => {
    try {
      const text = await e.detail.file.text();
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed) ? parsed : parsed.entries;
      if (!Array.isArray(list)) throw new Error('Invalid backup');
      if (parsed.settings) store.updateSettings(parsed.settings);
      await store.replaceEntries(list);
      toastEl.show(`Restored ${store.entries.length} entries`, 'success');
    } catch (err) {
      toastEl.show('Could not read backup file', 'warn');
    }
  });

  if (window.location.protocol !== 'file:' && window.location.protocol !== 'content:' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

window.addEventListener('DOMContentLoaded', boot);
