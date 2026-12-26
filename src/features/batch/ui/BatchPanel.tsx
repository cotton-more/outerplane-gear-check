// What the batch shows outside the form: the list or the plan, with a heading. Phone — inside a sheet opened from the
// strip; wide screen — the right column instead of the verdict.
import { useMemo } from 'react';
import type { ItemInput } from '@/game/item/item';
import { sureJunk } from '@/features/batch/sure';
import type { Ctx } from '@/game/context';
import { useT } from '@/i18n';
import type { GearStore } from '@/features/gear/model/gear';
import type { PoolView } from '@/features/gear/pool/view';
import { touchedOf } from '@/features/batch/check';
import { BatchCheck } from './BatchCheck';
import type { BatchMode } from '@/features/batch/useBatchMode';
import { BatchList } from './BatchList';
import { BatchPlan } from './BatchPlan';
import { BatchWalk } from './BatchWalk';

// store, view — the player's gear now, for «Проверь в игре» above the plan; onHero opens a hero's card from it
export function BatchPanel({ ctx, m, store, view, onHero }: { ctx: Ctx; m: BatchMode; store: GearStore; view: PoolView; onHero?: (id: string) => void }) {
  const t = useT();
  const touched = useMemo(() => (m.view === 'plan' && m.plan ? touchedOf(m.plan) : []), [m.view, m.plan]);
  // the list's «Разобрать · точно» rows (sure.ts, as the form judged them): each entry once — a verdict per row on every
  // «В партию» would grow with the list; the pool or the hero's data changing starts the cache again
  const sure = useMemo(() => {
    const seen = new WeakMap<ItemInput, boolean>();
    return (x: ItemInput) => { let v = seen.get(x); if (v === undefined) seen.set(x, v = sureJunk(ctx, (id) => view.hero(id), x)); return v; };
  }, [ctx, view]);
  const back = <button type="button" className="linkbtn batch-back hit" onClick={() => m.show('list')}>{t.batch.back}</button>;
  if (m.view === 'walk' && m.plan && m.walk) return <>{back}<BatchWalk ctx={ctx} done={m.batch.done} plan={m.plan} walk={m.walk} note={t.batch.walkNote(m.what)} onTick={m.tick} onDone={m.done} /></>;
  if (m.view === 'plan' && m.plan) {
    return <>{back}<BatchCheck ctx={ctx} store={store} view={view} touched={touched} onHero={onHero} /><BatchPlan ctx={ctx} plan={m.plan} onSkip={m.skip} onGive={m.give} onTwin={m.twin} onWalk={() => m.show('walk')} /></>;
  }
  return <BatchList ctx={ctx} items={m.batch.items} editing={m.editing} fresh={m.fresh} wornOf={m.wornOf} sure={sure} onFix={m.fix} onRemove={m.remove} onPlan={() => m.show('plan')} />;
}

// heading of the panel and of the sheet
export const batchTitle = (t: ReturnType<typeof useT>, m: BatchMode): string => {
  // «Обход · 2 из 3» — steps ticked ✓ of all (owner 2026-10-08: «1 из 3» with nothing ticked read as a bug)
  if (m.view === 'walk' && m.walk) {
    const keys = new Set(m.walk.steps.map((x) => x.key));
    return t.batch.walkTitle(m.batch.done.filter((k) => keys.has(k)).length, m.walk.steps.length);
  }
  return m.view === 'plan' ? t.batch.title(m.what) : t.batch.listTitle(m.batch.items.length, m.what);
};
