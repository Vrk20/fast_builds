import { icon } from '../icons.js';
import { store } from '../store.js';

class TimeEditModal extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <div id="editBackdrop" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="editModalTitle">
        <div class="modal-card">
          <div class="card-head" style="margin-bottom:14px;">
            <h3 id="editModalTitle" style="margin:0;font-size:16px;font-weight:700;">Edit Work Entry</h3>
            <button id="editCloseBtn" type="button" class="btn-icon" aria-label="Close">${icon('x', 17)}</button>
          </div>
          <form id="editForm" class="form-stack">
            <input type="hidden" id="editId" />
            <div>
              <label for="editDate" class="field-label">Date</label>
              <input id="editDate" type="date" required class="field-input" />
            </div>
            <div>
              <label class="field-label">Time Worked</label>
              <div class="grid-2">
                <div class="input-unit-wrap">
                  <input id="editHrs" type="number" inputmode="numeric" min="0" max="24" step="1" required class="field-input tabular" />
                  <span class="input-unit">hrs</span>
                </div>
                <div class="input-unit-wrap">
                  <input id="editMins" type="number" inputmode="numeric" min="0" max="59" step="1" required class="field-input tabular" />
                  <span class="input-unit">mins</span>
                </div>
              </div>
            </div>
            <div>
              <label for="editNote" class="field-label">Note / Project (optional)</label>
              <input id="editNote" type="text" maxlength="100" placeholder="e.g., Feature development" class="field-input" />
            </div>
            <div class="modal-actions">
              <button id="editCancelBtn" type="button" class="btn btn-soft">Cancel</button>
              <button type="submit" class="btn btn-primary">Save Changes</button>
            </div>
          </form>
        </div>
      </div>
    `;

    const backdrop = this.querySelector('#editBackdrop');
    this.querySelector('#editCloseBtn').addEventListener('click', () => this.close());
    this.querySelector('#editCancelBtn').addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });

    this.querySelector('#editForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const id = this.querySelector('#editId').value;
      const h = parseInt(this.querySelector('#editHrs').value || '0', 10);
      const m = parseInt(this.querySelector('#editMins').value || '0', 10);
      if (Number.isNaN(h) || Number.isNaN(m) || h < 0 || m < 0 || m > 59) {
        this.toast('Enter valid hours and minutes (0–59).', 'error');
        return;
      }
      const totalMins = h * 60 + m;
      if (totalMins <= 0 || totalMins > 1440) {
        this.toast('Total time must be between 1 min and 24h 00m.', 'error');
        return;
      }
      await store.updateEntry(id, {
        date: this.querySelector('#editDate').value,
        minutes: totalMins,
        note: this.querySelector('#editNote').value.trim()
      });
      this.close();
      this.toast('Entry updated.', 'success');
    });
  }

  open(entry) {
    if (!entry) return;
    this.querySelector('#editId').value = entry.id;
    this.querySelector('#editDate').value = entry.date;
    this.querySelector('#editHrs').value = Math.floor(entry.minutes / 60);
    this.querySelector('#editMins').value = entry.minutes % 60;
    this.querySelector('#editNote').value = entry.note || '';
    this.querySelector('#editBackdrop').classList.remove('hidden');
  }

  close() {
    this.querySelector('#editBackdrop').classList.add('hidden');
  }

  toast(message, type = 'info') {
    this.dispatchEvent(new CustomEvent('time:toast', { bubbles: true, detail: { message, type } }));
  }
}

class TimeConfirmModal extends HTMLElement {
  connectedCallback() {
    this.onConfirm = null;
    this.innerHTML = `
      <div id="confirmBackdrop" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-labelledby="confirmTitle">
        <div class="modal-card" style="max-width:360px;">
          <h3 id="confirmTitle" style="margin:0;font-size:16px;font-weight:700;">Confirm Action</h3>
          <p id="confirmMessage" style="margin:8px 0 0;font-size:13px;color:var(--text-muted);line-height:1.45;"></p>
          <div class="modal-actions">
            <button id="confirmCancelBtn" type="button" class="btn btn-soft">Cancel</button>
            <button id="confirmOkBtn" type="button" class="btn btn-danger">Confirm</button>
          </div>
        </div>
      </div>
    `;

    const backdrop = this.querySelector('#confirmBackdrop');
    this.querySelector('#confirmCancelBtn').addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });
    this.querySelector('#confirmOkBtn').addEventListener('click', async () => {
      if (this.onConfirm) await this.onConfirm();
      this.close();
    });
  }

  open(title, message, onConfirm) {
    this.querySelector('#confirmTitle').textContent = title;
    this.querySelector('#confirmMessage').textContent = message;
    this.onConfirm = onConfirm;
    this.querySelector('#confirmBackdrop').classList.remove('hidden');
  }

  close() {
    this.querySelector('#confirmBackdrop').classList.add('hidden');
    this.onConfirm = null;
  }
}

customElements.define('time-edit-modal', TimeEditModal);
customElements.define('time-confirm-modal', TimeConfirmModal);
