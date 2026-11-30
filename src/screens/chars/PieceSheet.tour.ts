// Шторка вещи в карточке героя: сделал в игре Reforge или Breakthrough — поправь сегменты и T, как на вещи в игре.
// rev 2 — «Оценка — единственный ввод»: правка вещи — уровень и T; rev 3 (0270) — точный T0–T4; rev 4 (0290) — «Сделал Reforge»
import { defineTips } from '@/tour/types';

export default defineTips(
  { id: 'piece', rev: 4, since: '2026-11-30', at: 'gpiece', when: (c) => c.pieceOpen },
);
