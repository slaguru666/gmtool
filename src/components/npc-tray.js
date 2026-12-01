import { generateNpc } from '../npc/generator.js';
import { getGenrePack, listGenrePacks } from '../npc/packs/index.js';
import { polishNpc } from '../npc/polish.js';
import { createOllamaClient, OLLAMA_DEFAULTS } from '../llm/ollama.js';
import { createStore } from '../core/store.js';
import { escapeHtml } from '../core/escape-html.js';

export class NpcTray extends HTMLElement {
  constructor() {
    super();
    this.rng = Math.random;
    this.genreId = 'noir';
    this.last = null;
    this.context = null;                // { title, system } — set by the shell
    this._seedValue = '';
    this._llm = { baseUrl: OLLAMA_DEFAULTS.baseUrl, model: OLLAMA_DEFAULTS.model };
    this._status = '';
    this._busy = false;
    this._showConfig = false;
    this.store = null;
    this.client = null;                 // injectable in tests; else built from settings
    this.fetchImpl = undefined;
    this.navigatorRef = undefined;
  }

  connectedCallback() {
    if (typeof localStorage !== 'undefined' && localStorage) {
      try { this.store = createStore('npc'); } catch { this.store = null; }
    }
    const saved = this.store?.get('llm', null);
    if (saved && typeof saved === 'object') this._llm = { ...this._llm, ...saved };
    this.render();
  }

  llm() {
    return this.client || createOllamaClient({
      ...this._llm,
      fetchImpl: this.fetchImpl,
      navigatorRef: this.navigatorRef,
    });
  }

  generate() {
    const input = this.querySelector('[data-role=seed]');
    this._seedValue = input ? input.value : '';
    const pack = getGenrePack(this.genreId);
    this.last = generateNpc(pack, this._seedValue, this.rng);
    this._status = '';
    this.render();
  }

  // Optional online pass. On any failure the table-rolled NPC stays as it was.
  async polish() {
    const npc = this.last;
    if (!npc || this._busy) return;
    this._busy = true;
    this._status = 'Polishing…';
    this.render();
    try {
      const polished = await polishNpc(this.llm(), npc, this.context || {});
      if (this.last === npc) { this.last = polished; this._status = ''; }
    } catch (e) {
      if (this.last === npc) this._status = `${e.message || 'Polish failed'} — kept the table version`;
    } finally {
      this._busy = false;
      this.render();
    }
  }

  onSaveLlm() {
    const baseUrl = this.querySelector('[data-role=llm-url]').value.trim();
    const model = this.querySelector('[data-role=llm-model]').value.trim();
    this._llm = { baseUrl: baseUrl || OLLAMA_DEFAULTS.baseUrl, model: model || OLLAMA_DEFAULTS.model };
    this.store?.set('llm', this._llm);
    this._showConfig = false;
    this._status = '';
    this.render();
  }

  render() {
    const pills = listGenrePacks().map((p) =>
      `<button class="pill ${p.id === this.genreId ? 'on' : ''}" data-genre="${p.id}">${escapeHtml(p.label)}</button>`).join('');
    const n = this.last;
    const llm = this.llm();
    const canPolish = llm.ready() && !this._busy;
    const status = this._status || (!llm.online() ? 'Offline — tables only' : '');
    const card = n ? `
      <div class="npc-card" data-role="card">
        <div class="npc-name" data-role="npc-name">${escapeHtml(n.name)}${n.polished ? ' <span class="npc-polished" data-role="polished">✨ polished</span>' : ''}</div>
        <div class="npc-seed">${escapeHtml(n.seed)}</div>
        <dl>
          <dt>Look</dt><dd>${escapeHtml(n.look)}</dd>
          <dt>Manner</dt><dd>${escapeHtml(n.manner)}</dd>
          <dt>Wants</dt><dd>${escapeHtml(n.wants)}</dd>
          <dt>Secret</dt><dd class="secret">${escapeHtml(n.secret)}</dd>
          <dt>Voice</dt><dd>${escapeHtml(n.voice)}</dd>
        </dl>
        <div class="npc-actions">
          <button class="npc-btn" data-role="reroll">↻ Reroll</button>
          <button class="npc-btn polish" data-role="polish" ${canPolish ? '' : 'disabled'}>✨ Polish</button>
          <button class="npc-btn keep" data-role="keep">＋ Keep in cast</button>
        </div>
      </div>` : '';
    const config = this._showConfig ? `
      <div class="npc-config" data-role="llm-config">
        <input class="npc-llm-input" data-role="llm-url" placeholder="Ollama URL — default ${escapeHtml(OLLAMA_DEFAULTS.baseUrl)}" value="${escapeHtml(this._llm.baseUrl)}" />
        <input class="npc-llm-input" data-role="llm-model" placeholder="model — default ${escapeHtml(OLLAMA_DEFAULTS.model)}" value="${escapeHtml(this._llm.model)}" />
        <button class="npc-llm-save" data-role="save-llm">Save</button>
      </div>` : '';

    this.innerHTML = `
      <div class="npc-tray">
        <div class="pills">${pills}</div>
        <input class="seed" data-role="seed" placeholder="a little info — e.g. nervous dock foreman" value="${escapeHtml(this._seedValue)}" />
        <div class="npc-gen-row">
          <button class="generate" data-role="generate">✦ Generate NPC</button>
          <button class="art-gen-cog" data-role="llm-settings" aria-label="Polish (Ollama) settings">⚙</button>
        </div>
        ${config}
        <div class="npc-status" data-role="npc-status">${escapeHtml(status)}</div>
        ${card}
      </div>`;

    this.querySelectorAll('[data-genre]').forEach((b) =>
      b.addEventListener('click', () => { this.genreId = b.dataset.genre; this.render(); }));
    const seed = this.querySelector('[data-role=seed]');
    seed.addEventListener('input', () => { this._seedValue = seed.value; });
    this.querySelector('[data-role=generate]').addEventListener('click', () => this.generate());
    this.querySelector('[data-role=llm-settings]').addEventListener('click', () => {
      this._showConfig = !this._showConfig; this.render();
    });
    this.querySelector('[data-role=save-llm]')?.addEventListener('click', () => this.onSaveLlm());
    this.querySelector('[data-role=reroll]')?.addEventListener('click', () => this.generate());
    this.querySelector('[data-role=polish]')?.addEventListener('click', () => this.polish());
    this.querySelector('[data-role=keep]')?.addEventListener('click', () => {
      if (this.last) this.dispatchEvent(new CustomEvent('keep-npc', { detail: this.last, bubbles: true }));
    });
  }
}
customElements.define('npc-tray', NpcTray);
