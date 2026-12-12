import { sortedTimeline } from '../core/timeline.js';
import { getRulePack } from '../dice/rulepacks/index.js';
import { analyzeClues } from '../clues/safety-net.js';
import { generateNpc } from '../npc/generator.js';
import { getGenrePack } from '../npc/packs/index.js';
import { BOARD } from './board.js';
import { checkFor, diceLabel, passed } from './checks.js';
import { pick } from './rng.js';

const GM_COLOR = '#ffd479';
const NPC_COLOR = '#ff9c9c';
const CLUE_COLOR = '#9cffc4';

// The Games Master agent. Each turn it reads what the players did since its
// last turn, resolves it with the repo's own tools (rule-packs for rolls, the
// clue safety-net for reveals, the NPC generator for walk-ons), and then either
// waits on the rolls it asked for or frames the next timeline beat: writing the
// narration to the screen and drawing the scene.
export function createGmAgent({ scenario, rng, genre = 'noir', players = [] }) {
  const beats = sortedTimeline(scenario.timeline || []);
  const clues = scenario.clues || [];
  const cast = (scenario.cast || []).filter((c) => c.kind !== 'pc');
  const pack = getRulePack(scenario.meta.system);
  const genrePack = getGenrePack(genre);
  const roster = new Map(players.map((p) => [p.id, p]));
  const pending = new Map();           // request seq -> request message
  const revealed = [];
  let beatIndex = -1;
  let castIndex = 0;
  let npc = null;
  let lastSeq = -1;
  let done = false;

  const say = (table, text) => table.post('gm', 'say', { text });
  const draw = (table, op) => table.post('gm', 'draw', { op });
  const playerName = (id) => roster.get(id)?.name || id;

  // Essential gaps first (safety-net order), skipping clues already being rolled for.
  function nextClue() {
    const asked = new Set([...pending.values()].map((r) => r.clueId));
    const open = (c) => !revealed.includes(c.id) && !asked.has(c.id);
    const { missingEssential } = analyzeClues(clues, revealed);
    return missingEssential.find(open) || clues.find(open) || null;
  }

  function reveal(table, clue, to, via) {
    if (revealed.includes(clue.id)) return;
    revealed.push(clue.id);
    table.post('gm', 'clue', { clueId: clue.id, label: clue.label, to, via });
    const tok = roster.get(to)?.token;
    if (tok) draw(table, { op: 'pin', x: tok.x + 26, y: tok.y - 22, label: clue.id, color: CLUE_COLOR });
  }

  function resolve(table, msg) {
    if (msg.kind === 'roll' && pending.has(msg.requestSeq)) {
      const req = pending.get(msg.requestSeq);
      pending.delete(msg.requestSeq);
      const verdict = pack ? pack.interpret(msg.results, req.params) : null;
      const ok = passed(verdict, msg.results);
      const summary = verdict && pack.summary ? pack.summary(verdict) : `${msg.total}`;
      table.post('gm', 'verdict', { to: msg.from, success: ok, summary });
      const clue = clues.find((c) => c.id === req.clueId);
      if (ok && clue) {
        say(table, `${summary}. ${playerName(msg.from)} finds it: ${clue.label}`);
        reveal(table, clue, msg.from, 'roll');
      } else if (clue?.essential && clue.fallback) {
        say(table, `${summary}. Missed, but it's essential, so the safety net catches it: ${clue.fallback}.`);
        reveal(table, clue, msg.from, 'fallback');
      } else {
        say(table, `${summary}. Nothing yet. The trail stays cold for now.`);
      }
      return;
    }
    if (msg.kind !== 'action') return;
    const who = playerName(msg.from);
    if (msg.action === 'investigate') {
      const clue = nextClue();
      if (!clue) { say(table, `${who} searches, but there's nothing left to find here.`); return; }
      const check = checkFor(scenario.meta.system, roster.get(msg.from));
      const req = table.post('gm', 'roll-request', {
        to: msg.from, dice: check.dice, params: check.params, clueId: clue.id,
        reason: `${who}, roll ${diceLabel(check.dice)} to search.`,
      });
      pending.set(req.seq, req);
      say(table, req.reason);
    } else if (msg.action === 'talk') {
      if (!npc) { say(table, `${who} calls out. Nobody answers.`); return; }
      const line = npc.secret && rng() < 0.5 ? npc.secret : npc.wants;
      say(table, line ? `${npc.name} to ${who}: ${line}` : `${npc.name} gives ${who} nothing but a look.`);
    } else if (msg.action === 'move') {
      const tok = roster.get(msg.from)?.token;
      if (tok && msg.to) draw(table, { op: 'line', x1: tok.x, y1: tok.y, x2: msg.to.x, y2: msg.to.y, color: GM_COLOR, dashed: true });
      say(table, `${who} moves. The scene shifts around them.`);
    }
  }

  function introduceNpc(table) {
    let generated = false;
    if (cast.length) {
      npc = cast[castIndex % cast.length];
      castIndex += 1;
    } else if (genrePack) {
      npc = generateNpc(genrePack, `beat-${beatIndex}`, rng);
      generated = true;
    } else {
      npc = null;
      return;
    }
    table.post('gm', 'npc', { npc, generated });
    const x = Math.round(BOARD.width * (0.6 + rng() * 0.3));
    const y = Math.round(BOARD.height * (0.35 + rng() * 0.4));
    draw(table, { op: 'circle', x, y, r: 16, label: npc.name, color: NPC_COLOR });
  }

  function frameBeat(table) {
    beatIndex += 1;
    if (beatIndex >= beats.length) { finish(table); return; }
    const beat = beats[beatIndex];
    const late = table.minute - beat.targetMin;
    table.post('gm', 'beat', { beatId: beat.id, label: beat.label, targetMin: beat.targetMin });
    draw(table, { op: 'clear' });
    draw(table, { op: 'rect', x: 24, y: 24, w: BOARD.width - 48, h: BOARD.height - 48, label: beat.label, color: GM_COLOR });
    if (beat.hardTrigger) draw(table, { op: 'text', x: BOARD.width - 90, y: 56, text: 'HARD TRIGGER', color: NPC_COLOR, size: 11 });
    say(table, `Scene ${beatIndex + 1}/${beats.length}: ${beat.label}.`);
    if (late > 10 && beat.cutHint) say(table, `(Running ${late} min late, so I'm cutting: ${beat.cutHint}.)`);
    if (beat.notes) say(table, `(${beat.notes})`);
    introduceNpc(table);
    if (npc) say(table, `${npc.name} is here${npc.note ? `: ${npc.note}` : npc.look ? `. ${npc.look}` : ''}.`);
    say(table, pick(['What do you do?', 'Your move.', 'Where do you start?'], rng));
  }

  function finish(table) {
    done = true;
    const analysis = analyzeClues(clues, revealed);
    draw(table, { op: 'clear' });
    draw(table, { op: 'text', x: BOARD.width / 2, y: BOARD.height / 2 - 10, text: 'END OF SESSION', color: GM_COLOR, size: 28 });
    draw(table, { op: 'text', x: BOARD.width / 2, y: BOARD.height / 2 + 24,
      text: `Clues ${analysis.revealedCount}/${analysis.total} · essential ${analysis.essentialRevealed}/${analysis.essentialTotal}`, color: CLUE_COLOR, size: 15 });
    say(table, analysis.solvable
      ? 'That\'s the session. Every essential clue landed, so the mystery is solvable.'
      : `That's the session. Still missing: ${analysis.missingEssential.map((c) => c.id).join(', ')}.`);
    table.post('gm', 'end', { analysis });
  }

  return {
    id: 'gm',
    get done() { return done; },
    get revealed() { return [...revealed]; },
    get beatIndex() { return beatIndex; },
    turn(table) {
      if (done) return;
      const incoming = table.since(lastSeq).filter((m) => m.from !== 'gm');
      if (beatIndex >= 0) for (const m of incoming) resolve(table, m);
      if (pending.size === 0) frameBeat(table);
      lastSeq = table.messages.length - 1;
    },
  };
}
