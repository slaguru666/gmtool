// Demo page for the GM + Player agents (agents.html). The agents play a
// scenario on <agent-table>; the same session drives a live <gm-shell> beside
// it, so you can watch the real tools react to each turn.
import './components/agent-table.js';
import './components/gm-shell.js';
import { SCENARIOS } from './scenarios/index.js';
import { createSession } from './agents/session.js';
import { bindShell } from './agents/shell-bridge.js';

const $ = (role) => document.querySelector(`[data-role=${role}]`);
const screen = document.querySelector('agent-table');
const shell = document.querySelector('gm-shell');
let session = null;
let unbind = null;
let timer = null;

$('scenario').innerHTML = Object.values(SCENARIOS)
  .map((s) => `<option value="${s.meta.id}">${s.meta.title}</option>`).join('');

function reset() {
  stop();
  unbind?.();
  const scenario = SCENARIOS[$('scenario').value];
  localStorage.removeItem(`gmd.${scenario.meta.id}.stamps`);
  ['clock', 'revealedClues', 'cast', 'parkingLot', 'break'].forEach((k) => localStorage.removeItem(`gmd.${scenario.meta.id}.${k}`));
  session = createSession({ scenario, seed: Number($('seed').value) || 1, players: Number($('players').value) || 2 });
  for (const p of session.players) { screen.colors[p.id] = p.color; screen.names[p.id] = p.name; }
  screen.table = session.table;
  shell.loadScenario(scenario);
  shell.showSession();
  unbind = bindShell(session, shell);
  status();
}

function step() {
  session.step();
  status();
  if (session.done) stop();
}

function status() {
  $('status').textContent = session.done ? `Done in ${session.round} rounds` : `Round ${session.round}`;
}

function stop() { clearInterval(timer); timer = null; $('play').textContent = 'Play'; }

$('step').addEventListener('click', step);
$('reset').addEventListener('click', reset);
['scenario', 'seed', 'players'].forEach((r) => $(r).addEventListener('change', reset));
$('play').addEventListener('click', () => {
  if (timer) return stop();
  if (session.done) reset();
  timer = setInterval(step, 900);
  $('play').textContent = 'Pause';
});

customElements.whenDefined('gm-shell').then(reset);
