import { icon } from '../icons.js';
import { store } from '../store.js';

class TimeHeader extends HTMLElement {
  connectedCallback() {
    this.unsub = store.subscribe(() => this.updateMonthLabel());
    this.render();
    this.updateMonthLabel();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
  }

  render() {
    const isPwa = window.location.protocol !== 'file:' && 'serviceWorker' in navigator;
    this.innerHTML = `
      <header class="tt-header">
        <div class="tt-header-inner">
          <div class="tt-brand">
            <div class="tt-brand-icon">${icon('clock', 20, '#ffffff')}</div>
            <div style="min-width:0">
              <div class="tt-title-row">
                <h1 class="tt-title">Work Hours Tracker</h1>
                <span id="ttNetPill" class="tt-pill">${navigator.onLine ? (isPwa ? 'On-Device PWA' : 'On-Device') : 'Offline Mode'}</span>
              </div>
              <p class="tt-subtitle">Exact hours &amp; mins · Weekends &amp; holidays auto-filled</p>
            </div>
          </div>

          <div class="month-nav">
            <button id="prevMonthBtn" type="button" class="month-btn" aria-label="Previous month">
              ${icon('chevronLeft', 18)}
            </button>
            <span id="currentMonthLabel" class="month-label"></span>
            <button id="nextMonthBtn" type="button" class="month-btn" aria-label="Next month">
              ${icon('chevronRight', 18)}
            </button>
          </div>
        </div>
      </header>
    `;

    this.querySelector('#prevMonthBtn').addEventListener('click', () => store.shiftMonth(-1));
    this.querySelector('#nextMonthBtn').addEventListener('click', () => store.shiftMonth(1));

    const updateNet = () => {
      const pill = this.querySelector('#ttNetPill');
      if (!pill) return;
      pill.textContent = navigator.onLine ? (isPwa ? 'On-Device PWA' : 'On-Device') : 'Offline Mode';
    };
    window.addEventListener('online', updateNet);
    window.addEventListener('offline', updateNet);
  }

  updateMonthLabel() {
    const el = this.querySelector('#currentMonthLabel');
    if (el) el.textContent = store.getMonthSummary().monthLabel;
  }
}

customElements.define('time-header', TimeHeader);
