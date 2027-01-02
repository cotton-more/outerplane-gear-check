// «Партия» (MODEL.md §8): one plan for pieces entered as a batch. No new rules: every piece goes through the
// usual verdict (features/gear/verdict), strongest first, against a copy of the store where earlier decisions are already
// applied with the usual operations (features/gear/pool putOn, stashOn) — later pieces see the earlier keepers, a weak
// piece feeds a keeper of its grade, set and slot instead of going to dismantle. One piece — one fate.
import type { Char } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import { FEEDS, feedGain, feedsLeft, type Bt, type ItemInput } from '@/game/item/item';
import { activePieces, pieceInput, type GearStore, type Piece } from '@/features/gear/model/gear';
import { putOn, removeFrom, removeUndo, stashOn, undoPut, type PutResult } from '@/features/gear/pool';
import { heroPool, verdictOf, weighed, type HeroPool, type Pools, type Result, type Same } from '@/features/gear/verdict';
import { needsNope, noTakeOf, type NoTake } from './nope';

// a piece as entered; n — its position in the game list (E and 🔒 entries count too, batch.ts entriesOf), default
// index + 1. twin — «Это другой»: it only looks like a set-aside record
export interface Entry { input: ItemInput; twin?: boolean; n?: number }

// «Разобрать», naming the bench hero who would wear it when there is one (Q9)
const junkOf = (r: Result | null): Fate => (r?.bench ? { kind: 'junk', bench: { c: r.bench.c, dV: r.bench.dV, rankUp: r.bench.rankUp } } : { kind: 'junk' });

// what a feed line points at: a piece of this batch (#n) or a recorded piece of a hero
export type Target = { entry: number } | { c: Char; piece: Piece };
export type Fate =
  // instead — the worn piece of the slot it replaces; rankUp — it goes on for its passive (a recommended weapon or accessory),
  // dV — the points it adds (negative when the passive wins at a cost: the row names the cost, owner Q6)
  | { kind: 'wear'; c: Char; instead: Piece | null; t4: boolean; endBt?: Bt; rankUp: boolean; dV: number }
  | { kind: 'keep'; c: Char; t4: boolean; endBt?: Bt; held?: boolean }          // held — a taken-off piece the hero's pool still keeps
  | { kind: 'reserve'; c: Char }
  | { kind: 'feed'; to: Target }
  | { kind: 'same'; same: Same }
  // bench — the bench hero who would wear it (focus levels, HISTORY.md 0150 Q9): the line names her and the gain
  | { kind: 'junk'; bench?: { c: Char; dV: number; rankUp: boolean } }
  // a taken-off Epic (owner 2026-11-22): «в инвентарь» — no advice where it goes, the hero forgets it; the player may rate it
  // later. Only a taken-off Legendary is planned on (worn by another, set aside, fed)
  | { kind: 'inventory' }
  | { kind: 'none' };                                               // no verdict: the item isn't in outerpedia data
// a piece the plan takes from a hero: was — how the hero held it, 'worn' (taken off) or 'stash' (a set-aside record)
export interface Off { c: Char; piece: Piece; was: 'worn' | 'stash' }
// n — the entry; a taken-off piece (off) sits right under the entry that replaced it. id — key for «Не брать». nope — why
// nobody takes a piece sent to the dismantle, only for one taken off a hero or with a Breakthrough in it (nope.ts)
export interface Line { id: string; n: number; off?: Off; input: ItemInput; fate: Fate; nope?: NoTake }
export type Op =
  | { c: string; r: PutResult }                                          // «Надень» (putOn) or «Отложи» (stashOn)
  | { c: string; drop: Piece; back: (x: GearStore) => GearStore }        // another hero's reserve leaves (removeFrom)
  | { bt: string; was: Piece['bt'] };                                    // a recorded piece the plan feeds gets its new T
export interface Counts { wear: number; keep: number; feed: number; junk: number }
export interface Plan {
  lines: Line[];
  st: GearStore;                     // the store after the plan, T marks included (MODEL.md §8 item 5)
  ops: Op[];                         // in the order made; «Вернуть» undoes them newest first
  t4: string[];                      // records the plan feeds up to T4 — «T4» on «Записать план»: T + feeds reaches 4, a «T?»
                                     // record with four feeds (owner 2026-10-08: Viella's worn gloves weren't marked)
  wornFed: boolean;                  // a recorded «T?» piece gets fewer than 4: the «до 4 — остановись на T4» footnote
  counts: Counts;
}

// «Не брать»: the key of a line and a hero left out for it
export const skipKey = (line: string, hero: string): string => `${line}>${hero}`;

// pools of a store copy: a hero whose pool, worn and pin didn't change keeps the pool computed before
function poolsOf(ctx: Ctx): (st: GearStore) => Pools {
  const cache = new Map<string, { sig: string; hp: HeroPool | null }>();
  return (st) => (id) => {
    const ids = st.pools[id] ?? [];
    const sig = `${ids.join(',')}|${(st.park ?? []).filter((x) => ids.includes(x)).join(',')}|${JSON.stringify(st.worn?.[id] ?? {})}|${st.pin?.[id] ?? ''}|${st.crit?.[id] ?? ''}`;
    const hit = cache.get(id);
    if (hit && hit.sig === sig) return hit.hp;
    const c = ctx.idx.CHAR[id];
    const pieces = activePieces(st, id); // parked pieces are never feed, a target or a reserve (MODEL.md §8)
    const mine = new Set(pieces.map((p) => p.id));
    const worn = new Set(Object.values(st.worn?.[id] ?? {}).filter((x): x is string => !!x && mine.has(x)));
    const hp = c ? heroPool(ctx, c, pieces, worn, st.pin?.[id], st.crit?.[id]) : null;
    cache.set(id, { sig, hp });
    return hp;
  };
}

// processing order: stronger outcome first (against the real store), then the bigger gain; ties — by content, so the
// entered order never decides a fate
const RANK: Record<Result['kind'], number> = { wear: 4, keep: 3, material: 2, maybe: 1, junk: 0 };
// the gain as the verdict weighs it: a core hero's counts double (focus levels, Q5)
const scoreOf = (ctx: Ctx, r: Result | null): [number, number] =>
  !r ? [-1, 0] : [RANK[r.kind], r.kind === 'wear' ? weighed(ctx, r.named[0].c, r.named[0].dV) : r.kind === 'keep' ? weighed(ctx, r.named[0].c, r.named[0].margin) : 0];
const contentKey = (x: ItemInput): string =>
  JSON.stringify([x.slot, x.grade, x.setId, x.itemKey, x.main, Object.entries(x.subs), x.bt ?? null, !!x.unlisted]);
// «Вернуть» for another hero's reserve the plan removed: back into that pool at its old place
export function dropBack(before: GearStore, c: string, p: Piece): (x: GearStore) => GearStore {
  const undo = removeUndo(before, c, p), was = before.pools[c] ?? [];
  return (x) => {
    const y = undo(x);
    const pool = (y.pools[c] ?? []).filter((id) => id !== p.id);
    const after = was.slice(0, was.indexOf(p.id)).reverse().find((id) => pool.includes(id));
    pool.splice(after === undefined ? 0 : pool.indexOf(after) + 1, 0, p.id);
    return { ...y, pools: { ...y.pools, [c]: pool } };
  };
}
// a recorded target of a feed is worn by its hero when the plan ends — or set aside (the hero wears another piece in the game)
export const wornAtEnd = (st: GearStore, t: { c: Char; piece: Piece }): boolean => st.worn?.[t.c.id]?.[t.piece.slot] === t.piece.id;
// a recorded piece as a form input (its own Breakthrough, exact T0–T4 or «T?»)
export const inputOfPiece = (p: Piece): ItemInput => ({ ...pieceInput(p), bt: p.bt });

// One physical piece — one line: a later «Надень» may take off or drop a record the plan itself made for line L. Such a
// record never gets a taken-off line; L is fixed instead — eaten as a reserve → «Корм» for the piece that ate it (in
// the pass); after the pass: still in the pool, no longer worn → «Отложи» (held); gone → the plan is made again without
// that hero for L (an internal «Не брать», not saved, not shown). Each round adds exclusions only, so it ends; at most
// one round per entry. give — «Отдать» keys (skipKey's form): a bench hero who receives that line's piece (focus levels, Q9)
export function planBatch(ctx: Ctx, base: GearStore, entries: readonly Entry[], skip: ReadonlySet<string> = new Set(),
  give: ReadonlySet<string> = new Set()): Plan {
  const pools = poolsOf(ctx);
  const out = new Set(skip);
  for (let round = 0; ; round++) {
    const { plan, gone } = pass(ctx, pools, base, entries, out, skip, give);
    if (!gone.length || round >= entries.length) return plan;
    for (const k of gone) out.add(k);
  }
}

// skip — «Не брать» plus the heroes whose record of a line a later «Надень» dropped (planBatch's rounds); own — «Не брать»
// alone: feeding makes no record, so only the player's own «Не брать» keeps a «Разобрать» piece from a hero's feed
function pass(ctx: Ctx, pools: (st: GearStore) => Pools, base: GearStore, entries: readonly Entry[], skip: ReadonlySet<string>,
  own: ReadonlySet<string>, give: ReadonlySet<string>): { plan: Plan; gone: string[] } {
  const keysOf = (keys: ReadonlySet<string>, line: string): Set<string> =>
    new Set([...keys].filter((k) => k.startsWith(line + '>')).map((k) => k.slice(line.length + 1)));
  // the verdict options of a line: its «Не брать» (keys — skip, or the player's own alone) and its «Отдать»
  const optsOf = (line: string, keys: ReadonlySet<string> = skip) => ({ skip: keysOf(keys, line), give: keysOf(give, line) });
  const order = entries
    .map((e, i) => ({ n: e.n ?? i + 1, e, s: scoreOf(ctx, verdictOf(ctx, pools(base), e.input, { twin: e.twin, ...optsOf(String(e.n ?? i + 1)) })), k: contentKey(e.input) }))
    // the higher T first among equals: as feed it gives its target more (a T4 piece fills it at once), the others go to the next
    .sort((a, z) => z.s[0] - a.s[0] || z.s[1] - a.s[1] || (z.e.input.bt ?? 0) - (a.e.input.bt ?? 0)
      || (a.k < z.k ? -1 : a.k > z.k ? 1 : 0) || a.n - z.n);

  let st = base;
  const ops: Op[] = [];
  const made = new Map<string, number>();       // record made by the plan for an entry → #n
  const madeBy = new Map<string, string>();     // every record the plan made → its line
  const feeds = new Map<string, number>();      // target record → steps it gets (each piece: feedGain — its T goes with it)
  const full = new Set<string>();
  const fates = new Map<string, Fate>();
  type OffLine = { id: string; n: number } & Off;
  const offs: OffLine[] = [];                   // lines of pieces the plan takes from heroes
  const todo: OffLine[] = [];                   // …to decide after the batch, in the order they came off
  const offId = (n: number) => `${n}~${offs.filter((o) => o.n === n).length + 1}`;
  const held = (o: OffLine) => { const f = fates.get(o.id); return f?.kind === 'keep' && !!f.held; };
  // a recorded piece the plan takes: its line under entry n. One piece — one line: if it has one already and the pool
  // kept it (held), a later «Надень» took it after all — that line is decided again
  const takeOff = (n: number, c: Char, piece: Piece, was: Off['was'], later = true): OffLine => {
    const o = offs.find((x) => x.piece.id === piece.id);
    if (!o) { const x = { id: offId(n), n, c, piece, was }; offs.push(x); if (later) todo.push(x); return x; }
    if (held(o)) { fates.delete(o.id); todo.push(o); }
    return o;
  };

  // feed the best target of a «material now» verdict: the steps of the piece (1 + its own T, owner 2026-12-26 — a T4 piece
  // lifts the target straight to T4, owner 2026-10-09) up to the 4 − T it takes. A target at its cap is never fed: it joins
  // `full` and the verdict is asked again (the next target, or nothing — «Разобрать»)
  const feedTo = (first: Result, x: ItemInput, ask: (full: ReadonlySet<string>) => Result | null): Fate => {
    let r: Result | null = first;
    const skipFull = new Set(full);
    for (let i = 0; i < 64; i++) {
      if (!r || r.kind !== 'material' || r.sub !== 'now') return junkOf(r);
      const tg = r.now[0];
      const cap = feedsLeft(tg.piece), had = feeds.get(tg.piece.id) ?? 0;
      if (had >= cap) { full.add(tg.piece.id); skipFull.add(tg.piece.id); r = ask(skipFull); continue; }
      const k = Math.min(cap, had + feedGain(x));
      feeds.set(tg.piece.id, k);
      if (k >= cap) full.add(tg.piece.id);
      const of = made.get(tg.piece.id);
      return { kind: 'feed', to: of !== undefined ? { entry: of } : { c: tg.c, piece: tg.piece } };
    }
    return junkOf(r);
  };

  // one piece: its verdict on the current copy, the decision applied to it. n — the entry (for a taken-off piece — the
  // entry that took it off); entry — false for a taken-off piece (its records aren't «#n»)
  const decide = (line: string, n: number, input: ItemInput, twin: boolean, entry: boolean): Fate => {
    let r = verdictOf(ctx, pools(st), input, { twin, ...optsOf(line), full });
    // a look-alike made by this very plan is another piece of the batch, not a set-aside one
    if (r?.same && madeBy.has(r.same.piece.id)) r = verdictOf(ctx, pools(st), input, { twin: true, ...optsOf(line), full });
    if (!r) return { kind: 'none' };
    if (r.same) return { kind: 'same', same: r.same };
    if (r.kind === 'wear') {
      const c = r.named[0].c;
      const before = st;
      const res = putOn(ctx, st, c.id, input);
      st = res.st;
      ops.push({ c: c.id, r: res });
      if (entry) made.set(res.id, n);
      madeBy.set(res.id, line);
      const was = res.wasWorn ? before.pieces[res.wasWorn] ?? null : null;
      // the worn piece of its slot comes off in the game: a line of its own (Q4) — the pool dropped it, or still keeps it.
      // A record the plan made is not a new piece: its own line is fixed after the pass
      if (was && !madeBy.has(was.id) && was.grade === 'rare') {
        // an Epic just comes off (owner 2026-11-22): its line says «в инвентарь»; a record the pool still kept leaves too
        const o = takeOff(n, c, was, 'worn', false);
        fates.set(o.id, { kind: 'inventory' });
        if (st.pools[c.id]?.includes(was.id)) {
          ops.push({ c: c.id, drop: was, back: dropBack(st, c.id, was) });
          st = removeFrom(st, c.id, was.id);
        }
      } else if (was && !madeBy.has(was.id)) {
        const o = takeOff(n, c, was, 'worn');
        if (!res.removed.some((p) => p.id === was.id)) fates.set(o.id, { kind: 'keep', c, t4: false, held: true });
      }
      // a reserve this new piece eats (its verdict's reserveBt — the hero's own or other heroes', feedFrom): one the plan
      // made for line L is fed to it — L says so (owner 2026-10-07: not planned again), one of the 4 − T feeds it takes
      const h = r.named[0];
      const eaten = (p: Piece) => {
        const L = madeBy.get(p.id);
        const had = feeds.get(res.id) ?? 0, cap = feedsLeft(res.piece), k = Math.min(cap, had + feedGain(p));
        if (!L || !h.reserveBt.some((f) => f.piece.id === p.id) || fates.get(L)?.kind !== 'reserve' || had >= cap) return;
        feeds.set(res.id, k);
        if (k >= cap) full.add(res.id);
        fates.set(L, { kind: 'feed', to: entry ? { entry: n } : { c, piece: res.piece } });
      };
      // a set-aside record of its slot the new one pushes out (the hero's weak reserve) is a piece in the game too: a line
      // (other slots: the «Лишнее убрано» note on «Записать план»; only a taken-off piece the pool kept is decided again)
      for (const p of res.removed) {
        if (p.id === res.wasWorn) continue;
        if (madeBy.has(p.id)) { if (p.slot === res.slot) eaten(p); }
        else if (p.slot === res.slot || offs.some((o) => o.piece.id === p.id && held(o))) takeOff(n, c, p, 'stash');
      }
      // other heroes' reserves go to this one's Breakthrough: they leave those pools, as with a single «Надеть»
      // (useFormFlow equipOn), before they are decided — they must not look like their own records
      for (const { piece: p, of } of h.reserveBt) {
        if (!of || of.id === c.id || !st.pools[of.id]?.includes(p.id)) continue;
        ops.push({ c: of.id, drop: p, back: dropBack(st, of.id, p) });
        st = removeFrom(st, of.id, p.id);
        if (madeBy.has(p.id)) eaten(p);
        else takeOff(n, of, p, 'stash');
      }
      return { kind: 'wear', c, instead: was, t4: false, rankUp: h.rankUp, dV: h.dV };
    }
    if (r.kind === 'keep' || (r.kind === 'material' && r.sub === 'reserve')) {
      const c = r.kind === 'keep' ? r.named[0].c : r.reserve[0];
      const res = stashOn(st, c.id, input);
      st = res.st;
      ops.push({ c: c.id, r: res });
      if (entry) made.set(res.id, n);
      madeBy.set(res.id, line);
      return r.kind === 'keep' ? { kind: 'keep', c, t4: false } : { kind: 'reserve', c };
    }
    if (r.kind === 'material' && r.sub === 'now') return feedTo(r, input, (f) => verdictOf(ctx, pools(st), input, { twin, ...optsOf(line), full: f }));
    // «Спорно» — good only for heroes outside the roster: dismantled (owner 2026-10-10: nothing is kept for a hero you
    // don't have; material for your own was checked before it). A bench hero who would wear it is named (Q9)
    return junkOf(r);
  };

  for (const { n, e } of order) fates.set(String(n), decide(String(n), n, e.input, !!e.twin, true));
  // taken-off pieces after the batch, in the order they came off; one may take another off (chain, bounded)
  for (let i = 0; i < todo.length && i < entries.length * 3; i++) {
    const o = todo[i];
    if (!fates.has(o.id)) fates.set(o.id, decide(o.id, o.n, inputOfPiece(o.piece), false, false));
  }

  // a «Разобрать» piece decided before a piece of its kind reached a hero — taken off one hero and worn by
  // another after the entries (owner 2026-10-09: #48 Ether Blade vs the Ether Blade Fran gave Hilde) — feeds it if it can
  const inputOfLine = (id: string): { input: ItemInput; twin: boolean } | null => {
    const o = offs.find((x) => x.id === id);
    if (o) return { input: inputOfPiece(o.piece), twin: false };
    const e = order.find((x) => String(x.n) === id);
    return e ? { input: e.e.input, twin: !!e.e.twin } : null;
  };
  // The same for a «Корм» whose target a later «Надень» took out of the pool: the target is gone (fed away, or no longer
  // the hero's), so its feeds are decided again and the count it had goes with it — «T4» must not land on a gone record
  const strandedTo = (f: Fate): string | null =>
    f.kind === 'feed' && !('entry' in f.to) && !st.pools[f.to.c.id]?.includes(f.to.piece.id) ? f.to.piece.id : null;
  for (const [id, f] of [...fates]) {
    const stranded = strandedTo(f);
    if (f.kind !== 'junk' && !stranded) continue;
    const x = inputOfLine(id);
    const r = x && verdictOf(ctx, pools(st), x.input, { twin: x.twin, ...optsOf(id, own), full });
    if (stranded && x) { feeds.delete(stranded); full.delete(stranded); }
    if (x && r?.kind === 'material' && r.sub === 'now') fates.set(id, feedTo(r, x.input, (f) => verdictOf(ctx, pools(st), x.input, { twin: x.twin, ...optsOf(id, own), full: f })));
    else if (stranded && x) fates.set(id, junkOf(r));
  }

  // records the plan made that a later «Надень» took off (held: «Отложи» instead of «Надень») or dropped (gone)
  const gone: string[] = [];
  for (const [id, line] of madeBy) {
    const f = fates.get(line);
    if (!f || (f.kind !== 'wear' && f.kind !== 'keep' && f.kind !== 'reserve')) continue;
    if (!st.pools[f.c.id]?.includes(id)) gone.push(skipKey(line, f.c.id));
    else if (f.kind === 'wear' && st.worn?.[f.c.id]?.[st.pieces[id].slot] !== id) fates.set(line, { kind: 'keep', c: f.c, t4: false });
  }

  // The new T of every piece the plan feeds — a new one (Q6) or a recorded one: T + feeds (a T4 piece among them filled
  // it, k = 4 − T). A «T?» piece is marked only when four feeds reach T4 from any tier (the game takes no more than it
  // needs); fewer leave it «T?» and raise the footnote. A recorded one's mark is an op of its own, for «Вернуть»
  const newBt = new Map<string, Bt>();
  for (const [id, k] of feeds) {
    const p = st.pieces[id];
    if (!p || p.bt === 4 || k <= 0) continue;
    if (p.bt === null) { if (k >= FEEDS) newBt.set(id, 4); }
    else newBt.set(id, Math.min(4, p.bt + k) as Bt);
  }
  const wornFed = [...feeds].some(([id, k]) => !made.has(id) && st.pieces[id]?.bt === null && k < FEEDS);
  for (const [id] of newBt) if (!made.has(id)) ops.push({ bt: id, was: st.pieces[id].bt });
  if (newBt.size) st = { ...st, pieces: { ...st.pieces, ...Object.fromEntries([...newBt].map(([id, bt]) => [id, { ...st.pieces[id], bt }])) } };
  const t4 = [...newBt].filter(([, bt]) => bt === 4).map(([id]) => id);
  const t4Of = new Set(t4.filter((id) => made.has(id)).map((id) => made.get(id)!));
  // the end T of a new piece the plan feeds short of T4 — on its line like «T4» (a «T?» piece stays unmarked)
  const endOf = new Map<number, Bt>([...newBt].filter(([id, bt]) => made.has(id) && bt < 4).map(([id, bt]) => [made.get(id)!, bt]));

  // the reason a «Разобрать» piece goes (nope.ts), judged on the final store with the player's own «Не брать» only
  const nopeOf = (id: string, off: boolean, x: ItemInput, twin: boolean, f: Fate): { nope?: NoTake } => {
    if (f.kind !== 'junk' || !needsNope(off, x)) return {};
    const r = verdictOf(ctx, pools(st), x, { twin, ...optsOf(id, own), full });
    return r && (r.kind === 'junk' || r.kind === 'maybe') ? { nope: noTakeOf(ctx, pools(st), r, x, full) } : {};
  };
  const lines: Line[] = [];
  entries.forEach((e, i) => {
    const n = e.n ?? i + 1;
    let fate = fates.get(String(n))!;
    if ((fate.kind === 'wear' || fate.kind === 'keep') && t4Of.has(n)) fate = { ...fate, t4: true };
    else if ((fate.kind === 'wear' || fate.kind === 'keep') && endOf.has(n)) fate = { ...fate, endBt: endOf.get(n) };
    lines.push({ id: String(n), n, input: e.input, fate, ...nopeOf(String(n), false, e.input, !!e.twin, fate) });
    for (const o of offs.filter((x) => x.n === n && fates.has(x.id))) {
      const input = inputOfPiece(o.piece), f = fates.get(o.id)!;
      lines.push({ id: o.id, n, off: { c: o.c, piece: o.piece, was: o.was }, input, fate: f, ...nopeOf(o.id, true, input, false, f) });
    }
  });
  const counts: Counts = { wear: 0, keep: 0, feed: 0, junk: 0 };
  for (const { fate: f } of lines) {
    if (f.kind === 'wear') counts.wear++;
    else if ((f.kind === 'keep' && !f.held) || f.kind === 'reserve') counts.keep++;
    else if (f.kind === 'feed') counts.feed++;
    else if (f.kind === 'junk') counts.junk++;
  }
  return { plan: { lines, st, ops, t4, wornFed, counts }, gone };
}

// «Вернуть» after «Записать план»: the operations' own undos, newest first — not a snapshot (it would wipe what was done
// during these seconds). «T4» marks sit on records the plan made: undoing them removes the marks too
export function undoPlan(st: GearStore, plan: Pick<Plan, 'ops'>): GearStore {
  let x = st;
  for (const op of [...plan.ops].reverse()) {
    if ('bt' in op) x = x.pieces[op.bt] ? { ...x, pieces: { ...x.pieces, [op.bt]: { ...x.pieces[op.bt], bt: op.was } } } : x;
    else x = 'drop' in op ? op.back(x) : undoPut(x, op.c, op.r);
  }
  return x;
}
