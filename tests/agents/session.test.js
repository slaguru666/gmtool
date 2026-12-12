import { describe, it, expect } from 'vitest';
import { createSession } from '../../src/agents/session.js';
import { createRng } from '../../src/agents/rng.js';
import { SCENARIOS } from '../../src/scenarios/index.js';
import afterimage from '../../src/scenarios/afterimage.js';

const kinds = (msgs, kind) => msgs.filter((m) => m.kind === kind);

describe('agent session', () => {
  it('seeded rng is deterministic', () => {
    const a = createRng(42), b = createRng(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(createRng('x')()).toBeLessThan(1);
  });

  it('replays identically from the same seed', () => {
    const one = createSession({ scenario: afterimage, seed: 7 }).run();
    const two = createSession({ scenario: afterimage, seed: 7 }).run();
    expect(two).toEqual(one);
    const other = createSession({ scenario: afterimage, seed: 8 }).run();
    expect(other).not.toEqual(one);
  });

  it('the GM walks every timeline beat in order, then ends', () => {
    const s = createSession({ scenario: afterimage, seed: 3 });
    const msgs = s.run();
    const beats = kinds(msgs, 'beat').map((m) => m.beatId);
    expect(beats).toEqual(['a1-open', 'a1-parlor', 'a2-market', 'a2-doorcam', 'a3-pier', 'epilogue']);
    expect(s.done).toBe(true);
    expect(kinds(msgs, 'end')).toHaveLength(1);
  });

  it('both agents write and draw to the screen', () => {
    const msgs = createSession({ scenario: afterimage, seed: 5, players: 2 }).run();
    for (const who of ['gm', 'p1', 'p2']) {
      expect(msgs.some((m) => m.from === who && m.kind === 'say')).toBe(true);
      expect(msgs.some((m) => m.from === who && m.kind === 'draw')).toBe(true);
    }
  });

  it('every roll answers a GM request and gets a verdict', () => {
    const msgs = createSession({ scenario: afterimage, seed: 11, players: 3 }).run();
    const requests = kinds(msgs, 'roll-request');
    const rolls = kinds(msgs, 'roll');
    expect(requests.length).toBeGreaterThan(0);
    expect(rolls).toHaveLength(requests.length);
    for (const r of rolls) {
      const req = msgs[r.requestSeq];
      expect(req.kind).toBe('roll-request');
      expect(req.to).toBe(r.from);
      expect(r.seq).toBeGreaterThan(req.seq);
    }
    expect(kinds(msgs, 'verdict')).toHaveLength(rolls.length);
  });

  it('never reveals the same clue twice, and every clue reaches its finder as a note', () => {
    const s = createSession({ scenario: afterimage, seed: 9, players: 4 });
    const msgs = s.run();
    const ids = kinds(msgs, 'clue').map((m) => m.clueId);
    expect(new Set(ids).size).toBe(ids.length);
    const notes = kinds(msgs, 'note');
    expect(notes).toHaveLength(ids.length);
  });

  it('the safety net reveals essential clues on a failed roll when they have a fallback', () => {
    const fallback = [...Array(40).keys()].flatMap((seed) =>
      kinds(createSession({ scenario: afterimage, seed }).run(), 'clue').filter((m) => m.via === 'fallback'));
    expect(fallback.length).toBeGreaterThan(0);
    for (const m of fallback) expect(afterimage.clues.find((c) => c.id === m.clueId).fallback).toBeTruthy();
  });

  it.each(Object.keys(SCENARIOS))('plays %s to the end with its own rule-pack', (id) => {
    const s = createSession({ scenario: SCENARIOS[id], seed: 1, players: 3 });
    s.run();
    expect(s.done).toBe(true);
    const end = s.table.messages.find((m) => m.kind === 'end');
    expect(end.analysis.total).toBe((SCENARIOS[id].clues || []).length);
  });

  it('generates NPCs with the NPC tool when a scenario has no cast', () => {
    const bare = { ...afterimage, meta: { ...afterimage.meta, id: 'bare' }, cast: [] };
    const msgs = createSession({ scenario: bare, seed: 2 }).run();
    const npcs = kinds(msgs, 'npc');
    expect(npcs.length).toBe(bare.timeline.length);
    expect(npcs.every((m) => m.generated && m.npc.name && m.npc.look)).toBe(true);
  });
});
