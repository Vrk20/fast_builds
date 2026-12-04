import { getLocalDateISO, getMonthPrefix, isWeekendISO } from './utils.js';

const STORAGE_KEY = 'work_hours_tracker_v2';
const LEGACY_STORAGE_KEY = 'work_hours_tracker_v1';
const TIMER_KEY = 'work_hours_tracker_timer_v1';
const IDB_NAME = 'TimeTrackerDB';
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

function loadLS(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    return null;
  }
}

function saveLS(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch (err) {
    // ignore restricted storage
  }
}

class TimeStore {
  constructor() {
    const now = new Date();
    this.viewYear = now.getFullYear();
    this.viewMonth = now.getMonth();
    this.inputMode = 'direct'; // 'direct' | 'range'
    this.config = {
      targetMode: 'fullmonth', // 'fullmonth' | 'monthly'
      dailyStandardMins: 480,
      monthlyTargetMins: 9600
    };
    this.holidays = [];
    this.entries = [];
    this.timer = loadLS(TIMER_KEY) || { running: false, startedAt: null, accumulatedMs: 0 };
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
    await this.#loadData();
    try {
      if (navigator.storage?.persist) {
        await navigator.storage.persist();
      }
    } catch (err) {
      // ignore
    }
    this.notify('init');
  }

  async #loadData() {
    let loaded = null;
    try {
      const db = await openIdb();
      loaded = await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get('state');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      // fallback to localStorage
    }

    if (!loaded) {
      loaded = loadLS(STORAGE_KEY);
    }

    if (loaded && typeof loaded === 'object') {
      this.#applyParsedState(loaded);
      await this.saveState();
      return;
    }

    const legacy = loadLS(LEGACY_STORAGE_KEY);
    if (legacy && typeof legacy === 'object') {
      if (Array.isArray(legacy.entries)) {
        this.entries = legacy.entries.map((e) => ({
          id: e.id,
          date: e.date,
          minutes: Math.round((Number(e.hours) || 0) * 60),
          note: e.note || ''
        }));
      }
      if (legacy.config) {
        if (legacy.config.dailyStandard) {
          this.config.dailyStandardMins = Math.round(Number(legacy.config.dailyStandard) * 60);
        }
        if (legacy.config.monthlyTarget) {
          this.config.monthlyTargetMins = Math.round(Number(legacy.config.monthlyTarget) * 60);
        }
      }
      await this.saveState();
    }
  }

  #applyParsedState(parsed) {
    if (Array.isArray(parsed.entries)) {
      this.entries = parsed.entries.map((e) => ({
        ...e,
        minutes: typeof e.minutes === 'number' ? Math.round(e.minutes) : Math.round((Number(e.hours) || 0) * 60)
      }));
    }
    if (Array.isArray(parsed.holidays)) {
      this.holidays = parsed.holidays;
    }
    if (parsed.config && typeof parsed.config === 'object') {
      this.config = { ...this.config, ...parsed.config };
    }
  }

  async saveState() {
    const snapshot = {
      config: this.config,
      holidays: this.holidays,
      entries: this.entries
    };
    saveLS(STORAGE_KEY, snapshot);
    try {
      const db = await openIdb();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(snapshot, 'state');
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      // localStorage fallback already written
    }
  }

  saveTimer() {
    saveLS(TIMER_KEY, this.timer);
    this.notify('timer');
  }

  startTimer() {
    if (this.timer.running) return;
    this.timer = {
      running: true,
      startedAt: Date.now(),
      accumulatedMs: this.timer.accumulatedMs || 0
    };
    this.saveTimer();
  }

  pauseTimer() {
    if (!this.timer.running) return;
    const elapsed = this.timer.startedAt ? Math.max(0, Date.now() - this.timer.startedAt) : 0;
    this.timer = {
      running: false,
      startedAt: null,
      accumulatedMs: (this.timer.accumulatedMs || 0) + elapsed
    };
    this.saveTimer();
  }

  getTimerElapsedMs() {
    const base = this.timer.accumulatedMs || 0;
    if (!this.timer.running || !this.timer.startedAt) return base;
    return base + Math.max(0, Date.now() - this.timer.startedAt);
  }

  resetTimer() {
    this.timer = { running: false, startedAt: null, accumulatedMs: 0 };
    this.saveTimer();
  }

  shiftMonth(delta) {
    this.viewMonth += delta;
    if (this.viewMonth < 0) {
      this.viewMonth = 11;
      this.viewYear--;
    } else if (this.viewMonth > 11) {
      this.viewMonth = 0;
      this.viewYear++;
    }
    this.notify('month');
  }

  setViewForDate(dateISO) {
    const [y, m] = String(dateISO || '').split('-').map(Number);
    if (y && m) {
      this.viewYear = y;
      this.viewMonth = m - 1;
    }
  }

  setInputMode(mode) {
    this.inputMode = mode;
    this.notify('inputMode');
  }

  async updateConfig(patch) {
    this.config = { ...this.config, ...patch };
    await this.saveState();
    this.notify('config');
  }

  async addHoliday(hDate) {
    if (!this.holidays.includes(hDate)) {
      this.holidays.push(hDate);
      this.setViewForDate(hDate);
      await this.saveState();
      this.notify('holidays');
    }
  }

  async removeHoliday(hDate) {
    this.holidays = this.holidays.filter((d) => d !== hDate);
    await this.saveState();
    this.notify('holidays');
  }

  async addEntry(entry) {
    this.entries.push(entry);
    this.setViewForDate(entry.date);
    await this.saveState();
    this.notify('entries');
  }

  async updateEntry(id, patch) {
    const idx = this.entries.findIndex((item) => item.id === id);
    if (idx === -1) return false;
    this.entries[idx] = { ...this.entries[idx], ...patch };
    await this.saveState();
    this.notify('entries');
    return true;
  }

  async deleteEntry(id) {
    this.entries = this.entries.filter((item) => item.id !== id);
    await this.saveState();
    this.notify('entries');
  }

  async clearMonthEntries() {
    const prefix = getMonthPrefix(this.viewYear, this.viewMonth);
    this.entries = this.entries.filter((e) => !e.date.startsWith(prefix));
    await this.saveState();
    this.notify('entries');
  }

  async loadDemoMonth() {
    const prefix = getMonthPrefix(this.viewYear, this.viewMonth);
    const sampleMins = [480, 510, 450, 540, 480, 495, 465, 510];
    const sampleNotes = [
      'Sprint planning',
      'Core feature build',
      'Bug triage & fixes',
      'Architecture review',
      'API integration',
      'Testing & QA',
      'Documentation',
      'Release prep'
    ];
    const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
    let added = 0;
    for (let d = 1; d <= daysInMonth && added < sampleMins.length; d++) {
      const iso = `${prefix}-${String(d).padStart(2, '0')}`;
      if (!isWeekendISO(iso) && !this.holidays.includes(iso)) {
        if (!this.entries.some((e) => e.date === iso)) {
          this.entries.push({
            id: `demo_${Date.now()}_${added}`,
            date: iso,
            minutes: sampleMins[added],
            note: sampleNotes[added]
          });
        }
        added++;
      }
    }
    await this.saveState();
    this.notify('entries');
  }

  async restoreBackup(parsed) {
    this.#applyParsedState(parsed);
    await this.saveState();
    this.notify('restore');
  }

  getMonthSummary() {
    const monthDate = new Date(this.viewYear, this.viewMonth, 1);
    const monthLabel = monthDate.toLocaleString('en-US', { month: 'long', year: 'numeric' });
    const monthShort = monthDate.toLocaleString('en-US', { month: 'short' });
    const daysInMonth = new Date(this.viewYear, this.viewMonth + 1, 0).getDate();
    const prefix = getMonthPrefix(this.viewYear, this.viewMonth);

    const monthEntries = this.entries
      .filter((e) => e.date && e.date.startsWith(prefix))
      .sort((a, b) => b.date.localeCompare(a.date));

    const holidaySet = new Set(this.holidays);
    const dailyStdMins = Math.max(15, this.config.dailyStandardMins || 480);

    const loggedByDate = {};
    let totalLoggedMins = 0;
    monthEntries.forEach((e) => {
      const m = Math.round(e.minutes || 0);
      totalLoggedMins += m;
      loggedByDate[e.date] = (loggedByDate[e.date] || 0) + m;
    });

    const loggedDaysCount = Object.keys(loggedByDate).length;
    const monthlyAvgMins = loggedDaysCount > 0 ? Math.round(totalLoggedMins / loggedDaysCount) : 0;

    let autoFilledOffMins = 0;
    let offDaysCount = 0;
    let totalCreditedMins = 0;
    let remainingOpenWorkdaysFromToday = 0;
    const todayISO = getLocalDateISO();
    const dayChartData = {};

    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${prefix}-${String(d).padStart(2, '0')}`;
      const isOff = isWeekendISO(iso) || holidaySet.has(iso);
      const logged = loggedByDate[iso] || 0;

      if (isOff) {
        offDaysCount++;
        const creditedForDay = Math.max(logged, dailyStdMins);
        autoFilledOffMins += Math.max(0, creditedForDay - logged);
        totalCreditedMins += creditedForDay;
        dayChartData[d] = { mins: creditedForDay, kind: logged >= dailyStdMins ? 'work' : 'off' };
      } else {
        totalCreditedMins += logged;
        dayChartData[d] = { mins: logged, kind: logged > 0 ? 'work' : 'empty' };
        if (iso >= todayISO && logged === 0) {
          remainingOpenWorkdaysFromToday++;
        }
      }
    }

    const monthlyTargetMins = this.config.targetMode === 'fullmonth'
      ? dailyStdMins * daysInMonth
      : Math.max(60, this.config.monthlyTargetMins || 9600);
    const remainingMins = monthlyTargetMins - totalCreditedMins;
    const pct = monthlyTargetMins > 0 ? Math.min(100, Math.round((totalCreditedMins / monthlyTargetMins) * 100)) : 0;

    return {
      prefix,
      monthLabel,
      monthShort,
      daysInMonth,
      monthEntries,
      loggedByDate,
      totalLoggedMins,
      loggedDaysCount,
      monthlyAvgMins,
      autoFilledOffMins,
      offDaysCount,
      totalCreditedMins,
      remainingOpenWorkdaysFromToday,
      dailyStdMins,
      monthlyTargetMins,
      remainingMins,
      pct,
      dayChartData,
      monthHolidays: this.holidays.filter((h) => h.startsWith(prefix)).sort()
    };
  }
}

export const store = new TimeStore();
