// Mirrors a session into a live <gm-shell> so the agents exercise the real app:
// beats stamp the Director Rail, clues tick the clue-net, generated NPCs are
// kept in the cast, and player notes land in the parking lot. The shell's clock
// is driven by the session's simulated time.
export function bindShell(session, shell) {
  shell.now = session.now;
  if (shell.scenario?.meta.id !== session.scenario.meta.id) shell.loadScenario(session.scenario);
  shell.startSession();
  const fire = (type, detail) => shell.dispatchEvent(new CustomEvent(type, { detail, bubbles: true }));
  return session.table.subscribe((m) => {
    if (m.kind === 'beat') fire('reached');
    else if (m.kind === 'clue' && !shell.revealedClues.includes(m.clueId)) fire('toggle-clue', { id: m.clueId });
    else if (m.kind === 'npc' && m.generated) fire('keep-npc', m.npc);
    else if (m.kind === 'note') fire('add-note', { text: m.text });
    else if (m.kind === 'roll-request') fire('open-tool', { tool: 'dice' });
    if (m.kind === 'beat' || m.kind === 'end') shell.refresh();
  });
}
