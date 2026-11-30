// @vitest-environment jsdom
// «Reforge» in the app (HISTORY.md 0290): «Ещё» → «Reforge · N» → the list (filter) → «Сделал Reforge» → a level tap saves
// the piece and shows the answer → «Give» moves the piece to Rin with «Equip in game» and «Undo»; «Did a Reforge» on the
// piece card of a worn piece opens the same sheet. Phone width, English.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { Dataset } from '@/game/data/types';
import type { GearStore } from '@/features/gear/model/gear';
import { TIPS } from '@/tour/registry';
import { TEXTS } from '@/i18n';
import { moreButton, openMore } from '../app/more';

const D: Dataset = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/data.json', 'file://' + __filename)), 'utf8'));
const DONE = { v: 1, first: 'done', invited: true, seen: {}, known: Object.fromEntries(TIPS.map((tp) => [tp.id, tp.rev])), tips: false };
const T = TEXTS.en;
const char = (name: string) => D.chars.find((c) => c.name === name)!;
const [caren, rin] = ['Caren', 'Rin'].map(char);
const speed = D.sets.find((s) => s.short === 'Speed')!.id;
let root: Root | null = null;

const E = (id: string, lit: Record<string, number>) => ({ id, slot: 'helmet', grade: 'rare', setId: speed, itemKey: null, main: null, yellow: lit, lit, bt: 0, at: '' });
// Caren wears c (lucky DEF%/DEF for her, ATK% for Rin — test/reforge/reforge.test.ts); Rin wears r, 0.1 point below it for him
const GEAR: GearStore = {
  v: 3, seq: 9, pieces: { c: E('c', { CHC: 2, CHD: 1, SPD: 1 }), r: E('r', { CHC: 2, CHD: 1, 'DMG UP%': 1 }) } as never,
  pools: { [caren.id]: ['c'], [rin.id]: ['r'] }, worn: { [caren.id]: { helmet: 'c' }, [rin.id]: { helmet: 'r' } },
};

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = () => {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 411 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 564 });
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
});

async function mount(state: Record<string, unknown> = { tab: 'eval' }) {
  const saved = { lang: 'en', welcomeHidden: true, tour: DONE, roster: [caren.id, rin.id], state, item: {}, gear: GEAR };
  for (const [k, v] of Object.entries(saved)) localStorage.setItem('ogc.' + k, JSON.stringify(v));
  const { App } = await import('@/app/App');
  const { IndexContext } = await import('@/game/data/IndexContext');
  const { createIndex } = await import('@/game/data');
  const el = document.createElement('div');
  document.body.append(el);
  root = createRoot(el);
  await act(async () => root!.render(createElement(IndexContext.Provider, { value: createIndex(D) }, createElement(App))));
}
const $ = (sel: string) => document.querySelector<HTMLElement>(sel);
const $$ = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)];
const click = async (el: HTMLElement | null | undefined) => { if (!el) throw new Error('no element'); await act(async () => el.click()); };
const stored = (): GearStore => JSON.parse(localStorage.getItem('ogc.gear')!);

describe('«Reforge» from «More»', () => {
  it('the list: both worn Epic, lucky lines, the filter; «Did a Reforge» → a level tap → the answer → «Give» → «Undo»', async () => {
    await mount();
    await openMore();
    await click(moreButton(T.reforge.menu(2)));
    expect($$('.rf-row')).toHaveLength(2);
    const mine = $$('.rf-row').find((r) => r.textContent!.includes(caren.name))!;
    // the dashed 4th: DEF%, DEF green (hers), ATK% plain; below — «+ATK%» with Rin, no T or points on the row
    expect([...mine.querySelectorAll('.rf-subs .rf-ghost span')].map((x) => `${x.textContent!.replace(' · ', '')}${x.className === 'ok' ? '✓' : ''}`)).toEqual(['DEF%✓', 'DEF✓', 'ATK%']);
    expect([...mine.querySelectorAll('.rf-for')].map((x) => x.textContent)).toEqual([`+ATK%${rin.name}`]);
    expect(mine.querySelector('.bt, .wpts')).toBeNull();
    // filter: weapons — none; again — all
    await click($$('.reforge .fbtn').find((b) => b.textContent === T.reforge.kinds.weapon));
    expect($$('.rf-row')).toHaveLength(0);
    expect($('.reforge')?.textContent).toContain(T.reforge.none);
    await click($$('.reforge .fbtn').find((b) => b.textContent === T.reforge.kinds.weapon));
    // the sheet: lucky lines until something changes
    await click($$('.rf-row').find((r) => r.textContent!.includes(caren.name))!.querySelector<HTMLElement>('.rf-do'));
    expect($('.reforge-sheet')).not.toBeNull();
    expect($('.rf-answer')).toBeNull();
    // CHC 2 → 4: saved at once, the answer
    await click($('.reforge-sheet .subrow .roll-b button:nth-child(4)'));
    expect(stored().pieces.c.lit.CHC).toBe(4);
    const answer = $('.rf-answer')!.textContent!;
    expect(answer).toContain(caren.name);
    expect(answer).toContain(T.reforge.giveHead);
    expect(answer).toContain(rin.name);
    // «Give»: the piece is Rin's now, Caren's slot empty, a line in «Equip in game», «Undo» brings it back
    await click($('.rf-give .btn'));
    expect(stored().worn?.[rin.id]?.helmet).toBe('c');
    expect(stored().worn?.[caren.id]).toBeUndefined();
    expect(JSON.parse(localStorage.getItem('ogc.ingame')!).lines.map((l: { hero: string; piece: string }) => `${l.hero}:${l.piece}`)).toEqual([`${rin.id}:c`]);
    expect($('.reforge-sheet')).toBeNull();
    const toast = $$('.toast, [role="status"]').find((x) => x.textContent!.includes(T.ui.undoAction));
    await click([...toast!.querySelectorAll<HTMLElement>('button')].find((b) => b.textContent === T.ui.undoAction));
    expect(stored().worn?.[caren.id]?.helmet).toBe('c');
    expect(stored().worn?.[rin.id]?.helmet).toBe('r');
    expect(JSON.parse(localStorage.getItem('ogc.ingame') ?? 'null')?.lines ?? []).toEqual([]); // the line went with «Undo»
  });
});

describe('«Did a Reforge» on the piece card', () => {
  it('a worn piece: the button opens the Reforge sheet in place; closing it goes back to the card', async () => {
    await mount({ tab: 'chars', charId: caren.id });
    await click($('.wcard'));
    const btn = $$('.piece-act .btn').find((b) => b.textContent === T.reforge.done);
    await click(btn);
    expect($('.reforge-sheet')).not.toBeNull();
    await click($$('.reforge-sheet .piece-act .btn').find((b) => b.textContent === T.ui.pieceDone));
    expect($('.reforge-sheet')).toBeNull();
    expect($$('.piece-act .btn').some((b) => b.textContent === T.reforge.done)).toBe(true);
  });
});
