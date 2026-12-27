// A hero's power, roughly like the game's Combat Power (HISTORY.md 0330): the final stats from what the app knows, then the
// game's CalcBattlePower on them. An estimate — the owner wants to see which heroes are levelled, not an exact match.
//
// Final stat, the game's CalcFinalStat (outerpedia docs/specs/damage-formula.md §3):
//   ATK / DEF / HP = ⌊(⌊W · (1000 + transcend + gear rate)/1000⌋ + gear flat) · (1000 + class passive + quirk buff)/1000⌋
// W — the white stat: base at the level + evolutions up to it + the quirk tree's stat layer (game/data `Char.flat`, checked
// against the stat screens of five heroes: 30 of 30 exact). RES the same way without the premium; EFF, SPD, CHC are the app's
// own totals (game/stat/eff, spd, total), CHD / DMG UP / DMG RED / PEN the additive ones (game/stat/total).
// The Exclusive Equipment (`Ctx.ee`, marked on the card; unlocked at affinity 10): when marked, the hero's permanent EE rows
// (`Char.ee`, from the EE's first level) count like the class passive — Hilde's «+35 % HP» is +25 % of her power — and the
// EE's constant of the CP formula (EE_CONST) is added. The EE's level is unknown: the rows that come at EE +10 are left out.
// Left out — they only add, so the estimate is a lower bound: the codex and affinity (a few %), skill passives, talisman, gems,
// DMG UP / DMG RED of the hero's own evolutions and transcend. Gear is read at +10 (the app doesn't know a piece's enhance
// level): a worn piece at +0 gives a fifth of its main in the game, so a hero in unenhanced gear is shown too high.
//
// The CP formula is outerpedia's port of the client's CalcBattlePower without the gear and EE terms (src/lib/combat-power.ts,
// 0-diff in game): the game − formula gap on five heroes was 500…2200 — skills, EE, talisman; SKILL_CONST stands for them.
import type { Char } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import { itemMains } from '@/game/item/mains';
import { MAX_LIT } from '@/game/item/subs';
import { bonusRows } from '@/game/set/setBonus';
import { heroStar } from '@/game/hero/star';
import { lv120Of } from '@/game/hero/level';
import { effOf } from './eff';
import { spdOf } from './spd';
import { mainRaw, statTotal, type StatPiece } from './total';

// final stats in the stat screen's units: ATK DEF HP SPD EFF RES as numbers, CHC CHD UP RED PEN as % (CHC capped at 100 in cp)
export interface PowerStats {
  ATK: number; DEF: number; HP: number; SPD: number; CHC: number; CHD: number;
  PEN: number; UP: number; RED: number; EFF: number; RES: number;
}

// skill levels, EE and talisman — not known to the app: the mean of the game − formula gaps of five heroes (500, 1500, 1600,
// 1600, 2200), rounded
export const SKILL_CONST = 1500;
// the EE's part of the CP constant: 300 + 100 per EE level in the game's formula (gear-solver cp.ts, checked on Hilde: her EE at +1 added
// 401 to the CP); the level is unknown, so the one measured
export const EE_CONST = 400;

const AXES = ['ATK', 'DEF', 'HP'] as const;

// what the pieces add to one axis (ATK DEF HP): rate ‰ of W (the % mains, % substats, the set rows) and flat points
function gearAxis(ctx: Ctx, axis: (typeof AXES)[number], pieces: readonly StatPiece[]): { rate: number; flat: number } {
  const step = ctx.idx.SUB[axis]?.step ?? 0, stepPct = ctx.idx.SUB[axis + '%']?.step ?? 0;
  let rate = 0, flat = 0;
  for (const p of pieces) {
    for (const line of itemMains(ctx.idx, p).lines) {
      if (line === axis) flat += mainRaw(ctx, p, line);
      else if (line === axis + '%') rate += mainRaw(ctx, p, line);
    }
    flat += Math.min(MAX_LIT, p.lit[axis] ?? 0) * step;
    rate += Math.round(Math.min(MAX_LIT, p.lit[axis + '%'] ?? 0) * stepPct * 10);
  }
  for (const r of bonusRows(ctx.idx.SET, pieces)) if (r.bon.stat === axis + '%') rate += r.bon.value * 10;
  return { rate, flat: Math.round(flat) };
}

// RES: the substat RES% (2.5 % a segment) and the Resilience set rows are a rate on W, the main lines are flat (as EFF)
function resOf(ctx: Ctx, c: Char, pieces: readonly StatPiece[], premium: number): number | null {
  const w = c.res?.[lv120Of(ctx, c) ? 1 : 0];
  if (!w) return null;
  let segs = 0, flat = 0;
  for (const p of pieces) {
    segs += Math.min(MAX_LIT, p.lit.RES ?? 0);
    for (const line of itemMains(ctx.idx, p).lines) if (line === 'RES') flat += mainRaw(ctx, p, line);
  }
  const sets = bonusRows(ctx.idx.SET, pieces).reduce((n, r) => n + (r.bon.stat === 'RES' && r.bon.mode === 'add' ? r.bon.value : 0), 0);
  const rate = Math.round((segs * (ctx.idx.SUB.RES?.step ?? 0) + sets) * 10);
  return Math.floor(((Math.floor((w * (1000 + rate)) / 1000) + flat) * (1000 + premium)) / 1000);
}

// null — data without what the estimate needs (an old snapshot: no `flat`, `spd`, `eff` or `res`)
export function powerStats(ctx: Ctx, c: Char, pieces: readonly StatPiece[]): PowerStats | null {
  const lv = lv120Of(ctx, c) ? 1 : 0;
  const star = heroStar(c, ctx.stars[c.id]);
  const ee = ctx.ee?.[c.id] ? c.ee : undefined;
  const spd = spdOf(ctx, c, pieces), eff = effOf(ctx, c, pieces), res = resOf(ctx, c, pieces, ee?.r?.RES ?? 0);
  if (!c.flat || !spd || !eff || res === null) return null;
  const axis = {} as Record<(typeof AXES)[number], number>;
  for (const a of AXES) {
    const f = c.flat[a];
    if (!f) return null;
    const w = f[lv] + (ctx.settings.quirks ? f[2] : 0);
    const g = gearAxis(ctx, a, pieces);
    const buff = (c.pw?.cls?.[a] ?? 0) + (ctx.settings.quirks ? c.pw?.qr?.[a] ?? 0 : 0) + (ee?.r?.[a] ?? 0);
    const core = Math.floor((w * (1000 + (c.pw?.tr?.[star - 1] ?? 0) + g.rate)) / 1000) + g.flat;
    axis[a] = Math.floor((core * (1000 + buff)) / 1000);
  }
  const t = (s: Parameters<typeof statTotal>[3]) => statTotal(ctx, c, pieces, s).total;
  return {
    ...axis, SPD: spd.total + (ee?.a?.SPD ?? 0), RES: res,
    // the EE's EFF premium multiplies like the premiums the app already counts (transcend, a passive)
    EFF: ee?.r?.EFF ? Math.floor((eff.base * (1000 + eff.premium + ee.r.EFF)) / 1000) : eff.total,
    CHC: t('CHC'), CHD: t('CHD') + (ee?.a?.CHD ?? 0) / 10, PEN: t('PEN%'), UP: t('DMG UP%'), RED: t('DMG RED%'),
  };
}

// the game's CalcBattlePower (outerpedia combat-power.ts) in doubles — the client's float32 steps move the result by ±1 —
// on the stats above, plus the stars (500 each), SKILL_CONST and, with the EE, EE_CONST
export function combatPower(s: PowerStats, star: number, hasEe = false): number {
  const chc = Math.min(s.CHC * 10, 1000), chd = s.CHD * 10, up = s.UP * 10, pen = s.PEN * 10, red = s.RED * 10;
  const sum = chd + up;
  const crit = sum < 2001 ? sum / 1000 : 2.5 + 2 * (1 - (1 - Math.min(1, (sum - 2000) / 2500)) ** 2);
  const spd = 1 + s.SPD / 50, eff = 1 + 1.7 * (s.EFF / (s.EFF + 130));
  const atk = (s.ATK + s.ATK * ((1000 + chc) / 1000) * crit * ((1000 + pen * 1.5) / 1000) * spd * eff) / 8;
  const hd = s.HP + s.DEF;
  const def = hd * (1.05 + 0.15 * (44000 / (hd + 44000))) * (1 + 0.25 * (red / (red + 200))) * (1 + 0.25 * (s.RES / (s.RES + 200)));
  return Math.floor(atk + def + star * 500 + SKILL_CONST + (hasEe ? EE_CONST : 0));
}

export interface Power { stats: PowerStats; cp: number }

// the estimate for a hero in `pieces`; null — data too old
export function powerOf(ctx: Ctx, c: Char, pieces: readonly StatPiece[]): Power | null {
  const stats = powerStats(ctx, c, pieces);
  return stats && { stats, cp: combatPower(stats, heroStar(c, ctx.stars[c.id]), !!ctx.ee?.[c.id]) };
}
