// «Проверь в игре» (owner 2026-11-28): the heroes a batch plan touches and the slots its decisions read — what the app
// has worn there decides them, so the player checks those slots in the game before the walk. Advice only: nothing waits
// for it. A slot counts when the plan puts a piece on it (wear), feeds the piece there (a Breakthrough target: worn, or
// a piece of the batch the hero gets or keeps), or keeps a piece for it (keep, reserve — a reserve exists only while the
// hero holds no strong piece of that set and slot). A look-alike («same») is about a set-aside record, not a worn slot.
import { SLOTS } from '@/game/data';
import type { Char, SlotId } from '@/game/data/types';
import type { Plan } from './plan';

export interface Touched { c: Char; slots: SlotId[] }

// in the order the plan names the heroes; each hero's slots in the game's order
export function touchedOf(plan: Pick<Plan, 'lines'>): Touched[] {
  const out = new Map<string, { c: Char; slots: Set<SlotId> }>();
  const add = (c: Char, slot: SlotId) => {
    const x = out.get(c.id) ?? { c, slots: new Set<SlotId>() };
    x.slots.add(slot);
    out.set(c.id, x);
  };
  const entry = (n: number) => plan.lines.find((l) => l.n === n && !l.off);
  for (const l of plan.lines) {
    const f = l.fate;
    if (f.kind === 'wear' || f.kind === 'keep' || f.kind === 'reserve') add(f.c, l.input.slot);
    else if (f.kind === 'feed') {
      if ('c' in f.to) { add(f.to.c, f.to.piece.slot); continue; }
      const t = entry(f.to.entry), g = t?.fate;
      if (t && g && (g.kind === 'wear' || g.kind === 'keep' || g.kind === 'reserve')) add(g.c, t.input.slot);
    }
  }
  return [...out.values()].map(({ c, slots }) => ({ c, slots: SLOTS.map((s) => s.id).filter((s) => slots.has(s)) }));
}
