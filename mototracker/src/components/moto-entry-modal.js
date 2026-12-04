import { icon } from '../icons.js';
import { toLocalDatetimeInput, dataUrlToCanvas } from '../exif.js';
import { detectOdoFromCanvas, clampRoi } from '../ocr.js';
import { store } from '../store.js';

class MotoEntryModal extends HTMLElement {
  connectedCallback() {
    this.currentImage = null;
    this.currentOdoPreview = null;
    this.showRoi = false;
    this.render();
  }

  render() {
    const cur = store.settings.currency || '₹';
    const roi = store.settings.roi;

    this.innerHTML = `
      <div id="entryBackdrop" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="modalTitle">
        <div class="modal-card">
          <div class="modal-head">
            <h3 id="modalTitle" class="modal-title">Confirm ODO &amp; Litres Added</h3>
            <button id="btnCloseModal" type="button" class="btn-icon" aria-label="Close">${icon('x', 17)}</button>
          </div>

          <div id="modalImageWrap" class="hidden">
            <div class="preview-box">
              <img id="modalPreviewImg" src="" alt="Cluster photo" />
            </div>
            <div id="modalOdoZoomWrap" class="zoom-box hidden">
              <div class="zoom-box-head">
                <span>ODO Crop Preview</span>
                <button id="btnToggleRoi" type="button" class="btn btn-ghost" style="padding:3px 7px;font-size:10px;">
                  ${icon('sliders', 11)}
                  <span>Adjust Crop</span>
                </button>
              </div>
              <img id="modalOdoZoomImg" src="" alt="ODO zoom" />
            </div>

            <div id="roiAdjustPanel" class="roi-panel hidden">
              <div style="display:flex;justify-content:space-between;align-items:center;">
                <span style="font-size:11px;font-weight:600;color:#fcd34d;">Tune ODO Crop Box (saved on-device)</span>
                <button id="btnRescanOdo" type="button" class="btn btn-primary" style="padding:4px 9px;font-size:11px;">Re-scan ODO</button>
              </div>
              <div class="roi-grid">
                <div class="roi-slider-row">
                  <label><span>Left (X)</span><span id="roiValX" class="mono">${Math.round(roi.x * 100)}%</span></label>
                  <input id="roiX" type="range" min="0" max="80" value="${Math.round(roi.x * 100)}" />
                </div>
                <div class="roi-slider-row">
                  <label><span>Top (Y)</span><span id="roiValY" class="mono">${Math.round(roi.y * 100)}%</span></label>
                  <input id="roiY" type="range" min="0" max="85" value="${Math.round(roi.y * 100)}" />
                </div>
                <div class="roi-slider-row">
                  <label><span>Width</span><span id="roiValW" class="mono">${Math.round(roi.w * 100)}%</span></label>
                  <input id="roiW" type="range" min="10" max="60" value="${Math.round(roi.w * 100)}" />
                </div>
                <div class="roi-slider-row">
                  <label><span>Height</span><span id="roiValH" class="mono">${Math.round(roi.h * 100)}%</span></label>
                  <input id="roiH" type="range" min="6" max="35" value="${Math.round(roi.h * 100)}" />
                </div>
              </div>
            </div>
          </div>

          <form id="entryForm" class="form-stack">
            <input type="hidden" id="fieldId" />
            <div>
              <label for="fieldOdo" class="field-label">
                <span>Odometer (km) *</span>
                <span id="modalOdoBadge" style="font-size:11px;"></span>
              </label>
              <input id="fieldOdo" type="number" step="0.1" min="0" required placeholder="e.g. 36084.9" class="field-input mono" />
            </div>

            <div class="form-grid-2">
              <div>
                <label for="fieldLitres" class="field-label" style="color:#fcd34d;">Litres Added (L)</label>
                <input id="fieldLitres" type="number" step="0.01" min="0" placeholder="e.g. 9.5" class="field-input mono amber-ring" />
              </div>
              <div>
                <label for="fieldCost" class="field-label">Total Paid (${cur}, Optional)</label>
                <input id="fieldCost" type="number" step="1" min="0" placeholder="e.g. 950" class="field-input mono" />
              </div>
            </div>

            <div>
              <label for="fieldDate" class="field-label">Date &amp; Time *</label>
              <input id="fieldDate" type="datetime-local" required class="field-input" />
            </div>

            <p style="margin:0;font-size:11px;color:#94a3b8;line-height:1.45;">
              Litres saved here compute mileage on your <strong>next</strong> refuel:
              <span class="mono" style="color:#cbd5e1;">(Next ODO − This ODO) ÷ This Litres</span>.
            </p>

            <div class="modal-actions">
              <button id="btnCancelModal" type="button" class="btn btn-ghost">Cancel</button>
              <button type="submit" class="btn btn-primary">Save</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const backdrop = this.querySelector('#entryBackdrop');
    this.querySelector('#btnCloseModal').addEventListener('click', () => this.close());
    this.querySelector('#btnCancelModal').addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    this.querySelector('#btnToggleRoi').addEventListener('click', () => {
      this.showRoi = !this.showRoi;
      this.querySelector('#roiAdjustPanel').classList.toggle('hidden', !this.showRoi);
    });

    const syncSliderLabels = () => {
      const x = Number(this.querySelector('#roiX').value);
      const y = Number(this.querySelector('#roiY').value);
      const w = Number(this.querySelector('#roiW').value);
      const h = Number(this.querySelector('#roiH').value);
      this.querySelector('#roiValX').textContent = `${x}%`;
      this.querySelector('#roiValY').textContent = `${y}%`;
      this.querySelector('#roiValW').textContent = `${w}%`;
      this.querySelector('#roiValH').textContent = `${h}%`;
      return clampRoi({ x: x / 100, y: y / 100, w: w / 100, h: h / 100 });
    };

    const rescanCurrent = async () => {
      if (!this.currentImage) return;
      const roiCfg = syncSliderLabels();
      store.updateSettings({ roi: roiCfg });
      const canvas = await dataUrlToCanvas(this.currentImage);
      const res = await detectOdoFromCanvas(canvas, 0, roiCfg);
      this.currentOdoPreview = res.odoPreviewUrl;
      this.querySelector('#modalOdoZoomImg').src = res.odoPreviewUrl;
      const badge = this.querySelector('#modalOdoBadge');
      if (res.odo !== null) {
        this.querySelector('#fieldOdo').value = res.odo;
        badge.textContent = `Re-scanned: ${res.odo}`;
        badge.style.color = '#34d399';
      } else {
        badge.textContent = 'No 7-seg match in crop — adjust box';
        badge.style.color = '#fbbf24';
      }
    };

    ['#roiX', '#roiY', '#roiW', '#roiH'].forEach((sel) => {
      this.querySelector(sel).addEventListener('input', syncSliderLabels);
      this.querySelector(sel).addEventListener('change', rescanCurrent);
    });
    this.querySelector('#btnRescanOdo').addEventListener('click', rescanCurrent);

    this.querySelector('#entryForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = this.querySelector('#fieldId').value;
      const odo = parseFloat(this.querySelector('#fieldOdo').value);
      const date = this.querySelector('#fieldDate').value;
      const litresRaw = this.querySelector('#fieldLitres').value;
      const costRaw = this.querySelector('#fieldCost').value;

      if (Number.isNaN(odo) || odo < 0) {
        this.dispatchEvent(new CustomEvent('moto:toast', {
          bubbles: true,
          detail: { msg: 'Enter a valid odometer reading', type: 'warn' }
        }));
        return;
      }

      const payload = {
        odo: +odo.toFixed(1),
        date,
        litres: litresRaw !== '' ? parseFloat(litresRaw) : null,
        cost: costRaw !== '' ? parseFloat(costRaw) : null,
        odoPreview: this.currentOdoPreview || undefined
      };

      if (id) {
        await store.updateEntry(id, payload);
        this.dispatchEvent(new CustomEvent('moto:toast', {
          bubbles: true,
          detail: { msg: 'Saved reading & fuel details', type: 'success' }
        }));
      } else {
        await store.addEntries([{
          id: `man-${Date.now()}`,
          ...payload,
          image: null,
          isTest: false
        }]);
        this.dispatchEvent(new CustomEvent('moto:toast', {
          bubbles: true,
          detail: { msg: 'Added manual reading', type: 'success' }
        }));
      }
      this.close();
    });
  }

  open(id = null) {
    const backdrop = this.querySelector('#entryBackdrop');
    const imgWrap = this.querySelector('#modalImageWrap');
    const imgEl = this.querySelector('#modalPreviewImg');
    const zoomWrap = this.querySelector('#modalOdoZoomWrap');
    const zoomImg = this.querySelector('#modalOdoZoomImg');
    const badge = this.querySelector('#modalOdoBadge');

    this.showRoi = false;
    this.querySelector('#roiAdjustPanel').classList.add('hidden');
    const r = store.settings.roi;
    this.querySelector('#roiX').value = Math.round(r.x * 100);
    this.querySelector('#roiY').value = Math.round(r.y * 100);
    this.querySelector('#roiW').value = Math.round(r.w * 100);
    this.querySelector('#roiH').value = Math.round(r.h * 100);
    this.querySelector('#roiValX').textContent = `${Math.round(r.x * 100)}%`;
    this.querySelector('#roiValY').textContent = `${Math.round(r.y * 100)}%`;
    this.querySelector('#roiValW').textContent = `${Math.round(r.w * 100)}%`;
    this.querySelector('#roiValH').textContent = `${Math.round(r.h * 100)}%`;

    let focusOdo = false;
    if (id) {
      const item = store.entries.find((e) => e.id === id);
      if (!item) return;
      this.currentImage = item.image || null;
      this.currentOdoPreview = item.odoPreview || null;
      this.querySelector('#modalTitle').textContent = 'Confirm ODO & Litres Added';
      this.querySelector('#fieldId').value = item.id;
      this.querySelector('#fieldOdo').value = item.odo;
      this.querySelector('#fieldLitres').value = item.litres ?? '';
      this.querySelector('#fieldCost').value = item.cost ?? '';
      this.querySelector('#fieldDate').value = item.date;

      if (item.image) {
        imgEl.src = item.image;
        imgWrap.classList.remove('hidden');
        if (item.odoPreview) {
          zoomImg.src = item.odoPreview;
          zoomWrap.classList.remove('hidden');
        } else {
          zoomWrap.classList.remove('hidden');
          dataUrlToCanvas(item.image).then(async (canvas) => {
            const res = await detectOdoFromCanvas(canvas, 0, store.settings.roi);
            zoomImg.src = res.odoPreviewUrl;
          }).catch(() => zoomWrap.classList.add('hidden'));
        }
        badge.textContent = item.ocrNeedsCheck ? 'Could not auto-read — verify or adjust crop' : 'Auto-read on-device';
        badge.style.color = item.ocrNeedsCheck ? '#fbbf24' : '#34d399';
      } else {
        imgWrap.classList.add('hidden');
        badge.textContent = '';
      }
      focusOdo = Boolean(item.ocrNeedsCheck);
    } else {
      this.currentImage = null;
      this.currentOdoPreview = null;
      const latest = store.getLatestOdo();
      this.querySelector('#modalTitle').textContent = 'Add Manual Reading';
      this.querySelector('#fieldId').value = '';
      this.querySelector('#fieldOdo').value = latest || '';
      this.querySelector('#fieldLitres').value = '';
      this.querySelector('#fieldCost').value = '';
      this.querySelector('#fieldDate').value = toLocalDatetimeInput(Date.now());
      imgWrap.classList.add('hidden');
      badge.textContent = '';
    }

    backdrop.classList.remove('hidden');
    setTimeout(() => {
      const target = focusOdo ? this.querySelector('#fieldOdo') : this.querySelector('#fieldLitres');
      target.focus();
      if (focusOdo) target.select();
    }, 50);
  }

  close() {
    this.querySelector('#entryBackdrop').classList.add('hidden');
  }
}

customElements.define('moto-entry-modal', MotoEntryModal);
