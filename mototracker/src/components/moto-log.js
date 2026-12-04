import { icon } from '../icons.js';
import { formatDisplayDate } from '../exif.js';
import { store } from '../store.js';

class MotoLog extends HTMLElement {
  connectedCallback() {
    this.unsub = store.subscribe(() => this.render());
    this.render();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
  }

  render() {
    const computed = store.getComputedEntries();
    const list = [...computed].reverse();
    const cur = store.settings.currency || '₹';

    const listHtml = list.length === 0
      ? `
        <div class="empty-state">
          <div style="font-size:14px;font-weight:600;color:#cbd5e1;">Ready for your first refuel photo</div>
          <div style="font-size:12px;color:#94a3b8;margin-top:4px;">Tap <strong>Add Photo</strong> above, confirm ODO, and save the litres you filled.</div>
        </div>
      `
      : list.map((item) => {
        const testBadge = item.isTest ? '<span class="badge badge-test">Test</span>' : '';
        const deltaHtml = item.deltaKm > 0
          ? `<span class="badge badge-delta mono">+${item.deltaKm.toLocaleString('en-IN')} km</span>`
          : '';
        const mileageHtml = item.isBaseline
          ? '<span style="font-size:11px;color:#7dd3fc;">Baseline photo</span>'
          : item.odoWarning
            ? `<button data-action="edit" data-id="${item.id}" type="button" class="badge badge-warn">Verify ODO (must be &gt; prev)</button>`
            : item.mileage
              ? `<span class="badge badge-mileage mono">${item.mileage} km/L</span>`
              : '<span style="font-size:11px;color:#94a3b8;">Add litres to previous photo to see km/L</span>';
        const costHtml = item.costPerKm
          ? `<span class="badge badge-cost mono">${cur}${item.costPerKm.toFixed(2)}/km</span>`
          : '';

        const thumbHtml = item.image
          ? `<button data-action="zoom" data-id="${item.id}" type="button" class="entry-thumb" title="Zoom cluster photo">
               <img src="${item.image}" alt="Cluster photo" />
             </button>`
          : `<div class="entry-thumb-placeholder">${icon('gauge', 22, '#475569')}</div>`;

        return `
          <div class="entry-card">
            <div class="entry-main">
              ${thumbHtml}
              <div class="entry-info">
                <div class="entry-badges">
                  <span class="entry-odo mono">${item.odo.toLocaleString('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km</span>
                  ${testBadge}
                  ${deltaHtml}
                  ${mileageHtml}
                  ${costHtml}
                </div>
                <div class="entry-date">${formatDisplayDate(item.date)}</div>
                <div>
                  <div class="inline-fuel-bar">
                    <span style="font-size:11px;color:#94a3b8;">Filled:</span>
                    <input data-inline-litres="${item.id}" type="number" step="0.01" min="0" value="${item.litres ?? ''}" placeholder="0.0" class="mono" />
                    <span style="font-size:11px;color:#94a3b8;">L</span>
                    <span style="font-size:11px;color:#64748b;">·</span>
                    <span style="font-size:11px;color:#94a3b8;">${cur}</span>
                    <input data-inline-cost="${item.id}" type="number" step="1" min="0" value="${item.cost ?? ''}" placeholder="Cost" class="mono" style="width:52px;" />
                    <button data-action="save-fuel" data-id="${item.id}" type="button" class="btn btn-primary" style="padding:3px 9px;font-size:11px;">Save</button>
                  </div>
                </div>
              </div>
            </div>
            <div class="entry-footer-actions">
              <button data-action="edit" data-id="${item.id}" type="button" class="btn btn-ghost">Edit</button>
              <button data-action="delete" data-id="${item.id}" type="button" class="btn-icon btn-icon-danger" title="Delete entry" aria-label="Delete entry">
                ${icon('trash', 16)}
              </button>
            </div>
          </div>
        `;
      }).join('');

    this.innerHTML = `
      <section class="glass-card">
        <div class="section-head">
          <div>
            <h2 class="section-title">Refuel Log</h2>
            <p class="section-sub">Each photo stores the litres you added so the next photo computes mileage automatically.</p>
          </div>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <button id="btnClearAll" type="button" class="btn btn-danger">Start Fresh</button>
            <button id="btnResetSamples" type="button" class="btn btn-ghost">Load Test Data</button>
          </div>
        </div>
        <div class="entries-list">${listHtml}</div>
      </section>
    `;

    this.querySelector('#btnClearAll').addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('moto:clear-all', { bubbles: true }));
    });
    this.querySelector('#btnResetSamples').addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('moto:reset-samples', { bubbles: true }));
    });

    this.querySelector('.entries-list').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const id = btn.dataset.id;

      if (action === 'edit') {
        this.dispatchEvent(new CustomEvent('moto:edit-entry', { bubbles: true, detail: { id } }));
      } else if (action === 'zoom') {
        this.dispatchEvent(new CustomEvent('moto:zoom-entry', { bubbles: true, detail: { id } }));
      } else if (action === 'delete') {
        this.dispatchEvent(new CustomEvent('moto:delete-entry', { bubbles: true, detail: { id } }));
      } else if (action === 'save-fuel') {
        const lInput = this.querySelector(`input[data-inline-litres="${id}"]`);
        const cInput = this.querySelector(`input[data-inline-cost="${id}"]`);
        const lVal = lInput ? parseFloat(lInput.value) : NaN;
        const cVal = cInput ? parseFloat(cInput.value) : NaN;
        this.dispatchEvent(new CustomEvent('moto:save-inline-fuel', {
          bubbles: true,
          detail: {
            id,
            litres: !Number.isNaN(lVal) && lVal > 0 ? lVal : null,
            cost: !Number.isNaN(cVal) && cVal > 0 ? cVal : null
          }
        }));
      }
    });
  }
}

customElements.define('moto-log', MotoLog);
