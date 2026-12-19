// Шторка вещи из карточки героя: узкая правка (Н1) — сегменты 1–6, «T4», 4-й сабстат у Epic с тремя; «Надеть» (вещь пула
// не надета), «Примерить замену» (режим «для героя», слот и сет этой вещи на форме), «Убрать у X». Почему пул её держит —
// строкой под именем (why, как во вкладке «Пул»).
import { useState } from 'react';
import { isArmor } from '@/game/data';
import type { Char } from '@/game/data/types';
import { useT } from '@/i18n';
import type { Ctx } from '@/game/context';
import { pieceInput, type GearStore, type Piece, type PieceEdit, type Rolled } from '@/features/gear/model/gear';
import { MAX_SUBS, type Subs } from '@/game/item/subs';
import { itemMains } from '@/game/item/mains';
import { removeFrom, removeUndo } from '@/features/gear/pool';
import type { GearApi } from '@/features/gear/store/useGear';
import { PieceName } from '@/features/gear/ui/pieceText';
import { tour, tourItem } from '@/tour/anchors';
import { Sheet } from '@/shared/ui/Sheet';
import { SubPicker } from '@/features/eval/form/SubPicker';
import { BtChip } from '@/features/eval/form/BtChip';
import { ShareCode } from '@/features/eval/code/ItemCode';
import { PieceLevels } from '@/features/gear/ui/PieceLevels';
import type { PoolView } from '@/features/gear/pool';
import { ReforgeSheet } from '@/screens/reforge/ReforgeSheet';
import { TransistoneSheet } from '@/screens/transistone/TransistoneSheet';

// Карточка вещи — узкая правка (Н1): сегменты сабстатов 1–6 и «+ 4-й сабстат» у Epic с тремя (features/gear/ui
// PieceLevels, уровень 1, В-А2), «T4». Стат не меняется: Transistone — ввести вещь заново (pieceEditNote). Правку делает
// onEdit (CharDetail: gear updateIn — у этого героя, общая запись делится, шторка идёт за новым id). Окно выбора 4-го —
// внутри этой же шторки (вложенные закрывались бы одним Esc). «Убрать у Caren» — только из её вещей (пулы независимы, В9);
// onRemoved — сообщение с «Вернуть». Под сегментами — код вещи для чата и «Скопировать», как в вердикте (у вещи с 5–6
// сегментами кода нет). «Сделал Reforge» (HISTORY.md 0290) у надетой вещи — экран Reforge в этой же шторке: правка уровней
// и ответ «оставить или отдать» (screens/reforge ReforgeSheet); onGive — «Отдать» (App)
export function PieceSheet({ c, p, ctx, gear, view, roster, why, worn, onClose, onEdit, onRolled, onTry, onRemoved, onWear, onGive }: {
  c: Char; p: Piece; ctx: Ctx; gear: GearApi; view: PoolView; roster: readonly string[]; why: string; worn: boolean; onClose: () => void; onEdit: (patch: PieceEdit) => void; onRolled?: (next: Subs, how: Rolled) => void; onTry?: () => void; onWear?: () => void;
  onRemoved?: (text: string, note: string, undo: (st: GearStore) => GearStore) => void;
  onGive?: (from: string, to: string, id: string) => void;
}) {
  const t = useT();
  const [fourth, setFourth] = useState(false);
  const [reforge, setReforge] = useState(false);
  const [rolling, setRolling] = useState(false); // «Сделал Transistone» (HISTORY.md 0295): its sheet in this card's place
  const { blocked } = itemMains(ctx.idx, pieceInput(p));
  const remove = () => {
    const undo = removeUndo(gear.store, c.id, p);
    gear.set(removeFrom(gear.store, c.id, p.id));
    onRemoved?.(t.ui.removedFrom(c.name), '', undo);
    onClose();
  };
  // в заголовке — слот и персонаж; билды — строкой в теле
  const title = t.ui.pieceTitle(t.ui.slotNames[p.slot], c.name);
  if (reforge && worn) {
    return <ReforgeSheet ctx={ctx} view={view} roster={roster} hero={c.id} p={p} onEdit={onEdit} onClose={() => setReforge(false)}
      onGive={onGive ? (to) => onGive(c.id, to, p.id) : undefined} />;
  }
  if (rolling && onRolled) {
    return <TransistoneSheet ctx={ctx} view={view} roster={roster} hero={c.id} p={p} onRolled={onRolled} onClose={() => setRolling(false)} />;
  }
  if (fourth) {
    return (
      <Sheet title={t.ui.fourthSheet} onClose={() => setFourth(false)}>
        <SubPicker ctx={ctx} subs={p.lit} blocked={blocked} soft editing={null}
          onPick={(k) => { onEdit({ add: k }); setFourth(false); }} />
      </Sheet>
    );
  }
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="piece" {...tour('gpiece')}>
        <div className="piece-top">
          <p className="piece-n"><PieceName ctx={ctx} p={p} /></p>
          <BtChip anchor={false} armor={isArmor(p.slot)} value={p.bt} onPick={(bt) => onEdit({ bt })} />
        </div>
        <p className="muted small">{why}</p>
        <PieceLevels p={p} onEdit={onEdit} onFourth={() => setFourth(true)} />
        <ShareCode item={pieceInput(p)} anchor={false} />
        <p className="muted small">{t.ui.pieceEditNote()}</p>
        <div className="piece-act">
          <button type="button" className="btn primary" onClick={onClose}>{t.ui.pieceDone}</button>
          {worn && <button type="button" className="btn" onClick={() => setReforge(true)}>{t.reforge.done}</button>}
          {onRolled && Object.keys(p.lit).length === MAX_SUBS && <button type="button" className="btn" onClick={() => setRolling(true)}>{t.transistone.done}</button>}
          {onWear && !worn && <button type="button" className="btn" onClick={onWear}>{t.ui.wornWear}</button>}
          {onTry && <button type="button" className="btn" onClick={onTry} {...tourItem('try')}>{t.tryon.replace}</button>}
          <button type="button" className="btn" onClick={remove}>{t.ui.pieceRemove(c.name)}</button>
        </div>
        <p className="muted small">{t.ui.pieceRemoveNote(c.name)}</p>
      </div>
    </Sheet>
  );
}

