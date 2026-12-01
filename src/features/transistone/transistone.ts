// «Transistone» (HISTORY.md 0295, owner 2026-12-01): keep rolling or stop. The game shows «was | now» and the player may accept
// or decline; the app judges what is on that screen against the stored piece — always for the piece's wearer (a hero's worn
// 4-substat piece), never a matrix per hero. No forecast numbers (MODEL.md §1.4): which stat comes is luck.
// - Advice (before a roll, and after an accepted result): by how many of the wearer's four substats count (a place in the chain
//   and a credit). Individual is a finishing step — it fixes one stat and locks the other three until a Total — so:
//   4 useful → stop; 3 useful → Individual on the off-chain one (a locked piece: only if the off-chain one is its open stat,
//   else Total, which unlocks); 0–2 useful → Total.
// - Outcome of a result on screen: the wearer's points now and before (better / worse / same), and the roster heroes the piece
//   would make better in their slot while the stored piece doesn't — a hint only; the app never records a move.
import { pointsBreakdown } from '@/game/build/points';
import type { Profile } from '@/game/build/profile';
import type { Ctx } from '@/game/context';
import { MAX_SUBS } from '@/game/item/subs';
import { piecePoints } from '@/features/gear/layout';
import { pieceInput, rolledPiece, type Piece, type Rolled } from '@/features/gear/model/gear';
import type { Subs } from '@/game/item/subs';
import { wearable } from '@/features/gear/model/vs';
import type { PoolView } from '@/features/gear/pool';
import { gainOn, heroesOf, sideOf, type Give } from '@/features/reforge/reforge';

export type Advice = { kind: 'stop' } | { kind: 'total' } | { kind: 'individual'; stat: string };

// the piece's substats that count for the hero: a place in the chain and a credit (a weak flat stat has none)
export const usefulOf = (P: Profile, p: Piece): string[] =>
  pointsBreakdown(P.ctx, P.c, P.chain, pieceInput(p)).filter((x) => x.place !== null && x.credit > 0).map((x) => x.key);

// a piece with four substats; null — nothing to advise (not four substats)
export function adviceOf(P: Profile, p: Piece): Advice | null {
  const keys = Object.keys(p.lit);
  if (keys.length !== MAX_SUBS) return null;
  const good = new Set(usefulOf(P, p));
  const off = keys.filter((k) => !good.has(k));
  if (!off.length) return { kind: 'stop' };
  if (off.length === 1) return p.open !== undefined && p.open !== off[0] ? { kind: 'total' } : { kind: 'individual', stat: off[0] };
  return { kind: 'total' };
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
