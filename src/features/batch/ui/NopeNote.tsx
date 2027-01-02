// «Почему в разбор» (HISTORY.md 0340, owner 2027-01-02): under a piece the plan sends to the dismantle — one taken off a hero
// or with a Breakthrough in it — why nobody takes it: the heroes it is not better for, and why it is no Breakthrough material.
// Two short lines, information only (the plan has decided). A piece with no reason (nope.ts) shows nothing.
import type { Char } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import { isArmor } from '@/game/data';
import type { ItemInput } from '@/game/item/item';
import { useT, type Texts } from '@/i18n';
import { nameOf } from '@/features/gear/ui/pieceText';
import { formPiece } from '@/features/gear/verdict';
import type { NoTake } from '@/features/batch/nope';

const SHOWN = 3;
// «Astei, Nella, Caren и ещё 2»: the first three, the rest counted
const namesOf = (t: Texts, xs: string[]): string[] => (xs.length > SHOWN ? [...xs.slice(0, SHOWN), t.batch.nopeMore(xs.length - SHOWN)] : xs);
const heroNames = (t: Texts, cs: readonly Char[]): string[] => namesOf(t, cs.map((c) => c.name));

// the lines of a reason, in the order the player's doubts come: the heroes first, then the Breakthrough
export function nopeLines(ctx: Ctx, t: Texts, n: NoTake, x: ItemInput): string[] {
  const b = t.batch, out: string[] = [];
  if (!n.bench) out.push(n.holds.length ? b.nopeHolds(heroNames(t, n.holds)) : n.maybe.length ? b.nopeMaybe(heroNames(t, n.maybe)) : b.nopeMisses);
  const p = formPiece(x), kind = nameOf(ctx, p);
  if (!kind) return out;
  const what = isArmor(x.slot) ? `${kind} · ${t.ui.slotNom[x.slot]}` : kind;
  // one entry per hero, the reason of her first piece of the kind
  const held = n.bt.filter((h, i, all) => all.findIndex((g) => g.c.id === h.c.id) === i);
  out.push(held.length ? b.nopeBtHeld(what, namesOf(t, held.map((h) => `${h.c.name} (${b.nopeBtWhy[h.why]})`))) : b.nopeBtNone(what));
  return out;
}

export function NopeNote({ ctx, nope, x }: { ctx: Ctx; nope: NoTake; x: ItemInput }) {
  const t = useT();
  return <span className="bnope">{nopeLines(ctx, t, nope, x).map((l) => <span key={l}>{l}</span>)}</span>;
}
