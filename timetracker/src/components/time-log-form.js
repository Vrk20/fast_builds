import { icon } from '../icons.js';
import { computeRangeMinutes, formatDuration, formatTimerClock, getLocalDateISO } from '../utils.js';
import { store } from '../store.js';

class TimeLogForm extends HTMLElement {
  connectedCallback() {
    this.render();
    this.unsub = store.subscribe((_, reason) => {
      if (reason === 'inputMode' || reason === 'timer') this.syncUI();
    });
    this.timerInterval = setInterval(() => this.updateTimerReadout(), 1000);
    this.syncUI();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
    if (this.timerInterval) clearInterval(this.timerInterval);
  }

  render() {
    const today = getLocalDateISO();
    this.innerHTML = `
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">
            <span style="color:var(--indigo);display:inline-flex;">${icon('plusCircle', 17)}</span>
            <span>Log Daily Work Hours</span>
          </h2>
          <div class="seg-switch">
            <button id="modeDirectBtn" type="button" class="seg-btn active">Hrs &amp; Mins</button>
            <button id="modeRangeBtn" type="button" class="seg-btn">Start / End</button>
          </div>
        </div>

        <!-- Mobile-friendly Live Shift Timer (persists even if browser closes) -->
        <div class="timer-bar">
          <div>
            <div style="font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:var(--indigo-text);">Live Shift Timer</div>
            <div id="timerReadout" class="timer-readout tabular">00:00:00</div>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button id="timerToggleBtn" type="button" class="btn btn-sm btn-primary">${icon('play', 13)}<span>Start</span></button>
            <button id="timerFinishBtn" type="button" class="btn btn-sm btn-soft hidden">${icon('square', 12)}<span>Use Time</span></button>
            <button id="timerResetBtn" type="button" class="btn btn-sm btn-soft hidden">Reset</button>
          </div>
        </div>

        <form id="logForm" class="form-stack">
          <div>
            <label for="entryDate" class="field-label">Date</label>
            <input id="entryDate" type="date" required value="${today}" class="field-input" />
          </div>

          <div id="directHoursGroup">
            <label class="field-label">Time Worked</label>
            <div class="grid-2">
              <div class="input-unit-wrap">
                <input id="entryHrs" type="number" inputmode="numeric" min="0" max="24" step="1" placeholder="8" class="field-input tabular" />
                <span class="input-unit">hrs</span>
              </div>
              <div class="input-unit-wrap">
                <input id="entryMins" type="number" inputmode="numeric" min="0" max="59" step="1" placeholder="0" class="field-input tabular" />
                <span class="input-unit">mins</span>
              </div>
            </div>
            <div class="preset-row">
              <button type="button" data-hrs="4" data-mins="0" class="preset-btn">4h</button>
              <button type="button" data-hrs="6" data-mins="0" class="preset-btn">6h</button>
              <button type="button" data-hrs="7" data-mins="30" class="preset-btn">7h 30m</button>
              <button type="button" data-hrs="8" data-mins="0" class="preset-btn">8h</button>
              <button type="button" data-hrs="8" data-mins="30" class="preset-btn">8h 30m</button>
              <button type="button" data-hrs="9" data-mins="0" class="preset-btn">9h</button>
            </div>
          </div>

          <div id="rangeHoursGroup" class="hidden form-stack">
            <div class="grid-2">
              <div>
                <label for="entryStart" class="field-label">Start Time</label>
                <input id="entryStart" type="time" value="09:00" class="field-input" />
              </div>
              <div>
                <label for="entryEnd" class="field-label">End Time</label>
                <input id="entryEnd" type="time" value="17:30" class="field-input" />
              </div>
            </div>
            <div style="display:flex;align-items:flex-end;justify-content:space-between;gap:12px;">
              <div style="flex:1;">
                <label for="entryBreak" class="field-label">Break (minutes)</label>
                <input id="entryBreak" type="number" inputmode="numeric" min="0" max="480" step="5" value="30" class="field-input tabular" />
              </div>
              <div style="padding-bottom:10px;font-size:12px;font-weight:600;color:#475569;">
                Calculated: <span id="rangePreview" class="tabular" style="color:var(--indigo);">8h 00m</span>
              </div>
            </div>
          </div>

          <div>
            <label for="entryNote" class="field-label">Note / Tag (optional)</label>
            <input id="entryNote" type="text" maxlength="100" placeholder="e.g., Client sprint, code review" class="field-input" />
          </div>

          <button type="submit" class="btn btn-primary" style="width:100%;">
            ${icon('save', 16)}
            <span>Add Work Hours</span>
          </button>
        </form>
      </div>
    `;

    this.querySelector('#modeDirectBtn').addEventListener('click', () => store.setInputMode('direct'));
    this.querySelector('#modeRangeBtn').addEventListener('click', () => store.setInputMode('range'));

    ['#entryStart', '#entryEnd', '#entryBreak'].forEach((sel) => {
      this.querySelector(sel).addEventListener('input', () => this.updateRangePreview());
    });

    this.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        store.setInputMode('direct');
        this.querySelector('#entryHrs').value = btn.dataset.hrs;
        this.querySelector('#entryMins').value = btn.dataset.mins;
      });
    });

    this.querySelector('#timerToggleBtn').addEventListener('click', () => {
      if (store.timer.running) {
        store.pauseTimer();
      } else {
        store.startTimer();
      }
    });

    this.querySelector('#timerFinishBtn').addEventListener('click', () => {
      if (store.timer.running) store.pauseTimer();
      const mins = Math.max(1, Math.round(store.getTimerElapsedMs() / 60000));
      store.setInputMode('direct');
      this.querySelector('#entryDate').value = getLocalDateISO();
      this.querySelector('#entryHrs').value = Math.floor(mins / 60);
      this.querySelector('#entryMins').value = mins % 60;
      store.resetTimer();
      this.toast(`Timer filled ${formatDuration(mins)} into form — tap Add Work Hours to save.`, 'success');
    });

    this.querySelector('#timerResetBtn').addEventListener('click', () => {
      store.resetTimer();
      this.toast('Timer reset.', 'info');
    });

    this.querySelector('#logForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const dateVal = this.querySelector('#entryDate').value;
      if (!dateVal) {
        this.toast('Please select a date.', 'error');
        return;
      }

      let totalMins = 0;
      if (store.inputMode === 'direct') {
        const h = parseInt(this.querySelector('#entryHrs').value || '0', 10);
        const m = parseInt(this.querySelector('#entryMins').value || '0', 10);
        if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || m < 0 || m > 59) {
          this.toast('Enter valid hours (0–24) and minutes (0–59).', 'error');
          return;
        }
        totalMins = h * 60 + m;
      } else {
        totalMins = computeRangeMinutes(
          this.querySelector('#entryStart').value,
          this.querySelector('#entryEnd').value,
          this.querySelector('#entryBreak').value
        );
      }

      if (totalMins <= 0 || totalMins > 1440) {
        this.toast('Total time must be between 1 min and 24h 00m.', 'error');
        return;
      }

      const noteVal = this.querySelector('#entryNote').value.trim();
      await store.addEntry({
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        date: dateVal,
        minutes: totalMins,
        note: noteVal
      });

      this.querySelector('#entryHrs').value = '';
      this.querySelector('#entryMins').value = '';
      this.querySelector('#entryNote').value = '';
      this.toast(`Logged ${formatDuration(totalMins)} for ${dateVal}`, 'success');
    });
  }

  updateRangePreview() {
    const mins = computeRangeMinutes(
      this.querySelector('#entryStart').value,
      this.querySelector('#entryEnd').value,
      this.querySelector('#entryBreak').value
    );
    this.querySelector('#rangePreview').textContent = formatDuration(mins);
  }

  updateTimerReadout() {
    const readout = this.querySelector('#timerReadout');
    if (readout) readout.textContent = formatTimerClock(store.getTimerElapsedMs());
  }

  syncUI() {
    const isDirect = store.inputMode === 'direct';
    this.querySelector('#modeDirectBtn').classList.toggle('active', isDirect);
    this.querySelector('#modeRangeBtn').classList.toggle('active', !isDirect);
    this.querySelector('#directHoursGroup').classList.toggle('hidden', !isDirect);
    this.querySelector('#rangeHoursGroup').classList.toggle('hidden', isDirect);
    if (!isDirect) this.updateRangePreview();

    this.updateTimerReadout();
    const toggleBtn = this.querySelector('#timerToggleBtn');
    const finishBtn = this.querySelector('#timerFinishBtn');
    const resetBtn = this.querySelector('#timerResetBtn');
    const hasElapsed = store.getTimerElapsedMs() > 0 || store.timer.running;

    toggleBtn.innerHTML = store.timer.running
      ? `${icon('pause', 13)}<span>Pause</span>`
      : `${icon('play', 13)}<span>${hasElapsed ? 'Resume' : 'Start'}</span>`;
    finishBtn.classList.toggle('hidden', !hasElapsed);
    resetBtn.classList.toggle('hidden', !hasElapsed);
  }

  toast(message, type = 'success') {
    this.dispatchEvent(new CustomEvent('time:toast', { bubbles: true, detail: { message, type } }));
  }
}

customElements.define('time-log-form', TimeLogForm);
