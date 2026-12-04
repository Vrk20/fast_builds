import { formatDuration, formatShortTick } from '../utils.js';
import { store } from '../store.js';

class TimeChart extends HTMLElement {
  connectedCallback() {
    this.barsMeta = [];
    this.hoverIdx = -1;
    this.renderShell();
    this.unsub = store.subscribe(() => this.draw());
    this.onResize = () => this.draw();
    window.addEventListener('resize', this.onResize);
    this.draw();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
    window.removeEventListener('resize', this.onResize);
  }

  renderShell() {
    this.innerHTML = `
      <div class="card">
        <div class="card-head">
          <div>
            <h2 class="card-title">Daily Hours vs. Standard</h2>
            <p id="chartSubtitle" style="margin:3px 0 0;font-size:12px;color:var(--text-muted);"></p>
          </div>
          <div class="chart-legend">
            <span class="legend-item"><span class="legend-swatch" style="background:var(--indigo);"></span>Logged</span>
            <span class="legend-item"><span class="legend-swatch" style="background:var(--teal);"></span>Weekend / Holiday</span>
            <span class="legend-item"><span class="legend-line"></span>Daily Std</span>
          </div>
        </div>
        <div class="chart-wrap">
          <canvas id="hoursCanvas" class="chart-canvas"></canvas>
          <div id="chartTip" class="chart-tooltip hidden"></div>
        </div>
      </div>
    `;

    const canvas = this.querySelector('#hoursCanvas');
    const handlePointer = (clientX) => {
      if (!this.barsMeta.length) return;
      const rect = canvas.getBoundingClientRect();
      const relX = clientX - rect.left;
      let best = -1;
      let bestDist = Infinity;
      this.barsMeta.forEach((b, i) => {
        const d = Math.abs(b.cx - relX);
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      });
      if (best !== -1 && bestDist <= Math.max(16, bWidth(this.barsMeta))) {
        this.hoverIdx = best;
        const bar = this.barsMeta[best];
        const tip = this.querySelector('#chartTip');
        tip.textContent = `${bar.title} · ${bar.detail}`;
        tip.style.left = `${Math.max(64, Math.min(bar.canvasW - 64, bar.cx))}px`;
        tip.style.top = `${Math.max(28, bar.topY)}px`;
        tip.classList.remove('hidden');
      } else {
        this.hoverIdx = -1;
        this.querySelector('#chartTip').classList.add('hidden');
      }
      this.drawCanvas();
    };

    const bWidth = (bars) => (bars.length > 1 ? Math.abs(bars[1].cx - bars[0].cx) * 0.7 : 20);

    canvas.addEventListener('pointermove', (e) => handlePointer(e.clientX));
    canvas.addEventListener('pointerdown', (e) => handlePointer(e.clientX));
    canvas.addEventListener('pointerleave', () => {
      this.hoverIdx = -1;
      this.querySelector('#chartTip').classList.add('hidden');
      this.drawCanvas();
    });
  }

  draw() {
    this.hoverIdx = -1;
    this.querySelector('#chartTip')?.classList.add('hidden');
    const s = store.getMonthSummary();
    const sub = this.querySelector('#chartSubtitle');
    if (sub) sub.textContent = `Daily work & auto-filled off days in ${s.monthLabel}`;
    this.drawCanvas();
  }

  drawCanvas() {
    const canvas = this.querySelector('#hoursCanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.floor(rect.width || 560));
    const h = Math.max(200, Math.floor(rect.height || 250));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const s = store.getMonthSummary();
    const pad = { top: 18, right: 12, bottom: 28, left: 42 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    let maxHrs = Math.max(10, s.dailyStdMins / 60 + 2);
    for (let d = 1; d <= s.daysInMonth; d++) {
      const info = s.dayChartData[d];
      if (info && info.mins / 60 > maxHrs) maxHrs = Math.ceil(info.mins / 60) + 1;
    }

    // Y gridlines
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const stepHrs = maxHrs > 14 ? 4 : 2;
    for (let v = 0; v <= maxHrs; v += stepHrs) {
      const y = pad.top + plotH * (1 - v / maxHrs);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();

      ctx.fillStyle = '#64748b';
      ctx.fillText(formatShortTick(v * 60), pad.left - 6, y);
    }

    // Bars
    const slotW = plotW / s.daysInMonth;
    const barW = Math.max(4, Math.min(18, slotW * 0.68));
    const barsMeta = [];

    for (let d = 1; d <= s.daysInMonth; d++) {
      const info = s.dayChartData[d] || { mins: 0, kind: 'empty' };
      const hrs = info.mins / 60;
      const barH = Math.max(info.mins > 0 ? 3 : 2, (hrs / maxHrs) * plotH);
      const cx = pad.left + (d - 0.5) * slotW;
      const x = cx - barW / 2;
      const y = pad.top + plotH - barH;

      let fill = 'rgba(203, 213, 225, 0.45)';
      if (info.kind === 'off') {
        fill = 'rgba(20, 184, 166, 0.78)';
      } else if (info.mins >= s.dailyStdMins) {
        fill = 'rgba(79, 70, 229, 0.9)';
      } else if (info.mins > 0) {
        fill = 'rgba(99, 102, 241, 0.58)';
      }

      ctx.fillStyle = fill;
      const r = Math.min(4, barW / 2);
      ctx.beginPath();
      ctx.moveTo(x, pad.top + plotH);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.lineTo(x + barW - r, y);
      ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
      ctx.lineTo(x + barW, pad.top + plotH);
      ctx.closePath();
      ctx.fill();

      if (this.hoverIdx === d - 1) {
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // X ticks (every day on wide screens, skipping penultimate step if right next to month end)
      const labelStep = plotW < 360 ? 5 : plotW < 520 ? 2 : 1;
      const showTick = d === 1 || d === s.daysInMonth || (d % labelStep === 0 && (s.daysInMonth - d) >= Math.ceil(labelStep / 2));
      if (showTick) {
        ctx.fillStyle = '#64748b';
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(String(d), cx, pad.top + plotH + 7);
      }

      barsMeta.push({
        cx,
        topY: y,
        canvasW: w,
        title: `${s.monthShort} ${d}, ${store.viewYear}`,
        detail: `${formatDuration(info.mins)}${info.kind === 'off' ? ' (Off day)' : ''}`
      });
    }
    this.barsMeta = barsMeta;

    // Daily standard dashed line
    const stdY = pad.top + plotH * (1 - (s.dailyStdMins / 60) / maxHrs);
    ctx.save();
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(pad.left, stdY);
    ctx.lineTo(w - pad.right, stdY);
    ctx.stroke();
    ctx.restore();
  }
}

customElements.define('time-chart', TimeChart);
