// «Обмен вещами» (мерило — MODEL.md §7): модель расчёта. Расчёт работает не с вещами
// приложения, а с заранее посчитанными числами: мир (герои, вещи), мерило героя по его заказу (очки вещи, ранг, годная
// ли, ценность сетов), кандидаты получателя. Очки — целые тысячные (R2.2): округляются один раз, при построении модели.
import type { Grade, SlotId } from '@/game/data/types';
import type { Subs } from '@/game/item/subs';
import { THRESHOLD, type Milli } from '@/features/gear/model/vs';
import type { GoalGauge, SpdGauge } from './goal';

// порядок слотов в ключе сравнения и в пороге (R6.2): оружие, аксессуар, шлем, броня, перчатки, ботинки
export const SLOT_ORDER: readonly SlotId[] = ['weapon', 'accessory', 'helmet', 'armor', 'gloves', 'shoes'];
export const GEAR_SLOTS: readonly SlotId[] = ['weapon', 'accessory'];
export const ARMOR_SLOTS: readonly SlotId[] = ['helmet', 'armor', 'gloves', 'shoes'];

export type Fit = 'rec' | 'stopgap' | 'no';

// The team trade's extra condition (MODEL.md §7 item 2; owner, 2026-10-13): a teammate's weapon or accessory may come below the
// receiver's bar when the receiver's own piece in that slot is missing or off his list (fit 'no': neither recommended nor a
// stopgap). `own` — the fit of the piece he wears there by his gauge; null — nothing (or one his class can't wear)
export const belowBarOk = (slot: SlotId, own: Fit | null): boolean => GEAR_SLOTS.includes(slot) && (own === null || own === 'no');

export interface Item {
  id: string;
  slot: SlotId;
  code: string;             // R1.2: всё, кроме BT (codeOf)
  bt: number | null;        // Breakthrough; null — не указан
  set: string | null;       // сет брони
  t4: boolean;              // bt === 4
  ord: number;              // номер записи: меньше — старше
  grade?: Grade;            // Epic ('rare') or Legendary ('unique'); synthetic worlds leave it out (Q7 then never applies)
  chc: number;              // its most crit, % — CHC main at +10 by tier + CHC substats (the same for every hero; MODEL.md §12 item 6)
}

export interface Hero {
  id: string;
  rank: number;             // место в ростере
  locked: boolean;          // переодет в этом окне обмена: его надетое следующие не берут (MODEL.md §7 item 4)
  worn: Partial<Record<SlotId, string>>;
  pool: readonly string[];
}

// часть заказа: сет и сколько вещей (2 или 4)
export interface Part { set: string; n: number }
// ценность сета в раскладке (MODEL.md §2): очки, включённые половины, из них — половины сета-эффекта
export interface SetGain { v: Milli; halves: number; eff: number }
// вещь для героя: очки (MODEL.md §1), ранг оружия и аксессуара (MODEL.md §3), годная ли (порог MODEL.md §4; надетое получателя годно всегда)
export interface Worth { v: Milli; fit: Fit; ok: boolean }

// Мерило героя — его заказ (MODEL.md §7 item 1): «По статам» (parts пустые, половины — у всех частей меню) или набор (половины —
// только у его частей)
export interface Gauge {
  key: string;
  parts: readonly Part[];
  value(itemId: string): Worth | null; // null — герой не может носить (класс)
  bonus(set: string, n: number, n4: number): SetGain;
  crit?: CritGauge;                   // the crit soft cap (MODEL.md §12 item 6); no — the hero has no CHC in the chain
  goal?: GoalGauge;                   // the EFF goal against a boss (MODEL.md §13; HISTORY.md 0200-boss E3); no — no boss or the hero needs no EFF
  spd?: SpdGauge;                     // the SPD goal (MODEL.md §13; E4): the member should move before the boss; no — no boss, no reason or no chance
}
// What crit costs a kit (MODEL.md §12 item 6): the loss of the CHC substats and crit set rows on the hero's curve for the kit's
// items together; an item's facts for pruning: CHC weight on it, CHC segments, CHC from its main, its points without CHC
export interface CritFacts { w: number; n: number; main: number; non: Milli }
// own, knee, setMax — numbers of a quick bound: own + the items' chc + the most crit rows of each set with 2+ pieces in the
// kit ≤ knee — the kit loses nothing (keyOf checks it before asking loss)
export interface CritGauge {
  own: number;
  knee: number;
  rowsMax: number;                    // the most crit any kit's set rows give (one set ×4, or two sets ×2 each; today Critical Hit ×4 T4: 30): own + items + this ≤ knee — no loss
  setMax(set: string): number;
  loss(itemIds: readonly string[]): Milli;
  facts(itemId: string): CritFacts;
}

export interface World {
  heroes: readonly Hero[];  // герои с вещами, в порядке ростера
  items: Readonly<Record<string, Item>>;
  gauge(heroId: string): Gauge | null; // null — у героя нет билдов (R2.7)
  // spare when the calculation started — held for its hero (a better piece, Breakthrough), never a candidate for another
  // (owner, 2026-10-12, Q1b); a piece the same calculation took off is not in it, nor a piece taken off in this window
  // (free, model/free). No set — heldOf(this world)
  held?: ReadonlySet<string>;
  // parked pieces (MODEL.md §5, §7 item 2): a candidate for anyone, first for an empty slot (no bar there). No set — none
  parked?: ReadonlySet<string>;
  // bench heroes (focus levels, MODEL.md §7 item 10, HISTORY.md 0150 stage F): donors — what they lose doesn't count (holder
  // loss 0, the team trade's «others» leave them out) and their worn piece comes first among equally cheap sources
  // (`Cand.donor`). No set — none (levels off: the trade as before)
  bench?: ReadonlySet<string>;
}

// pieces in a pool that nobody wears, but parked ones: those wait for anyone (MODEL.md §7 item 2)
export function heldOf(w: Pick<World, 'heroes' | 'parked'>): Set<string> {
  const worn = new Set(w.heroes.flatMap((h) => Object.values(h.worn).filter((x): x is string => !!x)));
  return new Set(w.heroes.flatMap((h) => h.pool.filter((id) => !worn.has(id) && !w.parked?.has(id))));
}
// a receiver's slot the player kept as it was («Оставить как было», MODEL.md §7 item 4): nothing in, nothing out
export const slotKey = (heroId: string, slot: SlotId): string => `${heroId}:${slot}`;
// can the hero wear the piece at all (class): the gauge knows; a hero without builds — no
export const wears = (w: World, heroId: string, itemId: string): boolean => !!w.gauge(heroId)?.value(itemId);

export type Cost = 0 | 1 | 2 | 3; // R1.7: надета на получателе, его запас, инвентарь, надета на другом

export interface Cand {
  item: Item;
  v: Milli;
  fit: Fit;
  cost: Cost;
  loss: Milli;              // сколько теряет держатель, если опустеет только этот слот; запас, свободная, своя — 0
  holder: string | null;    // null — свободная вещь
  rank: number;             // место держателя в ростере; свободная — −1
  below?: true;             // armor of the order's set below the receiver's bar: only as a piece its set needs (setNeeds)
  donor?: true;             // worn by a bench hero (World.bench): first among sources of the same cost (gate cheaper)
}

export type Cands = Partial<Record<SlotId, readonly Cand[]>>;

// MODEL.md §7 item 2 (HISTORY.md 0250, owner 2026-10-24): a piece of the order's set below the receiver's bar comes only for its
// set — a kit may hold it when its set's halves need it (without the piece the set has fewer halves). Bryn's weak Penetration ×4
// goes to Regina with the bonus; three weak pieces of a ×4 set, or a third one of a ×2 part, do not
export function setNeeds(g: Gauge, arm: readonly (Cand | null | undefined)[]): boolean {
  if (!arm.some((c) => c?.below)) return true;
  const n = new Map<string, number>(), n4 = new Map<string, number>();
  for (const c of arm) {
    const s = c?.item.set;
    if (s) { n.set(s, (n.get(s) ?? 0) + 1); if (c.item.t4) n4.set(s, (n4.get(s) ?? 0) + 1); }
  }
  return arm.every((c) => {
    if (!c?.below || !c.item.set) return true;
    const s = c.item.set, k = n.get(s)!, k4 = n4.get(s) ?? 0;
    return g.bonus(s, k, k4).halves > g.bonus(s, k - 1, k4 - (c.item.t4 ? 1 : 0)).halves;
  });
}

// rank — Σ рангов оружия и аксессуара; total — V; pts — очки вещей без сетов; halves / eff — включённые половины (все и
// сетов-эффектов); crit — the crit loss already subtracted from total (MODEL.md §12 item 6; shown on the plan line, not
// compared); goal — the goals' terms (EFF, SPD) already subtracted from total (MODEL.md §13; not printed in the gain, not compared;
// none — no goal); дальше — ничьи R6.1
export interface KitKey {
  rank: number; total: Milli; pts: Milli; halves: number; eff: number; filled: number; crit: Milli; goal?: Milli;
  legends: number;          // slots held by a Legendary that nobody else wears (cost < 3): at equal V it wins (Q7)
  cost: number; loss: Milli; ranks: number[]; ords: number[];
}
export interface Kit { slots: Partial<Record<SlotId, Cand>>; key: KitKey }

const lex = (a: readonly number[], z: readonly number[]): number => {
  for (let i = 0; i < a.length; i++) if (a[i] !== z[i]) return a[i] - z[i];
  return 0;
};

// польза комплекта, как у лучшей раскладки (MODEL.md §3): ранг, V, заполненность. > 0 — a лучше
export function cmpUse(a: KitKey, z: KitKey): number {
  return a.rank - z.rank || a.total - z.total || a.filled - z.filled;
}

// MODEL.md §3 item 3 и MODEL.md §7 item 5: b лучше a по порогу — выше ранг, или V больше хотя бы на 1 очко, или включилась половина
// сета-эффекта при не меньшем V
// legendOverEpic (Q7): V not lower is enough, no +1 — see legendOverEpic
export const gains = (a: KitKey, b: KitKey, soft = false): boolean =>
  b.rank > a.rank || b.total - a.total >= (soft ? 0 : THRESHOLD) || (b.eff > a.eff && b.total >= a.total);

// Q7 (owner, 2026-10-09): a Legendary from the hero's own pool, a reserve or the inventory in place of the worn Epic of the
// slot needs no +1 point margin, V not lower is enough (its bigger main stat breaks the tie, as in the verdict). A piece
// that another hero wears (cost 3) is not taken for nothing
export const isLegend = (c: Cand): boolean => c.item.grade === 'unique' && c.cost < 3;
export const legendOverEpic = (from: Cand | null | undefined, to: Cand): boolean => !!from && from.item.grade === 'rare' && isLegend(to);

// полный порядок (R2.5, потом ничьи R6.1): > 0 — a лучше
export function cmpKit(a: KitKey, z: KitKey): number {
  return cmpUse(a, z) || a.legends - z.legends || z.cost - a.cost || z.loss - a.loss || -lex(a.ranks, z.ranks) || -lex(a.ords, z.ords);
}

// R1.2: код вещи — содержимое без BT
export function codeOf(p: { slot: SlotId; grade: Grade; setId: string | null; itemKey: string | null; main: string | null; unlisted?: boolean; lit: Subs }): string {
  const lit = Object.entries(p.lit).sort(([a], [z]) => (a < z ? -1 : a > z ? 1 : 0));
  return JSON.stringify([p.slot, p.grade, p.setId, p.itemKey, p.main, !!p.unlisted, lit]);
}
