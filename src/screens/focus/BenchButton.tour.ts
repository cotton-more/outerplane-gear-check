// «Разобрать скамейку» (HISTORY.md 0150 stage E): the bench's pieces as a plan and a walk (owner 2026-12-04: a plain tip)
import { defineTips } from '@/tour/types';

export default defineTips(
  { id: 'bench', rev: 1, since: '2026-12-04', at: 'bench', when: (c) => c.s.tab === 'chars' },
);
