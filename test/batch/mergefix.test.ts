// Merge review fixes on the batch walk (merge review fixes A1, A2, A3, A5; MODEL.md §8 item 7): a
// set-aside Breakthrough target is named as set aside; the dismantle step says to unlock locked pieces and lists the
// leftover feed; the Breakthrough and dismantle stages name pieces by stats, no «#n»; the RU plural of «отложенных».
import { JSDOM } from 'jsdom';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { makeCtx, type Ctx } from '@/game/context';
import { IndexContext } from '@/game/data/IndexContext';
import { LangContext, TEXTS, type Lang } from '@/i18n';
import type { GearStore, Piece, Worn } from '@/features/gear/model/gear';
import { entriesOf, NEW_BATCH, type Batch, type BatchEntry } from '@/features/batch/batch';
import { inputOfPiece, planBatch, type Fate, type Plan } from '@/features/batch/plan';
import { walkOf, type Walk } from '@/features/batch/walk';
import { BatchPlan } from '@/features/batch/ui/BatchPlan';
import { BatchWalk } from '@/features/batch/ui/BatchWalk';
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
const weak = (id: string, i = 0) => mk(id, 'helmet', 'Speed', { SPD: 1, RES: 1 + (i % 3), EFF: 1 + Math.floor(i / 3), HP: 1 }, 0);
const good = (id: string) => mk(id, 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 3 }, 0);

const plan = (ctx: Ctx, st: GearStore, b: Batch): Plan => planBatch(ctx, st, entriesOf(b), new Set(b.skip));
const fate = (p: Plan, id: string): Fate => p.lines.find((l) => l.id === id)!.fate;

// the plan rows and the walk steps as the player reads them: a row's text; a step's title and the lines under it
function screens(lang: Lang, ctx: Ctx, b: Batch, p: Plan, walk: Walk): { plan: string[]; walk: string[][]; notes: string[] } {
  const wrap = (el: ReturnType<typeof createElement>) => {
    return new JSDOM(`<body>${renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS[lang] }, el)))}</body>`).window.document.body;
  };
  const noop = () => {};
  const pl = wrap(createElement(BatchPlan, { ctx, plan: p, onSkip: noop, onGive: noop, onTwin: noop, onWalk: noop }));
  const wk = wrap(createElement(BatchWalk, { ctx, done: b.done, plan: p, walk, note: '', onTick: noop, onDone: noop }));
  // the no-break spaces inside substat tokens («DMG RED% 1») read as plain spaces here
  const flat = (x: string | null) => (x ?? '').replace(/\u00A0/g, ' ');
  // the Breakthrough card (BtCard) as lines: the target's item, its tiers «T0 → T2», its substats; each feed piece as
  // «item · substats» (substat chips read «CHD 3, SPD 5»), a described one as its text
  const toks = (e: Element) => [...e.querySelectorAll('.tok')].map((x) => `${x.firstChild?.textContent} ${x.querySelector('i')?.textContent}`).join(', ');
  const line = (e: Element) => {
    if (!e.querySelector('.tok')) return flat(e.textContent);
    const g = e.querySelector(':scope > .gname');
    return flat(g ? `${g.textContent} · ${toks(e)}` : toks(e));
  };
  const lines = (c: Element): string[] => {
    if (c.classList.contains('bstep-h')) return [flat(c.querySelector('b')?.textContent ?? '')];
    if (c.classList.contains('bt-card')) {
      const g = c.querySelector('.gname');
      return [...(g ? [flat(g.textContent)] : []), c.querySelector('.bt-pips')!.getAttribute('aria-label')!, toks(c)];
    }
    if (c.classList.contains('bt-feed')) return [...c.querySelectorAll('.bt-mat')].map(line);
    // an equip's own Breakthrough (owner 2026-11-28): «Then Breakthrough with these · T0 → T2», then the feed
    if (c.classList.contains('bt-then')) return [`${flat(c.querySelector('.bt-top b')?.textContent ?? '')} · ${c.querySelector('.bt-pips')!.getAttribute('aria-label')}`,
      ...[...c.querySelectorAll('.bstep-m')].map((x) => flat(x.textContent)), ...[...c.querySelectorAll('.bt-mat')].map(line)];
    return [flat(c.textContent)];
  };
  return {
    plan: [...pl.querySelectorAll('.brow')].map((r) => flat(r.textContent)),
    walk: [...wk.querySelectorAll('.bstep-t')].map((s) => [...s.children].flatMap(lines)),
    notes: [...wk.querySelectorAll('.bstage > p')].map((x) => flat(x.textContent)),
  };
}

describe('A1: a Breakthrough target that is a set-aside piece', () => {
  // FA: Caren wears cA; cK (better, same set and grade) is set aside; two weak helmets feed cK
  const make = () => {
    const cA = mk('cA', 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 }, 0);
    const cK = mk('cK', 'helmet', 'Speed', { 'DEF%': 4, CHC: 4, CHD: 3, SPD: 3 }, 0);
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), cA, cK] }, { Caren: ['sG', 'sB', 'cA'] });
    const b = batchOf([piece(weak('w1')), piece(weak('w2', 1))]);
    const p = plan(ctx, st, b);
    return { ctx, b, p, walk: walkOf(p) };
  };
  it("the plan feeds the set-aside cK, the walk names it set aside — not «Caren's helmet»", () => {
    const { ctx, b, p, walk } = make();
    expect(fate(p, '1')).toMatchObject({ kind: 'feed', to: { c: { name: 'Caren' }, piece: { id: 'cK' } } });
    expect(fate(p, '2')).toMatchObject({ kind: 'feed', to: { piece: { id: 'cK' } } });
    const bt = walk.steps.filter((s) => s.stage === 3);
    expect(bt).toHaveLength(1);
    expect(bt[0]).toMatchObject({ n: 2, target: { where: { off: { id: 'cK' }, c: { name: 'Caren' }, was: 'stash' } } });
    const en = screens('en', ctx, b, p, walk), ru = screens('ru', ctx, b, p, walk);
    expect(en.walk.find((s) => s[0].includes('Breakthrough'))![0]).toBe("Caren's set-aside helmet — Speed Set (DEF% 4, CHC 4, CHD 3, SPD 3) → Breakthrough: up to 2");
    expect(ru.walk.find((s) => s[0].includes('Breakthrough'))![0]).toBe('Отложенный шлем Caren — Speed Set (DEF% 4, CHC 4, CHD 3, SPD 3) → Breakthrough: до 2');
    expect(en.plan.filter((r) => r.includes('Feed to'))).toHaveLength(2);
    expect(en.plan.every((r) => !r.includes('Feed to') || r.includes("Feed to Caren's set-aside helmet"))).toBe(true);
    expect(ru.plan.every((r) => !r.includes('Корм для') || r.includes('Корм для отложенного шлема Caren'))).toBe(true);
  });
  it("a worn target is still «Caren's helmet», the plan row «Feed to Caren's helmet»", () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), mk('cA', 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 }, 0)] });
    const b = batchOf([piece(weak('w1'))]);
    const p = plan(ctx, st, b);
    const en = screens('en', ctx, b, p, walkOf(p));
    expect(en.walk.find((s) => s[0].includes('Breakthrough'))![0]).toBe("Caren's helmet → Breakthrough: up to 1");
    expect(en.plan.some((r) => r.includes("Feed to Caren's helmet"))).toBe(true);
  });
  it('the slot gender in RU: «отложенной брони», «отложенных перчаток», «отложенного оружия»', () => {
    const t = TEXTS.ru.batch;
    expect([t.feedStash('armor', 'Caren'), t.feedStash('gloves', 'Caren'), t.feedStash('weapon', 'Caren'), t.feedStash('helmet', 'Caren')]).toEqual([
      'Корм для отложенной брони Caren', 'Корм для отложенных перчаток Caren', 'Корм для отложенного оружия Caren', 'Корм для отложенного шлема Caren']);
    expect(TEXTS.en.batch.feedStash('helmet', 'Caren')).toBe("Feed to Caren's set-aside helmet");
  });
  it('a target of this batch that is kept — named by its hero and stats, no row and place', () => {
    // a new Legendary helmet set aside for Caren (she wears a better one) is fed by two weak ones
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), mk('cA', 'helmet', 'Speed', { 'DEF%': 4, CHC: 4, CHD: 3, SPD: 3 }, 0)] });
    const b = batchOf([piece(good('g')), piece(weak('w1')), piece(weak('w2', 1))]);
    const p = plan(ctx, st, b);
    const walk = walkOf(p);
    const en = screens('en', ctx, b, p, walk);
    const titles = en.walk.map((s) => s[0]).filter((x) => x.includes('→ Breakthrough'));
    expect(titles.length).toBeGreaterThan(0);
    expect(titles.join('|')).not.toMatch(/Row \d|no\. \d|#\d/);
    expect(titles.every((x) => /^Caren's (set-aside )?helmet( \(.*\))? → Breakthrough: up to \d$/.test(x))).toBe(true);
  });
});

describe('weapons: the item is named once, by stats', () => {
  const W = (id: string, main: string, lit: Record<string, number>) => mk(id, 'weapon', null, lit, 0, { itemKey: '17', main });
  it('a weapon put on and fed: its Breakthrough sits in the equip step, the feed piece by piece, no «#n» (owner 2026-11-28)', () => {
    // FC: #2 goes on Roxie, #1 and her taken-off weapon feed it
    const { ctx, st } = world(['Gnosis Domine', 'Roxie'], { 'Gnosis Domine': [], Roxie: [{ ...W('q2', 'ATK%', { CHD: 3, SPD: 5, CHC: 4, HP: 3 }), bt: null }] });
    const b = batchOf([piece(W('a', 'DEF%', { 'ATK%': 1, RES: 1, CHC: 2, SPD: 2 })), piece(W('b', 'ATK%', { CHC: 5, 'DMG UP%': 4, SPD: 6, 'DMG RED%': 2 })), piece(W('c', 'DEF%', { CHC: 1, DEF: 4, EFF: 3, 'HP%': 4 }))]);
    const p = plan(ctx, st, b);
    const walk = screens('ru', ctx, b, p, walkOf(p)).walk;
    expect(walk.some((s) => s[0].includes('→ Breakthrough'))).toBe(false);          // no stage 3 for it
    // the equip, the piece's substats, then «Затем Breakthrough этими» with the tiers, the feed — her old one comes off here
    expect(walk.find((s) => s[0].startsWith('Roxie →'))).toEqual(['Roxie → Thumping Odyssey · ATK%',
      'LV 5 Crit Chance +15.0%LV 4 DMG Increase +8.0%LV 6 Speed +18LV 2 DMG Reduction +4.8%',
      // «Против нынешней» (owner 2026-12-26): the weapon she wears lost its Crit DMG, the new one has DMG Increase
      'Против нынешней+1,3 очк.DMG Increase— → +8.0%+2Crit Chance+12.0% → +15.0%+1Speed+15 → +18+0,7Crit DMG+12.0% → —−2,4',
      'Затем Breakthrough этими · T0 → T2',
      'Thumping Odyssey · DEF% · ATK% 1, RES% 1, CHC 2, SPD 2', 'Снятое оружие Roxie — Thumping Odyssey · ATK% (CHD 3, SPD 5, CHC 4, HP 3)',
      'Снятое оружие — корм этому Breakthrough']);  // the piece the equip takes off feeds this very Breakthrough (owner 2026-11-29)
  });
  it('a set-aside target: the title names hero, item and stats, and there is no separate caption line', () => {
    const { ctx, st } = world(['Roxie'], { Roxie: [W('w1', 'ATK%', { CHD: 3, SPD: 5, CHC: 4, HP: 3 }), W('w2', 'ATK%', { CHD: 4, SPD: 5, CHC: 5, HP: 3 })] }, { Roxie: ['w1'] });
    const b = batchOf([piece(W('a', 'DEF%', { 'ATK%': 1, RES: 1, CHC: 2, SPD: 2 })), piece(W('b', 'ATK%', { CHC: 1, 'DMG UP%': 4, SPD: 1, 'DMG RED%': 2 }))]);
    const p = plan(ctx, st, b);
    const bt = screens('ru', ctx, b, p, walkOf(p)).walk.find((s) => s[0].includes('→ Breakthrough'))!;
    expect(bt[0]).toBe('Отложенное оружие Roxie — Thumping Odyssey · ATK% (CHD 4, SPD 5, CHC 5, HP 3) → Breakthrough: до 2');
    expect(bt.slice(1, 4)).toEqual(['Thumping Odyssey · ATK%', 'T0 → T2', 'CHD 4, SPD 5, CHC 5, HP 3']);   // the card repeats what the title names
  });
  // HISTORY.md 0270: the card shows the T the target has as filled pips, the added ones in the gain colour; «T?» — «+n»
  it.each([[1, 'T1 → T3', 1, 2], [null, '+2', 0, 2]] as const)('a set-aside target at %s: «%s»', (from, label, have, gain) => {
    const { ctx, st } = world(['Roxie'], { Roxie: [W('w1', 'ATK%', { CHD: 3, SPD: 5, CHC: 4, HP: 3 }), { ...W('w2', 'ATK%', { CHD: 4, SPD: 5, CHC: 5, HP: 3 }), bt: from }] }, { Roxie: ['w1'] });
    const b = batchOf([piece(W('a', 'DEF%', { 'ATK%': 1, RES: 1, CHC: 2, SPD: 2 })), piece(W('b', 'ATK%', { CHC: 1, 'DMG UP%': 4, SPD: 1, 'DMG RED%': 2 }))]);
    const p = plan(ctx, st, b);
    expect(screens('ru', ctx, b, p, walkOf(p)).walk.find((s) => s[0].includes('→ Breakthrough'))![2]).toBe(label);
    const doc = new JSDOM(`<body>${renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS.ru },
      createElement(BatchWalk, { ctx, done: b.done, plan: p, walk: walkOf(p), note: '', onTick: () => {}, onDone: () => {} }))))}</body>`).window.document;
    expect([doc.querySelectorAll('.bt-pips i.have').length, doc.querySelectorAll('.bt-pips i.gain').length]).toEqual([have, gain]);
  });
});

describe('A2 / A3: the dismantle step', () => {
  // FB: Caren's set-aside weak helmet cR is pushed out by the new helmet that already has four feeds
  const make = () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), weak('cR')] }, { Caren: ['sG', 'sB'] });
    const b = batchOf([piece(good('g')), ...['x1', 'x2', 'x3', 'x4'].map((id, i) => piece(weak(id, i + 3)))]);
    const p = plan(ctx, st, b);
    return { ctx, b, p, walk: walkOf(p) };
  };
  it('a set-aside piece in the dismantle is locked: «first unlock 1 set-aside» comes first; the leftover feed line last', () => {
    const { ctx, b, p, walk } = make();
    expect(walk.steps.find((s) => s.stage === 4)).toMatchObject({ unlock: 1, left: true });
    const en = screens('en', ctx, b, p, walk), ru = screens('ru', ctx, b, p, walk);
    const dz = en.walk.find((s) => s[0].startsWith('Select in the game'))!;
    // the pushed-out set-aside piece carries why nobody takes it (HISTORY.md 0340) — no equip step says it for a set-aside record
    const [unlock, held, left] = dz.slice(1);
    expect(unlock).toBe('first unlock 1 set-aside');
    expect(held).toBe("Caren's set-aside helmet — Speed Set (SPD 1, RES% 1, EFF% 1, HP 1)The substats fit nobodyNo Breakthrough — Speed Set · helmet: only Caren (T4 after this batch) has it");
    expect(left).toBe("+ feed the Breakthrough didn't take");
    expect(ru.walk.find((s) => s[0].startsWith('Отметь в игре'))!.slice(1)).toEqual([
      'сначала сними замок с 1 отложенной',
      'Отложенный шлем Caren — Speed Set (SPD 1, RES% 1, EFF% 1, HP 1)Сабстаты не подходят никомуВ прорыв некуда — Speed Set · шлем: только у Caren (T4 после партии)',
      '+ корм, который Breakthrough не взял']);
  });
  it('no Breakthrough step — no «leftover feed» line, and nothing locked — no unlock line', () => {
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), mk('eH', 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2 }, 0, { grade: 'rare' })] });
    const b = batchOf([piece(mk('j', 'weapon', null, { SPD: 1, RES: 1, EFF: 1, HP: 1 }, 0, { grade: 'rare', itemKey: '9950001', main: 'ATK%' }))]);   // an Epic weapon: never fed
    const p = plan(ctx, st, b);
    const walk = walkOf(p);
    expect(walk.steps.some((s) => s.stage === 3)).toBe(false);
    const dz = walk.steps.find((s) => s.stage === 4);
    expect(dz).toBeTruthy();
    expect(dz).toMatchObject({ unlock: 0, left: false });
    const en = screens('en', ctx, b, p, walk);
    expect(en.walk.find((s) => s[0].startsWith('Select in the game'))!.join('|')).not.toMatch(/unlock|didn't take/);
    expect(en.notes).toEqual([]);                                                    // no Breakthrough stage — no note
  });
  it('the Breakthrough note is once, under the heading', () => {
    // a worn helmet fed by two weak ones: its own stage 3 (the equip-step Breakthrough has no note — it names the feed)
    const { ctx, st } = world(['Caren'], { Caren: [sG(), sB(), mk('cA', 'helmet', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 }, 0)] });
    const b = batchOf([piece(weak('w1')), piece(weak('w2', 1))]);
    const p = plan(ctx, st, b);
    const walk = walkOf(p);
    expect(screens('ru', ctx, b, p, walk).notes).toEqual(['Подойдёт любая вещь из списка игры. Что не вошло — в разбор.']);
    expect(screens('en', ctx, b, p, walk).notes).toEqual(["Any piece from the game's list works. What the game doesn't take — dismantle."]);
  });
  it('no «#n» anywhere; the new helmet is fed right in its equip step', () => {
    const { ctx, b, p, walk } = make();
    const en = screens('en', ctx, b, p, walk);
    const stage = (re: RegExp) => en.walk.filter((s) => re.test(s[0]));
    expect(stage(/→ Breakthrough/).flat().join('\n')).not.toMatch(/#\d/);
    expect(stage(/^Select in the game/).flat().join('\n')).not.toMatch(/#\d/);
    expect(en.walk.flat().join('\n')).not.toMatch(/#\d|Row \d|No\.\s?\d/);
    const eq = stage(/^Caren → helmet$/);
    expect(eq).toHaveLength(1);
    expect(eq[0][2]).toBe('Then Breakthrough with these · T0 → T4');
    expect(eq[0].slice(3).every((x) => /^[A-Z%]+ \d/.test(x))).toBe(true);   // armor feed: the substats alone
  });
});

describe('A5: batch.btUnlock RU plural', () => {
  it.each([[1, 'с 1 отложенной'], [2, 'с 2 отложенных'], [5, 'с 5 отложенных'], [11, 'с 11 отложенных'], [21, 'с 21 отложенной'], [22, 'с 22 отложенных']])('%i', (k, want) => {
    expect(TEXTS.ru.batch.btUnlock(k)).toBe(`сначала сними замок ${want}`);
    expect(TEXTS.en.batch.btUnlock(k)).toBe(`first unlock ${k} set-aside`);
  });
});

describe('a taken-off armor piece names its set (owner 2026-11-29)', () => {
  it('«Luna → Caren\'s removed helmet» has the set under the title: the piece can be of another set than the batch', () => {
    const [luna, caren] = [char('Luna'), char('Caren')];
    const ctx = makeCtx(idx, { rosterOnly: false, stage: 'grow', lv120: false, quirks: true }, new Set());
    const old = mk('old', 'helmet', 'Life', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 }, 4);
    const p = {
      lines: [
        { id: '1', n: 1, input: inputOfPiece(good('a')), fate: { kind: 'wear', c: caren } },
        { id: '1~1', n: 1, off: { piece: old, c: caren, was: 'worn' }, input: inputOfPiece(old), fate: { kind: 'wear', c: luna } },
      ],
      st: { v: 3, seq: 0, pieces: {}, pools: {}, worn: {} },
      counts: { wear: 2, keep: 0 },
    } as unknown as Plan;
    const walk = walkOf(p);
    for (const [lang, title, cap] of [['en', "Luna → Caren's removed helmet", 'Life Set · T4'], ['ru', 'Luna → снятый шлем Caren', 'Life Set · T4']] as const) {
      const body = new JSDOM(`<body>${renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS[lang] },
        createElement(BatchWalk, { ctx, done: batchOf([]).done, plan: p, walk, note: '', onTick: () => {}, onDone: () => {} }))))}</body>`).window.document.body;
      const step = [...body.querySelectorAll('.bstep')].find((s) => s.querySelector('.bstep-h')?.textContent === title);
      expect(step?.querySelector('.bstep-m.gname')?.textContent?.replace(/\u00A0/g, ' ')).toBe(cap);
    }
  });
  it('the equip that takes a piece off says its fate last: an Epic — to the inventory; a Legendary — whom it goes on', () => {
    const [luna, caren] = [char('Luna'), char('Caren')];
    const ctx = makeCtx(idx, { rosterOnly: false, stage: 'grow', lv120: false, quirks: true }, new Set());
    const epic = mk('eOld', 'armor', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 2 }, 0, { grade: 'rare' });
    const leg = mk('lOld', 'armor', 'Life', { 'DEF%': 3, CHC: 3, CHD: 2, SPD: 1 }, 0);
    const offs = (was: Piece, fate: object) => {
      const p = {
        lines: [
          { id: '1', n: 1, input: inputOfPiece(mk('a', 'armor', 'Speed', { 'DEF%': 3, CHC: 3, CHD: 3, SPD: 3 }, 0)), fate: { kind: 'wear', c: caren, instead: was } },
          { id: '1~1', n: 1, off: { piece: was, c: caren, was: 'worn' }, input: inputOfPiece(was), fate },
        ],
        st: { v: 3, seq: 0, pieces: {}, pools: {}, worn: {} },
        counts: { wear: 1, keep: 0 },
      } as unknown as Plan;
      return (['ru', 'en'] as const).map((lang) => {
        const body = new JSDOM(`<body>${renderToStaticMarkup(createElement(IndexContext.Provider, { value: idx }, createElement(LangContext.Provider, { value: TEXTS[lang] },
          createElement(BatchWalk, { ctx, done: batchOf([]).done, plan: p, walk: walkOf(p), note: '', onTick: () => {}, onDone: () => {} }))))}</body>`).window.document.body;
        // the lock line stands before the new piece's substats, every other fate line after them
        const [off] = body.querySelectorAll('.bstep-off'), subs = body.querySelector('.bstep-subs');
        if (off && subs) lineBefore.push(!!(off.compareDocumentPosition(subs) & 4));
        return [...body.querySelectorAll('.bstep-off')].map((e) => e.textContent);
      });
    };
    const lineBefore: boolean[] = [];
    expect(offs(epic, { kind: 'inventory' })).toEqual([['Снятая броня — Epic: просто в инвентарь, ничего не\u00A0делай'], ['Removed armor — Epic: just to the inventory, nothing to do']]);
    expect(offs(leg, { kind: 'wear', c: luna, instead: null })[0]).toEqual(['Снятая броня — наденешь на Luna (шаг ниже)']);
    // a piece to lock is the step's first line, before the new one goes on — not a fate line at the end (owner 2027-01-02)
    expect(offs(leg, { kind: 'keep', c: caren, t4: false, held: true })).toEqual([['Надетая броня — сначала под замок: запас Caren'], ['Worn armor — lock it first: Caren\'s reserve']]);
    expect(offs(leg, { kind: 'keep', c: caren, t4: false })[0]).toEqual(['Надетая броня — сначала под замок: для Caren']);
    expect(lineBefore).toEqual([false, false, false, false, true, true, true, true]);
    // a piece bound for the dismantle shows its set and substats right here (owner 2026-12-19), not only at the last stage
    const [junkRu] = offs(leg, { kind: 'junk', piece: leg });
    expect(junkRu).toHaveLength(1);
    expect(junkRu[0]).toMatch(/^Снятая броня — в разбор \(последний этап\)/);
    expect(junkRu[0]).toContain('Life Set');
    expect(junkRu[0]).toContain('LV 3 ');
  });
});
