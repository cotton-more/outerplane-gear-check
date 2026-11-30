// «Точно в разбор» on the form during a batch (owner 2026-11-30, MODEL.md §8 item 13)
import { defineTips } from '@/tour/types';

export default defineTips(
  { id: 'batchSure', rev: 1, since: '2026-11-30', at: 'bsure', news: true, when: (c) => c.s.tab === 'eval' },
);
