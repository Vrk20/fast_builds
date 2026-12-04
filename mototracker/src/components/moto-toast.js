class MotoToast extends HTMLElement {
  connectedCallback() {
    this.className = 'toast-container';
  }

  show(msg, type = 'info', onUndo = null) {
    const el = document.createElement('div');
    el.className = `toast-item ${type}`;

    const span = document.createElement('span');
    span.textContent = msg;
    el.appendChild(span);

    if (onUndo) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'Undo';
      btn.className = 'btn btn-primary';
      btn.style.padding = '4px 8px';
      btn.style.fontSize = '11px';
      btn.addEventListener('click', () => {
        onUndo();
        el.remove();
      });
      el.appendChild(btn);
    }

    this.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 260);
    }, onUndo ? 5000 : 3000);
  }
}

customElements.define('moto-toast', MotoToast);
