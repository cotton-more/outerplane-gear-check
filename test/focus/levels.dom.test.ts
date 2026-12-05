// @vitest-environment jsdom
// Focus levels on screen (HISTORY.md 0150 stage E): «Мои» in three groups with the advice above them, the card's level row
// and sheet — a move with «Вернуть», the core full of hand picks offers a swap, «Оставить как есть» silences a line; no
// roster scope — no groups and no level row.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '@/game/data/types';
import { createIndex } from '@/game/data';
import { TIPS } from '@/tour/registry';
import { focusInput, levelsOf, type Level } from '@/features/focus/levels';
import { adviceOf } from '@/features/focus/advice';
import { makeCtx } from '@/game/context';
import { TEXTS } from '@/i18n';

const D: Dataset = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/data.json', 'file://' + __filename)), 'utf8'));
const idx = createIndex(D);
const DONE = { v: 1, first: 'done', invited: true, seen: {}, known: Object.fromEntries(TIPS.map((tp) => [tp.id, tp.rev])), tips: false };
const ROSTER = D.chars.filter((c) => !c.fusionOf).map((c) => c.id);
const name = (id: string) => idx.CHAR[id].name;
let root: Root | null = null;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = () => {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1280 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 800 });
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
  history.replaceState(null, '', location.pathname); // an open card leaves its #slug
});

// the levels the page computes, for the expectations
const levelsWith = (manual: Record<string, Level> = {}, roster: string[] = ROSTER) => {
  const ctx = makeCtx(idx, { rosterOnly: true } as never, new Set(roster), TEXTS.en, new Map(), {}, {});
  return levelsOf(focusInput(ctx, manual, Date.now()));
};

async function mount(extra: Record<string, unknown> = {}, state: Record<string, unknown> = {}) {
  const saved = { lang: 'en', welcomeHidden: true, fitnoteHidden: true, tour: DONE, roster: ROSTER, state: { tab: 'chars', cOwned: true, ...state }, item: {}, ...extra };
  for (const [k, v] of Object.entries(saved)) localStorage.setItem('ogc.' + k, JSON.stringify(v));
  const { App } = await import('@/app/App');
  const { IndexContext } = await import('@/game/data/IndexContext');
  const el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  await act(async () => root!.render(createElement(IndexContext.Provider, { value: idx }, createElement(App))));
}
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const $$ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const click = async (el: HTMLElement | null | undefined) => { if (!el) throw new Error('no element'); await act(async () => el.click()); };
const button = (text: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent?.startsWith(text));
const groupNames = (l: Level) => $$(`.cg-${l} .ctile`).map((e) => e.getAttribute('title')?.split(' — ')[0]);
const radio = (text: string) => $$('[role="radio"]').find((b) => b.querySelector('b')?.textContent === text);
const gear = () => JSON.parse(localStorage.getItem('ogc.gear') ?? '{}');

describe('«Мои» in three groups', () => {
  it('the core, situational and bench groups hold the levels; headings count the heroes', async () => {
    const lv = levelsWith();
    expect(lv.known).toBe(true);
    await mount();
    expect($$('.cg-h > span').map((e) => e.textContent)).toEqual([
      `Core · 12`, `Situational · ${[...lv.of.values()].filter((h) => h.level === 'situ').length}`,
      ...(lv.bench ? [`Bench · ${[...lv.of.values()].filter((h) => h.level === 'bench').length}`] : []),
    ]);
    expect(new Set(groupNames('core'))).toEqual(new Set(lv.core.map(name)));
    expect($('#cgrid .ctile')).not.toBeNull(); // the tiles stay under #cgrid
  });

  it('«All» (no mode pressed) — one grid, no groups', async () => {
    await mount({}, { cOwned: false });
    expect($('.cgroup')).toBeNull();
    expect($('#cgrid .ctile')).not.toBeNull();
  });

  it('no roster scope — no groups, no level row in the card', async () => {
    await mount({ state: { tab: 'chars', cOwned: true, rosterOnly: false, charId: levelsWith().core[0] } });
    expect($('.cgroup')).toBeNull();
    expect($('.flevel')).toBeNull();
  });
});

describe('the card: level row and sheet', () => {
  it('a core hero: the pill, why («N guide fights»); the sheet moves a situational hero in, the message names who dropped, «Undo» brings it back', async () => {
    const lv = levelsWith();
    const out = [...lv.of.values()].find((h) => h.level === 'situ' && !h.fresh)!;
    const drops = levelsWith({ [out.id]: 'core' });
    const dropped = lv.core.filter((id) => !drops.core.includes(id));
    expect(dropped).toHaveLength(1);
    await mount({}, { charId: out.id });
    expect($('.flevel-pill')?.textContent).toBe('Situational ▾');
    expect($('.flevel-why')?.textContent).toContain(out.fights ? `${out.fights} guide fight` : 'in no guide fight');
    await click($('.flevel-pill'));
    expect(radio('Core')?.textContent).toContain(`${name(dropped[0])} drops out`);
    expect(radio('As the guides say')?.getAttribute('aria-checked')).toBe('true');
    await click(radio('Core'));
    expect($('.flevel-pill')?.textContent).toBe('Core ▾');
    expect($('.flevel-why')?.textContent).toContain('set by hand');
    expect(gear().focus).toEqual({ [out.id]: 'core' });
    expect($('.gear-toast')?.textContent).toContain(`Out of the core: ${name(dropped[0])}`);
    expect(groupNames('core')).toContain(name(out.id));
    expect(groupNames('core')).not.toContain(name(dropped[0]));
    await click(button('Undo', $('.gear-toast')!));
    expect(gear().focus).toBeUndefined();
    expect($('.flevel-pill')?.textContent).toBe('Situational ▾');
  });

  it('«As the guides say» clears her manual entry', async () => {
    const id = levelsWith().core[0];
    await mount({ gear: { v: 3, seq: 1, pieces: {}, pools: {}, focus: { [id]: 'bench' } } }, { charId: id });
    expect($('.flevel-pill')?.textContent).toBe('Bench ▾');
    await click($('.flevel-pill'));
    await click(radio('As the guides say'));
    expect($('.flevel-pill')?.textContent).toBe('Core ▾');
    expect(gear().focus).toBeUndefined();
  });

  it('the core full of hand picks: «the core is full — instead of X» (the weakest pick); the swap takes her out, the new one in', async () => {
    const lv = levelsWith();
    const picks = Object.fromEntries(lv.core.map((id) => [id, 'core' as Level]));
    const out = [...lv.of.values()].find((h) => h.level === 'situ')!;
    const weakest = lv.core[lv.core.length - 1];
    await mount({ gear: { v: 3, seq: 1, pieces: {}, pools: {}, focus: picks } }, { charId: out.id });
    await click($('.flevel-pill'));
    expect(radio('Core')?.textContent).toContain(`the core is full — instead of ${name(weakest)}`);
    await click(radio('Core'));
    const f = gear().focus;
    expect(f[out.id]).toBe('core');
    expect(f[weakest]).toBeUndefined();
    expect(Object.values(f).filter((x) => x === 'core')).toHaveLength(12);
  });
});

describe('review 0153: levels on the page', () => {
  it('S3: a hero pushed out of the core by hand picks — «Situational», the clause, and «now: Situational» for the guides row', async () => {
    const lv = levelsWith();
    const picks = [...lv.of.values()].filter((h) => h.level !== 'core' && !h.fresh).slice(0, 2).map((h) => h.id);
    const manual = Object.fromEntries(picks.map((id) => [id, 'core' as Level]));
    const pushed = levelsWith(manual).pushed[0];
    expect(pushed).toBeTruthy();
    await mount({ gear: { v: 3, seq: 1, pieces: {}, pools: {}, focus: manual } }, { charId: pushed });
    expect($('.flevel-pill')?.textContent).toBe('Situational ▾');
    expect($('.flevel-why')?.textContent).toContain('the core is full of hand picks');
    await click($('.flevel-pill'));
    expect(radio('As the guides say')?.textContent).toContain('now: Situational');
  });

  it('S4: fewer than 12 fighters — no bench group, no empty heading', async () => {
    const full = levelsWith();
    let roster: string[] = [];
    for (let k = 8; k >= 1; k--) {
      roster = [...full.order.slice(0, k), ...ROSTER.filter((id) => !full.order.includes(id)).slice(0, 6)];
      if (levelsWith({}, roster).order.length < 12) break;
    }
    const lv = levelsWith({}, roster);
    expect(lv.bench).toBe(false);
    await mount({ roster });
    expect($('.cg-core')).not.toBeNull();
    expect($('.cg-bench')).toBeNull();
  });

  it('N2: a search hides the advice block', async () => {
    const lv = levelsWith();
    const someone = [...lv.of.values()].find((h) => h.level === 'situ')!.id;
    await mount({ gear: { v: 3, seq: 1, pieces: {}, pools: {}, focus: { [lv.core[0]]: 'bench', [someone]: 'core' } } });
    const q = $('#char-q') as HTMLInputElement;
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const withAdvice = $('.fadvice') !== null || adviceOf(levelsWith()).length === 0;
    expect(withAdvice).toBe(true);
    await act(async () => { set.call(q, name(someone).slice(0, 5)); q.dispatchEvent(new Event('input', { bubbles: true })); });
    expect($('.fadvice')).toBeNull();
  });
});

describe('advice', () => {
  it('the first three lines + «N more»; «Leave as is» silences a line and saves its key', async () => {
    const lv = levelsWith({});
    const all = adviceOf(lv);
    await mount();
    if (!all.length) { expect($('.fadvice')).toBeNull(); return; }
    expect($$('.fadvice .fadv')).toHaveLength(Math.min(3, all.length));
    if (all.length > 3) {
      await click($('.fadv-more'));
      expect($$('.fadvice .fadv')).toHaveLength(all.length);
    }
    await click(button('Leave as is', $('.fadvice .fadv')!));
    expect(JSON.parse(localStorage.getItem('ogc.focus.quiet')!)).toEqual([all[0].key]);
    expect($$('.fadvice .fadv-hero b').map((e) => e.textContent)).not.toContain(name(all[0].id));
  });

  it('a weak hand pick: «Out of the core» puts her back to automatic', async () => {
    const lv = levelsWith();
    const idle = [...lv.of.values()].find((h) => h.fights === 0 && h.tier !== 'S' && !h.fresh)!;
    await mount({ gear: { v: 3, seq: 1, pieces: {}, pools: {}, focus: { [idle.id]: 'core' } } }, { charId: idle.id });
    const line = $('.fadv-own .fadv');
    expect(line).not.toBeNull();
    await click(button('Out of the core', line!));
    expect(gear().focus).toBeUndefined();
  });
});

describe('«Разобрать скамейку»', () => {
  const wait = async (sel: string) => {
    for (let i = 0; i < 100; i++) {
      const el = $(sel);
      if (el) return el;
      await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    }
    throw new Error('no ' + sel);
  };
  const speed = () => D.sets.find((s) => s.short === 'Speed')!.id;
  const P = (id: string, slot: string, lit: Record<string, number>) => ({ id, slot, grade: 'unique', setId: speed(), itemKey: null, main: null, yellow: lit, lit, bt: 4, at: '' });
  const pieces = { b1: P('b1', 'helmet', { SPD: 3, CHC: 2, CHD: 2, 'ATK%': 2 }), b2: P('b2', 'gloves', { SPD: 1, RES: 1, EFF: 1, HP: 1 }) };
  const benchHero = () => [...levelsWith().of.values()].find((h) => h.level === 'bench')!.id;

  it('S1: a bench hero whose only piece is a Legendary nobody takes — no button', async () => {
    const id = benchHero();
    const junk = P('j1', 'shoes', { RES: 1, EFF: 1, HP: 1, DEF: 1 });
    await mount({ gear: { v: 3, seq: 1, pieces: { j1: junk }, pools: { [id]: ['j1'] }, worn: { [id]: { shoes: 'j1' } } } });
    expect($('.cg-bench')).not.toBeNull();
    expect($('.cg-bench .cg-h .btn')).toBeNull();
  });

  it('S2: a changed step drops only its own tick, with a note; no signature or the same one — nothing dropped', async () => {
    const id = benchHero();
    // two good pieces: two equip steps
    const two = { ...pieces, b3: P('b3', 'shoes', { SPD: 3, CHC: 2, CHD: 2, 'ATK%': 2 }) };
    const gear0 = { v: 3, seq: 3, pieces: two, pools: { [id]: ['b1', 'b2', 'b3'] }, worn: { [id]: { helmet: 'b1', shoes: 'b3' } } };
    const open = async () => { await click($('.cg-bench .cg-h .btn')); await wait('.bench-sheet .batch-plan'); };
    const remount = async (benchWalk: unknown) => { await act(async () => root?.unmount()); root = null; document.body.innerHTML = ''; await mount({ gear: gear0, benchWalk }); await open(); };
    const stored = () => JSON.parse(localStorage.getItem('ogc.benchWalk')!);
    // no signature yet (first visit, or an old string one): saved silently, the ticks stay, no note
    await mount({ gear: gear0, benchWalk: { skip: [], done: ['dz'], walk: false, sig: { entries: '1:x', walk: '[]' } } });
    await open();
    expect($('.bench-sheet .bench-changed')).toBeNull();
    const sig = stored().sig;
    expect(stored().done).toEqual(['dz']);
    const keys = Object.keys(sig.walk);
    expect(keys.length).toBeGreaterThan(1);
    // the same signature: everything stays
    await remount({ skip: [], done: keys, walk: false, sig });
    expect($('.bench-sheet .bench-changed')).toBeNull();
    expect(stored().done).toEqual(keys);
    // one step changed (its content in the saved signature differs from the plan): only its tick goes
    await remount({ skip: [], done: keys, walk: false, sig: { ...sig, walk: { ...sig.walk, [keys[0]]: 'other' } } });
    expect($('.bench-sheet .bench-changed')?.textContent).toBe('The plan changed — 1 tick cleared. Check those steps in the game.');
    expect(stored().done).toEqual(keys.slice(1));
    expect(stored().sig).toEqual(sig);
    // a «Не брать» key for an entry that is the same piece: nothing dropped
    const n = Object.keys(sig.entries)[0];
    await remount({ skip: [`${n}>nobody`], done: keys, walk: false, sig });
    expect($('.bench-sheet .bench-changed')).toBeNull();
  });

  it('the button counts the bench pieces; the plan, the walk, «Записать план» with «Undo» — the pieces back with their hero', async () => {
    const lv = levelsWith();
    const bench = [...lv.of.values()].find((h) => h.level === 'bench');
    expect(lv.bench).toBe(true);
    const speed = D.sets.find((s) => s.short === 'Speed')!.id;
    const P = (id: string, slot: string, lit: Record<string, number>) => ({ id, slot, grade: 'unique', setId: speed, itemKey: null, main: null, yellow: lit, lit, bt: 4, at: '' });
    const pieces = { b1: P('b1', 'helmet', { SPD: 3, CHC: 2, CHD: 2, 'ATK%': 2 }), b2: P('b2', 'gloves', { SPD: 1, RES: 1, EFF: 1, HP: 1 }) };
    const gear0 = { v: 3, seq: 2, pieces, pools: { [bench!.id]: ['b1', 'b2'] }, worn: { [bench!.id]: { helmet: 'b1' } } };
    await mount({ gear: gear0 });
    const btn = $('.cg-bench .cg-h .btn');
    expect(btn?.textContent).toBe('Clear the bench · 2');
    await click(btn);
    expect($('.bench-sheet')).not.toBeNull();
    await wait('.bench-sheet .batch-plan');
    expect($$('.bench-sheet .brow').length).toBeGreaterThan(0);
    expect($('.bench-sheet .bwhose')?.textContent).toContain(name(bench!.id));
    // «From the bench:» under the receivers' block names the bench hero (her worn helmet is taken); one tour anchor only
    const checks = $$('.bench-sheet .bcheck');
    expect(checks.at(-1)?.textContent).toContain('From the bench:');
    expect(checks.at(-1)?.textContent).toContain(name(bench!.id));
    expect($$('[data-tour="bcheck"]').length).toBeLessThanOrEqual(1);
    expect($$('.bench-sheet [data-tour="bcheck"]').length).toBe(checks.length - 1);
    await click(button('Walk', $('.bench-sheet')!));
    await wait('.bench-sheet .bwalk');
    expect(JSON.parse(localStorage.getItem('ogc.benchWalk')!).walk).toBe(true);
    await click(button('All done', $('.bench-sheet')!));
    await click(button('Record', $('.batch-ask') ?? document.body));
    expect($('.bench-sheet')).toBeNull();
    expect($('.gear-toast')?.textContent).toMatch(/^Bench cleared: \d+ equipped, \d+ set aside\./);
    expect(gear().pools[bench!.id] ?? []).not.toEqual(['b1', 'b2']);
    expect(localStorage.getItem('ogc.benchWalk')).toBe('null');
    await click(button('Undo', $('.gear-toast')!));
    expect(gear().pools[bench!.id]).toEqual(['b1', 'b2']);
    expect(gear().worn[bench!.id]).toEqual({ helmet: 'b1' });
  });
});
