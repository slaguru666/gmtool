import { createTable } from './table.js';
import { createRng } from './rng.js';
import { createGmAgent } from './gm-agent.js';
import { createPlayerAgent } from './player-agent.js';

export const DEFAULT_PLAYERS = ['Ash', 'Bex', 'Cole', 'Dov', 'Eli', 'Fen'];

// One test session: a GM agent and N player agents taking turns at one table.
// A round is the GM's turn followed by each player's. Time is simulated
// (minutesPerRound), so the same seed always produces the same session.
export function createSession({ scenario, seed = 1, players = 2, minutesPerRound = 12, style } = {}) {
  if (!scenario) throw new Error('createSession needs a scenario');
  const rng = createRng(seed);
  const table = createTable();
  const names = Array.isArray(players) ? players : DEFAULT_PLAYERS.slice(0, players);
  const party = names.map((name, i) => createPlayerAgent({ id: `p${i + 1}`, name, rng, index: i, style }));
  const gm = createGmAgent({ scenario, rng, players: party });

  const session = {
    scenario, seed, table, gm, players: party,
    get done() { return gm.done; },
    get round() { return table.round; },
    now: () => table.minute * 60000,
    step() {
      if (gm.done) return false;
      table.round += 1;
      gm.turn(table);
      for (const p of party) p.turn(table);
      table.minute += minutesPerRound;
      return !gm.done;
    },
    run(maxRounds = 200) {
      while (!gm.done && table.round < maxRounds) session.step();
      return table.messages;
    },
  };
  return session;
}
