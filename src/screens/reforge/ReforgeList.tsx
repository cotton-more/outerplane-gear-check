// «Ещё» → «Reforge · N» (HISTORY.md 0290, owner 2026-11-30): worn Epic pieces with 3 substats, strongest piece for its
// wearer first (the order only — no T, no points on the row: before a Reforge they don't matter, owner). A row: the piece
// and «Сделал Reforge»; its three substats coloured by the wearer's chain and, after them, a dashed «4th» — the lucky 4ths
// as one group, green the ones good for the wearer (the same colour rule as the chips); the wearer (portrait, class icon in
// the element's colour, name); then, per stat, who else the piece would suit with it (class icon + name, two names, the
// rest «+N», who gains most first). Filter: weapon / accessory / armor (all four armor slots; none pressed — all)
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
import type { Lucky, Row } from '@/features/reforge/reforge';

type Kind = '' | 'weapon' | 'accessory' | 'armor';
const kindOf = (slot: SlotId): Kind => (isArmor(slot) ? 'armor' : slot as Kind);
const KIND_ICON: Record<Exclude<Kind, ''>, SlotId> = { weapon: 'weapon', accessory: 'accessory', armor: 'armor' };

// the lucky 4ths as one dashed chip: the wearer's first, in green
export function LuckyChip({ lucky }: { lucky: Lucky }) {
  const t = useT();
  const mine = new Set(lucky.mine);
  const all = [...lucky.mine, ...lucky.others.map((o) => o.stat).filter((k) => !mine.has(k))];
  if (!all.length) return null;
  return (
    <span className="tok rf-ghost" title={t.reforge.ghostTitle}>
      +{all.map((k, i) => <span key={k} className={mine.has(k) ? 'ok' : undefined}>{i > 0 && ' · '}{subLabel(k)}</span>)}
    </span>
  );
}

// «+CHC → ◆Roxie · ◆Ame +3» — per stat, who else the piece would suit with it
export function OthersLines({ ctx, lucky }: { ctx: Ctx; lucky: Lucky }) {
  const t = useT();
  return (
    <>
      {lucky.others.map((o) => (
        <p key={o.stat} className="rf-for">
          <span className="tok rf-ghost">+{subLabel(o.stat)}</span>
          <span className="rf-who">
            {o.heroes.slice(0, 2).map((id, i) => <span key={id}>{i > 0 && ' · '}<HeroTag c={ctx.idx.CHAR[id]} /></span>)}
            {o.heroes.length > 2 && <span className="muted"> {t.reforge.plus(o.heroes.length - 2)}</span>}
          </span>
        </p>
      ))}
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
      <ul className="rf-list">
        {shown.map((r) => {
          const c = ctx.idx.CHAR[r.hero];
          const P = view.hero(r.hero)?.P ?? null;
          return (
            <li key={r.piece.id} className="rf-row">
              <div className="rf-top">
                <SlotIcon slot={r.piece.slot} />
                <span className="bgear-n rf-n"><PieceName ctx={ctx} p={r.piece} /></span>
                <button type="button" className="btn small rf-do" aria-label={t.reforge.doneAria(c.name, `${t.ui.slotNom[r.piece.slot]} ${pieceText(ctx, r.piece)}`)}
                  onClick={() => onDone(r.hero, r.piece.id)}>{t.reforge.done}</button>
              </div>
              <div className="rf-subs">
                {tokensOf(ctx, c, P, r.piece).map((x) => <SubToken key={x.key} stat={x.key} lit={x.lit} credit={x.credit} />)}
                <LuckyChip lucky={r.lucky} />
              </div>
              <p className="rf-hero"><HeroFace c={c} /><HeroTag c={c} /></p>
              <OthersLines ctx={ctx} lucky={r.lucky} />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
