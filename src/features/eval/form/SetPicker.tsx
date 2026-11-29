import { useMemo, useState } from 'react';
import type { Ctx } from '@/game/context';
import { setFind, setList } from './lists';
import { useT } from '@/i18n';
import { setTitle } from '@/game/text';
import { tour, tourItem } from '@/tour/anchors';
import { SetIcon } from '@/game/icons/Img';
import { useTypePick } from './typePick';

// Окно выбора сета — as the item sheet (ItemPicker, owner 2026-11-29): the name search (typing that leaves one set picks
// it, typePick.ts), the sets alphabetically, one no outerpedia build needs dimmed in its place; under the name — how many
// characters (in the roster, if it's on) need it; the effect — in the hover title.
// only — a batch of one set (features/batch): the other sets can't be picked, typing never picks them either
export function SetPicker({ ctx, current, only = null, onPick }: { ctx: Ctx; current: string | null; only?: string | null; onPick: (setId: string) => void }) {
  const t = useT();
  const [q, setQ] = useState('');
  const { focus, soon, setSoon } = useTypePick(onPick);
  const all = useMemo(() => setList(ctx), [ctx]);
  const list = useMemo(() => setFind(all, q), [all, q]);
  const off = (id: string) => !!only && only !== id;
  const type = (v: string) => {
    setQ(v);
    const left = v.trim() ? setFind(all, v) : [];
    setSoon(left.length === 1 && !off(left[0].set.id) ? left[0].set.id : null);
  };
  return (
    <>
      <div className="tools">
        <input className="search" id="set-q" type="search" placeholder={t.ui.setSearch} value={q} autoFocus={focus}
          onChange={(e) => type(e.target.value)} autoComplete="off" enterKeyHint="search" />
      </div>
      <div className="items" {...tour('sets')}>
        {list.length ? list.map(({ set, n }) => (
          <button key={set.id} type="button" className={`item${set.users ? '' : ' unused'}${soon === set.id ? ' soon' : ''}`} aria-pressed={current === set.id}
            disabled={off(set.id)} title={setTitle(set)} onClick={() => onPick(set.id)} {...tourItem(set.short)}>
            <SetIcon set={set} />
            <div style={{ minWidth: 0 }}>
              <b>{set.short} Set</b>
              <span>{set.users ? (ctx.scoped ? t.ui.inRoster(n) : t.ui.inBuilds(n)) : t.ui.notInBuilds}</span>
            </div>
          </button>
        )) : <div className="empty"><p style={{ margin: 0 }}>{t.ui.nothingFound(false)}</p></div>}
      </div>
    </>
  );
}
