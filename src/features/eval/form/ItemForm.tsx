// The piece's form below the slot row — one for «Оценка» (screens/eval EvalPanel) and the trade's entry window
// (features/trade EntrySheet, HISTORY.md 0200-boss E2b Q4–Q5): grade + set or main (armor — and «T4») → for a Legendary weapon or
// accessory the item row with «T4» → the substat grid → the rows with segments; the set, item, main and substat pickers.
// zone — what stands in the grid's place (the verdict card on «Оценка»); none — the grid. lock / ask — a batch of one kind
// (features/batch). anchors — the tour's anchors: only the «Оценка» form has them (the entry window lies over the trade).
import { useEffect, useMemo, useState, type Dispatch, type ReactNode } from 'react';
import { EPIC_NAME, GRADE_NAME, GRADES, isArmor, subLabel } from '@/game/data';
import type { GearKind } from '@/game/data/types';
import { useT } from '@/i18n';
import type { Ctx } from '@/game/context';
import { MAX_SUBS, withinCap } from '@/game/item/subs';
import { itemMains as mainLines } from '@/game/item/mains';
import { tour, tourItem } from '@/tour/anchors';
import { Frame, GradeFrame, SetIcon } from '@/game/icons/Img';
import { Sheet, type Point } from '@/shared/ui/Sheet';
import { mainOptions, setSubDemand } from './lists';
import type { FormAction, FormState } from './formState';
import { BtChip } from './BtChip';
import { ItemPicker } from './ItemPicker';
import { ItemPill, MainChip, MainPill } from './MainPill';
import { SetPicker } from './SetPicker';
import { SubPicker } from './SubPicker';
import { LevelAsk } from './LevelAsk';
import { StatGrid } from './StatGrid';
import { SubRows, type CapAt } from './SubRows';

// sub: какой стат заменяем; level: какой стат добавляем — окно уровня у центра нажатой клетки (at); fourth — 4-й у Epic
type Open = null | 'set' | 'item' | 'fourth' | { sub: string } | { level: string; at: Point };

const none = {};

export function ItemForm({ s, dispatch, ctx, zone, hint = null, lock = null, ask = null, anchors = true }: {
  s: FormState; dispatch: Dispatch<FormAction>; ctx: Ctx; zone?: ReactNode; hint?: string | null;
  lock?: { grade?: string | null; set?: string | null; explain: () => void } | null; ask?: { grade: boolean } | null; anchors?: boolean;
}) {
  const { SET, ITEM } = ctx.idx;
  const t = useT();
  const [open, setOpen] = useState<Open>(null);
  const close = () => setOpen(null);
  const at = <T,>(x: T) => (anchors ? x : undefined);
  const mark = (x: object) => (anchors ? x : none);
  // новый сабстат (сетка, «+ 4-й») с суммой уровней выше предела не добавляется — строка segCap под строками, как у
  // нажатия сегмента (SubRows); снять стат можно всегда. Сетка: не влезает даже уровень 1 — окно уровня не открывается
  const [cap, setCap] = useState<CapAt | null>(null);
  const fits = (key: string) => withinCap(s.grade, s.subs, { ...s.subs, [key]: 1 });
  const tapGrid = (key: string, cell: HTMLElement) => {
    if (key in s.subs) { dispatch({ type: 'sub', key }); return; }
    if (Object.keys(s.subs).length >= MAX_SUBS) return;
    if (!fits(key)) { setCap({ subs: s.subs, grade: s.grade }); return; }
    const r = cell.getBoundingClientRect();
    setOpen({ level: key, at: { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
  };
  // 4-й у Epic — с уровнем 1: от первого Reforge он приходит с одним сегментом
  const addFourth = (key: string) => {
    if (!(key in s.subs) && !fits(key)) { setCap({ subs: s.subs, grade: s.grade }); return; }
    dispatch({ type: 'sub', key });
  };
  const armor = isArmor(s.slot);
  // строки main: у брони фиксированы сетом, у оружия — flat ATK и выбранный; сабстатов, которые они запрещают, в сетке нет
  const im = useMemo(() => mainLines(ctx.idx, { slot: s.slot, grade: s.grade, setId: s.setId, itemKey: s.itemKey, main: s.main, subs: s.subs }),
    [ctx.idx, s.slot, s.grade, s.setId, s.itemKey, s.main, s.subs]);
  const useful = useMemo(() => (armor && s.setId ? setSubDemand(ctx, s.setId, im) : null), [ctx, armor, s.setId, im]);
  const full = Object.keys(s.subs).length >= MAX_SUBS;
  const kind = s.slot as GearKind;
  const epic = s.grade === 'rare';
  const set = armor && s.setId ? SET[s.setId] : undefined;
  const item = !armor && !epic && s.itemKey ? ITEM[kind][s.itemKey] : undefined;
  const itemMains = (key: string) => { const it = ITEM[kind][key]; return it ? [...it.mains, ...it.extraMains] : []; };
  const weapon = s.slot === 'weapon';
  const opts = useMemo(() => (armor ? [] : mainOptions(ctx, kind, item, epic)), [ctx, armor, kind, item, epic]);
  // the main without a window (owner 2026-11-22, MainPill.tsx): a weapon — the gold pill next to the grade (all the slot's
  // mains, the item's own enabled), the grid is for substats from the start; an accessory — with no main the grid picks it
  // first (in the game it is at the top of the piece, owner 2026-10-09), then the chip; the chip reopens that mode (mainOpen)
  const pillAll = useMemo(() => (weapon ? mainOptions(ctx, kind, undefined, epic).map((o) => o.key) : []), [ctx, weapon, kind, epic]);
  const [mainOpen, setMainOpen] = useState(false);
  useEffect(() => setMainOpen(false), [s.slot, s.grade, s.itemKey]);
  const mainMode = !armor && !weapon && (!s.main || mainOpen) && opts.length > 0 ? opts : null;
  const pickMain = (main: string) => dispatch({ type: 'main', main });
  // in the reopened grid the chosen main just closes it (a tap doesn't clear it there); another one replaces it
  const gridMain = (main: string) => {
    if (mainOpen) { setMainOpen(false); if (main === s.main) return; }
    pickMain(main);
  };
  // сабстаты уже вводят, а сет, main или предмет не выбран — без него вердикта нет: выделяем, чего не хватает
  const started = Object.keys(s.subs).length > 0;
  const found = !!s.itemKey || s.unlisted;
  const need = !started ? null
    : armor ? (s.setId ? null : 'set')
      : weapon ? (!s.main ? 'main' : !epic && !found ? 'item' : null)
        : epic || s.unlisted ? (s.main ? null : 'main') : found ? null : 'item';
  const itemField = (
    <ItemPill value={item ? <><Frame item={item} /><span className="pick-t">{item.name}</span></> : s.unlisted ? t.ui.unlisted : null}
      placeholder={t.ui.findGear(kind)} onClick={() => setOpen('item')} at={at('item' as const)} need={need === 'item'} />
  );
  const mainField = weapon
    ? <MainPill all={pillAll} opts={opts} main={s.main} need={need === 'main'} at={at('pick' as const)} onPick={pickMain} />
    : <MainChip main={s.main} names={ctx.idx.D.statNames} open={mainOpen} need={need === 'main'} at={at('pick' as const)} onToggle={() => setMainOpen((x) => !x)} />;
  const btChip = <BtChip value={s.bt} armor={armor} anchor={anchors} onPick={(bt) => dispatch({ type: 'bt', bt })} />;

  return (
    <>
      <div className="formrow">
        <div className={ask?.grade ? 'gradesw need' : 'gradesw'} role="group" aria-label={t.ui.gradeGroup} {...mark(tour('grade'))}>
          {GRADES.map((g) => (
            <button key={g} type="button" className={lock?.grade && lock.grade !== g ? `grade ${g} off` : `grade ${g}`} aria-pressed={!ask?.grade && s.grade === g}
              aria-label={GRADE_NAME[g]} title={`${GRADE_NAME[g]} (${g === 'unique' ? 'Etheric' : 'Steel'})`} aria-disabled={(lock?.grade && lock.grade !== g) || undefined}
              onClick={() => (lock?.grade && lock.grade !== g ? lock.explain() : dispatch({ type: 'grade', grade: g }))} {...mark(tourItem(g))}>
              <GradeFrame grade={g} /><span className="gname">{g === 'unique' ? 'L' : 'E'}</span>
            </button>
          ))}
        </div>
        {armor
          ? <>
            <ItemPill className="setpill" value={set && <><SetIcon set={set} /><span className="pick-t">{set.short}<span className="pick-sfx"> Set</span></span></>}
              placeholder={<><span className="ph-long">{t.ui.pickSet}</span><span className="ph-short">{t.ui.pickSetShort}</span></>}
              onClick={() => (lock?.set && s.setId === lock.set ? lock.explain() : setOpen('set'))} locked={!!lock?.set && s.setId === lock.set} at={at('pick' as const)} need={need === 'set'} />
            {btChip}
          </>
          // a weapon or accessory (owner 2026-11-22): the grade and what the piece is — a Legendary's item, an Epic's game name
          // (nothing to pick) — then the main and T in a row of their own, the same for both grades, so the form doesn't jump
          : epic ? <ItemPill value={null} placeholder={EPIC_NAME[kind]} fixed /> : itemField}
      </div>
      {!armor && <div className="formrow">{mainField}{btChip}</div>}
      <div className="subzone" {...mark(tour('grid'))}>
        {zone ?? <StatGrid subs={s.subs} main={s.main} blocked={im.blocked} full={full} useful={useful} mains={mainMode} current={mainOpen ? s.main : null} onMain={mainMode ? gridMain : pickMain} onPick={tapGrid} />}
      </div>
      {(hint || mainMode) && <p className="grid-hint">{hint ?? (mainOpen && s.main ? t.ui.mainChange : t.ui.mainFirst)}</p>}
      <SubRows subs={s.subs} grade={s.grade} fourth={epic} cap={cap} onCap={setCap} dispatch={dispatch} onPick={(editing) => setOpen({ sub: editing })} onAddFourth={() => setOpen('fourth')} />

      {open === 'set' && (
        <Sheet title={t.ui.setSheet} onClose={close}>
          <SetPicker ctx={ctx} current={s.setId} only={lock?.set} onPick={(setId) => { dispatch({ type: 'set', setId }); close(); }} />
        </Sheet>
      )}
      {open === 'item' && (
        <Sheet title={t.ui.legendaryGear(kind)} onClose={close}>
          <ItemPicker ctx={ctx} kind={kind} current={s.itemKey}
            onPick={(key) => {
              const mains = itemMains(key);
              dispatch({ type: 'item', itemKey: key, mains });
              // an item with one main (Ether Blade — HP% only, Ether Amulet — PEN% only): nothing to choose, it is set
              if (mains.length === 1 && s.main !== mains[0]) pickMain(mains[0]);
              close();
            }}
            onUnlisted={() => { dispatch({ type: 'unlisted' }); close(); }} />
        </Sheet>
      )}
      {open === 'fourth' && (
        <Sheet title={t.ui.fourthSheet} onClose={close}>
          <SubPicker ctx={ctx} subs={s.subs} blocked={im.blocked} soft editing={null}
            onPick={(key) => { addFourth(key); close(); }} />
        </Sheet>
      )}
      {open !== null && typeof open === 'object' && 'level' in open && (
        <LevelAsk stat={open.level} at={open.at} grade={s.grade} subs={s.subs} onClose={close}
          onPick={(n) => { dispatch({ type: 'sub', key: open.level, n }); close(); }} />
      )}
      {open !== null && typeof open === 'object' && 'sub' in open && (
        <Sheet title={t.ui.replaceSub(subLabel(open.sub))} onClose={close}>
          <SubPicker ctx={ctx} subs={s.subs} blocked={im.blocked} soft editing={open.sub}
            onPick={(key) => { if (key !== open.sub) dispatch({ type: 'replaceSub', from: open.sub, to: key }); close(); }}
            onRemove={() => { dispatch({ type: 'sub', key: open.sub }); close(); }} />
        </Sheet>
      )}
    </>
  );
}
