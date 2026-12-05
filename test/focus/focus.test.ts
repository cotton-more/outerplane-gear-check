// Focus (HISTORY.md 0150, stage B): the fights a hero is filled into, the three levels with the core of 12 and the manual
// moves, the advice lines and their silence keys, and the manual level in the gear store (Core Fusion, roster removal,
// read, backup).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createIndex } from '@/game/data';
import type { Char, Dataset } from '@/game/data/types';
import { fightsOf, FOCUS_MODES, type Fights } from '@/features/focus/fights';
import { CORE_SIZE, dropsIfCore, levelsOf, swapOut, tierAt, type LevelInput, type Level } from '@/features/focus/levels';
import { adviceOf, quieten } from '@/features/focus/advice';
import { dropChar, focusOf, setFocus, undoDrop, type GearStore } from '@/features/gear/model/gear';
import { normalizeStored, switchFusion } from '@/features/gear/model/fusion';
import { loadGear, readsWhole, unfuseChar } from '@/features/gear/store/gearStore';
import { ownOf, fillFrom, teamsAt, topStage } from '@/game/boss/fill';

const D: Dataset = JSON.parse(readFileSync(new URL('../fixtures/data.json', import.meta.url), 'utf8'));
const idx = createIndex(D);
const NOW = Date.parse('2026-12-03T12:00:00Z');

describe('fights: guide teams filled from the roster', () => {
  const B = D.bosses!;
  const counted = B.b.filter((b) => FOCUS_MODES.includes(b.mode) && b.teams?.length);
  const roster = D.chars.filter((c) => !c.fusionOf).map((c) => c.id); // everyone (no Core Fusion)

  it('only the four modes of «Команда»; every fight counts its best team, each hero once', () => {
    const f = fightsOf(B, roster, idx.FUSED);
    expect(f.total).toBe(counted.length);
    expect(B.b.some((b) => !FOCUS_MODES.includes(b.mode) && b.teams?.length)).toBe(true); // wb / ie exist and are skipped
    const sum = [...f.of.values()].reduce((n, h) => n + h.fights, 0);
    // the team that fills the largest share of its spots (have / of), the first on a tie
    const own = ownOf(new Set(roster), idx.FUSED);
    const best = (b: (typeof counted)[number]) => teamsAt(b, topStage(B, b)).map((t) => fillFrom(t, own))
      .reduce<ReturnType<typeof fillFrom> | null>((x, f) => (!x || f.have / f.of > x.have / x.of ? f : x), null);
    expect(sum).toBe(counted.reduce((n, b) => n + (best(b)?.have ?? 0), 0));
    for (const h of f.of.values()) expect(h.listed).toBeGreaterThanOrEqual(h.fights > 0 ? 1 : 0);
    for (const h of f.of.values()) expect(h.listed).toBeLessThanOrEqual(counted.length);
  });

  it('nobody in the roster — no fights; the same input — the same object (memo)', () => {
    expect(fightsOf(B, [], idx.FUSED).of.size).toBe(0);
    const a = fightsOf(B, roster, idx.FUSED);
    expect(fightsOf(B, [...roster].reverse(), idx.FUSED)).toBe(a);
  });

  it('a Core Fusion stands in for its base hero (and takes the spots guides give the Core Fusion itself)', () => {
    const [base, cf] = Object.entries(idx.FUSED).find(([b]) => fightsOf(B, roster, idx.FUSED).of.get(b)?.fights)!;
    const withCf = roster.map((id) => (id === base ? cf : id));
    const was = fightsOf(B, roster, idx.FUSED).of.get(base)!, now = fightsOf(B, withCf, idx.FUSED).of.get(cf)!;
    expect(now.fights).toBeGreaterThanOrEqual(was.fights);
    expect(now.listed).toBeGreaterThanOrEqual(was.listed);
    expect(fightsOf(B, withCf, idx.FUSED).of.has(base)).toBe(false);
  });
});

// synthetic heroes: h01…h20, fights and tiers set by hand
const hero = (n: number, x: Partial<Char> = {}): Char => ({ ...D.chars[0], id: `h${String(n).padStart(2, '0')}`, name: `H${n}`, rarity: 3, rank: 'A', rankT: undefined, since: undefined, rankUp: undefined, ...x });
function input(spec: [n: number, fights: number, x?: Partial<Char>, listed?: number][], manual: Record<string, Level> = {}, stars: Record<string, number> = {}): LevelInput {
  const chars = Object.fromEntries(spec.map(([n, , x]) => { const c = hero(n, x); return [c.id, c]; }));
  const of = new Map(spec.map(([n, fights, , listed]) => [hero(n).id, { fights, listed: listed ?? fights }]));
  const fights: Fights = { of, total: 45 };
  return { chars, roster: Object.keys(chars), stars, fights, manual, now: NOW };
}
const ids = (xs: readonly string[]) => xs.map((id) => Number(id.slice(1)));
// 14 fighters with 20…7 fights, one with none, one new without fights
const BASE: [number, number, Partial<Char>?][] = [
  ...Array.from({ length: 14 }, (_, i) => [i + 1, 20 - i] as [number, number]),
  [15, 0], [16, 0, { since: '2026-10-06', rank: 'S' }],
];

describe('levels', () => {
  it('core = the 12 with most fights; the rest who fight or are new — situational; the others — bench', () => {
    const lv = levelsOf(input(BASE));
    expect(lv.core.length).toBe(CORE_SIZE);
    expect(ids(lv.core)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(['h13', 'h14', 'h15', 'h16'].map((id) => lv.of.get(id)!.level)).toEqual(['situ', 'situ', 'bench', 'situ']);
    expect(lv.of.get('h16')!.fresh).toBe(true);
    expect(lv.pushed).toEqual([]);
    expect(lv.of.get('h01')).toMatchObject({ level: 'core', auto: 'core', fights: 20, place: 0, tier: 'A' });
    expect(lv.of.get('h15')!.place).toBeNull();
  });

  it('ties: the tier at the hero\'s ★ (rankT), then listed, then id', () => {
    const lv = levelsOf(input([
      [1, 5, { rank: 'S', rankT: ['A', 'A', 'A', 'A', 'S', 'S'] }], // ★4 (stored) → A
      [2, 5, { rank: 'B' }], [3, 5, { rank: 'A' }, 9], [4, 5, { rank: 'A' }, 3], [5, 5, { rank: 'A' }, 3],
    ], {}, { h01: 4 }));
    expect(ids(lv.order)).toEqual([3, 1, 4, 5, 2]); // A: listed 9 first; h01 A (★4) listed 5; h04/h05 by id; B last
    const at5 = levelsOf({ ...input([[1, 5, { rank: 'S', rankT: ['A', 'A', 'A', 'A', 'S', 'S'] }], [3, 5, { rank: 'A' }, 9]]), stars: { h01: 5 } });
    expect(ids(at5.order)).toEqual([1, 3]);
  });

  it('tierAt: rankT by ★, the minimum ★ when not set, else rank', () => {
    const c = hero(1, { rank: 'S', rankT: ['B', 'B', 'B', 'A', 'S', 'S'] });
    expect([tierAt(c), tierAt(c, 4), tierAt(c, 6), tierAt(hero(2, { rank: 'C' }), 6), tierAt(hero(3, { rank: null }))]).toEqual(['B', 'A', 'S', 'C', null]);
  });

  it('a hero moved into the core pushes out the last automatic one, named in pushed', () => {
    const inp = input(BASE, { h15: 'core' });
    const lv = levelsOf(inp);
    expect(ids(lv.core)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 15]);
    expect(lv.pushed).toEqual(['h12']);
    expect(lv.of.get('h12')).toMatchObject({ level: 'situ', auto: 'core' });
    expect(lv.of.get('h15')).toMatchObject({ level: 'core', auto: 'bench', manual: 'core' });
    expect(dropsIfCore(input(BASE), 'h15')).toEqual(['h12']);
    expect(dropsIfCore(input(BASE), 'h03')).toEqual([]); // in already
  });

  it('a hero moved out lets the next one in; a manual bench or situational level wins', () => {
    const lv = levelsOf(input(BASE, { h02: 'bench', h05: 'situ', h13: 'bench' }));
    // h13 benched, so h14 is the 11th; the 12th place goes to the best non-fighter by tier: h16 (S, new)
    expect(ids(lv.core)).toEqual([1, 3, 4, 6, 7, 8, 9, 10, 11, 12, 14, 16]);
    expect(lv.core.length).toBe(CORE_SIZE);
    expect(['h02', 'h05', 'h13'].map((id) => lv.of.get(id)!.level)).toEqual(['bench', 'situ', 'bench']);
    expect(lv.pushed).toEqual([]);
  });

  it('more manual core heroes than 12 — the first ones by the automatic order stay; the rest fall back', () => {
    const many = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [`h${String(i + 3).padStart(2, '0')}`, 'core' as Level]));
    const lv = levelsOf(input(BASE, many));
    expect(lv.core.length).toBe(CORE_SIZE);
    expect(ids(lv.core)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(lv.of.get('h16')).toMatchObject({ level: 'situ', manual: 'core' }); // new, over the cap
    expect(lv.of.get('h15')).toMatchObject({ level: 'bench', manual: 'core' });
  });

  it('new = first seen within 120 days; tier raised within 28 days', () => {
    const lv = levelsOf(input([
      [1, 0, { since: '2026-08-06' }], [2, 0, { since: '2026-08-04' }],
      [3, 1, { rankUp: ['B', 'A', '2026-11-06'] }], [4, 1, { rankUp: ['B', 'A', '2026-11-04'] }],
    ]));
    expect(['h01', 'h02'].map((id) => lv.of.get(id)!.fresh)).toEqual([true, false]); // (a roster this small is all core)
    expect([lv.of.get('h03')!.raised, lv.of.get('h04')!.raised]).toEqual([['B', 'A', '2026-11-06'], undefined]);
  });

  it('unknown or malformed manual values and heroes outside the data are ignored', () => {
    const inp = input(BASE, { h01: 'nope' as Level });
    const lv = levelsOf({ ...inp, roster: [...inp.roster, 'ghost'] });
    expect(lv.of.get('h01')!.manual).toBeUndefined();
    expect(lv.of.has('ghost')).toBe(false);
  });
});

describe('levels: small roster, no guides, full of hand picks', () => {
  const small: [number, number, Partial<Char>?, number?][] = [
    ...[1, 2, 3, 4, 5].map((n) => [n, 10 - n] as [number, number]),
    [6, 0, { rank: 'B' }], [7, 0, { rank: 'S' }], [8, 0, { rank: 'D' }], [9, 0, { rank: 'A' }], [10, 0, { rank: 'C' }],
    [11, 0, { rank: 'A' }], [12, 0, { rank: 'E' }], [13, 0, { rank: 'S' }], [14, 0, { rank: 'B' }], [15, 0, { rank: 'D' }],
  ];
  // early game (owner 2026-12-04, PLAN §3 option 1): 5 fighters — the core is padded by tier, so no automatic bench
  it('the core is 12 anyway: the fighters, then the best of the rest by tier; under 12 fighters the others are situational', () => {
    const lv = levelsOf(input(small));
    expect(lv.known).toBe(true);
    expect(lv.bench).toBe(false);
    expect(lv.core.length).toBe(CORE_SIZE);
    expect(ids(lv.core)).toEqual([1, 2, 3, 4, 5, 7, 13, 9, 11, 6, 14, 10]); // S S A A B B C by tier, then id
    expect(lv.of.get('h07')).toMatchObject({ level: 'core', auto: 'core', place: null });
    expect(['h08', 'h12', 'h15'].map((id) => lv.of.get(id)!.level)).toEqual(['situ', 'situ', 'situ']);
    expect(['h08', 'h12', 'h15'].map((id) => lv.of.get(id)!.auto)).toEqual(['situ', 'situ', 'situ']);
    expect(ids(lv.order)).toEqual([1, 2, 3, 4, 5]);
    expect(lv.pushed).toEqual([]);
    // a hand move to the bench stands
    expect(levelsOf(input(small, { h08: 'bench' })).of.get('h08')).toMatchObject({ level: 'bench', auto: 'situ' });
  });

  it('12 fighters: the automatic bench is on — a non-fighter outside the core is bench', () => {
    const twelve: typeof small = [...Array.from({ length: 12 }, (_, i): (typeof small)[number] => [i + 1, 12 - i]), [13, 0, { rank: 'S' }], [14, 0, { rank: 'B' }]];
    const lv = levelsOf(input(twelve));
    expect(lv.bench).toBe(true);
    expect(ids(lv.core)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(['h13', 'h14'].map((id) => lv.of.get(id)!.level)).toEqual(['bench', 'bench']);
    // one fighter fewer: no bench, the best non-fighter by tier fills the core
    const eleven = levelsOf(input(twelve.slice(1)));
    expect(eleven.bench).toBe(false);
    expect(eleven.of.get('h13')!.level).toBe('core');
    expect(eleven.of.get('h14')!.level).toBe('situ');
  });

  it('no guide data: known is false, no automatic core, no bench; hand moves stand', () => {
    const base = input(small, { h08: 'core', h09: 'bench', h10: 'situ' });
    const lv = levelsOf({ ...base, fights: { of: new Map(), total: 0 } });
    expect(lv.known).toBe(false);
    expect(lv.core).toEqual(['h08']);
    expect(lv.pushed).toEqual([]);
    expect(lv.of.get('h08')).toMatchObject({ level: 'core', auto: 'situ' });
    expect(['h09', 'h10', 'h01', 'h15'].map((id) => lv.of.get(id)!.level)).toEqual(['bench', 'situ', 'situ', 'situ']);
    expect([...lv.of.values()].every((h) => h.auto === 'situ')).toBe(true);
  });

  it('twelve hand picks: a 13th gets null, swapOut names the weakest pick, and after the swap she is core', () => {
    const picks = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`h${String(i + 3).padStart(2, '0')}`, 'core' as Level]));
    const inp = input(BASE, picks);
    expect(ids(levelsOf(inp).core)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(dropsIfCore(inp, 'h01')).toBeNull();
    expect(dropsIfCore(inp, 'h15')).toBeNull();
    expect(dropsIfCore(inp, 'h03')).toEqual([]);
    expect(swapOut(inp)).toBe('h14'); // the fewest fights (7)
    expect(swapOut(input(BASE, { h15: 'core' }))).toBeNull();
    const { h14: _gone, ...left } = picks;
    const after = levelsOf({ ...inp, manual: { ...left, h15: 'core' } });
    expect(after.of.get('h15')).toMatchObject({ level: 'core', manual: 'core' });
    expect(after.of.get('h14')!.level).toBe('situ');
    expect(after.core.length).toBe(CORE_SIZE);
  });
});

describe('advice', () => {
  const spec: [number, number, Partial<Char>?, number?][] = [
    ...BASE.slice(0, 14),
    [15, 0, { rank: 'D' }], [16, 0, { since: '2026-10-06', rank: 'S' }, 0], [17, 0, { since: '2026-10-06', rank: 'A' }, 2],
    [18, 1, { rankUp: ['B', 'A', '2026-11-18'] }], [19, 1, { rank: 'S' }], [20, 2, { rank: 'S' }], [21, 0, { rank: 'S' }],
  ];
  it('weak for a hand-picked core hero the data don\'t back; fresh, raised, strong outside the core', () => {
    const lv = levelsOf(input(spec, { h15: 'core', h21: 'bench' }));
    const a = adviceOf(lv, new Set(), (id) => (id === 'h15' ? { id: 'h12', gain: 7.5 } : null));
    // core first, then by the automatic order (h19 tier S before h18 tier A, both 1 fight), no fights last
    expect(a.map((x) => [x.id, x.kind])).toEqual([['h15', 'weak'], ['h19', 'strong'], ['h18', 'raised'], ['h16', 'fresh']]);
    expect(a[0]).toMatchObject({ fights: 0, tier: 'D', to: { id: 'h12', gain: 7.5 }, key: 'weak:h15:D|0' });
    // h17 is new but a guide lists her; h20 has 2 fights; h21 was benched by hand — no line
    expect(a[2]).toMatchObject({ raised: ['B', 'A', '2026-11-18'], key: 'raised:h18:B>A@2026-11-18' });
  });

  it('no weak line for a hand pick the guides put in the core anyway (N3)', () => {
    // twelve fighters, the last with 1 fight and tier D: she is core by the data, so her hand pick says nothing
    const twelve: [number, number, Partial<Char>?][] = [...Array.from({ length: 11 }, (_, i) => [i + 1, 20 - i] as [number, number]), [12, 1, { rank: 'D' }]];
    const lv = levelsOf(input(twelve, { h12: 'core' }));
    expect(lv.of.get('h12')).toMatchObject({ level: 'core', auto: 'core', manual: 'core' });
    expect(adviceOf(lv).map((x) => x.id)).not.toContain('h12');
  });

  it('a new tier-S hero with 1 fight that a guide lists (2) gets «strong»; the raised key carries the overall tiers', () => {
    const lv = levelsOf(input([...BASE.slice(0, 14), [17, 1, { since: '2026-10-06', rank: 'S' }, 2], [18, 1, { rank: 'B', rankUp: ['C', 'B', '2026-11-20'] }]]));
    const a = adviceOf(lv);
    expect(a.map((x) => [x.id, x.kind])).toEqual([['h17', 'strong'], ['h18', 'raised']]);
    expect(a[1]).toMatchObject({ raised: ['C', 'B', '2026-11-20'], key: 'raised:h18:C>B@2026-11-20' });
  });

  it('«Оставить как есть» silences a line until its numbers change', () => {
    const lv = levelsOf(input(spec, { h15: 'core' }));
    const quiet = quieten(new Set(), 'weak:h15:D|0');
    expect(adviceOf(lv, quiet).map((x) => x.id)).not.toContain('h15');
    const later = levelsOf(input(spec.map((x) => (x[0] === 15 ? [15, 1, { rank: 'D' }] : x)), { h15: 'core' }));
    expect(adviceOf(later, quiet).map((x) => x.key)).toContain('weak:h15:D|1');
  });

  it('quieten keeps the newest keys, no repeats', () => {
    let q = new Set<string>();
    for (let i = 0; i < 205; i++) q = quieten(q, `k${i}`);
    q = quieten(q, 'k10');
    expect(q.size).toBe(200);
    expect([...q].at(-1)).toBe('k10');
    expect([q.has('k4'), q.has('k5')]).toEqual([false, true]);
  });
});

describe('the manual level in the store', () => {
  const name = (n: string) => D.chars.find((c) => c.name === n)!.id;
  const [X, CF, CAREN, KAPPA] = [name('Eternal'), name('Core Fusion Eternal'), name('Caren'), name('Kappa')];
  const empty: GearStore = { v: 3, seq: 0, pieces: {}, pools: {}, btx: true };

  it('setFocus: set, change, back to automatic; junk is ignored', () => {
    const a = setFocus(empty, CAREN, 'core');
    expect(focusOf(a, CAREN)).toBe('core');
    expect(setFocus(a, CAREN, 'core')).toBe(a);
    expect(setFocus(a, CAREN, 'x' as Level)).toBe(a);
    expect('focus' in setFocus(a, CAREN, null)).toBe(false);
  });

  it('removing a hero drops the level; «Вернуть» brings it back', () => {
    const st = setFocus(setFocus(empty, CAREN, 'bench'), KAPPA, 'core');
    const r = dropChar(st, CAREN);
    expect([r.st.focus, r.dropped.focus]).toEqual([{ [KAPPA]: 'core' }, 'bench']);
    expect(undoDrop(r.st, r.dropped).focus).toEqual({ [KAPPA]: 'core', [CAREN]: 'bench' });
  });

  it('Core Fusion takes X\'s level (normalisation and the switch); «Вернуть» gives it back', () => {
    const st = setFocus(empty, X, 'core');
    const n = normalizeStored(idx, [X, CF], st);
    expect([n.st.focus, n.fixes[0].focus]).toEqual([{ [CF]: 'core' }, 'core']);
    const sw = switchFusion(idx, [X], st, CF)!;
    expect(sw.st.focus).toEqual({ [CF]: 'core' });
    expect(unfuseChar(sw.st, sw.from, sw.to, sw).focus).toEqual({ [X]: 'core' });
  });

  it('a hero outside the roster has no level (cleared); a bad value is dropped and the read is not whole', () => {
    const n = normalizeStored(idx, [CAREN], setFocus(setFocus(empty, CAREN, 'situ'), KAPPA, 'core'));
    expect([n.st.focus, n.cleared]).toEqual([{ [CAREN]: 'situ' }, [KAPPA]]);
    const raw = { ...empty, focus: { [CAREN]: 'core', [KAPPA]: 'top' } };
    expect(loadGear(raw, idx, [CAREN, KAPPA]).st.focus).toEqual({ [CAREN]: 'core' });
    expect(readsWhole(raw, idx)).toBe(false);
    expect(readsWhole({ ...empty, focus: { [CAREN]: 'core' } }, idx)).toBe(true);
  });
});
