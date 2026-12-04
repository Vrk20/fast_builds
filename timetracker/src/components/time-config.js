import { icon } from '../icons.js';
import { formatDuration, getLocalDateISO, isWeekendISO } from '../utils.js';
import { store } from '../store.js';

class TimeConfig extends HTMLElement {
  connectedCallback() {
    this.render();
    this.unsub = store.subscribe(() => this.syncUI());
    this.syncUI();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
  }

  render() {
    const today = getLocalDateISO();
    this.innerHTML = `
      <div class="card form-stack">
        <div class="card-head" style="margin-bottom:4px;">
          <h2 class="card-title">
            <span style="color:var(--indigo);display:inline-flex;">${icon('sliders', 17)}</span>
            <span>Standard Hours &amp; Holidays</span>
          </h2>
          <span style="font-size:11px;font-weight:600;padding:3px 9px;border-radius:999px;background:var(--indigo-soft);color:var(--indigo-text);">Configurable</span>
        </div>

        <div>
          <label class="field-label">Monthly Target Mode</label>
          <div class="grid-2">
            <button id="targetModeFull" type="button" class="target-mode-btn">
              <div style="font-size:12px;font-weight:700;">All Days × Std</div>
              <div style="font-size:11px;opacity:0.8;">Full month standard</div>
            </button>
            <button id="targetModeFixed" type="button" class="target-mode-btn">
              <div style="font-size:12px;font-weight:700;">Fixed Monthly</div>
              <div style="font-size:11px;opacity:0.8;">Set exact target</div>
            </button>
          </div>
        </div>

        <div>
          <label class="field-label">Daily Standard (auto-filled for weekends &amp; holidays)</label>
          <div class="grid-2">
            <div class="input-unit-wrap">
              <input id="cfgDailyHrs" type="number" inputmode="numeric" min="0" max="24" step="1" class="field-input tabular" />
              <span class="input-unit">hrs</span>
            </div>
            <div class="input-unit-wrap">
              <input id="cfgDailyMins" type="number" inputmode="numeric" min="0" max="59" step="1" class="field-input tabular" />
              <span class="input-unit">mins</span>
            </div>
          </div>
        </div>

        <div id="cfgMonthlyWrap" class="hidden">
          <label class="field-label">Fixed Monthly Target</label>
          <div class="grid-2">
            <div class="input-unit-wrap">
              <input id="cfgMonthlyHrs" type="number" inputmode="numeric" min="1" max="744" step="1" class="field-input tabular" />
              <span class="input-unit">hrs</span>
            </div>
            <div class="input-unit-wrap">
              <input id="cfgMonthlyMins" type="number" inputmode="numeric" min="0" max="59" step="1" class="field-input tabular" />
              <span class="input-unit">mins</span>
            </div>
          </div>
        </div>

        <div style="padding-top:8px;border-top:1px solid #f1f5f9;">
          <label for="holidayDateInput" class="field-label">Mark Holidays (auto-filled like weekends)</label>
          <div style="display:flex;gap:8px;align-items:center;">
            <input id="holidayDateInput" type="date" value="${today}" class="field-input" style="flex:1;" />
            <button id="addHolidayBtn" type="button" class="btn btn-teal" style="white-space:nowrap;">+ Holiday</button>
          </div>
          <div id="holidaysList" class="holiday-chips"></div>
        </div>

        <div class="info-box">
          <span style="color:var(--indigo);display:inline-flex;flex-shrink:0;margin-top:1px;">${icon('info', 16)}</span>
          <div id="cfgSummaryText"></div>
        </div>
      </div>
    `;

    this.querySelector('#targetModeFull').addEventListener('click', () => store.updateConfig({ targetMode: 'fullmonth' }));
    this.querySelector('#targetModeFixed').addEventListener('click', () => store.updateConfig({ targetMode: 'monthly' }));

    const updateDaily = () => {
      const h = Math.max(0, Math.min(24, parseInt(this.querySelector('#cfgDailyHrs').value || '0', 10)));
      const m = Math.max(0, Math.min(59, parseInt(this.querySelector('#cfgDailyMins').value || '0', 10)));
      const total = h * 60 + m;
      if (total >= 15 && total <= 1440) store.updateConfig({ dailyStandardMins: total });
    };

    const updateMonthly = () => {
      const h = Math.max(1, Math.min(744, parseInt(this.querySelector('#cfgMonthlyHrs').value || '0', 10)));
      const m = Math.max(0, Math.min(59, parseInt(this.querySelector('#cfgMonthlyMins').value || '0', 10)));
      const total = h * 60 + m;
      if (total >= 60) store.updateConfig({ monthlyTargetMins: total });
    };

    this.querySelector('#cfgDailyHrs').addEventListener('input', updateDaily);
    this.querySelector('#cfgDailyMins').addEventListener('input', updateDaily);
    this.querySelector('#cfgMonthlyHrs').addEventListener('input', updateMonthly);
    this.querySelector('#cfgMonthlyMins').addEventListener('input', updateMonthly);

    this.querySelector('#addHolidayBtn').addEventListener('click', async () => {
      const hDate = this.querySelector('#holidayDateInput').value;
      if (!hDate) {
        this.toast('Pick a holiday date first.', 'error');
        return;
      }
      if (isWeekendISO(hDate)) {
        this.toast('Weekends are already automatically filled.', 'info');
        return;
      }
      if (store.holidays.includes(hDate)) {
        this.toast('That date is already marked as a holiday.', 'info');
        return;
      }
      await store.addHoliday(hDate);
      this.toast(`Marked ${hDate} as a holiday (auto-filled).`, 'success');
    });

    this.querySelector('#holidaysList').addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-holiday]');
      if (!btn) return;
      const hDate = btn.dataset.holiday;
      await store.removeHoliday(hDate);
      this.toast(`Removed holiday ${hDate}.`, 'info');
    });
  }

  syncUI() {
    const s = store.getMonthSummary();
    const dailyHrsEl = this.querySelector('#cfgDailyHrs');
    const dailyMinsEl = this.querySelector('#cfgDailyMins');
    const monHrsEl = this.querySelector('#cfgMonthlyHrs');
    const monMinsEl = this.querySelector('#cfgMonthlyMins');

    if (document.activeElement !== dailyHrsEl) dailyHrsEl.value = Math.floor(s.dailyStdMins / 60);
    if (document.activeElement !== dailyMinsEl) dailyMinsEl.value = s.dailyStdMins % 60;
    if (document.activeElement !== monHrsEl) monHrsEl.value = Math.floor(store.config.monthlyTargetMins / 60);
    if (document.activeElement !== monMinsEl) monMinsEl.value = store.config.monthlyTargetMins % 60;

    const isFull = store.config.targetMode === 'fullmonth';
    this.querySelector('#targetModeFull').classList.toggle('active', isFull);
    this.querySelector('#targetModeFixed').classList.toggle('active', !isFull);
    this.querySelector('#cfgMonthlyWrap').classList.toggle('hidden', isFull);

    const summaryEl = this.querySelector('#cfgSummaryText');
    if (isFull) {
      const workdays = s.daysInMonth - s.offDaysCount;
      summaryEl.textContent = `${s.daysInMonth} days × ${formatDuration(s.dailyStdMins)} = ${formatDuration(s.monthlyTargetMins)} total (${s.offDaysCount} weekends/holidays auto-filled = ${formatDuration(s.offDaysCount * s.dailyStdMins)}, ${workdays} workdays).`;
    } else {
      summaryEl.textContent = `Fixed target of ${formatDuration(s.monthlyTargetMins)}. ${s.offDaysCount} weekends/holidays auto-fill ${formatDuration(s.dailyStdMins)}/day toward this target.`;
    }

    const list = this.querySelector('#holidaysList');
    list.innerHTML = '';
    if (s.monthHolidays.length === 0) {
      const hint = document.createElement('span');
      hint.style.fontSize = '11px';
      hint.style.color = 'var(--text-dim)';
      hint.textContent = 'No custom holidays marked this month (weekends are already auto-filled).';
      list.appendChild(hint);
    } else {
      s.monthHolidays.forEach((hDate) => {
        const chip = document.createElement('span');
        chip.className = 'holiday-chip';
        const dObj = new Date(`${hDate}T00:00:00`);
        const lbl = document.createElement('span');
        lbl.textContent = dObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.dataset.holiday = hDate;
        rm.setAttribute('aria-label', `Remove holiday ${hDate}`);
        rm.textContent = '×';
        chip.appendChild(lbl);
        chip.appendChild(rm);
        list.appendChild(chip);
      });
    }
  }

  toast(message, type = 'info') {
    this.dispatchEvent(new CustomEvent('time:toast', { bubbles: true, detail: { message, type } }));
  }
}

customElements.define('time-config', TimeConfig);
