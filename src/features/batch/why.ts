// «Против нынешней» (MODEL.md §8 item 7, owner 2026-12-26): under an equip step of the walk — what the new piece changes
// against the one the game takes off the hero, in the model's own terms: the substats that moved (points by the hero's
// chain), the sets, the passive. Information only: the plan has already decided; this says why a piece that looks worse
// in the game's compare panel (Speed +9 → +6) counts as better here.
// The comparison is one slot of the hero's layout at the end of the plan: the same layout with the new piece and with the
// old one. So the rows add up to V's change exactly (`layoutValue`: points + sets − crit loss), whatever else the plan did.
import type { Char, SlotId } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import { pointsBreakdown } from '@/game/build/points';
import { profileFor } from '@/game/build/profile';
import { pieceInput, type Piece, type GearStore } from '@/features/gear/model/gear';
import { layoutValue, type Layout } from '@/features/gear/layout';
import { namedGain } from '@/features/gear/model/vs';
import { partsDiff, type PartChange } from '@/features/gear/verdict';
import type { Plan } from './plan';

// a change worth a number on screen: from 0.05 points either way (a printed «+0,0» never appears)
const moved = (points: number): boolean => namedGain(points) || namedGain(-points);

// one substat that moved: its segments before and after (0 — the piece has none), its points change in V. The crit curve's
// share (CHC above the soft cap counts less, MODEL.md §12) is in the CHC row
export interface WhyRow { key: string; was: number; now: number; pts: number }
export interface Why {
  rows: WhyRow[];                  // by points, the biggest gain first, the biggest loss last
  set: number;                     // the sets' value change; the parts that turn on or off are named next to it
  parts: { on: PartChange[]; off: PartChange[] };
  rankUp: boolean;                 // the passive of a recommended weapon or accessory goes on (rank decides before points)
  legend: boolean;                 // a Legendary for an Epic: not worse by points is enough (MODEL.md §3 item 3)
  total: number;                   // V's change
}

// the piece in the hero's slot in the game before the equip: the plan's line of what the hero wore there (one per hero and slot)
export const takenOffAt = (plan: Pick<Plan, 'lines'>, c: Char, slot: SlotId): Piece | null =>
  plan.lines.find((l) => l.off?.was === 'worn' && l.off.c.id === c.id && l.off.piece.slot === slot)?.off?.piece ?? null;

const layoutOf = (st: Pick<GearStore, 'worn' | 'pieces'>, id: string): Layout => {
  const out: Layout = {};
  for (const [slot, pid] of Object.entries(st.worn?.[id] ?? {}) as [SlotId, string | null][]) {
    const p = pid ? st.pieces[pid] : undefined;
    if (p) out[slot] = p;
  }
  return out;
};

// null — nothing to compare: the slot was empty, the hero has no builds, or the plan doesn't put a piece there at all
export function whyOf(ctx: Ctx, plan: Plan, c: Char, slot: SlotId): Why | null {
  const was = takenOffAt(plan, c, slot);
  const now = plan.st.worn?.[c.id]?.[slot];
  const nw = now ? plan.st.pieces[now] : undefined;
  const P = profileFor(ctx, c, plan.st.pin?.[c.id], plan.st.crit?.[c.id]);
  if (!was || !nw || !P || was.id === nw.id) return null;
  const layout = layoutOf(plan.st, c.id);
  const a = layoutValue(P, { ...layout, [slot]: nw }), z = layoutValue(P, { ...layout, [slot]: was });

  const pts = (p: Piece) => new Map(pointsBreakdown(ctx, c, P.chain, pieceInput(p)).map((x) => [x.key, x.pts]));
  const pa = pts(nw), pz = pts(was);
  const crit = z.critLoss - a.critLoss;
  const rows: WhyRow[] = [];
  for (const key of new Set([...Object.keys(nw.lit), ...Object.keys(was.lit)])) {
    // the loss on the crit curve comes from CHC segments, so it is the CHC row's — the player reads one number per stat
    const d = (pa.get(key) ?? 0) - (pz.get(key) ?? 0) + (key === 'CHC' ? crit : 0);
    if (moved(d)) rows.push({ key, was: was.lit[key] ?? 0, now: nw.lit[key] ?? 0, pts: d });
  }
  // the curve moved with no CHC substat changing (a CHC row of a set, or CHC on the other piece): its own row
  if (moved(crit) && !rows.some((r) => r.key === 'CHC')) rows.push({ key: 'CHC', was: was.lit.CHC ?? 0, now: nw.lit.CHC ?? 0, pts: crit });
  rows.sort((x, y) => y.pts - x.pts);
  return {
    rows, set: a.setSum - z.setSum, parts: partsDiff(a, z), rankUp: a.rank > z.rank,
    legend: was.grade === 'rare' && nw.grade === 'unique', total: a.v - z.v,
  };
}

// a block worth showing: something moved
export const hasWhy = (w: Why | null): w is Why =>
  !!w && (w.rows.length > 0 || moved(w.set) || w.parts.on.length > 0 || w.parts.off.length > 0 || w.rankUp);
