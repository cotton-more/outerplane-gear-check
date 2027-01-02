// Что с обучением у каждого компонента src/**/*.tsx (кроме src/tour и main.tsx), у которого нет своего Имя.tour.ts рядом.
// Ключ — путь от src/.
// Проверяет test/tour/tour.test.ts: новый компонент без записи и без .tour.ts — тест падает и говорит, что сделать.
//   core   — его функцию объясняет главный тур (src/tour/core.ts)
//   helper — служебный или понятен без объяснений: отдельной подсказки не нужно
//   todo   — игроку есть что подсказать, подсказка ещё не написана
// Причина — в комментарии: значения только латиницей (русский в src — только в i18n, test/i18n.test.ts).
export type Coverage = 'core' | 'helper' | 'todo';

export const COVERAGE: Record<string, Coverage> = {
  'app/App.tsx': 'helper',                             // корень: собирает экраны и шторки, своего на экране нет
  'app/shell/About.tsx': 'helper',                     // «О приложении» в «Ещё»: откуда данные, версия, лицензии
  'app/shell/Guide.tsx': 'core',                       // карточка первого запуска и Справка — отсюда начинается тур
  'app/shell/Header.tsx': 'helper',                    // вкладки на широком экране
  'app/shell/Switches.tsx': 'helper',                  // язык и значки в «Ещё»: подписи говорят сами за себя
  'app/shell/OnboardingStrips.tsx': 'helper',          // полосы «Появилось обучение» и «Что нового»: говорят сами за себя
  'screens/chars/BuildView.tsx': 'helper',             // билд из outerpedia в карточке: его объясняет подсказка карточки персонажа
  'screens/focus/BenchSheet.tsx': 'helper',           // «Разобрать скамейку»: opened from its button, whose tip explains it; plan and walk as in a batch
  'screens/chars/CharHead.tsx': 'helper',              // шапка героя: портрет, имя, тиры — только показ
  'screens/share/ShareCard.tsx': 'helper',            // карточка показа по ссылке: только просмотр, полоса сверху говорит сама; кнопку объясняет подсказка share
  'screens/eval/EvalPanel.tsx': 'core',                // форма: слот, грейд, сет или main, сетка
  'features/eval/form/ItemForm.tsx': 'core',          // the form below the slot row (EvalPanel; the trade's entry window reuses it)
  'screens/eval/VBar.tsx': 'core',                     // плашка вердикта на телефоне — шаг «Вердикт» главного тура (якорь verdict)
  'screens/eval/VerdictCard.tsx': 'core',              // карточка вердикта — шаг «Вердикт» главного тура (якорь verdict)
  'features/eval/form/EvalSettings.tsx': 'helper',     // настройки оценки: подписи говорят сами за себя
  'features/eval/form/ItemPicker.tsx': 'core',         // окно выбора Legendary по названию — шаг «сет или предмет»
  'features/eval/form/LevelAsk.tsx': 'core',           // окно уровня после нажатия в сетке — шаг «сетка»; очевидно само (владелец: в «Что нового» не нужно)
  'features/eval/form/MainPill.tsx': 'core',           // main on the form (weapon pill, accessory chip) — the core «pick» step
  'features/eval/form/RosterOnlyToggle.tsx': 'helper', // «Только мой ростер» — настройка оценки, подпись говорит сама
  'features/eval/form/SetPicker.tsx': 'core',          // окно сетов — шаг «сет»
  'features/gear/ui/EquipButton.tsx': 'helper',        // кнопка «Надеть»: её объясняют подсказки вердикта и тур «Экипировка»
  'features/gear/ui/VsChip.tsx': 'helper',             // чип исхода в «Сейчас на персонажах» и карточке вердикта: их подсказки его объясняют
  'features/gear/ui/pieceText.tsx': 'helper',          // подписи вещи в строках экипировки
  'features/gear/ui/Holders.tsx': 'helper',            // «Worn by: X / In the pool of: Y» under the verdict and in «Find a piece»: says itself what it is
  'screens/find/FindPiece.tsx': 'helper',               // «Find a piece» in More: its hint line says what to paste and what it looks for
  'screens/transistone/TransistoneSheet.tsx': 'helper',   // «Сделал Transistone»: the list tip names it; the sheet says by itself what to enter (HISTORY.md 0295)
  'screens/reforge/ReforgeSheet.tsx': 'helper',        // «Сделал Reforge»: its top line says what to enter; the list tip and the piece tip name it (HISTORY.md 0290)
  'features/gear/ui/PieceLevels.tsx': 'helper',        // the piece card's levels, moved out for the Reforge sheet — the piece tip explains them
  'screens/parked/ParkedList.tsx': 'helper',            // «Parked · N» in More: its top line says what to do (unlock in the game, Remove)
  'features/roster/BackupIO.tsx': 'helper',            // «Резервная копия» в «Ещё»: подпись говорит, что это
  'features/roster/CharBar.tsx': 'helper',             // панель над списком: поиск, фильтр, «Мои · Доодеть», «Обмен» — подписи говорят сами, звёздочку объясняет подсказка star
  'features/roster/CharFilterSheet.tsx': 'helper',     // шторка фильтра: стихии и классы кнопками, «Сбросить»
  'features/roster/CharTile.tsx': 'helper',            // плитка героя: её объясняют подсказки списка персонажей
  'shared/ui/AlphaMark.tsx': 'helper',                 // «альфа» next to a new feature's name: its hint says what it means
  'features/roster/HeroPicker.tsx': 'helper',          // hero list to pick one (trade, Team): the title line says what it is for
  'features/roster/RosterRemoveAsk.tsx': 'helper',     // окно «Убрать X из ростера?» при звезде героя с вещами: объясняет себя само
  'features/worn/Redress.tsx': 'helper',               // re-dress sheet from the Worn tab button: the gear tip explains it, rows name themselves
  'features/worn/WornBudget.tsx': 'helper',            // budget under the Worn heading: the wornBudget tip explains it
  'features/worn/CritSheet.tsx': 'helper',             // the hero's N from «Крит: 45%» on Worn: the wornCrit tip explains it, the sheet's text too
  'features/worn/EffSheet.tsx': 'helper',              // «Эфф для X» from «Эфф: ≈ 233» on Worn and from «Команда»: the wornEff tip explains it, the sheet's text too
  'features/worn/WornCard.tsx': 'helper',              // a worn piece as the game's card on Worn: explained by the wornTab tip, reads like the game
  'features/worn/WornSets.tsx': 'helper',              // sets and the T4 line under the chain on Worn: explained by the wornTab tip
  'game/hero/Stars.tsx': 'helper',                     // transcend stars and the hero's level: card and Team; the heroStars tip explains them
  'features/team/ui/TeamSlots.tsx': 'helper',          // the four Team spots: explained by the Team tip
  'features/team/ui/TeamReport.tsx': 'helper',
  'features/team/ui/TeamPicker.tsx': 'helper',         // the hero sheet of a spot: who fits the team first — section titles explain it         // the Team report: explained by the Team tip
  'features/boss/ui/BossSheet.tsx': 'helper',          // the boss sheet: opened from the boss slot, the teamBoss tip explains it
  'features/boss/ui/BossFace.tsx': 'helper',           // the boss's portrait: only shown, inside the slot, the sheet and the plan
  'features/boss/ui/GuideChoice.tsx': 'helper',        // «Какую команду из гайда?»: opened by «Собрать из гайда» (teamBoss tip)
  'features/trade/ui/TradeWalk.tsx': 'helper',         // the trade walk inside the trade sheets: the trade tips explain it
  'features/trade/ui/EntrySheet.tsx': 'helper',        // the entry window of an empty slot in the walk: the trade tip names «Ввести»
  'features/trade/ui/OrderSheet.tsx': 'helper',        // hero's order in the trade sheet: the trade tip explains the sheet
  'features/trade/ui/PieceRow.tsx': 'helper',          // a piece as the trade walk draws it
  'features/batch/ui/BatchStrip.tsx': 'helper',        // batch strip over the form: the batch tip explains the mode
  'features/batch/ui/BatchMarks.tsx': 'helper',        // «E» and the lock next to «Add»: Help and the wiki explain them, the batch tip the mode
  'features/batch/ui/BatchList.tsx': 'helper',         // pieces of the batch: the batch tip explains the mode
  'features/batch/ui/BatchPlan.tsx': 'helper',         // the batch plan: its lines say what to do, the batch tip explains the mode
  'features/batch/ui/BatchPanel.tsx': 'helper',        // list or plan in the sheet / column: the batch tip explains the mode
  'features/batch/ui/NopeNote.tsx': 'helper',          // why a dismantled piece goes: two quiet lines in the plan row / walk step, the batch tip names the plan
  'features/batch/ui/BatchWalk.tsx': 'helper',         // the step-by-step walk: its steps say what to do, the batch tip (rev 2) names it
  'game/hero/HeroFace.tsx': 'helper',                  // портрет героя
  'game/hero/HeroName.tsx': 'helper',                  // имя героя одной строкой: приставка режется первой
  'game/hero/HeroTag.tsx': 'helper',                   // hero to find in the game: class icon + element colour
  'game/icons/Img.tsx': 'helper',                      // картинки и значки
  'game/item/SubLevels.tsx': 'helper',                 // кнопки уровня сабстата и строка предела: их объясняют подсказки формы и карточки вещи
  'game/item/SubToken.tsx': 'helper',                  // сабстат вещи чипом в строках экипировки
  'shared/ui/AskSheet.tsx': 'helper',                  // окно-вопрос с «Да» и «Отмена»
  'shared/ui/CloseButton.tsx': 'helper',               // кнопка ✕
  'shared/ui/CodeBox.tsx': 'helper',                   // поле кода для переноса: подпись говорит, что это
  'shared/ui/Expand.tsx': 'helper',                    // строка, раскрывающаяся на месте («Ещё»)
  'shared/ui/FilterChips.tsx': 'helper',               // фильтр кнопками
  'shared/ui/Notice.tsx': 'helper',                    // плашка с одной кнопкой
  'shared/ui/RadioRow.tsx': 'helper',                  // строка-радио в шторке выбора: учат шторки, где она стоит
  'shared/ui/Rich.tsx': 'helper',                      // жирный текст в фразах
  'shared/ui/SegSwitch.tsx': 'helper',                 // переключатель сегментами
  'shared/ui/Sheet.tsx': 'helper',                     // шторка для окон
  'shared/ui/Toast.tsx': 'helper',                     // сообщение внизу с «Вернуть»: его текст говорит сам за себя
  'shared/ui/Toggle.tsx': 'helper',                    // галочка с подписью
};
