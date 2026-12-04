import { icon } from '../icons.js';

class MotoHeader extends HTMLElement {
  connectedCallback() {
    const isOfflineReady = window.location.protocol !== 'file:' && 'serviceWorker' in navigator;
    this.innerHTML = `
      <header class="mt-header">
        <div class="mt-header-inner">
          <div class="mt-brand">
            <div class="mt-brand-badge">${icon('gauge', 20, '#090d16')}</div>
            <div style="min-width:0">
              <h1 class="mt-brand-title">
                <span>MotoTrack</span>
                <span id="mtNetPill" class="mt-offline-pill">${navigator.onLine ? (isOfflineReady ? 'On-Device PWA' : 'On-Device') : 'Offline Mode'}</span>
              </h1>
              <p class="mt-brand-sub">Local-First • On-Device OCR &amp; Cloud Sync Ready</p>
            </div>
          </div>

          <div class="mt-actions">
            <button id="btnOpenSync" type="button" class="btn btn-ghost" title="Device Storage &amp; Cloud Sync">
              ${icon('cloud', 15, '#fbbf24')}
              <span class="btn-label-sm">Sync</span>
            </button>
            <button id="btnBackupJson" type="button" class="btn btn-ghost" title="Download JSON Backup (with photos)">
              ${icon('shield', 15, '#38bdf8')}
              <span class="btn-label-sm">Backup</span>
            </button>
            <label for="restoreInput" class="btn btn-ghost" title="Restore JSON Backup">
              ${icon('upload', 15, '#fbbf24')}
              <span class="btn-label-sm">Restore</span>
            </label>
            <input id="restoreInput" type="file" accept=".json,application/json" class="hidden" />
            <button id="btnExportCsv" type="button" class="btn btn-ghost" title="Export CSV">
              ${icon('download', 15, '#34d399')}
              <span class="btn-label-sm">CSV</span>
            </button>
            <label for="headerPhotoInput" class="btn btn-primary" title="Add Cluster Photo">
              ${icon('camera', 15, '#090d16')}
              <span>Add Photo</span>
            </label>
            <input id="headerPhotoInput" type="file" accept="image/*" multiple class="hidden" />
          </div>
        </div>
      </header>
    `;

    const emit = (name, detail = null) =>
      this.dispatchEvent(new CustomEvent(name, { bubbles: true, detail }));

    this.querySelector('#btnOpenSync').addEventListener('click', () => emit('moto:open-sync'));
    this.querySelector('#btnBackupJson').addEventListener('click', () => emit('moto:backup-json'));
    this.querySelector('#btnExportCsv').addEventListener('click', () => emit('moto:export-csv'));
    this.querySelector('#restoreInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) emit('moto:restore-json', { file });
    });
    this.querySelector('#headerPhotoInput').addEventListener('change', (e) => {
      if (e.target.files?.length) emit('moto:files-selected', { files: Array.from(e.target.files) });
      e.target.value = '';
    });

    const updateOnlineBadge = () => {
      const pill = this.querySelector('#mtNetPill');
      if (!pill) return;
      pill.textContent = navigator.onLine
        ? (isOfflineReady ? 'On-Device PWA' : 'On-Device')
        : 'Offline Mode';
    };
    window.addEventListener('online', updateOnlineBadge);
    window.addEventListener('offline', updateOnlineBadge);
  }
}

customElements.define('moto-header', MotoHeader);
