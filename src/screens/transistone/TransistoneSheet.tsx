// «Сделал Transistone» (HISTORY.md 0295, owner 2026-12-01): the result on the game's «before | after» screen, not yet accepted.
// Which Transistone (Total — all four substats, Individual — one, the other three are locked); the result is entered like on the
// form (a stat + levels 1–6); the piece is rated for its wearer against the stored one — better / worse / same — with what is
// next (Total, Individual on a stat, stop). «Принял — записать» saves the result (and the lock); «Отказался» changes nothing.
// A hint, no action: when the result is worse for the wearer but better for another roster hero, who it is (the player wears it
// on them in the game; the app records no move). Nothing is saved before the button
import { useMemo, useState } from 'react';
import { subLabel } from '@/game/data';
import type { Ctx } from '@/game/context';
import { HeroTag } from '@/game/hero/HeroTag';
import { itemMains } from '@/game/item/mains';
import { MAX_SUBS, type Subs } from '@/game/item/subs';
import { SubToken } from '@/game/item/SubToken';
import { LevelButtons, SubText } from '@/game/item/SubLevels';
import { useT } from '@/i18n';
import { Sheet } from '@/shared/ui/Sheet';
import { SubPicker } from '@/features/eval/form/SubPicker';
import { pieceInput, type Piece, type Rolled } from '@/features/gear/model/gear';
import type { PoolView } from '@/features/gear/pool';
import { PieceName } from '@/features/gear/ui/pieceText';
import { lookText } from './TransistoneList';
import { adviceOf, lookFor, outcomeOf, type Advice } from '@/features/transistone/transistone';
import { tokensOf } from '@/features/worn/wearing';

type How = 'total' | 'individual';
type Picking = { key: string | null } | null;

export function TransistoneSheet({ ctx, view, roster, hero, p, onRolled, onClose }: {
  ctx: Ctx; view: PoolView; roster: readonly string[]; hero: string; p: Piece;
  onRolled: (next: Subs, how: Rolled) => void; onClose: () => void;
}) {
  const t = useT();
  const T = t.transistone;
  const c = ctx.idx.CHAR[hero];
  const P = view.hero(hero)?.P ?? null;
  const keys = Object.keys(p.lit);
  const advice = P ? adviceOf(P, p) : null;
  const [how, setHow] = useState<How>(advice?.kind === 'individual' ? 'individual' : 'total');
  const [stat, setStat] = useState<string>(p.open ?? (advice?.kind === 'individual' ? advice.stat : keys[0]));
  const [rows, setRows] = useState<Subs>({});            // Total: the four substats entered so far
  const [one, setOne] = useState<{ key: string; level: number } | null>(null); // Individual: the rerolled row
  const [picking, setPicking] = useState<Picking>(null);
  const [saved, setSaved] = useState(false);
  const { blocked } = itemMains(ctx.idx, pieceInput(p));
  const cur = one ?? { key: stat, level: p.lit[stat] ?? 1 };
  const rolled: Rolled = how === 'total' ? { mode: 'total' } : { mode: 'individual', stat };
  const next: Subs | null = how === 'total'
    ? (Object.keys(rows).length === MAX_SUBS ? rows : null)
    : Object.fromEntries(keys.map((k) => (k === stat ? [cur.key, cur.level] : [k, p.lit[k]])));
  const o = useMemo(() => (next ? outcomeOf(ctx, view, roster, hero, p, next, rolled) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ctx, view, roster, hero, p, how, stat, rows, one]);

  const reset = (h: How) => { setHow(h); setRows({}); setOne(null); };
  const line = (a: Advice | null, pre: 'now' | 'next') => {
    if (!a) return null;
    const pick = pre === 'now'
      ? (a.kind === 'stop' ? T.nowStop : a.kind === 'total' ? T.nowTotal : T.nowIndividual(subLabel(a.stat)))
      : (a.kind === 'stop' ? T.nextStop : a.kind === 'total' ? T.nextTotal : T.nextIndividual(subLabel(a.stat)));
    const look = a.kind === 'individual' && P ? lookFor(ctx, P, pre === 'now' ? p : o?.piece ?? p, a.stat) : [];
    return <><p><b>{pick}</b></p>{look.length > 0 && <p className="small tr-look">{T.look(lookText(look))}</p>}</>;
  };
  const title = T.sheetTitle(t.ui.slotNames[p.slot], c?.name ?? hero);

  if (picking) {
    const editing = picking.key;
    const taken: Subs = how === 'total' ? rows : Object.fromEntries(keys.filter((k) => k !== stat).map((k) => [k, p.lit[k]]));
    const pick = (k: string) => {
      if (how === 'total') {
        const entries = Object.entries(rows);
        const at = editing === null ? -1 : entries.findIndex(([x]) => x === editing);
        const level = editing === null ? 1 : rows[editing];
        setRows(Object.fromEntries(at < 0 ? [...entries, [k, level]] : entries.map((e, i) => (i === at ? [k, level] : e))));
      } else setOne({ key: k, level: cur.level });
      setPicking(null);
    };
    return (
      <Sheet title={T.pickTitle} onClose={() => setPicking(null)}>
        <SubPicker ctx={ctx} subs={taken} blocked={blocked} editing={how === 'total' ? editing : null} noMove onPick={pick}
          onRemove={how === 'total' && editing ? () => { const { [editing]: _x, ...rest } = rows; setRows(rest); setPicking(null); } : undefined} />
      </Sheet>
    );
  }
  if (saved) {
    const now = P ? adviceOf(P, p) : null;
    return (
      <Sheet title={title} onClose={onClose}>
        <div className="piece transistone-sheet">
          <p className="piece-n"><PieceName ctx={ctx} p={p} /></p>
          <div className="tr-chips">{tokensOf(ctx, c, P, p).map((x) => <SubToken key={x.key} stat={x.key} lit={x.lit} credit={x.credit} />)}</div>
          <p>{T.saved}</p>
          {p.open !== undefined && <p className="muted small">{T.locked(subLabel(p.open))}</p>}
          {line(now, 'now')}
          <div className="tr-act"><button type="button" className="btn primary" onClick={onClose}>{T.finish}</button></div>
        </div>
      </Sheet>
    );
  }
  const heroesLine = o && o.cmp === 'worse' && o.give.length > 0 ? o.give : null;
  const cls = heroesLine ? 'weaker' : o?.cmp;
  return (
    <Sheet title={title} onClose={onClose}>
      <div className="piece transistone-sheet">
        <p className="piece-n"><PieceName ctx={ctx} p={p} /></p>
        <div className="tr-chips"><span className="lab">{T.was}</span>{tokensOf(ctx, c, P, p).map((x) => <SubToken key={x.key} stat={x.key} lit={x.lit} credit={x.credit} />)}</div>
        {p.open !== undefined && <p className="muted small">{T.locked(subLabel(p.open))}</p>}
        {line(advice, 'now')}
        <p className="muted small">{T.ask}</p>
        <div className="bsel tr-pills" role="group" aria-label={T.ask}>
          <button type="button" aria-pressed={how === 'total'} onClick={() => reset('total')}>{T.total}</button>
          <button type="button" aria-pressed={how === 'individual'} onClick={() => reset('individual')}>{T.individual}</button>
        </div>
        <p className="muted small">{how === 'total' ? T.totalNote : T.individualNote}</p>
        {how === 'individual' && (
          <div className="bsel tr-pills" role="group" aria-label={T.individualNote}>
            {keys.map((k) => (
              <button key={k} type="button" aria-pressed={k === stat} disabled={p.open !== undefined && k !== p.open}
                onClick={() => { setStat(k); setOne(null); }}>{subLabel(k)}</button>
            ))}
          </div>
        )}
        <div className="subrows">
          {how === 'total'
            ? Object.keys(rows).map((k) => (
              <div key={k} className="subrow">
                <button type="button" className="pick subkey" aria-label={T.replace(subLabel(k))} onClick={() => setPicking({ key: k })}><SubText stat={k} level={rows[k]} /></button>
                <LevelButtons level={rows[k]} label={subLabel(k)} onTap={(n) => setRows({ ...rows, [k]: n })} />
              </div>
            ))
            : (
              <div className="subrow">
                <button type="button" className="pick subkey" aria-label={T.replace(subLabel(cur.key))} onClick={() => setPicking({ key: cur.key })}><SubText stat={cur.key} level={cur.level} /></button>
                <LevelButtons level={cur.level} label={subLabel(cur.key)} onTap={(n) => setOne({ key: cur.key, level: n })} />
              </div>
            )}
          {how === 'total' && Object.keys(rows).length < MAX_SUBS && <button type="button" className="subadd" onClick={() => setPicking({ key: null })}>{T.addStat}</button>}
        </div>
        {how === 'total' && !next && <p className="muted small">{T.enterAll}</p>}
        {next && !o && <p className="seg-cap" role="status">{T.impossible}</p>}
        {o && (
          <div className={`tr-ans ${cls}`} role="status">
            <div className="tr-chips"><span className="lab">{T.now}</span>{tokensOf(ctx, c, P, o.piece).map((x) => <SubToken key={x.key} stat={x.key} lit={x.lit} credit={x.credit} />)}</div>
            <p className="tr-pts">{T.pts(c?.name ?? hero, o.was, o.now)}</p>
            <h3>
              {heroesLine
                ? <>{T.weakerA(c?.name ?? hero)}{heroesLine.slice(0, 2).map((g, i) => <span key={g.hero}>{i > 0 && ' · '}<HeroTag c={ctx.idx.CHAR[g.hero]} /></span>)}{heroesLine.length > 2 && ` ${T.plus(heroesLine.length - 2)}`}{T.weakerB(heroesLine.length)}</>
                : o.cmp === 'better' ? T.better : o.cmp === 'worse' ? T.worse : T.same}
            </h3>
            {heroesLine ? <p className="small">{T.weakerBody}</p> : o.cmp === 'worse' && <p className="small">{T.worseBody}</p>}
            {line(o.advice, 'next')}
            {o.piece.open !== undefined && <p className="muted small">{T.locked(subLabel(o.piece.open))}</p>}
          </div>
        )}
        <div className="tr-act">
          <button type="button" className="btn primary" disabled={!o} onClick={() => { if (next) { onRolled(next, rolled); setSaved(true); } }}>{T.accept}</button>
          <button type="button" className="btn" onClick={onClose}>{T.decline}</button>
        </div>
      </div>
    </Sheet>
  );
}
