// The focus advice (HISTORY.md 0150 stage E, features/focus/advice): one line per hero — the hero, why, and what to do:
// «В ядро» (naming who drops, or the swap when the core is all hand picks), «Убрать из ядра» for a weak hand pick,
// «Оставить как есть». Above «Мои»'s groups (the first few, «Ещё N») and in the hero's card (her own line).
import { useState } from 'react';
import type { Ctx } from '@/game/context';
import { useT, type Texts } from '@/i18n';
import { HeroFace } from '@/game/hero/HeroFace';
import { Rich } from '@/shared/ui/Rich';
import type { Advice } from '@/features/focus/advice';
import type { FocusUi } from './useFocus';
import { tour } from '@/tour/anchors';

// the advice shown before «Ещё N» (owner Q5 of review 0151 — decided on the stage E mockups)
export const ADVICE_FIRST = 3;

export function adviceText(t: Texts, ctx: Ctx, a: Advice): string {
  switch (a.kind) {
    case 'weak': return t.focus.weak(a.fights, a.tier) + (a.to ? t.focus.weakTo(ctx.idx.CHAR[a.to.id]?.name ?? '', a.to.gain) : '');
    case 'fresh': return t.focus.freshLine(a.tier);
    case 'raised': return t.focus.raisedLine(a.raised![0], a.raised![1], a.raised![2]);
    case 'strong': return t.focus.strongLine(a.fights);
  }
}

// one line; face — the hero's portrait, name and why first (the roster's block); in her own card only the actions (and «её
// вещи нужнее X»)
export function AdviceLine({ ctx, a, f, face = true, onHero }: { ctx: Ctx; a: Advice; f: FocusUi; face?: boolean; onHero?: (id: string) => void }) {
  const t = useT();
  const c = ctx.idx.CHAR[a.id];
  if (!c) return null;
  const how = a.kind === 'weak' ? null : f.intoCore(a.id);
  const instead = how && 'swap' in how ? ctx.idx.CHAR[how.swap]?.name ?? '' : '';
  const drops = how && 'drops' in how ? how.drops.map((id) => ctx.idx.CHAR[id]?.name ?? id) : [];
  return (
    <li className="fadv">
      {face && <button type="button" className="fadv-hero" onClick={() => onHero?.(a.id)}><HeroFace c={c} round /><b>{c.name}</b></button>}
      {/* in her own card the level row already says why: only «её вещи нужнее X» stays */}
      {(face || a.to) && <span className="fadv-t"><Rich text={face ? adviceText(t, ctx, a) : t.focus.weakTo(ctx.idx.CHAR[a.to!.id]?.name ?? '', a.to!.gain).trim()} /></span>}
      <span className="fadv-acts">
        {a.kind === 'weak'
          ? <button type="button" className="btn small" onClick={() => f.move(a.id, null)}>{t.focus.outOfCore}</button>
          : <button type="button" className="btn small" onClick={() => f.toCore(a.id)}>{instead ? t.focus.toCoreFor(instead) : t.focus.toCore}
            {!instead && drops.length > 0 && <span className="fadv-k">{t.focus.drops(drops)}</span>}</button>}
        <button type="button" className="linkbtn small hit" onClick={() => f.quiet(a.key)}>{t.focus.quiet}</button>
      </span>
    </li>
  );
}

// the block above «Мои»'s groups: «Советы · N», the first ADVICE_FIRST lines, «Ещё N» unfolds the rest
export function FocusAdvice({ ctx, f, onHero }: { ctx: Ctx; f: FocusUi; onHero: (id: string) => void }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const list = f.advice;
  if (!list.length) return null;
  const shown = all ? list : list.slice(0, ADVICE_FIRST);
  return (
    <section className="fadvice" {...tour('advice')} aria-label={t.focus.adviceTitle(list.length)}>
      <h3 className="cg-h">{t.focus.adviceTitle(list.length)}</h3>
      <ul className="fadv-list">{shown.map((a) => <AdviceLine key={a.key} ctx={ctx} a={a} f={f} onHero={onHero} />)}</ul>
      {list.length > ADVICE_FIRST && (
        <button type="button" className="linkbtn small fadv-more hit" onClick={() => setAll(!all)}>{all ? t.focus.less : t.focus.more(list.length - ADVICE_FIRST)}</button>
      )}
    </section>
  );
}
