// Всё, от чего зависит оценка, кроме самого предмета: датасет, настройки, ростер и язык текстов.
import type { Index } from '@/game/data';
import type { Char } from '@/game/data/types';
import { ru, type Texts } from '@/i18n/ru';

export type Stage = 'grow' | 'end';
// a roster hero's focus level (features/focus, HISTORY.md 0150): core («Ядро»), situational («По случаю»), bench («Скамейка»)
export type FocusLevel = 'core' | 'situ' | 'bench';

export interface Settings {
  rosterOnly: boolean;
  stage: Stage;      // «Развитие» держит временные замены, «Эндгейм» — нет
  lv120: boolean;
  quirks: boolean;
}

export interface Ctx {
  idx: Index;
  settings: Settings;
  roster: ReadonlySet<string>;
  scoped: boolean;              // «только мои персонажи» включено и ростер не пуст
  // X, которого заменил его Core Fusion (features/gear/model/fusion, X → CF): не кандидат вердикта — ни среди своих, ни среди других
  off: ReadonlyMap<string, string>;
  // hero → in-game ★ from the store (`gear.ts stars`): facts about the hero, like the quirks setting; N — a wish — stays in
  // the profile. No entry — not set: no crit from stars is counted
  stars: Readonly<Record<string, number>>;
  // hero → the level marked on the card (100 or 120, `gear.ts lv`, HISTORY.md 0205); no entry — the `lv120` setting (the default)
  lv: Readonly<Record<string, number>>;
  // hero → true: marked on the card as having their Exclusive Equipment (`gear.ts ee`, HISTORY.md 0330); no entry — no EE
  ee: Readonly<Record<string, true>>;
  // hero → focus level (features/focus withFocus, HISTORY.md 0150 stage C): who receives pieces. null — levels off (no roster
  // scope, no guide data, tests): every candidate receives, as before. A hero missing from the map is situational, never bench
  focus: ReadonlyMap<string, FocusLevel> | null;
  inScope: (c: Char) => boolean;
  outScope: (c: Char) => boolean; // «не в ростере» при «только мои»: кандидат, но не свой
  t: Texts;                     // фразы вердикта на выбранном языке
}

export const NO_STARS: Readonly<Record<string, number>> = Object.freeze({});
export const NO_LV: Readonly<Record<string, number>> = Object.freeze({});
export const NO_EE: Readonly<Record<string, true>> = Object.freeze({});

export function makeCtx(idx: Index, settings: Settings, roster: ReadonlySet<string>, t: Texts = ru, off: ReadonlyMap<string, string> = new Map(),
  stars: Readonly<Record<string, number>> = NO_STARS, lv: Readonly<Record<string, number>> = NO_LV, ee: Readonly<Record<string, true>> = NO_EE): Ctx {
  const scoped = settings.rosterOnly && roster.size > 0;
  return {
    idx, settings, roster, scoped, off, stars, lv, ee, t, focus: null,
    inScope: (c) => !off.has(c.id) && (!scoped || roster.has(c.id)),
    outScope: (c) => !off.has(c.id) && scoped && !roster.has(c.id),
  };
}

// the hero's focus level for the verdict: null — levels off; a hero without a level is situational (review 0151: never bench)
export const levelOf = (ctx: Pick<Ctx, 'focus'>, id: string): FocusLevel | null => (ctx.focus ? ctx.focus.get(id) ?? 'situ' : null);
// bench heroes never receive (verdict, batch, reserves, fillers); they stay donors
export const benched = (ctx: Pick<Ctx, 'focus'>, id: string): boolean => levelOf(ctx, id) === 'bench';
