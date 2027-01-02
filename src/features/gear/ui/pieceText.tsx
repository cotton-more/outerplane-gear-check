// Подписи вещи в строках экипировки: название вещи и main, Breakthrough, текст бонуса сета.
// Их берут «Надето», «Пул», «Переодеть», шторка вещи и план обмена.
import { EPIC_NAME, isArmor, type Index } from '@/game/data';
import type { GearKind } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import type { Bt } from '@/game/item/item';
import type { BonusRow } from '@/game/set/setBonus';
import type { Texts } from '@/i18n';
import { partText, setName } from '@/game/set/setName';
import { useT } from '@/i18n';
import { useIndex } from '@/game/data/IndexContext';
import { SetIcon } from '@/game/icons/Img';
import { itemMains } from '@/game/item/mains';
import { gameSub } from '@/game/item/subs';
import { mainRaw } from '@/game/stat/total';
import { pieceInput, type Piece } from '@/features/gear/model/gear';

// substats as the game's middle panel shows them: «LV 3 Crit Chance +9.0%», «LV 2 Attack +80» — the batch walk's equip and
// lock lines, «Надеть в игре» (features/ingame)
export function gameSubs(idx: Index, subs: Record<string, number>): string[] {
  return Object.entries(subs).map(([k, n]) => { const g = gameSub(idx, k, n); return `LV ${n} ${g.name} ${g.value}`; });
}
// The main lines in the game's words, in the game card's order: the fixed lines (a weapon's Attack, armor's own), then the chosen
// main. A value at +10 at every known tier T0–T4 (since 0270 the tier is exact); «T?» — no number (owner 2026-10-25,
// HISTORY.md 0260 C2): the tier isn't stored, the number would be a guess. pct — a percent line: without a number the card
// still shows «%», else a weapon's «Attack» and «Attack» (ATK and ATK%) look the same (owner, same day)
const PCT_MAIN = /%$|^CH[CD]$/; // CHC 400 = 40.0%; flat EFF/RES and SPD are points
export function gameMains(ctx: Ctx, p: Piece): { key: string; name: string; value: string | null; pct: boolean }[] {
  const lines = itemMains(ctx.idx, pieceInput(p)).lines;
  const exact = p.bt !== null;
  return [...lines.filter((l) => l !== p.main), ...lines.filter((l) => l === p.main)].map((l) => {
    const raw = exact ? mainRaw(ctx, p, l) : 0;
    const pct = PCT_MAIN.test(l);
    return { key: l, name: ctx.idx.D.statNames[l] ?? l, value: raw ? (pct ? (raw / 10).toFixed(1) + '%' : String(raw)) : null, pct };
  });
}

// A weapon or accessory named in a phrase, one rule everywhere (owner 2026-10-09, Q4): a Legendary — its item, an Epic —
// the game's name (EPIC_NAME), then the main: «Noblewoman's Guile · HP%», «Steel Sword · ATK%»; main unknown — «Steel Sword»
type Named = Pick<Piece, 'slot' | 'grade' | 'itemKey' | 'main'>;
const itemName = (idx: Index, p: Named): string =>
  (p.itemKey ? idx.ITEM[p.slot as GearKind][p.itemKey]?.name : undefined) ?? (p.grade === 'rare' ? EPIC_NAME[p.slot as GearKind] : '');
// The «·» and the main hang on the name's last word with no-break spaces: a wrapped name never leaves «· ATK%» leading the next line
export const itemCaption = (idx: Index, p: Named): string => [itemName(idx, p), p.main].filter(Boolean).join('\u00A0·\u00A0');

// название вещи и main отдельно: на узком экране обрезается название, а main (DEF% у оружия) остаётся виден
export const nameOf = (ctx: Ctx, p: Piece): string => p.setId ? `${setName(ctx.idx, p.setId)} Set` : itemName(ctx.idx, p);
// то же одной строкой («Speed Set», «Combination Simulator · SPD») — для фраз вроде совета «Лучше из своих: …»
export const pieceText = (ctx: Ctx, p: Pick<Piece, 'slot' | 'grade' | 'itemKey' | 'main' | 'setId'>): string =>
  p.setId ? `${setName(ctx.idx, p.setId)} Set` : itemCaption(ctx.idx, p);

// The caption of a taken-off or set-aside piece, under a walk step's title or after its hero in a line: a weapon or
// accessory — its caption (batchCaption), armor — its set, «Speed Set», «Speed Set · T4» (owner 2026-11-29: a piece off
// another hero can be of any set, the batch's title names only the batch's own)
// exactT — the walk's feed lines (owner 2026-12-26): the piece's own T goes into the Breakthrough with it, so T1–T4 are named there
export const capLine = (t: Texts, idx: Index, p: Named & Pick<Piece, 'bt' | 'setId'>, exactT = false): string =>
  isArmor(p.slot) ? (p.setId ? `${setName(idx, p.setId)} Set${tierMark(p.bt, exactT)}` : '') : batchCaption(t, idx, p, exactT);

// The piece in a batch line (Q4): the grade and the set are in the batch's title, so armor is its slot word alone, a
// weapon or accessory its caption; «T4» only at T4 (armor: the word, then T4)
export const batchCaption = (t: Texts, idx: Index, p: Named & Pick<Piece, 'bt'>, exactT = false): string =>
  (isArmor(p.slot) ? t.ui.slotNom[p.slot] : itemCaption(idx, p)) + tierMark(p.bt, exactT);
// « · T4» after a caption: only T4, or — exactT — any known T from 1 (T0 and an unknown T carry nothing)
export const tierMark = (bt: Bt | null | undefined, exactT = false): string => (exactT ? !!bt : bt === 4) ? `\u00A0·\u00A0T${bt}` : '';
// сета или предмета нет в данных (вещь из кода показа с более новых данных) — «нет в твоих данных»
// The name in the grade's colour — red Legendary, blue Epic (no «L»/«E» chip: owner 2026-10-12, as the batch rows had it,
// Q4); the set's icon too where it is our own outline. batch — a row of the batch: armor is its slot word alone
// the grade's name colour class
export const gradeTone = (grade: Piece['grade'] | undefined) => (grade === 'unique' ? 'legend' : 'epic');

export function PieceName({ ctx, p, batch, noMain }: { ctx: Ctx; p: Piece; batch?: boolean; noMain?: boolean }) {
  const t = useT();
  const armor = isArmor(p.slot);
  const unknown = p.setId ? !ctx.idx.SET[p.setId] : !!p.itemKey && !ctx.idx.ITEM[p.slot as GearKind]?.[p.itemKey];
  const name = batch && armor ? t.ui.slotNom[p.slot] : unknown ? t.ui.notInData : nameOf(ctx, p);
  const main = p.setId || noMain ? null : p.main;
  const tone = ` gname ${gradeTone(p.grade)}`;
  return (
    <>
      {/* the set's icon by the name — easier to match against the game (owner 2026-10-12); batch rows name the set in the title */}
      {!batch && p.setId && ctx.idx.SET[p.setId] && <SetIcon set={ctx.idx.SET[p.setId]} className={`pset${tone}`} />}
      {name && <span className={`pn${tone}`}>{name}</span>}
      {/* batch: a no-break space glues «· ATK%» to the name's last word, so a wrapped name never leaves it leading a line */}
      {main && <span className={`pm${tone}`}>{name ? `${batch ? '\u00A0' : ''}· ` : ''}{main}</span>}
    </>
  );
}

// a phrase with a piece's caption inside («Снятое оружие Ember — Steel Sword · ATK%»): the caption in the grade's colour,
// like the batch rows (owner 2026-10-10); no caption in the text — the text as is
export function Painted({ text, what, grade }: { text: string; what: string; grade: Piece['grade'] }) {
  const i = what ? text.indexOf(what) : -1;
  if (i < 0) return <>{text}</>;
  return <>{text.slice(0, i)}<span className={`gname ${gradeTone(grade)}`}>{what}</span>{text.slice(i + what.length)}</>;
}

// Breakthrough вещи в строке: «T0»–«T4» — точная ступень; «T?» — не указана (старые записи)
export const btText = (bt: Bt | null): string => (bt === null ? 'T?' : 'T' + bt);
// Breakthrough отдельной меткой — во всех строках вещей одинаково (Р-3, решение владельца 2026-10-05): в карточке билда и на
// «Надето» — своей колонкой (на телефоне — второй строкой), в списке вещей, плане обмена и «Переодеть» — первой во второй
// строке (.bgear-meta), метки идут столбиком. У любой вещи, и у Epic оружия и аксессуара
// t4Only — a batch row (Q4): the tier only at T4, nothing for T0–T3 or an unknown one
export function BtLabel({ p, t4Only }: { p: Pick<Piece, 'slot' | 'grade' | 'bt'>; t4Only?: boolean }) {
  if (t4Only && p.bt !== 4) return null;
  return <span className="bgear-m">{btText(p.bt)}</span>;
}

// текст бонуса из данных: T4 — p2/p4, T0–T3 — p2base/p4base
export const bonusText = (idx: Index, r: BonusRow): string => {
  const s = idx.SET[r.set];
  return (r.n === 4 ? (r.tier === 'T4' ? s?.p4 : s?.p4base) : r.tier === 'T4' ? s?.p2 : s?.p2base) ?? '';
};

// A worn set on its own header line (owner 2026-10-10): the set and its value once, its active bonus rows under it —
// «Life ×4   +23,3» / «Health +30% · Health +20%». head — «Life ×4», plus «T4» when every row is T4 and «T?» when a piece's
// Breakthrough is unknown (layout 6.0 decision 3: «mark Breakthrough» ends the rows). body — the rows' bonus texts joined
// with « · »; a row of T4 inside a set that also has T0–T3 rows carries «T4» in front. rows — how many rows the set has:
// one row stays on one line with the head (the UI), several get the head line alone
export interface SetBlock { set: string; head: string; body: string; rows: number }
export function setBlocksOf(t: Texts, idx: Index, rows: readonly BonusRow[]): SetBlock[] {
  const sets: BonusRow[][] = [];
  for (const r of rows) {
    const last = sets[sets.length - 1];
    if (last && last[0].set === r.set) last.push(r);
    else sets.push([r]);
  }
  return sets.map((rs) => {
    const unknown = rs.some((r) => r.unknownBt);
    const allT4 = rs.every((r) => r.tier === 'T4');
    const n = Math.max(...rs.map((r) => r.n));
    const head = partText(idx, { set: rs[0].set, n }) + (allT4 ? ' · T4' : '') + (unknown ? ' · T?' : '');
    const body = rs.map((r) => (!allT4 && r.tier === 'T4' ? 'T4 ' : '') + bonusText(idx, r)).join(' · ') + (unknown ? t.ui.markBt : '');
    return { set: rs[0].set, head, body, rows: rs.length };
  });
}

// a piece in a phrase: armor — «Speed-ботинки», weapon and accessory — «Steel Sword · ATK%» (itemCaption)
export const pieceLabel = (t: Texts, idx: Index) => (p: Piece): string => (p.setId ? t.fit.piece(setName(idx, p.setId), p.slot) : itemCaption(idx, p));
export function usePieceLabel(): (p: Piece) => string {
  return pieceLabel(useT(), useIndex());
}
