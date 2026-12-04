import { store } from '../store.js';

class MotoChart extends HTMLElement {
  connectedCallback() {
    this.pointsMeta = [];
    this.hoverIdx = -1;
    this.unsub = store.subscribe(() => this.draw());
    this.onResize = () => this.draw();
    window.addEventListener('resize', this.onResize);
    this.renderShell();
    this.draw();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
    window.removeEventListener('resize', this.onResize);
  }

  renderShell() {
    this.innerHTML = `
      <section class="glass-card">
        <div class="section-head">
          <div>
            <h2 class="section-title">Trend</h2>
            <p class="section-sub">Track mileage (km/L), odometer, or fuel cost across refuels</p>
          </div>
          <div class="tab-group">
            <button data-mode="mileage" type="button" class="tab-btn">Mileage (km/L)</button>
            <button data-mode="odo" type="button" class="tab-btn">Odometer (km)</button>
            <button data-mode="cost" type="button" class="tab-btn">Cost / km</button>
          </div>
        </div>
        <div class="chart-wrap">
          <canvas id="trendCanvas" class="chart-canvas"></canvas>
          <div id="chartTooltip" class="chart-tooltip hidden"></div>
        </div>
      </section>
    `;

    this.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hoverIdx = -1;
        store.setChartMode(btn.dataset.mode);
      });
    });

    const canvas = this.querySelector('#trendCanvas');
    const handlePointer = (clientX) => {
      if (!this.pointsMeta.length) return;
      const rect = canvas.getBoundingClientRect();
      const relX = clientX - rect.left;
      let best = 0;
      let bestDist = Infinity;
      this.pointsMeta.forEach((p, idx) => {
        const d = Math.abs(p.x - relX);
        if (d < bestDist) {
          bestDist = d;
          best = idx;
        }
      });
      if (bestDist <= 38) {
        this.hoverIdx = best;
        this.showTooltip(this.pointsMeta[best]);
      } else {
        this.hoverIdx = -1;
        this.hideTooltip();
      }
      this.drawCanvasOnly();
    };

    canvas.addEventListener('pointermove', (e) => handlePointer(e.clientX));
    canvas.addEventListener('pointerdown', (e) => handlePointer(e.clientX));
    canvas.addEventListener('pointerleave', () => {
      this.hoverIdx = -1;
      this.hideTooltip();
      this.drawCanvasOnly();
    });
  }

  showTooltip(pt) {
    const tip = this.querySelector('#chartTooltip');
    if (!tip) return;
    tip.textContent = `${pt.label} · ${pt.valueLabel}`;
    tip.style.left = `${Math.max(48, Math.min(pt.canvasWidth - 48, pt.x))}px`;
    tip.style.top = `${Math.max(28, pt.y)}px`;
    tip.classList.remove('hidden');
  }

  hideTooltip() {
    const tip = this.querySelector('#chartTooltip');
    if (tip) tip.classList.add('hidden');
  }

  draw() {
    const mode = store.chartMode;
    this.querySelectorAll('.tab-btn').forEach((btn) => {
      const m = btn.dataset.mode;
      btn.className = 'tab-btn';
      if (m === mode) {
        btn.classList.add(m === 'mileage' ? 'active-emerald' : m === 'odo' ? 'active-amber' : 'active-sky');
      }
    });
    this.hideTooltip();
    this.drawCanvasOnly();
  }

  drawCanvasOnly() {
    const canvas = this.querySelector('#trendCanvas');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(260, Math.floor(rect.width || 600));
    const h = Math.max(180, Math.floor(rect.height || 240));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const computed = store.getComputedEntries();
    const mode = store.chartMode;
    const cur = store.settings.currency || '₹';

    let series = [];
    let stroke = '#10b981';
    let fillTop = 'rgba(16, 185, 129, 0.28)';
    let fillBot = 'rgba(16, 185, 129, 0.01)';
    let emptyMsg = 'Add litres on a photo to plot mileage (km/L)';

    if (mode === 'odo') {
      stroke = '#f59e0b';
      fillTop = 'rgba(245, 158, 11, 0.28)';
      fillBot = 'rgba(245, 158, 11, 0.01)';
      emptyMsg = 'Add entries to plot odometer progression';
      series = computed.map((e) => ({
        xLabel: `${e.odo}`,
        val: e.odo,
        valueLabel: `${e.odo.toLocaleString('en-IN')} km`
      }));
    } else if (mode === 'cost') {
      stroke = '#38bdf8';
      fillTop = 'rgba(56, 189, 248, 0.28)';
      fillBot = 'rgba(56, 189, 248, 0.01)';
      emptyMsg = 'Enter fuel cost on a photo to plot cost/km';
      series = computed
        .filter((e) => e.costPerKm !== null)
        .map((e) => ({
          xLabel: `${e.odo}`,
          val: e.costPerKm,
          valueLabel: `${cur}${e.costPerKm.toFixed(2)}/km`
        }));
    } else {
      series = computed
        .filter((e) => e.mileage !== null)
        .map((e) => ({
          xLabel: `${e.odo}`,
          val: e.mileage,
          valueLabel: `${e.mileage.toFixed(2)} km/L`
        }));
    }

    const pad = { top: 20, right: 18, bottom: 30, left: 50 };
    const plotW = w - pad.left - pad.right;
    const plotH = h - pad.top - pad.bottom;

    if (!series.length) {
      this.pointsMeta = [];
      ctx.font = '11px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      for (let i = 0; i <= 4; i++) {
        const y = pad.top + plotH * (1 - i / 4);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(pad.left, y);
        ctx.lineTo(w - pad.right, y);
        ctx.stroke();
        ctx.fillStyle = '#64748b';
        ctx.fillText((i * 10).toString(), pad.left - 8, y);
      }
      ctx.fillStyle = '#94a3b8';
      ctx.font = '12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(emptyMsg, pad.left + plotW / 2, pad.top + plotH / 2);
      ctx.font = '11px ui-monospace, monospace';
      ctx.fillStyle = '#64748b';
      ctx.fillText('Waiting for data', pad.left + plotW / 2, pad.top + plotH + 14);
      return;
    }

    const vals = series.map((s) => s.val);
    let minV = Math.min(...vals);
    let maxV = Math.max(...vals);
    if (minV === maxV) {
      minV = Math.max(0, minV - 5);
      maxV = maxV + 5;
    } else {
      const margin = (maxV - minV) * 0.16;
      minV = Math.max(0, minV - margin);
      maxV = maxV + margin;
    }

    // Horizontal grid & Y labels
    const ticks = 4;
    ctx.font = '11px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i <= ticks; i++) {
      const frac = i / ticks;
      const y = pad.top + plotH * (1 - frac);
      const val = minV + (maxV - minV) * frac;
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.11)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pad.left, y);
      ctx.lineTo(w - pad.right, y);
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      const label = val >= 1000 ? Math.round(val).toString() : val.toFixed(1);
      ctx.fillText(label, pad.left - 8, y);
    }

    // Map data points
    const pts = series.map((s, i) => {
      const x = series.length === 1
        ? pad.left + plotW / 2
        : pad.left + (i / (series.length - 1)) * plotW;
      const y = pad.top + plotH * (1 - (s.val - minV) / (maxV - minV));
      return { x, y, label: `${s.xLabel} km`, valueLabel: s.valueLabel, xLabel: s.xLabel, canvasWidth: w };
    });
    this.pointsMeta = pts;

    // Area fill
    if (pts.length > 1) {
      const grad = ctx.createLinearGradient(0, pad.top, 0, pad.top + plotH);
      grad.addColorStop(0, fillTop);
      grad.addColorStop(1, fillBot);
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pad.top + plotH);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, pad.top + plotH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Line stroke
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) {
        const prev = pts[i - 1];
        const curPt = pts[i];
        const midX = (prev.x + curPt.x) / 2;
        ctx.bezierCurveTo(midX, prev.y, midX, curPt.y, curPt.x, curPt.y);
      }
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }

    // X labels (at most 5 evenly spaced)
    ctx.fillStyle = '#94a3b8';
    ctx.font = '11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const maxLabels = Math.min(5, pts.length);
    const step = pts.length <= 5 ? 1 : Math.ceil((pts.length - 1) / (maxLabels - 1));
    for (let i = 0; i < pts.length; i += step) {
      ctx.fillText(pts[i].xLabel, pts[i].x, pad.top + plotH + 8);
    }

    // Points
    pts.forEach((p, idx) => {
      const isHover = idx === this.hoverIdx;
      ctx.beginPath();
      ctx.arc(p.x, p.y, isHover ? 6 : 4, 0, Math.PI * 2);
      ctx.fillStyle = stroke;
      ctx.fill();
      if (isHover) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    });
  }
}

customElements.define('moto-chart', MotoChart);
