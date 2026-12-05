// The signature of a saved «Разобрать скамейку» walk (review 0153 S2): the same keys naming other pieces or heroes change it.
import { describe, expect, it } from 'vitest';
import { makeCtx, type Ctx, type FocusLevel } from '@/game/context';
import { EMPTY_GEAR, type GearStore, type Piece, type Worn } from '@/features/gear/model/gear';
import { benchPlan } from '@/features/batch/bench';
import { walkOf, type Where } from '@/features/batch/walk';
import { entriesSig, keepSaved, walkSig } from '@/screens/focus/benchSig';
import { char, idx, mk } from '../gear/statSets';

function world(roster: string[], pools: Record<string, Piece[]>, levels: Record<string, FocusLevel>) {
  const base = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(roster.map((n) => char(n).id)));
  const ctx: Ctx = { ...base, focus: new Map(Object.entries(levels).map(([n, l]) => [char(n).id, l])) };
  const st: GearStore = { ...EMPTY_GEAR, pieces: {}, pools: {}, worn: {} };
  for (const [name, list] of Object.entries(pools)) {
    const id = char(name).id;
    for (const p of list) st.pieces[p.id] = p;
    st.pools[id] = list.map((p) => p.id);
    (st.worn as Record<string, Worn>)[id] = Object.fromEntries(list.map((p) => [p.slot, p.id]));
  }
  return { ctx, st };
}
const good = (id: string) => mk(id, 'helmet', 'Attack', { CHC: 2, CHD: 2, SPD: 2, 'ATK%': 2 }, 4);
const sigsOf = (w: ReturnType<typeof world>) => {
  const bp = benchPlan(w.ctx, w.st);
  const walk = walkOf(bp.plan, (n): Exclude<Where, { n: number }> | null => {
    const b = bp.from.get(n);
    return b ? { off: b.piece, c: idx.CHAR[b.c], was: b.worn ? 'on' : 'stash' } : null;
  });
  return { entries: entriesSig(bp.from), walk: walkSig(walk.steps, bp.from) };
};

describe('bench walk signature', () => {
  const lv = { Rin: 'bench', Ame: 'situ' } as const;
  it('the same store — the same signature; entries list piece ids in entry order', () => {
    const a = sigsOf(world(['Rin', 'Ame'], { Rin: [good('x')] }, lv));
    expect(sigsOf(world(['Rin', 'Ame'], { Rin: [good('x')] }, lv))).toEqual(a);
    expect(Object.values(a.entries)).toEqual(['x']);
    expect(JSON.stringify(a.walk)).toContain(char('Ame').id);
    expect(JSON.stringify(a.walk)).toContain('x');
  });
  it('another piece under the same entry number — both parts change', () => {
    const a = sigsOf(world(['Rin', 'Ame'], { Rin: [good('x')] }, lv));
    const b = sigsOf(world(['Rin', 'Ame'], { Rin: [good('y')] }, lv));
    expect(b.entries).not.toEqual(a.entries);
    expect(b.walk).not.toEqual(a.walk);
  });
  it('another receiver — only the walk changes', () => {
    const a = sigsOf(world(['Rin', 'Ame'], { Rin: [good('x')] }, lv));
    const b = sigsOf(world(['Rin', 'Fran'], { Rin: [good('x')] }, { Rin: 'bench', Fran: 'situ' }));
    expect(b.entries).toEqual(a.entries);
    expect(b.walk).not.toEqual(a.walk);
  });
});

describe('keepSaved: per step', () => {
  const was = { entries: { '1': 'p', '2': 'q' }, walk: { 'eq:1': 'A', 'eq:2': 'B', dz: 'C' } };
  it('a changed or vanished step drops only its tick; the rest stay', () => {
    const now = { entries: was.entries, walk: { 'eq:1': 'A', 'eq:2': 'B2' } };
    expect(keepSaved(was, now, [], ['eq:1', 'eq:2', 'dz'])).toEqual({ skip: [], done: ['eq:1'], lost: 2 });
  });
  it('a skip stays while its entry maps to the same piece (line ids start with the entry number)', () => {
    const now = { entries: { '1': 'p', '2': 'other' }, walk: was.walk };
    expect(keepSaved(was, now, ['1>hero', '2n>hero', '2~1>hero'], ['dz'])).toEqual({ skip: ['1>hero'], done: ['dz'], lost: 2 });
  });
  it('nothing changed — nothing lost', () => {
    expect(keepSaved(was, was, ['1>h'], ['eq:1']).lost).toBe(0);
  });
});
