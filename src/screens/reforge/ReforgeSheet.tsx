// «Сделал Reforge» (HISTORY.md 0290, owner 2026-11-30): the worn piece as it is now in the game — the levels of every
// substat and, on an Epic with three, the new 4th (features/gear/ui PieceLevels); every tap is saved at once (onEdit: the
// caller's gear updateIn — the piece did change). Before anything changes — the lucky 4ths, as in the list. Once the piece
// differs from how it was when the sheet opened — the answer: what the wearer gets from it now and before, and every hero
// it makes better (class icon + name), biggest gain first — instead of their piece or into an empty slot — with «Отдать» (onGive; App moves the
// record, «Надеть в игре», «Вернуть»). Three rows, «Ещё N» opens the rest. «Оставить на X» closes
import { useMemo, useState } from 'react';
import type { Ctx } from '@/game/context';
import { HeroTag } from '@/game/hero/HeroTag';
import { itemMains } from '@/game/item/mains';
import { useT } from '@/i18n';
import { Sheet } from '@/shared/ui/Sheet';
import { SubPicker } from '@/features/eval/form/SubPicker';
import { pieceInput, type Piece, type PieceEdit } from '@/features/gear/model/gear';
import type { PoolView } from '@/features/gear/pool';
import { PieceLevels } from '@/features/gear/ui/PieceLevels';
import { PieceName } from '@/features/gear/ui/pieceText';
import { answerOf, luckyOf } from '@/features/reforge/reforge';
import { LuckyChip, OthersLines } from './ReforgeList';

const FIRST = 3; // give rows before «Ещё N»

const sameLit = (a: Piece, z: Piece) => {
  const ka = Object.keys(a.lit), kz = Object.keys(z.lit);
  return ka.length === kz.length && ka.every((k) => a.lit[k] === z.lit[k]);
};

export function ReforgeSheet({ ctx, view, roster, hero, p, onEdit, onClose, onGive }: {
  ctx: Ctx; view: PoolView; roster: readonly string[]; hero: string; p: Piece;
  onEdit: (patch: PieceEdit) => void; onClose: () => void; onGive?: (to: string) => void;
}) {
  const t = useT();
  const c = ctx.idx.CHAR[hero];
  const [was] = useState(p);
  const [fourth, setFourth] = useState(false);
  const [all, setAll] = useState(false);
  const changed = !sameLit(was, p);
  const lucky = useMemo(() => (changed ? null : luckyOf(ctx, view, roster, hero, p)), [changed, ctx, view, roster, hero, p]);
  const answer = useMemo(() => (changed ? answerOf(ctx, view, roster, hero, p, was) : null), [changed, ctx, view, roster, hero, p, was]);
  const title = t.reforge.sheetTitle(t.ui.slotNames[p.slot], c?.name ?? hero);
  if (fourth) {
    return (
      <Sheet title={t.ui.fourthSheet} onClose={() => setFourth(false)}>
        <SubPicker ctx={ctx} subs={p.lit} blocked={itemMains(ctx.idx, pieceInput(p)).blocked} soft editing={null}
          onPick={(k) => { onEdit({ add: k }); setFourth(false); }} />
      </Sheet>
    );
  }
  const give = answer?.give ?? [];
  const shown = all ? give : give.slice(0, FIRST);
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="piece reforge-sheet">
        <p className="muted small">{t.reforge.sheetTop}</p>
        <p className="piece-n"><PieceName ctx={ctx} p={p} /></p>
        <PieceLevels p={p} onEdit={onEdit} onFourth={() => setFourth(true)} />
        {lucky && (lucky.mine.length > 0 || lucky.others.length > 0) && (
          <div className="rf-lucky">
            <p className="rf-for"><span className="muted">{t.reforge.fourth}</span><LuckyChip lucky={lucky} /></p>
            <OthersLines ctx={ctx} lucky={lucky} />
          </div>
        )}
        {answer && (
          <div className="rf-answer" role="status">
            <p className="rf-now"><b>{c?.name ?? hero}</b>: {t.reforge.now(answer.now, answer.was)}</p>
            {give.length ? (
              <>
                <p className="rf-h">{t.reforge.giveHead}</p>
                <ul className="rf-give">
                  {shown.map((g) => {
                    const b = ctx.idx.CHAR[g.hero];
                    return (
                      <li key={g.hero}>
                        <span className="rf-gn"><HeroTag c={b} /><small className="muted">{g.before === null ? t.reforge.empty : t.reforge.instead(g.before)}</small></span>
                        <b className="rf-gain">{t.reforge.gain(g.gain)}</b>
                        {onGive && <button type="button" className="btn small" aria-label={t.reforge.giveAria(b.name)} onClick={() => onGive(g.hero)}>{t.reforge.give}</button>}
                      </li>
                    );
                  })}
                </ul>
                {give.length > FIRST && !all && <button type="button" className="btn small rf-more" onClick={() => setAll(true)}>{t.reforge.more(give.length - FIRST)}</button>}
              </>
            ) : <p className="muted small">{t.reforge.nobody}</p>}
          </div>
        )}
        <div className="piece-act">
          <button type="button" className="btn primary" onClick={onClose}>{changed ? t.reforge.keep(c?.name ?? hero) : t.ui.pieceDone}</button>
        </div>
      </div>
    </Sheet>
  );
}
