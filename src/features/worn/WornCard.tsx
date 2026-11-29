// A worn piece on «Надето» as the game's piece card (owner 2026-10-25, HISTORY.md 0260): the name with T and points as badges,
// then the stats in a column, in the game's words — the main lines, then «LV 2  Attack  +8.0%» per substat — so the player
// reads it line by line against the game. A substat row's colour — whether it counts for the hero (green full, amber ½),
// as the chips elsewhere. A tap opens the piece sheet; on the shared card it is not a button
import type { ReactNode } from 'react';
import type { Ctx } from '@/game/context';
import type { GearKind, SlotId } from '@/game/data/types';
import { isArmor } from '@/game/data';
import { Frame, SlotIcon } from '@/game/icons/Img';
import type { Piece } from '@/features/gear/model/gear';
import { BtLabel, gameMains, PieceName } from '@/features/gear/ui/pieceText';
import { gameSub } from '@/game/item/subs';
import { tourItem } from '@/tour/anchors';
import { useT } from '@/i18n';
import { milli } from '@/game/build/points';
import type { WornToken } from './wearing';

// a card's points in colour (owner 2026-11-22): green — a good piece by points alone (6, the bar of MODEL §4), grey — the
// substats give the hero nothing, neutral otherwise. By the number as shown (one decimal): a 5.96 reads «6» and is green, a
// 0.04 reads «0» and is grey. A recommended weapon at 0 is still right — its passive isn't points. Only what the number
// measures: the armor bar's old rule and the passive rank don't colour it. «Надето» and the batch's «Проверь в игре»
const ptsTone = (x: number): string => { const m = milli(x); return m >= 5950 ? ' good' : m < 50 ? ' nil' : ''; };
export function WornPts({ x }: { x: number }) {
  const t = useT();
  return <b className={'wpts bgear-pts' + ptsTone(x)}>{t.fit.pts(x)}</b>;
}

export function WornCard({ ctx, p, tokens, pts, onClick, shown }: {
  ctx: Ctx; p: Piece; tokens: WornToken[]; pts: ReactNode; onClick?: () => void; shown: boolean;
}) {
  // a Legendary weapon or accessory — its own picture, as in game (owner 2026-10-25); an Epic or an unknown item — the slot's;
  // armor — the slot's too (owner 2026-11-28: helmet or armor at a glance — the name says only the set), then the set's
  // icon before its name (PieceName)
  const item = !isArmor(p.slot) && p.itemKey ? ctx.idx.ITEM[p.slot as GearKind]?.[p.itemKey] : undefined;
  const body = (
    <>
      <span className="wcard-h">
        {item ? <Frame item={item} /> : <SlotIcon slot={p.slot} />}
        <span className="bgear-n"><PieceName ctx={ctx} p={p} noMain /></span>
        <BtLabel p={p} />
        {pts}
      </span>
      <span className="wcard-st">
        {gameMains(ctx, p).map((m) => (
          <span key={m.key} className="wst main"><span className="wst-n">{m.name}</span>{m.value ? <span className="wst-v">{m.value}</span> : <span className="wst-v none">{m.pct ? '%' : ''}</span>}</span>
        ))}
        {tokens.map((k) => {
          const g = gameSub(ctx.idx, k.key, k.lit);
          return (
            <span key={k.key} className={`wst${k.credit >= 1 ? ' ok' : k.credit > 0 ? ' half' : ''}`}>
              <span className="wst-lv">LV {k.lit}</span><span className="wst-n">{g.name}</span><span className="wst-v">{g.value}</span>
            </span>
          );
        })}
      </span>
    </>
  );
  const slot: SlotId = p.slot;
  return onClick
    ? <button type="button" className="bgear-row wcard" onClick={onClick} {...(shown ? {} : tourItem(slot))}>{body}</button>
    : <div className="bgear-row wcard">{body}</div>;
}
