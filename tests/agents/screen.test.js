import { describe, it, expect, beforeEach } from 'vitest';
import '../../src/components/agent-table.js';
import '../../src/components/gm-shell.js';
import { createSession } from '../../src/agents/session.js';
import { bindShell } from '../../src/agents/shell-bridge.js';
import { shapesFrom, renderBoardSvg } from '../../src/agents/board.js';
import afterimage from '../../src/scenarios/afterimage.js';

describe('board', () => {
  it('folds draw ops and resets on clear', () => {
    const msgs = [
      { kind: 'draw', from: 'gm', op: { op: 'rect', x: 0, y: 0, w: 10, h: 10, label: 'Old' } },
      { kind: 'draw', from: 'gm', op: { op: 'clear' } },
      { kind: 'draw', from: 'p1', op: { op: 'circle', x: 5, y: 5, r: 3, label: '<Ash>' } },
    ];
    const shapes = shapesFrom(msgs);
    expect(shapes).toHaveLength(1);
    const svg = renderBoardSvg(shapes);
    expect(svg).toContain('data-by="p1"');
    expect(svg).toContain('&lt;Ash&gt;');
    expect(svg).not.toContain('Old');
  });
});

describe('<agent-table>', () => {
  beforeEach(() => { document.body.innerHTML = ''; localStorage.clear(); });

  it('shows what both agents draw and write, live as turns happen', () => {
    const s = createSession({ scenario: afterimage, seed: 4 });
    const el = document.createElement('agent-table');
    document.body.appendChild(el);
    el.table = s.table;
    s.step();
    expect(el.querySelector('[data-role=log]').textContent).toContain('The pier');
    expect(el.querySelectorAll('[data-role=board] [data-by=gm]').length).toBeGreaterThan(0);
    expect(el.querySelectorAll('[data-role=board] [data-by=p1]').length).toBe(1);
    expect(el.querySelector('.line[data-from=p1]')).not.toBe(null);
  });
});

describe('shell bridge', () => {
  beforeEach(() => { document.body.innerHTML = ''; localStorage.clear(); });

  it('drives the real <gm-shell> tools from a session', () => {
    const shell = document.createElement('gm-shell');
    document.body.appendChild(shell);
    shell.loadScenario(afterimage);
    const s = createSession({ scenario: afterimage, seed: 7, minutesPerRound: 15 });
    const unbind = bindShell(s, shell);
    s.run();
    unbind();
    clearInterval(shell._tick);

    expect(Object.keys(shell.stamps)).toEqual(afterimage.timeline.map((b) => b.id));
    const firstBeat = s.table.messages.find((m) => m.kind === 'beat' && m.beatId === 'a2-market');
    expect(shell.stamps['a2-market']).toBe(firstBeat.minute);
    const clueIds = s.table.messages.filter((m) => m.kind === 'clue').map((m) => m.clueId);
    expect([...shell.revealedClues].sort()).toEqual([...clueIds].sort());
    expect(shell.parkingLot.map((n) => n.text)).toEqual(s.table.messages.filter((m) => m.kind === 'note').map((m) => m.text));
  });
});
