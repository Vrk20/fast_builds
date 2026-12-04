import { DEFAULT_ENTRIES } from './sample-data.js';
import { DEFAULT_ROI, clampRoi } from './ocr.js';

const STORAGE_KEY = 'mototrack_minimal_v3';
const SYNC_KEY = 'mototrack_sync_cfg_v1';
const SETTINGS_KEY = 'mototrack_settings_v1';
const IDB_NAME = 'MotoTrackDB';
const IDB_STORE = 'app_state';

function openIdb() {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) return reject(new Error('No IndexedDB'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

function loadJsonLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    if (raw) return JSON.parse(raw);
  } catch (err) {
    // ignore
  }
  return fallback;
}

function saveJsonLS(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (err) {
    // ignore
  }
}

class MotoStore {
  constructor() {
    this.entries = [];
    this.chartMode = 'mileage'; // 'mileage' | 'odo' | 'cost'
    this.lastDeleted = null;
    this.syncCfg = loadJsonLS(SYNC_KEY, { url: '', token: '' });
    const rawSettings = loadJsonLS(SETTINGS_KEY, {});
    this.settings = {
      autoOcr: rawSettings.autoOcr !== false,
      currency: rawSettings.currency || '₹',
      roi: clampRoi(rawSettings.roi || DEFAULT_ROI)
    };
    this.storageInfo = { persisted: false, usedBytes: 0, quotaBytes: 0, engine: 'IndexedDB' };
    this.listeners = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify(reason = 'update') {
    for (const fn of this.listeners) fn(this, reason);
  }

  async init() {
    this.entries = await this.#loadEntriesAsync();
    await this.saveEntries();
    await this.refreshStorageInfo(true);
    this.notify('init');
  }

  async #loadEntriesAsync() {
    try {
      const db = await openIdb();
      const data = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get('entries');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      if (Array.isArray(data)) return data;
    } catch (err) {
      this.storageInfo.engine = 'localStorage';
    }
    const ls = loadJsonLS(STORAGE_KEY, null);
    if (Array.isArray(ls)) return ls;
    return JSON.parse(JSON.stringify(DEFAULT_ENTRIES));
  }

  async saveEntries() {
    try {
      const db = await openIdb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(this.entries, 'entries');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
      this.storageInfo.engine = 'IndexedDB';
    } catch (err) {
      this.storageInfo.engine = 'localStorage';
      saveJsonLS(STORAGE_KEY, this.entries);
    }
    await this.refreshStorageInfo(false);
  }

  async refreshStorageInfo(requestPersist = false) {
    try {
      if (navigator.storage) {
        if (requestPersist && navigator.storage.persist) {
          this.storageInfo.persisted = await navigator.storage.persist();
        } else if (navigator.storage.persisted) {
          this.storageInfo.persisted = await navigator.storage.persisted();
        }
        if (navigator.storage.estimate) {
          const est = await navigator.storage.estimate();
          this.storageInfo.usedBytes = est.usage || 0;
          this.storageInfo.quotaBytes = est.quota || 0;
        }
      }
    } catch (err) {
      // ignore unsupported browsers
    }
  }

  updateSettings(patch) {
    this.settings = {
      ...this.settings,
      ...patch,
      roi: patch.roi ? clampRoi(patch.roi) : this.settings.roi
    };
    saveJsonLS(SETTINGS_KEY, this.settings);
    this.notify('settings');
  }

  saveSyncCfg(cfg) {
    this.syncCfg = { url: cfg.url || '', token: cfg.token || '' };
    saveJsonLS(SYNC_KEY, this.syncCfg);
    this.notify('sync');
  }

  setChartMode(mode) {
    this.chartMode = mode;
    this.notify('chart');
  }

  getComputedEntries() {
    const sorted = [...this.entries].sort((a, b) => {
      const ta = new Date(a.date).getTime();
      const tb = new Date(b.date).getTime();
      if (!Number.isNaN(ta) && !Number.isNaN(tb) && ta !== tb) return ta - tb;
      return a.odo - b.odo;
    });

    return sorted.map((item, idx) => {
      const prev = idx > 0 ? sorted[idx - 1] : null;
      const isBaseline = idx === 0;
      const rawDelta = prev ? +(item.odo - prev.odo).toFixed(1) : 0;
      const deltaKm = prev ? Math.max(0, rawDelta) : 0;
      const odoWarning = Boolean(prev && rawDelta <= 0);

      let mileage = null;
      if (prev && deltaKm > 0 && prev.litres && prev.litres > 0) {
        mileage = +(deltaKm / prev.litres).toFixed(2);
      }

      let costPerKm = null;
      if (prev && deltaKm > 0 && prev.cost && prev.cost > 0) {
        costPerKm = +(prev.cost / deltaKm).toFixed(2);
      }

      return {
        ...item,
        isBaseline,
        odoWarning,
        deltaKm,
        mileage,
        costPerKm,
        prevLitres: prev ? prev.litres : null
      };
    });
  }

  getLatestOdo() {
    return this.entries.length ? Math.max(...this.entries.map((e) => Number(e.odo) || 0)) : 0;
  }

  async addEntries(newItems) {
    this.entries.push(...newItems);
    await this.saveEntries();
    this.notify('entries');
  }

  async updateEntry(id, patch) {
    const idx = this.entries.findIndex((e) => e.id === id);
    if (idx === -1) return false;
    this.entries[idx] = { ...this.entries[idx], ...patch };
    await this.saveEntries();
    this.notify('entries');
    return true;
  }

  async deleteEntry(id) {
    const target = this.entries.find((e) => e.id === id);
    if (!target) return null;
    this.lastDeleted = target;
    this.entries = this.entries.filter((e) => e.id !== id);
    await this.saveEntries();
    this.notify('entries');
    return target;
  }

  async restoreDeleted() {
    if (!this.lastDeleted) return false;
    this.entries.push(this.lastDeleted);
    this.lastDeleted = null;
    await this.saveEntries();
    this.notify('entries');
    return true;
  }

  async replaceEntries(list) {
    this.entries = list;
    await this.saveEntries();
    this.notify('entries');
  }

  async resetSamples() {
    this.entries = JSON.parse(JSON.stringify(DEFAULT_ENTRIES));
    await this.saveEntries();
    this.notify('entries');
  }

  async clearAll() {
    this.entries = [];
    await this.saveEntries();
    this.notify('entries');
  }
}

export const store = new MotoStore();
