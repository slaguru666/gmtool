import { escapeHtml } from '../core/escape-html.js';

// Drawing ops are data. Both agents emit them; the board folds them into the
// current set of shapes and renders that to SVG (works in the browser, in
// jsdom tests, and from the CLI, which can save a snapshot file).
//
//   { op: 'clear' }
//   { op: 'rect',   x, y, w, h, label?, color? }
//   { op: 'circle', x, y, r, label?, color? }
//   { op: 'line',   x1, y1, x2, y2, color?, dashed? }
//   { op: 'text',   x, y, text, color?, size? }
//   { op: 'pin',    x, y, label?, color? }
export const BOARD = { width: 800, height: 480 };

export function shapesFrom(messages) {
  let shapes = [];
  for (const m of messages) {
    if (m.kind !== 'draw') continue;
    if (m.op.op === 'clear') shapes = [];
    else shapes.push({ ...m.op, by: m.from });
  }
  return shapes;
}

export function renderBoardSvg(shapes, { width = BOARD.width, height = BOARD.height } = {}) {
  const body = shapes.map(shapeSvg).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" class="agent-board">`
    + `<rect x="0" y="0" width="${width}" height="${height}" fill="#0f1712"/>${body}</svg>`;
}

function shapeSvg(s) {
  const c = escapeHtml(s.color || '#cfe0f0');
  const by = escapeHtml(s.by || '');
  const label = (x, y, t, size = 13) => (t
    ? `<text x="${x}" y="${y}" fill="${c}" font-size="${size}" font-family="system-ui,sans-serif" text-anchor="middle">${escapeHtml(t)}</text>` : '');
  switch (s.op) {
    case 'rect':
      return `<g data-shape="rect" data-by="${by}"><rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" rx="10" fill="none" stroke="${c}" stroke-width="2"/>${label(s.x + s.w / 2, s.y + 22, s.label, 15)}</g>`;
    case 'circle':
      return `<g data-shape="circle" data-by="${by}"><circle cx="${s.x}" cy="${s.y}" r="${s.r ?? 14}" fill="${c}" fill-opacity="0.25" stroke="${c}" stroke-width="2"/>${label(s.x, s.y + (s.r ?? 14) + 15, s.label)}</g>`;
    case 'line':
      return `<g data-shape="line" data-by="${by}"><line x1="${s.x1}" y1="${s.y1}" x2="${s.x2}" y2="${s.y2}" stroke="${c}" stroke-width="2"${s.dashed ? ' stroke-dasharray="6 5"' : ''}/></g>`;
    case 'text':
      return `<g data-shape="text" data-by="${by}">${label(s.x, s.y, s.text, s.size ?? 13)}</g>`;
    case 'pin':
      return `<g data-shape="pin" data-by="${by}"><path d="M${s.x} ${s.y - 9} L${s.x + 7} ${s.y} L${s.x} ${s.y + 9} L${s.x - 7} ${s.y} Z" fill="${c}"/>${label(s.x, s.y + 22, s.label, 11)}</g>`;
    default:
      return '';
  }
}
