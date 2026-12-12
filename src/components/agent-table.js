import { shapesFrom, renderBoardSvg } from '../agents/board.js';
import { escapeHtml } from '../core/escape-html.js';

// <agent-table> — the screen the GM and Player agents draw and write to.
// Left: the board (SVG, rebuilt from the session's draw ops). Right: the
// written log, colour-coded by speaker. Point it at a session's table.
export class AgentTable extends HTMLElement {
  constructor() {
    super();
    this._table = null;
    this._unsub = null;
    this.colors = { gm: '#ffd479' };
    this.names = { gm: 'GM' };
  }

  set table(t) {
    this._unsub?.();
    this._table = t;
    this._unsub = t ? t.subscribe(() => this.render()) : null;
    this.render();
  }
  get table() { return this._table; }

  connectedCallback() { this.render(); }
  disconnectedCallback() { this._unsub?.(); }

  render() {
    const msgs = this._table?.messages || [];
    const log = msgs
      .filter((m) => m.kind === 'say' || m.kind === 'note' || m.kind === 'clue')
      .map((m) => {
        const color = escapeHtml(this.colors[m.from] || '#cfe0f0');
        const cls = m.kind === 'say' ? '' : ` ${m.kind}`;
        const text = m.kind === 'clue' ? `Clue revealed (${m.clueId}, via ${m.via})` : m.kind === 'note' ? `Note: ${m.text}` : m.text;
        return `<li class="line${cls}" data-from="${escapeHtml(m.from)}" data-kind="${m.kind}"><b style="color:${color}">${escapeHtml(this.names[m.from] || m.from.toUpperCase())}</b> ${escapeHtml(text)}</li>`;
      }).join('');
    this.innerHTML = `
      <div class="agent-table">
        <div class="agent-board-wrap" data-role="board">${renderBoardSvg(shapesFrom(msgs))}</div>
        <ol class="agent-log" data-role="log">${log}</ol>
      </div>`;
    const ol = this.querySelector('[data-role=log]');
    ol.scrollTop = ol.scrollHeight;
  }
}
customElements.define('agent-table', AgentTable);
