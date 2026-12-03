// Guide teams filled from the player's roster (HISTORY.md 0200-boss C, «Собрать из гайда»): the stages of a fight, the
// teams of a stage, who stands in for a guide's hero, the fill. Pure. Here in game/ because both «Команда» (features/boss)
// and the focus levels (features/focus, HISTORY.md 0150: a hero's fights = the guide teams it is filled into) read it.
import type { Boss, Bosses, BossTeam } from '@/game/data/types';

export const stagesOf = (B: Bosses, b: Boss) => B.t[b.table] ?? [];
export const topStage = (B: Bosses, b: Boss) => Math.max(0, stagesOf(B, b).length - 1);
// the guide teams for a stage: no `st` — every stage; st [a, b] — stages a…b (stage number = row index + 1)
export const teamsAt = (b: Boss, i: number): BossTeam[] =>
  (b.teams ?? []).filter((t) => !t.st || (i + 1 >= t.st[0] && i + 1 <= t.st[1]));

// Who the player has for a guide's hero: the hero (in the roster) → itself; else his Core Fusion (owner 2026-10-12: Core
// Fusion X stands in for X in a guide spot — the guides list the base hero) → its id; else null. `fused`: base id → Core
// Fusion id (idx.FUSED). The roster never holds both X and Core Fusion X (the base hero is replaced), so the order is moot
export type Own = (id: string) => string | null;
export const ownOf = (owned: Pick<ReadonlySet<string>, 'has'>, fused: Readonly<Record<string, string>> = {}): Own => (id) =>
  owned.has(id) ? id : fused[id] && owned.has(fused[id]) ? fused[id] : null;

// «Собрать из гайда»: on each of the guide's spots the first alternative the player has (guide order; `own` resolves a
// Core Fusion), one not already put on an earlier spot; spots past the guide's (a core of 2) stay empty. have — spots
// filled, of — the guide's spots; missing — the first alternative of each spot left empty (to name it).
// A pool (singularity, HISTORY.md 0208, owner 2026-10-14 (a)): the groups in the guide's order, the first owned hero of
// each into the next free spot until four; of — four (fewer groups — their count); missing — the first hero of each group
// with nobody owned, as many as spots stay empty
export interface Fill { team: (string | null)[]; have: number; of: number; missing: string[] }
const firstOwned = (alts: readonly string[], own: Own, taken: readonly (string | null)[]) => {
  for (const h of alts) {
    const mine = own(h);
    if (mine && !taken.includes(mine)) return mine;
  }
  return null;
};
export function fillFrom(t: BossTeam, own: Own): Fill {
  const team: (string | null)[] = [null, null, null, null];
  const missing: string[] = [];
  if (t.p) {
    const groups = t.s.filter((g) => g.length);
    let k = 0;
    for (const g of groups) {
      const id = k < 4 ? firstOwned(g, own, team) : null;
      if (id) team[k++] = id;
      else if (k < 4) missing.push(g[0]);
    }
    const of = Math.min(4, groups.length);
    return { team, have: k, of, missing: missing.slice(0, of - k) };
  }
  t.s.slice(0, 4).forEach((alts, j) => {
    const id = firstOwned(alts, own, team);
    team[j] = id;
    if (!id && alts.length) missing.push(alts[0]);
  });
  return { team, have: team.filter(Boolean).length, of: Math.min(4, t.s.length), missing };
}
