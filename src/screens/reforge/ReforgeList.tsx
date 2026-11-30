// «Ещё» → «Reforge · N» (HISTORY.md 0290, owner 2026-11-30): worn Epic pieces with 3 substats, strongest piece for its
// wearer first (the card's own points — no forecast number). A row: the piece (its substats coloured by the wearer's
// chain), «Сделал Reforge» at its end, the wearer, then the lucky 4ths — for the wearer, and for other heroes (two names
// per stat, the rest «+N»; who gains most first). Filter: weapon / accessory / armor (none pressed — all)
import { useState } from 'react';
import { isArmor, subLabel } from '@/game/data';
import type { SlotId } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import { SlotIcon } from '@/game/icons/Img';
import { HeroFace } from '@/game/hero/HeroFace';
import { HeroName, heroName } from '@/game/hero/HeroName';
import { SubToken } from '@/game/item/SubToken';
import { useT } from '@/i18n';
import { tour } from '@/tour/anchors';
import { FilterChips } from '@/shared/ui/FilterChips';
import type { PoolView } from '@/features/gear/pool';
import { pieceText } from '@/features/gear/ui/pieceText';
import { tokensOf } from '@/features/worn/wearing';
import { WornPts } from '@/features/worn/WornCard';
import type { Lucky, Row } from '@/features/reforge/reforge';
import { PieceRow } from '@/features/trade/ui/PieceRow';

type Kind = '' | 'weapon' | 'accessory' | 'armor';
const kindOf = (slot: SlotId): Kind => (isArmor(slot) ? 'armor' : slot as Kind);
const KIND_ICON: Record<Exclude<Kind, ''>, SlotId> = { weapon: 'weapon', accessory: 'accessory', armor: 'armor' };

// «Повезёт: CHC · CHD» and «Другим: CHC → Maxwell, Noa +1 · SPD → Charlotte» — the list's row and the Reforge sheet before
// anything is entered
export function LuckyLines({ ctx, lucky }: { ctx: Ctx; lucky: Lucky }) {
  const t = useT();
  const names = (ids: readonly string[]) =>
    ids.slice(0, 2).map((id) => heroName(ctx.idx, id)).join(', ') + (ids.length > 2 ? ` ${t.reforge.plus(ids.length - 2)}` : '');
  return (
    <>
      {lucky.mine.length > 0 && <p className="rf-luck"><span className="muted">{t.reforge.mine}</span> <b>{lucky.mine.map(subLabel).join(' · ')}</b></p>}
      {lucky.others.length > 0 && (
        <p className="rf-luck">
          <span className="muted">{t.reforge.others}</span>{' '}
          {lucky.others.map((o, i) => <span key={o.stat} className="rf-o">{i > 0 && ' · '}<b>{subLabel(o.stat)}</b> → {names(o.heroes)}</span>)}
        </p>
      )}
    </>
  );
}

export function ReforgeList({ ctx, view, rows, onDone }: {
  ctx: Ctx; view: PoolView; rows: readonly Row[]; onDone: (hero: string, id: string) => void;
}) {
  const t = useT();
  const [kind, setKind] = useState<Kind>('');
  const shown = kind ? rows.filter((r) => kindOf(r.piece.slot) === kind) : rows;
  const kinds = { weapon: t.reforge.kinds.weapon, accessory: t.reforge.kinds.accessory, armor: t.reforge.kinds.armor };
  return (
    <div className="parked reforge" {...tour('reforge')}>
      <p className="muted small">{t.reforge.top}</p>
      <FilterChips options={kinds} value={kind} onChange={(v) => setKind(v as Kind)} icon={(k) => <SlotIcon slot={KIND_ICON[k as Exclude<Kind, ''>]} />} />
      {!shown.length && <p className="muted small">{t.reforge.none}</p>}
      <ul className="bgear-list rf-list">
        {shown.map((r) => {
          const c = ctx.idx.CHAR[r.hero];
          const P = view.hero(r.hero)?.P ?? null;
          const credit = new Map(tokensOf(ctx, c, P, r.piece).map((x) => [x.key, x.credit]));
          return (
            <li key={r.piece.id} className="rf-row">
              <PieceRow ctx={ctx} p={r.piece} meta={<WornPts x={r.pts} />}
                sub={(k, lit) => <SubToken key={k} stat={k} lit={lit} credit={credit.get(k) ?? 0} />}
                action={
                  <button type="button" className="btn small rf-do" aria-label={t.reforge.doneAria(c.name, `${t.ui.slotNom[r.piece.slot]} ${pieceText(ctx, r.piece)}`)}
                    onClick={() => onDone(r.hero, r.piece.id)}>{t.reforge.done}</button>
                } />
              <p className="parked-h rf-hero"><HeroFace c={c} /><HeroName c={c} /></p>
              <LuckyLines ctx={ctx} lucky={r.lucky} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
