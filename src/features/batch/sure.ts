// «Точно в разбор» on the form during a batch (owner 2026-11-30, MODEL.md §8 item 13): a piece no batch can save is said
// at once (the stamp on the form, the marked row in the list); it still enters the batch (owner 2026-12-26). Only where the rules leave it nothing else to become: a weapon or
// accessory that is never set aside, never fed and never a Breakthrough target — an Epic one (no Epic is recommended),
// or a Legendary whose item no roster hero's build lists (no `rec`, no reserve, no target of its item). A batch only makes
// heroes' gear better, so a piece nobody would wear now is worn by nobody after it. Armor junk is not sure: a keeper of
// its set, slot and grade later in the same batch makes it feed.
import { isArmor } from '@/game/data';
import type { Ctx } from '@/game/context';
import type { ItemInput } from '@/game/item/item';
import { rosterChars, verdictOf, type Pools } from '@/features/gear/verdict';

export function sureJunk(ctx: Ctx, pools: Pools, input: ItemInput): boolean {
  if (isArmor(input.slot)) return false;
  if (input.grade !== 'rare' && listedInRoster(ctx, input)) return false;
  // as the plan judges a piece: no promises, no «Это другой»; a look-alike of a set-aside record is the plan's «same» line
  const r = verdictOf(ctx, pools, input);
  // «Спорно» is junk in a batch (§8 item 9); one a bench hero would wear is not sure — the plan's «Отдать» may give it to her
  return !!r && !r.same && !r.bench && (r.kind === 'junk' || r.kind === 'maybe');
}

const listedInRoster = (ctx: Ctx, x: ItemInput): boolean =>
  !!x.itemKey && rosterChars(ctx).some((c) => c.builds.some((b) => (x.slot === 'weapon' ? b.weapons : b.amulets).some((g) => g.key === x.itemKey)));
