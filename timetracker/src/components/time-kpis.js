import { icon } from '../icons.js';
import { formatDuration } from '../utils.js';
import { store } from '../store.js';

class TimeKpis extends HTMLElement {
  connectedCallback() {
    this.unsub = store.subscribe(() => this.render());
    this.render();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
  }

  render() {
    const s = store.getMonthSummary();

    let avgSub = 'Across 0 logged workdays';
    if (s.loggedDaysCount > 0) {
      const diff = s.monthlyAvgMins - s.dailyStdMins;
      const sign = diff >= 0 ? '+' : '-';
      avgSub = `${s.loggedDaysCount} workday${s.loggedDaysCount === 1 ? '' : 's'} (${sign}${formatDuration(Math.abs(diff))} vs ${formatDuration(s.dailyStdMins)} std)`;
    }

    let remVal = '0h 00m';
    let remColor = 'var(--text)';
    let remUnit = 'left';
    let remSub = `Target: ${formatDuration(s.monthlyTargetMins)}`;

    if (s.remainingMins > 0) {
      remVal = formatDuration(s.remainingMins);
      if (s.remainingOpenWorkdaysFromToday > 0) {
        const pace = Math.round(s.remainingMins / s.remainingOpenWorkdaysFromToday);
        remSub = `Target: ${formatDuration(s.monthlyTargetMins)} · Pace: ${formatDuration(pace)}/day (${s.remainingOpenWorkdaysFromToday} workdays left)`;
      }
    } else {
      const extra = Math.abs(s.remainingMins);
      remVal = extra > 0 ? `+${formatDuration(extra)}` : '0h 00m';
      remColor = 'var(--emerald-text)';
      remUnit = extra > 0 ? 'over target' : 'target met!';
      remSub = `Completed ${formatDuration(s.monthlyTargetMins)} monthly target`;
    }

    this.innerHTML = `
      <section class="kpi-grid">
        <div class="card">
          <div class="kpi-top">
            <span class="kpi-label">Monthly Average</span>
            <span class="kpi-badge-icon" style="background:var(--indigo-soft);color:var(--indigo);">${icon('barChart', 16)}</span>
          </div>
          <div class="kpi-val-row">
            <span class="kpi-val tabular">${formatDuration(s.monthlyAvgMins)}</span>
            <span class="kpi-unit">/ day</span>
          </div>
          <p class="kpi-sub">${avgSub}</p>
        </div>

        <div class="card">
          <div class="kpi-top">
            <span class="kpi-label">Remaining to Target</span>
            <span class="kpi-badge-icon" style="background:var(--amber-soft);color:var(--amber-text);">${icon('hourglass', 16)}</span>
          </div>
          <div class="kpi-val-row">
            <span class="kpi-val tabular" style="color:${remColor};">${remVal}</span>
            <span class="kpi-unit">${remUnit}</span>
          </div>
          <p class="kpi-sub">${remSub}</p>
        </div>

        <div class="card">
          <div class="kpi-top">
            <span class="kpi-label">Filled (Work + Off Days)</span>
            <span class="kpi-badge-icon" style="background:var(--emerald-soft);color:var(--emerald-text);">${icon('checkCircle', 16)}</span>
          </div>
          <div class="kpi-val-row">
            <span class="kpi-val tabular">${formatDuration(s.totalCreditedMins)}</span>
            <span class="pct-pill tabular">${s.pct}%</span>
          </div>
          <p class="kpi-sub">${formatDuration(s.totalLoggedMins)} logged + ${formatDuration(s.autoFilledOffMins)} auto-filled (${s.offDaysCount} off days)</p>
          <div class="progress-track">
            <div class="progress-fill ${s.pct >= 100 ? 'done' : ''}" style="width:${s.pct}%"></div>
          </div>
        </div>
      </section>
    `;
  }
}

customElements.define('time-kpis', TimeKpis);
