// «Reforge» (HISTORY.md 0290, owner 2026-11-30): which worn pieces to try a Reforge on, and what to do with a piece after
// one. Outside the verdict and the batch — they stay forecast-free (MODEL.md §1.4). Direct comparisons only («don't outsmart
// the game»): a piece against what a hero wears in its slot, never a trade plan.
// - The list: worn Epic pieces with 3 substats (the only pieces the app knows were never reforged — the store keeps total
//   segments). A piece's lucky 4ths: for the wearer — the 4th at 1 segment adds at least LUCKY point (a top place of the
//   chain); for another hero — all four substats are in their chain and their worn layout gets better with the rolled piece
//   while it doesn't with the piece as it is. A piece with no lucky 4th is not listed. No numbers: which stat rolls is luck.
// - After a Reforge (any worn piece — the levels too: the next Reforges pump the old substats, a Legendary's only pump):
//   what the wearer gets from the piece now and before, and every hero the piece makes better (an empty slot too), by gain.
import { SLOTS } from '@/game/data';
import type { SlotId } from '@/game/data/types';
import { MAX_SUBS } from '@/game/item/subs';
import { subAllowed } from '@/game/item/mains';
import { pointsBreakdown } from '@/game/build/points';
import type { Profile } from '@/game/build/profile';
import { benched, type Ctx } from '@/game/context';
import { better, epicToLegend, layoutValue, piecePoints, type Layout, type LayoutValue } from '@/features/gear/layout';
import { pieceInput, type GearStore, type Piece } from '@/features/gear/model/gear';
import { wearable } from '@/features/gear/model/vs';
import type { PoolView } from '@/features/gear/pool';
import { redressOf } from '@/features/worn/wearing';

// the 4th at 1 segment adds at least this many points for the wearer: a top place of the chain with full credit
export const LUCKY = 0.5;

export interface Others { stat: string; heroes: string[] } // heroes — biggest gain first
export interface Lucky { mine: string[]; others: Others[] } // stats in the wearer's chain order, then the rest
export interface Row { hero: string; piece: Piece; pts: number; lucky: Lucky }

// a roster hero the list and the answer may name: has a profile (builds), not replaced by their Core Fusion, not on the
// bench (focus levels, HISTORY.md 0150 stage F: a bench hero gets nothing new — her pieces aren't in the lists, nobody
// suggests a piece to her; a piece the player opens from her card is still answered — answerOf takes any wearer)
export const heroesOf = (ctx: Ctx, view: PoolView, roster: readonly string[]) =>
  roster.filter((id) => !ctx.off.has(id) && !benched(ctx, id) && !!ctx.idx.CHAR[id]?.builds.length && !!view.hero(id));

export const wornLayout = (st: Pick<GearStore, 'worn' | 'pieces'>, id: string): Layout => {
  const out: Layout = {};
  for (const [slot, pid] of Object.entries(st.worn?.[id] ?? {}) as [SlotId, string][]) {
    const p = st.pieces[pid];
    if (p) out[slot] = p;
  }
  return out;
};

const rolled = (p: Piece, k: string): Piece => ({ ...p, id: `${p.id}+${k}`, lit: { ...p.lit, [k]: 1 }, yellow: { ...p.yellow, [k]: 1 } });

// a place of the chain for each stat that counts on this piece (1 — first); a stat not in the chain — absent
export function placesOf(P: Profile, p: Piece): Map<string, number> {
  return new Map(pointsBreakdown(P.ctx, P.c, P.chain, pieceInput(p)).filter((x) => x.place !== null).map((x) => [x.key, x.place!]));
}
// B's side of a piece in a slot: is B's worn layout better with it (the app's rule, MODEL.md §3 item 3), and by how much
export interface Side { P: Profile; worn: Layout; now: LayoutValue }
export function sideOf(view: PoolView, id: string): Side | null {
  const hp = view.hero(id);
  if (!hp) return null;
  const worn = wornLayout(view.st, id);
  return { P: hp.P, worn, now: layoutValue(hp.P, worn) };
}
export function gainOn(s: Side, p: Piece): number | null {
  const next: Layout = { ...s.worn, [p.slot]: p };
  const v = layoutValue(s.P, next);
  return better(v, s.now, epicToLegend(s.worn, next)) ? v.v - s.now.v : null;
}

// allowed 4ths: the piece can roll them (main and slot rules) and doesn't have them
export const fourthsOf = (ctx: Ctx, p: Piece): string[] =>
  Object.keys(ctx.idx.SUB).filter((k) => !(k in p.lit) && subAllowed(ctx.idx, pieceInput(p), k));

export function luckyOf(ctx: Ctx, view: PoolView, roster: readonly string[], hero: string, p: Piece): Lucky {
  const hp = view.hero(hero);
  if (!hp || p.grade !== 'rare' || Object.keys(p.lit).length !== MAX_SUBS - 1) return { mine: [], others: [] };
  const ks = fourthsOf(ctx, p);
  const now = piecePoints(hp.P, p);
  // the wearer's chain order (memory: never by value): the stat's place on the rolled piece, % before flat (as the chain
  // sums show them), then the data's order; a stat not in the chain — after all
  const place = new Map(ks.map((k) => [k, placesOf(hp.P, rolled(p, k)).get(k) ?? Infinity]));
  const rank = (k: string) => [place.get(k)!, k.endsWith('%') ? 0 : 1, ks.indexOf(k)];
  const byRank = (a: string, z: string) => { const ra = rank(a), rz = rank(z); return ra[0] - rz[0] || ra[1] - rz[1] || ra[2] - rz[2]; };
  const mine = ks.filter((k) => piecePoints(hp.P, rolled(p, k)) - now >= LUCKY).sort(byRank);
  // other heroes: those who can wear it, whose chain holds the three it has, and whose worn layout doesn't take it as it is
  const gains = new Map<string, { hero: string; gain: number }[]>();
  for (const id of heroesOf(ctx, view, roster)) {
    if (id === hero) continue;
    const c = ctx.idx.CHAR[id];
    if (!wearable(ctx, c, p)) continue;
    const s = sideOf(view, id);
    if (!s) continue;
    if (Object.keys(p.lit).some((k) => !placesOf(s.P, p).has(k))) continue;
    if (gainOn(s, p) !== null) continue;
    for (const k of ks) {
      const rp = rolled(p, k);
      if (!placesOf(s.P, rp).has(k)) continue;
      const gain = gainOn(s, rp);
      if (gain === null) continue;
      gains.set(k, [...(gains.get(k) ?? []), { hero: id, gain }]);
    }
  }
  const others = ks.filter((k) => gains.has(k)).sort(byRank)
    .map((stat) => ({ stat, heroes: gains.get(stat)!.sort((a, z) => z.gain - a.gain).map((x) => x.hero) }));
  return { mine, others };
}

// the list: worn Epic with 3 substats on roster heroes, strongest piece (for its wearer) first; not a piece «Переодеть»
// already takes off (the card would say otherwise); not a piece with no lucky 4th
const SLOT_AT = new Map(SLOTS.map((s, i) => [s.id, i]));
export function reforgeRows(ctx: Ctx, view: PoolView, roster: readonly string[]): Row[] {
  const out: Row[] = [];
  for (const hero of heroesOf(ctx, view, roster)) {
    const hp = view.hero(hero)!;
    const worn = wornLayout(view.st, hero);
    const off = new Set((redressOf(hp, worn)?.wear ?? []).map((w) => w.replaces?.id).filter(Boolean));
    for (const p of Object.values(worn)) {
      if (!p || p.grade !== 'rare' || Object.keys(p.lit).length !== MAX_SUBS - 1 || off.has(p.id)) continue;
      const lucky = luckyOf(ctx, view, roster, hero, p);
      if (lucky.mine.length || lucky.others.length) out.push({ hero, piece: p, pts: piecePoints(hp.P, p), lucky });
    }
  }
  const name = (id: string) => ctx.idx.CHAR[id]?.name ?? id;
  return out.sort((a, z) => z.pts - a.pts || SLOT_AT.get(a.piece.slot)! - SLOT_AT.get(z.piece.slot)! || name(a.hero).localeCompare(name(z.hero)));
}
// «Reforge · N» in «Ещё»
export const reforgeCount = (ctx: Ctx, view: PoolView, roster: readonly string[]): number => reforgeRows(ctx, view, roster).length;

// After a Reforge: the wearer's points of the piece now and as it was; every other hero the piece makes better in that slot
// (instead of their piece, or into an empty slot), biggest gain first
// before — the replaced piece's points for that hero (null — an empty slot)
export interface Give { hero: string; replaces: Piece | null; before: number | null; gain: number }
export interface Answer { now: number; was: number; give: Give[] }
export function answerOf(ctx: Ctx, view: PoolView, roster: readonly string[], hero: string, p: Piece, was: Piece): Answer | null {
  const hp = view.hero(hero);
  if (!hp) return null;
  const give: Give[] = [];
  for (const id of heroesOf(ctx, view, roster)) {
    if (id === hero || !wearable(ctx, ctx.idx.CHAR[id], p)) continue;
    const s = sideOf(view, id);
    const gain = s ? gainOn(s, p) : null;
    if (gain === null) continue;
    const replaces = s!.worn[p.slot] ?? null;
    give.push({ hero: id, replaces, before: replaces ? piecePoints(s!.P, replaces) : null, gain });
  }
  return { now: piecePoints(hp.P, p), was: piecePoints(hp.P, was), give: give.sort((a, z) => z.gain - a.gain) };
}
