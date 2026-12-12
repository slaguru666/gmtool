// How each rule-pack wants to be rolled for a generic "can you find it?" check,
// and how to read its verdict as pass / fail. Keeps the agents system-agnostic:
// they ask here instead of hardcoding any one game.
const CHECKS = {
  'year-zero':    { dice: [{ sides: 10, count: 2 }], params: () => ({}) },
  'coc-d100':     { dice: [{ sides: 100, count: 1 }], params: (p) => ({ target: p.skill }) },
  'brp-d100':     { dice: [{ sides: 100, count: 1 }], params: (p) => ({ target: p.skill }) },
  'vanity-d6':    { dice: [{ sides: 6, count: 3 }], params: () => ({ difficulty: 1 }) },
  'panic-glory':  { dice: [{ sides: 6, count: 1 }], params: (p) => ({ san: p.san }) },
  'dee-sanction': { dice: [{ sides: 8, count: 1 }], params: () => ({}) },
};
const FALLBACK = { dice: [{ sides: 20, count: 1 }], params: () => ({}) };

export function checkFor(systemId, player = {}) {
  const c = CHECKS[systemId] || FALLBACK;
  return { dice: c.dice, params: c.params({ skill: 55, san: 14, ...player }) };
}

export function diceLabel(dice) {
  return dice.map((d) => `${d.count ?? 1}d${d.sides}`).join(' + ');
}

// Normalise the different verdict shapes the packs return into one boolean.
export function passed(verdict, results = []) {
  if (!verdict) return (results[0]?.value ?? 0) >= 11;          // plain d20, no pack
  if (typeof verdict.success === 'boolean') return verdict.success;
  if (typeof verdict.isSuccess === 'boolean') return verdict.isSuccess;
  if (typeof verdict.successes === 'number') return verdict.successes > 0;
  if (typeof verdict.gloryPoint === 'boolean') return verdict.total <= 13; // keeps your nerve
  return false;
}
