// «Почему в разбор» (HISTORY.md 0340, owner 2027-01-02): a piece sent to the dismantle carries the reason nobody takes it
// when it was taken off a hero or has a Breakthrough in it; a plain piece of the batch does not.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '@/game/context';
import type { GearStore, Piece, Worn } from '@/features/gear/model/gear';
import { inputOfPiece, planBatch, type Entry } from '@/features/batch/plan';
import { walkOf } from '@/features/batch/walk';
import { char, idx, mk } from '../gear/statSets';

function world(roster: string[], pools: Record<string, Piece[]>, focus?: Record<string, 'core' | 'situ' | 'bench'>) {
  const base = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(roster.map((n) => char(n).id)));
  const ctx = focus ? { ...base, focus: new Map(Object.entries(focus).map(([n, l]) => [char(n).id, l] as const)) } : base;
  const st: GearStore = { v: 3, seq: 0, pieces: {}, pools: {}, worn: {} };
  for (const [name, list] of Object.entries(pools)) {
    const id = char(name).id;
    for (const p of list) st.pieces[p.id] = p;
    st.pools[id] = list.map((p) => p.id);
    st.worn![id] = Object.fromEntries(list.map((p) => [p.slot, p.id])) as Worn;
  }
  st.seq = Object.keys(st.pieces).length;
  return { ctx, st };
}
const W = (id: string, key: string, main: string, lit: Record<string, number>, bt: 0 | 1 | 4 | null = 0) =>
  mk(id, 'weapon', null, lit, bt as 0 | 4 | null, { itemKey: key, main, ...(bt === 1 ? { bt: 1 as const } : {}) });
const E = (p: Piece): Entry => ({ input: inputOfPiece(p) });

// Aer's own weapon (key 4) goes on her and takes off her stopgap (key 19, not her item): nobody else in the roster wants it
describe('the reason for a dismantle', () => {
  const aer = () => world(['Aer'], { Aer: [W('aSw', '19', 'DEF%', { DEF: 4, RES: 1, EFF: 1, HP: 1 }, 1)] });
  const best = () => E(W('new', '4', 'ATK%', { CHC: 3, CHD: 3, SPD: 2, 'DMG UP%': 2 }));

  it('a piece taken off a hero and dismantled carries a reason, the piece put on none', () => {
    const { ctx, st } = aer();
    const plan = planBatch(ctx, st, [best()]);
    const [put, off] = plan.lines;
    expect(put.fate.kind).toBe('wear');
    expect(put.nope).toBeUndefined();
    expect(off.off?.piece.id).toBe('aSw');
    expect(off.fate.kind).toBe('junk');
    expect(off.nope).toBeDefined();
    expect(off.nope!.holds).toEqual([]);
    expect(off.nope!.bt).toEqual([]);                       // nobody holds a copy of the item: nothing to break through
  });

  it('a piece of the batch goes without a reason, unless a Breakthrough is in it', () => {
    const { ctx, st } = aer();
    const stray = (id: string, bt: 0 | 1 | null) => E(W(id, '19', 'DEF%', { DEF: 1, RES: 1, EFF: 1, HP: 1 }, bt));
    const lines = planBatch(ctx, st, [stray('t0', 0), stray('t1', 1), stray('tq', null)]).lines.filter((l) => !l.off);
    const by = Object.fromEntries(lines.map((l) => [l.input.bt ?? 'q', l]));
    expect(lines.map((l) => l.fate.kind)).toEqual(['junk', 'junk', 'junk']);
    expect(by['0'].nope).toBeUndefined();
    expect(by.q.nope).toBeUndefined();
    expect(by['1'].nope).toBeDefined();
  });

  it('the holders of the same kind are named with why none is a target: a bench hero\'s copy', () => {
    const { ctx, st } = world(['Aer', 'Caren'], {
      Aer: [W('aSw', '14', 'DEF%', { DEF: 4, RES: 1, EFF: 1, HP: 1 }, 1)],
      Caren: [W('cSl', '14', 'DEF%', { RES: 1, EFF: 1, HP: 1, 'HP%': 1 })],
    }, { Aer: 'core', Caren: 'bench' });
    const plan = planBatch(ctx, st, [best()]);
    const off = plan.lines.find((l) => l.off?.piece.id === 'aSw')!;
    expect(off.fate.kind).toBe('junk');
    expect(off.nope!.bt.map((h) => [h.c.name, h.why])).toEqual([['Caren', 'bench']]);
  });

  it('a hero the piece passes for but who wears as good is named, and a copy at T4 is no target', () => {
    const { ctx, st } = world(['Aer'], { Aer: [W('top', '4', 'ATK%', { CHC: 3, CHD: 3, SPD: 2, 'DMG UP%': 2 }, 4)] });
    const copy = E(W('copy', '4', 'ATK%', { CHC: 2, CHD: 2, SPD: 2, 'DMG UP%': 1 }, 1));
    const [line] = planBatch(ctx, st, [copy]).lines;
    expect(line.fate.kind).toBe('junk');
    expect(line.nope!.holds.map((c) => c.name)).toEqual(['Aer']);
    expect(line.nope!.bt.map((h) => [h.c.name, h.why])).toEqual([['Aer', 't4']]);
  });

  it('the walk says it in the equip step of the piece taken off, and in the dismantle step only for the rest', () => {
    const { ctx, st } = aer();
    const plan = planBatch(ctx, st, [best()]);
    const walk = walkOf(plan);
    const eq = walk.steps.find((s) => s.stage === 1)!;
    expect(eq.stage === 1 && eq.off).toMatchObject({ kind: 'junk', nope: { holds: [], bt: [] } });
    const dz = walk.steps.find((s) => s.stage === 4)!;
    expect(dz.stage === 4 && dz.nopes).toEqual([null]);      // told in the equip step already
  });
});
