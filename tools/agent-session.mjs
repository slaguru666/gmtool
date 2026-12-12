#!/usr/bin/env node
// Run a GM-agent + Player-agent test session in the terminal.
//
//   npm run agents -- [--scenario afterimage] [--seed 7] [--players 2]
//                     [--rounds 200] [--svg board.svg] [--json transcript.json]
//
// Prints the written log turn by turn; --svg saves the final board drawing and
// --json saves every message (draws, rolls, verdicts, clues) for inspection.
import { writeFileSync } from 'node:fs';
import { SCENARIOS } from '../src/scenarios/index.js';
import { createSession } from '../src/agents/session.js';
import { shapesFrom, renderBoardSvg } from '../src/agents/board.js';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1]?.startsWith('--') ? true : all[i + 1] ?? true]);
  return acc;
}, []));

const scenario = SCENARIOS[args.scenario || 'afterimage'];
if (!scenario) {
  console.error(`Unknown scenario "${args.scenario}". Try: ${Object.keys(SCENARIOS).join(', ')}`);
  process.exit(1);
}

const session = createSession({ scenario, seed: Number(args.seed ?? 7), players: Number(args.players ?? 2) });
const tty = process.stdout.isTTY;
const paint = (hex, s) => {
  if (!tty) return s;
  const [r, g, b] = hex.match(/\w\w/g).map((h) => parseInt(h, 16));
  return `\x1b[38;2;${r};${g};${b}m${s}\x1b[0m`;
};
const colors = { gm: '#ffd479', ...Object.fromEntries(session.players.map((p) => [p.id, p.color])) };
const names = { gm: 'GM', ...Object.fromEntries(session.players.map((p) => [p.id, p.name])) };

console.log(`${scenario.meta.title} · ${scenario.meta.system} · seed ${session.seed} · ${session.players.length} players\n`);
let round = 0;
session.table.subscribe((m) => {
  if (m.round !== round) { round = m.round; console.log(paint('#6b7a8d', `— round ${round} · ${m.minute} min —`)); }
  if (m.kind === 'say') console.log(`${paint(colors[m.from], names[m.from].padEnd(5))} ${m.text}`);
  else if (m.kind === 'draw') console.log(paint('#6b7a8d', `      ✎ ${names[m.from]} draws ${m.op.op}${m.op.label ? ` "${m.op.label}"` : m.op.text ? ` "${m.op.text}"` : ''}`));
});

session.run(Number(args.rounds ?? 200));
const end = session.table.messages.find((m) => m.kind === 'end');
console.log(`\n${end ? 'Finished' : 'Stopped'} after ${session.round} rounds, ${session.table.messages.length} messages.`);

if (args.svg) { writeFileSync(args.svg, renderBoardSvg(shapesFrom(session.table.messages))); console.log(`Board → ${args.svg}`); }
if (args.json) { writeFileSync(args.json, JSON.stringify(session.table.messages, null, 2)); console.log(`Transcript → ${args.json}`); }
