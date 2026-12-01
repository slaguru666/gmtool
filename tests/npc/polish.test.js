import { describe, it, expect } from 'vitest';
import { buildPolishMessages, applyPolish, polishNpc } from '../../src/npc/polish.js';

const npc = { genre: 'Noir', seed: 'nervous dock foreman', name: 'Otto Brandt', look: 'L', manner: 'M', wants: 'W', secret: 'S', voice: 'V' };

describe('npc polish', () => {
  it('builds a prompt carrying the seed, traits and scenario context', () => {
    const [sys, user] = buildPolishMessages(npc, { title: 'AFTERIMAGE', system: 'year-zero' });
    expect(sys.role).toBe('system');
    expect(sys.content).toMatch(/JSON/);
    expect(user.content).toContain('nervous dock foreman');
    expect(user.content).toContain('AFTERIMAGE');
    expect(user.content).toContain('- secret: S');
  });

  it('merges a fenced/chatty JSON reply, keeps the name, marks polished', () => {
    const out = applyPolish(npc, 'Sure!\n```json\n{"look":"Salt-stiff coat","manner":"Jumps at winches","wants":"W2","secret":"S2","voice":"V2","name":"Hacked"}\n```');
    expect(out).toMatchObject({ name: 'Otto Brandt', look: 'Salt-stiff coat', manner: 'Jumps at winches', polished: true });
    expect(npc.polished).toBeUndefined(); // input untouched
  });

  it('falls back per-field on missing, non-string or oversized values', () => {
    const out = applyPolish(npc, JSON.stringify({ look: 'New look', manner: 42, wants: 'x'.repeat(500) }));
    expect(out.look).toBe('New look');
    expect(out.manner).toBe('M');
    expect(out.wants).toBe('W');
    expect(out.secret).toBe('S');
  });

  it('throws when nothing usable comes back', () => {
    expect(() => applyPolish(npc, 'I cannot help with that')).toThrow(/not usable/);
    expect(() => applyPolish(npc, '{"other":"x"}')).toThrow(/not usable/);
    expect(() => applyPolish(npc, '{broken')).toThrow(/not usable/);
  });

  it('polishNpc sends the messages through the client', async () => {
    let seen = null;
    const client = { chat: async (m) => { seen = m; return '{"voice":"Gravel and apology"}'; } };
    const out = await polishNpc(client, npc, {});
    expect(seen).toHaveLength(2);
    expect(out.voice).toBe('Gravel and apology');
  });
});
