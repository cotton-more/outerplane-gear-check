// @vitest-environment jsdom
// «Transistone» in the app (HISTORY.md 0295): «Ещё» → «Transistone · N» → the list (tag) → «Did a Transistone» → Individual:
// the rerolled stat → the answer (better) → «Accepted — save» writes the piece and the lock; Total: four stats → the answer →
// saved, the lock gone; «Declined» changes nothing. Phone width, English.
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
const rin = D.chars.find((c) => c.name === 'Rin')!; // ATK › CHC › CHD › SPD › DMG UP%
const speed = D.sets.find((s) => s.short === 'Speed')!.id;
let root: Root | null = null;

const L = (id: string, lit: Record<string, number>, extra: object = {}) => ({ id, slot: 'helmet', grade: 'unique', setId: speed, itemKey: null, main: null, yellow: lit, lit, bt: 0, at: '', ...extra });
const GEAR = (lit: Record<string, number>, extra: object = {}): GearStore => ({
  v: 3, seq: 9, pieces: { r: L('r', lit, extra) } as never, pools: { [rin.id]: ['r'] }, worn: { [rin.id]: { helmet: 'r' } },
});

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

async function mount(gear: GearStore, state: Record<string, unknown> = { tab: 'eval' }) {
  const saved = { lang: 'en', welcomeHidden: true, tour: DONE, roster: [rin.id], state, item: {}, gear };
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
const byText = (sel: string, re: RegExp) => $$(sel).find((b) => re.test(b.textContent ?? ''));
const pickStat = async (label: string) => click($$('.subopt:not([disabled])').find((o) => o.textContent === label));

describe('«Transistone» from «More»', () => {
  it('the list: the tag by the useful stats; Individual → the rerolled stat → better → «Accepted» saves the piece and locks it', async () => {
    await mount(GEAR({ CHC: 4, CHD: 3, SPD: 3, RES: 2 }));
    await openMore();
    await click(moreButton(T.transistone.menu(1)));
    expect($$('.rf-row')).toHaveLength(1);
    expect($('.rf-row .tr-tag')?.textContent).toBe(T.transistone.tagIndividual('RES%'));
    expect($('.rf-row')?.textContent).toContain('Look for: ATK%');
    await click($('.rf-do'));
    expect($('.transistone-sheet')).not.toBeNull();
    expect($('.transistone-sheet .tr-look')?.textContent).toContain('Look for: ATK%');
    expect($('.transistone-sheet')?.textContent).toContain(T.transistone.nowIndividual('RES%'));
    await click(byText('.tr-pills button', /^Individual$/));
    await click($('.transistone-sheet .subrow .pick'));
    await pickStat('ATK%');
    expect($('.tr-ans')?.className).toContain('better');
    expect($('.tr-ans')?.textContent).toContain(T.transistone.better);
    expect($('.tr-ans')?.textContent).toContain(T.transistone.nextStop);
    expect(stored().pieces.r.lit).toEqual({ CHC: 4, CHD: 3, SPD: 3, RES: 2 }); // nothing saved yet
    await click(byText('.tr-act .btn', new RegExp(T.transistone.accept)));
    const p = stored().pieces.r as { lit: Record<string, number>; open?: string };
    expect(Object.entries(p.lit)).toEqual([['CHC', 4], ['CHD', 3], ['SPD', 3], ['ATK%', 2]]);
    expect(p.open).toBe('ATK%');
    expect($('.transistone-sheet')?.textContent).toContain(T.transistone.saved);
    expect($('.transistone-sheet')?.textContent).toContain(T.transistone.locked('ATK%'));
  });

  it('Total: four stats entered one by one; the answer waits for all four; «Declined» changes nothing; saved → no lock', async () => {
    await mount(GEAR({ RES: 3, EFF: 3, HP: 2, DEF: 1 }, { open: 'HP' }));
    await openMore();
    await click(moreButton(T.transistone.menu(1)));
    expect($('.rf-row .tr-tag')?.textContent).toBe(T.transistone.tagTotal); // locked, the open stat is useless — only Total frees it
    await click($('.rf-do'));
    expect($('.transistone-sheet')?.textContent).toContain(T.transistone.locked('HP'));
    for (const k of ['ATK%', 'CHC', 'CHD']) { await click($('.transistone-sheet .subadd')); await pickStat(k); }
    expect($('.tr-ans')).toBeNull();
    expect($('.transistone-sheet')?.textContent).toContain(T.transistone.enterAll);
    expect(($('.tr-act .btn.primary') as HTMLButtonElement).disabled).toBe(true);
    await click($('.transistone-sheet .subadd'));
    await pickStat('SPD');
    expect($('.tr-ans')?.className).toContain('better');
    await click(byText('.tr-act .btn', new RegExp(`^${T.transistone.decline}$`)));
    expect($('.transistone-sheet')).toBeNull();
    expect((stored().pieces.r as { lit: object }).lit).toEqual({ RES: 3, EFF: 3, HP: 2, DEF: 1 });
    // again, and accept
    await openMore();
    await click(moreButton(T.transistone.menu(1)));
    await click($('.rf-do'));
    for (const k of ['ATK%', 'CHC', 'CHD', 'SPD']) { await click($('.transistone-sheet .subadd')); await pickStat(k); }
    await click(byText('.tr-act .btn', new RegExp(T.transistone.accept)));
    const p = stored().pieces.r as { lit: Record<string, number>; open?: string };
    expect(Object.keys(p.lit)).toEqual(['ATK%', 'CHC', 'CHD', 'SPD']);
    expect(p.open).toBeUndefined();
  });

  it('a good piece is not listed — no menu item', async () => {
    await mount(GEAR({ CHC: 4, CHD: 3, SPD: 3, 'ATK%': 2 }));
    await openMore();
    expect($$('.more button').some((b) => /^Transistone/.test(b.textContent ?? ''))).toBe(false);
  });
});
