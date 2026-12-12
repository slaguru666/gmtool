// The shared table: an append-only message log that both agents read and write.
// Every message is plain data, so a session can be replayed, asserted on in
// tests, rendered to a screen, or mirrored into the real <gm-shell>.
//
// Message shape: { seq, round, minute, from, kind, ...payload }
//   kind 'say'          — text written to the screen        { text }
//   kind 'draw'         — a drawing op for the board          { op }  (see board.js)
//   kind 'beat'         — GM reached a timeline beat          { beatId, label }
//   kind 'npc'          — GM put an NPC in the scene          { npc, generated }
//   kind 'action'       — a player declares what they do      { action, text }
//   kind 'roll-request' — GM asks a player to roll            { to, dice, params, reason, clueId }
//   kind 'roll'         — a player's dice result              { requestSeq, results, total }
//   kind 'verdict'      — GM's reading of a roll              { to, success, summary }
//   kind 'clue'         — a clue is revealed                  { clueId, label, to, via }
//   kind 'note'         — a player jots a note (parking lot)  { text }
//   kind 'end'          — session over                        { analysis }
export function createTable() {
  const messages = [];
  const listeners = new Set();
  let round = 0;
  let minute = 0;
  return {
    messages,
    get round() { return round; },
    set round(v) { round = v; },
    get minute() { return minute; },
    set minute(v) { minute = v; },
    post(from, kind, payload = {}) {
      const msg = { seq: messages.length, round, minute, from, kind, ...payload };
      messages.push(msg);
      for (const fn of listeners) fn(msg);
      return msg;
    },
    since(seq) { return messages.filter((m) => m.seq > seq); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  };
}
