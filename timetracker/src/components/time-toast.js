class TimeToast extends HTMLElement {
  connectedCallback() {
    this.className = 'toast-container';
  }

  show(message, type = 'success') {
    const el = document.createElement('div');
    el.className = `toast-item ${type}`;
    el.textContent = message;
    this.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 260);
    }, 2600);
  }
}

customElements.define('time-toast', TimeToast);
