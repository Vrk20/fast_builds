import { icon } from '../icons.js';
import { formatDisplayDate } from '../exif.js';
import { store } from '../store.js';

class MotoStats extends HTMLElement {
  connectedCallback() {
    this.unsub = store.subscribe(() => this.render());
    this.render();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
  }

  render() {
    const computed = store.getComputedEntries();
    const latest = computed[computed.length - 1];
    const mileageItems = computed.filter((e) => e.mileage !== null && e.mileage > 0);
    const latestCalc = mileageItems.length ? mileageItems[mileageItems.length - 1] : null;
    const avgMileage = mileageItems.length
      ? (mileageItems.reduce((s, e) => s + e.mileage, 0) / mileageItems.length).toFixed(1)
      : null;

    const totalDist = computed.length >= 2
      ? Math.max(0, +(computed[computed.length - 1].odo - computed[0].odo).toFixed(1))
      : 0;
    const totalLitres = computed.reduce((s, e) => s + (Number(e.litres) || 0), 0);
    const totalCost = computed.reduce((s, e) => s + (Number(e.cost) || 0), 0);
    const cur = store.settings.currency || '₹';

    const latestOdoText = latest
      ? latest.odo.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
      : '—';
    const latestDateText = latest ? formatDisplayDate(latest.date) : 'No entries yet';

    const spendLine = totalCost > 0
      ? `<div style="text-align:center;font-size:11px;color:#7dd3fc;">Total Fuel Spend: <span class="mono" style="font-weight:700;">${cur}${Math.round(totalCost).toLocaleString('en-IN')}</span></div>`
      : '';

    this.innerHTML = `
      <div class="widget-shell">
        <div class="widget-head">
          <div class="live-indicator">
            <span class="live-dot"></span>
            <span>Live Mileage Widget</span>
          </div>
          <button id="btnManualAdd" type="button" class="btn btn-ghost" style="padding:5px 10px;">
            ${icon('plus', 14)}
            <span>Manual</span>
          </button>
        </div>

        <div class="kpi-primary-grid">
          <div class="kpi-box">
            <div class="kpi-label">Latest Odometer</div>
            <div class="kpi-value-row">
              <span class="kpi-value mono">${latestOdoText}</span>
              <span class="kpi-unit">km</span>
            </div>
            <div class="kpi-sub">${latestDateText}</div>
          </div>

          <div class="kpi-box">
            <div class="kpi-label">Latest Mileage${avgMileage ? ` · Avg ${avgMileage}` : ''}</div>
            <div class="kpi-value-row">
              <span class="kpi-value kpi-value-emerald mono">${latestCalc ? latestCalc.mileage.toFixed(1) : '—'}</span>
              <span class="kpi-unit">km/L</span>
            </div>
            <div class="kpi-sub">${latestCalc ? `${latestCalc.deltaKm} km ÷ ${latestCalc.prevLitres} L` : 'Add litres on prev photo'}</div>
          </div>
        </div>

        <div class="kpi-mini-grid">
          <div class="kpi-mini-item">
            <div class="kpi-mini-label">Distance</div>
            <div class="kpi-mini-val amber mono">${totalDist.toLocaleString('en-IN')} km</div>
          </div>
          <div class="kpi-mini-item">
            <div class="kpi-mini-label">Total Fuel</div>
            <div class="kpi-mini-val mono">${+totalLitres.toFixed(2)} L</div>
          </div>
          <div class="kpi-mini-item">
            <div class="kpi-mini-label">Photos</div>
            <div class="kpi-mini-val mono">${computed.length}</div>
          </div>
        </div>
        ${spendLine}
      </div>
    `;

    this.querySelector('#btnManualAdd').addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('moto:edit-entry', { bubbles: true, detail: { id: null } }));
    });
  }
}

customElements.define('moto-stats', MotoStats);
