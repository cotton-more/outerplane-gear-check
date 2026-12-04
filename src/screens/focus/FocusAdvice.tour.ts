// Focus advice (HISTORY.md 0150 stage E): whom to take into the core or out, «Оставить как есть» (owner 2026-12-04: a plain tip)
import { defineTips } from '@/tour/types';

export default defineTips(
  { id: 'advice', rev: 1, since: '2026-12-04', at: 'advice', when: (c) => c.s.tab === 'chars' },
);
