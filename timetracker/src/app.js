import { formatDuration, getLocalDateISO } from './utils.js';
import { store } from './store.js';

import './components/time-toast.js';
import './components/time-header.js';
import './components/time-kpis.js';
import './components/time-log-form.js';
import './components/time-config.js';
import './components/time-chart.js';
import './components/time-entries.js';
import './components/time-modals.js';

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

async function boot() {
  const toastEl = document.querySelector('time-toast');
  const editModalEl = document.querySelector('time-edit-modal');
  const confirmModalEl = document.querySelector('time-confirm-modal');

  await store.init();

  document.addEventListener('time:toast', (e) => {
    toastEl.show(e.detail.message, e.detail.type || 'success');
  });

  document.addEventListener('time:edit-entry', (e) => {
    const entry = store.entries.find((item) => item.id === e.detail.id);
    if (entry) editModalEl.open(entry);
  });

  document.addEventListener('time:delete-entry', (e) => {
    const entry = store.entries.find((item) => item.id === e.detail.id);
    if (!entry) return;
    confirmModalEl.open(
      'Delete Entry',
      `Remove ${formatDuration(entry.minutes)} on ${entry.date}?`,
      async () => {
        await store.deleteEntry(entry.id);
        toastEl.show('Entry deleted.', 'info');
      }
    );
  });

  document.addEventListener('time:clear-month', () => {
    const s = store.getMonthSummary();
    if (s.monthEntries.length === 0) {
      toastEl.show('No entries to clear in this month.', 'info');
      return;
    }
    confirmModalEl.open(
      'Clear Month Entries',
      `Delete all ${s.monthEntries.length} entries for ${s.monthLabel}?`,
      async () => {
        await store.clearMonthEntries();
        toastEl.show('Month cleared.', 'info');
      }
    );
  });

  document.addEventListener('time:export-csv', () => {
    const s = store.getMonthSummary();
    const sorted = [...s.monthEntries].sort((a, b) => a.date.localeCompare(b.date));
    if (sorted.length === 0) {
      toastEl.show('No entries in this month to export.', 'info');
      return;
    }
    const rows = [['Date', 'Duration', 'Minutes', 'Note']];
    sorted.forEach((e) => {
      const safeNote = `"${String(e.note || '').replace(/"/g, '""')}"`;
      rows.push([e.date, formatDuration(e.minutes), String(e.minutes), safeNote]);
    });
    const csv = rows.map((r) => r.join(',')).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), `work-hours-${s.prefix}.csv`);
    toastEl.show(`Exported work-hours-${s.prefix}.csv`, 'success');
  });

  document.addEventListener('time:export-json', () => {
    const payload = JSON.stringify({
      config: store.config,
      holidays: store.holidays,
      entries: store.entries
    }, null, 2);
    downloadBlob(new Blob([payload], { type: 'application/json' }), `work-hours-backup-${getLocalDateISO()}.json`);
    toastEl.show('Backup JSON downloaded.', 'success');
  });

  document.addEventListener('time:import-json', async (e) => {
    try {
      const text = await e.detail.file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.entries)) {
        toastEl.show('Invalid backup file format.', 'error');
        return;
      }
      await store.restoreBackup(parsed);
      toastEl.show(`Restored ${store.entries.length} entries from backup.`, 'success');
    } catch (err) {
      toastEl.show('Could not parse JSON backup.', 'error');
    }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      editModalEl.close();
      confirmModalEl.close();
    }
  });

  if (window.location.protocol !== 'file:' && window.location.protocol !== 'content:' && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

window.addEventListener('DOMContentLoaded', boot);
