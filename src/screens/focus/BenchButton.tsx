// «Разобрать скамейку · N» in the bench group's heading (HISTORY.md 0150 stage E): N — the bench heroes' pieces (worn and
// spare, parked ones stay; features/batch/bench benchPieces — cheap, the plan itself waits for the tap)
import { useMemo } from 'react';
import type { Ctx } from '@/game/context';
import { useT } from '@/i18n';
import type { GearStore } from '@/features/gear/model/gear';
import { benchPieces } from '@/features/batch/bench';
import { tour } from '@/tour/anchors';

export function BenchButton({ ctx, store, onOpen }: { ctx: Ctx; store: GearStore; onOpen: () => void }) {
  const t = useT();
  const n = useMemo(() => benchPieces(ctx, store).length, [ctx, store]);
  if (!n) return null;
  return <button type="button" className="btn" {...tour('bench')} onClick={onOpen}>{t.focus.benchBtn(n)}</button>;
}
