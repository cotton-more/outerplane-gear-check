// The texts of the walk's steps (MODEL.md §8 item 7; owner decision 2026-10-10, equip title variant B): the equip title is
// «Hero → caption» with the position in the hero's slot list as a quiet hint on the right; a taken-off piece is named by
// its hero and described once; the lock step carries the position and the piece's caption, then for whom.
import { JSDOM } from 'jsdom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeCtx, type Ctx } from '@/game/context';
import { IndexContext } from '@/game/data/IndexContext';
import { LangContext, TEXTS, type Lang } from '@/i18n';
import type { GearStore, Piece, Worn } from '@/features/gear/model/gear';
import { entriesOf, NEW_BATCH, type Batch, type BatchEntry } from '@/features/batch/batch';
import { inputOfPiece, planBatch, type Plan } from '@/features/batch/plan';
import { walkOf, type Walk, type Where } from '@/features/batch/walk';
import { BatchPlan } from '@/features/batch/ui/BatchPlan';
import { BatchWalk } from '@/features/batch/ui/BatchWalk';
import { capLine } from '@/features/gear/ui/pieceText';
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
const weak = (id: string) => mk(id, 'helmet', 'Speed', { SPD: 1, RES: 1, EFF: 1, HP: 1 }, 0);
const good = (id: string) => mk(id, 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 3 }, 0);
const W = (id: string, main: string, lit: Record<string, number>, bt: 0 | 4 | null = 0) => mk(id, 'weapon', null, lit, bt, { itemKey: '17', main });
const plan = (ctx: Ctx, st: GearStore, b: Batch): Plan => planBatch(ctx, st, entriesOf(b), new Set(b.skip));

// the walk steps as the player reads them: title, then the lines under it (caption, for whom, substat column…)
function steps(lang: Lang, ctx: Ctx, b: Batch, p: Plan, walk: Walk = walkOf(p)): string[][] {
  const html = renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS[lang] },
    createElement(BatchWalk, { ctx, done: b.done, plan: p, walk, note: '', onTick: () => {}, onDone: () => {} }))));
  const body = new JSDOM(`<body>${html}</body>`).window.document.body;
  return [...body.querySelectorAll('.bstep-t')].map((s) => [...s.children].map((c) => (c.classList.contains('bstep-h') ? c.querySelector('b') : c)?.textContent ?? ''));
}
// the quiet position hint of each step (null: none), and the coloured tail of the title (the caption's class)
function head(lang: Lang, walk: Walk, ctx: Ctx, b: Batch, p: Plan): { hint: string | null; tail: string | null; cls: string | null; line: string }[] {
  const html = renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS[lang] },
    createElement(BatchWalk, { ctx, done: b.done, plan: p, walk, note: '', onTick: () => {}, onDone: () => {} }))));
  const body = new JSDOM(`<body>${html}</body>`).window.document.body;
  return [...body.querySelectorAll('.bstep-h')].map((h) => ({
    hint: h.querySelector('.bstep-no')?.textContent ?? null, tail: h.querySelector('b .gname')?.textContent ?? null,
    cls: h.querySelector('b .gname')?.className ?? null, line: h.textContent ?? '' }));
}
function planRows(lang: Lang, ctx: Ctx, p: Plan): string[] {
  const html = renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS[lang] },
    createElement(BatchPlan, { ctx, plan: p, onSkip: () => {}, onGive: () => {}, onTwin: () => {}, onWalk: () => {} }))));
  return [...new JSDOM(`<body>${html}</body>`).window.document.body.querySelectorAll('.bfate, .boff-n')].map((x) => x.textContent ?? '');
}
const NB = ' ';
// the caption's «·» hangs on both neighbours (itemCaption)
const nb = (x: string) => x.replace(/ · /g, `${NB}·${NB}`);

describe('equip title: «Hero → caption», no position (owner 2026-11-28: pieces are found by substats)', () => {
  // a step built by hand: the title and the hint do not depend on the verdicts
  const stepOf = (c: string, x: Piece, n = 1) => ({ key: `eq:${x.id}`, stage: 1 as const, c: char(c), slot: x.slot, where: { n }, subs: x.lit, input: inputOfPiece(x) });
  const render = (lang: Lang, step: ReturnType<typeof stepOf>) => {
    const { ctx, st } = world([step.c.name]);
    const b = batchOf([]);
    const p = plan(ctx, st, b);
    const walk: Walk = { steps: [step] };
    return { title: steps(lang, ctx, b, p, walk)[0][0], h: head(lang, walk, ctx, b, p)[0], lines: steps(lang, ctx, b, p, walk)[0] };
  };
  const epicW = (bt: 0 | 4 = 0) => mk('ew', 'weapon', null, { CHC: 3, SPD: 3 }, bt, { grade: 'rare', itemKey: null, main: 'ATK%' });
  it('weapon: «Lambda → Steel Sword · ATK%» in the grade colour, no hint', () => {
    const ru = render('ru', stepOf('Lambda', epicW())), en = render('en', stepOf('Lambda', epicW()));
    expect(ru.title).toBe(nb('Lambda → Steel Sword · ATK%'));
    expect(ru.h).toMatchObject({ hint: null, tail: nb('Steel Sword · ATK%'), cls: 'gname epic' });
    expect(en.title).toBe(nb('Lambda → Steel Sword · ATK%'));
    expect(en.h).toMatchObject({ hint: null, tail: nb('Steel Sword · ATK%') });
    expect(ru.lines.slice(0, 2)).toEqual([ru.title, expect.stringMatching(/^LV 3 /)]);     // no caption line under the title: it moved into it
  });
  it('a Legendary weapon: the item name, the Legendary colour', () => {
    const r = render('en', stepOf('Lambda', mk('lw', 'weapon', null, { CHC: 3, SPD: 3 }, 0, { itemKey: '17', main: 'DEF%' })));
    expect(r.title).toBe(nb('Lambda → Thumping Odyssey · DEF%'));
    expect(r.h).toMatchObject({ hint: null, cls: 'gname legend' });
  });
  it('armor: «Eliza → броня» / «Eliza → armor» — the slot word, no item, no hint', () => {
    const a = mk('ea', 'armor', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 3 }, 0);
    const ru = render('ru', stepOf('Eliza', a, 9)), en = render('en', stepOf('Eliza', a, 9));
    expect(ru.title).toBe('Eliza → броня');
    expect(ru.h).toMatchObject({ hint: null, tail: 'броня' });
    expect(en.title).toBe('Eliza → armor');
    expect(en.h.hint).toBeNull();
    for (const x of [ru.title, en.title]) expect(x).not.toMatch(/#|в списке|in the list/);
  });
  it('T4: « · T4» ends the caption — a weapon and armor', () => {
    expect(render('ru', stepOf('Lambda', epicW(4))).title).toBe(`Lambda → Steel Sword${NB}·${NB}ATK%${NB}·${NB}T4`);
    expect(render('en', stepOf('Eliza', mk('a4', 'armor', 'Speed', { SPD: 3 }, 4))).title).toBe(`Eliza → armor${NB}·${NB}T4`);
  });
  it('the title texts: both languages', () => {
    const [ru, en] = [TEXTS.ru.batch, TEXTS.en.batch];
    expect(ru.equipTo('Eliza', 'шлем')).toBe('Eliza → шлем');
    expect(en.equipTo('Eliza', 'helmet')).toBe('Eliza → helmet');
  });
  it('from a real plan: «Caren → helmet», no position hint', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), epicHelm()] });
    const b = batchOf([{ kind: 'lock', slot: 'gloves' }, piece(good('g'))]);
    const p = plan(ctx, st, b);
    expect(steps('en', ctx, b, p)[0][0]).toBe('Caren → helmet');
    expect(head('en', walkOf(p), ctx, b, p)[0].hint).toBeNull();
    expect(head('ru', walkOf(p), ctx, b, p)[0].hint).toBeNull();
  });
});

describe('a piece taken off another hero', () => {
  // Roxie wears a DEF% weapon; the batch's ATK% weapon goes on her, and hers goes to Gnosis Domine
  const make = () => {
    const { ctx, st } = world(['Roxie', 'Gnosis Domine'], { Roxie: [W('w1', 'DEF%', { CHD: 4, SPD: 4, CHC: 4, HP: 4 })], 'Gnosis Domine': [] });
    const b = batchOf([piece(W('a', 'ATK%', { CHD: 5, SPD: 6, CHC: 5, HP: 3 }))]);
    const p = plan(ctx, st, b);
    return { ctx, b, p };
  };
  it('the equip title names it by its hero («Roxie\'s removed weapon»), then the caption line, then the game-format substats — once', () => {
    const { ctx, b, p } = make();
    const en = steps('en', ctx, b, p).find((s) => s[0].startsWith('Gnosis Domine'))!, ru = steps('ru', ctx, b, p).find((s) => s[0].startsWith('Gnosis Domine'))!;
    expect(en.slice(0, 2)).toEqual(["Gnosis Domine → Roxie's removed weapon", nb('Thumping Odyssey · DEF%')]);
    expect(en[2]).toMatch(/^LV 4 Crit DMG \+16\.0%LV 4 Speed/);
    expect(ru.slice(0, 2)).toEqual(['Gnosis Domine → снятое оружие Roxie', nb('Thumping Odyssey · DEF%')]);
    const h = head('en', walkOf(p), ctx, b, p).find((x) => x.line.startsWith('Gnosis Domine'))!;
    expect(h.hint).toBeNull();                                        // a piece with no position: no hint
    expect(h.tail).toBeNull();                                        // and no coloured tail: the caption is its own line
    expect(en.join('|')).not.toContain('(');                          // no abbreviated substats in a parenthesis
  });
  it('the plan row carries the item\'s name too', () => {
    const { ctx, p } = make();
    expect(planRows('en', ctx, p).filter((x) => x.includes('removed'))).toEqual([nb("Roxie's removed weapon — Thumping Odyssey · DEF%")]);
    expect(planRows('ru', ctx, p).filter((x) => x.includes('Снятое'))).toEqual([nb('Снятое оружие Roxie — Thumping Odyssey · DEF%')]);
    // the caption in the grade's colour, like the batch rows (owner 2026-10-10)
    const html = renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS.ru },
      createElement(BatchPlan, { ctx, plan: p, onSkip: () => {}, onGive: () => {}, onTwin: () => {}, onWalk: () => {} }))));
    const cap = new JSDOM(`<body>${html}</body>`).window.document.querySelector('.boff-n .gname');
    expect([cap?.className, cap?.textContent]).toEqual(['gname legend', nb('Thumping Odyssey · DEF%')]);
  });
  it('offAt: removed, set aside, still worn by a bench hero; by gender in RU', () => {
    const [ru, en] = [TEXTS.ru.batch, TEXTS.en.batch];
    expect([ru.offAt('weapon', 'Tamara', 'worn'), ru.offAt('helmet', 'Caren', 'stash'), ru.offAt('gloves', 'Caren', 'worn'), ru.offAt('armor', 'Caren', 'stash'), ru.offAt('gloves', 'Fran', 'on')]).toEqual([
      'снятое оружие Tamara', 'отложенный шлем Caren', 'снятые перчатки Caren', 'отложенная броня Caren', 'перчатки Fran']);
    expect([en.offAt('weapon', 'Tamara', 'worn'), en.offAt('helmet', 'Caren', 'stash'), en.offAt('shoes', 'Fran', 'on')]).toEqual(["Tamara's removed weapon", "Caren's set-aside helmet", "Fran's boots"]);
  });
  it('a set-aside weapon target: the hero stays a hero, the item follows the word «weapon» (EN and RU)', () => {
    // Roxie wears w1; w2 (better) is set aside; the batch feeds it
    const { ctx, st } = world(['Roxie'], { Roxie: [W('w1', 'ATK%', { CHD: 3, SPD: 5, CHC: 4, HP: 3 }), W('w2', 'ATK%', { CHD: 4, SPD: 5, CHC: 5, HP: 3 })] }, { Roxie: ['w1'] });
    const b = batchOf([piece(W('a', 'DEF%', { 'ATK%': 1, RES: 1, CHC: 2, SPD: 2 })), piece(W('b', 'ATK%', { CHC: 1, 'DMG UP%': 4, SPD: 1, 'DMG RED%': 2 }))]);
    const p = plan(ctx, st, b);
    expect(steps('en', ctx, b, p).find((s) => s[0].includes('→ Breakthrough'))![0].replace(/\u00A0/g, ' '))
      .toBe("Roxie's set-aside weapon — Thumping Odyssey · ATK% (CHD 4, SPD 5, CHC 5, HP 3) → Breakthrough: up to 2");
    expect(TEXTS.en.batch.offStash('weapon', 'Roxie', 'CHD 4', 'Thumping Odyssey · ATK%')).toBe("Roxie's set-aside weapon — Thumping Odyssey · ATK% (CHD 4)");
    expect(TEXTS.en.batch.off('helmet', 'Caren')).toBe("Caren's removed helmet");          // armor: no caption, as before
    expect(TEXTS.ru.batch.off('weapon', 'Delta', 'Steel Sword · ATK%')).toBe('Снятое оружие Delta — Steel Sword · ATK%');
  });
});

describe('the lock step', () => {
  // owner 2026-11-28: the title is the piece — its slot («Шлем»; six lock steps of one set read as six of a kind until
  // the reserve line's end), no row and place
  it('armor: the slot «Шлем» as the title, then for whom, then the substats; no position', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), epicHelm()] });
    const b = batchOf([piece(weak('w'))]);
    const p = plan(ctx, st, b);
    const [en, ru] = [steps('en', ctx, b, p), steps('ru', ctx, b, p)];
    expect(en.find((s) => s[0] === 'Helmet')!.slice(0, 2)).toEqual(['Helmet', `for Caren${NB}·${NB}reserve: feed once a good Speed helmet drops`]);
    expect(ru.find((s) => s[0] === 'Шлем')!.slice(0, 2)).toEqual(['Шлем', `для Caren${NB}·${NB}запас: корм, когда выпадет хороший шлем Speed`]);
    expect([...en, ...ru].flat().join('|')).not.toMatch(/Row \d|Ряд \d|#\d/);
  });
  it('a weapon: the item as the title, then for whom', () => {
    const { ctx, st } = world(['Roxie'], { Roxie: [W('w1', 'ATK%', { CHD: 5, SPD: 6, CHC: 5, HP: 3 })] });
    const input = inputOfPiece(W('k', 'ATK%', { CHD: 4, SPD: 4, CHC: 4, HP: 4 }, 4));
    const b = batchOf([{ kind: 'piece', input }]);
    const p = plan(ctx, st, b);
    const walk: Walk = { steps: [{ key: 'lk:1', stage: 2, where: { n: 1 }, kept: { n: 1, input, c: char('Roxie'), why: 'keep' } }] };
    expect(steps('en', ctx, b, p, walk).map((s) => s.slice(0, 2))).toEqual([[nb('Thumping Odyssey · ATK% · T4'), 'for Roxie']]);
    expect(steps('ru', ctx, b, p, walk)[0].slice(0, 2)).toEqual([nb('Thumping Odyssey · ATK% · T4'), 'для Roxie']);
  });
  it('a lock step: set aside — «already locked»; still worn by a bench hero — «first take it off X»; taken off in the batch or an entry — neither', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG()] });
    const b = batchOf([]);
    const p = plan(ctx, st, b);
    const x = sG('lk');
    const lock = (where: Where): string => {
      const walk: Walk = { steps: [{ key: 'lk:1', stage: 2, where, kept: null }] };
      return steps('en', ctx, b, p, walk)[0].join('|');
    };
    const stash = lock({ off: x, c: char('Caren'), was: 'stash' });
    const on = lock({ off: x, c: char('Caren'), was: 'on' });
    const entry = lock({ n: 1 });
    const off = lock({ off: x, c: char('Caren'), was: 'worn' }); // taken off a hero in the batch: not locked yet
    expect(stash).toContain(TEXTS.en.batch.lockedAlready);
    expect(stash).not.toContain('take it off');
    expect(on).toContain('first take it off Caren');
    expect(on).not.toContain(TEXTS.en.batch.lockedAlready);
    expect(entry).not.toContain(TEXTS.en.batch.lockedAlready);
    expect(entry).not.toContain('take it off');
    expect(off).not.toContain(TEXTS.en.batch.lockedAlready);
    expect([TEXTS.ru.batch.lockedAlready, TEXTS.en.batch.lockedAlready]).toEqual(['уже под замком — просто отметь', 'already locked — just tick it']);
  });
  it('the texts: no «Замок:» prefix on a taken-off piece, one «· запас» form', () => {
    expect(TEXTS.ru.batch.lockStepAt('Снятый шлем Caren (SPD 1)')).toBe('Снятый шлем Caren (SPD 1)');
    expect(TEXTS.en.batch.lockStepAt("Caren's removed helmet (SPD 1)")).toBe("Caren's removed helmet (SPD 1)");
    expect([TEXTS.ru.batch.keptFor('Gnosis Domine'), TEXTS.ru.batch.keptReserve('Valentine')]).toEqual(['для Gnosis Domine', `для Valentine${NB}·${NB}запас`]);
    expect([TEXTS.en.batch.keptFor('Gnosis Domine'), TEXTS.en.batch.keptReserve('Valentine')]).toEqual(['for Gnosis Domine', `for Valentine${NB}·${NB}reserve`]);
  });
});

describe('the confirm of the walk (TEXTS §6)', () => {
  it('«Не отмечено: k из n шагов» — the noun agrees with the total: 1 of 1, 3 of 11, 5 of 21, 2 of 3', () => {
    const ru = TEXTS.ru.batch.recordUnticked, en = TEXTS.en.batch.recordUnticked;
    expect([ru(1, 1), ru(3, 11), ru(5, 21), ru(2, 3), ru(7, 22)]).toEqual([
      'Не отмечено: 1 из 1 шага.', 'Не отмечено: 3 из 11 шагов.', 'Не отмечено: 5 из 21 шага.', 'Не отмечено: 2 из 3 шагов.', 'Не отмечено: 7 из 22 шагов.']);
    expect([en(1, 1), en(3, 11), en(5, 21)]).toEqual(['Not ticked: 1 of 1 step.', 'Not ticked: 3 of 11 steps.', 'Not ticked: 5 of 21 steps.']);
  });
  it('the other two sentences use participles, like the toast', () => {
    const [ru, en] = [TEXTS.ru.batch, TEXTS.en.batch];
    expect(ru.recordText(1, 8)).toBe('Запишу у героев: надето 1, отложено 8.');
    expect(en.recordText(1, 8)).toBe("I'll record on the heroes: equipped 1, set aside 8.");
    expect(ru.recordUndo).toBe('Сразу после можно «Вернуть» в сообщении.');
    expect(en.recordUndo).toBe('Right after, you can "Undo" in the message.');
    expect(ru.recorded(1, 8)).toBe('Партия записана: надето 1, отложено 8.');
    expect([ru.removed(5), en.removed(5)]).toEqual(['Убрано #5', 'Removed #5']);
  });
});

describe('Help: «Партия» is two items; Breakthrough and dismantle are found by stats', () => {
  for (const lang of ['ru', 'en'] as const) {
    it(lang, () => {
      const items = TEXTS[lang].ui.helpRoutineItems;
      const at = items.findIndex((x) => x.startsWith(lang === 'ru' ? '**Партия**' : '**Batch**'));
      expect(at).toBeGreaterThan(0);
      const walk = items[at + 1];
      expect(walk.startsWith(lang === 'ru' ? '**Обход ▸**' : '**Walk ▸**')).toBe(true);
      expect(walk).toContain(lang === 'ru' ? 'ищи вещи по сабстатам; одинаковых несколько — бери первую' : 'find the pieces by their substats; several identical — take the first');
      expect(walk).not.toMatch(/#18|#9\b/);                       // no batch numbers in the Breakthrough and dismantle examples
      expect(TEXTS[lang].ui.helpVerdicts.some((x) => /до 4|up to 4/.test(x) && /не больше 8|at most 8/.test(x) && /T4/.test(x))).toBe(true);   // Fodder: the reserve caps, T4 = material
    });
  }
});

// «Против нынешней» (owner 2026-12-26): under the substats of an equip step that replaces a worn piece
describe('equip step: «Против нынешней» — why the new piece counts as better', () => {
  const old = mk('old', 'helmet', 'Speed', { SPD: 3, 'DEF%': 1, RES: 1, HP: 1 });
  const nw = mk('n', 'helmet', 'Speed', { SPD: 2, CHC: 3, CHD: 2, 'DEF%': 2 }, 0);
  const whyRows = (lang: Lang, ctx: Ctx, b: Batch, p: Plan): string[][] => {
    const html = renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS[lang] },
      createElement(BatchWalk, { ctx, done: b.done, plan: p, walk: walkOf(p), note: '', onTick: () => {}, onDone: () => {} }))));
    const block = new JSDOM(`<body>${html}</body>`).window.document.body.querySelector('.bstep-why');
    return block ? [...block.children].map((r) => [...r.children].map((c) => c.textContent ?? '')) : [];
  };
  const { ctx, st } = world(['Caren'], { Caren: [old, sG(), sB()] });
  const b = batchOf([piece(nw)]);
  const p = plan(ctx, st, b);

  it('a header with the total, a row per substat that moved in the game\'s words, the loss last', () => {
    expect(whyRows('en', ctx, b, p).map((r) => r.join(' | '))).toEqual([
      'Vs. the current one | +4.2 pts', 'Crit Chance | — → +9.0% | +2.4', 'Crit DMG | — → +8.0% | +1.3', 'Defense | +4.0% → +8.0% | +1', 'Speed | +9 → +6 | −0.5']);
  });
  it('in Russian: the same rows, the points with a comma', () => {
    const rows = whyRows('ru', ctx, b, p);
    expect(rows[0]).toEqual(['Против нынешней', '+4,2 очк.']);
    expect(rows[rows.length - 1]).toEqual(['Speed', '+9 → +6', '−0,5']);
  });
  it('an empty slot (nothing taken off) has no block', () => {
    const { ctx: c2, st: s2 } = world(['Caren'], { Caren: [sG(), sB()] });
    expect(whyRows('en', c2, b, plan(c2, s2, b))).toEqual([]);
  });
});

// owner 2026-12-26: a piece's own T goes to the target with it — the equip step's pips say T0 → T2 when the T1 piece it takes
// off is fed to the new T0 one
describe('equip step: the Breakthrough pips count the feed\'s own T', () => {
  const pips = (ctx: Ctx, b: Batch, p: Plan): string[] => {
    const html = renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS.en },
      createElement(BatchWalk, { ctx, done: b.done, plan: p, walk: walkOf(p), note: '', onTick: () => {}, onDone: () => {} }))));
    return [...new JSDOM(`<body>${html}</body>`).window.document.body.querySelectorAll('.bt-pips')].map((x) => x.getAttribute('aria-label') ?? '');
  };
  it('a T0 piece put on, the T1 piece it takes off fed to it: «T0 → T2», not «T0 → T1»', () => {
    const old = { ...weak('old'), lit: { SPD: 1, RES: 1, EFF: 1, HP: 2 }, bt: 1 as const };
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), old] });
    const b = batchOf([piece(good('g'))]);
    expect(pips(ctx, b, plan(ctx, st, b))).toEqual(['T0 → T2']);
  });
  it('a Breakthrough step of a worn target: a T1 piece from the batch gives it two steps', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), good('cH')] });
    const b = batchOf([piece({ ...weak('f'), bt: 1 })]);
    expect(pips(ctx, b, plan(ctx, st, b))).toEqual(['T0 → T2']);
  });
});

// owner 2026-12-26: the feed lines name the piece's own T (T1–T4, it goes into the Breakthrough with it); elsewhere only T4
describe('the walk\'s feed lines name the feed\'s own T', () => {
  const lines = (lang: Lang, ctx: Ctx, b: Batch, p: Plan): { feed: string[]; off: string[] } => {
    const html = renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS[lang] },
      createElement(BatchWalk, { ctx, done: b.done, plan: p, walk: walkOf(p), note: '', onTick: () => {}, onDone: () => {} }))));
    const body = new JSDOM(`<body>${html}</body>`).window.document.body;
    const flat = (x: Element) => (x.textContent ?? '').replace(/ /g, ' ');
    return { feed: [...body.querySelectorAll('.bt-mat')].map(flat), off: [...body.querySelectorAll('.bstep-offp')].map(flat) };
  };
  it('a taken-off T1 helmet fed to the new one: «Speed Set · T1»', () => {
    const old = { ...weak('old'), lit: { SPD: 1, RES: 1, EFF: 1, HP: 2 }, bt: 1 as const };
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), old] });
    const b = batchOf([piece(good('g'))]);
    const { feed } = lines('en', ctx, b, plan(ctx, st, b));
    expect(feed).toHaveLength(1);
    expect(feed[0]).toMatch(/Speed Set · T1/);
  });
  it('a piece of the batch that feeds a worn target: armor — «T2» first among its chips; T0 — no mark; T4 — «T4»', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), { ...good('cH'), bt: 0 }] });
    const mark = (bt: 0 | 1 | 2 | 4) => {
      const b = batchOf([piece({ ...weak('f'), bt })]);
      return lines('en', ctx, b, plan(ctx, st, b)).feed[0];
    };
    expect(mark(2)).toMatch(/^T2/);
    expect(mark(4)).toMatch(/^T4/);
    expect(mark(0)).not.toMatch(/T\d/);
  });
  it('the dismantle and the other captions still name T4 only', () => {
    const t = TEXTS.en;
    const x = { slot: 'helmet' as const, grade: 'unique' as const, itemKey: null, main: null, setId: weak('a').setId };
    expect(capLine(t, idx, { ...x, bt: 1 })).not.toMatch(/T1/);
    expect(capLine(t, idx, { ...x, bt: 1 }, true)).toMatch(/T1/);
    expect(capLine(t, idx, { ...x, bt: 4 })).toMatch(/T4/);
    expect(capLine(t, idx, { ...x, bt: 0 }, true)).not.toMatch(/T0/);
    expect(capLine(t, idx, { ...x, bt: null }, true)).not.toMatch(/T/);
  });
});
