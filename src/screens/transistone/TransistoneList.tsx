// «Ещё» → «Transistone · N» (HISTORY.md 0295, owner 2026-12-01): worn Legendaries with four substats that aren't ideal for their
// wearer yet. A row: the piece and «Сделал Transistone»; its substats coloured by the wearer's chain; the wearer; the tag —
// what to roll (Total, Individual · the stat, 🔒 the stat when an Individual locked the rest) and one line why. For Total, when
// the piece as it is would suit another roster hero: who (class icon + name) — a hint, the app records no move
import { useState } from 'react';
import { isArmor, subLabel } from '@/game/data';
import type { SlotId } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import { SlotIcon } from '@/game/icons/Img';
import { HeroFace } from '@/game/hero/HeroFace';
import { HeroTag } from '@/game/hero/HeroTag';
import { SubToken } from '@/game/item/SubToken';
import { useT } from '@/i18n';
import { tour } from '@/tour/anchors';
import { FilterChips } from '@/shared/ui/FilterChips';
import type { PoolView } from '@/features/gear/pool';
import { PieceName, pieceText } from '@/features/gear/ui/pieceText';
import { tokensOf } from '@/features/worn/wearing';
import type { Row } from '@/features/transistone/transistone';

type Kind = '' | 'weapon' | 'accessory' | 'armor';
const kindOf = (slot: SlotId): Kind => (isArmor(slot) ? 'armor' : slot as Kind);
const KIND_ICON: Record<Exclude<Kind, ''>, SlotId> = { weapon: 'weapon', accessory: 'accessory', armor: 'armor' };

// the stats to look for: four at most, the rest «+N»
export const lookText = (ks: readonly string[]) => ks.slice(0, 4).map(subLabel).join(' · ') + (ks.length > 4 ? ` +${ks.length - 4}` : '');

// «Not for Rin, but ◆Roxie · ◆Ame +3 could use it…»
export function OthersLine({ ctx, hero, ids }: { ctx: Ctx; hero: string; ids: readonly string[] }) {
  const t = useT();
  if (!ids.length) return null;
  return (
    <p className="rf-for tr-others">
      <span className="rf-who">
        {t.transistone.notFor(ctx.idx.CHAR[hero].name)}
        {ids.slice(0, 2).map((id, i) => <span key={id}>{i > 0 && ' · '}<HeroTag c={ctx.idx.CHAR[id]} /></span>)}
        {ids.length > 2 && <span className="muted"> {t.transistone.plus(ids.length - 2)}</span>}
        {t.transistone.wearThere}
      </span>
    </p>
  );
}

export function TransistoneList({ ctx, view, rows, onDone }: {
  ctx: Ctx; view: PoolView; rows: readonly Row[]; onDone: (hero: string, id: string) => void;
}) {
  const t = useT();
  const [kind, setKind] = useState<Kind>('');
  const shown = kind ? rows.filter((r) => kindOf(r.piece.slot) === kind) : rows;
  const kinds = { weapon: t.transistone.kinds.weapon, accessory: t.transistone.kinds.accessory, armor: t.transistone.kinds.armor };
  return (
    <div className="parked reforge transistone" {...tour('transistone')}>
      <p className="muted small">{t.transistone.top}</p>
      <FilterChips options={kinds} value={kind} onChange={(v) => setKind(v as Kind)} icon={(k) => <SlotIcon slot={KIND_ICON[k as Exclude<Kind, ''>]} />} />
      {!shown.length && <p className="muted small">{t.transistone.none}</p>}
      <ul className="rf-list">
        {shown.map((r) => {
          const c = ctx.idx.CHAR[r.hero];
          const P = view.hero(r.hero)?.P ?? null;
          const open = r.piece.open;
          const ind = r.advice.kind === 'individual' ? r.advice.stat : null;
          const tag = ind !== null ? (open !== undefined ? t.transistone.tagLocked(subLabel(ind)) : t.transistone.tagIndividual(subLabel(ind))) : t.transistone.tagTotal;
          return (
            <li key={r.piece.id} className="rf-row">
              <div className="rf-top">
                <SlotIcon slot={r.piece.slot} />
                <span className="bgear-n rf-n"><PieceName ctx={ctx} p={r.piece} /></span>
                <button type="button" className="btn small rf-do" aria-label={t.transistone.doneAria(c.name, `${t.ui.slotNom[r.piece.slot]} ${pieceText(ctx, r.piece)}`)}
                  onClick={() => onDone(r.hero, r.piece.id)}>{t.transistone.done}</button>
              </div>
              <div className="rf-subs">
                {tokensOf(ctx, c, P, r.piece).map((x) => <SubToken key={x.key} stat={x.key} lit={x.lit} credit={x.credit} />)}
              </div>
              <p className="rf-hero"><HeroFace c={c} /><HeroTag c={c} /><span className={`tr-tag ${ind !== null ? 'ind' : 'tot'}`}>{tag}</span></p>
              <p className="muted small">{ind !== null ? (r.protect ? t.transistone.hintProtect(subLabel(ind)) : t.transistone.hintIndividual(subLabel(ind))) : t.transistone.hintTotal}</p>
              {r.look.length > 0 && <p className="small tr-look">{t.transistone.look(lookText(r.look))}</p>}
              {open !== undefined && <p className="muted small">{t.transistone.locked(subLabel(open))}</p>}
              <OthersLine ctx={ctx} hero={r.hero} ids={r.others} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
