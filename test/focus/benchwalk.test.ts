// «Разобрать скамейку» on screen (HISTORY.md 0150 stage E): the walk names a bench piece by its hero — still worn in the game
// ('on': take it off first) or set aside (unlock first) — review 0152 S2; a Transistone lock travels to the new record (N5);
// a taken-off Legendary goes to the inventory with a grade-neutral line; the advice's «её вещи нужнее X» (wantsOf).
import { describe, expect, it } from 'vitest';
import { makeCtx, type Ctx, type FocusLevel } from '@/game/context';
import { EMPTY_GEAR, type GearStore, type Piece, type Worn } from '@/features/gear/model/gear';
import { benchPlan, benchTouchedOf, wantsOf, type BenchFrom } from '@/features/batch/bench';
import { walkOf, type Where } from '@/features/batch/walk';
import { TEXTS } from '@/i18n';
import { SLOTS } from '@/game/data';
import { char, idx, mk } from '../gear/statSets';

function world(roster: string[], pools: Record<string, Piece[]>, levels: Record<string, FocusLevel>, worn?: Record<string, string[]>) {
  const base = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(roster.map((n) => char(n).id)));
  const ctx: Ctx = { ...base, focus: new Map(Object.entries(levels).map(([n, l]) => [char(n).id, l])) };
  const st: GearStore = { ...EMPTY_GEAR, pieces: {}, pools: {}, worn: {} };
  for (const [name, list] of Object.entries(pools)) {
    const id = char(name).id;
    for (const p of list) st.pieces[p.id] = p;
    st.pools[id] = list.map((p) => p.id);
    const on = worn?.[name] ?? list.map((p) => p.id);
    (st.worn as Record<string, Worn>)[id] = Object.fromEntries(list.filter((p) => on.includes(p.id)).map((p) => [p.slot, p.id]));
  }
  return { ctx, st };
}
const good = (id = 'x', extra: Partial<Piece> = {}) => mk(id, 'helmet', 'Attack', { CHC: 2, CHD: 2, SPD: 2, 'ATK%': 2 }, 4, extra);
const junkEpic = (id: string) => mk(id, 'shoes', 'Defense', { RES: 1, EFF: 1, HP: 1, DEF: 1 }, 4, { grade: 'rare' });
// the screen's mapping (BenchSheet): an entry → its bench hero's piece, worn ('on') or set aside
const benchWhere = (bp: ReturnType<typeof benchPlan>) => (n: number): Exclude<Where, { n: number }> | null => {
  const b = bp.from.get(n);
  return b ? { off: b.piece, c: idx.CHAR[b.c], was: b.worn ? 'on' : 'stash' } : null;
};

describe('the bench walk (review 0152 S2)', () => {
  it('a worn bench piece: the equip says whose it is, the dismantle counts it to take off first; a spare one — to unlock', () => {
    // Rin (bench) wears a good helmet and a junk shoe, and has a second junk shoe set aside; Ame (situational) takes the helmet
    const w = world(['Rin', 'Ame'], { Rin: [good(), junkEpic('s'), junkEpic('s2')] }, { Rin: 'bench', Ame: 'situ' }, { Rin: ['x', 's'] });
    const bp = benchPlan(w.ctx, w.st);
    const walk = walkOf(bp.plan, benchWhere(bp));
    const eq = walk.steps.find((s) => s.stage === 1)!;
    expect(eq.stage === 1 && eq.c.name).toBe('Ame');
    expect(eq.stage === 1 && 'was' in eq.where && [eq.where.was, eq.where.c.name]).toEqual(['on', 'Rin']);
    const dz = walk.steps.find((s) => s.stage === 4)!;
    expect(dz.stage === 4 && [dz.where.length, dz.takeOff, dz.unlock]).toEqual([2, 1, 1]);
    // without the mapping (a usual batch) the entries are numbers and nothing is to take off
    const plain = walkOf(bp.plan).steps.find((s) => s.stage === 4)!;
    expect(plain.stage === 4 && [plain.takeOff, plain.unlock]).toEqual([0, 0]);
  });

  it('texts: «перчатки Fran», «сейчас на Fran», «сначала сними 2 вещи с персонажей» (RU and EN)', () => {
    const [ru, en] = [TEXTS.ru.batch, TEXTS.en.batch];
    expect([ru.offAt('gloves', 'Fran', 'on'), ru.onNow('Fran'), ru.lockOff('Fran'), ru.takeOff(2), ru.takeOff(5)])
      .toEqual(['перчатки Fran', 'сейчас на Fran', 'сначала сними с Fran', 'сначала сними 2 вещи с персонажей', 'сначала сними 5 вещей с персонажей']);
    expect([en.offAt('gloves', 'Fran', 'on'), en.takeOff(1)]).toEqual(["Fran's gloves", 'first take 1 piece off their characters']);
    expect(ru.offOn('gloves', 'Fran', 'SPD 1', 'Speed Set')).toBe('Перчатки на Fran — Speed Set (SPD 1)');
  });

  it('a Legendary a receiver takes off goes to the inventory: the equip says so without «Epic»', () => {
    const old = mk('old', 'helmet', 'Defense', { RES: 1, EFF: 1, HP: 1, DEF: 1 });
    const w = world(['Rin', 'Ame'], { Rin: [good()], Ame: [old] }, { Rin: 'bench', Ame: 'situ' });
    const bp = benchPlan(w.ctx, w.st);
    const eq = walkOf(bp.plan, benchWhere(bp)).steps.find((s) => s.stage === 1)!;
    expect(eq.stage === 1 && eq.off).toEqual({ kind: 'inventory' });
    expect(TEXTS.ru.batch.offInventory).not.toContain('Epic');
  });
});

describe('N5: the Transistone lock travels with a bench piece', () => {
  it('the receiver\'s new record keeps `open`; «Вернуть» brings back the original', () => {
    const w = world(['Rin', 'Ame'], { Rin: [good('x', { open: 'CHC' })] }, { Rin: 'bench', Ame: 'situ' });
    const { plan } = benchPlan(w.ctx, w.st);
    const id = plan.st.worn?.[char('Ame').id]?.helmet;
    expect(id && id !== 'x').toBeTruthy();
    expect(plan.st.pieces[id!].open).toBe('CHC');
  });
});

describe('wantsOf: who would use a weak core hero\'s pieces', () => {
  it('her pieces planned as if she were bench: the receiver with the biggest real gain; nobody — null', () => {
    const w = world(['Rin', 'Ame'], { Rin: [good()] }, { Rin: 'core', Ame: 'situ' });
    const to = wantsOf(w.ctx, w.st, char('Rin').id);
    expect(to?.id).toBe(char('Ame').id);
    expect(to!.gain).toBeGreaterThan(0);
    const none = world(['Rin', 'Ame'], { Rin: [junkEpic('s')] }, { Rin: 'core', Ame: 'situ' });
    expect(wantsOf(none.ctx, none.st, char('Rin').id)).toBeNull();
    expect(wantsOf({ ...w.ctx, focus: null }, w.st, char('Rin').id)).toBeNull();
  });
});

describe('Q3: the title when only a bench hero would wear it', () => {
  it('«Разбирай — пригодится только скамейке», then «Подошло бы Rin…»', async () => {
    const { fromResult } = await import('@/screens/eval/useVerdictModel');
    const { evaluate } = await import('@/features/eval/verdict/evaluate');
    const { verdictOf } = await import('@/features/gear/verdict');
    const { poolView } = await import('@/features/gear/pool');
    const { pieceInput } = await import('@/features/gear/model/gear');
    const w = world(['Rin'], {}, { Rin: 'bench' }); // nobody else: no receiver at all
    const t = { ...w.ctx, t: TEXTS.ru };
    const x = { ...pieceInput(mk('n', 'helmet', 'Attack', { CHC: 2, CHD: 2, SPD: 2, 'ATK%': 2 })), bt: 4 as const };
    const r = verdictOf(t, poolView(t, w.st).hero, x)!;
    expect(r.bench?.c.name).toBe('Rin');
    expect(r.heroes.some((h) => h.bar)).toBe(false);
    // here heroes outside the roster would take it («Спорно»); the case of the review — a junk result (GEAR11: Viella's
    // Legendary weapon, Christina +0.0) — is the same result with kind junk
    const v = fromResult(t, { ...evaluate(t, x), v: 'junk' }, { ...r, kind: 'junk' } as typeof r, x);
    expect(v.title).toBe(TEXTS.ru.fit.benchOnly);
    expect(v.lines.at(-1)).toContain('на скамейке');
  });
});

describe('benchTouchedOf («Со скамейки» under «Проверь в игре», review 0153 Q3)', () => {
  const w = world(['Rin', 'Ame'], {}, {});
  const from = (c: string, p: Piece, worn: boolean): BenchFrom => ({ c: char(c).id, piece: p, worn });
  const glove = mk('g', 'gloves', 'Attack', { CHC: 2 }, 4), helm = mk('h', 'helmet', 'Attack', { CHC: 2 }, 4), shoe = mk('s', 'shoes', 'Attack', { CHC: 2 }, 4);
  it('worn pieces grouped by hero (first appearance), slots in the game order, set-aside ones left out; none — empty', () => {
    const map = new Map<number, BenchFrom>([[1, from('Rin', glove, true)], [2, from('Ame', shoe, true)], [3, from('Rin', helm, true)], [4, from('Ame', mk('t', 'armor', 'Attack', { CHC: 2 }, 4), false)]]);
    const out = benchTouchedOf(w.ctx, map);
    expect(out.map((x) => x.c.name)).toEqual(['Rin', 'Ame']);
    const order = SLOTS.map((s) => s.id);
    expect(out[0].slots).toEqual(['helmet', 'gloves'].sort((a, b) => order.indexOf(a as never) - order.indexOf(b as never)));
    expect(out[1].slots).toEqual(['shoes']);
    expect(benchTouchedOf(w.ctx, new Map([[1, from('Rin', glove, false)]]))).toEqual([]);
    expect(benchTouchedOf(w.ctx, new Map())).toEqual([]);
  });
});
