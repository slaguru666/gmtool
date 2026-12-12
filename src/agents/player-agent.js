import { rollPool } from '../dice/roller.js';
import { BOARD } from './board.js';
import { diceLabel } from './checks.js';
import { pick } from './rng.js';

const COLORS = ['#7fc8ff', '#c79cff', '#ffb36b', '#8ff0d0', '#ff8fc4', '#d6f07f'];

const LINES = {
  investigate: ['searches the room for anything out of place.', 'goes through the paperwork, line by line.', 'checks the floor, the walls, the exits.'],
  talk: ['walks up to {npc} and asks what they saw.', 'leans on {npc} for answers.', 'buys {npc} a drink and listens.'],
  move: ['heads for the far exit.', 'slips round the back to get a better angle.', 'crosses the scene to cover the door.'],
};

// A Player agent. It reads the table since its last turn and answers the GM:
// it draws its own token when a scene opens, declares an action, rolls the
// dice when the GM asks, and writes down any clue it's handed.
export function createPlayerAgent({ id, name, rng, index = 0, skill = 55, san = 14, style = {} }) {
  const color = COLORS[index % COLORS.length];
  const weights = { investigate: 0.6, talk: 0.25, move: 0.15, ...style };
  let lastSeq = -1;
  let npc = null;
  const self = {
    id, name, color, skill, san,
    token: null,
    notes: [],
    turn(table) {
      const incoming = table.since(lastSeq);
      let newScene = false;
      for (const m of incoming) {
        if (m.kind === 'beat') { newScene = true; npc = null; }
        if (m.kind === 'npc') npc = m.npc;
        if (m.kind === 'end') { lastSeq = table.messages.length - 1; return; }
        if (m.kind === 'roll-request' && m.to === id) {
          const { results, total } = rollPool(m.dice, rng);
          table.post(id, 'roll', { requestSeq: m.seq, dice: m.dice, results, total });
          table.post(id, 'say', { text: `${name} rolls ${diceLabel(m.dice)}: ${results.map((r) => r.value).join(', ')}.` });
        }
        if (m.kind === 'clue' && m.to === id) {
          const text = `Clue ${m.clueId}: ${m.label}`;
          self.notes.push(text);
          table.post(id, 'note', { text });
        }
      }
      if (newScene) openScene(table);
      lastSeq = table.messages.length - 1;
    },
  };

  function openScene(table) {
    self.token = {
      x: Math.round(BOARD.width * (0.12 + index * 0.14 + rng() * 0.08)),
      y: Math.round(BOARD.height * (0.4 + rng() * 0.35)),
    };
    table.post(id, 'draw', { op: { op: 'circle', x: self.token.x, y: self.token.y, r: 14, label: name, color } });
    const action = choose();
    const line = pick(LINES[action], rng).replace('{npc}', npc?.name || 'whoever is around');
    const payload = { action, text: `${name} ${line}` };
    if (action === 'move') {
      payload.to = { x: Math.round(BOARD.width * (0.3 + rng() * 0.5)), y: Math.round(BOARD.height * (0.25 + rng() * 0.5)) };
    }
    table.post(id, 'action', payload);
    table.post(id, 'say', { text: payload.text });
  }

  function choose() {
    const opts = Object.entries(weights).filter(([k]) => k !== 'talk' || npc);
    const sum = opts.reduce((s, [, w]) => s + w, 0);
    let r = rng() * sum;
    for (const [k, w] of opts) { if ((r -= w) <= 0) return k; }
    return opts[0][0];
  }

  return self;
}
