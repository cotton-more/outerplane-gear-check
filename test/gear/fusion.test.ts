// Core Fusion (features/gear/model/fusion, правила владельца 2026-09-30): нормализация {ростер, хранилище} — есть X и Core Fusion X,
// остаётся CF; вещи X переходят к CF, если у CF пусто, иначе убраны (общие записи остаются у других); окно перехода
// в обе стороны и его «Вернуть»; загрузка v1, v2 и v3 и код копии — через ту же нормализацию.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createIndex } from '@/game/data';
import type { Dataset } from '@/game/data/types';
import { dropChar, effCal, hasEe, levelOf, setCrit, setEe, setEff, setLevel, setStars, undoDrop, updateIn, type GearStore, type Piece } from '@/features/gear/model/gear';
import { buildKey } from '@/game/build/variants';
import { removeFrom } from '@/features/gear/pool';
import { normalizeFusion, normalizeStored, replacedX, switchFusion } from '@/features/gear/model/fusion';
import { makeCtx } from '@/game/context';
import { evaluate } from '@/features/eval/verdict/evaluate';
import { encodeGear, loadGear, readsWhole, unfuseChar } from '@/features/gear/store/gearStore';

const D: Dataset = JSON.parse(readFileSync(new URL('../fixtures/data.json', import.meta.url), 'utf8'));
const idx = createIndex(D);
const id = (name: string) => D.chars.find((c) => c.name === name)!.id;
const [X, CF, CAREN, KAPPA] = [id('Eternal'), id('Core Fusion Eternal'), id('Caren'), id('Kappa')];
const speed = D.sets.find((s) => s.short === 'Speed')!.id;
const P = (pid: string, slot: Piece['slot'] = 'helmet'): Piece =>
  ({ id: pid, slot, grade: 'unique', setId: speed, itemKey: null, main: null, yellow: { SPD: 1 }, lit: { SPD: 1 }, bt: null, at: '' });
const v2 = (pools: Record<string, string[]>, extra: Partial<GearStore> = {}): GearStore => {
  const ids = [...new Set(Object.values(pools).flat())];
  return { v: 3, seq: ids.length, pieces: Object.fromEntries(ids.map((pid) => [pid, P(pid)])), pools, ...extra };
};
const v1 = (builds: Record<string, Record<string, string>>) => {
  const slots = new Map(Object.values(builds).flatMap((b) => Object.entries(b).map(([slot, pid]) => [pid, slot as Piece['slot']] as const)));
  return {
    v: 1, seq: slots.size, pieces: Object.fromEntries([...slots].map(([pid, slot]) => [pid, P(pid, slot)])),
    builds: Object.fromEntries(Object.entries(builds).map(([k, b]) => [k, { slots: b, at: '' }])),
  };
};

describe('нормализация: есть X и Core Fusion X — остаётся Core Fusion', () => {
  it('оба в ростере, вещей нет — в ростере Core Fusion на месте X', () => {
    const r = normalizeFusion(idx, [CAREN, X, KAPPA, CF], v2({}));
    expect(r.roster).toEqual([CAREN, KAPPA, CF]);
    expect(r.fixes).toEqual([{ base: X, fusion: CF, kind: 'none', ids: [] }]);
  });

  it('X в ростере, у Core Fusion вещи, его в ростере нет — Core Fusion встаёт на место X', () => {
    const r = normalizeFusion(idx, [CAREN, X], v2({ [CF]: ['p1'] }));
    expect(r.roster).toEqual([CAREN, CF]);
  });

  it('вещи у обоих — у Core Fusion свои как были, вещи X убраны из его пула и стёрты', () => {
    const r = normalizeFusion(idx, [CF], v2({ [X]: ['p1', 'p2'], [CF]: ['p3'] }));
    expect(r.st.pools).toEqual({ [CF]: ['p3'] });
    expect(Object.keys(r.st.pieces)).toEqual(['p3']);
    expect(r.fixes).toEqual([{ base: X, fusion: CF, kind: 'removed', ids: ['p1', 'p2'] }]);
  });

  it('вещи только у X, Core Fusion в ростере — вещи переходят к Core Fusion, записи те же', () => {
    const st = v2({ [X]: ['p1', 'p2'] });
    const r = normalizeFusion(idx, [X, CF], st);
    expect(r.st.pools).toEqual({ [CF]: ['p1', 'p2'] });
    expect(r.st.pieces).toEqual(st.pieces);
    expect(r.roster).toEqual([CF]);
    expect(r.fixes[0].kind).toBe('moved');
  });

  it('общая запись: вещь X, которая есть и у Core Fusion или у другого, остаётся у них; только своя X — стёрта', () => {
    const r = normalizeFusion(idx, [CF], v2({ [X]: ['p1', 'p2', 'p3'], [CF]: ['p1'], [KAPPA]: ['p2'] }));
    expect(r.st.pools).toEqual({ [CF]: ['p1'], [KAPPA]: ['p2'] });
    expect(Object.keys(r.st.pieces).sort()).toEqual(['p1', 'p2']);
  });

  // сам normalizeFusion ростер не трогает; Core Fusion в ростер добавит normalizeStored (Р16, ниже)
  it('оба только с вещами, в ростере никого из них — ростер не трогаем', () => {
    const r = normalizeFusion(idx, [CAREN], v2({ [X]: ['p1'], [CF]: ['p2'] }));
    expect(r.roster).toEqual([CAREN]);
  });

  // PLAN Д9: builds differ, so the pin doesn't go to CF; owner 2026-10-12: X keeps nothing — the pin is lifted (fix.pin for «Вернуть»)
  it('закрепление X не переносится к Core Fusion и снимается с X', () => {
    const st = v2({ [X]: ['p1'] }, { pin: { [X]: buildKey(X, 'Speed') } });
    const r = normalizeFusion(idx, [CF], st);
    expect({ pools: r.st.pools, pin: r.st.pin, fix: r.fixes[0].pin }).toEqual({ pools: { [CF]: ['p1'] }, pin: undefined, fix: buildKey(X, 'Speed') });
  });

  it('конфликта нет — то же хранилище (без записи), тот же ростер', () => {
    const st = v2({ [CF]: ['p1'], [CAREN]: ['p2'] });
    const r = normalizeFusion(idx, [CF, CAREN], st);
    expect(r.st).toBe(st);
    expect(r.roster).toEqual([CF, CAREN]);
    expect(r.fixes).toEqual([]);
  });

  it('повторная нормализация ничего не меняет', () => {
    const once = normalizeFusion(idx, [X, CF], v2({ [X]: ['p1'], [CF]: ['p2'] }));
    const twice = normalizeFusion(idx, once.roster, once.st);
    expect(twice.fixes).toEqual([]);
    expect(twice.st).toBe(once.st);
  });
});

// Р16 (владелец 2026-09-30): вещи есть только у героев ростера — каждый с вещами попадает в ростер, потом правило Core Fusion
describe('normalizeStored: все с вещами — в ростере, затем Core Fusion', () => {
  it('персонаж с вещами вне ростера — в конец ростера, added', () => {
    const r = normalizeStored(idx, [CAREN], v2({ [KAPPA]: ['p1'] }));
    expect({ roster: r.roster, added: r.added }).toEqual({ roster: [CAREN, KAPPA], added: [KAPPA] });
  });

  it('X и Core Fusion оба с вещами, никого в ростере — в ростере Core Fusion, вещи X убраны', () => {
    const r = normalizeStored(idx, [CAREN], v2({ [X]: ['p1'], [CF]: ['p2'] }));
    expect({ roster: r.roster, pools: r.st.pools, pieces: Object.keys(r.st.pieces) }).toEqual({ roster: [CAREN, CF], pools: { [CF]: ['p2'] }, pieces: ['p2'] });
  });

  it('только X с вещами вне ростера, Core Fusion в ростере без вещей — вещи X к Core Fusion, X в ростер не попадает', () => {
    const r = normalizeStored(idx, [CF], v2({ [X]: ['p1'] }));
    expect({ roster: r.roster, pools: r.st.pools, added: r.added }).toEqual({ roster: [CF], pools: { [CF]: ['p1'] }, added: [] });
  });

  it('незнакомый id с вещами (герой пропал из данных) в ростер не добавляется, его пул на месте', () => {
    const r = normalizeStored(idx, [CAREN], v2({ gone: ['p1'] }));
    expect({ roster: r.roster, pools: r.st.pools }).toEqual({ roster: [CAREN], pools: { gone: ['p1'] } });
  });

  it('все с вещами уже в ростере — ничего не поменялось', () => {
    const st = v2({ [CAREN]: ['p1'] });
    const r = normalizeStored(idx, [CAREN, KAPPA], st);
    expect({ st: r.st === st, roster: r.roster, fixes: r.fixes, added: r.added }).toEqual({ st: true, roster: [CAREN, KAPPA], fixes: [], added: [] });
  });
  // owner 2026-10-12: a hero out of the roster has no data — pin, N and ★ go; an unknown id keeps everything
  it('pin, N и ★ героя не из ростера убираются (cleared); незнакомый id — всё на месте', () => {
    const st = v2({ [CAREN]: ['p1'] }, {
      pin: { [KAPPA]: 'k', gone: 'g' }, crit: { [KAPPA]: 50, [CAREN]: 80 }, stars: { [KAPPA]: 4, gone: 3, [CF]: 5 },
    });
    const r = normalizeStored(idx, [CAREN, CF], st);
    expect({ pin: r.st.pin, crit: r.st.crit, stars: r.st.stars, cleared: r.cleared }).toEqual({
      pin: { gone: 'g' }, crit: { [CAREN]: 80 }, stars: { gone: 3, [CF]: 5 }, cleared: [KAPPA],
    });
    expect(normalizeStored(idx, [CAREN, CF], r.st).st).toBe(r.st); // nothing more to clear
  });

  it('X не в ростере — его pin, N и ★ убираются; поля без записей исчезают', () => {
    const r = normalizeStored(idx, [CAREN], v2({ [CAREN]: ['p1'] }, { pin: { [X]: 'x' }, crit: { [X]: 70 }, stars: { [X]: 4 } }));
    expect([r.cleared, 'pin' in r.st, 'crit' in r.st, 'stars' in r.st]).toEqual([[X], false, false, false]);
  });
});

// Р16: «Да, убрать» в окне снятия звезды и его «Вернуть»
describe('dropChar / undoDrop', () => {
  const st = () => v2({ [KAPPA]: ['p2'], [CAREN]: ['p1', 'p2'] }, { pin: { [CAREN]: buildKey(CAREN, 'Speed'), [KAPPA]: buildKey(KAPPA, 'Speed') } });

  it('пул и закрепление героя уходят; общая запись и закрепление другого остаются', () => {
    const r = dropChar(st(), CAREN);
    expect({ pools: r.st.pools, pieces: Object.keys(r.st.pieces), pin: r.st.pin })
      .toEqual({ pools: { [KAPPA]: ['p2'] }, pieces: ['p2'], pin: { [KAPPA]: buildKey(KAPPA, 'Speed') } });
  });

  it('«Вернуть» — как было, и пул на прежнем месте', () => {
    const before = st();
    const r = dropChar(before, CAREN);
    const back = undoDrop(r.st, r.dropped);
    expect({ back, order: Object.keys(back.pools) }).toEqual({ back: before, order: [KAPPA, CAREN] });
  });

  it('«Вернуть», когда герою за эти секунды дали новую вещь — прежние на месте, новая после них', () => {
    const r = dropChar(st(), CAREN);
    const later = { ...r.st, seq: 3, pieces: { ...r.st.pieces, p3: P('p3') }, pools: { ...r.st.pools, [CAREN]: ['p3'] } };
    expect(undoDrop(later, r.dropped).pools[CAREN]).toEqual(['p1', 'p2', 'p3']);
  });
});

// Р17: запись при загрузке — только если чтение ничего не отбросило
describe('readsWhole', () => {
  it('чистый v3 — да; счётчик seq ниже номеров вещей и незнакомое поле верхнего уровня — не потеря', () => {
    expect([readsWhole(v2({ [CAREN]: ['p1'] }), idx), readsWhole({ ...v2({ [CAREN]: ['p1'] }), seq: 0, extra: { a: 1 } }, idx)]).toEqual([true, true]);
  });

  it('саб не из данных, пул с чужим id — отброшено', () => {
    const st = v2({ [CAREN]: ['p1'] });
    expect([
      readsWhole({ ...st, pieces: { p1: { ...P('p1'), yellow: { SPD: 1, NEWSUB: 2 } } } }, idx),
      readsWhole({ ...st, pools: { [CAREN]: ['p1', 'p9'] } }, idx),
    ]).toEqual([false, false]);
  });

  it('нет данных — нечего терять; мусор и v1 с вещью не в билде — отброшено; чистый v1 — да', () => {
    const clean = v1({ [buildKey(CAREN, 'Speed')]: { helmet: 'p1' } });
    expect([readsWhole(null, idx), readsWhole({ foo: 1 }, idx), readsWhole({ ...clean, pieces: { ...clean.pieces, p7: P('p7') } }, idx), readsWhole(clean, idx)])
      .toEqual([true, false, false, true]);
  });
});

describe('кто неактивен', () => {
  it('Core Fusion в ростере или с вещами — X неактивен; X в ростере или с вещами — Core Fusion неактивен; нет обоих — все активны', () => {
    expect([...replacedX(idx, [CF], {})]).toEqual([[X, CF]]);
    expect([...replacedX(idx, [], { [CF]: ['p1'] })]).toEqual([[X, CF]]);
    expect([...replacedX(idx, [X], { [X]: ['p1'] })]).toEqual([[CF, X]]);
    expect([...replacedX(idx, [X], {})]).toEqual([[CF, X]]);
    expect([...replacedX(idx, [], {})]).toEqual([]);
  });
});

describe('неактивный X — не кандидат вердикта', () => {
  const settings = { rosterOnly: false, stage: 'grow' as const, lv120: false, quirks: true };
  const item = { slot: 'helmet' as const, grade: 'unique' as const, setId: speed, itemKey: null, main: null, subs: { SPD: 2, CHC: 2, CHD: 2 } };
  const rowsOf = (off: Map<string, string>, roster: string[], rosterOnly: boolean) =>
    evaluate(makeCtx(idx, { ...settings, rosterOnly }, new Set(roster), undefined, off), item).sections.flatMap((x) => x.rows.map((r) => r.c.id));

  it('без «только мои»: X нет ни в одном разделе, Core Fusion — есть', () => {
    const ids = rowsOf(new Map([[X, CF]]), [CF], false);
    expect({ x: ids.includes(X), cf: ids.includes(CF) }).toEqual({ x: false, cf: true });
  });

  it('с «только мои»: X нет и среди «не в ростере»', () => {
    expect(rowsOf(new Map([[X, CF]]), [CF, CAREN], true)).not.toContain(X);
  });

  it('нет Core Fusion — X кандидат, как раньше', () => {
    expect(rowsOf(new Map(), [], false)).toContain(X);
  });
});

describe('окно перехода', () => {
  it('«Да, Core Fusion X»: Core Fusion на месте X, вещи X — у него; «Вернуть» — как было', () => {
    const st = v2({ [X]: ['p1'], [CAREN]: ['p2'] });
    const sw = switchFusion(idx, [CAREN, X], st, CF)!;
    expect(sw.roster).toEqual([CAREN, CF]);
    expect(sw.st.pools).toEqual({ [CAREN]: ['p2'], [CF]: ['p1'] });
    expect(unfuseChar(sw.st, sw.from, sw.to, sw).pools).toEqual(st.pools);
  });

  it('«Да, X»: X в ростере, Core Fusion нет, вещи Core Fusion — у X; «Вернуть» — как было', () => {
    const st = v2({ [CF]: ['p1', 'p2'] });
    const sw = switchFusion(idx, [CF, KAPPA], st, X)!;
    expect(sw.roster).toEqual([X, KAPPA]);
    expect(sw.st.pools).toEqual({ [X]: ['p1', 'p2'] });
    expect(unfuseChar(sw.st, sw.from, sw.to, sw).pools).toEqual(st.pools);
  });

  it('X только с вещами, не в ростере: Core Fusion добавлен в конец ростера', () => {
    const sw = switchFusion(idx, [CAREN], v2({ [X]: ['p1'] }), CF)!;
    expect(sw.roster).toEqual([CAREN, CF]);
  });

});

describe('загрузка и код: та же нормализация', () => {
  it('перенос v1: вещи только у X, в ростере X и Core Fusion — вещи у Core Fusion, в ростере он один', () => {
    const r = loadGear(v1({ [buildKey(X, 'Speed')]: { helmet: 'p1' } }), idx, [X, CF]);
    expect(r.st.pools).toEqual({ [CF]: ['p1'] });
    expect(r.roster).toEqual([CF]);
  });

  it('перенос v1: вещи у обоих — у Core Fusion его вещи, вещи X убраны', () => {
    const r = loadGear(v1({ [buildKey(X, 'Speed')]: { helmet: 'p1' }, [buildKey(CF, 'Speed')]: { helmet: 'p2' } }), idx, []);
    expect(r.st.pools).toEqual({ [CF]: ['p2'] });
    expect(Object.keys(r.st.pieces)).toEqual(['p2']);
  });

  it('перенос v1: одна запись в билдах X и Core Fusion — остаётся у Core Fusion', () => {
    const r = loadGear(v1({ [buildKey(X, 'Speed')]: { helmet: 'p1', armor: 'p2' }, [buildKey(CF, 'Speed')]: { helmet: 'p1' } }), idx, [CF]);
    expect({ pools: r.st.pools, pieces: Object.keys(r.st.pieces) }).toEqual({ pools: { [CF]: ['p1'] }, pieces: ['p1'] });
  });

  it('v3 с обоими — вещи X убраны; тот же код копии — тот же итог', () => {
    const raw = v2({ [X]: ['p1'], [CF]: ['p2'] });
    const r = loadGear(raw, idx, [X]);
    expect({ pools: r.st.pools, roster: r.roster }).toEqual({ pools: { [CF]: ['p2'] }, roster: [CF] });
    expect(loadGear(JSON.parse(JSON.stringify(raw)), idx, [X]).st).toEqual(r.st);
    expect(encodeGear(r.st).startsWith('OGC-GEAR2 ')).toBe(true);
  });
});

// «Надето», шаг 1: надетое X идёт за его вещами к Core Fusion X
describe('Core Fusion: надетое идёт за вещами', () => {
  const dressedX = (extra: Partial<GearStore> = {}) =>
    v2({ [X]: ['p1', 'p2'], ...extra.pools }, { worn: { [X]: { helmet: 'p1' }, ...extra.worn } });

  it('moved: у Core Fusion пусто — надетое X на нём, у X — нет', () => {
    const n = normalizeFusion(idx, [X, CF], dressedX());
    expect({ kind: n.fixes[0].kind, worn: n.st.worn }).toEqual({ kind: 'moved', worn: { [CF]: { helmet: 'p1' } } });
  });

  it('removed: у Core Fusion свои вещи — надетое X убрано, своё надетое Core Fusion — как было', () => {
    const st = dressedX({ pools: { [CF]: ['p3'] }, worn: { [CF]: { helmet: 'p3' } } });
    const n = normalizeFusion(idx, [X, CF], st);
    expect({ kind: n.fixes[0].kind, worn: n.st.worn }).toEqual({ kind: 'removed', worn: { [CF]: { helmet: 'p3' } } });
  });

  it('«Да, Core Fusion X»: надетое X — на Core Fusion; «Вернуть» — надетое снова на X', () => {
    const st = dressedX();
    const sw = switchFusion(idx, [X], st, CF)!;
    const back = unfuseChar(sw.st, sw.from, sw.to, sw);
    expect({ worn: sw.st.worn, back: back.worn }).toEqual({ worn: { [CF]: { helmet: 'p1' } }, back: st.worn });
  });

  it('переход, когда у Core Fusion свой надетый шлем: он остаётся; «Вернуть» — у X снова его шлем', () => {
    const st = dressedX({ pools: { [CF]: ['p3'] }, worn: { [CF]: { helmet: 'p3' } } });
    const sw = switchFusion(idx, [X, CF], st, CF)!;
    const back = unfuseChar(sw.st, sw.from, sw.to, sw);
    expect({ worn: sw.st.worn, back: back.worn }).toEqual({ worn: { [CF]: { helmet: 'p3' } }, back: { [X]: { helmet: 'p1' }, [CF]: { helmet: 'p3' } } });
  });

  it('«Вернуть» правила Core Fusion из App (moved, без снимка): надетое перешедших — снова на X', () => {
    const n = normalizeFusion(idx, [X, CF], dressedX());
    const f = n.fixes[0];
    expect(unfuseChar(n.st, f.base, f.fusion, { moved: f.ids, had: [] }).worn).toEqual({ [X]: { helmet: 'p1' } });
  });

  it('после перехода Core Fusion убрал свой надетый шлем: «Вернуть» — у X снова надет его шлем', () => {
    const st = dressedX({ pools: { [CF]: ['p3'] }, worn: { [CF]: { helmet: 'p3' } } });
    const sw = switchFusion(idx, [X, CF], st, CF)!;
    const gone = removeFrom(sw.st, CF, 'p3');
    expect(unfuseChar(gone, sw.from, sw.to, sw).worn).toEqual({ [X]: { helmet: 'p1' } });
  });

  // правка общей записи у Core Fusion — ему копия (новая вещь Core Fusion, остаётся у него и надета на нём); X
  // возвращается его прежняя запись — и надетой
  it('после перехода Core Fusion поправил общую надетую запись (копия): «Вернуть» — у X надета прежняя, у CF — копия', () => {
    const st = v2({ [X]: ['p1'], [CAREN]: ['p1'] }, { worn: { [X]: { helmet: 'p1' } } });
    const sw = switchFusion(idx, [X, CAREN], st, CF)!;
    const edited = updateIn(idx, sw.st, CF, 'p1', { lit: { SPD: 2 } });
    const back = unfuseChar(edited.st, sw.from, sw.to, sw);
    expect({ pools: back.pools, worn: back.worn })
      .toEqual({ pools: { [X]: ['p1'], [CAREN]: ['p1'], [CF]: [edited.id] }, worn: { [X]: { helmet: 'p1' }, [CF]: { helmet: edited.id } } });
  });
});

describe('Core Fusion: звёзды и N идут за вещами (Z7, PLAN 0190 §4.3; owner 2026-10-12), pin снимается', () => {
  const stars = (st: GearStore) => st.stars;
  it('нормализация: ★ X → CF, запись X уходит; пул, надетое, ★ — вместе', () => {
    const st = setStars(v2({ [X]: ['p1'] }), X, 5);
    const r = normalizeFusion(idx, [CF], st);
    expect([stars(r.st), r.fixes[0].stars]).toEqual([{ [CF]: 5 }, 5]);
  });
  it('нормализация: у X ★, вещей нет — ★ всё равно переходят (kind none)', () => {
    const r = normalizeFusion(idx, [X, CF], setStars(v2({}), X, 6));
    expect([r.st.stars, r.fixes[0].kind, r.fixes[0].stars]).toEqual([{ [CF]: 6 }, 'none', 6]);
  });
  it('нормализация: у CF уже ★6 — остаётся 6; запись X уходит; fix без stars', () => {
    const st = setStars(setStars(v2({ [X]: ['p1'] }), X, 4), CF, 6);
    const r = normalizeFusion(idx, [CF], st);
    expect([stars(r.st), r.fixes[0].stars]).toEqual([{ [CF]: 6 }, undefined]);
  });
  it('нормализация: у X нет ★ — поля нет; чужие ★ остаются', () => {
    const r = normalizeFusion(idx, [CF], v2({ [X]: ['p1'] }));
    expect('stars' in r.st).toBe(false);
    const other = normalizeFusion(idx, [CF], setStars(v2({ [X]: ['p1'] }), CAREN, 3));
    expect(other.st.stars).toEqual({ [CAREN]: 3 });
  });
  it('N — к CF вместе с ★; у CF свой N — остаётся он', () => {
    const st = setCrit(setStars(v2({ [X]: ['p1'] }), X, 5), X, 80);
    const r = normalizeFusion(idx, [CF], st);
    expect([r.st.crit, r.st.stars, r.fixes[0].crit]).toEqual([{ [CF]: 80 }, { [CF]: 5 }, 80]);
    const both = normalizeFusion(idx, [CF], setCrit(st, CF, 60));
    expect([both.st.crit, both.fixes[0].crit]).toEqual([{ [CF]: 60 }, undefined]);
  });
  it('окно перехода: N и pin X — к CF / сняты; «Вернуть» — N и pin снова у X', () => {
    const st = setCrit(v2({ [X]: ['p1'] }, { pin: { [X]: buildKey(X, 'Speed') } }), X, 70);
    const sw = switchFusion(idx, [X], st, CF)!;
    expect([sw.st.crit, sw.st.pin, sw.crit, sw.pin]).toEqual([{ [CF]: 70 }, undefined, 70, buildKey(X, 'Speed')]);
    const back = unfuseChar(sw.st, sw.from, sw.to, sw);
    expect([back.crit, back.pin]).toEqual([{ [X]: 70 }, { [X]: buildKey(X, 'Speed') }]);
  });
  it('окно перехода «Да, Core Fusion X»: ★ — к CF; «Вернуть» — к X; без вещей — тоже', () => {
    const st = setStars(v2({ [X]: ['p1'] }), X, 5);
    const sw = switchFusion(idx, [X], st, CF)!;
    expect(sw.st.stars).toEqual({ [CF]: 5 });
    expect(unfuseChar(sw.st, sw.from, sw.to, sw).stars).toEqual({ [X]: 5 });
    const bare = switchFusion(idx, [X], setStars(v2({}), X, 4), CF)!;
    expect([bare.st.stars, bare.stars]).toEqual([{ [CF]: 4 }, 4]);
    expect(unfuseChar(bare.st, bare.from, bare.to, bare).stars).toEqual({ [X]: 4 });
  });
  it('окно «Да, X»: ★ Core Fusion — к X', () => {
    const st = setStars(v2({ [CF]: ['p1'] }), CF, 6);
    expect(switchFusion(idx, [CF], st, X)!.st.stars).toEqual({ [X]: 6 });
  });
  it('«Вернуть»: ★ за эти секунды поменяли — не трогаем; у X успели задать новые — не трогаем', () => {
    const sw = switchFusion(idx, [X], setStars(v2({ [X]: ['p1'] }), X, 5), CF)!;
    expect(unfuseChar(setStars(sw.st, CF, 3), sw.from, sw.to, sw).stars).toEqual({ [CF]: 3 });
    expect(unfuseChar(setStars(sw.st, X, 2), sw.from, sw.to, sw).stars).toEqual({ [CF]: 5, [X]: 2 });
  });
  it('у CF уже есть ★: окно — запись X уходит, у CF как было; «Вернуть» ★ не возвращает', () => {
    const st = setStars(setStars(v2({ [X]: ['p1'] }), X, 4), CF, 6);
    const sw = switchFusion(idx, [X], st, CF)!;
    expect([sw.st.stars, sw.stars]).toEqual([{ [CF]: 6 }, undefined]);
  });
  it('загрузка и код: та же нормализация переносит ★', () => {
    const st = setStars(v2({ [X]: ['p1'] }), X, 5);
    expect(loadGear(st, idx, [X, CF]).st.stars).toEqual({ [CF]: 5 });
  });
});

// the typed stat-screen EFF (HISTORY.md 0200-boss Q3): stored like N and ★ — set / reset, drop and «Вернуть», Core Fusion moves it,
// a hero out of the roster loses it, the store reads it back
describe('эфф из игры (eff)', () => {
  const cal = { typed: 466, at: 233 };
  it('setEff: записать, то же — то же хранилище, «Сбросить» — поле уходит; мусор не пишется', () => {
    const st = setEff(v2({}), CAREN, cal);
    expect(effCal(st, CAREN)).toEqual(cal);
    expect(setEff(st, CAREN, { ...cal })).toBe(st);
    expect('eff' in setEff(st, CAREN, null)).toBe(false);
    for (const bad of [{ typed: 0, at: 233 }, { typed: 466, at: 10000 }, { typed: 46.5, at: 233 }]) expect(setEff(st, KAPPA, bad)).toBe(st);
  });
  it('dropChar снимает, undoDrop возвращает; за это время вписали заново — остаётся новое', () => {
    const st = setEff(v2({ [CAREN]: ['p1'] }), CAREN, cal);
    const r = dropChar(st, CAREN);
    expect([r.st.eff, r.dropped.eff]).toEqual([undefined, cal]);
    expect(undoDrop(r.st, r.dropped)).toEqual(st);
    expect(effCal(undoDrop(setEff(r.st, CAREN, { typed: 500, at: 250 }), r.dropped), CAREN)).toEqual({ typed: 500, at: 250 });
  });
  it('нормализация: к CF вместе с ★ и N; у CF свой — остаётся он', () => {
    const r = normalizeFusion(idx, [CF], setEff(v2({ [X]: ['p1'] }), X, cal));
    expect([r.st.eff, r.fixes[0].eff]).toEqual([{ [CF]: cal }, cal]);
    const both = normalizeFusion(idx, [CF], setEff(setEff(v2({ [X]: ['p1'] }), X, cal), CF, { typed: 400, at: 200 }));
    expect([both.st.eff, both.fixes[0].eff]).toEqual([{ [CF]: { typed: 400, at: 200 } }, undefined]);
  });
  it('окно перехода: к CF; «Вернуть» — снова у X', () => {
    const sw = switchFusion(idx, [X], setEff(v2({ [X]: ['p1'] }), X, cal), CF)!;
    expect([sw.st.eff, sw.eff]).toEqual([{ [CF]: cal }, cal]);
    expect(unfuseChar(sw.st, sw.from, sw.to, sw).eff).toEqual({ [X]: cal });
  });
  it('герой не из ростера — эфф убирается (cleared)', () => {
    const r = normalizeStored(idx, [CAREN], setEff(setEff(v2({ [CAREN]: ['p1'] }), KAPPA, cal), CAREN, cal));
    expect([r.st.eff, r.cleared]).toEqual([{ [CAREN]: cal }, [KAPPA]]);
  });
  it('хранилище: читается как было; мусор отброшен — «не целиком»', () => {
    const st = setEff(v2({ [CAREN]: ['p1'] }), CAREN, cal);
    const raw = JSON.parse(JSON.stringify(st));
    expect(loadGear(raw, idx, [CAREN]).st.eff).toEqual({ [CAREN]: cal });
    expect(readsWhole(raw, idx)).toBe(true);
    const bad = { ...raw, eff: { [CAREN]: cal, [KAPPA]: { typed: 0, at: 1 }, [X]: { typed: 5, at: 5, x: 1 } } };
    expect(loadGear(bad, idx, [CAREN, KAPPA, X]).st.eff).toEqual({ [CAREN]: cal });
    expect(readsWhole(bad, idx)).toBe(false);
  });
});

// the hero's level (HISTORY.md 0205): stored like ★ — set / reset, drop and «Вернуть», Core Fusion moves it, a hero out of
// the roster loses it, the store reads it back
describe('уровень героя (lv)', () => {
  it('setLevel: 100 и 120, то же — то же хранилище, null — поле уходит; не 100 и не 120 не пишется', () => {
    const st = setLevel(v2({}), CAREN, 120);
    expect([levelOf(st, CAREN), levelOf(st, KAPPA)]).toEqual([120, null]);
    expect(levelOf(setLevel(st, CAREN, 100), CAREN)).toBe(100);
    expect(setLevel(st, CAREN, 120)).toBe(st);
    expect('lv' in setLevel(st, CAREN, null)).toBe(false);
    expect(setLevel(st, KAPPA, null)).toBe(st);
    for (const bad of [110, '120', 0, NaN, undefined]) expect(setLevel(st, KAPPA, bad as unknown as 100)).toBe(st);
    expect(setLevel(v2({}), CAREN, 110 as 100).lv).toBeUndefined();
  });
  it('dropChar снимает, undoDrop возвращает; за это время отметили заново — остаётся новое', () => {
    const st = setLevel(v2({ [CAREN]: ['p1'] }), CAREN, 120);
    const r = dropChar(st, CAREN);
    expect([r.st.lv, r.dropped.lv]).toEqual([undefined, 120]);
    expect(undoDrop(r.st, r.dropped)).toEqual(st);
    expect(levelOf(undoDrop(setLevel(r.st, CAREN, 100), r.dropped), CAREN)).toBe(100);
  });
  it('нормализация: к CF вместе с ★; у CF свой — остаётся он', () => {
    const r = normalizeFusion(idx, [CF], setLevel(v2({ [X]: ['p1'] }), X, 120));
    expect([r.st.lv, r.fixes[0].lv]).toEqual([{ [CF]: 120 }, 120]);
    const both = normalizeFusion(idx, [CF], setLevel(setLevel(v2({ [X]: ['p1'] }), X, 120), CF, 100));
    expect([both.st.lv, both.fixes[0].lv]).toEqual([{ [CF]: 100 }, undefined]);
  });
  it('окно перехода: к CF; «Вернуть» — снова у X', () => {
    const sw = switchFusion(idx, [X], setLevel(v2({ [X]: ['p1'] }), X, 120), CF)!;
    expect([sw.st.lv, sw.lv]).toEqual([{ [CF]: 120 }, 120]);
    expect(unfuseChar(sw.st, sw.from, sw.to, sw).lv).toEqual({ [X]: 120 });
  });
  it('герой не из ростера — уровень убирается (cleared)', () => {
    const r = normalizeStored(idx, [CAREN], setLevel(setLevel(v2({ [CAREN]: ['p1'] }), KAPPA, 100), CAREN, 120));
    expect([r.st.lv, r.cleared]).toEqual([{ [CAREN]: 120 }, [KAPPA]]);
  });
  it('хранилище: читается как было; мусор отброшен — «не целиком»', () => {
    const st = setLevel(v2({ [CAREN]: ['p1'] }), CAREN, 120);
    const raw = JSON.parse(JSON.stringify(st));
    expect(loadGear(raw, idx, [CAREN]).st.lv).toEqual({ [CAREN]: 120 });
    expect(readsWhole(raw, idx)).toBe(true);
    const bad = { ...raw, lv: { [CAREN]: 120, [KAPPA]: 110, [X]: '100' } };
    expect(loadGear(bad, idx, [CAREN, KAPPA, X]).st.lv).toEqual({ [CAREN]: 120 });
    expect(readsWhole(bad, idx)).toBe(false);
  });
});

// the EE mark (HISTORY.md 0330): stored like the level — set / reset, drop and «Вернуть», Core Fusion moves it, a hero out of the roster
// loses it, the store reads it back
describe('EE героя (ee)', () => {
  it('setEe: отметить и снять; то же — то же хранилище; снятая последняя — поле уходит', () => {
    const st = setEe(v2({}), CAREN, true);
    expect([hasEe(st, CAREN), hasEe(st, KAPPA)]).toEqual([true, false]);
    expect(setEe(st, CAREN, true)).toBe(st);
    expect(setEe(st, KAPPA, false)).toBe(st);
    expect('ee' in setEe(st, CAREN, false)).toBe(false);
    expect(hasEe(setEe(st, KAPPA, true), CAREN)).toBe(true);
  });
  it('dropChar снимает, undoDrop возвращает; отметили заново за это время — остаётся отметка', () => {
    const st = setEe(v2({ [CAREN]: ['p1'] }), CAREN, true);
    const r = dropChar(st, CAREN);
    expect([r.st.ee, r.dropped.ee]).toEqual([undefined, true]);
    expect(undoDrop(r.st, r.dropped)).toEqual(st);
    expect(hasEe(undoDrop(setEe(r.st, CAREN, true), r.dropped), CAREN)).toBe(true);
  });
  it('нормализация: к CF вместе с ★ и уровнем; окно перехода — туда, «Вернуть» — обратно', () => {
    const r = normalizeFusion(idx, [CF], setEe(v2({ [X]: ['p1'] }), X, true));
    expect(r.st.ee).toEqual({ [CF]: true });
    const sw = switchFusion(idx, [X], setEe(v2({ [X]: ['p1'] }), X, true), CF)!;
    expect([sw.st.ee, sw.ee]).toEqual([{ [CF]: true }, true]);
    expect(unfuseChar(sw.st, sw.from, sw.to, sw).ee).toEqual({ [X]: true });
  });
  it('герой не из ростера — отметка убирается (cleared)', () => {
    const r = normalizeStored(idx, [CAREN], setEe(setEe(v2({ [CAREN]: ['p1'] }), KAPPA, true), CAREN, true));
    expect([r.st.ee, r.cleared]).toEqual([{ [CAREN]: true }, [KAPPA]]);
  });
  it('хранилище: читается как было; всё, что не true, отброшено — «не целиком»', () => {
    const st = setEe(v2({ [CAREN]: ['p1'] }), CAREN, true);
    const raw = JSON.parse(JSON.stringify(st));
    expect(loadGear(raw, idx, [CAREN]).st.ee).toEqual({ [CAREN]: true });
    expect(readsWhole(raw, idx)).toBe(true);
    const bad = { ...raw, ee: { [CAREN]: true, [KAPPA]: false, [X]: 1 } };
    expect(loadGear(bad, idx, [CAREN, KAPPA, X]).st.ee).toEqual({ [CAREN]: true });
    expect(readsWhole(bad, idx)).toBe(false);
  });
});

