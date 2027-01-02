// @vitest-environment jsdom
// Форма на телефоне (360px): без вердикта (нет сета, main или предмета) карточка вердикта не встаёт на место сетки,
// а то, чего не хватает, выделено; как только выбрано — карточка появляется. «T4» (у брони и Legendary оружия и
// аксессуара) и сегменты 1–6.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Dataset } from '@/game/data/types';
import { TIPS } from '@/tour/registry';

const D: Dataset = JSON.parse(readFileSync(fileURLToPath(new URL('../fixtures/data.json', 'file://' + __filename)), 'utf8'));
// обучение пройдено, все подсказки знакомы — «Что нового» нет
const DONE = { v: 1, first: 'done', invited: true, seen: {}, known: Object.fromEntries(TIPS.map((tp) => [tp.id, tp.rev])), tips: false };
let root: Root | null = null;

beforeAll(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  Element.prototype.scrollIntoView = () => {};
  window.matchMedia = ((q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} })) as never;
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 360 });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: 740 });
});

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = '';
  localStorage.clear();
});

async function mount(state: Record<string, unknown>, item: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  const saved = { lang: 'en', welcomeHidden: true, tour: DONE, state: { tab: 'eval', ...state }, item, ...extra };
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

describe('без вердикта карточки нет, нужное поле выделено', () => {
  // owner 2026-11-22: a weapon's main is the gold pill next to the grade (ATK% / HP% / DEF%), the grid is for substats at once
  const pill = () => [...document.querySelectorAll<HTMLButtonElement>('.mainpill .lv-seg')];
  const pillBtn = (k: string) => pill().find((b) => b.textContent === k)!;
  it('Epic оружие: сабстаты есть, main нет — main в «таблетке» у грейда, она выделена; сетка — сабстаты; выбрал main — карточка', async () => {
    await mount({ slot: 'weapon', grade: 'rare' }, { subs: { SPD: 1, CHC: 1, CHD: 1 } });
    expect($('.vcard')).toBeNull();
    expect($('.statgrid.main-mode')).toBeNull();
    expect(pill().filter((b) => !b.disabled).map((b) => b.textContent).sort()).toEqual(['ATK%', 'DEF%', 'HP%']);
    expect($('[data-tour="pick"].need')).toBeTruthy();
    await act(async () => pillBtn('ATK%').click());
    expect($('[data-tour="pick"].need')).toBeNull();
    expect($('.vcard')).toBeTruthy();
    expect($('.vcard .stamp')?.textContent).not.toBe('…');
  });

  it('броня без сета: выделено поле сета; пока сабстатов нет — ничего не выделяем', async () => {
    await mount({ slot: 'armor', grade: 'rare' }, {});
    expect($('[data-tour="pick"].need')).toBeNull();
    await act(async () => root?.unmount());
    document.body.innerHTML = '';
    await mount({ slot: 'armor', grade: 'rare' }, { subs: { SPD: 1, CHC: 1, CHD: 1 } });
    expect($('.vcard')).toBeNull();
    expect($('[data-tour="pick"].need')).toBeTruthy();
  });

  it('оружие: main ATK% в «таблетке» — клетка ATK% становится «main» и сабстатом не бывает; нажатие снимает main', async () => {
    await mount({ slot: 'weapon', grade: 'rare' }, {});
    await act(async () => pillBtn('ATK%').click());
    expect(pillBtn('ATK%').getAttribute('aria-pressed')).toBe('true');
    const cell = $('.statgrid .sg.is-main');
    expect(cell?.textContent).toContain('ATK%');
    await act(async () => cell!.click());
    expect(pill().some((b) => b.getAttribute('aria-pressed') === 'true')).toBe(false);
    expect($('.statgrid.main-mode')).toBeNull();
  });

  it('Legendary оружие с main, но без предмета: выделено поле предмета', async () => {
    await mount({ slot: 'weapon', grade: 'unique' }, { subs: { SPD: 1 } });
    expect($('[data-tour="pick"].need')).toBeTruthy(); // the main first — the pill
    await act(async () => pill().find((b) => !b.disabled)!.click());
    expect($('[data-tour="item"].need')).toBeTruthy();
    expect($('[data-tour="pick"].need')).toBeNull();
  });

  it('предмет с одним main (Ether Blade — только HP%): main ставится сам, остальные в «таблетке» недоступны', async () => {
    await mount({ slot: 'weapon', grade: 'unique' }, { main: 'ATK%' });
    await act(async () => $('[data-tour="item"]')!.click());
    const blade = [...document.querySelectorAll<HTMLButtonElement>('.drawer button.item')].find((b) => b.textContent?.includes('Ether Blade'))!;
    await act(async () => blade.click());
    expect(pillBtn('HP%').getAttribute('aria-pressed')).toBe('true');
    expect(pill().filter((b) => b.disabled).map((b) => b.textContent).sort()).toEqual(['ATK%', 'DEF%']);
  });

  // an accessory: the first tap in the grid is the main, then the gold chip; the chip puts the grid back, the substats stay
  it('аксессуар: main из сетки встаёт чипом; чип возвращает выбор main, другой main заменяет, сабстаты остаются', async () => {
    await mount({ slot: 'accessory', grade: 'rare' }, {});
    expect($('.statgrid.main-mode')).toBeTruthy();
    await act(async () => $('.statgrid.main-mode .sg[aria-label="CHD"]')!.click());
    expect($('.mainchip')?.textContent).toContain('Crit DMG');
    expect($('.statgrid.main-mode')).toBeNull();
    await act(async () => $('.statgrid .sg[aria-label="SPD"], .statgrid .sg[title="SPD"]')?.click());
    await act(async () => $('.mainchip')!.click());
    expect($('.statgrid.main-mode .sg.cur')?.getAttribute('aria-label')).toBe('CHD');
    // the same main again — closes, keeps it
    await act(async () => $('.statgrid.main-mode .sg.cur')!.click());
    expect($('.mainchip')?.textContent).toContain('Crit DMG');
    await act(async () => $('.mainchip')!.click());
    await act(async () => $('.statgrid.main-mode .sg[aria-label="RES"]')!.click());
    expect($('.mainchip')?.textContent).toContain('Resilience');
    expect($('.statgrid.main-mode')).toBeNull();
  });
});

// кубика Reforge нет (решение владельца 2026-10-01): вердикт — по вещи как есть, без «какой 4-й вытянет».
// Шаг 11: было — ещё проверки «нет .dice / .lucky-dot / .v-gamble»; этих классов в src больше нет, проверки проходили
// всегда — убраны. Остались те, что смотрят на текст вердикта. Тест «на плашке штамп без кубика» (ширина 420) убран:
// без .dice в нём оставалось только «штамп на плашке есть»
describe('свежая Epic с тремя сабстатами — без Reforge в вердикте', () => {
  const attack = D.sets.find((s) => s.short === 'Attack')!.id;

  it('«Разобрать»: строка карточки — причина, в подписи для диктора Reforge нет', async () => {
    await mount({ slot: 'helmet', grade: 'rare' }, { setId: attack, subs: { 'ATK%': 1, CHC: 1, RES: 1 } });

    expect($('.vcard .stamp')?.textContent).toBe('Dismantle');
    expect($('.vcard .vc-line')).toBeTruthy();
    expect($('.vcard')?.getAttribute('aria-label')).not.toMatch(/Reforge/);
  });

  // было (в тесте выше): «в окне 4-го — без точек» удачных статов кубика; точек нет вовсе — проверяем само окно
  it('«+ 4-й сабстат» на форме: статы вещи недоступны, остальные — да', async () => {
    await mount({ slot: 'helmet', grade: 'rare' }, { setId: attack, subs: { 'ATK%': 1, CHC: 1, RES: 1 } });

    await act(async () => $('.subadd')!.click());

    const opt = (k: string) => document.querySelector<HTMLButtonElement>(`.subopt[data-tour-item="${k}"]`);
    expect(['ATK%', 'CHC', 'RES', 'CHD'].map((k) => opt(k)?.disabled)).toEqual([true, true, true, false]);
  });

  it('«Временно», подробности: в «Прокачке» — Enhance и «Breakthrough можно», строк Reforge нет', async () => {
    await mount({ slot: 'helmet', grade: 'rare' }, { setId: attack, subs: { 'DMG UP%': 2, 'ATK%': 3, CHD: 3 } });
    await act(async () => $('.vcard')!.click());

    expect($('.vcard .stamp')?.textContent).toBe('Stopgap');
    const plan = [...document.querySelectorAll('.v-plan li')].map((li) => li.textContent);
    expect(plan).toEqual(['Enhance to +10 right away: it raises the main stat.', 'Breakthrough — optional: T4 counts toward the set bonus.']);
  });
});

// «T4» рядом с сетом (шаг 8): бонус сета считается по Breakthrough — у каждой вещи свой. Решение владельца 2026-10-01/02:
// и рядом с предметом Legendary оружия и аксессуара — материал такого же предмета
describe('Breakthrough T0–T4 на форме (HISTORY.md 0270)', () => {
  const set = (short: string) => D.sets.find((s) => s.short === short)!.id;
  const chip = () => $('.formrow .btseg');
  // the pressed segment: 'T0'…'T4', null — none
  const pressed = () => chip()?.querySelector('[aria-pressed="true"]')?.getAttribute('aria-label') ?? null;
  const seg = (n: number) => chip()?.querySelector<HTMLElement>(`[aria-label="T${n}"]`) ?? null;
  const click = async (el: HTMLElement | null | undefined) => { if (!el) throw new Error('нет элемента'); await act(async () => el.click()); };
  const key = async (k: string) => { await act(async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); }); };

  it.each(['helmet', 'armor', 'gloves', 'shoes'])('броня (%s): «T4» есть, не нажата; подпись и подсказка — из текстов', async (slot) => {
    await mount({ slot, grade: 'unique' }, { setId: set('Speed') });
    expect(pressed()).toBe('T0');
    expect([...chip()!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['0', '1', '2', '3', '4']);
    expect(chip()?.getAttribute('aria-label')).toBe('Breakthrough');
    expect(chip()?.getAttribute('title')).toBe('Breakthrough T0–T4 — the set bonus counts from T4');
  });

  // было (В4): у оружия и аксессуара «T4» нет; 0270 — у Legendary в строке предмета, у Epic — после main. С 2026-11-22
  // (owner): два ряда при любом грейде — грейд + предмет (у Epic — его имя в игре, выбирать нечего), затем main + T
  it.each(['weapon', 'accessory'])('Legendary %s: T — в ряду main, не нажата; подсказка — про Breakthrough, не про сет', async (slot) => {
    await mount({ slot, grade: 'unique' }, {});
    expect(pressed()).toBe('T0');
    expect(chip()?.closest('.formrow')?.querySelector('[data-tour="pick"]')).toBeTruthy();
    expect(chip()?.getAttribute('title')).toBe('Breakthrough T0–T4 — at T4 no more copies are needed');
  });

  const layout = () => [...document.querySelectorAll('.form .formrow')].map((r) => [...r.children].map((c) => c.getAttribute('data-tour') ?? c.className.split(' ')[0]));
  it.each(['weapon', 'accessory'])('Legendary %s: грейд + предмет, затем main + T', async (slot) => {
    await mount({ slot, grade: 'unique' }, {});
    expect(layout()).toEqual([['grade', 'item'], ['pick', 'bt']]);
  });

  it.each([['weapon', 'Steel Sword'], ['accessory', 'Steel Necklace']])('Epic %s: те же два ряда, вместо предмета — «%s»', async (slot, name) => {
    await mount({ slot, grade: 'rare' }, {});
    expect(layout()).toEqual([['grade', 'lv-pill'], ['pick', 'bt']]);
    expect($('.itempill.fixed')?.textContent).toBe(name);
  });

  it('оружие: другой предмет снимает «T4»', async () => {
    const [a, b] = D.weapons.filter((i) => i.grade === 'unique' && i.star === 6);
    await mount({ slot: 'weapon', grade: 'unique' }, { itemKey: a.key, main: a.mains[0], t4: true });
    expect(pressed()).toBe('T4');

    await click($('[data-tour="item"]'));
    await click([...document.querySelectorAll<HTMLElement>('.drawer .item')].find((el) => el.textContent?.includes(b.name)));
    expect(pressed()).toBe('T0');
  });

  // Anarky: годная Pen-броня Epic T0 в пуле; новая Pen-броня Epic с мусором — материал её Breakthrough. С «T4» новая
  // с «T4» — тоже: T4-вещь, которую никто не носит, — корм, и цель «сразу станет T4» (MODEL.md §4 item 3a)
  it('нажатие меняет вход вердикта: без «T4» — Breakthrough для брони Anarky, с «T4» — тоже, но «сразу станет T4»', async () => {
    const anarky = D.chars.find((c) => c.name === 'Anarky')!;
    const P = (id: string, slot: string, setId: string, yellow: Record<string, number>, o: Record<string, unknown> = {}) =>
      ({ id, slot, grade: 'unique', setId, itemKey: null, main: null, yellow, lit: yellow, bt: 4, at: '', ...o });
    const good = { 'DEF%': 2, CHC: 2, CHD: 2, SPD: 1 };
    const pcs = [P('a1', 'helmet', set('Defense'), good), P('a2', 'gloves', set('Defense'), good), P('a3', 'shoes', set('Penetration'), good),
      P('a4', 'armor', set('Penetration'), { 'DEF%': 3, CHC: 3, CHD: 2 }, { grade: 'rare', bt: 0 })];
    const gear = { v: 3, seq: 4, pieces: Object.fromEntries(pcs.map((p) => [p.id, p])), pools: { [anarky.id]: ['a1', 'a2', 'a3', 'a4'] } };
    await mount({ slot: 'armor', grade: 'rare' }, { setId: set('Penetration'), subs: { HP: 1, 'DMG RED%': 1, RES: 1 } }, { gear, roster: [anarky.id] });
    expect($('.vcard .stamp')?.textContent).toBe('Fodder');
    expect($('.vcard .vc-title')?.textContent).toBe("Breakthrough for Anarky's armor");

    await click(seg(4));

    expect(pressed()).toBe('T4');
    expect($('.vcard .stamp')?.textContent).toBe('Fodder');
    await click($('.vcard'));
    expect($('.v-plan, .vdrawer')?.textContent).toContain("Do it now: this one is T4 — Anarky's armor goes straight to T4.");
  });

  it('правка сабстата «T4» не снимает; «Следующий» — снимает', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: set('Speed'), subs: { SPD: 1, CHC: 1 } });
    await click(seg(4));
    await click($('.subrow .roll-b button:nth-child(3)'));
    expect(pressed()).toBe('T4');

    await click($('.actions .btn.primary'));

    expect(pressed()).toBe('T0');
  });

  it('смена грейда снимает «T4»', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: set('Speed'), t4: true });
    expect(pressed()).toBe('T4');

    await click($('.grade.rare'));

    expect(pressed()).toBe('T0');
  });

  it('смена сета снимает «T4»; тот же сет — нет', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: set('Speed'), t4: true });
    await click($('[data-tour="pick"]'));
    await click($('.drawer [data-tour-item="Speed"]'));
    expect(pressed()).toBe('T4');

    await click($('[data-tour="pick"]'));
    await click($('.drawer [data-tour-item="Attack"]'));

    expect(pressed()).toBe('T0');
  });

  it('the T / Е key does nothing now (no hotkey for Breakthrough)', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: set('Speed') });
    await key('t');
    await key('е');
    expect(pressed()).toBe('T0');
  });

  it('an unknown T (an old record) shows «T?» with no segment pressed on the form', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: set('Speed'), bt: null });
    expect(document.querySelector('[data-tour="bt"]')?.classList.contains('unknown')).toBe(true);
    expect(pressed()).toBeFalsy();
  });

  it('a segment sets the exact T: «Надеть» input carries it (persisted as bt)', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: set('Speed'), bt: 2 });
    expect(pressed()).toBe('T2');
    await click(seg(3));
    expect(pressed()).toBe('T3');
    expect(JSON.parse(localStorage.getItem('ogc.item')!)).toMatchObject({ bt: 3 });
  });
});

// сегменты 1–6 (шаг 8): 5–6 — после Reforge; сумма не выше предела грейда (game/item/subs levelCap)
describe('сегменты 1–6', () => {
  const speed = () => D.sets.find((s) => s.short === 'Speed')!.id;
  const btn = (row: number, n: number) => $(`.subrow:nth-child(${row}) .roll-b button:nth-child(${n})`);
  const level = (row: number) => document.querySelector(`.subrow:nth-child(${row}) .roll-b [aria-pressed="true"]`)?.textContent;
  const click = async (el: HTMLElement | null) => { if (!el) throw new Error('нет элемента'); await act(async () => el.click()); };

  it('кнопки 1–6; у 5 и 6 — подсказка «после Reforge», у 1–4 подсказки нет', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed(), subs: { SPD: 1 } });
    const all = [...document.querySelectorAll('.subrow .roll-b button')];
    expect(all.map((b) => b.textContent)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect(all.map((b) => b.getAttribute('title'))).toEqual([null, null, null, null, '5–6 — after Reforge', '5–6 — after Reforge']);
  });

  it('кнопки 5 и 6 ставят уровень', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed(), subs: { SPD: 1, CHC: 1 } });
    await click(btn(1, 5));
    expect(level(1)).toBe('5');

    await click(btn(1, 6));

    expect(level(1)).toBe('6');
    expect($('.seg-cap')).toBeNull();
  });

  it('нажатие сверх предела (Legendary 22): уровень тот же, строка «больше 22 не бывает»; следующая правка её убирает', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed(), subs: { SPD: 6, CHC: 6, CHD: 6, 'DEF%': 4 } });

    await click(btn(4, 5));

    expect(level(4)).toBe('4');
    expect($('.seg-cap')?.textContent).toBe("A piece can't have more than 22 segments — check the substats.");
    await click(btn(4, 3));
    expect(level(4)).toBe('3');
    expect($('.seg-cap')).toBeNull();
  });

  it('Epic — предел 17', async () => {
    await mount({ slot: 'helmet', grade: 'rare' }, { setId: speed(), subs: { SPD: 6, CHC: 6, CHD: 5 } });

    await click(btn(3, 6));

    expect(level(3)).toBe('5');
    expect($('.seg-cap')?.textContent).toBe("A piece can't have more than 17 segments — check the substats.");
  });
  // находка 9: было — 4-й сабстат сверх предела не добавлялся молча (окно закрылось, строки нет)
  it('«+ 4-й сабстат» сверх предела (Epic 6/6/5 = 17): сабстатов 3, строка «больше 17 не бывает»', async () => {
    await mount({ slot: 'helmet', grade: 'rare' }, { setId: speed(), subs: { SPD: 6, CHC: 6, CHD: 5 } });
    await click($('.subadd'));
    const atk = $('.subopt[data-tour-item="ATK%"]') as HTMLButtonElement | null; // HP% у шлема — main
    expect(atk?.disabled).toBe(false);

    await click(atk);

    expect(document.querySelectorAll('.subrow')).toHaveLength(3);
    expect($('.seg-cap')?.textContent).toContain('17');
  });

  it('сетка сверх предела (Epic 6/6/5 без сета): окна уровня нет, сабстат не добавлен, та же строка; снять стат сеткой можно', async () => {
    await mount({ slot: 'helmet', grade: 'rare' }, { subs: { SPD: 6, CHC: 6, CHD: 5 } });

    await click($('.statgrid .sg[data-tour-item="ATK%"]'));

    expect($('.drawer.lvl')).toBeNull();
    expect(document.querySelectorAll('.subrow')).toHaveLength(3);
    expect($('.seg-cap')?.textContent).toContain('17');
    await click($('.statgrid .sg[data-tour-item="CHD"]'));
    expect(document.querySelectorAll('.subrow')).toHaveLength(2);
    expect($('.seg-cap')).toBeNull();
  });
});

// окно уровня (LevelAsk): нажатие в сетке — окно у клетки с кнопками 1–6; уровень — стат встаёт в строку с ним,
// отмена — стата нет
describe('окно уровня после сетки', () => {
  const speed = () => D.sets.find((s) => s.short === 'Speed')!.id;
  const click = async (el: HTMLElement | null) => { if (!el) throw new Error('нет элемента'); await act(async () => el.click()); };
  const grid = (k: string) => $(`.statgrid .sg[data-tour-item="${k}"]`);
  const lvl = (n: number) => $(`.drawer.lvl .roll-b button:nth-child(${n})`);
  const rows = () => [...document.querySelectorAll('.subrow')].map((r) =>
    [r.querySelector('.subkey')?.getAttribute('data-tour-item'), r.querySelector('.roll-b [aria-pressed="true"]')?.textContent]);
  const key = (k: string) => act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); });

  it('нажатие в сетке — окно со статом в заголовке и кнопками 1–6, ни одна не нажата; в строках стата ещё нет', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed() });

    await click(grid('ATK%'));

    expect($('.drawer-back.pop .drawer.lvl')).toBeTruthy();
    expect($('.drawer.lvl h3')?.textContent).toBe('ATK% — how many segments?');
    expect([...document.querySelectorAll('.drawer.lvl .roll-b button')].map((b) => b.textContent)).toEqual(['1', '2', '3', '4', '5', '6']);
    expect($('.drawer.lvl [aria-pressed="true"]')).toBeNull();
    expect(rows()).toEqual([]);
  });

  it('уровень в окне — стат в строке с ним, окно закрыто; следующий встаёт ниже', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed() });

    await click(grid('SPD'));
    await click(lvl(3));
    await click(grid('CHC'));
    await click(lvl(1));

    expect($('.drawer.lvl')).toBeNull();
    expect(rows()).toEqual([['SPD', '3'], ['CHC', '1']]);
  });

  it('✕, нажатие мимо окна и Esc — стат не добавлен', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed(), subs: { SPD: 2 } });

    await click(grid('CHC'));
    await click($('.drawer.lvl .drawer-x'));
    await click(grid('CHC'));
    await click($('.drawer-back.pop'));
    await click(grid('CHC'));
    await key('Escape');

    expect($('.drawer.lvl')).toBeNull();
    expect(rows()).toEqual([['SPD', '2']]);
  });

  it('отмеченный стат в сетке снимается сразу, без окна', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed(), subs: { SPD: 2, CHC: 3 } });

    await click(grid('SPD'));

    expect($('.drawer.lvl')).toBeNull();
    expect(rows()).toEqual([['CHC', '3']]);
  });

  it('клавиши 1–6 в окне ставят уровень, а не слот', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed() });

    await click(grid('SPD'));
    await key('4');

    expect(rows()).toEqual([['SPD', '4']]);
    expect($('.slot[aria-pressed="true"]')?.getAttribute('aria-label')).toBe('Helmet');
  });

  it('уровень сверх предела (Legendary 6/6/6 + 5 = 23): окно остаётся, в нём строка «больше 22 не бывает»; 4 — встаёт', async () => {
    await mount({ slot: 'helmet', grade: 'unique' }, { setId: speed(), subs: { SPD: 6, CHC: 6, CHD: 6 } });
    await click(grid('ATK%'));

    await click(lvl(5));

    expect($('.drawer.lvl .seg-cap')?.textContent).toContain('22');
    expect(rows()).toHaveLength(3);
    await click(lvl(4));
    expect($('.drawer.lvl')).toBeNull();
    expect(rows()).toEqual([['SPD', '6'], ['CHC', '6'], ['CHD', '6'], ['ATK%', '4']]);
  });

  it('«+ 4-й сабстат» у Epic — без окна уровня, с уровнем 1', async () => {
    await mount({ slot: 'helmet', grade: 'rare' }, { setId: speed(), subs: { SPD: 2, CHC: 2, CHD: 2 } });
    await click($('.subadd'));

    await click($('.subopt[data-tour-item="ATK%"]'));

    expect($('.drawer.lvl')).toBeNull();
    expect(rows()).toEqual([['SPD', '2'], ['CHC', '2'], ['CHD', '2'], ['ATK%', '1']]);
  });
});

// Legendary item picker: typing that leaves exactly one item picks it; no auto-focus without a mouse (phone keyboard)
describe('окно предмета: поиск', () => {
  const click = async (el: HTMLElement | null) => { if (!el) throw new Error('нет элемента'); await act(async () => el.click()); };
  const type = (v: string) => act(async () => {
    const input = $('#item-q') as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, v);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const names = () => [...document.querySelectorAll('.drawer .item b')].map((el) => el.textContent);
  const open = async () => {
    const a = D.weapons.find((i) => i.grade === 'unique' && i.star === 6)!;
    await mount({ slot: 'weapon', grade: 'unique' }, { itemKey: a.key, main: a.mains[0] });
    await click($('[data-tour="item"]'));
  };

  it('по алфавиту; на телефоне поле поиска без фокуса', async () => {
    await open();
    expect(names()).toEqual([...names()].sort((a, b) => a!.localeCompare(b!)));
    expect(document.activeElement).not.toBe($('#item-q'));
  });

  // fake timers: the 750 ms pause before the pick costs the test nothing
  const wait = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });
  afterEach(() => { vi.useRealTimers(); });

  it('осталось несколько — окно открыто; остался один — подсвечен, через 750 мс выбран, окно закрыто', async () => {
    await open();
    vi.useFakeTimers();
    await type('gorgon');
    expect(names()).toHaveLength(5);
    expect($('.drawer .item.soon')).toBeNull();
    await type('twin b');
    expect($('.drawer .item.soon b')?.textContent).toBe('Twin B');
    await wait(700);
    expect($('.drawer')).toBeTruthy();
    await wait(50);
    expect($('.drawer')).toBeNull();
    expect($('[data-tour="item"]')?.textContent).toContain('Twin B');
  });

  it('стёр, и совпадений снова несколько — выбор отменён', async () => {
    await open();
    vi.useFakeTimers();
    await type('twin b');
    await type('b');
    await wait(1000);
    expect($('.drawer')).toBeTruthy();
  });
});
