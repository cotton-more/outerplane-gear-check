// Focus levels in the engine (HISTORY.md 0150 stage C): who receives a piece. Bench never receives (verdict, batch, reserves,
// fillers) — a piece only a bench hero would wear is «Разобрать» with the bench line; a core hero's gain counts double when
// heroes compare over one piece; reserves only for the core; Breakthrough material goes to the core first; a hero outside
// the core doesn't eat the core's reserves; without levels (ctx.focus null) nothing changes.
import { describe, expect, it } from 'vitest';
import { CFG } from '@/game/config';
import { makeCtx, type Ctx, type FocusLevel } from '@/game/context';
import type { ItemInput } from '@/game/item/item';
import { EMPTY_GEAR, pieceInput, type GearStore, type Piece, type Worn } from '@/features/gear/model/gear';
import { poolView } from '@/features/gear/pool';
import { fillerWaits, verdictOf, weighed, type Result, type VerdictOpts } from '@/features/gear/verdict';
import { planBatch, skipKey, undoPlan } from '@/features/batch/plan';
import { addGive, addSkip, dropGive, gives, NEW_BATCH, notTake, restoreBatch } from '@/features/batch/batch';
import { benchPieces, benchPlan } from '@/features/batch/bench';
import { focusMap, withFocus, type Levels } from '@/features/focus/levels';
import { heroList } from '@/features/gear/model/heroList';
import { fateText } from '@/features/batch/ui/BatchPlan';
import { TEXTS } from '@/i18n';
import { char, idx, mk } from '../gear/statSets';

const input = (p: Piece): ItemInput => ({ ...pieceInput(p), bt: p.bt });
// a world: roster names, pools (all worn unless `worn` says which), levels by name (null — levels off)
function world(roster: string[], pools: Record<string, Piece[]> = {}, levels: Record<string, FocusLevel> | null = null,
  worn?: Record<string, string[]>) {
  const base = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(roster.map((n) => char(n).id)));
  const ctx: Ctx = levels ? { ...base, focus: new Map(Object.entries(levels).map(([n, l]) => [char(n).id, l])) } : base;
  const st: GearStore = { ...EMPTY_GEAR, pieces: {}, pools: {}, worn: {} };
  for (const [name, list] of Object.entries(pools)) {
    const id = char(name).id;
    for (const p of list) st.pieces[p.id] = p;
    st.pools[id] = list.map((p) => p.id);
    const on = worn?.[name] ?? list.map((p) => p.id);
    (st.worn as Record<string, Worn>)[id] = Object.fromEntries(list.filter((p) => on.includes(p.id)).map((p) => [p.slot, p.id]));
  }
  const view = poolView(ctx, st);
  return { ctx, st, v: (x: Piece, opts: VerdictOpts = {}) => verdictOf(ctx, view.hero, input(x), opts)! };
}
const who = (r: Result) => r.named.map((h) => h.c.name);
const out = (r: Result, name: string) => r.heroes.find((h) => h.c.name === name);

// an Attack helmet everyone with builds takes (CHC, CHD, SPD, ATK%)
const good = () => mk('x', 'helmet', 'Attack', { CHC: 2, CHD: 2, SPD: 2, 'ATK%': 2 });
// Ame's own helmet: a strong one of another set, T4 — nothing to feed, nothing to set aside next to it
const ameTop = () => mk('aTop', 'helmet', 'Defense', { CHC: 6, CHD: 6, SPD: 6, 'ATK%': 4 });

describe('bench never receives', () => {
  it('a piece only a bench hero would wear: «Разобрать» with her line; without levels she wears it', () => {
    const off = world(['Rin', 'Ame'], { Ame: [ameTop()] });
    const r0 = off.v(good());
    expect(r0.kind).toBe('wear');
    expect(who(r0)).toEqual(['Rin']);
    const on = world(['Rin', 'Ame'], { Ame: [ameTop()] }, { Rin: 'bench', Ame: 'core' });
    const r = on.v(good());
    expect(r.kind === 'junk' || r.kind === 'maybe').toBe(true);
    expect(out(r, 'Rin')).toBeUndefined();            // not a receiver
    expect(r.bench?.c.name).toBe('Rin');
    expect(r.bench?.dV).toBeCloseTo(r0.named[0].dV, 9); // the real gain
  });

  it('give — the player gives it to the bench hero anyway: she receives it', () => {
    const on = world(['Rin', 'Ame'], { Ame: [ameTop()] }, { Rin: 'bench', Ame: 'core' });
    const r = on.v(good(), { give: new Set([char('Rin').id]) });
    expect(r.kind).toBe('wear');
    expect(who(r)).toEqual(['Rin']);
    expect(r.bench).toBeUndefined();
  });

  it('a receiver wants it: no bench line', () => {
    const r = world(['Rin', 'Ame'], {}, { Rin: 'bench', Ame: 'situ' }).v(good());
    expect(who(r)).toEqual(['Ame']);
    expect(r.bench).toBeUndefined();
  });

  it('a hero without a level is situational, never bench', () => {
    expect(who(world(['Rin', 'Ame'], { Ame: [ameTop()] }, { Ame: 'core' }).v(good()))).toEqual(['Rin']);
  });
});

describe('a core hero\'s gain counts double (Q5)', () => {
  // Ame (core) wears a weaker Attack helmet: she gains less than empty Rin (situational), but more than half of it
  const ameOld = () => mk('aOld', 'helmet', 'Attack', { CHC: 1, CHD: 1, SPD: 1, RES: 1 });
  it('core gain × 2 beats a bigger situational gain; the shown gain stays real', () => {
    const r0 = world(['Rin', 'Ame'], { Ame: [ameOld()] }).v(good());
    const rin = out(r0, 'Rin')!.dV, ame = out(r0, 'Ame')!.dV;
    expect(ame).toBeLessThan(rin);
    expect(ame * CFG.focusCore).toBeGreaterThan(rin); // the case the rule is for
    expect(who(r0)[0]).toBe('Rin');
    const r = world(['Rin', 'Ame'], { Ame: [ameOld()] }, { Rin: 'situ', Ame: 'core' }).v(good());
    expect(who(r)[0]).toBe('Ame');
    expect(r.named[0].dV).toBeCloseTo(ame, 9);
  });

  it('weighed: only a core hero\'s gain, only a gain', () => {
    const on = world(['Rin', 'Ame'], {}, { Rin: 'situ', Ame: 'core' });
    expect(weighed(on.ctx, char('Ame'), 3)).toBe(3 * CFG.focusCore);
    expect(weighed(on.ctx, char('Ame'), -3)).toBe(-3);
    expect(weighed(on.ctx, char('Rin'), 3)).toBe(3);
    expect(weighed(world(['Ame']).ctx, char('Ame'), 3)).toBe(3);
  });
});

describe('reserves and Breakthrough material', () => {
  // a started Attack set (strong armor), no Attack helmet: a weak Attack helmet is a reserve for her
  const armor = (id: string) => mk(id, 'armor', 'Attack', { CHC: 5, CHD: 5, SPD: 5, 'ATK%': 5 });
  const weak = () => mk('w', 'helmet', 'Attack', { RES: 2, EFF: 2, 'DEF%': 1, HP: 1 }, 0);

  it('a reserve only for the core', () => {
    const r0 = world(['Ame'], { Ame: [armor('aA')] }).v(weak());
    expect(`${r0.kind} ${r0.sub}`).toBe('material reserve');
    expect(world(['Ame'], { Ame: [armor('aA')] }, { Ame: 'core' }).v(weak()).sub).toBe('reserve');
    expect(world(['Ame'], { Ame: [armor('aA')] }, { Ame: 'situ' }).v(weak()).kind).not.toBe('material');
  });

  it('material now: the core\'s piece first, though the situational one has more points; never the bench\'s', () => {
    const rinH = mk('rH', 'helmet', 'Attack', { CHC: 6, CHD: 6, SPD: 6, 'ATK%': 4 }, 0);
    const ameH = mk('aH', 'helmet', 'Attack', { CHC: 3, CHD: 3, SPD: 3, 'ATK%': 3 }, 0);
    const fodder = mk('f', 'helmet', 'Attack', { RES: 1, EFF: 1, HP: 1, DEF: 1 }, 0);
    const pools = { Rin: [rinH], Ame: [ameH] };
    const r0 = world(['Rin', 'Ame'], pools).v(fodder);
    expect(`${r0.kind} ${r0.sub}`).toBe('material now');
    expect(r0.now[0].c.name).toBe('Rin');
    expect(world(['Rin', 'Ame'], pools, { Rin: 'situ', Ame: 'core' }).v(fodder).now.map((t) => t.c.name)).toEqual(['Ame', 'Rin']);
    expect(world(['Rin', 'Ame'], pools, { Rin: 'situ', Ame: 'bench' }).v(fodder).now.map((t) => t.c.name)).toEqual(['Rin']);
  });

  it('a situational hero\'s new piece eats the bench\'s reserves, never the core\'s', () => {
    // Ame and Kuro each hold a strong Attack armor (worn) and a weak Attack helmet (a reserve); Rin gets a good helmet
    const pools = {
      Ame: [armor('aA'), mk('aR', 'helmet', 'Attack', { RES: 2, EFF: 2, 'DEF%': 1, HP: 1 }, 0)],
      Kuro: [armor('kA'), mk('kR', 'helmet', 'Attack', { RES: 2, EFF: 1, 'DEF%': 2, HP: 1 }, 0)],
    };
    const worn = { Ame: ['aA'], Kuro: ['kA'] };
    const x = mk('x', 'helmet', 'Attack', { CHC: 2, CHD: 2, SPD: 2, 'ATK%': 2 }, 0);
    const fedOf = (lv: Record<string, FocusLevel> | null) =>
      out(world(['Rin', 'Ame', 'Kuro'], pools, lv, worn).v(x), 'Rin')!.reserveBt.map((f) => f.piece.id).sort();
    expect(fedOf(null)).toEqual(['aR', 'kR']);
    expect(fedOf({ Rin: 'situ', Ame: 'core', Kuro: 'bench' })).toEqual(['kR']);
    expect(fedOf({ Rin: 'core', Ame: 'core', Kuro: 'bench' })).toEqual(['aR', 'kR']);
  });
});

describe('levels on and off (ctx.focus)', () => {
  const lv = (known: boolean): Levels => ({
    of: new Map([['a', { id: 'a', level: 'bench', auto: 'bench', fights: 0, listed: 0, tier: null, fresh: false, place: null }]]),
    known, bench: known, core: [], order: [], pushed: [],
  });
  it('off without a roster scope and without guide data', () => {
    expect(focusMap({ scoped: true }, lv(true))?.get('a')).toBe('bench');
    expect(focusMap({ scoped: false }, lv(true))).toBeNull();
    expect(focusMap({ scoped: true }, lv(false))).toBeNull();
    expect(focusMap({ scoped: true }, null)).toBeNull();
    const ctx = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(['a']));
    expect(withFocus(ctx, lv(false))).toBe(ctx);
    expect(withFocus(ctx, lv(true)).focus?.get('a')).toBe('bench');
  });
});

describe('the batch follows the levels', () => {
  it('a piece only a bench hero would wear: «Разобрать» naming her', () => {
    const w = world(['Rin', 'Ame'], { Ame: [ameTop()] }, { Rin: 'bench', Ame: 'core' });
    const f = planBatch(w.ctx, w.st, [{ input: input(good()) }]).lines[0].fate;
    expect(f.kind).toBe('junk');
    expect(f.kind === 'junk' && f.bench?.c.name).toBe('Rin');
    const off = world(['Rin', 'Ame'], { Ame: [ameTop()] });
    expect(planBatch(off.ctx, off.st, [{ input: input(good()) }]).lines[0].fate.kind).toBe('wear');
  });
  it('«Отдать»: the line goes to the bench hero; only that line', () => {
    const w = world(['Rin', 'Ame'], { Ame: [ameTop()] }, { Rin: 'bench', Ame: 'core' });
    const rin = char('Rin').id;
    const two = [{ n: 1, input: input(good()) }, { n: 2, input: input(mk('y', 'helmet', 'Attack', { CHC: 2, CHD: 2, SPD: 1, 'ATK%': 1 })) }];
    const p = planBatch(w.ctx, w.st, two, new Set(), new Set([skipKey('1', rin)]));
    const f = p.lines.find((l) => l.n === 1)!.fate;
    expect(f.kind === 'wear' && f.c.name).toBe('Rin');
    expect(p.lines.find((l) => l.n === 2)!.fate.kind).not.toBe('wear'); // her helmet slot is taken now, and #2 isn't given
    expect(p.st.worn?.[rin]?.helmet).toBeTruthy();
  });

  it('«Отдать» is kept with the batch; «Не брать» on that line takes it back', () => {
    const k = skipKey('1', char('Rin').id);
    const b = addGive({ ...NEW_BATCH, items: [{ kind: 'piece', input: input(good()) }] }, k);
    expect(gives(b, k)).toBe(true);
    expect(restoreBatch(JSON.parse(JSON.stringify(b)), idx)?.give).toEqual([k]);
    expect(restoreBatch({ ...JSON.parse(JSON.stringify(b)), give: ['junk', 7] }, idx)?.give).toEqual([]);
    const back = dropGive(b, k);
    expect(gives(back, k)).toBe(false);
    expect(back.skip).toEqual([]);   // not «Не брать» for her: the line is «Разобрать» with her name again
    expect(addSkip(b, k).skip).toEqual([k]);
  });
});

describe('«Разобрать скамейку» (stage D)', () => {
  it('the bench pieces leave the bench: worn by a receiver or dismantled; «Вернуть» brings them back', () => {
    // Rin (bench) wears a good Attack helmet and a weak Defense shoe; Ame (situational) has an empty helmet slot
    const helm = good();
    const shoe = mk('s', 'shoes', 'Defense', { RES: 1, EFF: 1, HP: 1, DEF: 1 }, 4, { grade: 'rare' }); // an Epic: a Legendary stays
    const w = world(['Rin', 'Ame'], { Rin: [helm, shoe] }, { Rin: 'bench', Ame: 'situ' });
    expect(benchPieces(w.ctx, w.st).map((b) => [b.piece.id, b.worn])).toEqual([['x', true], ['s', true]]);
    const { plan, from } = benchPlan(w.ctx, w.st);
    expect(from.get(1)?.piece.id).toBe('x');
    const f = plan.lines.map((l) => l.fate);
    expect(f[0].kind === 'wear' && f[0].c.name).toBe('Ame');
    expect(f[1]).toEqual({ kind: 'junk' });                 // no bench line in the bench plan, not even her own
    expect(plan.st.pools[char('Rin').id] ?? []).toEqual([]);
    const back = undoPlan(plan.st, plan);
    expect(back.pools[char('Rin').id]).toEqual(['x', 's']);
    expect(back.worn?.[char('Rin').id]).toEqual({ helmet: 'x', shoes: 's' });
    expect(back.pools[char('Ame').id] ?? []).toEqual([]);
  });

  it('levels off, or nobody on the bench: nothing to plan', () => {
    const w = world(['Rin'], { Rin: [good()] });
    expect(benchPieces(w.ctx, w.st)).toEqual([]);
    expect(benchPlan(w.ctx, w.st).plan.lines).toEqual([]);
    expect(benchPieces(world(['Rin'], { Rin: [good()] }, { Rin: 'situ' }).ctx, w.st)).toEqual([]);
  });
});

describe('the bench plan: records and Legendary (review 0152 S1, N4, Q1 (б))', () => {
  const subs = { CHC: 2, CHD: 2, SPD: 2, 'ATK%': 2 };
  it('S1: a bench piece identical to another hero\'s set-aside record is its own piece, never «same»; no record is lost', () => {
    const rinH = mk('r1', 'helmet', 'Attack', subs, 4, { grade: 'rare' });
    const ameH = mk('a1', 'helmet', 'Attack', subs, 4, { grade: 'rare' });
    const w = world(['Rin', 'Ame'], { Rin: [rinH], Ame: [ameTop(), ameH] }, { Rin: 'bench', Ame: 'situ' }, { Rin: ['r1'], Ame: ['aTop'] });
    const { plan } = benchPlan(w.ctx, w.st);
    expect(plan.lines[0].fate.kind).toBe('junk');
    expect(plan.lines[0].fate.kind === 'junk' && plan.lines[0].fate.bench).toBeFalsy();
    expect(plan.st.pools[char('Rin').id] ?? []).toEqual([]);   // dismantled with a line of its own
    expect(undoPlan(plan.st, plan).pieces.r1).toEqual(rinH);
  });

  it('N4: a record in two bench pools is one bench piece; one a non-bench hero also holds is none', () => {
    const x = good();
    const w = world(['Rin', 'Ame'], { Rin: [x] }, { Rin: 'bench', Ame: 'bench' });
    w.st.pools[char('Ame').id] = ['x'];
    expect(benchPieces(w.ctx, w.st).map((b) => [b.piece.id, b.c])).toEqual([['x', char('Rin').id]]);
    const w2 = world(['Rin', 'Ame'], { Rin: [x] }, { Rin: 'bench', Ame: 'situ' });
    w2.st.pools[char('Ame').id] = ['x'];
    expect(benchPieces(w2.ctx, w2.st)).toEqual([]);
  });

  it('Q1 (б): a bench Legendary nobody takes stays with her hero — no line, pool and worn untouched', () => {
    const shoe = mk('s', 'shoes', 'Defense', { RES: 1, EFF: 1, HP: 1, DEF: 1 });   // Legendary, junk
    const weak = mk('s2', 'helmet', 'Defense', { RES: 1, EFF: 1, HP: 1, SPD: 1 }, 4, { grade: 'rare' });
    const w = world(['Rin', 'Ame'], { Rin: [shoe, weak] }, { Rin: 'bench', Ame: 'situ' });
    const { plan, from } = benchPlan(w.ctx, w.st);
    expect(plan.lines.map((l) => l.n)).toEqual([1]);
    expect(from.get(1)?.piece.id).toBe('s2');
    expect(plan.st.pools[char('Rin').id]).toEqual(['s']);
    expect(plan.st.worn?.[char('Rin').id]).toEqual({ shoes: 's' });
    expect(plan.counts.junk).toBe(1);
  });

  it('Q1 (б): a Legendary a receiver takes off, that would be junk, reads «in the inventory»', () => {
    const old = mk('old', 'helmet', 'Defense', { RES: 1, EFF: 1, HP: 1, DEF: 1 });
    const w = world(['Rin', 'Ame'], { Rin: [mk('x', 'helmet', 'Attack', subs)], Ame: [old] }, { Rin: 'bench', Ame: 'situ' });
    const { plan } = benchPlan(w.ctx, w.st);
    expect(plan.lines.map((l) => [l.id, l.fate.kind])).toEqual([['1', 'wear'], ['1~1', 'inventory']]);
    expect(plan.counts.junk).toBe(0);
  });
});

describe('«Не брать» on a given line (review 0152 N1)', () => {
  const k = skipKey('1', char('Rin').id);
  const b = { ...NEW_BATCH, items: [{ kind: 'piece' as const, input: input(good()) }] };
  it('not a give: the skip', () => { expect(notTake(b, k, true).skip).toEqual([k]); });
  it('a give, she is still bench: the give goes, no skip', () => {
    const r = notTake(addGive(b, k), k, true);
    expect(gives(r, k)).toBe(false);
    expect(r.skip).toEqual([]);
  });
  it('a give, she left the bench: the give goes and the skip is added', () => {
    const r = notTake(addGive(b, k), k, false);
    expect(gives(r, k)).toBe(false);
    expect(r.skip).toEqual([k]);
  });
});

describe('the bench line (review 0152 N3, N11)', () => {
  const ameOld = () => mk('aOld', 'helmet', 'Attack', { CHC: 1, CHD: 1, SPD: 1, RES: 1 });
  it('N3: two bench heroes — the bigger gain is named', () => {
    const w = world(['Rin', 'Ame'], { Ame: [ameOld()] }, { Rin: 'bench', Ame: 'bench' });
    const r = w.v(good());
    const gain = (n: string) => verdictOf({ ...w.ctx, focus: new Map([[char(n).id, 'situ' as const]]) }, poolView(w.ctx, w.st).hero, input(good()))?.heroes.find((h) => h.c.name === n)?.dV ?? 0;
    expect(gain('Rin')).toBeGreaterThan(gain('Ame'));
    expect(r.bench?.c.name).toBe('Rin');
  });

  it('fillerWaits: false when the only hero with the empty slot is bench; true without levels', () => {
    const part: ItemInput = { slot: 'accessory', grade: 'rare', setId: null, itemKey: null, main: 'SPD', subs: { DEF: 2, HP: 1 } };
    const off = world(['Fran']);
    const on = world(['Fran'], {}, { Fran: 'bench' });
    expect(fillerWaits(off.ctx, (id) => poolView(off.ctx, off.st).hero(id), part)).toBe(true);
    expect(fillerWaits(on.ctx, (id) => poolView(on.ctx, on.st).hero(id), part)).toBe(false);
  });

  it('heroList: for a junk result with a bench hero, her row is the star row with an action', () => {
    const w = world(['Rin', 'Ame'], { Ame: [ameTop()] }, { Rin: 'bench', Ame: 'core' });
    const view = poolView(w.ctx, w.st);
    const res = w.v(good());
    expect(res.kind === 'junk' || res.kind === 'maybe').toBe(true);
    expect(res.bench?.c.name).toBe('Rin');
    const rows = heroList(w.ctx, () => view, input(good()), res).flatMap((g) => g.rows);
    const row = rows.find((r) => r.vs.c.name === 'Rin');
    expect(row?.star).toBe(true);
    expect(['wear', 'replace']).toContain(row?.action);
  });

  it('fateText: a junk fate with a bench hero names her and the bench (ru)', () => {
    const w = world(['Rin', 'Ame'], { Ame: [ameTop()] }, { Rin: 'bench', Ame: 'core' });
    const p = planBatch(w.ctx, w.st, [{ input: input(good()) }]);
    const txt = fateText(TEXTS.ru, p.lines[0].fate, p, w.ctx, p.lines[0].input);
    expect(txt).toContain('Rin');
    expect(txt).toContain('скамейка');
  });
});
