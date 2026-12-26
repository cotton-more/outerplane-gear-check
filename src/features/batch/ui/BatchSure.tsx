// «Разобрать · точно…» (owner 2026-11-30, features/batch/sure, MODEL.md §8 item 13): the stamp of a piece no batch can save,
// while it is still on the form; the button stays «В партию» and the list row wears the same stamp (owner 2026-12-26). Under the
// form on a wide screen; on a phone inside the bottom bar's button (`bar`), where the verdict stamp stands outside a batch —
// there only «точно»: the bar has no room for the sentence next to «В партию · #N» at 411 px (the tip and Help say the rest).
import { useT } from '@/i18n';
import { tour } from '@/tour/anchors';

export function BatchSure({ bar = false }: { bar?: boolean }) {
  const t = useT();
  const stamp = <span className="stamp">{t.ui.verdictLabel.junk}</span>;
  return bar
    ? <span className="bsure-bar" {...tour('bsure')}>{stamp}<span className="vt">{t.batch.sureShort}</span></span>
    : <p className="bsure v-junk" {...tour('bsure')}>{stamp}<span className="bsure-t">{t.batch.sure}</span></p>;
}
