// Карточка героя (stat-sets макет 6.0): шапка, «К обмену ▸» и закрепление набора («Закрепить набор» или «Закреплено: … ▾»),
// вкладки «Надето · Пул · Билды». «Надето» — что на герое в игре, «Переодеть» (лучшая раскладка из своих вещей лучше
// надетой на 1+ очко) и «Что искать»; «Пул» — все вещи и зачем каждая; «Билды» — справка outerpedia, только просмотр.
// На узком экране — полноэкранная шторка поверх списка.
import { useEffect, useState } from 'react';
import type { Char, SlotId } from '@/game/data/types';
import { useT } from '@/i18n';
import type { Ctx } from '@/game/context';
import { comboText } from '@/game/build/builds';
import type { RosterApi } from '@/features/roster/useRoster';
import type { GearApi } from '@/features/gear/store/useGear';
import { critNeed, hasEe, levelOf, setCrit, setEe, setEff, setLevel, setPin, setStars, starOf, transistoneIn, undoPin, updateIn, type GearStore, type Piece, type PieceEdit, type Rolled } from '@/features/gear/model/gear';
import type { Subs } from '@/game/item/subs';
import type { EffCal } from '@/game/stat/eff';
import { undoWear, undoWearAll, wearAll, wearFromPool, type PoolView } from '@/features/gear/pool';
import { pinChoices, undoWearMany, wearMany, wornView } from '@/features/worn/wearing';
import { reasonOf } from '@/features/gear/pool/info';
import { PieceSheet } from './PieceSheet';
import { PoolList, reasonText } from '@/features/gear/ui/PoolList';
import { Redress, redressLabel } from '@/features/worn/Redress';
import { PinSheet } from '@/features/worn/PinSheet';
import { CritSheet } from '@/features/worn/CritSheet';
import { EffSheet } from '@/features/worn/EffSheet';
import { lv120Of } from '@/game/hero/level';
import { MiniStars, StarSheet } from '@/game/hero/Stars';
import { heroStar, minStar } from '@/game/hero/star';
import { WornGear } from '@/features/worn/WornGear';
import { ShareButton } from '@/features/worn/ShareButton';
import { shareCodeOf } from '@/features/worn/share';
import { Icon } from '@/game/icons/Img';
import { tour } from '@/tour/anchors';
import { setName } from '@/game/set/setName';
import { BuildView } from './BuildView';
import { CharHead } from './CharHead';
import { LevelRow } from '@/screens/focus/LevelRow';
import type { FocusUi } from '@/screens/focus/useFocus';

// active — вкладка «Персонажи» на экране: карточка вещи (шторка в <body>) закрывается, когда её нет;
// view — пул (features/gear/pool); onTryOn — режим «для героя» (features/tryon): «Ввести» у пустого слота — только слот
// (slotOnly), «Примерить замену» — слот и сет этой вещи, «Надеть» заменит её (replacing); onOpenChar — карточка другого
// персонажа (его Core Fusion); onGearToast — сообщение с «Вернуть» («Убрать у Caren», «Надеть», закрепление).
// onPieceEdit — правка в карточке вещи (герой, прежний id, id после правки): висящее «Вернуть» прежнего действия (одно
// на все, В3) App снимает — откаты возвращают запись по id, а её поправили или скопировали (gear updateIn); копия — и
// the hero mode's replace moves to it. onRateFor — «Оценить вещь для Caren» (the «for hero» mode without a preset).
// canWear — wear actions («Да, всё надето», «Надеть», «Переодеть»): separate from onTryOn, which a batch turns off
interface Props {
  charId: string | null; ctx: Ctx; view: PoolView; rosterApi: RosterApi; gear: GearApi; active: boolean; sheetOpen: boolean; onClose: () => void;
  canWear?: boolean;
  onTryOn?: (c: Char, slot?: SlotId, from?: Piece, replacing?: boolean, slotOnly?: boolean) => void;
  onPieceOpen?: (open: boolean) => void;
  onOpenChar?: (id: string) => void;
  onGearToast?: (text: string, note: string, undo: (st: GearStore) => GearStore) => void;
  onPieceEdit?: (charId: string, was: string, now: string) => void;
  onRateFor?: (c: Char) => void;
  onTrade?: (c: Char) => void; // «К обмену ▸» — шторка обмена сразу с планом героя
  onGive?: (from: string, to: string, id: string) => void; // «Отдать» after «Сделал Reforge» in the piece card (HISTORY.md 0290)
  focus?: FocusUi; // the hero's focus level and her advice line (HISTORY.md 0150 stage E); none — hidden
  canShare?: boolean; // «Поделиться» во «Надето» (DEVELOPMENT.md "features/worn"): не в обучении и не при экипировке новой версии
}

type Tab = 'worn' | 'pool' | 'builds';

// Родитель задаёт key={charId}: смена персонажа сбрасывает вкладку и прокрутку.
export function CharDetail({ charId, ctx, view, rosterApi, gear, active, sheetOpen, onClose, canWear, onTryOn, onPieceOpen, onOpenChar, onGearToast, onPieceEdit, onRateFor, onTrade, onGive, focus, canShare = false }: Props) {
  const { CHAR } = ctx.idx;
  const t = useT();
  const c = charId ? CHAR[charId] : undefined;
  // открыта «Надето»; у героя не из ростера и без вещей — «Билды» (смотрит справку)
  const [tab, setTab] = useState<Tab>(() => (c && !rosterApi.roster.has(c.id) && !view.of(c.id)?.pieces.length ? 'builds' : 'worn'));
  const [bi, setBi] = useState(0); // билд на вкладке «Билды»
  const [sheet, setSheet] = useState<'redress' | 'pin' | 'crit' | 'eff' | 'stars' | null>(null);
  const [pieceId, setPieceId] = useState<string | null>(null);
  // ушли с вкладки («← Оценка», #slug, «назад») — карточка вещи закрывается, а не висит поверх «Оценки»
  useEffect(() => { if (!active) { setPieceId(null); setSheet(null); } }, [active]);
  const hp = c ? view.hero(c.id) : null;
  const cp = c ? view.of(c.id) : null;
  const pieces = cp?.pieces ?? [];
  // «Пул» without the worn pieces: the «Надето» tab shows them (owner 2026-10-14)
  const spare = cp ? pieces.filter((p) => !cp.worn.has(p.id)) : [];
  const piece = pieceId ? gear.store.pieces[pieceId] : undefined;
  const shownPiece = active && !!piece && pieces.some((p) => p.id === pieceId);
  useEffect(() => { onPieceOpen?.(shownPiece); }, [shownPiece]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => onPieceOpen?.(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    document.body.classList.toggle('sheet-open', sheetOpen);
    return () => document.body.classList.remove('sheet-open');
  }, [sheetOpen]);

  if (!c) {
    return (
      <aside className="panel char-detail" id="char-detail" aria-label={t.ui.charBuilds}>
        <div className="cd-empty">{t.ui.pickChar}</div>
      </aside>
    );
  }
  const own = rosterApi.roster.has(c.id);
  const stars = heroStar(c, starOf(gear.store, c.id)); // not set — the hero's minimum (game/hero/star)
  // есть Core Fusion этого героя (features/gear/model/fusion): он неактивен — в ростере и с вещами Core Fusion; звезда — «Вернуться к X?»
  const fusedBy = ctx.off.has(c.id) ? CHAR[ctx.off.get(c.id)!] : null;
  const hasBuilds = c.builds.length > 0;
  const wv = hasBuilds ? wornView(ctx, c, gear.store, hp) : null;
  const pin = hp?.P.pin ?? null;
  const live = !!canWear && !!onGearToast && !gear.newer;
  const b = c.builds[Math.min(bi, c.builds.length - 1)];
  const shownTab: Tab = tab;

  // правка в карточке вещи — только у этого героя: общая запись делится, и шторка идёт за новым id (иначе закрылась бы
  // на первом нажатии); ничего не поменялось — ни записи, ни снятого «Вернуть»
  const editPiece = (patch: PieceEdit) => {
    if (!pieceId) return;
    const r = updateIn(ctx.idx, gear.store, c.id, pieceId, patch);
    if (r.st === gear.store) return;
    gear.set(r.st);
    setPieceId(r.id);
    onPieceEdit?.(c.id, pieceId, r.id);
  };
  // «Сделал Transistone» in the piece card (HISTORY.md 0295): the accepted result is saved at once; the sheet follows a copy's id
  const rollPiece = (next: Subs, how: Rolled) => {
    if (!pieceId) return;
    const r = transistoneIn(ctx.idx, gear.store, c.id, pieceId, next, how);
    if (r.st === gear.store) return;
    gear.set(r.st);
    setPieceId(r.id);
    onPieceEdit?.(c.id, pieceId, r.id);
  };
  // «Надеть» из «Переодеть» и из карточки вещи: вещь пула героя — надетая; сообщение с «Вернуть» (App onGearToast); прежняя
  // надетая, которую больше ничто не держит, уходит — «Лишнее убрано»
  const wear = (id: string) => {
    const r = wearFromPool(ctx, gear.store, c.id, id);
    if (!r) return;
    gear.set(r.st);
    onGearToast?.(t.ui.wornToast(c.name, t.ui.slotNames[r.slot]), r.removed.length ? t.fit.pruned(c.name) : '', (x) => undoWear(x, c.id, r));
  };
  // «Да, всё надето»: весь пул героя надет (в нём не больше одной вещи на слот)
  const wearEverything = () => {
    const r = wearAll(gear.store, c.id);
    if (!r) return;
    gear.set(r.st);
    onGearToast?.(t.ui.wornAllToast(c.name, Object.keys(r.worn).length), '', (x) => undoWearAll(x, c.id, r));
  };
  // «Надеть все N» в «Переодеть»: вещи по очереди, одно сообщение; «Вернуть» — все
  const wearList = (ids: string[]) => {
    const r = wearMany(ctx, gear.store, c.id, ids);
    setSheet(null);
    if (!r) return;
    gear.set(r.st);
    onGearToast?.(t.ui.wornAllToast(c.name, r.results.length), r.results.some((x) => x.removed.length) ? t.fit.pruned(c.name) : '', (x) => undoWearMany(x, c.id, r));
  };
  // закрепить набор или снять («По статам»): сообщение с «Вернуть»
  const doPin = (key: string | null) => {
    const r = setPin(gear.store, c.id, key);
    setSheet(null);
    if (r.st === gear.store) return;
    gear.set(r.st);
    const now = key ? pinChoices(hp!).find((f) => f.pin.key === key)?.pin : null;
    onGearToast?.(now ? t.card.pinned(comboText(ctx.idx, now.combo)) : t.card.pinNone, '', (x) => undoPin(x, c.id, r));
  };
  // «Крит для X»: the hero's N; the line on «Надето» shows the change, no message
  const saveCrit = (n: number) => {
    setSheet(null);
    const next = setCrit(gear.store, c.id, n);
    if (next !== gear.store) gear.set(next);
  };
  // the typed stat-screen EFF (HISTORY.md 0200-boss Q3): saved on «Готово», no message (like N); null — «Сбросить»
  const saveEff = (cal: EffCal | null) => {
    setSheet(null);
    const next = setEff(gear.store, c.id, cal);
    if (next !== gear.store) gear.set(next);
  };
  // the hero's stars (transcend): saved at once, the sheet closes; the «Крит» line shows the change, no message (like N)
  const saveStars = (k: number) => {
    setSheet(null);
    const next = setStars(gear.store, c.id, k);
    if (next !== gear.store) gear.set(next);
  };
  // the hero's level (HISTORY.md 0205): 100 / 120 marks the hero, «по умолчанию» forgets the mark; the sheet stays open (the row
  // shows what is set), no message
  const lv120 = lv120Of(ctx, c), marked = levelOf(gear.store, c.id) !== null;
  const saveLevel = (v: 100 | 120 | null) => {
    const next = setLevel(gear.store, c.id, v);
    if (next !== gear.store) gear.set(next);
  };
  // the EE mark (HISTORY.md 0330): the hero has their Exclusive Equipment; saved at once, the sheet stays open, no message
  const ee = hasEe(gear.store, c.id);
  const saveEe = (v: boolean) => {
    const next = setEe(gear.store, c.id, v);
    if (next !== gear.store) gear.set(next);
  };
  // «Поделиться»: надета хоть одна вещь (SPEC 3.1)
  const shareCode = canShare && wv && wv.count > 0 ? shareCodeOf(c, gear.store, pieces, pin?.key ?? null) : null;
  const enter = onTryOn ? (slot: SlotId) => onTryOn(c, slot, undefined, false, true) : undefined;
  const rateFor = onRateFor && !gear.newer && hasBuilds ? () => onRateFor(c) : undefined;
  const why = (p: Piece) => {
    // parked (MODEL.md §5): outside the pool's reasons — what it is and that nothing feeds on it
    if (gear.store.park?.includes(p.id)) return t.fit.parkedNote(c.name);
    if (!hp) return '';
    const r = reasonOf(hp.info, p);
    return r ? reasonText(t, ctx.idx, r) : t.fit.unneeded;
  };
  const pinName = pin ? comboText(ctx.idx, pin.combo) : '';
  const canPin = own && hasBuilds && !gear.newer && !!hp;
  const redress = shownTab === 'worn' ? wv?.redress ?? null : null;
  return (
    <aside className="panel char-detail open" id="char-detail" aria-label={t.ui.charBuilds}>
      <div className="cd-top"><button type="button" className="btn" onClick={onClose}>{t.ui.toList}</button></div>
      {/* owner 2026-10-12 (0197): one element at the name — not in the roster: grey ☆, a tap adds the hero at their minimum ★;
          in the roster: the hero's stars, a tap opens the sheet (pick ★, or «Убрать из ростера» — the only way out) */}
      <CharHead c={c} ctx={ctx} star={own
        ? <button type="button" className="cd-stars hit" aria-label={t.card.starsAria(c.name, stars, lv120, ee)} onClick={() => setSheet('stars')} {...tour('hstars')}><MiniStars n={stars} />{lv120 && <span className="cd-lv" aria-hidden="true">{t.card.lv120Mark}</span>}{ee && <span className="cd-ee" aria-hidden="true" title={t.ui.eeGroup}><Icon name="diamond" /></span>}</button>
        : <button type="button" className="cd-star" aria-pressed={false} aria-label={t.ui.rosterToggle(c.name, false)} onClick={() => rosterApi.toggle(c.id)}>☆</button>} />
      {own && !fusedBy && focus && <LevelRow c={c} ctx={ctx} f={focus} star={starOf(gear.store, c.id)} />}
      {fusedBy && (
        <div className="own-row">
          <button type="button" className="linkbtn small" onClick={() => onOpenChar?.(fusedBy.id)}>{t.ui.fusionOffCard(c.name, fusedBy.name)}</button>
        </div>
      )}
      {/* «К обмену ▸» (R10.1) и закрепление (MODEL.md §6): закреплено — плашка на месте кнопки, первой */}
      {hasBuilds && !gear.newer && (onTrade || canPin) && (
        <div className="cd-acts">
          {canPin && pin && (
            <button type="button" className="pinned" aria-label={t.card.pinnedAria(pinName)} onClick={() => setSheet('pin')} {...tour('pin')}>
              <Icon name="pin" /><span>{t.card.pinned(pinName)}</span>▾
            </button>
          )}
          {onTrade && <button type="button" className="btn small" onClick={() => onTrade(c)} {...tour('trade')}>{t.trade.open}</button>}
          {canPin && !pin && (
            <button type="button" className="btn small pinb" onClick={() => setSheet('pin')} {...tour('pin')}><Icon name="pin" />{t.card.pin}</button>
          )}
        </div>
      )}
      {hasBuilds ? (
        <>
          {wv && (
            <div className="btabs" role="tablist" aria-label={t.card.tabs} {...tour('btabs')}>
              <button type="button" role="tab" aria-selected={shownTab === 'worn'} onClick={() => setTab('worn')}>{t.card.tabWorn}<span className="bt-n">{wv.count}/6</span></button>
              <button type="button" role="tab" aria-selected={shownTab === 'pool'} onClick={() => setTab('pool')}>{t.card.tabPool}<span className="bt-n">{spare.length}</span></button>
              <button type="button" role="tab" aria-selected={shownTab === 'builds'} onClick={() => setTab('builds')}>{t.card.tabBuilds}</button>
            </div>
          )}
          {redress && (
            <button type="button" className="redress" onClick={() => setSheet('redress')}>
              <Icon name="hanger" /><span>{redressLabel(t, redress)}</span>▸
            </button>
          )}
          {shownTab === 'worn' && wv && (
            <WornGear c={c} wv={wv} ctx={ctx} gear={gear} onOpenPiece={setPieceId} onEnter={live ? enter : undefined} onWearAll={live ? wearEverything : undefined}
              onCrit={live ? () => setSheet('crit') : undefined} onEff={live ? () => setSheet('eff') : undefined} share={shareCode ? <ShareButton code={shareCode} /> : undefined} />
          )}
          {shownTab === 'pool' && <PoolList c={c} pieces={spare} hp={hp} ctx={ctx} gear={gear} onOpenPiece={setPieceId} onRemoved={onGearToast} onRateFor={rateFor} />}
          {shownTab === 'builds' && (
            <>
              {c.builds.length > 1 && (
                <div className="bsel" role="group" aria-label={t.ui.builds}>
                  {c.builds.map((x, i) => <button key={i} type="button" aria-pressed={x === b} onClick={() => setBi(i)}>{x.name}</button>)}
                </div>
              )}
              <BuildView c={c} b={b} ctx={ctx} />
            </>
          )}
          {shownPiece && piece && (
            <PieceSheet c={c} p={piece} ctx={ctx} gear={gear} view={view} roster={rosterApi.list()} onGive={onGive} why={why(piece)} worn={!!hp?.wornIds.has(piece.id)} onClose={() => setPieceId(null)} onRemoved={onGearToast} onEdit={editPiece} onRolled={live ? rollPiece : undefined}
              onTry={onTryOn ? () => { setPieceId(null); onTryOn(c, piece.slot, piece, true); } : undefined}
              onWear={live ? () => { setPieceId(null); wear(piece.id); } : undefined} />
          )}
          {sheet === 'redress' && wv?.redress && hp && (
            <Redress c={c} ctx={ctx} P={hp.P} plan={wv.redress} onClose={() => setSheet(null)} onWear={live ? wear : undefined} onWearAll={live ? wearList : undefined} />
          )}
          {sheet === 'crit' && <CritSheet c={c} now={critNeed(gear.store, c.id)} total={wv?.crit?.total ?? 0} own={wv?.crit?.own ?? 0} stars={wv?.crit?.stars ?? 0} onClose={() => setSheet(null)} onSave={saveCrit} />}
          {sheet === 'eff' && wv?.eff && <EffSheet c={c} eff={wv.eff} onClose={() => setSheet(null)} onSave={saveEff} />}
          {sheet === 'pin' && hp && <PinSheet c={c} ctx={ctx} choices={pinChoices(hp)} now={pin?.key ?? null} onClose={() => setSheet(null)} onPin={doPin} />}
        </>
      ) : (
        <div className="cd-empty">
          {t.ui.noBuilds}
          {c.gameSets && c.gameSets.length > 0 && <><br />{t.ui.gameSets(c.gameSets.map((id) => setName(ctx.idx, id)).join(', '))}</>}
        </div>
      )}
      {/* read-only card (tour, newer data): no ★ pick, only the way out of the roster */}
      {sheet === 'stars' && own && (
        <StarSheet c={c} star={stars} min={minStar(c)} onStar={live ? saveStars : undefined} level={{ lv120, marked, onLevel: live ? saveLevel : undefined }} ee={{ has: ee, onEe: live ? saveEe : undefined }} onClose={() => setSheet(null)}>
          <button type="button" className="btn" onClick={() => { setSheet(null); rosterApi.toggle(c.id); }}>{t.ui.rosterRemove}</button>
        </StarSheet>
      )}
    </aside>
  );
}
