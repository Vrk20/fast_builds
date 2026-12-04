import { icon } from '../icons.js';
import { DEFAULT_ROI } from '../ocr.js';
import { store } from '../store.js';

function formatBytes(bytes) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

class MotoSyncModal extends HTMLElement {
  connectedCallback() {
    this.render();
  }

  render() {
    this.innerHTML = `
      <div id="syncBackdrop" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="syncModalTitle">
        <div class="modal-card">
          <div class="modal-head">
            <div style="display:flex;align-items:center;gap:8px;">
              ${icon('hardDrive', 18, '#fbbf24')}
              <h3 id="syncModalTitle" class="modal-title">On-Device Storage &amp; Sync</h3>
            </div>
            <button id="btnCloseSyncModal" type="button" class="btn-icon" aria-label="Close">${icon('x', 17)}</button>
          </div>

          <div class="storage-box" style="margin-bottom:14px;">
            <div style="color:#f1f5f9;font-weight:600;">Local Device Status</div>
            <div id="storageEngineRow">Engine: IndexedDB</div>
            <div id="storageUsageRow">Usage: Calculating...</div>
            <div id="storagePersistRow">Persistence: Checking...</div>
            <div style="margin-top:4px;">
              <button id="btnResetRoi" type="button" class="btn btn-ghost" style="padding:5px 9px;font-size:11px;">Reset ODO Crop to TVS Apache Default</button>
            </div>
          </div>

          <form id="syncForm" class="form-stack">
            <div>
              <label for="fieldSyncUrl" class="field-label">Optional Personal Server / Cloud Endpoint (HTTPS)</label>
              <input id="fieldSyncUrl" type="url" placeholder="https://your-server.example.com/api/mototrack" class="field-input mono" style="font-size:12px;" />
            </div>
            <div>
              <label for="fieldSyncToken" class="field-label">API Key / Bearer Token (Optional)</label>
              <input id="fieldSyncToken" type="password" placeholder="Optional auth token" class="field-input mono" style="font-size:12px;" />
            </div>

            <div class="storage-box" style="font-size:11px;">
              <div style="font-weight:600;color:#e2e8f0;">Optional Sync API Contract:</div>
              <div>• <strong>Push:</strong> <code style="color:#34d399;">POST</code> JSON <code style="color:#cbd5e1;">{ app: "MotoTrack", entries: [...] }</code></div>
              <div>• <strong>Pull:</strong> <code style="color:#38bdf8;">GET</code> returning <code style="color:#cbd5e1;">{ entries: [...] }</code></div>
            </div>

            <div id="syncStatusMsg" style="font-size:12px;color:#94a3b8;">Mode: 100% On-Device</div>

            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;padding-top:4px;">
              <div style="display:flex;gap:8px;">
                <button id="btnPushSync" type="button" class="btn btn-emerald">Push Backup</button>
                <button id="btnPullSync" type="button" class="btn btn-sky">Pull Restore</button>
              </div>
              <button type="submit" class="btn btn-primary">Save Endpoint</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const backdrop = this.querySelector('#syncBackdrop');
    this.querySelector('#btnCloseSyncModal').addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    this.querySelector('#btnResetRoi').addEventListener('click', () => {
      store.updateSettings({ roi: DEFAULT_ROI });
      this.toast('Reset ODO crop to default', 'success');
    });

    this.querySelector('#syncForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const url = this.querySelector('#fieldSyncUrl').value.trim();
      const token = this.querySelector('#fieldSyncToken').value.trim();
      store.saveSyncCfg({ url, token });
      this.querySelector('#syncStatusMsg').textContent = url
        ? `Saved endpoint: ${url}`
        : 'Mode: 100% On-Device';
      this.toast(url ? 'Sync endpoint saved' : 'Switched to local-only mode', 'success');
    });

    this.querySelector('#btnPushSync').addEventListener('click', async () => {
      const url = this.querySelector('#fieldSyncUrl').value.trim();
      const token = this.querySelector('#fieldSyncToken').value.trim();
      if (!url || !url.startsWith('https://')) {
        this.toast('Enter a valid https:// endpoint URL first', 'warn');
        return;
      }
      store.saveSyncCfg({ url, token });
      const statusEl = this.querySelector('#syncStatusMsg');
      statusEl.textContent = 'Pushing backup to server...';
      try {
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: JSON.stringify({
            app: 'MotoTrack',
            version: 2,
            exportedAt: new Date().toISOString(),
            entries: store.entries
          })
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        statusEl.textContent = `Pushed ${store.entries.length} entries successfully.`;
        this.toast('Pushed backup to server', 'success');
      } catch (err) {
        statusEl.textContent = `Sync failed: ${err.message}`;
        this.toast('Could not reach server endpoint', 'warn');
      }
    });

    this.querySelector('#btnPullSync').addEventListener('click', async () => {
      const url = this.querySelector('#fieldSyncUrl').value.trim();
      const token = this.querySelector('#fieldSyncToken').value.trim();
      if (!url || !url.startsWith('https://')) {
        this.toast('Enter a valid https:// endpoint URL first', 'warn');
        return;
      }
      store.saveSyncCfg({ url, token });
      const statusEl = this.querySelector('#syncStatusMsg');
      statusEl.textContent = 'Pulling data from server...';
      try {
        const headers = {};
        if (token) headers.Authorization = `Bearer ${token}`;
        const res = await fetch(url, { method: 'GET', headers });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.entries;
        if (!Array.isArray(list)) throw new Error('Invalid response format');
        await store.replaceEntries(list);
        statusEl.textContent = `Restored ${store.entries.length} entries from server.`;
        this.toast(`Restored ${store.entries.length} entries`, 'success');
      } catch (err) {
        statusEl.textContent = `Pull failed: ${err.message}`;
        this.toast('Could not pull from server', 'warn');
      }
    });
  }

  toast(msg, type = 'info') {
    this.dispatchEvent(new CustomEvent('moto:toast', { bubbles: true, detail: { msg, type } }));
  }

  async open() {
    await store.refreshStorageInfo(true);
    const info = store.storageInfo;
    this.querySelector('#storageEngineRow').textContent = `Engine: ${info.engine} (${store.entries.length} entries)`;
    this.querySelector('#storageUsageRow').textContent = info.quotaBytes
      ? `Device Usage: ${formatBytes(info.usedBytes)} of ${formatBytes(info.quotaBytes)}`
      : 'Device Usage: Local browser storage';
    this.querySelector('#storagePersistRow').textContent = `OS Eviction Protection: ${info.persisted ? 'Granted (Persistent)' : 'Best-effort (use Backup JSON periodically)'}`;

    this.querySelector('#fieldSyncUrl').value = store.syncCfg.url || '';
    this.querySelector('#fieldSyncToken').value = store.syncCfg.token || '';
    this.querySelector('#syncStatusMsg').textContent = store.syncCfg.url
      ? `Endpoint configured: ${store.syncCfg.url}`
      : 'Mode: 100% On-Device';

    this.querySelector('#syncBackdrop').classList.remove('hidden');
  }

  close() {
    this.querySelector('#syncBackdrop').classList.add('hidden');
  }
}

customElements.define('moto-sync-modal', MotoSyncModal);
