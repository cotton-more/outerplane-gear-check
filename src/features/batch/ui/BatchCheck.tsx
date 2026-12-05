// «Проверь в игре: Luna, Ember ▾» above the plan (owner 2026-11-28, features/batch/check): closed — the names only;
// open — each hero with the slots the plan reads, as the «Надето» cards show them, or «Перчатки: пусто». Advice only: a
// tap on a hero opens the card, where the slot is fixed; the plan is computed again on the current store by itself.
// Closed on every visit, nothing is remembered (the walk's ticks are the only state of a batch)
import { useState } from 'react';
import type { Ctx } from '@/game/context';
import { useT } from '@/i18n';
import { Expand } from '@/shared/ui/Expand';
import { HeroName } from '@/game/hero/HeroName';
import { SlotIcon } from '@/game/icons/Img';
import type { GearStore } from '@/features/gear/model/gear';
import type { PoolView } from '@/features/gear/pool/view';
import { WornCard, WornPts } from '@/features/worn/WornCard';
import { wornView } from '@/features/worn/wearing';
import type { Touched } from '@/features/batch/check';
import { tour } from '@/tour/anchors';

export function BatchCheck({ ctx, store, view, touched, onHero, title, anchor = true }: {
  ctx: Ctx; store: GearStore; view: PoolView; touched: Touched[]; onHero?: (id: string) => void;
  title?: string; anchor?: boolean; // a second block on a screen takes its own title and no tour anchor (it stays unique)
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  if (!touched.length) return null;
  return (
    <div className="bcheck" {...(anchor ? tour('bcheck') : {})}>
      <Expand title={title ?? t.batch.check} note={touched.map((x) => x.c.name).join(', ')} open={open} onToggle={setOpen}>
        <p className="muted small">{t.batch.checkNote}</p>
        {touched.map(({ c, slots }) => {
          // the card's own view of the hero: the same tokens and points as «Надето» (a hero without builds — plain slots)
          const wv = c.builds.length ? wornView(ctx, c, store, view.hero(c.id)) : null;
          const go = onHero && (() => onHero(c.id));
          return (
            <section key={c.id} className="bcheck-h">
              {go ? <button type="button" className="linkbtn bcheck-n hit" onClick={go}><HeroName c={c} /></button> : <b className="bcheck-n"><HeroName c={c} /></b>}
              <ul className="bgear-list bcheck-s">
                {slots.map((slot) => {
                  const id = store.worn?.[c.id]?.[slot];
                  const p = id ? store.pieces[id] : undefined;
                  const s = wv?.slots.find((x) => x.slot === slot);
                  const pts = wv?.value?.ptsBySlot[slot];
                  return (
                    <li key={slot}>
                      {p ? <WornCard ctx={ctx} p={p} tokens={s?.tokens ?? []} shown onClick={go} pts={pts !== undefined ? <WornPts x={pts} /> : null} />
                        : <div className="bgear-empty"><SlotIcon slot={slot} /><span>{t.batch.checkEmpty(slot)}</span></div>}
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </Expand>
    </div>
  );
}
