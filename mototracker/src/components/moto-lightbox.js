import { icon } from '../icons.js';

class MotoLightbox extends HTMLElement {
  connectedCallback() {
    this.innerHTML = `
      <div id="lightboxBackdrop" class="modal-backdrop hidden" role="dialog" aria-modal="true" aria-label="Cluster photo preview">
        <div class="lightbox-inner">
          <button id="btnCloseLightbox" type="button" class="btn btn-ghost lightbox-close" aria-label="Close preview">
            ${icon('x', 18)}
          </button>
          <img id="lightboxImg" src="" alt="Full cluster photo" class="lightbox-img" />
        </div>
      </div>
    `;

    const backdrop = this.querySelector('#lightboxBackdrop');
    this.querySelector('#btnCloseLightbox').addEventListener('click', () => this.close());
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) this.close();
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !backdrop.classList.contains('hidden')) this.close();
    });
  }

  open(src) {
    if (!src) return;
    this.querySelector('#lightboxImg').src = src;
    this.querySelector('#lightboxBackdrop').classList.remove('hidden');
  }

  close() {
    this.querySelector('#lightboxBackdrop').classList.add('hidden');
  }
}

customElements.define('moto-lightbox', MotoLightbox);
