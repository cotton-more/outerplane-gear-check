// «Проверь в игре» above the batch plan and hero mode from the card mid-batch (owner 2026-11-28; text approved, «Что нового»)
import { defineTips } from '@/tour/types';

export default defineTips(
  { id: 'batchCheck', rev: 1, since: '2026-11-28', at: 'bcheck', news: true, when: (c) => c.s.tab === 'eval' },
);
