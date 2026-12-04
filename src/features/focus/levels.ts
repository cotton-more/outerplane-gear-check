// Focus levels (HISTORY.md 0150, plan .x/0150-focus stage B): every roster hero is core («Ядро»), situational («По
// случаю») or bench («Скамейка»); the app gears the heroes who fight. Pure: the data, the roster, the stars, the fights
// (fights.ts), the player's manual moves and today.
// - Core — always CORE_SIZE heroes (owner Q3 (a): three teams of four, the game's three presets; Q1: also on a small
//   roster): the top of the full automatic order — the fighters (fights desc, then the tier at the hero's ★ (Char.rankT),
//   then `listed`, then id), then the others by tier at ★, `listed`, id. New heroes are in that order too: they displace
//   nobody who fights.
// - Situational — fielded in 1+ fights but not in the core, or new (Char.since within NEW_DAYS: guides lag new heroes,
//   owner Q6 (b) — she waits here with an advice line, the player moves her up by hand).
// - Bench — no fights and not new, once at least CORE_SIZE roster heroes fight (owner 2026-12-04, early game, PLAN §3
//   option 1): a core filled up by tier with heroes no guide fields differs from the next hero by tier alone — there is
//   no automatic bench then (everyone outside the core is situational). Hand moves to the bench still stand.
// - No guide data (`known` false: total fights 0) — no automatic core and no bench: stage C turns bench into «Разобрать»,
//   and with the guides missing nobody may be bench. Everyone is situational; only hand moves stand (S4).
// - Manual moves win (pin = intent), but the core stays CORE_SIZE (owner Q7 (a)): a hero moved in pushes out the last
//   automatic one (`pushed` names who dropped), a hero moved out lets the next one in. A core full of hand picks takes no
//   13th: `dropsIfCore` says null and `swapOut` names the hand pick to swap (S5). More manual core heroes than CORE_SIZE
//   (stored data; the UI doesn't allow it) — the first ones by the automatic order stay; the rest fall back to their
//   non-core level.
import type { Ctx, FocusLevel } from '@/game/context';
import type { Char } from '@/game/data/types';
import { heroStar } from '@/game/hero/star';
import { fightsAt, fightsOf, type Fights } from './fights';

export type Level = FocusLevel;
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
export const raisedOf = (c: Pick<Char, 'rankUp'>, now: number): [string, string, string] | undefined =>
  c.rankUp && daysAgo(c.rankUp[2], now) < RAISED_DAYS ? c.rankUp : undefined;

export interface HeroLevel {
  id: string;
  level: Level;              // what the app works with
  auto: Level;               // by the data alone, no manual moves
  manual?: Level;            // the player's move (wins)
  fights: number;
  listed: number;
  tier: string | null;       // PvE tier at the hero's ★
  fresh: boolean;            // new: first seen within NEW_DAYS
  raised?: [string, string, string]; // tier raised within RAISED_DAYS: [was, now, "YYYY-MM-DD"] (outerpedia's overall tiers)
  place: number | null;      // place among the fighters (0 — the most fights); null — no fights
}
export interface Levels {
  of: ReadonlyMap<string, HeroLevel>;
  known: boolean;            // the guides have data (fights.total > 0); false — no automatic core, no bench
  bench: boolean;            // the automatic bench is on: known, and CORE_SIZE+ roster heroes fight (early game: off)
  core: readonly string[];   // the core, full automatic order (fighters, then the rest by tier)
  order: readonly string[];  // every hero with fights, automatic order (the fighters only)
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
  const others = ids.filter((id) => !place.has(id)).sort((a, z) => tierRank(fx(a).tier) - tierRank(fx(z).tier)
    || fx(z).listed - fx(a).listed || (a < z ? -1 : a > z ? 1 : 0));
  const fullOrder = [...order, ...others];
  const at = new Map(fullOrder.map((id, i) => [id, i]));
  const byFull = (a: string, z: string) => at.get(a)! - at.get(z)!;
  const manualOf = (id: string): Level | undefined => {
    const m = inp.manual[id];
    return m === 'core' || m === 'situ' || m === 'bench' ? m : undefined;
  };
  const known = inp.fights.total > 0;
  const wantIn = ids.filter((id) => manualOf(id) === 'core').sort(byFull).slice(0, CORE_SIZE);
  const out = new Set(ids.filter((id) => manualOf(id) && manualOf(id) !== 'core'));
  const core = [...wantIn];
  if (known) for (const id of fullOrder) {
    if (core.length >= CORE_SIZE) break;
    if (!out.has(id) && !core.includes(id)) core.push(id);
  }
  core.sort(byFull);
  const autoCore = new Set(known ? fullOrder.slice(0, CORE_SIZE) : []);
  const inCore = new Set(core);
  const pushed = known ? fullOrder.filter((id) => !out.has(id)).slice(0, CORE_SIZE).filter((id) => !inCore.has(id)) : [];
  const bench = known && order.length >= CORE_SIZE;
  const rest = (id: string): Level => (!bench || fx(id).fights > 0 || fx(id).fresh ? 'situ' : 'bench');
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
  return { of, known, bench, core, order, pushed };
}

// who would drop out of the core if the player moved `id` into it (the move's confirmation names them); [] — nobody
// (she is in already, or a free place); null — she is not in and every core place is a hand pick: the UI offers a swap
// (`swapOut`) instead
export function dropsIfCore(inp: LevelInput, id: string): string[] | null {
  const now = levelsOf(inp);
  if (now.of.get(id)?.level === 'core') return [];
  if (fullOfPicks(now)) return null;
  const next = levelsOf({ ...inp, manual: { ...inp.manual, [id]: 'core' } });
  return now.core.filter((h) => !next.core.includes(h));
}

const fullOfPicks = (lv: Levels) => lv.core.length >= CORE_SIZE && lv.core.every((id) => lv.of.get(id)!.manual === 'core');

// the core is full of hand picks: the one to suggest taking out — the pick that comes last in the full automatic order
// (fewest fights, then the lowest tier at ★, then fewest listed, then id); null otherwise. The swap is the UI's: remove
// her manual entry (back to automatic) and set the new hero 'core'
export function swapOut(inp: LevelInput): string | null {
  const lv = levelsOf(inp);
  return fullOfPicks(lv) ? lv.core[lv.core.length - 1] : null; // the core is sorted by the full automatic order
}

// the input from the page's Ctx: the active roster (known to the data, no replaced Core Fusion base), its stars, the fights
export function focusInput(ctx: Pick<Ctx, 'idx' | 'roster' | 'off' | 'stars'>, manual: Readonly<Record<string, Level>>, now: number): LevelInput {
  const roster = [...ctx.roster].filter((id) => ctx.idx.CHAR[id] && !ctx.off.has(id));
  return { chars: ctx.idx.CHAR, roster, stars: ctx.stars, fights: fightsOf(ctx.idx.D.bosses, roster, ctx.idx.FUSED), manual, now };
}

// The levels for the verdict, the batch and the reserves (stage C): ctx.focus. Off — null — without a roster scope (every
// hero is a candidate, none has a level: review 0151 «carry into stage C») and without guide data (`known` false: never
// dismantle «for focus» then)
export function focusMap(ctx: Pick<Ctx, 'scoped'>, lv: Levels | null): ReadonlyMap<string, Level> | null {
  if (!ctx.scoped || !lv?.known) return null;
  return new Map([...lv.of.values()].map((h) => [h.id, h.level]));
}
export const withFocus = (ctx: Ctx, lv: Levels | null): Ctx => {
  const focus = focusMap(ctx, lv);
  return focus || ctx.focus ? { ...ctx, focus } : ctx;
};
