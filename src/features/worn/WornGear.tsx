// Вкладка «Надето» (stat-sets макет 6.0, решения 3–4): что на герое сейчас в игре — включённые бонусы надетых сетов, 6 слотов
// (цвет сабстата — засчитан ли он герою, PLAN Д1), пустой слот — «Ввести» (режим героя на этот слот, форма — только слот),
// ниже — «Что искать»: наборы из билдов, где у героя 1–3 из 4, и каких слотов не хватает. Пустая вкладка: «Да, всё
// надето» — когда в вещах героя не больше одной на слот. «Переодеть» — кнопкой над вкладкой (CharDetail). Данные —
// features/worn/wearing (wornView); запись — CharDetail (onWearAll), у него же тост с «Вернуть».
import { useState, type ReactNode } from 'react';
import { SLOTS } from '@/game/data';
import type { Char, SlotId } from '@/game/data/types';
import { useT } from '@/i18n';
import type { Ctx } from '@/game/context';
import { comboText } from '@/game/build/builds';
import { wearAll } from '@/features/gear/pool';
import type { Power } from '@/game/stat/power';
import type { WornCrit, WornEff, WornView } from './wearing';
import { EffNum } from './EffSheet';
import type { GearApi } from '@/features/gear/store/useGear';
import { Icon, SlotIcon, StatIcon } from '@/game/icons/Img';
import { CritBar, CritText, critZone } from './CritSheet';
import { tour } from '@/tour/anchors';
import { Pts, WornSets } from './WornSets';
import { BUDGET_ID, WornBudget } from './WornBudget';
import { namedGain } from '@/features/gear/model/vs';
import { setName } from '@/game/set/setName';
import { subLabel } from '@/game/data';
import { Rich } from '@/shared/ui/Rich';
import { WornCard, WornPts } from './WornCard';
import type { CSSProperties } from 'react';
import type { ChainSum } from './wearing';

// points to one decimal («37,7», «3,4») — fit.pts rounds itself
const pt = (t: ReturnType<typeof useT>, x: number) => t.fit.pts(x);

// The hero's chain with segment sums from the worn pieces (wearing chainSums): green — counts in full, yellow — at ½
// (flat), paler — fewer segments, but the colour stays recognisable; dashed — nothing worn gives the stat.
// --k — the place between the smallest and the biggest sum of the same colour (owner: a yellow 10 must not make a green
// 2 pale); one pill of a colour, or all equal — full
const kOf = (chain: ChainSum[]) => {
  const range = (full: boolean) => {
    const v = chain.filter((x) => x.seg && (x.credit >= 1) === full).map((x) => x.seg);
    return [Math.min(...v), Math.max(...v)];
  };
  const r = { ok: range(true), half: range(false) };
  return (x: ChainSum) => {
    const [lo, hi] = x.credit >= 1 ? r.ok : r.half;
    return hi > lo ? (x.seg - lo) / (hi - lo) : 1;
  };
};

function WornChain({ chain, anchor }: { chain: ChainSum[]; anchor: boolean }) {
  const t = useT();
  const k = kOf(chain);
  return (
    <span className="chain wchain" aria-label={t.ui.wornChain} {...(anchor ? tour('wchain') : {})}>
      {chain.map((x) => (
        <span key={x.key} className="wch">
          {x.sep && <i className="sep">{x.sep}</i>}
          {x.seg
            ? <span className={`pill ${x.credit >= 1 ? 'ok' : 'half'}`} style={{ '--k': k(x) } as CSSProperties}>{subLabel(x.key)} <b>{x.seg}</b></span>
            : <span className="pill miss">{subLabel(x.key)}</span>}
        </span>
      ))}
    </span>
  );
}

// «Крит: 98%» (MODEL.md §12 item 3, decisions 5 and 10): a quiet line — a small crit icon, the percent in bold (amber from N − 15,
// where crit starts to count less; red from N, where it counts nothing) and the sheet's bar in small; floored, so it never
// shows more than the app counts
function CritLine({ c, crit, onClick }: { c: Char; crit: WornCrit; onClick?: () => void }) {
  const cls = `wcrit${critZone(crit.total, crit.need)}`;
  const body = <><StatIcon stat="CHC" /><CritText total={crit.total} /><CritBar c={c} total={crit.total} need={crit.need} mini /></>;
  return onClick
    ? <button type="button" className={`${cls} hit`} onClick={onClick} {...tour('wcrit')}>{body}<span className="wcrit-ar" aria-hidden="true">▸</span></button>
    : <p className={cls} {...tour('wcrit')}>{body}</p>;
}

// «Эфф: ≈ 233» (HISTORY.md 0200-boss stage D): the same quiet line as crit — the EFF icon, the number in bold; no bar (no EFF target
// before stage E). A tap opens «Эфф для X» (EffSheet)
function EffLine({ eff, onClick }: { eff: WornEff; onClick?: () => void }) {
  const t = useT();
  const body = <><StatIcon stat="EFF" /><span className="crit-t">{t.card.effLine} <b><EffNum shown={eff.shown} /></b></span></>;
  return onClick
    ? <button type="button" className="wcrit weff hit" onClick={onClick} {...tour('weff')}>{body}<span className="wcrit-ar" aria-hidden="true">▸</span></button>
    : <p className="wcrit weff" {...tour('weff')}>{body}</p>;
}

// «Сила ≈ 36 000 · вещи на +10» (HISTORY.md 0330): the same quiet line, the crossed swords of the game's Combat Power; the app reads
// every worn piece at +10 and can't see the EE, talisman and gems, so it is an estimate — plain text, nothing to tap
function PowerLine({ power }: { power: Power }) {
  const t = useT();
  return <p className="wcrit wpow" {...tour('wpow')}><Icon name="swords" /><span className="crit-t">{t.card.powerLine} <b>≈ {power.cp.toLocaleString(t.card.powerLocale)}</b> <span className="muted">· {t.card.powerNote}</span></span></p>;
}

// onEnter — «Ввести» у пустого слота; onWearAll — «Да, всё надето». Нет их — обучение и новая версия страницы: слоты
// показываются, действий нет. share — «Поделиться» у заголовка (ShareButton). shown — карточка показа чужого героя
// (DEVELOPMENT.md "features/worn"): строки вещей не кнопки, якорей обучения нет, «Что искать» нет; pinned — его закреплённый набор.
// onCrit — «Крит: 45%» opens the hero's N (CritSheet); without it the line is plain text. Not on the shared card. onEff — the
// same for «Эфф: ≈ 233» (EffSheet)
export function WornGear({ c, wv, ctx, gear, onOpenPiece, onEnter, onWearAll, onCrit, onEff, share, shown = false, pinned }: {
  c: Char; wv: WornView; ctx: Ctx; gear: GearApi; onOpenPiece?: (id: string) => void;
  onEnter?: (slot: SlotId) => void; onWearAll?: () => void; onCrit?: () => void; onEff?: () => void; share?: ReactNode; shown?: boolean; pinned?: string | null;
}) {
  const t = useT();
  const { idx } = ctx;
  const [open, setOpen] = useState(false); // the budget under the heading: closed on every visit, nothing is remembered
  if (gear.newer) return <div className="bgear" {...(shown ? {} : tour('wtab'))}><p className="muted small">{t.ui.gearNewer}</p></div>;
  const empty = wv.count === 0;
  const all = empty && !!onWearAll && wearAll(gear.store, c.id) !== null;
  const shownPts = !empty && wv.value !== null;
  const text = <>{t.ui.wornTitle(wv.count)}{shownPts && <span className="wtotal"> · {t.ui.wornPts(pt(t, wv.value!.v))}</span>}</>;
  // the heading opens into where the points come from; a plain heading where there is nothing to open (empty tab, a hero without
  // builds) and on the shared view-only card
  const title = shownPts && !shown
    ? <h4><button type="button" className="worn-t hit" aria-expanded={open} aria-controls={BUDGET_ID} onClick={() => setOpen(!open)} {...tour('wbudget')}>{text}<span className="worn-ar" aria-hidden="true">{open ? '▴' : '▾'}</span></button></h4>
    : <h4>{text}</h4>;
  return (
    <>
      <div className="bgear worn" {...(shown ? {} : tour('wtab'))}>
        {pinned && <p className="worn-aim">{t.card.pinned(pinned)}</p>}
        {empty && !shown && <p className="worn-hint">{t.ui.wornEmpty(c.name)}</p>}
        {all && (
          <div className="bgear-none">
            <p>{t.ui.wornAllAsk(c.name, wv.pool)}</p>
            <button type="button" className="btn primary" onClick={onWearAll}>{t.ui.wornAllYes}</button>
          </div>
        )}
        <div className="worn-h" {...(shown ? {} : tour('bgear'))}>{title}{share}</div>
        {shownPts && !shown && open && <WornBudget idx={idx} wv={wv} />}
        {/* two or more chains: each one's name stands on its own line above its stats, so every chain starts at one left edge */}
        {shownPts && wv.chain.length > 0 && (wv.alt.length
          ? <div className="wchain-alt"><span className="wchain-b">{wv.build}</span><WornChain chain={wv.chain} anchor={!shown} /></div>
          : <WornChain chain={wv.chain} anchor={!shown} />)}
        {shownPts && wv.alt.map((a) => (
          <div key={a.build} className="wchain-alt"><span className="wchain-b">{a.build}</span><WornChain chain={a.chain} anchor={false} /></div>
        ))}
        {wv.crit && !shown && <CritLine c={c} crit={wv.crit} onClick={onCrit} />}
        {wv.eff && !shown && <EffLine eff={wv.eff} onClick={onEff} />}
        {wv.power && !shown && <PowerLine power={wv.power} />}
        <WornSets idx={idx} wv={wv} t4={!shown} />
        {/* game-like cards (owner 2026-10-25, HISTORY.md 0260): weapon | accessory, a gap, then helmet | armor, gloves | boots;
            one per row where two don't fit (container query, chars.css) */}
        <div className="wcards" {...(shown ? {} : tour('gslots'))}>
          {[SLOTS.slice(0, 2), SLOTS.slice(2)].map((group) => (
            <ul key={group[0].id} className="bgear-list wgrid">
              {group.map(({ id: slot }) => {
                const s = wv.slots.find((x) => x.slot === slot)!;
                const p = s.piece;
                return (
                  <li key={slot}>
                    {p ? (
                      <WornCard ctx={ctx} p={p} tokens={s.tokens} shown={shown} onClick={onOpenPiece && (() => onOpenPiece(p.id))}
                        pts={wv.value && <WornPts x={wv.value.ptsBySlot[slot] ?? 0} />} />
                    ) : (
                      <div className="bgear-empty">
                        <SlotIcon slot={slot} /><span>{t.ui.slotNames[slot]}</span>
                        <span className="bgear-act">
                          {onEnter && <button type="button" className="btn small" onClick={() => onEnter(slot)}>{t.ui.wornEnter}</button>}
                        </span>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          ))}
        </div>
      </div>
      {!shown && wv.seek.length > 0 && (
        <div className="seek">
          <h4>{t.card.seekTitle}</h4>
          {wv.seek.map((f) => (
            <p key={f.pin.key} className="seek-row">
              <Rich text={t.card.seek(`**${comboText(idx, f.pin.combo)}**`, f.k, f.n, f.need.map((x) => ({ slot: x.slot, set: x.set && setName(idx, x.set) })))} />
              {namedGain(f.gain) && <> <Pts x={f.gain} /></>}
            </p>
          ))}
        </div>
      )}
    </>
  );
}
