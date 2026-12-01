// Optional LLM "polish" for a table-rolled NPC. The offline table result is the
// backbone: the model only rewrites its prose so the traits fit the GM's seed
// and the scenario. The name is kept (the cast list and the table stay in sync)
// and any field the model omits or mangles falls back to the table value.
export const POLISH_FIELDS = ['look', 'manner', 'wants', 'secret', 'voice'];
const MAX_FIELD = 160;

const SYSTEM = [
  'You sharpen NPC notes for a tabletop RPG game master to read at a glance mid-scene.',
  'Rewrite the five traits so they fit the seed and setting and hang together as one person.',
  'Keep each trait concrete and playable, one line, at most 18 words. Keep the secret a real secret.',
  'Do not rename the NPC or add new fields.',
  `Reply with only a JSON object with exactly these string keys: ${POLISH_FIELDS.join(', ')}.`,
].join(' ');

export function buildPolishMessages(npc, context = {}) {
  const lines = [
    context.title ? `Scenario: ${context.title}` : null,
    `Genre: ${npc.genre}`,
    context.system ? `Game system: ${context.system}` : null,
    `Name: ${npc.name}`,
    `Seed from the GM: ${npc.seed || '(none)'}`,
    'Table-rolled traits:',
    ...POLISH_FIELDS.map((f) => `- ${f}: ${npc[f]}`),
  ].filter(Boolean);
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: lines.join('\n') },
  ];
}

// Lenient parse: tolerates code fences / chatter around the JSON object.
export function applyPolish(npc, text) {
  const raw = String(text ?? '');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  let data = null;
  if (start !== -1 && end > start) {
    try { data = JSON.parse(raw.slice(start, end + 1)); } catch { data = null; }
  }
  if (!data || typeof data !== 'object') throw new Error('the model reply was not usable');

  const out = { ...npc };
  let changed = 0;
  for (const f of POLISH_FIELDS) {
    const v = typeof data[f] === 'string' ? data[f].replace(/\s+/g, ' ').trim() : '';
    if (v && v.length <= MAX_FIELD) { out[f] = v; changed++; }
  }
  if (!changed) throw new Error('the model reply was not usable');
  out.polished = true;
  return out;
}

export async function polishNpc(client, npc, context) {
  return applyPolish(npc, await client.chat(buildPolishMessages(npc, context)));
}
