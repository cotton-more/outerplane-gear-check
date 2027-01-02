// The step-by-step walk of a batch (MODEL.md §8 item 7): batch v2 entries (piece, «E», «🔒»), one filter per batch,
// positions in the game list and in the hero's slot list, stages, the order «taken off one hero → worn by another».
import { describe, expect, it } from 'vitest';
import { makeCtx } from '@/game/context';
import type { GearStore, Piece, Worn } from '@/features/gear/model/gear';
import { entriesOf, fitsKind, kindOf, NEW_BATCH, putItem, removeItem, restoreBatch, type Batch, type BatchEntry } from '@/features/batch/batch';
import { inputOfPiece, planBatch, type Plan } from '@/features/batch/plan';
import { btRange, walkOf, type Step } from '@/features/batch/walk';
import { touchedOf } from '@/features/batch/check';
import { gameSubs } from '@/features/gear/ui/pieceText';
import { char, idx, mk } from '../gear/statSets';

function world(roster: string[], pools: Record<string, Piece[]> = {}, worn?: Record<string, string[]>) {
  const ctx = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(roster.map((n) => char(n).id)));
  const st: GearStore = { v: 3, seq: 0, pieces: {}, pools: {}, worn: {} };
  for (const [name, list] of Object.entries(pools)) {
    const id = char(name).id;
    for (const p of list) st.pieces[p.id] = p;
    st.pools[id] = list.map((p) => p.id);
    const on = worn?.[name] ?? list.map((p) => p.id);
    st.worn![id] = Object.fromEntries(list.filter((p) => on.includes(p.id)).map((p) => [p.slot, p.id])) as Worn;
  }
  st.seq = Object.keys(st.pieces).length;
  return { ctx, st };
}
const piece = (p: Piece): BatchEntry => ({ kind: 'piece', input: inputOfPiece(p) });
const batchOf = (items: BatchEntry[]): Batch => ({ ...NEW_BATCH, items });
const sG = (id = 'sG') => mk(id, 'gloves', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 });
const sB = (id = 'sB') => mk(id, 'shoes', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 });
const epicHelm = (id = 'eH') => mk(id, 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2 }, 0, { grade: 'rare' });
const weak = (id: string, i = 0) => mk(id, 'helmet', 'Speed', { SPD: 1, RES: 1 + (i % 3), EFF: 1 + Math.floor(i / 3), HP: 1 }, 0);
const good = (id: string) => mk(id, 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 3 }, 0);

describe('batch v2', () => {
  it('a v1 batch (pieces only) reads as v2; a worn entry of an unknown hero is dropped and the numbers move up', () => {
    const v1 = { v: 1, items: [inputOfPiece(weak('a'))], skip: ['1>2000012'], twin: [1] };
    const b = restoreBatch(v1, idx)!;
    expect(b.items).toMatchObject([{ kind: 'piece', input: { slot: 'helmet', subs: weak('a').lit } }]);
    expect([b.skip, b.twin, b.done]).toEqual([['1>2000012'], [1], []]);
    const v2 = { v: 2, items: [{ kind: 'worn', c: 'nobody', slot: 'helmet' }, { kind: 'lock', slot: 'helmet' }, piece(weak('a'))], skip: [], twin: [3], choice: { 3: 'keep' }, done: ['x'] };
    const c = restoreBatch(v2, idx)!;
    expect(c.items.map((e) => e.kind)).toEqual(['lock', 'piece']);
    expect(c.twin).toEqual([2]);
    expect(c).not.toHaveProperty('choice');                     // the old «Спорно» choice is dropped (2026-10-10)
  });

  // HISTORY.md 0270: a batch without btx — bt 0 was the «T4» toggle's «below T4» → «T?»; with btx T0–T4 are exact
  it('batch bt: old 0 → null, 1–4 kept; a new batch keeps T0–T4 through JSON', () => {
    const at = (bt: unknown) => ({ ...inputOfPiece(weak('a')), bt });
    const old = restoreBatch({ v: 2, items: [0, 4, null, 2].map((bt) => ({ kind: 'piece', input: at(bt) })), skip: [], twin: [], done: [] }, idx)!;
    expect(old.items.map((e) => (e.kind === 'piece' ? e.input.bt : 'x'))).toEqual([null, 4, null, 2]);
    const b = batchOf([0, 1, 2, 3, 4, null].map((bt) => ({ kind: 'piece', input: at(bt) }) as BatchEntry));
    const back = restoreBatch(JSON.parse(JSON.stringify(b)), idx)!;
    expect([back.btx, back.items.map((e) => (e.kind === 'piece' ? e.input.bt : 'x'))]).toEqual([true, [0, 1, 2, 3, 4, null]]);
  });

  it('inputOfPiece passes the exact T through', () => {
    for (const bt of [0, 1, 2, 3, 4, null] as const) expect(inputOfPiece({ ...weak('a'), bt }).bt).toBe(bt);
  });

  it('entries of the plan carry their game positions; E and 🔒 are not planned', () => {
    const b = batchOf([{ kind: 'worn', c: char('Caren').id, slot: 'helmet' }, piece(weak('a')), { kind: 'lock', slot: 'helmet' }, piece(good('g'))]);
    expect(entriesOf(b).map((e) => e.n)).toEqual([2, 4]);
  });

  it('any change clears the walk ticks', () => {
    const b = { ...batchOf([piece(weak('a')), piece(weak('b', 1)), piece(weak('c', 2))]), done: ['eq:3'] };
    expect(removeItem(b, 1).done).toEqual([]);
    expect(putItem(b, piece(weak('d', 3))).done).toEqual([]);
  });

  it('one filter per batch: a set, weapons or accessories; armor with no set yet takes any set', () => {
    const speed = kindOf(batchOf([piece(weak('a'))]));
    expect(speed).toMatch(/^set:/);
    expect(fitsKind(speed, speed!)).toBe(true);
    expect(fitsKind(speed, 'weapon')).toBe(false);
    expect(fitsKind(speed, 'set:999')).toBe(false);
    expect(fitsKind(kindOf(batchOf([{ kind: 'lock', slot: 'helmet' }])), speed!)).toBe(true);
    expect(fitsKind(kindOf(batchOf([{ kind: 'lock', slot: 'weapon' }])), 'accessory')).toBe(false);
    expect(kindOf(batchOf([]))).toBeNull();
  });
});

describe('the walk', () => {
  it('substats as the game shows them', () => {
    expect(gameSubs(idx, { CHC: 3, ATK: 2 })).toEqual(['LV 3 Crit Chance +9.0%', 'LV 2 Attack +' + Math.round(idx.SUB.ATK.step * 2)]);
  });

  it('owner case: Caren on an Epic helmet; a good Legendary, a weak one — equip with its Breakthrough in one step; the Epic just comes off', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), epicHelm()] });
    const b = batchOf([{ kind: 'worn', c: char('Caren').id, slot: 'helmet' }, piece(weak('w')), piece(good('g'))]);
    const plan = planBatch(ctx, st, entriesOf(b));
    const walk = walkOf(plan);
    // owner 2026-11-28: the piece put on is fed right in its equip step — no stage 3 for it
    expect(walk.steps.map((s) => s.stage)).toEqual([1]);
    expect(walk.steps[0]).toMatchObject({ stage: 1, c: { name: 'Caren' }, slot: 'helmet', where: { n: 3 }, bt: { n: 1, unlock: 0, mats: [{ where: { n: 2 } }], from: 0, to: 1 } });
    // the taken-off Epic: «В инвентарь», no step — the equip took it off (owner 2026-11-22; was: dismantled, 2026-10-10)
  });

  // HISTORY.md 0270: the Breakthrough step carries the target's T before and after the feed
  it('btRange: each feed gives a step and its own T, a T4 piece fills to T4; «T?» is known only when the feed reaches T4', () => {
    const m = (...bts: (0 | 1 | 2 | 3 | 4 | null)[]) => bts.map((bt) => ({ input: { ...inputOfPiece(weak('m')), bt } }));
    expect(btRange(1, m(0, 0))).toEqual({ from: 1, to: 3, steps: 2 });
    expect(btRange(2, m(0, 0))).toEqual({ from: 2, to: 4, steps: 2 });
    expect(btRange(3, m(4))).toEqual({ from: 3, to: 4, steps: 4 });
    expect(btRange(0, m(null))).toEqual({ from: 0, to: 1, steps: 1 });
    expect(btRange(null, m(0, 0))).toEqual({ from: null, to: null, steps: 2 });
    expect(btRange(null, m(0, 0, 0, 0))).toEqual({ from: null, to: 4, steps: 4 });
    expect(btRange(null, m(4))).toEqual({ from: null, to: 4, steps: 4 });
  });
  // owner 2026-12-26: a piece's own T goes to the target with it — a T0 piece fed a T1 one is T2
  it('btRange: the feed\'s own T goes with it — T0 + a T1 piece = T2, T0 + T3 = T4, a T1 + a T1 fill a T0 one', () => {
    const m = (...bts: (0 | 1 | 2 | 3 | 4 | null)[]) => bts.map((bt) => ({ input: { ...inputOfPiece(weak('m')), bt } }));
    expect(btRange(0, m(1))).toEqual({ from: 0, to: 2, steps: 2 });
    expect(btRange(0, m(3))).toEqual({ from: 0, to: 4, steps: 4 });
    expect(btRange(0, m(1, 1))).toEqual({ from: 0, to: 4, steps: 4 });
    expect(btRange(1, m(2))).toEqual({ from: 1, to: 4, steps: 3 });
    expect(btRange(null, m(1))).toEqual({ from: null, to: null, steps: 2 });      // «T?» target: «+2», not a known T
    expect(btRange(null, m(1, 2))).toEqual({ from: null, to: 4, steps: 4 });
  });
  it('a worn T1 helmet fed by two weak copies: the step says T1 → T3', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), { ...good('cH'), bt: 1 }] });
    const b = batchOf([piece(weak('w1', 0)), piece(weak('w2', 1))]);
    const walk = walkOf(planBatch(ctx, st, entriesOf(b)));
    expect(walk.steps.find((s) => s.stage === 3)).toMatchObject({ n: 2, from: 1, to: 3 });
  });

  it('a worn piece fed in the batch (not put on by it) keeps its own Breakthrough step', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), { ...good('cH'), bt: 1 }] });
    const b = batchOf([piece(weak('w1', 0))]);
    const walk = walkOf(planBatch(ctx, st, entriesOf(b)));
    expect(walk.steps.filter((s) => s.stage === 1 && s.bt)).toEqual([]);
    expect(walk.steps.find((s) => s.stage === 3)).toMatchObject({ target: { worn: { name: 'Caren' } }, n: 1 });
  });

  it('an equip fed with a piece another equip takes off comes after that equip (owner 2026-11-28)', () => {
    const [luna, caren] = [char('Luna'), char('Caren')];
    const x = (id: string) => inputOfPiece(weak(id));
    const old = { ...weak('old'), id: 'old' };
    const plan = {
      lines: [
        { id: '1', n: 1, input: x('a'), fate: { kind: 'wear', c: luna } },
        { id: '2', n: 2, input: x('b'), fate: { kind: 'wear', c: caren } },
        { id: '2~1', n: 2, off: { piece: old, c: caren, was: 'worn' }, input: inputOfPiece(old), fate: { kind: 'feed', to: { entry: 1 } } },
      ],
    } as unknown as Plan;
    const steps = walkOf(plan).steps;
    expect(steps.map((s) => s.stage === 1 && s.c.name)).toEqual(['Caren', 'Luna']);   // Luna was met first, waits for Caren's
    expect(steps[1]).toMatchObject({ bt: { n: 1, mats: [{ where: { off: { id: 'old' }, c: { name: 'Caren' }, was: 'worn' } }] } });
    expect(steps.some((s) => s.stage === 3)).toBe(false);
  });

  it('a lock step says what the piece is and for whom: a weak one set aside for Caren is her reserve', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), epicHelm()] });
    const b = batchOf([piece(weak('w'))]);
    const lock = walkOf(planBatch(ctx, st, entriesOf(b))).steps.find((s) => s.stage === 2)!;
    expect(lock).toMatchObject({ stage: 2, where: { n: 1 }, kept: { n: 1, c: { name: 'Caren' }, why: 'reserve' } });
  });

  it('a piece taken off one hero and worn by another comes after the equip that takes it off', () => {
    const aer = [{ ...sG(), id: 'aG' }, { ...sB(), id: 'aB' }];
    const { ctx, st } = world(['Caren', 'Aer'], { Caren: [sG(), sB(), good('cH')], Aer: aer });
    const better = mk('g2', 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 3, SPD: 4 }, 0);
    const b = batchOf([{ kind: 'worn', c: char('Caren').id, slot: 'helmet' }, piece(better)]);
    const plan = planBatch(ctx, st, entriesOf(b));
    const equips = walkOf(plan).steps.filter((s) => s.stage === 1);
    // whoever gets the new one, a helmet taken off a hero and put on another is equipped after it (named by description)
    const second = equips.findIndex((s) => 'off' in s.where);
    if (second >= 0) expect(second).toBeGreaterThan(equips.findIndex((s) => 'n' in s.where && s.where.n === 2));
    expect(equips.length).toBeGreaterThan(0);
  });

  it('Breakthrough before the dismantle (owner 2026-10-09); a target of this batch that is kept is named as a set-aside piece of its hero — no position', () => {
    const caren = char('Caren');
    const line = (n: number, fate: Plan['lines'][number]['fate']) => ({ id: `${n}`, n, input: inputOfPiece(weak(`p${n}`, n)), fate });
    const plan = {
      lines: [line(1, { kind: 'keep', c: caren, t4: false }), line(2, { kind: 'feed', to: { entry: 1 } }), line(3, { kind: 'feed', to: { entry: 4 } }),
        line(4, { kind: 'keep', c: caren, t4: false }), line(5, { kind: 'junk' })],
    } as unknown as Plan;
    const steps = walkOf(plan).steps;
    expect(steps.map((s) => s.stage)).toEqual([2, 2, 3, 3, 4]);
    // the targets are #1 and #4: each is «Caren's set-aside helmet (its substats)», found by those — not by a row and place
    const targets = steps.filter((s) => s.stage === 3).map((s) => s.stage === 3 && 'where' in s.target && 'off' in s.target.where ? [s.target.where.c.name, s.target.where.was, s.target.where.off.lit] : null);
    expect(targets).toEqual([['Caren', 'stash', inputOfPiece(weak('p1', 1)).subs], ['Caren', 'stash', inputOfPiece(weak('p4', 4)).subs]]);
  });
});

// «Проверь в игре» (owner 2026-11-28): the heroes a plan touches and the slots its decisions read
describe('touchedOf', () => {
  it('owner case: Caren gets a helmet fed by a weak one — her helmet slot, once', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), epicHelm()] });
    const b = batchOf([piece(weak('w')), piece(good('g'))]);
    expect(touchedOf(planBatch(ctx, st, entriesOf(b))).map((x) => [x.c.name, x.slots])).toEqual([['Caren', ['helmet']]]);
  });
  it('a worn piece fed, a reserve, a hand-made plan: heroes in the plan\'s order, slots in the game\'s order; junk touches nobody', () => {
    const [luna, caren] = [char('Luna'), char('Caren')];
    const x = (id: string, slot: Piece['slot'] = 'helmet') => inputOfPiece({ ...weak(id), slot });
    const worn = { ...weak('cw'), slot: 'gloves' as const };
    const plan = {
      lines: [
        { id: '1', n: 1, input: x('a', 'shoes'), fate: { kind: 'reserve', c: luna } },
        { id: '2', n: 2, input: x('b'), fate: { kind: 'feed', to: { c: caren, piece: worn } } },
        { id: '3', n: 3, input: x('c'), fate: { kind: 'wear', c: luna } },
        { id: '4', n: 4, input: x('d'), fate: { kind: 'feed', to: { entry: 3 } } },
        { id: '5', n: 5, input: x('e'), fate: { kind: 'junk' } },
      ],
    } as unknown as Plan;
    expect(touchedOf(plan).map((t) => [t.c.name, t.slots])).toEqual([['Luna', ['helmet', 'shoes']], ['Caren', ['gloves']]]);
  });
});

describe('an equip step says what becomes of the piece it takes off (owner 2026-11-29)', () => {
  const [luna, caren] = [char('Luna'), char('Caren')];
  const x = (id: string) => inputOfPiece(weak(id));
  const old = good('old');
  const epicOld = epicHelm('eOld');
  // entry 1 goes on Caren and takes off her worn helmet (`was`), whose fate is `fate`
  const planOf = (was: Piece, fate: object, st: Partial<GearStore> = {}) => ({
    lines: [
      { id: '1', n: 1, input: x('a'), fate: { kind: 'wear', c: caren, instead: was } },
      { id: '1~1', n: 1, off: { piece: was, c: caren, was: 'worn' }, input: inputOfPiece(was), fate },
    ],
    st: { v: 3, seq: 0, pieces: {}, pools: {}, worn: {}, ...st },
  } as unknown as Plan);
  const offOf = (plan: Plan) => walkOf(plan).steps.find((s): s is Extract<Step, { stage: 1 }> => s.stage === 1 && s.c.name === 'Caren' && 'n' in s.where);

  it('an Epic just goes to the inventory; a Legendary — lock, another hero, dismantle', () => {
    expect(offOf(planOf(epicOld, { kind: 'inventory' }))).toMatchObject({ off: { kind: 'epic' } });
    expect(offOf(planOf(old, { kind: 'keep', c: caren, t4: false, held: true }))).toMatchObject({ off: { kind: 'lock', c: { name: 'Caren' }, reserve: true } });
    expect(offOf(planOf(old, { kind: 'keep', c: luna, t4: false }))).toMatchObject({ off: { kind: 'lock', c: { name: 'Luna' }, reserve: false } });
    expect(offOf(planOf(old, { kind: 'reserve', c: luna }))).toMatchObject({ off: { kind: 'lock', c: { name: 'Luna' }, reserve: true } });
    expect(offOf(planOf(old, { kind: 'wear', c: luna, instead: null }))).toMatchObject({ off: { kind: 'wear', c: { name: 'Luna' } } });
    expect(offOf(planOf(old, { kind: 'junk' }))).toMatchObject({ off: { kind: 'junk' } });
  });
  it('a kept piece the equip takes off is locked in that step: no stage 2 step for it (owner 2027-01-02)', () => {
    const stagesOf = (plan: Plan) => walkOf(plan).steps.map((s) => s.stage);
    // Legendary kept (held / for another hero / reserve): the equip says it, the lock stage stays empty
    expect(stagesOf(planOf(old, { kind: 'keep', c: caren, t4: false, held: true }))).toEqual([1]);
    expect(stagesOf(planOf(old, { kind: 'keep', c: luna, t4: false }))).toEqual([1]);
    expect(stagesOf(planOf(old, { kind: 'reserve', c: luna }))).toEqual([1]);
    expect(stagesOf(planOf(old, { kind: 'same', same: { c: luna, piece: good('s') } }))).toEqual([1]);
    // other fates never had a lock step
    expect(stagesOf(planOf(old, { kind: 'wear', c: luna, instead: null }))).toEqual([1, 1]);
    // a piece of the batch kept for a hero still has its lock step; only the taken-off one moved into the equip
    const kept = { id: '2', n: 2, input: x('k'), fate: { kind: 'keep', c: luna, t4: false } };
    const plan = planOf(old, { kind: 'keep', c: caren, t4: false, held: true });
    const both = { ...plan, lines: [...plan.lines, kept] } as unknown as Plan;
    expect(walkOf(both).steps.map((s) => [s.stage, s.key])).toEqual([[1, 'eq:1'], [2, 'lk:2']]);
  });
  it('an equip that takes nothing off has no lock line; a piece no equip step speaks for keeps its lock step', () => {
    // the taken-off line of a hero with no equip step for that slot (nothing carries it) must not vanish
    const lone = { lines: [{ id: '1~1', n: 1, off: { piece: old, c: caren, was: 'worn' }, input: inputOfPiece(old), fate: { kind: 'keep', c: caren, t4: false, held: true } }],
      st: { v: 3, seq: 0, pieces: {}, pools: {}, worn: {} } } as unknown as Plan;
    expect(walkOf(lone).steps.map((s) => s.stage)).toEqual([2]);
  });
  it('fed: to this very step\'s Breakthrough, or to another hero\'s worn or set-aside piece', () => {
    expect(offOf(planOf(old, { kind: 'feed', to: { entry: 1 } }))).toMatchObject({ off: { kind: 'feed', here: true } });
    const lH = good('lH');
    const worn = { pieces: { lH }, pools: { [luna.id]: ['lH'] }, worn: { [luna.id]: { helmet: 'lH' } } };
    expect(offOf(planOf(old, { kind: 'feed', to: { c: luna, piece: lH } }, worn))).toMatchObject({ off: { kind: 'feed', here: false, c: { name: 'Luna' }, slot: 'helmet', stash: false } });
    expect(offOf(planOf(old, { kind: 'feed', to: { c: luna, piece: lH } }, { ...worn, worn: {} }))).toMatchObject({ off: { kind: 'feed', here: false, stash: true } });
  });
  it('an empty slot takes nothing off — no line; a real plan: Caren\'s Epic helmet comes off for a Legendary', () => {
    const empty = { lines: [{ id: '1', n: 1, input: x('a'), fate: { kind: 'wear', c: caren, instead: null } }], st: { v: 3, seq: 0, pieces: {}, pools: {}, worn: {} } } as unknown as Plan;
    expect(offOf(empty)?.off).toBeUndefined();
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), epicHelm()] });
    const plan = planBatch(ctx, st, entriesOf(batchOf([piece(good('g1'))])));
    expect(plan.lines.map((l) => l.fate.kind)).toEqual(['wear', 'inventory']);
    expect(offOf(plan)).toMatchObject({ off: { kind: 'epic' } });
  });
});
