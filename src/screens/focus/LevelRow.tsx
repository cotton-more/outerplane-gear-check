// The hero's focus level in her card (HISTORY.md 0150 stage E): a pill «Ядро ▾» and why — «9 боёв по гайдам · тир S на ★5»,
// «новая, в гайдах пока нет», «выбрано вручную»; her advice line under it. The pill opens the sheet: «Как по гайдам»
// (back to automatic), «Ядро» (who drops, or the swap), «По случаю», «Скамейка» — a tap moves her at once (a message with
// «Вернуть»).
import { useState } from 'react';
import type { Char } from '@/game/data/types';
import type { Ctx } from '@/game/context';
import { useT, type Texts } from '@/i18n';
import { heroStar } from '@/game/hero/star';
import { RadioRow } from '@/shared/ui/RadioRow';
import { tour } from '@/tour/anchors';
import { Sheet } from '@/shared/ui/Sheet';
import { LEVELS, type HeroLevel, type Level } from '@/features/focus/levels';
import { AdviceLine } from './FocusAdvice';
import type { FocusUi } from './useFocus';

export function whyText(t: Texts, c: Char, h: HeroLevel, star: number | null, pushed = false): string {
  const parts = [h.fights || !h.fresh ? t.focus.fights(h.fights) : t.focus.fresh];
  if (h.tier) parts.push(t.focus.tier(h.tier, heroStar(c, star)));
  if (h.raised) parts.push(t.focus.raised(...h.raised));
  if (pushed) parts.push(t.focus.pushed);
  if (h.manual) parts.push(t.focus.manual);
  return parts.join(' · ');
}

export function LevelRow({ c, ctx, f, star }: { c: Char; ctx: Ctx; f: FocusUi; star: number | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const h = f.of(c.id);
  if (!h || !f.levels?.known) return null;
  const name = t.focus.level[h.level];
  const own = f.advice.find((a) => a.id === c.id);
  return (
    <div className="flevel">
      <div className="flevel-row">
        <button type="button" {...tour('level')} className={`flevel-pill fl-${h.level}`} aria-label={t.focus.levelAria(c.name, name)} onClick={() => setOpen(true)}>{name} ▾</button>
        <span className="flevel-why">{whyText(t, c, h, star, !!f.levels.pushed.includes(h.id))}</span>
      </div>
      {own && <ul className="fadv-list fadv-own"><AdviceLine ctx={ctx} a={own} f={f} face={false} /></ul>}
      {open && <LevelSheet c={c} ctx={ctx} f={f} h={h} onClose={() => setOpen(false)} />}
    </div>
  );
}

function LevelSheet({ c, ctx, f, h, onClose }: { c: Char; ctx: Ctx; f: FocusUi; h: HeroLevel; onClose: () => void }) {
  const t = useT();
  const nm = (id: string) => ctx.idx.CHAR[id]?.name ?? id;
  const pick = (l: Level | null) => { onClose(); if (l === (h.manual ?? null)) return; if (l === 'core' && h.level !== 'core') f.toCore(c.id); else f.move(c.id, l); };
  const coreSub = (): string => {
    if (h.level === 'core') return t.focus.coreSub;
    const how = f.intoCore(c.id);
    if ('swap' in how) return t.focus.swap(nm(how.swap));
    return how.drops.length ? `${t.focus.coreSub} · ${t.focus.drops(how.drops.map(nm))}` : t.focus.coreSub;
  };
  const sub: Record<Level, () => string> = { core: coreSub, situ: () => t.focus.situSub, bench: () => t.focus.benchSub };
  return (
    <Sheet title={t.focus.sheetTitle(c.name)} onClose={onClose} className="aimsheet">
      <div className="vsheet">
        <ul className="alist" role="radiogroup" aria-label={t.focus.sheetTitle(c.name)}>
          <RadioRow checked={!h.manual} name={t.focus.auto} sub={t.focus.autoSub(t.focus.level[f.autoOf(c.id)])} onClick={() => pick(null)} />
          {LEVELS.map((l) => <RadioRow key={l} checked={h.manual === l} name={t.focus.level[l]} sub={sub[l]()} onClick={() => pick(l)} />)}
        </ul>
      </div>
    </Sheet>
  );
}
