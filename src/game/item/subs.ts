import type { Index } from '@/game/data';
import type { Grade } from '@/game/data/types';

// Сабстаты предмета: ключ → сколько сегментов горит (уровень). Порядок ключей — порядок, в котором их отметили.
export type Subs = Record<string, number>;

// Сколько сабстатов у предмета из дропа: у Legendary четыре, у Epic обычно три. С этим числом ввод «закончен».
export const dropSubs = (grade: Grade): number => (grade === 'unique' ? 4 : 3);

// Больше четырёх не бывает ни у кого: у Epic четвёртый — от первого Reforge или сразу с дропа, его тоже можно ввести.
export const MAX_SUBS = 4;

// Сегментов у сабстата без Reforge: у свежей вещи — до четырёх (жёлтые); выше — только от Reforge
export const DROP_LEVEL = 4;

// Предел суммы уровней (В-А5): у Legendary 22 (после всех Reforge 18, с Singularity 21, с Rico Lv4 22), у Epic 17
// (на один Reforge меньше Legendary, FAQ outerpedia). Ввод не даёт сумме вырасти выше: опечатка 6/6/6/6 «как есть»
// обогнала бы любую вещь слота. Старые записи бывают и выше (жёлтые до 4 у каждого плюс оранжевые) — уменьшать
// можно всегда
export const levelCap = (grade: Grade): number => (grade === 'unique' ? 22 : 17);
export const levelSum = (subs: Subs): number => Object.values(subs).reduce((n, v) => n + v, 0);
// правка сабстатов не срабатывает (false), если сумма уровней растёт и уходит выше предела; уменьшение — всегда
export const withinCap = (grade: Grade, from: Subs, to: Subs): boolean => {
  const sum = levelSum(to);
  return sum <= levelCap(grade) || sum <= levelSum(from);
};
export const MAX_LIT = 6;     // сегментов у сабстата в игре

// one substat in the game's words: the game's English name (never translated, owner 2026-10-25) and «+8.0%» / «+9» —
// the form's substat rows, «Надето» cards, the batch walk and «Надеть в игре» (features/gear/ui/pieceText gameSubs)
export function gameSub(idx: Index, k: string, n: number): { name: string; value: string } {
  const s = idx.SUB[k];
  const v = s ? s.step * n : 0;
  return { name: idx.D.statNames[k] ?? k, value: `+${s?.pct ? v.toFixed(1) + '%' : Math.round(v)}` };
}
