import { Fragment, type ReactNode } from 'react';

// Строка вердикта: логика отдаёт обычный текст, а **так** — жирным. `wrap` — как показать кусок обычного текста
// (героев с иконкой класса вставляет вызывающий: shared не знает про игру)
export function Rich({ text, wrap }: { text: string; wrap?: (s: string) => ReactNode }) {
  const parts = text.split(/\*\*(.+?)\*\*/);
  const show = (p: string) => (wrap ? wrap(p) : p);
  return <>{parts.map((p, i) => (i % 2 ? <b key={i}>{show(p)}</b> : <Fragment key={i}>{show(p)}</Fragment>))}</>;
}
