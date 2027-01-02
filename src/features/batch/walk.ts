// The step-by-step walk of a batch plan (MODEL.md §8 item 7, owner 2026-10-08): four stages by game screen. Every piece
// is named by its slot or item and substats — no positions in the game list (owner 2026-11-28: the player finds pieces by
// stats, and a Breakthrough in the middle of the walk moves the list). The dismantle comes last, so nothing meant for a
// Breakthrough is dismantled by mistake (owner 2026-10-09).
//   1 equip — at the hero: «Caren → шлем» + substats as the game shows them, to check after a tap; last — what becomes of
//     the piece the game takes off the hero (OffFate, owner 2026-11-29); when it is kept (a lock), the line comes FIRST and the
//     stage 2 step for it is dropped: the player locks the worn piece, then puts the new one on (owner 2027-01-02). A piece taken off one
//     hero and put on another — after the equip that takes it off. A piece of the batch the plan feeds gets its
//     Breakthrough right in its equip step (owner 2026-11-28: equip, then Breakthrough at the same hero), the feed named
//     piece by piece — nothing is locked yet, so «any from the list» could eat a kept one; such a step comes after the
//     equips that take its feed off other heroes.
//   2 lock — what is kept: set aside, reserves, a set-aside look-alike («same»); not the piece an equip takes off (stage 1 says it).
//   3 Breakthrough — the other targets (worn before the batch, set aside): how many from the list, and how many set-aside
//     ones to unlock first. Kept pieces are worn or locked by now, so any piece of the kind will do; the target and every
//     piece are named by stats («several identical — take the first», owner 2026-10-09). A target that isn't worn is
//     named as a set-aside piece of its hero.
//   4 dismantle — what is left, all at once, each piece by name and substats; set-aside ones are locked — unlock first.
// A piece the batch doesn't hold (a taken-off piece with no «E» entry, a set-aside record) is named by its description.
import type { Char, SlotId } from '@/game/data/types';
import type { Piece } from '@/features/gear/model/gear';
import { FEEDS, feedGain, type Bt, type ItemInput } from '@/game/item/item';
import { inputOfPiece, wornAtEnd, type Fate, type Line, type Plan, type Target } from './plan';
import type { NoTake } from './nope';

// where a piece is: an entry of the batch (n — its number), or only a description (piece + its hero — taken off or set aside;
// 'on' — a bench hero still wears it in the game: «Разобрать скамейку» (HISTORY.md 0150, review 0152 S2) — the player takes
// it off her before a lock, a feed or the dismantle)
export type Where = { n: number } | { off: Piece; c: Char; was: 'worn' | 'stash' | 'on' };
// a kept piece of the batch — why it stays (owner 2026-10-08: «Замок: ряд 3, 1-й» alone didn't say what or for whom):
// keep — set aside to wear later, reserve — Breakthrough material, same — a look-alike of a piece already set aside
export interface Kept { n: number; input: ItemInput; c: Char; why: 'keep' | 'reserve' | 'same' }
// the feed of one target: how many, how many of them are set-aside records (unlock first), how many a bench hero still
// wears (take off first), each piece; the target's T before and after (btRange)
// (steps — what the feed adds to the target's T: a piece gives 1 + its own T; with an unknown target T it is the «+2» on the pips)
export interface Feed { n: number; unlock: number; takeOff: number; mats: { where: Where; input: ItemInput }[]; from: Bt | null; to: Bt | null; steps: number }
// what becomes of the piece an equip takes off the hero in the game — the equip step says it, not only a later stage
// (owner 2026-11-29): an Epic just goes to the inventory; a Legendary is locked (kept for a hero, or a reserve), worn by
// another hero (a step below), fed (to this step's own Breakthrough, or to another target) or dismantled. The lock is done
// in the equip step itself, before the new piece goes on (owner 2027-01-02): the piece has no stage 2 step of its own
export type OffFate =
  | { kind: 'epic' }
  | { kind: 'inventory' }                                     // a Legendary into the inventory (the bench plan: never dismantled)
  | { kind: 'lock'; c: Char; reserve: boolean }
  | { kind: 'wear'; c: Char }
  | { kind: 'feed'; here: true }
  | { kind: 'feed'; here: false; c: Char; slot: SlotId; stash: boolean }
  | { kind: 'junk'; piece: Piece; nope?: NoTake };            // the piece itself: the equip step shows it (and why nobody takes it), the dismantle is the last stage
export type Step =
  // bt — the Breakthrough of the piece put on, right after the equip (owner 2026-11-28); off — the fate of the piece the
  // equip takes off (none: the slot was empty in the game)
  | { key: string; stage: 1; c: Char; slot: SlotId; where: Where; subs: Record<string, number>; input: ItemInput; bt?: Feed; off?: OffFate }
  | { key: string; stage: 2; where: Where; kept: Kept | null }
  // one step: the game's dismantle is one multi-select; inputs — each piece, to check (owner 2026-10-09); unlock — how
  // many of them are set-aside records (locked in the game: unlock them first); left — a Breakthrough step comes before,
  // so the feed it didn't take is dismantled here too. nopes — per piece, why nobody takes it (nope.ts), null where its
  // equip step said it already or the piece needs no reason
  | { key: string; stage: 4; where: Where[]; inputs: ItemInput[]; nopes: (NoTake | null)[]; unlock: number; takeOff: number; left: boolean }
  // target — the worn piece of a hero, or a piece named by its description (set aside — a piece the plan keeps for a hero,
  // of this batch or recorded); piece — the target's own record (its name in the step), mats — the planned feed, each to
  // check (owner 2026-10-09: a Legendary item takes only copies of itself). from — the target's T before the feed, null —
  // «T?»; to — its T after (T + n, a T4 piece in the feed lifts it to T4), null — «T?» fed fewer than four (HISTORY.md 0270)
  | ({ key: string; stage: 3; target: { worn: Char; slot: SlotId } | { where: Exclude<Where, { n: number }> }; piece: ItemInput | null } & Feed);
export interface Walk {
  steps: Step[];       // in walk order: stage 1…4
}

// the target's T before and after the feed: each piece gives one step and its own T (owner 2026-12-26: a T0 piece fed a T1 one
// is T2; a T4 piece fills it to T4); steps — what the feed adds, at most 4. «T?» is known only at T4
export function btRange(from: Bt | null, mats: readonly { input: ItemInput }[]): { from: Bt | null; to: Bt | null; steps: number } {
  const steps = Math.min(FEEDS, mats.reduce((n, m) => n + feedGain(m.input), 0));
  if (from === null) return { from, to: steps >= FEEDS ? 4 : null, steps };
  return { from, to: Math.min(4, from + steps) as Bt, steps };
}

// bench — «Разобрать скамейку»: an entry's own description (the bench hero's piece, worn — 'on' — or set aside), instead of
// its number
export function walkOf(plan: Plan, bench?: (n: number) => Exclude<Where, { n: number }> | null): Walk {
  // an entry line → its entry; a taken-off piece → its description (whose, which slot, substats), «E» entry or not
  const whereOf = (l: Line): Where => (l.off ? { off: l.off.piece, c: l.off.c, was: l.off.was } : bench?.(l.n) ?? { n: l.n });
  const was = (w: Where) => ('n' in w ? null : w.was);
  const equip: Extract<Step, { stage: 1 }>[] = [];
  const lock: Extract<Step, { stage: 2 }>[] = [];
  const junk: { where: Where; input: ItemInput; nope: NoTake | null }[] = [];
  let unlockJunk = 0;                              // set-aside records among them: locked in the game, the dismantle skips them
  let offJunk = 0;                                 // pieces a bench hero still wears: take them off first
  const feeds = new Map<string, Omit<Extract<Step, { stage: 3 }>, 'key' | 'stage' | 'from' | 'to' | 'steps'>>();
  const takenFrom = new Map<string, Set<string>>(); // a target's feed taken off heroes by other equips: «hero:slot»
  const lineOf = (n: number) => plan.lines.find((l) => l.n === n && !l.off);
  // why an entry line's piece stays; a taken-off piece has its description instead (no number)
  const keptOf = (l: Line | undefined, f: Fate | undefined): Kept | null => {
    if (!l || l.off || !f) return null;
    switch (f.kind) {
      case 'keep': return { n: l.n, input: l.input, c: f.c, why: 'keep' };
      case 'reserve': return { n: l.n, input: l.input, c: f.c, why: 'reserve' };
      case 'same': return { n: l.n, input: l.input, c: f.same.c, why: 'same' };
      default: return null;
    }
  };

  // the Breakthrough target. A worn piece — «hero's slot»; one that is not worn (the hero wears another in the game) —
  // named as a set-aside piece of the hero, by its stats, like a record taken off; so for a piece of this batch (the
  // record the plan makes isn't in the store yet — described from the entry) and for a recorded piece (plan.st.worn)
  type Target3 = Extract<Step, { stage: 3 }>['target'];
  const targetOf = (to: Target): Target3 | null => {
    if (!('entry' in to)) {
      return wornAtEnd(plan.st, to) ? { worn: to.c, slot: to.piece.slot } : { where: { off: to.piece, c: to.c, was: 'stash' } };
    }
    const t = lineOf(to.entry);
    if (t?.fate.kind === 'wear') return { worn: t.fate.c, slot: t.input.slot };
    const f = t?.fate, c = f && (f.kind === 'keep' || f.kind === 'reserve' ? f.c : null);
    // a plan feeds only a worn or kept piece of the batch (the checker's B5), so a target with no hero doesn't happen
    if (!t || !c) return null;
    const x = t.input;
    return { where: { off: { id: `batch:${t.n}`, slot: x.slot, grade: x.grade, setId: x.setId, itemKey: x.itemKey, main: x.main, unlisted: x.unlisted,
      yellow: {}, lit: x.subs, bt: x.bt ?? null, at: '' }, c, was: 'stash' } };
  };

  for (const l of plan.lines) {
    const f = l.fate;
    const where = whereOf(l);
    switch (f.kind) {
      case 'wear': {
        equip.push({ key: `eq:${l.id}`, stage: 1, c: f.c, slot: l.input.slot, where, subs: l.input.subs, input: l.input });
        break;
      }
      case 'keep': case 'reserve': case 'same':
        // a taken-off piece its hero's pool still holds stays where it is — a lock keeps it out of the dismantle
        lock.push({ key: `lk:${l.id}`, stage: 2, where, kept: keptOf(l, f) });
        break;
      case 'junk':
        // a taken-off piece's line carries its record as input too; the reason of one taken off a worn slot is said in that equip step
        junk.push({ where, input: l.input, nope: l.off?.was === 'worn' ? null : l.nope ?? null });
        if (was(where) === 'stash') unlockJunk++;
        if (was(where) === 'on') offJunk++;
        break;
      case 'feed': {
        const to = f.to;
        const tk = 'entry' in to ? `e${to.entry}` : `p${to.piece.id}`;
        let x = feeds.get(tk);
        if (!x) {
          const target = targetOf(to);
          if (!target) break; // not reachable (see targetOf): nothing to tell the player, so no step
          const piece = 'entry' in to ? lineOf(to.entry)?.input ?? null : inputOfPiece(to.piece);
          feeds.set(tk, (x = { target, piece, n: 0, unlock: 0, takeOff: 0, mats: [] }));
        }
        x.n++;
        x.mats.push({ where, input: l.input });
        if (was(where) === 'stash') x.unlock++;
        if (was(where) === 'on') x.takeOff++;
        if (l.off?.was === 'worn') takenFrom.set(tk, (takenFrom.get(tk) ?? new Set()).add(`${l.off.c.id}:${l.off.piece.slot}`));
        break;
      }
      default: break; // «нет в данных» — not touched; «в инвентарь» — a taken-off Epic, the equip step already took it off
    }
  }
  // stage 1: a piece taken off one hero and worn by another — after the equip that takes it off; then by hero, as met
  const takesOff = (s: Extract<Step, { stage: 1 }>) => plan.lines.find((l) => l.off && `eq:${l.id}` === s.key);
  const first = equip.filter((s) => !takesOff(s)), second = equip.filter((s) => takesOff(s));
  const heroes = [...new Set(first.map((s) => s.c.id))];
  first.sort((a, z) => heroes.indexOf(a.c.id) - heroes.indexOf(z.c.id));
  const order = [...first, ...second];
  // a piece of this batch put on and fed: its Breakthrough goes into its equip step; the rest — stage 3
  const bt: Extract<Step, { stage: 3 }>[] = [];
  const needs = new Map<Extract<Step, { stage: 1 }>, string[]>();
  for (const [k, x] of feeds) {
    const to = /^e(\d+)$/.exec(k);
    const line = to ? lineOf(Number(to[1])) : undefined;
    const eq = line?.fate.kind === 'wear' ? order.find((s) => s.key === `eq:${line.id}`) : undefined;
    const feed: Feed = { n: x.n, unlock: x.unlock, takeOff: x.takeOff, mats: x.mats, ...btRange(x.piece?.bt ?? null, x.mats) };
    if (!eq) { bt.push({ key: `bt:${k}`, stage: 3, target: x.target, piece: x.piece, ...feed }); continue; }
    eq.bt = feed;
    const deps = [...(takenFrom.get(k) ?? [])].filter((d) => d !== `${eq.c.id}:${eq.slot}`);
    if (deps.length) needs.set(eq, deps);
  }
  // the feed taken off other heroes comes off in their equip steps: a step with such feed goes after the last of them.
  // A move can't make a cycle (a step is moved only later), and each pass settles at least one: bounded by the count
  const slotKey = (s: Extract<Step, { stage: 1 }>) => `${s.c.id}:${s.slot}`;
  for (let pass = 0; pass < order.length; pass++) {
    let moved = false;
    for (const [eq, deps] of needs) {
      const last = Math.max(-1, ...deps.map((d) => order.findIndex((s) => slotKey(s) === d)));
      const at = order.indexOf(eq);
      if (last > at) { order.splice(at, 1); order.splice(last, 0, eq); moved = true; }
    }
    if (!moved) break;
  }
  // the piece each equip takes off in the game: what the hero wears there now — the plan's line of the hero's worn piece
  // of that slot (one per hero and slot; a record the plan put on and replaced again never went on in the game)
  const takenOffBy = (s: Extract<Step, { stage: 1 }>) => plan.lines.find((x) => x.off?.was === 'worn' && x.off.c.id === s.c.id && x.off.piece.slot === s.slot);
  const offFate = (s: Extract<Step, { stage: 1 }>, l: Line | undefined): OffFate | undefined => {
    if (!l?.off) return undefined;
    const f = l.fate, id = l.off.piece.id;
    switch (f.kind) {
      case 'inventory': return l.off.piece.grade === 'unique' ? { kind: 'inventory' } : { kind: 'epic' };
      case 'keep': return { kind: 'lock', c: f.c, reserve: !!f.held };
      case 'reserve': return { kind: 'lock', c: f.c, reserve: true };
      case 'same': return { kind: 'lock', c: f.same.c, reserve: false };
      case 'wear': return { kind: 'wear', c: f.c };
      case 'junk': return { kind: 'junk', piece: l.off.piece, ...(l.nope ? { nope: l.nope } : {}) };
      case 'feed': {
        if (s.bt?.mats.some((m) => 'off' in m.where && m.where.off.id === id)) return { kind: 'feed', here: true };
        const t = targetOf(f.to);
        if (!t) return undefined;
        return 'worn' in t ? { kind: 'feed', here: false, c: t.worn, slot: t.slot, stash: false } : { kind: 'feed', here: false, c: t.where.c, slot: t.where.off.slot, stash: true };
      }
      default: return undefined;
    }
  };
  // a kept piece the equip takes off is locked in that equip step (first, before the new one goes on): no lock step of its own
  const lockedHere = new Set<string>();
  for (const s of order) {
    const l = takenOffBy(s), o = offFate(s, l);
    if (o) s.off = o;
    if (l && o?.kind === 'lock') lockedHere.add(`lk:${l.id}`);
  }
  // dismantle: in the order of the batch; pieces with no number after them
  junk.sort((a, z) => ('n' in a.where ? a.where.n : Infinity) - ('n' in z.where ? z.where.n : Infinity));
  const dz: Extract<Step, { stage: 4 }>[] = junk.length
    ? [{ key: 'dz', stage: 4, where: junk.map((x) => x.where), inputs: junk.map((x) => x.input), nopes: junk.map((x) => x.nope), unlock: unlockJunk, takeOff: offJunk, left: bt.length > 0 || order.some((s) => s.bt) }] : [];
  return { steps: [...order, ...lock.filter((s) => !lockedHere.has(s.key)), ...bt, ...dz] };
}
