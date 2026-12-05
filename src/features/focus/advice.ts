// Focus advice (HISTORY.md 0150; owner 2026-12-03: «приложение советует в обе стороны»): one line per hero, only where
// the levels are shown, never in a verdict. Lines are data here; the texts are the screen's (stage E).
// - weak — a hero the player put in the core that the data don't back: few fights (≤ FEW), not new, tier below S —
//   «Delta: 0 боёв по гайдам, тир D. Её вещи нужнее X» («только эстетика»). Who would use her pieces is the caller's
//   (the batch plan over her pieces sits above this feature): `wants`.
// - fresh — a new hero no guide lists yet (listed 0), outside the core: «Demiurge Lambda: новая, тир S, в гайдах пока нет» (Q6).
// - raised — tier raised within RAISED_DAYS, outside the core: «Rhona: тир поднят B → A 18 ноября» (outerpedia's overall
//   tiers, the ★6 one for heroes with tiers by star).
// - strong — tier S at her ★ with few fights, outside the core, also a new hero a guide already lists (S6, Q4).
// A hero outside the core goes down fresh → raised → strong. fresh / raised / strong skip a hero the player has placed
// by hand (his choice stands) — weak is about exactly that choice.
// «Оставить как есть» silences a line until its data change: the key carries the numbers it was said with.
import { storage } from '@/shared/storage';
import type { HeroLevel, Levels } from './levels';

export type AdviceKind = 'weak' | 'fresh' | 'raised' | 'strong';
export const FEW = 1; // «few fights»: at most this many

export interface Advice {
  id: string;
  kind: AdviceKind;
  fights: number;
  tier: string | null;
  raised?: [string, string, string]; // [was, now, date]
  to?: { id: string; gain: number }; // weak: the hero who'd gain most from her pieces (the caller's `wants`)
  key: string;                       // what «Оставить как есть» stores: kind, hero and the numbers of the line
}

const keyOf = (h: HeroLevel, kind: AdviceKind) => `${kind}:${h.id}:${
  kind === 'raised' ? `${h.raised![0]}>${h.raised![1]}@${h.raised![2]}` : kind === 'fresh' ? `${h.tier}|${h.listed}` : `${h.tier}|${h.fights}`}`;

function kindOf(h: HeroLevel): AdviceKind | null {
  if (h.level === 'core') return h.manual === 'core' && h.auto !== 'core' && !h.fresh && h.fights <= FEW && h.tier !== 'S' ? 'weak' : null;
  if (h.manual) return null;
  if (h.fresh && h.listed === 0) return 'fresh';
  if (h.raised) return 'raised';
  return h.tier === 'S' && h.fights <= FEW ? 'strong' : null;
}

// the lines, in the levels' order (core first), minus the silenced ones
export function adviceOf(lv: Levels, quiet: ReadonlySet<string> = new Set(),
  wants?: (id: string) => { id: string; gain: number } | null): Advice[] {
  const out: Advice[] = [];
  const heroes = [...lv.of.values()].sort((a, z) => (a.level === 'core' ? 0 : 1) - (z.level === 'core' ? 0 : 1)
    || (a.place ?? Infinity) - (z.place ?? Infinity) || (a.id < z.id ? -1 : 1));
  for (const h of heroes) {
    const kind = kindOf(h);
    if (!kind) continue;
    const key = keyOf(h, kind);
    if (quiet.has(key)) continue;
    const to = kind === 'weak' ? wants?.(h.id) ?? null : null;
    out.push({ id: h.id, kind, fights: h.fights, tier: h.tier, ...(h.raised ? { raised: h.raised } : {}), ...(to ? { to } : {}), key });
  }
  return out;
}

// ogc.focus.quiet — the silenced keys (not in the backup: advice, not data). Newest last; at most QUIET_MAX are kept
// (an old key whose numbers moved on never matches again)
export const QUIET_KEY = 'focus.quiet';
export const QUIET_MAX = 200;
export const readQuiet = (): Set<string> => {
  const raw = storage.get<unknown>(QUIET_KEY, []);
  return new Set(Array.isArray(raw) ? raw.filter((k): k is string => typeof k === 'string') : []);
};
export function quieten(quiet: ReadonlySet<string>, key: string): Set<string> {
  const next = [...quiet].filter((k) => k !== key);
  next.push(key);
  return new Set(next.slice(-QUIET_MAX));
}
export const writeQuiet = (quiet: ReadonlySet<string>) => storage.set(QUIET_KEY, [...quiet]);
