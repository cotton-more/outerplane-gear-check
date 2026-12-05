// «Разобрать скамейку» (HISTORY.md 0150 stage D, owner Q8 (b)): a one-off batch of the bench heroes' pieces — worn and spare
// (parked ones stay: a parked piece is never dismantled, MODEL.md §5). Each piece comes off its bench hero and is planned as
// a new one with the level rules (features/gear/verdict, ctx.focus): worn by a core or situational hero who gains (a core
// hero's gain counts double), set aside for the core, fed, or dismantled. No new rules: the usual plan (MODEL.md §8) over a
// store where the bench pools are empty. The bench heroes stay in the roster with whatever the plan leaves them (nothing).
// A Legendary is never dismantled here (owner 2026-12-04, review 0152 Q1 (б)): a bench Legendary nobody takes stays with
// her hero (not planned at all); a Legendary a receiver takes off, that would be junk, reads «в инвентарь» like an Epic.
import type { Ctx } from '@/game/context';
import { activePieces, type GearStore, type Piece } from '@/features/gear/model/gear';
import { removeFrom } from '@/features/gear/pool';
import { SLOTS } from '@/game/data';
import type { SlotId } from '@/game/data/types';
import type { Touched } from './check';
import { dropBack, inputOfPiece, planBatch, type Entry, type Op, type Plan } from './plan';

// a bench piece of the plan: whose it was and whether she wore it (the walk takes it off her)
export interface BenchFrom { c: string; piece: Piece; worn: boolean }
export interface BenchPlan { plan: Plan; from: ReadonlyMap<number, BenchFrom> }

// the bench heroes with their pieces, in the levels' order (ctx.focus keeps the roster's); none — levels off or no bench.
// A record held by two bench heroes is listed once (the first); one a non-bench hero also holds is not a bench piece.
// only — just these bench heroes' pieces (the advice's «её вещи нужнее X»)
export function benchPieces(ctx: Ctx, st: GearStore, only?: ReadonlySet<string>): BenchFrom[] {
  if (!ctx.focus) return [];
  const held = new Set<string>();
  for (const [id, level] of ctx.focus) if (level !== 'bench') for (const pid of st.pools[id] ?? []) held.add(pid);
  const seen = new Set<string>();
  const out: BenchFrom[] = [];
  for (const [id, level] of ctx.focus) {
    if (level !== 'bench' || (only && !only.has(id))) continue;
    for (const piece of activePieces(st, id)) {
      if (held.has(piece.id) || seen.has(piece.id)) continue;
      seen.add(piece.id);
      out.push({ c: id, piece, worn: st.worn?.[id]?.[piece.slot] === piece.id });
    }
  }
  return out;
}

// The plan: the pieces leave the bench pools first (ops of their own, so «Вернуть» brings them back), then the batch plan
// over the rest. Entry n = the n-th bench piece planned. Each is a recorded, distinct piece (twin: never a look-alike of
// another hero's set-aside record). Rounds: a bench Legendary that would be junk stays in her pool — plan again without it
export function benchPlan(ctx: Ctx, st: GearStore, skip: ReadonlySet<string> = new Set(), only?: ReadonlySet<string>): BenchPlan {
  const all = benchPieces(ctx, st, only);
  const stay = new Set<string>();
  for (let round = 0; ; round++) {
    const pieces = all.filter((b) => !stay.has(b.piece.id));
    let base = st;
    const off: Op[] = [];
    for (const b of pieces) {
      off.push({ c: b.c, drop: b.piece, back: dropBack(base, b.c, b.piece) });
      base = removeFrom(base, b.c, b.piece.id);
    }
    const entries: Entry[] = pieces.map((b, i) => ({ n: i + 1, input: inputOfPiece(b.piece), twin: true }));
    const plan = planBatch(ctx, base, entries, skip);
    const more = round < all.length
      ? plan.lines.filter((l) => !l.off && l.fate.kind === 'junk' && pieces[l.n - 1]?.piece.grade === 'unique').map((l) => pieces[l.n - 1].piece.id)
      : [];
    if (more.length) { for (const id of more) stay.add(id); continue; }
    // no bench line here: the plan clears the bench, it gives nothing back to a bench hero (her own piece included); a taken-off
    // Legendary that would be junk goes to the inventory
    const lines = plan.lines.map((l): typeof l => {
      if (l.fate.kind !== 'junk') return l;
      if (l.off && l.off.piece.grade === 'unique') return { ...l, fate: { kind: 'inventory' } };
      return l.fate.bench ? { ...l, fate: { kind: 'junk' } } : l;
    });
    const counts = { ...plan.counts, junk: lines.filter((l) => l.fate.kind === 'junk').length };
    return { plan: { ...plan, st: withOpen(plan, pieces), lines, counts, ops: [...off, ...plan.ops] }, from: new Map(pieces.map((b, i) => [i + 1, b])) };
  }
}

// A bench piece with a Transistone lock (`open`, HISTORY.md 0295) keeps it on the record the plan makes for her (review
// 0152 N5): the plan enters it as a new piece (inputOfPiece has no lock), so its new record — the one made from the same
// substats, slot and item — gets it back. «Вернуть» removes that record anyway
function withOpen(plan: Plan, pieces: readonly BenchFrom[]): GearStore {
  const locked = pieces.filter((b) => b.piece.open);
  if (!locked.length) return plan.st;
  const same = (a: Piece, z: Piece) => a.slot === z.slot && a.grade === z.grade && a.setId === z.setId && a.itemKey === z.itemKey && a.main === z.main
    && JSON.stringify(a.lit) === JSON.stringify(z.lit);
  const used = new Set<string>();
  let pieces2 = plan.st.pieces;
  for (const b of locked) {
    const op = plan.ops.find((o) => 'r' in o && !used.has(o.r.piece.id) && plan.st.pieces[o.r.piece.id] && same(o.r.piece, b.piece));
    if (!op || !('r' in op)) continue;
    used.add(op.r.piece.id);
    pieces2 = { ...pieces2, [op.r.piece.id]: { ...pieces2[op.r.piece.id], open: b.piece.open } };
  }
  return pieces2 === plan.st.pieces ? plan.st : { ...plan.st, pieces: pieces2 };
}

// The advice «Её вещи нужнее X» (features/focus/advice `wants`, HISTORY.md 0150 stage E): a core hero the data don't back —
// her pieces planned as if she were on the bench; the receiver who gains most from one of them (the real gain, not ×2).
// null — nobody would wear any of them, or levels off
export function wantsOf(ctx: Ctx, st: GearStore, id: string): { id: string; gain: number } | null {
  if (!ctx.focus) return null;
  const focus = new Map(ctx.focus);
  focus.set(id, 'bench');
  const { plan } = benchPlan({ ...ctx, focus }, st, new Set(), new Set([id]));
  let best: { id: string; gain: number } | null = null;
  for (const l of plan.lines) {
    const f = l.fate;
    if (l.off || f.kind !== 'wear' || f.dV < 0.05) continue;
    if (!best || f.dV > best.gain) best = { id: f.c.id, gain: f.dV };
  }
  return best;
}

// The bench heroes the plan takes a worn piece from, with those slots in the game's order. The walk takes these off her
// («сними с X»), so her record must match the game — «Проверь в игре» lists them too (owner, review 0153 Q3). Set-aside
// pieces are not listed: the game shows no set-aside per hero.
export function benchTouchedOf(ctx: Ctx, from: ReadonlyMap<number, BenchFrom>): Touched[] {
  const out = new Map<string, Set<SlotId>>();
  for (const b of from.values()) {
    if (!b.worn || !ctx.idx.CHAR[b.c]) continue;
    const s = out.get(b.c) ?? new Set<SlotId>();
    s.add(b.piece.slot);
    out.set(b.c, s);
  }
  return [...out].map(([id, slots]) => ({ c: ctx.idx.CHAR[id], slots: SLOTS.map((x) => x.id).filter((x) => slots.has(x)) }));
}
