// A hero's fights (HISTORY.md 0150 focus, stage B): for every boss fight «Команда» lists — special request, singularity,
// joint challenge, guild raid (owner Q2: not world boss or irregular, he doesn't play them; a mode list, nothing else
// changes when they join) — at its top stage, the team «Собрать из гайда» puts together from the roster (game/boss/fill:
// the first owned alternative per spot, Core Fusion stands in for its base); of the stage's guide teams the one that
// fills best counts (the first one on a tie, guide order). fights — how many of these teams the hero is in. listed — in how
// many of the fights any guide team names the hero at all, as a backup too: the last tie-break of the core (a hero many
// guides keep in reserve is closer to the field than one nobody names). Pure; memoised on the last call.
import type { Bosses, BossMode } from '@/game/data/types';
import { fillFrom, ownOf, teamsAt, topStage, type Fill } from '@/game/boss/fill';

export const FOCUS_MODES: readonly BossMode[] = ['sr', 'ds', 'jc', 'gr'];

export interface HeroFights { fights: number; listed: number }
export interface Fights {
  of: ReadonlyMap<string, HeroFights>; // only heroes with fights or listed > 0
  total: number;                       // fights counted (bosses of the modes with guide teams)
}
export const NO_FIGHTS: HeroFights = Object.freeze({ fights: 0, listed: 0 });
export const fightsAt = (f: Fights, id: string): HeroFights => f.of.get(id) ?? NO_FIGHTS;

const share = (f: Fill) => (f.of ? f.have / f.of : 0);

let last: { B: Bosses | undefined; fused: object; key: string; out: Fights } | null = null;

// roster — the active heroes (a Core Fusion's replaced base is not in it); fused — idx.FUSED (base id → Core Fusion id)
export function fightsOf(B: Bosses | undefined, roster: readonly string[], fused: Readonly<Record<string, string>>,
  modes: readonly BossMode[] = FOCUS_MODES): Fights {
  const key = [...roster].sort().join(',') + '|' + modes.join(',');
  if (last && last.B === B && last.fused === fused && last.key === key) return last.out;
  const own = ownOf(new Set(roster), fused);
  const of = new Map<string, { fights: number; listed: number }>();
  const at = (id: string) => of.get(id) ?? of.set(id, { fights: 0, listed: 0 }).get(id)!;
  let total = 0;
  for (const b of B?.b ?? []) {
    if (!modes.includes(b.mode) || !b.teams?.length) continue;
    total++;
    let best: Fill | null = null;
    for (const t of teamsAt(b, topStage(B!, b))) {
      const f = fillFrom(t, own);
      if (!best || share(f) > share(best)) best = f;
    }
    for (const id of best?.team ?? []) if (id) at(id).fights++;
    const named = new Set<string>();
    for (const t of b.teams) for (const h of t.s.flat()) { const id = own(h); if (id) named.add(id); }
    for (const id of named) at(id).listed++;
  }
  const out: Fights = { of, total };
  last = { B, fused, key, out };
  return out;
}
