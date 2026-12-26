// «Против нынешней» under an equip step (owner 2026-12-26): what a piece put on changes against the one the game takes off.
// The rows are the model's own terms (points by the hero's chain, sets, crit curve) and add up to V's change.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '@/game/context';
import type { GearStore, Piece, Worn } from '@/features/gear/model/gear';
import { entriesOf, NEW_BATCH } from '@/features/batch/batch';
import { inputOfPiece, planBatch, type Plan } from '@/features/batch/plan';
import { hasWhy, takenOffAt, whyOf } from '@/features/batch/why';
import { char, idx, mk } from '../gear/statSets';

const caren = char('Caren');
const ctx = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set([caren.id]));
// Caren's chain: DEF › CHC › CHD › SPD › DMG UP% — SPD is only the fourth place
const gloves = mk('sG', 'gloves', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 });
const shoes = mk('sB', 'shoes', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 });

function planOf(old: Piece, ...news: Piece[]): Plan {
  const st: GearStore = { v: 3, seq: 3, pieces: {}, pools: {}, worn: {} };
  for (const p of [old, gloves, shoes]) st.pieces[p.id] = p;
  st.pools[caren.id] = [old, gloves, shoes].map((p) => p.id);
  st.worn![caren.id] = { [old.slot]: old.id, gloves: 'sG', shoes: 'sB' } as Worn;
  return planBatch(ctx, st, entriesOf({ ...NEW_BATCH, items: news.map((p) => ({ kind: 'piece' as const, input: inputOfPiece(p) })) }));
}

describe('why: the new piece against the one it replaces', () => {
  // the owner's case: the game's compare panel says «Speed −3», the model says better — the other stats count more
  const old = mk('old', 'helmet', 'Speed', { SPD: 3, 'DEF%': 1, RES: 1, HP: 1 });
  const nw = mk('n', 'helmet', 'Speed', { SPD: 2, CHC: 3, CHD: 2, 'DEF%': 2 }, 0);

  it('names the substats that moved, the biggest gain first, the loss last — and the rows add up to the total', () => {
    const plan = planOf(old, nw);
    const w = whyOf(ctx, plan, caren, 'helmet')!;
    expect(w.rows.map((r) => [r.key, r.was, r.now])).toEqual([['CHC', 0, 3], ['CHD', 0, 2], ['DEF%', 1, 2], ['SPD', 3, 2]]);
    expect(w.rows[w.rows.length - 1].pts).toBeLessThan(0);
    expect(w.rows.reduce((n, r) => n + r.pts, 0) + w.set).toBeCloseTo(w.total, 9);
    // the plan's own gain for the line is the same number (one slot swapped, nothing else changed)
    const fate = plan.lines.find((l) => !l.off)!.fate;
    expect(fate.kind).toBe('wear');
    expect(w.total).toBeCloseTo((fate as Extract<typeof fate, { kind: 'wear' }>).dV, 9);
    expect(hasWhy(w)).toBe(true);
  });

  it('RES and HP of the old piece carry no points for Caren: no row for them', () => {
    const keys = whyOf(ctx, planOf(old, nw), caren, 'helmet')!.rows.map((r) => r.key);
    expect(keys).not.toContain('RES');
    expect(keys).not.toContain('HP');
  });

  it('the piece the game takes off is the one the hero wore; an empty or untouched slot has nothing to compare', () => {
    const plan = planOf(old, nw);
    expect(takenOffAt(plan, caren, 'helmet')?.id).toBe('old');
    expect(takenOffAt(plan, caren, 'weapon')).toBeNull();
    expect(whyOf(ctx, plan, caren, 'weapon')).toBeNull();
    expect(whyOf(ctx, plan, caren, 'shoes')).toBeNull();
    expect(hasWhy(null)).toBe(false);
  });
});
