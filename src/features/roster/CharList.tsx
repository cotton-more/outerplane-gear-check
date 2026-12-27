// Список персонажей: панель над сеткой (CharBar: поиск, фильтр, «Мои · Доодеть · Все», «Обмен») и сетка плиток со звёздочками.
import { useCallback, useMemo, type Dispatch, type ReactNode } from 'react';
import type { Level, Levels } from '@/features/focus/levels';
import type { Char } from '@/game/data/types';
import { useT } from '@/i18n';
import { charMatches, compareChars, comparePower, effectiveMode, type ListAction, type ListState } from './charFilter';
import type { RosterApi } from './useRoster';
import { useIndex } from '@/game/data/IndexContext';
import { CharBar } from './CharBar';
import { CharTile } from './CharTile';
import { tour } from '@/tour/anchors';

// geared — у кого сколько надето; off — X, которого заменил Core Fusion X (features/gear/model/fusion): в списке
// рядом с ним (пара всегда в одном порядке, fusionOrder), с пометкой и приглушённый; звезда на нём — окно «Вернуться к X?» (App);
// todressN — сколько своих доодеть (у «Доодеть»)
interface Props {
  s: ListState; dispatch: Dispatch<ListAction>; rosterApi: RosterApi; geared: ReadonlyMap<string, number>;
  off: ReadonlyMap<string, string>; todressN: number;
  bday: ReadonlySet<string>; // roster heroes whose birthday is today: the tile's cake (useBirthdays)
  onTrade?: () => void; // «Обмен» (features/trade, сразу режим «Команда») — кнопка на панели, когда у кого-то есть вещи
  // focus levels (HISTORY.md 0150 stage E): «Мои» in three groups — core, situational, bench; null — hidden (no roster scope);
  // top — the advice block above the groups; benchAct — «Разобрать скамейку» in the bench heading
  levels?: Levels | null; top?: ReactNode; benchAct?: ReactNode;
  bench?: Pick<ReadonlySet<string>, 'has'>; // bench heroes (Ctx.focus): «Доодеть» leaves them out (HISTORY.md 0150 stage F)
  power?: ReadonlyMap<string, number>; // hero → power, for «По силе» (HISTORY.md 0330); read only when the list is sorted by it
}

// Пара X и Core Fusion X — рядом и всегда в одном порядке: Core Fusion X сразу за X, кто бы из них ни был активен
// (неактивный приглушён). Иначе при смене героя в ростере пара менялась бы местами (владелец 2026-10-05)
function fusionOrder(list: Char[], partner: (id: string) => string | undefined, char: (id: string) => Char | undefined): Char[] {
  const ids = new Set(list.map((c) => c.id));
  const out: Char[] = [];
  for (const c of list) {
    if (c.fusionOf && ids.has(c.fusionOf)) continue;
    out.push(c);
    const pid = partner(c.id);
    const p = pid && !c.fusionOf && ids.has(pid) ? char(pid) : undefined;
    if (p) out.push(p);
  }
  return out;
}

export function CharList({ s, dispatch, rosterApi, geared, off, todressN, bday, onTrade, levels, top, benchAct, bench, power }: Props) {
  const idx = useIndex();
  const t = useT();
  const { D } = idx;
  const { roster } = rosterApi;
  const partner = useCallback((id: string) => idx.CHAR[id]?.fusionOf ?? idx.FUSED[id], [idx]);
  // пока ростер пуст, режим «Все» (SPEC 6)
  const mode = effectiveMode(s.cMode, roster.size);
  const shown = useMemo(() => {
    const byPower = s.cSort === 'power' && power;
    const matched = D.chars.filter((c) => charMatches(c, { ...s, cMode: mode }, roster, geared, off, bench)).sort(byPower ? comparePower(byPower) : compareChars);
    return fusionOrder(matched, partner, (id) => idx.CHAR[id]);
  }, [D, s, mode, roster, geared, off, bench, idx, partner, power]);
  const nGeared = D.chars.filter((c) => geared.has(c.id) && c.builds.length).length; // у скольких есть вещи
  // «Доодеть» пусто, и сузить больше нечем: все одеты
  const allDressed = mode === 'todress' && !s.cq && !s.cel && !s.ccl;
  const levelOf = (c: Char): Level => levels?.of.get(c.id)?.level ?? levels?.of.get(off.get(c.id) ?? '')?.level ?? 'situ';
  const tile = (c: Char) => (
    <CharTile key={c.id} c={c} own={roster.has(c.id)} bday={bday.has(c.id)} selected={s.charId === c.id} isNew={idx.NEW.has(c.id)} gear={geared.get(c.id)} off={off.has(c.id)}
      partnerName={idx.CHAR[partner(c.id) ?? '']?.name}
      onSelect={() => dispatch({ type: 'selectChar', id: c.id })} onToggle={() => rosterApi.toggle(c.id)} />
  );
  const empty = <p className="empty">{allDressed ? t.ui.allDressed : t.ui.nobodyFound}</p>;
  // «Мои» with the levels: three groups (a replaced Core Fusion base goes with its partner); an empty group is left out
  const grouped = mode === 'mine' && levels?.known;
  const groups = grouped ? (['core', 'situ', 'bench'] as const).map((l) => ({ l, list: shown.filter((c) => levelOf(c) === l) })) : [];
  // a bench with no tiles stays only when a filter hides her heroes: the button must stay reachable
  const anyBench = !!levels && [...levels.of.values()].some((h) => h.level === 'bench');
  const fighters = levels ? levels.order.length : 0;
  return (
    <div className="panel" id="char-list">
      <CharBar s={s} dispatch={dispatch} rosterSize={roster.size} todressN={todressN} onTrade={onTrade && nGeared > 0 ? onTrade : undefined} />
      {mode === 'mine' && levels && !levels.known && <p className="cg-note">{t.focus.noData}</p>}
      {grouped && !s.cq.trim() && !s.cel && !s.ccl && top}
      {grouped ? (
        <div id="cgrid" className="cgroups">{shown.length ? groups.filter((g) => g.list.length || (g.l === 'bench' && benchAct && anyBench)).map((g) => (
          <section key={g.l} className={`cgroup cg-${g.l}`} aria-label={t.focus.level[g.l]}>
            <h3 className="cg-h" {...(g.l === 'core' ? tour('levels') : {})}><span>{t.focus.group(t.focus.level[g.l], g.list.filter((c) => !off.has(c.id)).length)}</span>{g.l === 'bench' && benchAct}</h3>
            {g.l === 'situ' && !levels!.bench && <p className="cg-note">{t.focus.early(fighters)}</p>}
            <div className="cgrid">{g.list.map(tile)}</div>
          </section>
        )) : <div className="cgrid">{empty}</div>}</div>
      ) : (
        <div className="cgrid" id="cgrid">
          {shown.length ? shown.map(tile) : empty}
        </div>
      )}
    </div>
  );
}
