// Вердикт новой вещи по «статам + сетам» (MODEL.md §4): для каждого героя ростера — что она ему даст, итог вещи —
// лучший из исходов по героям в порядке «Надень» → «Оставь» → материал (Breakthrough сейчас, запас) → «Спорно» →
// «Разобрать». Пул героя — features/gear/pool/info (MODEL.md §5). Тексты — screens/eval (useVerdictModel).
import { CFG } from '@/game/config';
import { isArmor } from '@/game/data';
import type { Char } from '@/game/data/types';
import { benched, levelOf, type Ctx } from '@/game/context';
import { buildsOf, combosWith } from '@/game/build/builds';
import { partKey, profileFor, type Profile } from '@/game/build/profile';
import { scoreBuild, tempOk } from '@/game/build/score';
import { itemMains } from '@/game/item/mains';
import { dropSubs } from '@/game/item/subs';
import { feedGain, feedsLeft, sameForBt, takeFeeds, type ItemInput } from '@/game/item/item';
import { armorBar } from '@/features/eval/verdict/bar';
import type { Piece } from './model/gear';
import { fit, wearable } from './model/vs';
import { better, bestLayout, epicToLegend, fillerFits, fillerOf, NEW_ID, piecePoints, pointsIn, type Layout, type LayoutValue } from './layout';
import { coversSlot, eligibleIn, geq1, listedFor, needsT4, offBar, pieceBar, poolInfo, reserveKey, type PoolInfo } from './pool/info';

// вещь с формы как запись: id NEW_ID — новее всех записанных
export const formPiece = (x: ItemInput): Piece => ({
  id: NEW_ID, slot: x.slot, grade: x.grade, setId: x.setId, itemKey: x.itemKey, main: x.main,
  ...(x.unlisted ? { unlisted: true } : {}), yellow: x.subs, lit: x.subs, bt: x.bt ?? null, at: '',
});

// a reserve the new piece eats in its Breakthrough; of — whose it is when it's another hero's, null — the hero's own
export interface Fed { piece: Piece; of: Char | null }
// worth a Breakthrough (owner 2026-10-09): armor that passes the bar; a weapon or accessory only when it is «Оставить» —
// a Legendary from the hero's list with the right main. A weapon or accessory stopgap (any Epic, a Legendary off the list)
// gets replaced: the verdict says «не вкладывай», so nothing feeds it and its spare copies are dismantled. An Epic armor
// stopgap passes the bar and is fed (owner Q1, MODEL.md §4 item 3a): its T4 counts toward the set bonus
const btWorth = (P: Profile, p: Piece): boolean => (isArmor(p.slot) ? pieceBar(P, p).pass : pieceBar(P, p).keep);

// пул героя: вещи, надетое и что из них держится
export interface HeroPool { c: Char; P: Profile; pieces: Piece[]; wornIds: ReadonlySet<string>; info: PoolInfo }
// пул героя по id; у героя без билдов (профиля нет) — null
export type Pools = (charId: string) => HeroPool | null;
// pin — ключ закрепления героя (GearStore.pin): профиль закреплённого (MODEL.md §6); need — его N (GearStore.crit, MODEL.md §12 item 1)
export function heroPool(ctx: Ctx, c: Char, pieces: Piece[], wornIds: ReadonlySet<string>, pin?: string | null, need?: number | null): HeroPool | null {
  const P = profileFor(ctx, c, pin, need);
  return P ? { c, P, pieces, wornIds, info: poolInfo(P, pieces, wornIds) } : null;
}

// половины частей меню, которые включаются и выключаются: «Speed ×2», «Speed ×4»
export interface PartChange { set: string; n: 2 | 4 }
export function partsDiff(a: LayoutValue, z: LayoutValue): { on: PartChange[]; off: PartChange[] } {
  const halves = (v: LayoutValue) => new Map(v.sets.map((s) => [s.set, s.halves]));
  const ha = halves(a), hz = halves(z);
  const on: PartChange[] = [], off: PartChange[] = [];
  for (const set of new Set([...ha.keys(), ...hz.keys()])) {
    const x = ha.get(set) ?? 0, y = hz.get(set) ?? 0;
    if (y > x) on.push({ set, n: y === 2 ? 4 : 2 });
    if (y < x) off.push({ set, n: x === 2 ? 4 : 2 });
  }
  return { on, off };
}

export interface HeroRes {
  c: Char;
  kind: 'wear' | 'keep' | 'none';
  sub?: 'a' | 'b';               // «Оставь»: а — лучшая своего сета из меню, б — чужой сет, сильная по статам
  temp: boolean;                 // прошла порог только как временная (штамп «Временно», PLAN Д2)
  bar: boolean;
  pts: number;                   // очки вещи для героя
  dV: number;                    // V лучшей раскладки с ней − V нынешней
  margin: number;                // очки над лучшей держащейся вещью слота (порядок «Оставь», A10)
  slotEmpty: boolean;            // её слот пуст в нынешней раскладке
  filler: boolean;               // passes only as a filler into that empty slot (layout fillerOf, HISTORY.md 0220)
  replaced: Piece | null;        // «Надень»: вещь её слота, которую она сменит
  rankUp: boolean;               // «Надень» по рангу: оружие или аксессуар из рекомендованных его билдам (MODEL.md §3 item 3)
  alsoWear: Piece[];             // D11: вещи пула, что встают вместе с ней (в нынешней раскладке их в этом слоте не было)
  parts: { on: PartChange[]; off: PartChange[] };
  needT4: PartChange | null;     // «Оставь (а)»: сделай Breakthrough до T4 — без него эта часть не включится (A11)
  reserveBt: Fed[];              // reserves fed to the new piece (MODEL.md §4 item 3b): the hero's own first, then other heroes'
                                 // (verdictOf, feedFrom) — as many as it takes to T4
  layoutWith: Layout;            // лучшая раскладка с ней — что будет надето после «Надеть»
}

export function heroOutcome(hp: HeroPool, x: Piece): HeroRes {
  const { P, info, wornIds } = hp;
  const pool = hp.pieces.filter((p) => p.id !== x.id);
  const bar = pieceBar(P, x);
  // a filler (HISTORY.md 0220): a weapon or accessory with a suitable main and weak substats passes only into a slot nothing
  // else of the hero can fill — then it is a stopgap («Временно — надень…»)
  const filler = !bar.pass && !info.layout[x.slot] && fillerOf(P, x);
  const pass = bar.pass || filler;
  const px = piecePoints(P, x);
  // «Оставь» compares points in the current layout: CHC substats counted where the hero's crit leaves them (MODEL.md
  // §12 item 5, decision 3) — x and the held pieces each as if it stood in its slot; the bar stays plain points
  const val = (p: Piece) => pointsIn(P, info.layout, p);
  const vx = val(x);
  const heldHere = pool.filter((p) => p.slot === x.slot && info.strong.has(p.id));
  const top = heldHere.length ? Math.max(...heldHere.map(val)) : 0;
  const withBest = bestLayout(P, [...pool, x], { eligible: eligibleIn(P, wornIds, [...pool, x], x) });
  const uses = withBest.layout[x.slot]?.id === x.id;
  // the hero's own reserves the new piece eats: as many as lift it to T4 (a reserve's own T goes with it, item.ts feedGain)
  const own = btWorth(P, x) ? takeFeeds(x, (info.reserve.get(reserveKey(x)) ?? []).map((id) => pool.find((p) => p.id === id))
    .filter((p): p is Piece => !!p && sameForBt(x, p))) : [];
  const base: HeroRes = {
    c: hp.c, kind: 'none', temp: filler || (!bar.keep && bar.temp), bar: pass, pts: px, dV: withBest.value.v - info.value.v, margin: vx - top,
    slotEmpty: !info.layout[x.slot], filler, replaced: null, rankUp: withBest.value.rank > info.value.rank,
    alsoWear: Object.values(withBest.layout).filter((p) => p.id !== x.id && !wornIds.has(p.id) && info.layout[p.slot]?.id !== p.id),
    parts: partsDiff(info.value, withBest.value), needT4: null,
    reserveBt: own.map((piece) => ({ piece, of: null })),
    layoutWith: withBest.layout,
  };
  // 1. «Надень» (вопросы 10, 11): прошла порог, встаёт в лучшую раскладку, и та лучше нынешней (MODEL.md §3 item 3)
  // Q7: a Legendary in place of the Epic of its slot needs no +1 — not worse by points is enough
  if (pass && uses && better(withBest.value, info.value, epicToLegend(info.layout, withBest.layout))) return { ...base, kind: 'wear', replaced: info.layout[x.slot] ?? null };
  // 2. «Оставь» — только броня, порог прошла
  if (!pass || !isArmor(x.slot)) return base;
  if (x.setId && P.pin && P.menuSets.has(x.setId)) {
    // а) a pinned set (owner 2026-10-08, (c): with no pin the hero is wanted by stats — every set goes by б): better by at least 1 point than the one held for the slot and set (a T4 piece — than the best at T4)
    const pair = heldHere.filter((p) => p.setId === x.setId && (x.bt !== 4 || p.bt === 4));
    const ref = pair.length ? Math.max(...pair.map(val)) : null;
    if (ref === null || geq1(vx, ref)) return { ...base, kind: 'keep', sub: 'a', needT4: (x.bt ?? 0) < 4 && needsT4(P, x.setId) ? menuPart(P, x.setId) : null };
    return base;
  }
  // б) сет не из меню: на 1 очко выше каждой держащейся вещи слота, вещам сетов меню +U/2 (A12)
  if (!heldHere.length || geq1(vx, offBar(P, heldHere, val))) return { ...base, kind: 'keep', sub: 'b' };
  return base;
}

// часть меню героя с этим сетом — меньшая («Penetration ×2»)
const menuPart = (P: Profile, set: string): PartChange => ({ set, n: P.parts.has(partKey(set, 2)) ? 2 : 4 });

// MODEL.md §4 item 3a: held good (btWorth) pieces of the hero of the same kind below T4 — the new one can give them Breakthrough; reserve and weak ones are not
// targets (A2). A piece at T4 is material too (owner 2026-10-09, was D6 «never»): it reaches this only when nobody wears or
// keeps it, and one Breakthrough step for a hero beats dismantling it (#62 Ether Blade T4 → Hilde's Ether Blade)
export interface Target { c: Char; piece: Piece; worn: boolean }
function materialTargets(hp: HeroPool, x: Piece): Target[] {
  return hp.pieces.filter((q) => q.id !== x.id && hp.info.strong.has(q.id) && (q.bt ?? 0) < 4 && sameForBt(x, q) && btWorth(hp.P, q))
    .map((piece) => ({ c: hp.c, piece, worn: hp.wornIds.has(piece.id) }));
}

// Why a piece has no Breakthrough target (the batch's reason for a dismantle, HISTORY.md 0340): each roster hero's piece of
// the same kind (sameForBt) that `materialTargets` left out, and why — a bench hero (nothing is fed there), already T4,
// not worth a Breakthrough (a reserve, a weak or an unrecommended piece), or full (the plan's feeds already reach T4).
// A piece that would be a target is not listed: the verdict would have fed it. Empty — nobody holds the kind at all
export type NoTarget = 'bench' | 't4' | 'weak' | 'full';
export interface BtHolder { c: Char; piece: Piece; why: NoTarget }
export function btHolders(ctx: Ctx, pools: Pools, x: Piece, full: ReadonlySet<string> = new Set()): BtHolder[] {
  const out: BtHolder[] = [];
  for (const c of rosterChars(ctx)) {
    const hp = pools(c.id);
    if (!hp) continue;
    for (const q of hp.pieces) {
      if (q.id === x.id || !sameForBt(x, q)) continue;
      const why: NoTarget | null = benched(ctx, c.id) ? 'bench' : (q.bt ?? 0) >= 4 ? 't4'
        : !hp.info.strong.has(q.id) || !btWorth(hp.P, q) ? 'weak' : full.has(q.id) ? 'full' : null;
      if (why) out.push({ c, piece: q, why });
    }
  }
  return out;
}

// MODEL.md §4 items 3b, 3c: a reserve is weak (below the threshold) and not at T4. Armor: the set is started, the slot has none of it, fewer reserves of this kind than
// CFG.reservePerHero. Weapon and accessory: a Legendary the hero's builds recommend while the hero has no good copy
function reserveFor(hp: HeroPool, x: Piece, h: HeroRes): boolean {
  if (h.bar || x.bt === 4 || (hp.info.reserve.get(reserveKey(x))?.length ?? 0) >= CFG.reservePerHero) return false;
  const { info, pieces } = hp;
  if (!isArmor(x.slot)) return listedFor(hp.P, x) && !pieces.some((q) => q.id !== x.id && info.strong.has(q.id) && sameForBt(q, x));
  if (!x.setId || (hp.P.pin && !hp.P.menuSets.has(x.setId))) return false;
  const started = pieces.some((q) => q.setId === x.setId && info.strong.has(q.id));
  const slotHas = pieces.some((q) => info.strong.has(q.id) && coversSlot(q, x));
  return started && !slotHas;
}

// Legendary reserve while the hero holds a good Epic of that set and slot: wear the Epic until a good Legendary drops,
// then this one is its material (owner, 2026-10-07)
const overEpic = (hp: HeroPool, x: Piece): boolean =>
  x.grade === 'unique' && hp.pieces.some((q) => q.grade === 'rare' && q.slot === x.slot && q.setId === x.setId && hp.info.strong.has(q.id));

// «Спорно»: герои не из ростера, чьи билды берут этот сет (этот предмет) и кому вещь проходит порог — как в evaluate
export function maybeFor(ctx: Ctx, x: Piece): Char[] {
  const out = new Map<string, Char>();
  const input = { slot: x.slot, grade: x.grade, setId: x.setId, itemKey: x.itemKey, main: x.main, subs: x.lit };
  const im = itemMains(ctx.idx, input);
  if (isArmor(x.slot)) {
    if (!x.setId) return [];
    const bar = armorBar(ctx, input);
    for (const r of buildsOf(ctx.idx, (b) => combosWith(b, x.setId!).length)) {
      if (!ctx.outScope(r.c) || out.has(r.c.id)) continue;
      const sc = { ...r, ...scoreBuild(ctx, x.grade, r.c, r.b, x.lit, im) };
      if (bar.qualifies(sc) || bar.tempOk(sc)) out.set(r.c.id, r.c);
    }
  } else {
    for (const c of ctx.idx.D.chars) {
      if (!ctx.outScope(c)) continue;
      for (const b of c.builds) {
        const f = fit(ctx, c, b, input);
        if (f === 'rec' || (f === 'stopgap' && tempOk(x.grade, scoreBuild(ctx, x.grade, c, b, x.lit, im)))) { out.set(c.id, c); break; }
      }
    }
  }
  return [...out.values()];
}

// the hero's best layout with the piece let in whatever its bar: what a weak piece would give if it stood (the hero
// list's gain in features/gear/model/heroList)
export function forcedBest(hp: HeroPool, x: Piece): { layout: Layout; value: LayoutValue } {
  const el = eligibleIn(hp.P, hp.wornIds, hp.pieces);
  return bestLayout(hp.P, [...hp.pieces.filter((p) => p.id !== x.id), x], { eligible: (p) => p.id === x.id || el(p) });
}
// Та же вещь, отложенная раньше (решение владельца 2026-10-06): у героя ростера ненадетая запись с тем же сетом или
// item, slot, grade, main and all substats at the same levels. The verdict is computed without it, and the line says:
// «похоже, это она — ничего не делай». Substats are compared in the order typed — the form keeps it, Help asks for the
// game's order, and the same stats in another order are another piece (owner, 2026-10-07).
// A promised piece (HISTORY.md 0230 addendum, owner 2026-10-15): a worn record with a live line in «Надеть в игре» — worn
// in the app, still in the game's inventory. Entered again it would be offered to another hero: one piece promised twice.
// Any grade, Epic too; promised: true — no hero keeps a button (the record is already worn)
export interface Same { c: Char; piece: Piece; promised?: true }
export const samePiece = (p: Piece, x: Piece): boolean => {
  const a = Object.entries(p.lit), b = Object.entries(x.lit);
  return p.slot === x.slot && p.grade === x.grade && p.setId === x.setId && p.itemKey === x.itemKey && p.main === x.main
    && a.length === b.length && a.every(([k, n], i) => b[i][0] === k && b[i][1] === n);
};
function sameOf(hps: HeroPool[], x: Piece, promised?: ReadonlySet<string>): Same | null {
  for (const hp of hps) {
    const piece = hp.pieces.find((p) => !hp.wornIds.has(p.id) && samePiece(p, x));
    if (piece) return { c: hp.c, piece };
  }
  if (promised?.size) for (const hp of hps) {
    const piece = hp.pieces.find((p) => hp.wornIds.has(p.id) && promised.has(p.id) && samePiece(p, x));
    if (piece) return { c: hp.c, piece, promised: true };
  }
  return null;
}

export type Kind = 'wear' | 'keep' | 'material' | 'maybe' | 'junk';
export interface Result {
  kind: Kind;
  sub?: 'a' | 'b' | 'now' | 'reserve';
  heroes: HeroRes[];          // все герои ростера с билдами
  named: HeroRes[];           // A10: герой с наибольшей пользой первым, ещё до двух
  now: Target[];              // материал сейчас (MODEL.md §4 item 3a), лучшие цели первыми
  reserve: Char[];            // reserve (items 3b, 3c)
  overEpic?: boolean;         // reserve: reserve[0] holds a good Epic of this set and slot, this Legendary waits for a good Legendary
  maybe: Char[];              // «Спорно»
  bench?: HeroRes;            // junk / «Спорно»: the bench hero who would wear it (focus levels, HISTORY.md 0150 Q9) — the line and «give»
  same: Same | null;          // похоже, это отложенная раньше вещь или обещанная в «Надеть в игре» (её запись в расчёт не входит)
}

// герои ростера, которым вещь можно оценить: с билдами и не заменённые своим Core Fusion
export const rosterChars = (ctx: Ctx): Char[] =>
  [...ctx.roster].map((id) => ctx.idx.CHAR[id]).filter((c): c is Char => !!c && c.builds.length > 0 && !ctx.off.has(c.id));

// A weak reserve piece feeds whoever gets a good piece of its set, slot and grade first, not only its holder (owner,
// 2026-10-07): after the hero's own reserves, other roster heroes' reserves of that kind fill the feeds up to T4.
// Reserves of one kind are interchangeable (owner, 2026-10-08: any locked one in the game). Focus levels (HISTORY.md 0150
// Q4): a bench hero's reserves feed anyone (bench = donor); a core hero's reserves wait for the core — a hero outside the
// core doesn't eat them (T4 feed goes to the core first)
function feedFrom(ctx: Ctx, hps: HeroPool[], x: Piece, h: HeroRes): HeroRes {
  let left = feedsLeft(x) - h.reserveBt.reduce((n, f) => n + feedGain(f.piece), 0); // steps still to T4
  if (!h.bar || (!isArmor(x.slot) && h.temp) || left <= 0) return h; // a stopgap weapon or accessory isn't fed
  const fed = [...h.reserveBt];
  const outside = ctx.focus && levelOf(ctx, h.c.id) !== 'core';
  for (const hp of hps) {
    if (hp.c === h.c || (outside && levelOf(ctx, hp.c.id) === 'core')) continue;
    for (const id of hp.info.reserve.get(reserveKey(x)) ?? []) {
      const p = hp.pieces.find((q) => q.id === id);
      if (!p || !sameForBt(x, p) || left <= 0) continue;
      fed.push({ piece: p, of: hp.c });
      left -= feedGain(p);
    }
  }
  return fed.length === h.reserveBt.length ? h : { ...h, reserveBt: fed };
}

// reserves of the piece's kind over all heroes — the ceiling CFG.reserveMax (owner, 2026-10-08)
const reservesOf = (hps: HeroPool[], x: Piece): number => hps.reduce((n, hp) => n + (hp.info.reserve.get(reserveKey(x))?.length ?? 0), 0);

// While substats are only partly entered there is no roster verdict, and the threshold verdict may call a weak weapon or
// accessory junk early. A roster hero whose slot for it is empty would wear it as a filler whatever the rest rolls
// (HISTORY.md 0220), so the early junk waits for every substat (screens/eval useVerdictModel)
export function fillerWaits(ctx: Ctx, pools: Pools, input: ItemInput): boolean {
  if (!ctx.scoped || input.unlisted || isArmor(input.slot)) return false;
  return rosterChars(ctx).some((c) => {
    if (benched(ctx, c.id) || !wearable(ctx, c, input)) return false;
    const hp = pools(c.id);
    return !!hp && !hp.info.layout[input.slot] && fillerFits(ctx, c, input);
  });
}

// Вердикт по ростеру; null — не считается: ростера нет («только мои» выключено или он пуст — по порогам, A21), введены
// не все сабстаты (A20), предмета нет в данных outerpedia (его пассивки и рекомендаций не знаем — как прежде, по
// thresholds). pools — the hero's pool (for Core Fusion X with X — the one that will be after the transition sheet). twin — the player said
// «Это другой»: the look-alike set-aside record is another piece, so it stays in its pool and there is no same.
// Batch plan (features/batch): skip — heroes left out for this piece («Не брать»); full — material targets that already
// get four pieces in the plan. promised — records with a live promise in «Надеть в игре» over all heroes (screens/eval
// useVerdictModel): the same-piece guard covers them too; the batch plan doesn't pass it
// give — bench heroes the player gives this piece to anyway (the bench line's action in a batch): receivers for it
export interface VerdictOpts { twin?: boolean; skip?: ReadonlySet<string>; full?: ReadonlySet<string>; promised?: ReadonlySet<string>; give?: ReadonlySet<string> }

// The gain that decides who gets a piece (focus levels, owner Q5 (b)): a core hero's gain × CFG.focusCore. Only for choosing
// who — the «+N» shown stays the real gain. A loss is not a gain: a rank-up at a cost isn't doubled
export const weighed = (ctx: Pick<Ctx, 'focus'>, c: Pick<Char, 'id'>, gain: number): number =>
  gain > 0 && levelOf(ctx, c.id) === 'core' ? gain * CFG.focusCore : gain;
const coreFirst = (ctx: Ctx, c: Char): number => (levelOf(ctx, c.id) === 'core' ? 0 : 1);

export function verdictOf(ctx: Ctx, pools: Pools, input: ItemInput, opts: VerdictOpts = {}): Result | null {
  if (!ctx.scoped || input.unlisted || Object.keys(input.subs).length < dropSubs(input.grade)) return null;
  const x = formPiece(input);
  const all = rosterChars(ctx).filter((c) => wearable(ctx, c, x) && !opts.skip?.has(c.id)).map((c) => pools(c.id)).filter((h): h is HeroPool => !!h);
  const same = opts.twin ? null : sameOf(all, x, opts.promised);
  // every candidate, bench included: the same-piece guard and the reserves that feed (bench = donor)
  const pooled = same ? all.map((hp) => (hp.c === same.c ? heroPool(ctx, hp.c, hp.pieces.filter((p) => p !== same.piece), hp.wornIds, hp.P.pin?.key, hp.P.need)! : hp)) : all;
  // receivers (focus levels, HISTORY.md 0150 stage C): core and situational; a bench hero only when the player gives it to her
  const hps = pooled.filter((hp) => !benched(ctx, hp.c.id) || !!opts.give?.has(hp.c.id));
  const heroes = hps.map((hp) => feedFrom(ctx, pooled, x, heroOutcome(hp, x)));
  const res = (kind: Kind, more: Partial<Result> = {}): Result =>
    ({ kind, heroes, named: [], now: [], reserve: [], maybe: [], same, ...more });
  // a filler comes after every other wear (HISTORY.md 0220): its gain is the whole piece because the slot was empty, but
  // it stays only until a better piece drops — the hero who wants this piece (rank, points) is named first, gets the stamp
  // and the batch's «Надеть». A core hero's gain counts double here (weighed)
  const wear = heroes.filter((h) => h.kind === 'wear').sort((a, z) => Number(a.filler) - Number(z.filler)
    || weighed(ctx, z.c, z.dV) - weighed(ctx, a.c, a.dV) || weighed(ctx, z.c, z.margin) - weighed(ctx, a.c, a.margin));
  const ptsOf = (t: Target) => piecePoints(hps.find((hp) => hp.c === t.c)!.P, t.piece);
  // Breakthrough material: the core's pieces first (Q4: T4 feed goes to the core first), then the most points
  const now = hps.flatMap((hp) => materialTargets(hp, x)).filter((n) => !opts.full?.has(n.piece.id))
    .sort((a, z) => coreFirst(ctx, a.c) - coreFirst(ctx, z.c) || ptsOf(z) - ptsOf(a));
  // feed beats a filler (owner 2026-10-14, HISTORY.md 0220 D4): a Breakthrough step of a recommended piece is for good, a
  // filler only until a better piece drops
  if (wear.length && !(now.length && wear.every((h) => h.filler))) return res('wear', { named: wear.slice(0, 3) });
  const keep = heroes.filter((h) => h.kind === 'keep').sort((a, z) => weighed(ctx, z.c, z.margin) - weighed(ctx, a.c, a.margin));
  if (keep.length) return res('keep', { sub: keep[0].sub, named: keep.slice(0, 3) });
  if (now.length) return res('material', { sub: 'now', now });
  // a Legendary reserve no longer waits behind an Epic one (grade-aware reserveKey): В1а «пусть лежит» is gone
  // the hero who already has it set aside goes first: the title names them. Reserves only for the core (Q4); the cap counts
  // every hero's
  const rh = reservesOf(pooled, x) >= CFG.reserveMax ? [] : hps.filter((hp, i) => (!ctx.focus || levelOf(ctx, hp.c.id) === 'core') && reserveFor(hp, x, heroes[i]))
    .sort((a, z) => Number(z.c === same?.c) - Number(a.c === same?.c));
  if (rh.length) return res('material', { sub: 'reserve', reserve: rh.map((hp) => hp.c), overEpic: overEpic(rh[0], x) });
  const bench = benchOf(ctx, pooled, hps, x);
  const maybe = maybeFor(ctx, x);
  if (maybe.length) return res('maybe', { maybe, ...(bench ? { bench } : {}) });
  return res('junk', bench ? { bench } : {});
}

// The bench line (HISTORY.md 0150 Q9): a piece no receiver takes that a bench hero would wear — the best of them (the gain,
// then the name: the receivers' wear order, no rank-up key — review 0152 N3), for «Разобрать» with «подошла бы X
// (скамейка) +N» and the action to give it to her anyway. Not a filler: an empty slot of a bench hero is no reason
function benchOf(ctx: Ctx, pooled: HeroPool[], hps: HeroPool[], x: Piece): HeroRes | null {
  if (!ctx.focus) return null;
  const outs = pooled.filter((hp) => !hps.includes(hp)).map((hp) => heroOutcome(hp, x)).filter((h) => h.kind === 'wear' && !h.filler)
    .sort((a, z) => z.dV - a.dV || (a.c.name < z.c.name ? -1 : 1));
  return outs[0] ?? null;
}
