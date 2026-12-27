// Якоря обучения: элементы, на которые показывает шаг, помечены data-tour. Одно имя можно повесить на несколько
// вариантов раскладки (кнопка «Следующий» — внизу на телефоне и под формой на ПК): берётся первый видимый.
export const ANCHORS = [
  'slot', 'grade', 'pick', 'item', 'sets', 'grid', 'rows', 'subpick', 'verdict', 'next', // главный тур
  'star', 'maincell', 'fourth', 'submove', 'chain', 'code', 'btabs', 'prio', // подсказки модулей
  'tryon', 'gequip', 'gslots', 'gpiece', 'vs', 'bgear', // экипировка: тур и подсказки
  'pool', // вкладка «Пул» в карточке героя
  'wtab', // вкладка «Надето» в карточке героя
  'wchain', // the chain with segment sums on «Надето»
  'wbudget', // the «Надето» heading that opens into stats, sets and passive
  'wcrit', // «Крит: 45%» under the chain on «Надето»
  'weff', // «Эфф: ≈ 233» under the crit line on «Надето» (HISTORY.md 0200-boss stage D)
  'wpow', // «Сила ≈ 36 000» under the EFF line on «Надето» (HISTORY.md 0330)
  'hstars', // six stars before «Attacker · DPS» in the card header
  'pin', // «Закрепить набор» / «Закреплено: …» в карточке героя
  'fusion', // пометка «заменён Core Fusion X» на плитке X
  'bt', // T0…T4 рядом с сетом брони: Breakthrough вещи
  'trade', // «К обмену ▸» в карточке персонажа
  'batch', // «Партия»: next to «Следующий» on a wide screen, in «Ещё» on a phone
  'bcheck', // «Проверь в игре» above the batch plan (owner 2026-11-28)
  'bsure', // «Разобрать · точно…» on the form during a batch: under the form (wide), in the bottom bar (phone) (owner 2026-11-30)
  'share', // «Поделиться» во вкладке «Надето»
  'team', // the four spots on «Команда»
  'teamBoss', // the boss slot beside the team on «Команда» (HISTORY.md 0206)
  'teamTurn', // the turn plan under the team: «Ход против босса» / without a boss «Порядок хода» (HISTORY.md 0200-boss E1, 0206)
  'teamTrade', // «Подобрать вещи» under the team (HISTORY.md 0200-boss E2)
  'more', // «Ещё»: ☰ на нижней плашке (телефон) и ⋯ в шапке (ПК)
  'ingame', // «Надеть в игре»: the list under the form (wide screen) or the ☰ badge on the bottom bar (phone, VBar `.vb-ig`) (HISTORY.md 0230)
  'stash', // «Отложить для X» под карточкой вердикта и в строке героя
  'reforge', // «Reforge»: the list in «Ещё» (HISTORY.md 0290)
  'transistone', // «Transistone»: the list in «Ещё» (HISTORY.md 0295)
  'levels', // the «ЯДРО · 12» heading of «Мои» (focus levels, HISTORY.md 0150)
  'level', // the level pill in the hero card
  'advice', // the advice block above «Мои»'s groups
  'bench', // «Разобрать скамейку» in the bench group's heading
] as const;
export type Anchor = (typeof ANCHORS)[number];

// <div {...tour('grid')}> — опечатку в имени поймает TypeScript
export const tour = (a: Anchor) => ({ 'data-tour': a });

// Кнопка внутри якоря, на которую показывает шаг на примере: 'slot:armor' — [data-tour="slot"] [data-tour-item="armor"]
export type Pin = `${Anchor}:${string}`;
export const tourItem = (key: string) => ({ 'data-tour-item': key });
// 'pick:*' — сам якорь целиком
export const pinSelector = (p: Pin) => {
  const i = p.indexOf(':'), key = p.slice(i + 1);
  const a = `[data-tour="${p.slice(0, i)}"]`;
  return key === '*' ? a : `${a} [data-tour-item="${key.replace(/["\\]/g, "\\$&")}"]`;
};
