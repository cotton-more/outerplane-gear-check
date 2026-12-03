// Focus levels (HISTORY.md 0150, plan .x/0150-focus stage B): every roster hero is core («Ядро»), situational («По
// случаю») or bench («Скамейка»); the app gears the heroes who fight. Pure: the data, the roster, the stars, the fights
// (fights.ts), the player's manual moves and today.
// - Core — always CORE_SIZE heroes (owner Q3 (a): three teams of four, the game's three presets): the top of the
//   automatic order — fights desc, then the tier at the hero's ★ (Char.rankT), then `listed`, then id. Only heroes
//   with fights get in automatically.
// - Situational — fielded in 1+ fights but not in the core, or new (Char.since within NEW_DAYS: guides lag new heroes,
//   owner Q6 (b) — she waits here with an advice line, the player moves her up by hand).
// - Bench — no fights and not new.
// - Manual moves win (pin = intent), but the core stays CORE_SIZE (owner Q7 (a)): a hero moved in pushes out the last
//   automatic one (`pushed` names who dropped), a hero moved out lets the next one in. More manual core heroes than
//   CORE_SIZE (the UI doesn't allow it) — the first ones by the automatic order, then id, stay; the rest fall back to
//   their non-core level.
import type { Ctx } from '@/game/context';
import type { Char } from '@/game/data/types';
import { heroStar } from '@/game/hero/star';
import { fightsAt, fightsOf, type Fights } from './fights';

export type Level = 'core' | 'situ' | 'bench';
export const LEVELS: readonly Level[] = ['core', 'situ', 'bench'];
export const CORE_SIZE = 12;
// «new»: first seen in outerpedia's data within this many days (A4, on the data 2026-12-03: guides still had none of the
// heroes from 2026-09-08 on — Resonance Rin 86 days; base Lambda, out 2026-07-28 = 128 days, has guides and is not new)
export const NEW_DAYS = 120;
// «tier raised» advice: the raise is at most this many days old (owner: «в последние 4 недели»)
export const RAISED_DAYS = 28;

export const TIERS: readonly string[] = ['S', 'A', 'B', 'C', 'D', 'E'];
// 0 — S … 5 — E; no tier — after E
export const tierRank = (t: string | null | undefined): number => {
  const i = TIERS.indexOf(t ?? '');
  return i < 0 ? TIERS.length : i;
};
// the PvE tier at the hero's ★ (stored or the minimum): rankT by star, else rank
export const tierAt = (c: Pick<Char, 'rank' | 'rankT' | 'rarity'>, stored?: number | null): string | null =>
  c.rankT?.[heroStar(c, stored) - 1] ?? c.rank ?? null;

const DAY = 864e5;
const daysAgo = (date: string | undefined, now: number): number => {
  const t = date ? Date.parse(date + 'T00:00:00Z') : NaN;
  return Number.isFinite(t) ? (now - t) / DAY : Infinity;
};
export const isFresh = (c: Pick<Char, 'since'>, now: number) => daysAgo(c.since, now) < NEW_DAYS;
export const raisedOf = (c: Pick<Char, 'rankUp'>, now: number): [string, string] | undefined =>
  c.rankUp && daysAgo(c.rankUp[1], now) < RAISED_DAYS ? c.rankUp : undefined;

export interface HeroLevel {
  id: string;
  level: Level;              // what the app works with
  auto: Level;               // by the data alone, no manual moves
  manual?: Level;            // the player's move (wins)
  fights: number;
  listed: number;
  tier: string | null;       // PvE tier at the hero's ★
  fresh: boolean;            // new: first seen within NEW_DAYS
  raised?: [string, string]; // tier raised within RAISED_DAYS: [was, "YYYY-MM-DD"]
  place: number | null;      // place in the automatic order (0 — the most fights); null — no fights
}
export interface Levels {
  of: ReadonlyMap<string, HeroLevel>;
  core: readonly string[];   // the core, automatic order (manual heroes without fights last)
  order: readonly string[];  // every hero with fights, automatic order
  pushed: readonly string[]; // heroes the automatic core would hold but a hero moved in by hand pushed out
}
export interface LevelInput {
  chars: Readonly<Record<string, Char>>;   // idx.CHAR
  roster: readonly string[];               // the active roster (no replaced Core Fusion base)
  stars: Readonly<Record<string, number>>; // Ctx.stars
  fights: Fights;
  manual: Readonly<Record<string, Level>>; // GearStore.focus
  now: number;
}

export function levelsOf(inp: LevelInput): Levels {
  const ids = inp.roster.filter((id) => inp.chars[id]);
  const facts = new Map(ids.map((id) => {
    const c = inp.chars[id];
    const f = fightsAt(inp.fights, id);
    return [id, { ...f, tier: tierAt(c, inp.stars[id]), fresh: isFresh(c, inp.now), raised: raisedOf(c, inp.now) }];
  }));
  const fx = (id: string) => facts.get(id)!;
  const order = ids.filter((id) => fx(id).fights > 0).sort((a, z) => fx(z).fights - fx(a).fights
    || tierRank(fx(a).tier) - tierRank(fx(z).tier) || fx(z).listed - fx(a).listed || (a < z ? -1 : a > z ? 1 : 0));
  const place = new Map(order.map((id, i) => [id, i]));
  const byPlace = (a: string, z: string) => (place.get(a) ?? Infinity) - (place.get(z) ?? Infinity) || (a < z ? -1 : a > z ? 1 : 0);
  const manualOf = (id: string): Level | undefined => {
    const m = inp.manual[id];
    return m === 'core' || m === 'situ' || m === 'bench' ? m : undefined;
  };
  const wantIn = ids.filter((id) => manualOf(id) === 'core').sort(byPlace).slice(0, CORE_SIZE);
  const out = new Set(ids.filter((id) => manualOf(id) && manualOf(id) !== 'core'));
  const core = [...wantIn];
  for (const id of order) {
    if (core.length >= CORE_SIZE) break;
    if (!out.has(id) && !core.includes(id)) core.push(id);
  }
  core.sort(byPlace);
  const autoCore = new Set(order.slice(0, CORE_SIZE));
  const inCore = new Set(core);
  const pushed = order.filter((id) => !out.has(id)).slice(0, CORE_SIZE).filter((id) => !inCore.has(id));
  const rest = (id: string): Level => (fx(id).fights > 0 || fx(id).fresh ? 'situ' : 'bench');
  const of = new Map<string, HeroLevel>();
  for (const id of ids) {
    const manual = manualOf(id);
    const f = fx(id);
    of.set(id, {
      id,
      level: inCore.has(id) ? 'core' : manual && manual !== 'core' ? manual : rest(id),
      auto: autoCore.has(id) ? 'core' : rest(id),
      ...(manual ? { manual } : {}),
      fights: f.fights, listed: f.listed, tier: f.tier, fresh: f.fresh,
      ...(f.raised ? { raised: f.raised } : {}),
      place: place.get(id) ?? null,
    });
  }
  return { of, core, order, pushed };
}

// who would drop out of the core if the player moved `id` into it (the move's confirmation names them); [] — nobody
// (she is in already, or a free place)
export function dropsIfCore(inp: LevelInput, id: string): string[] {
  const now = levelsOf(inp);
  if (now.of.get(id)?.level === 'core') return [];
  const next = levelsOf({ ...inp, manual: { ...inp.manual, [id]: 'core' } });
  return now.core.filter((h) => !next.core.includes(h));
}

// the input from the page's Ctx: the active roster (known to the data, no replaced Core Fusion base), its stars, the fights
export function focusInput(ctx: Pick<Ctx, 'idx' | 'roster' | 'off' | 'stars'>, manual: Readonly<Record<string, Level>>, now: number): LevelInput {
  const roster = [...ctx.roster].filter((id) => ctx.idx.CHAR[id] && !ctx.off.has(id));
  return { chars: ctx.idx.CHAR, roster, stars: ctx.stars, fights: fightsOf(ctx.idx.D.bosses, roster, ctx.idx.FUSED), manual, now };
}
