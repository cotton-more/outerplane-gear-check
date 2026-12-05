// What the saved «Разобрать скамейку» ticks and «Не брать» marks were made for (review 0153 S2). The plan is recomputed from
// the store and the levels on every visit; the same keys (entry numbers, `eq:5`, `dz`) may then name other pieces or heroes.
// The signature is saved with them, as maps: entries — entry n → its bench piece id; walk — step key → what the step names.
// A tick or a skip survives only where its own step or entry is the same in both plans.
import type { Step } from '@/features/batch/walk';
import type { BenchFrom } from '@/features/batch/bench';

export interface BenchSig { entries: Record<string, string>; walk: Record<string, string> }

export const entriesSig = (from: ReadonlyMap<number, BenchFrom>): Record<string, string> =>
  Object.fromEntries([...from].map(([n, b]) => [String(n), b.piece.id]));

// a step's key and what it names: the hero of an equip step, the ids of the pieces it involves ({ n } entries resolved
// through the bench entries, descriptions by their own piece)
export function walkSig(steps: readonly Step[], from: ReadonlyMap<number, BenchFrom>): Record<string, string> {
  const id = (w: { n: number } | { off: { id: string } }): string => ('n' in w ? from.get(w.n)?.piece.id ?? `n${w.n}` : w.off.id);
  return Object.fromEntries(steps.map((s) => [s.key, JSON.stringify((() => {
    switch (s.stage) {
      case 1: return [s.key, s.c.id, id(s.where), s.off?.kind ?? '', ...(s.bt?.mats.map((m) => id(m.where)) ?? [])];
      case 2: return [s.key, id(s.where)];
      case 3: return [s.key, 'where' in s.target ? id(s.target.where) : s.target.worn.id, ...s.mats.map((m) => id(m.where))];
      case 4: return [s.key, ...s.where.map(id)];
    }
  })().slice(1))]));
}

// the saved ticks and skips that still mean the same thing on the new plan, and how many were dropped
export function keepSaved(was: BenchSig, now: BenchSig, skip: readonly string[], done: readonly string[]): { skip: string[]; done: string[]; lost: number } {
  const same = (k: string) => k in was.walk && was.walk[k] === now.walk[k];
  // a skip key is `line>hero`; the line id starts with its entry number
  const entry = (k: string) => String(parseInt(k, 10));
  const keepSkip = skip.filter((k) => was.entries[entry(k)] !== undefined && was.entries[entry(k)] === now.entries[entry(k)]);
  const keepDone = done.filter(same);
  return { skip: keepSkip, done: keepDone, lost: skip.length - keepSkip.length + done.length - keepDone.length };
}
