// Звёздочка — в ростер: самое важное на вкладке, от ростера зависят все вердикты.
// levels — «Мои» in three groups (HISTORY.md 0150 stage E; owner 2026-12-04: the one «Что нового» line of the stage)
import { defineTips } from '@/tour/types';

export default defineTips(
  { id: 'star', rev: 1, since: '2026-09-27', at: 'star', when: (c) => c.s.tab === 'chars' && c.roster === 0 },
  { id: 'levels', rev: 1, since: '2026-12-04', at: 'levels', news: true, when: (c) => c.s.tab === 'chars' && c.roster > 0 },
);
