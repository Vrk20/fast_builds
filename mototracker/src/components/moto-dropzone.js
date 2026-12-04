import { icon } from '../icons.js';
import { store } from '../store.js';

class MotoDropzone extends HTMLElement {
  connectedCallback() {
    this.statusText = 'Test data loaded (3 photos). Enter litres on a photo to test mileage.';
    this.render();
  }

  setStatus(text) {
    this.statusText = text;
    const el = this.querySelector('#ocrStatusText');
    if (el) el.textContent = text;
  }

  render() {
    this.innerHTML = `
      <div class="glass-card" style="height:100%;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div class="section-head">
            <div>
              <h2 class="section-title">Add Refuel Cluster Photo</h2>
              <p class="section-sub">Formula: <span class="mono" style="color:#cbd5e1;">(Latest ODO − Previous ODO) ÷ Previous Litres</span></p>
            </div>
            <label class="toggle-label">
              <input id="toggleAutoOcr" type="checkbox" ${store.settings.autoOcr ? 'checked' : ''} />
              <span>Auto-OCR</span>
            </label>
          </div>

          <div id="dropZone" class="dropzone-box" role="button" tabindex="0">
            <div class="dropzone-icon">${icon('imagePlus', 22, '#fbbf24')}</div>
            <div style="font-size:14px;font-weight:600;color:#e2e8f0;">Tap to select or drop your refuel photo</div>
            <div style="font-size:12px;color:#94a3b8;margin-top:4px;">Runs 100% offline on-device: reads EXIF date &amp; 7-segment ODO</div>
            <input id="dropPhotoInput" type="file" accept="image/*" multiple class="hidden" />
          </div>
        </div>

        <div class="status-bar">
          ${icon('sparkles', 16, '#fbbf24')}
          <span id="ocrStatusText"></span>
        </div>
      </div>
    `;

    this.querySelector('#ocrStatusText').textContent = this.statusText;
    const input = this.querySelector('#dropPhotoInput');
    const dz = this.querySelector('#dropZone');
    const autoToggle = this.querySelector('#toggleAutoOcr');

    const emitFiles = (fileList) => {
      const files = Array.from(fileList || []);
      if (files.length) {
        this.dispatchEvent(new CustomEvent('moto:files-selected', { bubbles: true, detail: { files } }));
      }
    };

    autoToggle.addEventListener('change', () => {
      store.updateSettings({ autoOcr: autoToggle.checked });
    });

    dz.addEventListener('click', () => input.click());
    dz.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        input.click();
      }
    });
    input.addEventListener('change', (e) => {
      emitFiles(e.target.files);
      e.target.value = '';
    });

    dz.addEventListener('dragover', (e) => {
      e.preventDefault();
      dz.classList.add('drop-active');
    });
    dz.addEventListener('dragleave', () => dz.classList.remove('drop-active'));
    dz.addEventListener('drop', (e) => {
      e.preventDefault();
      dz.classList.remove('drop-active');
      emitFiles(e.dataTransfer.files);
    });
  }
}

customElements.define('moto-dropzone', MotoDropzone);
