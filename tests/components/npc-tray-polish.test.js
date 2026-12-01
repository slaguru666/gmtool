import { describe, it, expect, beforeEach } from 'vitest';
import '../../src/components/npc-tray.js';

const seq = (values) => { let i = 0; return () => values[i++ % values.length]; };
const client = (chat, onLine = true) => ({ configured: true, online: () => onLine, ready: () => onLine, chat });

describe('<npc-tray> polish', () => {
  let el;
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
    el = document.createElement('npc-tray');
    el.rng = seq([0.0]);
    document.body.appendChild(el);
  });
  const gen = () => el.querySelector('[data-role=generate]').click();

  it('polishes the card in place and keeps the name', async () => {
    let sent = null;
    el.client = client(async (m) => { sent = m; return '{"look":"Polished look"}'; });
    el.context = { title: 'AFTERIMAGE', system: 'year-zero' };
    gen();
    const name = el.last.name;
    await el.polish();
    expect(sent[1].content).toContain('AFTERIMAGE');
    expect(el.last.look).toBe('Polished look');
    expect(el.last.name).toBe(name);
    expect(el.querySelector('[data-role=polished]')).not.toBe(null);
  });

  it('keeps the table version and says why when the model fails', async () => {
    el.client = client(async () => { throw new Error('could not reach Ollama'); });
    gen();
    const before = el.last;
    await el.polish();
    expect(el.last).toBe(before);
    expect(el.querySelector('[data-role=npc-status]').textContent).toMatch(/could not reach Ollama — kept the table version/);
  });

  it('disables Polish offline but Generate still works', () => {
    el.client = client(async () => '{}', false);
    gen();
    expect(el.querySelector('[data-role=card]')).not.toBe(null);
    expect(el.querySelector('[data-role=polish]').disabled).toBe(true);
    expect(el.querySelector('[data-role=npc-status]').textContent).toMatch(/Offline/);
  });

  it('does not overwrite a reroll that happened while polishing', async () => {
    let release;
    el.client = client(() => new Promise((r) => { release = r; }));
    gen();
    const p = el.polish();
    el.last = { ...el.last, name: 'Someone Else' };
    release('{"look":"stale"}');
    await p;
    expect(el.last.name).toBe('Someone Else');
    expect(el.last.look).not.toBe('stale');
  });

  it('persists the Ollama URL and model from the settings panel', () => {
    el.querySelector('[data-role=llm-settings]').click();
    el.querySelector('[data-role=llm-url]').value = 'http://box:11434/';
    el.querySelector('[data-role=llm-model]').value = 'other:latest';
    el.querySelector('[data-role=save-llm]').click();
    expect(JSON.parse(localStorage.getItem('gmd.npc.llm'))).toEqual({ baseUrl: 'http://box:11434/', model: 'other:latest' });
    const again = document.createElement('npc-tray');
    document.body.appendChild(again);
    expect(again._llm.model).toBe('other:latest');
  });
});
