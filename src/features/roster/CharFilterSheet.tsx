// Шторка «Фильтр» списка персонажей: стихии и классы теми же кнопками со значками и подписями; в группе выбирается одна,
// повторное нажатие снимает; «Сбросить», когда что-то выбрано. Выбор применяется сразу.
import { useT } from '@/i18n';
import { useIndex } from '@/game/data/IndexContext';
import { ClassIcon, ElementIcon } from '@/game/icons/Img';
import { FilterChips } from '@/shared/ui/FilterChips';
import { SegSwitch } from '@/shared/ui/SegSwitch';
import { Sheet } from '@/shared/ui/Sheet';
import type { CharSort } from './charFilter';

export function CharFilterSheet({ cel, ccl, sort, onChange, onClose }: {
  cel: string; ccl: string; sort: CharSort; onChange: (patch: { cel?: string; ccl?: string; cSort?: CharSort }) => void; onClose: () => void;
}) {
  const t = useT();
  const { D } = useIndex();
  return (
    <Sheet title={t.ui.filter} onClose={onClose}>
      <div className="cfilter">
        <FilterChips options={D.elements} value={cel} onChange={(v) => onChange({ cel: v })} icon={(k) => <ElementIcon el={k} />} />
        <FilterChips options={D.classes} value={ccl} onChange={(v) => onChange({ ccl: v })} icon={(k) => <ClassIcon cls={k} />} />
        <SegSwitch<CharSort> label={t.ui.sortBy} group={t.ui.sortBy} value={sort} onChange={(v) => onChange({ cSort: v })}
          options={[{ value: 'name', label: t.ui.sortName }, { value: 'power', label: t.ui.sortPower }]} />
        {(cel || ccl) && <button type="button" className="btn" onClick={() => onChange({ cel: '', ccl: '' })}>{t.ui.filterReset}</button>}
      </div>
    </Sheet>
  );
}
