// «Transistone» (HISTORY.md 0295, owner 2026-12-01): keep rolling or stop. The game shows «was | now» and the player may accept
// or decline; the app judges what is on that screen against the stored piece — always for the piece's wearer (a hero's worn
// 4-substat piece), never a matrix per hero. No forecast numbers (MODEL.md §1.4): which stat comes is luck.
// - Advice (before a roll, and after an accepted result): by how many of the wearer's four substats count (a place in the chain
//   and a credit). Individual fixes one stat and locks the other three until a Total — so: 4 useful → stop; 3 useful →
//   Individual on the off-chain one; 2 useful worth keeping (PROTECT) → Individual on the weaker of the other two; else
//   Total (a locked piece: Individual only on its open stat, else Total, which unlocks). `lookFor` — the stats an
//   Individual should bring.
// - Outcome of a result on screen: the wearer's points now and before (better / worse / same), and the roster heroes the piece
//   would make better in their slot while the stored piece doesn't — a hint only; the app never records a move.
import { SLOTS } from '@/game/data';
import { pointsBreakdown } from '@/game/build/points';
import type { Profile } from '@/game/build/profile';
import type { Ctx } from '@/game/context';
import { subAllowed } from '@/game/item/mains';
import { MAX_SUBS } from '@/game/item/subs';
import { piecePoints } from '@/features/gear/layout';
import { pieceInput, rolledPiece, type Piece, type Rolled } from '@/features/gear/model/gear';
import type { Subs } from '@/game/item/subs';
import { wearable } from '@/features/gear/model/vs';
import type { PoolView } from '@/features/gear/pool';
import { redressOf } from '@/features/worn/wearing';
import { gainOn, heroesOf, placesOf, sideOf, wornLayout, type Give } from '@/features/reforge/reforge';

export type Advice = { kind: 'stop' } | { kind: 'total' } | { kind: 'individual'; stat: string };

// the piece's substats that count for the hero: a place in the chain and a credit (a weak flat stat has none)
export const usefulOf = (P: Profile, p: Piece): string[] =>
  pointsBreakdown(P.ctx, P.c, P.chain, pieceInput(p)).filter((x) => x.place !== null && x.credit > 0).map((x) => x.key);

// Two useful stats are worth keeping (Individual on the weakest of the others, which locks the useful ones) when their points
// together reach this (owner 2026-12-01: two 3s at the top of a chain — don't risk them with a Total); with less there is
// little to lose and a Total is the better roll
export const PROTECT = 3;
// a stat to look for must add at least this many points at 1 segment (as Reforge's LUCKY)
export const LOOK = 0.5;

// a piece with four substats; null — nothing to advise (not four substats).
// - four useful → stop; one off-chain stat → Individual on it; two off-chain stats and the two useful ones worth keeping →
//   Individual on the weaker of the two (fewest points, then the lower level, then the later in the rows);
//   anything else → Total. A locked piece (`open`): Individual only on its open stat, when the rules above allow Individual
//   at all — else Total (which unlocks)
export function adviceOf(P: Profile, p: Piece): Advice | null {
  const keys = Object.keys(p.lit);
  if (keys.length !== MAX_SUBS) return null;
  const rows = pointsBreakdown(P.ctx, P.c, P.chain, pieceInput(p));
  const good = rows.filter((x) => x.place !== null && x.credit > 0);
  const off = keys.filter((k) => !good.some((x) => x.key === k));
  if (!off.length) return { kind: 'stop' };
  const pts = (k: string) => rows.find((x) => x.key === k)?.pts ?? 0;
  const can = off.length === 1 || (off.length === 2 && good.reduce((n, x) => n + x.pts, 0) >= PROTECT);
  if (!can) return { kind: 'total' };
  if (p.open !== undefined) return off.includes(p.open) ? { kind: 'individual', stat: p.open } : { kind: 'total' };
  const weakest = [...off].sort((a, z) => pts(a) - pts(z) || p.lit[a] - p.lit[z] || keys.indexOf(z) - keys.indexOf(a))[0];
  return { kind: 'individual', stat: weakest };
}

// «Ищи»: the stats an Individual on `stat` would be good to bring — the piece can roll them, they aren't among the three it
// keeps, and at 1 segment they add at least LOOK points for the wearer; in the wearer's chain order (place, % before flat)
export function lookFor(ctx: Ctx, P: Profile, p: Piece, stat: string): string[] {
  const rest = Object.fromEntries(Object.entries(p.lit).filter(([k]) => k !== stat));
  const now = piecePoints(P, p);
  const cand = (k: string): Piece => ({ ...p, id: `${p.id}~${k}`, lit: { ...rest, [k]: 1 }, yellow: { ...rest, [k]: 1 } });
  const ks = Object.keys(ctx.idx.SUB).filter((k) => k !== stat && !(k in rest) && subAllowed(ctx.idx, pieceInput(p), k));
  const place = new Map(ks.map((k) => [k, placesOf(P, cand(k)).get(k) ?? Infinity]));
  const rank = (k: string) => [place.get(k)!, k.endsWith('%') ? 0 : 1, ks.indexOf(k)];
  return ks.filter((k) => piecePoints(P, cand(k)) - now >= LOOK)
    .sort((a, z) => { const ra = rank(a), rz = rank(z); return ra[0] - rz[0] || ra[1] - rz[1] || ra[2] - rz[2]; });
}

export type Cmp = 'better' | 'worse' | 'same';
export interface Outcome {
  now: number; was: number; cmp: Cmp;
  piece: Piece;                // the result as the record would be after «Принял» (the lock included)
  advice: Advice | null;       // what is next for that piece
  give: Give[];                // roster heroes it makes better than the stored one does, biggest gain first
}

// the stored piece `was` of `hero` and the result on the game's screen: `next` — its four substats in the game's rows
export function outcomeOf(ctx: Ctx, view: PoolView, roster: readonly string[], hero: string, was: Piece, next: Subs, how: Rolled): Outcome | null {
  const hp = view.hero(hero);
  const piece = rolledPiece(ctx.idx, was, next, how);
  if (!hp || !piece) return null;
  const now = piecePoints(hp.P, piece), before = piecePoints(hp.P, was);
  const d = Math.round(now * 1000) - Math.round(before * 1000);
  const give: Give[] = [];
  for (const id of heroesOf(ctx, view, roster)) {
    if (id === hero || !wearable(ctx, ctx.idx.CHAR[id], piece)) continue;
    const s = sideOf(view, id);
    const gain = s ? gainOn(s, piece) : null;
    if (!s || gain === null || gainOn(s, was) !== null) continue;
    const replaces = s.worn[piece.slot] ?? null;
    give.push({ hero: id, replaces, before: replaces ? piecePoints(s.P, replaces) : null, gain });
  }
  return { now, was: before, cmp: d > 0 ? 'better' : d < 0 ? 'worse' : 'same', piece, advice: adviceOf(hp.P, piece), give: give.sort((a, z) => z.gain - a.gain) };
}

// The list in «Ещё»: every worn Legendary with four substats of a roster hero that isn't ideal for them yet (advice isn't
// «stop»); not a piece «Переодеть» already takes off. Individual first (one stat from good), then Total; the piece's points
// for its wearer (strongest first), slot, name. `others` — for Total only: roster heroes the piece as it is would make
// better in the slot, biggest gain first (a hint: the player wears it on them in the game, the app records nothing)
export interface Row { hero: string; piece: Piece; advice: Exclude<Advice, { kind: 'stop' }>; pts: number; others: string[]; look: string[]; protect: boolean }
const SLOT_AT = new Map(SLOTS.map((s, i) => [s.id, i]));
export function transistoneRows(ctx: Ctx, view: PoolView, roster: readonly string[]): Row[] {
  const out: Row[] = [];
  for (const hero of heroesOf(ctx, view, roster)) {
    const hp = view.hero(hero)!;
    const worn = wornLayout(view.st, hero);
    const off = new Set((redressOf(hp, worn)?.wear ?? []).map((w) => w.replaces?.id).filter(Boolean));
    for (const p of Object.values(worn)) {
      if (!p || p.grade !== 'unique' || Object.keys(p.lit).length !== MAX_SUBS || off.has(p.id)) continue;
      const advice = adviceOf(hp.P, p);
      if (!advice || advice.kind === 'stop') continue;
      const others: { hero: string; gain: number }[] = [];
      if (advice.kind === 'total') {
        for (const id of heroesOf(ctx, view, roster)) {
          if (id === hero || !wearable(ctx, ctx.idx.CHAR[id], p)) continue;
          const s = sideOf(view, id);
          const gain = s ? gainOn(s, p) : null;
          if (gain !== null) others.push({ hero: id, gain });
        }
      }
      out.push({ hero, piece: p, advice, pts: piecePoints(hp.P, p), look: advice.kind === 'individual' ? lookFor(ctx, hp.P, p, advice.stat) : [], protect: advice.kind === 'individual' && usefulOf(hp.P, p).length === 2, others: others.sort((a, z) => z.gain - a.gain).map((x) => x.hero) });
    }
  }
  const name = (id: string) => ctx.idx.CHAR[id]?.name ?? id;
  const kind = (r: Row) => (r.advice.kind === 'individual' ? 0 : 1);
  return out.sort((a, z) => kind(a) - kind(z) || z.pts - a.pts || SLOT_AT.get(a.piece.slot)! - SLOT_AT.get(z.piece.slot)! || name(a.hero).localeCompare(name(z.hero)));
}
