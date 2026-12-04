// «Transistone» (HISTORY.md 0295): the advice by the wearer's useful substats and the lock, the outcome of a result on the game's
// screen (better / worse / same, who else it would make better), and the store: accepting a result, the lock, the backup code.
import { describe, expect, it } from 'vitest';
import { makeCtx } from '@/game/context';
import { transistoneIn, rolledPiece, type GearStore, type Piece } from '@/features/gear/model/gear';
import { loadGear } from '@/features/gear/store/gearStore';
import { poolView } from '@/features/gear/pool';
import { adviceOf, lookFor, outcomeOf, transistoneRows, usefulOf } from '@/features/transistone/transistone';
import { decodeBackup, encodeBackup, type Backup } from '@/features/roster/backup';
import { char, idx, mk, prof } from '../gear/statSets';

const CAREN = char('Caren').id, RIN = char('Rin').id; // DEF › CHC › CHD › SPD › DMG UP% and ATK › CHC › CHD › SPD › DMG UP%
const ROSTER = [CAREN, RIN];
const ctx = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(ROSTER));
const legend = (id: string, lit: Piece['lit'], extra: Partial<Piece> = {}): Piece => ({ ...mk(id, 'helmet', 'Speed', lit, 0), ...extra });
const world = (rin: Piece, caren: Piece | null = null): GearStore => ({
  v: 3, seq: 9, pieces: Object.fromEntries([rin, ...(caren ? [caren] : [])].map((p) => [p.id, p])),
  pools: { [RIN]: [rin.id], ...(caren ? { [CAREN]: [caren.id] } : {}) },
  worn: { [RIN]: { helmet: rin.id }, ...(caren ? { [CAREN]: { helmet: caren.id } } : {}) },
});

describe('advice', () => {
  const P = prof('Rin');
  it('4 useful → stop; 3 useful → Individual on the off-chain one; 0–2 → Total', () => {
    expect(adviceOf(P, legend('r', { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 }))).toEqual({ kind: 'stop' });
    expect(adviceOf(P, legend('r', { CHC: 4, CHD: 3, SPD: 3, RES: 2 }))).toEqual({ kind: 'individual', stat: 'RES' });
    expect(adviceOf(P, legend('r', { CHC: 1, CHD: 1, RES: 3, EFF: 2 }))).toEqual({ kind: 'total' });   // two weak useful: nothing to protect
    expect(adviceOf(P, legend('r', { CHC: 4, RES: 3, EFF: 3, HP: 2 }))).toEqual({ kind: 'total' });
  });
  it('two useful worth keeping (owner 2026-12-01): Individual on the weaker of the other two, not a risky Total', () => {
    expect(adviceOf(P, legend('r', { CHC: 4, CHD: 3, RES: 3, EFF: 2 }))).toEqual({ kind: 'individual', stat: 'EFF' }); // the lower level
    expect(adviceOf(P, legend('r', { CHC: 3, CHD: 3, RES: 2, 'DEF%': 2 }))).toEqual({ kind: 'individual', stat: 'DEF%' }); // a tie — the later row
    // locked: only the open stat; an open useful stat — Total
    expect(adviceOf(P, legend('r', { CHC: 4, CHD: 3, RES: 3, EFF: 2 }, { open: 'RES' }))).toEqual({ kind: 'individual', stat: 'RES' });
    expect(adviceOf(P, legend('r', { CHC: 4, CHD: 3, RES: 3, EFF: 2 }, { open: 'CHC' }))).toEqual({ kind: 'total' });
  });
  it('«look for»: the stats an Individual should bring — the piece can roll them, not already kept, ≥ 0.5 at 1 segment, chain order', () => {
    const p = legend('r', { CHC: 4, CHD: 3, SPD: 3, RES: 2 });
    const look = lookFor(ctx, P, p, 'RES');
    expect(look[0]).toBe('ATK%');                 // Rin's first place
    expect(look).not.toContain('CHC');            // kept
    expect(look).not.toContain('RES');            // the stat itself
    expect(look).not.toContain('EFF');            // off the chain
  });
  it('a stat in the chain that the main closes or a weak flat stat does not count as useful', () => {
    const p = legend('r', { CHC: 4, CHD: 3, SPD: 3, RES: 2 });
    expect(usefulOf(P, p)).toEqual(['CHC', 'CHD', 'SPD']);
  });
  it('a locked piece: Individual only on its open stat, else Total (it unlocks); four useful → stop', () => {
    const lit = { CHC: 4, CHD: 3, SPD: 3, RES: 2 };
    expect(adviceOf(P, legend('r', lit, { open: 'RES' }))).toEqual({ kind: 'individual', stat: 'RES' });
    expect(adviceOf(P, legend('r', lit, { open: 'CHC' }))).toEqual({ kind: 'total' });
    expect(adviceOf(P, legend('r', { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 }, { open: 'CHC' }))).toEqual({ kind: 'stop' });
  });
  it('no advice for a piece without four substats', () => {
    expect(adviceOf(P, legend('r', { CHC: 4, CHD: 3, SPD: 3 }))).toBeNull();
  });
});

describe('outcome', () => {
  const was = legend('r', { CHC: 4, CHD: 3, SPD: 3, RES: 2 });
  const view = poolView(ctx, world(was));
  it('Individual: the same stats, a better one in the open row → better, locked, then stop', () => {
    const o = outcomeOf(ctx, view, ROSTER, RIN, was, { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 }, { mode: 'individual', stat: 'RES' })!;
    expect(o.cmp).toBe('better');
    expect(o.piece.open).toBe('ATK%');
    expect(o.advice).toEqual({ kind: 'stop' });
  });
  it('the same stats at higher levels are better; the same result is «same»; a lower level is worse', () => {
    const up = outcomeOf(ctx, view, ROSTER, RIN, was, { CHC: 5, CHD: 3, SPD: 3, RES: 2 }, { mode: 'total' })!;
    expect(up.cmp).toBe('better');
    expect(outcomeOf(ctx, view, ROSTER, RIN, was, { ...was.lit }, { mode: 'total' })!.cmp).toBe('same');
    expect(outcomeOf(ctx, view, ROSTER, RIN, was, { CHC: 3, CHD: 3, SPD: 3, RES: 2 }, { mode: 'total' })!.cmp).toBe('worse');
  });
  it('a fitting combination that strengthens nobody is not better: the stats are in the chain, the points are lower', () => {
    const o = outcomeOf(ctx, view, ROSTER, RIN, was, { CHC: 1, CHD: 1, SPD: 1, 'ATK%': 1 }, { mode: 'total' })!;
    expect(o.cmp).toBe('worse');
  });
  it('a result Individual can not give is not an outcome: a locked row changed, or the open stat is not the rolled one', () => {
    expect(outcomeOf(ctx, view, ROSTER, RIN, was, { CHC: 5, CHD: 3, SPD: 3, 'ATK%': 2 }, { mode: 'individual', stat: 'RES' })).toBeNull();
    const locked = legend('r', was.lit, { open: 'RES' });
    expect(outcomeOf(ctx, poolView(ctx, world(locked)), ROSTER, RIN, locked, { CHC: 4, CHD: 3, SPD: 3, RES: 2 }, { mode: 'individual', stat: 'CHC' })).toBeNull();
  });
  it('worse for the wearer but better for another hero: she is in «give», biggest gain first', () => {
    const rin = legend('r', { CHC: 5, CHD: 5, SPD: 5, RES: 1 });
    // Caren's own piece beats Rin's stored one for her by less than a point, and the rolled one by more
    const caren = legend('c', { 'DEF%': 6, CHC: 4, CHD: 3, RES: 1 });
    const v = poolView(ctx, world(rin, caren));
    const o = outcomeOf(ctx, v, ROSTER, RIN, rin, { 'DEF%': 5, CHC: 5, CHD: 3, SPD: 3 }, { mode: 'total' })!;
    expect(o.cmp).toBe('worse');
    expect(o.give.map((g) => g.hero)).toEqual([CAREN]);
    expect(o.give[0].replaces?.id).toBe('c');
    // nothing to give when the stored piece already fits her as well
    const fine = outcomeOf(ctx, v, ROSTER, RIN, rin, { ...rin.lit }, { mode: 'total' })!;
    expect(fine.give).toEqual([]);
  });
});

describe('store: accepting a result', () => {
  const was = legend('r', { CHC: 4, CHD: 3, SPD: 3, RES: 2 });
  it('Individual replaces one row in its place and locks the others (open = the new stat); Total clears the lock', () => {
    const a = transistoneIn(idx, world(was), RIN, 'r', { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 }, { mode: 'individual', stat: 'RES' });
    const p = a.st.pieces[a.id];
    expect(Object.entries(p.lit)).toEqual([['CHC', 4], ['CHD', 3], ['SPD', 3], ['ATK%', 2]]);
    expect(p.open).toBe('ATK%');
    expect(p.yellow).toEqual({ CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 });
    const again = transistoneIn(idx, a.st, RIN, a.id, { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 5 }, { mode: 'individual', stat: 'ATK%' });
    expect(again.st.pieces[a.id].lit['ATK%']).toBe(5);
    expect(transistoneIn(idx, a.st, RIN, a.id, { CHC: 6, CHD: 3, SPD: 3, 'ATK%': 2 }, { mode: 'individual', stat: 'CHC' }).st).toBe(a.st);
    const t = transistoneIn(idx, a.st, RIN, a.id, { 'DEF%': 2, CHC: 2, CHD: 3, SPD: 1 }, { mode: 'total' });
    expect(t.st.pieces[a.id].open).toBeUndefined();
    expect(Object.keys(t.st.pieces[a.id].lit)).toEqual(['DEF%', 'CHC', 'CHD', 'SPD']);
  });
  it('refuses what the game can not give: fewer than four, a repeat, a level out of range, a stat the main closes', () => {
    const st = world(was);
    for (const next of <Piece['lit'][]>[{ CHC: 4, CHD: 3, SPD: 3 }, { CHC: 7, CHD: 3, SPD: 3, 'ATK%': 2 }, { CHC: 0, CHD: 3, SPD: 3, 'ATK%': 2 }]) {
      expect(transistoneIn(idx, st, RIN, 'r', next, { mode: 'total' }).st).toBe(st);
    }
    expect(rolledPiece(idx, was, { CHC: 4, CHD: 3, SPD: 3, 'PEN%': 2 }, { mode: 'total' })).toBeNull();
  });
  it('nothing changed → the same store; a piece shared by two heroes: the edit is a copy for this hero only', () => {
    const st = world(was);
    expect(transistoneIn(idx, st, RIN, 'r', { ...was.lit }, { mode: 'total' }).st).toBe(st);
    const shared: GearStore = { ...st, pools: { ...st.pools, [CAREN]: ['r'] } };
    const a = transistoneIn(idx, shared, RIN, 'r', { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 }, { mode: 'individual', stat: 'RES' });
    expect(a.id).not.toBe('r');
    expect(a.st.pieces.r.lit.RES).toBe(2);
    expect(a.st.pieces[a.id].open).toBe('ATK%');
  });
  it('a Reforge edit of levels keeps the lock; the lock survives a reload and drops when its stat is not on the piece', () => {
    const locked = legend('r', { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 }, { open: 'ATK%' });
    const raw = JSON.parse(JSON.stringify(world(locked)));
    expect(loadGear(JSON.parse(JSON.stringify(raw)), idx, ROSTER).st.pieces.r.open).toBe('ATK%');
    raw.pieces.r.open = 'RES';
    expect(loadGear(JSON.parse(JSON.stringify(raw)), idx, ROSTER).st.pieces.r.open).toBeUndefined();
    raw.pieces.r.open = 'constructor';
    expect(loadGear(JSON.parse(JSON.stringify(raw)), idx, ROSTER).st.pieces.r.open).toBeUndefined();
  });
});

describe('backup code', () => {
  it('OGC-GEAR11+: the lock comes back on its piece, others stay unlocked; OGC-GEAR10 reads without locks', () => {
    const a = legend('a', { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 }, { open: 'ATK%' });
    const b = legend('b', { CHC: 1, CHD: 1, SPD: 1, 'ATK%': 1 });
    const st: GearStore = { v: 3, seq: 9, pieces: { a, b }, pools: { [RIN]: ['a', 'b'] }, worn: { [RIN]: { helmet: 'a' } } };
    const code = encodeBackup(st, [RIN]);
    expect(code).toMatch(/^OGC-GEAR12-/);
    const got = decodeBackup(code) as Backup;
    const [x, y] = got.raw.pools[RIN].map((id) => got.raw.pieces[id]);
    expect(x.open).toBe('ATK%');
    expect(y.open).toBeUndefined();
    const plain = decodeBackup(encodeBackup({ ...st, pieces: { a: { ...a, open: undefined }, b } }, [RIN])) as Backup;
    expect(Object.values(plain.raw.pieces).every((p) => p.open === undefined)).toBe(true);
  });
});

describe('the list', () => {
  const rows = (st: GearStore) => transistoneRows(ctx, poolView(ctx, st), ROSTER);
  it('worn Legendary with four substats, not ideal for the wearer; Individual before Total', () => {
    const a = legend('a', { CHC: 4, CHD: 3, SPD: 3, RES: 2 });
    const b = legend('b', { CHC: 2, RES: 2, EFF: 2, HP: 2 }, { slot: 'gloves' });
    const st: GearStore = { v: 3, seq: 9, pieces: { a, b }, pools: { [RIN]: ['a', 'b'] }, worn: { [RIN]: { helmet: 'a', gloves: 'b' } } };
    expect(rows(st).map((r) => [r.piece.id, r.advice.kind])).toEqual([['a', 'individual'], ['b', 'total']]);
  });
  it('a good piece, an Epic, a piece with three substats and a piece that is not worn are not listed', () => {
    const good = legend('g', { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 });
    const epic = legend('e', { CHC: 4, CHD: 3, SPD: 3, RES: 2 }, { grade: 'rare', slot: 'gloves' });
    const three = legend('t', { CHC: 4, RES: 3, EFF: 2 }, { slot: 'shoes' });
    const idle = legend('i', { RES: 3, EFF: 3, HP: 3, DEF: 2 }, { slot: 'armor' });
    const st: GearStore = { v: 3, seq: 9, pieces: { g: good, e: epic, t: three, i: idle }, pools: { [RIN]: ['g', 'e', 't', 'i'] }, worn: { [RIN]: { helmet: 'g', gloves: 'e', shoes: 't' } } };
    expect(rows(st)).toEqual([]);
  });
  it('a junk piece names the heroes the piece as it is would make better; Individual names nobody', () => {
    const caren = legend('c', { RES: 1, EFF: 1, HP: 1, 'DMG RED%': 1 });
    const junk = legend('r', { RES: 3, EFF: 3, HP: 3, 'DMG RED%': 2 });
    expect(rows(world(junk, caren)).find((x) => x.hero === RIN)!.others).toEqual([]);
    const total = legend('r', { RES: 3, EFF: 3, HP: 3, DEF: 2 }); // Caren's DEF counts: it would suit her
    expect(rows(world(total, caren)).find((x) => x.hero === RIN)!.others).toEqual([CAREN]);
    const fit = legend('r', { CHC: 5, CHD: 3, SPD: 3, RES: 3 });
    const r2 = rows(world(fit, caren)).find((x) => x.hero === RIN)!;
    expect(r2.advice.kind).toBe('individual');
    expect(r2.others).toEqual([]);
  });
  it('the bench (focus levels, HISTORY.md 0150 stage F): her pieces are not listed, nobody names her', () => {
    const caren = legend('c', { RES: 1, EFF: 1, HP: 1, 'DMG RED%': 1 });
    const total = legend('r', { RES: 3, EFF: 3, HP: 3, DEF: 2 });
    const on = (bench: string) => ({ ...ctx, focus: new Map([[CAREN, 'situ' as const], [RIN, 'situ' as const], [bench, 'bench' as const]]) });
    const rowsOf = (c: typeof ctx) => transistoneRows(c, poolView(c, world(total, caren)), ROSTER);
    expect(rowsOf(on(RIN)).some((x) => x.hero === RIN)).toBe(false);
    expect(rowsOf(on(CAREN)).find((x) => x.hero === RIN)!.others).toEqual([]);
    // the result on the game's screen of a bench wearer's piece is still judged; the hint names no bench hero
    const junk = legend('r', { RES: 3, EFF: 3, HP: 3, 'DMG RED%': 2 }), st = world(junk, caren), next = { RES: 3, EFF: 3, HP: 3, DEF: 2 };
    const out = (c: typeof ctx) => outcomeOf(c, poolView(c, st), ROSTER, RIN, junk, next, { mode: 'total' })!;
    expect(out(on(RIN)).give.map((g) => g.hero)).toEqual([CAREN]); // Rin on the bench: her piece is judged as before
    expect(out(on(CAREN)).give).toEqual([]);
  });
});
