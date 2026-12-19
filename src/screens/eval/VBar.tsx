// Плашка внизу экрана на телефоне: штамп вердикта, вкладки и «Сброс».
import { useEffect, useRef, useState } from 'react';
import { useT } from '@/i18n';
import type { Verdict as VerdictData } from '@/features/eval/verdict/verdict';
import type { Tab } from '@/shared/tab';
import { tour } from '@/tour/anchors';
import { barTitle, heroWrap } from './VerdictCard';
import { Rich } from '@/shared/ui/Rich';
import { BatchSure } from '@/features/batch/ui/BatchSure';

// Узкий экран (телефон, разделённый экран с игрой): шапки нет, внизу одна плашка на обе вкладки.
//   Оценка:    [☰ «Ещё», ★ ростер] [вердикт или подсказка — нажми, подробности шторкой] [Следующий]
//   Персонажи: [← Оценка] [вердикт текущей вещи — нажми, вернёшься к оценке]
//   Команда:   [← Оценка] (the team screen is not about the piece in the form)
// stampless — вердикт уже на карточке формы, на плашке не повторяем; hint — подсказка вместо заголовка (сет выбран, сабстатов нет).
// Подсказка и «что ввести дальше» (вердикт idle) — приглушённой строкой со стрелкой до трёх строк, вердикт — штампом:
// сразу видно, где «сделай это», а где результат. quiet — идёт обучение: что делать, говорит его полоса, здесь не дублируем.
export function VBar({ ingameN = 0, r, news, show, stampless, hint, quiet, tab, rosterSize, onTab, onMenu, onReset, onOpen, resetLabel, marks, sure = false }: {
  ingameN?: number; // «Надеть в игре»: lines owed — a count on ☰
  r: VerdictData; news: boolean; show: boolean; stampless: boolean; hint: string | null; quiet: boolean; tab: Tab; rosterSize: number;
  resetLabel?: string; // «В партию · #8» in the batch mode
  marks?: React.ReactNode; // and «E», «🔒» before it (features/batch BatchMarks)
  sure?: boolean; // a batch piece no batch can save: «Разобрать · точно…» instead of the batch hint (features/batch BatchSure)
  onTab: (t: Tab) => void; onMenu: () => void; onReset: () => void; onOpen: () => void;
}) {
  const t = useT();
  useEffect(() => {
    document.body.classList.toggle('has-vbar', show);
    return () => document.body.classList.remove('has-vbar');
  }, [show]);
  // вердикт сменился (не при первом показе и не на «что ввести дальше») — плашка коротко вспыхивает его цветом:
  // сигнал, не отрываясь от игры
  const [flash, setFlash] = useState(0);
  const v = sure ? 'junk' : r.v;
  const prev = useRef(v);
  useEffect(() => {
    if (prev.current === v) return;
    prev.current = v;
    if (v !== 'idle') setFlash((n) => n + 1);
  }, [v]);
  if (!show) return null;
  const evalTab = tab === 'eval';
  return (
    <div className={`vbar v-${v}`} id="vbar">
      {flash > 0 && <span key={flash} className="vb-flash" aria-hidden="true" />}
      {evalTab
        ? <button type="button" className={news ? 'vb-tab has-news' : 'vb-tab'} aria-label={t.ui.more} onClick={onMenu} {...tour('more')}>☰{rosterSize > 0 && <span className="vb-ros"> <span className="vb-star">★</span>{rosterSize}</span>}{ingameN > 0 && <span className="vb-ig" role="img" aria-label={t.ingame.title(ingameN)} {...tour('ingame')}>{ingameN}</span>}</button>
        : <button type="button" className="vb-tab" onClick={() => onTab('eval')}>{t.ui.toEval}</button>}
      {tab !== 'team' && <button type="button" className="vb-main" aria-label={evalTab ? t.ui.verdictDetails : t.ui.backToEval} {...(evalTab && tour('verdict'))}
        onClick={evalTab ? onOpen : () => onTab('eval')}>
        {evalTab && sure
          ? <BatchSure bar />
          : evalTab && (hint || r.v === 'idle')
          ? !quiet && <span className="vt vt-hint">{hint ?? r.title}</span>
          : evalTab && stampless
            ? <span className="vt vt-more">{t.ui.details}</span>
            : <><span className="stamp">{t.ui.verdictLabel[r.v]}</span><span className="vt"><Rich text={barTitle(r)} wrap={heroWrap(r)} /></span></>}
        {evalTab && <span className="vb-more" aria-hidden="true">▴</span>}
      </button>}
      {evalTab && marks}
      {evalTab && <button type="button" className="vb-reset" aria-label={resetLabel ?? t.ui.resetItem} onClick={onReset} {...tour('next')}>{resetLabel ?? t.ui.reset}</button>}
    </div>
  );
}
