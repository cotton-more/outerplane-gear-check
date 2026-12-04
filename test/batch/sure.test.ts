// «Точно в разбор» on the form during a batch (owner 2026-11-30, MODEL.md §8 item 13, features/batch/sure): only pieces no
// batch can save — a weapon or accessory nobody takes now that is Epic, or Legendary with an item no roster build lists.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '@/game/context';
import type { GearStore, Piece, Worn } from '@/features/gear/model/gear';
import { inputOfPiece, planBatch, type Entry } from '@/features/batch/plan';
import { sureJunk } from '@/features/batch/sure';
import { poolView } from '@/features/gear/pool';
import { verdictOf } from '@/features/gear/verdict';
import { char, gen, idx, mk, prof, randArmor, randGear, randPool } from '../gear/statSets';

function world(roster: string[], pools: Record<string, Piece[]> = {}, worn?: Record<string, string[]>) {
  const ctx = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(roster.map((n) => char(n).id)));
  const st: GearStore = { v: 3, seq: 0, pieces: {}, pools: {}, worn: {} };
  for (const [name, list] of Object.entries(pools)) {
    const id = char(name).id;
    for (const p of list) st.pieces[p.id] = p;
    st.pools[id] = list.map((p) => p.id);
    const on = worn?.[name] ?? list.map((p) => p.id);
    const w: Worn = {};
    for (const p of list) if (on.includes(p.id) && !w[p.slot]) w[p.slot] = p.id;
    st.worn![id] = w;
  }
  st.seq = Object.keys(st.pieces).length;
  return { ctx, st };
}
const E = (p: Piece): Entry => ({ input: inputOfPiece(p), twin: false });
const sureOn = (w: ReturnType<typeof world>, p: Piece) => { const v = poolView(w.ctx, w.st); return sureJunk(w.ctx, (id) => v.hero(id), inputOfPiece(p)); };
// an Epic weapon with a main Caren's builds don't take (her weapons are DEF%): no filler for her empty slot
const epicSword = (id: string, main = 'ATK%') => mk(id, 'weapon', null, { RES: 1, EFF: 1, HP: 1 }, 0, { grade: 'rare', main });

describe('sure junk', () => {
  it('an Epic weapon nobody takes is sure; the same with the main her empty slot takes is a filler, not sure', () => {
    const w = world(['Caren']);
    const v = poolView(w.ctx, w.st);
    expect(verdictOf(w.ctx, (id) => v.hero(id), inputOfPiece(epicSword('a')))?.kind).toMatch(/junk|maybe/);
    expect(sureOn(w, epicSword('a'))).toBe(true);
    expect(sureOn(w, epicSword('b', 'DEF%'))).toBe(false);
  });

  it('a piece a bench hero would wear is not sure: the plan names her and may give it to her (focus levels, 0150 Q9)', () => {
    const weak = mk('w', 'weapon', null, { RES: 1, EFF: 1, HP: 1 }, 4, { grade: 'rare', main: 'ATK%' });
    const strong = mk('s', 'weapon', null, { CHC: 3, CHD: 3, SPD: 3 }, 0, { grade: 'rare', main: 'ATK%' });
    const w = world(['Rin'], { Rin: [weak] });
    expect(sureOn(w, strong)).toBe(false);
    const bench = { ...w, ctx: { ...w.ctx, focus: new Map([[char('Rin').id, 'bench' as const]]) } };
    const v = poolView(bench.ctx, bench.st);
    expect(verdictOf(bench.ctx, (id) => v.hero(id), inputOfPiece(strong))?.bench?.c.name).toBe('Rin');
    expect(sureOn(bench, strong)).toBe(false);
  });

  it('armor is never sure: a keeper of its set and slot later in the batch makes junk feed', () => {
    const w = world(['Caren'], { Caren: [mk('h', 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 3 })] });
    const junk = mk('j', 'helmet', 'Attack', { RES: 1, EFF: 1, HP: 1, DEF: 1 }, 0);
    const v = poolView(w.ctx, w.st);
    expect(verdictOf(w.ctx, (id) => v.hero(id), inputOfPiece(junk))?.kind).toMatch(/junk|maybe/);
    expect(sureOn(w, junk)).toBe(false);
  });

  it('a Legendary weapon whose item a roster build lists is never sure; one no roster build lists is', () => {
    const w = world(['Caren']);
    const ref = char('Caren').builds[0].weapons[0];
    const listed = mk('l', 'weapon', null, { RES: 1, EFF: 1, HP: 1, 'DMG RED%': 1 }, 0, { itemKey: ref.key, main: 'ATK%' });
    expect(sureOn(w, listed)).toBe(false);
    const lists = new Set(char('Caren').builds.flatMap((b) => b.weapons.map((x) => x.key)));
    const other = idx.D.weapons.find((i) => i.grade === 'unique' && !lists.has(i.key) && !i.mains.includes('DEF%'));
    if (other) {
      const off = mk('o', 'weapon', null, { RES: 1, EFF: 1, HP: 1, 'DMG RED%': 1 }, 0, { itemKey: other.key, main: other.mains[0] ?? 'ATK%' });
      const v = poolView(w.ctx, w.st);
      const kind = verdictOf(w.ctx, (id) => v.hero(id), inputOfPiece(off))?.kind;
      expect(sureOn(w, off)).toBe(kind === 'junk' || kind === 'maybe');
    }
  });

  // the promise of the stamp: whatever else the batch holds, a piece sure on the real store is «Разобрать» in the plan
  it('random worlds: a sure piece is junk in the plan, whatever the rest of the batch is', () => {
    const names = ['Caren', 'Rin', 'Aer', 'Kappa', 'Maxwell', 'Tamamo-no-Mae', 'Monad Eva', 'Hilde'];
    let sure = 0, all = 0;
    for (let seed = 1; seed <= 120; seed++) {
      const g = gen(seed);
      const pools: Record<string, Piece[]> = {}, worn: Record<string, string[]> = {};
      for (const n of names) {
        pools[n] = randPool(g, prof(n), 1).map((p, i) => ({ ...p, id: `${n}-${i}` }));
        worn[n] = pools[n].filter(() => g.rnd() < 0.7).map((p) => p.id);
      }
      const w = world(names.filter(() => g.rnd() < 0.8), pools, worn);
      const slot = g.pick(['weapon', 'accessory'] as const);
      const pieces = Array.from({ length: 6 + g.int(9) }, (_, i) =>
        i % 5 === 4 ? { ...randArmor(g, prof(g.pick(names)), 'helmet'), bt: 0 as const } : { ...randGear(g, prof(g.pick(names)), slot), bt: 0 as const });
      const plan = planBatch(w.ctx, w.st, pieces.map(E));
      pieces.forEach((p, i) => {
        all++;
        if (!sureOn(w, p)) return;
        sure++;
        const line = plan.lines.find((l) => l.n === i + 1 && !l.off)!;
        expect(line.fate.kind, `seed ${seed} #${i + 1}`).toBe('junk');
      });
    }
    expect(sure).toBeGreaterThan(all / 10);        // not vacuous
  });
});
