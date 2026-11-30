// A pool piece's substats as levels 1–6 (the narrow edit, Н1): a tap sets the level, a tap on the current one takes one
// off (not below 1); «+ 4-й сабстат» on an Epic with three — the parent opens the picker (onFourth) in place of its sheet,
// nested sheets would close on one Esc. A tap that would take the level sum over the grade's cap (game/item/subs levelCap)
// does nothing and says so («больше N не бывает», as the form's SubRows); the line goes with the next edit. The piece card
// (screens/chars/PieceSheet) and the Reforge sheet (screens/reforge, HISTORY.md 0290) — one editor
import { useState } from 'react';
import { subLabel } from '@/game/data';
import { useT } from '@/i18n';
import { MAX_SUBS, withinCap, type Subs } from '@/game/item/subs';
import { CapNote, LevelButtons, SubText } from '@/game/item/SubLevels';
import type { Piece, PieceEdit } from '@/features/gear/model/gear';

export const canFourth = (p: Piece): boolean => p.grade === 'rare' && Object.keys(p.lit).length === MAX_SUBS - 1;

export function PieceLevels({ p, onEdit, onFourth }: { p: Piece; onEdit: (patch: PieceEdit) => void; onFourth?: () => void }) {
  const t = useT();
  // на каких уровнях нажатие упёрлось в предел; новый объект на каждое — строка снова прокручивается в видимую часть
  const [capAt, setCapAt] = useState<{ lit: Subs } | null>(null);
  const capped = capAt?.lit === p.lit;
  const tap = (k: string, n: number) => {
    const to = n === p.lit[k] ? Math.max(1, n - 1) : n;
    if (to === p.lit[k]) return;
    const lit = { ...p.lit, [k]: to };
    if (!withinCap(p.grade, p.lit, lit)) { setCapAt({ lit: p.lit }); return; }
    onEdit({ lit: { [k]: to } });
  };
  return (
    <div className="subrows">
      {Object.keys(p.lit).map((k) => (
        <div key={k} className="subrow">
          <span className="subkey"><SubText stat={k} level={p.lit[k]} /></span>
          <LevelButtons level={p.lit[k]} label={subLabel(k)} onTap={(n) => tap(k, n)} />
        </div>
      ))}
      {onFourth && canFourth(p) && <button type="button" className="subadd" onClick={onFourth}>+ {t.ui.addFourth}</button>}
      <CapNote shown={capped} grade={p.grade} at={capAt} />
    </div>
  );
}
