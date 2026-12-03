// «Разобрать скамейку» (HISTORY.md 0150 stage D, owner Q8 (b)): a one-off batch of the bench heroes' pieces — worn and spare
// (parked ones stay: a parked piece is never dismantled, MODEL.md §5). Each piece comes off its bench hero and is planned as
// a new one with the level rules (features/gear/verdict, ctx.focus): worn by a core or situational hero who gains (a core
// hero's gain counts double), set aside for the core, fed, or dismantled. No new rules: the usual plan (MODEL.md §8) over a
// store where the bench pools are empty. The bench heroes stay in the roster with whatever the plan leaves them (nothing).
import type { Ctx } from '@/game/context';
import { activePieces, type GearStore, type Piece } from '@/features/gear/model/gear';
import { removeFrom } from '@/features/gear/pool';
import { dropBack, inputOfPiece, planBatch, type Entry, type Op, type Plan } from './plan';

// a bench piece of the plan: whose it was and whether she wore it (the walk takes it off her)
export interface BenchFrom { c: string; piece: Piece; worn: boolean }
export interface BenchPlan { plan: Plan; from: ReadonlyMap<number, BenchFrom> }

// the bench heroes with their pieces, in the levels' order (ctx.focus keeps the roster's); none — levels off or no bench
export function benchPieces(ctx: Ctx, st: GearStore): BenchFrom[] {
  if (!ctx.focus) return [];
  const out: BenchFrom[] = [];
  for (const [id, level] of ctx.focus) {
    if (level !== 'bench') continue;
    for (const piece of activePieces(st, id)) out.push({ c: id, piece, worn: st.worn?.[id]?.[piece.slot] === piece.id });
  }
  return out;
}

// The plan: the pieces leave the bench pools first (ops of their own, so «Вернуть» brings them back), then the batch plan
// over the rest. Entry n = the n-th bench piece
export function benchPlan(ctx: Ctx, st: GearStore, skip: ReadonlySet<string> = new Set()): BenchPlan {
  const pieces = benchPieces(ctx, st);
  let base = st;
  const off: Op[] = [];
  for (const b of pieces) {
    off.push({ c: b.c, drop: b.piece, back: dropBack(base, b.c, b.piece) });
    base = removeFrom(base, b.c, b.piece.id);
  }
  const entries: Entry[] = pieces.map((b, i) => ({ n: i + 1, input: inputOfPiece(b.piece) }));
  const plan = planBatch(ctx, base, entries, skip);
  // no bench line here: the plan clears the bench, it gives nothing back to a bench hero (her own piece included)
  const lines = plan.lines.map((l) => (l.fate.kind === 'junk' && l.fate.bench ? { ...l, fate: { kind: 'junk' as const } } : l));
  return { plan: { ...plan, lines, ops: [...off, ...plan.ops] }, from: new Map(pieces.map((b, i) => [i + 1, b])) };
}
