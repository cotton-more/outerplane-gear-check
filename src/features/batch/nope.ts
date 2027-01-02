// «Почему в разбор» (HISTORY.md 0340, owner 2027-01-02): a piece the plan sends to the dismantle that the player has reason
// to doubt — one the plan took off a hero, or one with a Breakthrough already in it — carries the reason nobody takes it.
// Information only: the plan has decided; this says what the verdict looked at. A piece of the batch with no Breakthrough
// and no hero behind it needs no reason (owner: seven of ten pieces go to the dismantle without a word).
//   holds — roster heroes the piece passes for, who already wear something not worse («Не лучше, чем у Astei и Nella»)
//   maybe — only heroes outside the roster would wear it («Спорно»)
//   bench — a bench hero would wear it: the line names her already («Разобрать · X (скамейка)»), so no wear clause
//   bt    — the heroes holding a piece of the same kind, and why none of them takes it as Breakthrough material;
//           empty — nobody holds one
// Computed on the plan's final store, like the feed re-look: the same verdict the player would get by entering the piece now.
import type { Char } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import type { ItemInput } from '@/game/item/item';
import { btHolders, formPiece, type BtHolder, type Pools, type Result } from '@/features/gear/verdict';

export interface NoTake { holds: Char[]; maybe: Char[]; bench: boolean; bt: BtHolder[] }

// the receivers a piece passes for but adds nothing to, the best first (by the points it would have been worth to them)
export function noTakeOf(ctx: Ctx, pools: Pools, r: Result, x: ItemInput, full: ReadonlySet<string>): NoTake {
  const holds = r.heroes.filter((h) => h.kind === 'none' && h.bar && !h.slotEmpty).sort((a, z) => z.pts - a.pts || (a.c.name < z.c.name ? -1 : 1)).map((h) => h.c);
  return { holds, maybe: r.maybe, bench: !!r.bench, bt: btHolders(ctx, pools, formPiece(x), full) };
}

// which lines get a reason: a dismantle of a piece taken off a hero, or with a Breakthrough in it (T1 and up)
export const needsNope = (off: boolean, x: Pick<ItemInput, 'bt'>): boolean => off || (x.bt ?? 0) >= 1;
