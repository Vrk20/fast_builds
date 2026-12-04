import { icon } from '../icons.js';
import { formatDuration } from '../utils.js';
import { store } from '../store.js';

class TimeEntries extends HTMLElement {
  connectedCallback() {
    this.renderShell();
    this.unsub = store.subscribe(() => this.renderList());
    this.renderList();
  }

  disconnectedCallback() {
    if (this.unsub) this.unsub();
  }

  renderShell() {
    this.innerHTML = `
      <div class="card">
        <div class="card-head">
          <h2 class="card-title">
            <span style="color:var(--indigo);display:inline-flex;">${icon('calendarDays', 17)}</span>
            <span>Logged Entries</span>
            <span id="entriesCountBadge" style="font-size:12px;font-weight:600;padding:2px 8px;border-radius:999px;background:var(--surface-muted);color:#475569;" class="tabular">0</span>
          </h2>
          <div style="display:flex;flex-wrap:wrap;gap:6px;">
            <button id="exportCsvBtn" type="button" class="btn btn-sm btn-soft">${icon('download', 14)}<span>CSV</span></button>
            <button id="exportJsonBtn" type="button" class="btn btn-sm btn-soft">${icon('fileJson', 14)}<span>Backup</span></button>
            <label for="importJsonInput" class="btn btn-sm btn-soft" style="cursor:pointer;">
              ${icon('upload', 14)}<span>Restore</span>
              <input id="importJsonInput" type="file" accept=".json,application/json" class="hidden" />
            </label>
            <button id="clearMonthBtn" type="button" class="btn btn-sm btn-danger-soft">Clear Month</button>
          </div>
        </div>

        <div id="entriesList" class="entries-list"></div>

        <div id="emptyState" class="empty-state hidden">
          <div class="empty-icon">${icon('clipboardList', 20)}</div>
          <div style="font-size:14px;font-weight:600;color:#334155;">No work hours logged for this month yet</div>
          <p style="margin:4px 0 0;font-size:12px;color:var(--text-muted);">Weekends &amp; marked holidays are already auto-filled. Log a workday or preview sample data.</p>
          <button id="loadDemoBtn" type="button" class="btn btn-sm" style="margin-top:12px;background:var(--indigo-soft);color:var(--indigo-text);">Load Sample Month Data</button>
        </div>
      </div>
    `;

    this.querySelector('#exportCsvBtn').addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('time:export-csv', { bubbles: true }));
    });
    this.querySelector('#exportJsonBtn').addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('time:export-json', { bubbles: true }));
    });
    this.querySelector('#importJsonInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) {
        this.dispatchEvent(new CustomEvent('time:import-json', { bubbles: true, detail: { file } }));
      }
    });
    this.querySelector('#clearMonthBtn').addEventListener('click', () => {
      this.dispatchEvent(new CustomEvent('time:clear-month', { bubbles: true }));
    });
    this.querySelector('#loadDemoBtn').addEventListener('click', async () => {
      await store.loadDemoMonth();
      this.dispatchEvent(new CustomEvent('time:toast', {
        bubbles: true,
        detail: { message: 'Loaded sample workdays for this month.', type: 'success' }
      }));
    });

    this.querySelector('#entriesList').addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      if (action === 'edit') {
        this.dispatchEvent(new CustomEvent('time:edit-entry', { bubbles: true, detail: { id } }));
      } else if (action === 'delete') {
        this.dispatchEvent(new CustomEvent('time:delete-entry', { bubbles: true, detail: { id } }));
      }
    });
  }

  renderList() {
    const s = store.getMonthSummary();
    this.querySelector('#entriesCountBadge').textContent = String(s.monthEntries.length);

    const listEl = this.querySelector('#entriesList');
    const emptyEl = this.querySelector('#emptyState');
    listEl.innerHTML = '';

    if (s.monthEntries.length === 0) {
      emptyEl.classList.remove('hidden');
      return;
    }

    emptyEl.classList.add('hidden');
    s.monthEntries.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'entry-row';

      const dObj = new Date(`${entry.date}T00:00:00`);
      const formattedDate = dObj.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
      const dayTotal = s.loggedByDate[entry.date] || entry.minutes;
      const meetsStd = dayTotal >= s.dailyStdMins;

      const left = document.createElement('div');
      left.className = 'entry-left';

      const top = document.createElement('div');
      top.className = 'entry-top';

      const dateSpan = document.createElement('span');
      dateSpan.className = 'entry-date';
      dateSpan.textContent = formattedDate;

      const badge = document.createElement('span');
      badge.className = `dur-badge tabular ${meetsStd ? 'met' : ''}`;
      badge.textContent = formatDuration(entry.minutes);

      top.appendChild(dateSpan);
      top.appendChild(badge);
      left.appendChild(top);

      if (entry.note) {
        const p = document.createElement('p');
        p.className = 'entry-note';
        p.textContent = entry.note;
        left.appendChild(p);
      }

      const actions = document.createElement('div');
      actions.className = 'entry-actions';

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-icon';
      editBtn.dataset.action = 'edit';
      editBtn.dataset.id = entry.id;
      editBtn.setAttribute('aria-label', 'Edit entry');
      editBtn.innerHTML = icon('pencil', 16);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-icon btn-icon-danger';
      delBtn.dataset.action = 'delete';
      delBtn.dataset.id = entry.id;
      delBtn.setAttribute('aria-label', 'Delete entry');
      delBtn.innerHTML = icon('trash', 16);

      actions.appendChild(editBtn);
      actions.appendChild(delBtn);

      row.appendChild(left);
      row.appendChild(actions);
      listEl.appendChild(row);
    });
  }
}

customElements.define('time-entries', TimeEntries);
