// «Ещё» — одна шторка и на телефоне (кнопка ☰ на нижней плашке), и на ПК (кнопка ⋯ в шапке).
// Сверху вниз: переходы (только на узком экране: ★ Персонажи, «Доодеть · N», «Обмен для команды»); уведомления, пока
// актуальны (новая версия, установка, подсказка для iPhone); «Ввести код», «Найти вещь», «Припаркованные · N» (only when N > 0), «Справка», «Обучение»; «Настройки» (только мои,
// «Оценка» со сводкой, язык, значки); «Данные» («Резервная копия» и «О приложении» раскрываются на месте); последней строкой —
// обязательная фраза VA Games: не спрятана в «О приложении», но и не прибита к низу — в разделённом экране шторка низкая.
// Нажатие на переход или действие закрывает шторку и выполняет его.
import { useState, type Dispatch } from 'react';
import { useT, type Lang } from '@/i18n';
import { AlphaMark } from '@/shared/ui/AlphaMark';
import type { Action, AppState } from '@/app/appState';
import { EvalSettings } from '@/features/eval/form/EvalSettings';
import { RosterOnlyToggle } from '@/features/eval/form/RosterOnlyToggle';
import type { GearApi } from '@/features/gear/store/useGear';
import { BackupIO } from '@/features/roster/BackupIO';
import type { RosterApi } from '@/features/roster/useRoster';
import { Expand } from '@/shared/ui/Expand';
import { Notice } from '@/shared/ui/Notice';
import { Sheet } from '@/shared/ui/Sheet';
import { BatchButton } from '@/features/batch/ui/BatchButton';
import { About } from './About';
import type { InstallInfo } from './Guide';
import { IconSwitch, LangSwitch } from './Switches';

export function More({ s, dispatch, rosterSize, todressN, ingameN = 0, onIngame, parkedN, reforgeN = 0, transistoneN = 0, news, narrow, touring, rosterApi, gear, onBackup, lang, onLang, gameIcons, onIcons, install, onAppUpdate,
  onClose, onChars, onTodress, onTeam, onCode, onFind, onParked, onReforge, onTransistone, onHelp, onTour, onBatch }: {
  s: AppState; dispatch: Dispatch<Action>; rosterSize: number; todressN: number; news: boolean;
  ingameN?: number;                      // «Надеть в игре»: lines owed; the row only on a phone and only when > 0
  parkedN: number;                       // parked pieces (screens/parked): the item only when there are some
  transistoneN?: number;                 // «Transistone» rows (screens/transistone, HISTORY.md 0295): the item only when there are some
  reforgeN?: number;                     // «Reforge» rows (screens/reforge, HISTORY.md 0290): the item only when there are some
  narrow: boolean;                       // телефон: сверху переходы (на ПК вкладки в шапке)
  touring: boolean;                      // идёт обучение: вместо поля копии — пояснение (на странице пример, не вещи игрока)
  rosterApi: RosterApi; gear: GearApi; onBackup: (text: string) => string;
  lang: Lang; onLang: (l: Lang) => void; gameIcons: boolean; onIcons: (game: boolean) => void;
  install: InstallInfo; onAppUpdate?: () => void;
  onClose: () => void; onChars: () => void; onTodress: () => void; onTeam: () => void; onCode: () => void; onHelp: () => void; onTour: () => void;
  onFind?: () => void;                   // «Найти вещь» (screens/find); not during a tutorial — its gear is an example
  onParked?: () => void;                 // «Припаркованные» (screens/parked); not during a tutorial or with a newer tab's gear
  onTransistone?: () => void;            // «Transistone» (screens/transistone); not during a tutorial or with a newer tab's gear
  onReforge?: () => void;                // «Reforge» (screens/reforge); not during a tutorial or with a newer tab's gear
  onIngame?: () => void;                 // «Надеть в игре» (features/ingame): the full-height sheet
  onBatch?: () => void;                  // «Партия» (features/batch) — on a phone here, on a wide screen next to «Следующий»
}) {
  const t = useT();
  const [backupOpen, setBackupOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const go = (f: () => void) => () => { onClose(); f(); };
  return (
    <Sheet title={t.ui.more} onClose={onClose}>
      <div className="more">
        {narrow && ingameN > 0 && onIngame && (
          <button type="button" className="btn more-ig" onClick={go(onIngame)}><span>{t.ingame.title(ingameN)}</span><span className="more-ig-go" aria-hidden="true">▸</span></button>
        )}
        {narrow && (
          <div className="more-nav">
            <button type="button" className="btn" onClick={go(onChars)}>
              {rosterSize ? <><span className="vb-star">★</span> {t.ui.tabChars} {rosterSize}</> : `☆ ${t.ui.tabChars}`}
            </button>
            <button type="button" className="btn" onClick={go(onTodress)}>{t.ui.menuBare(todressN)}</button>
            <button type="button" className="btn" onClick={go(onTeam)}>{t.team.tab} <AlphaMark /></button>
            {onBatch && <BatchButton onStart={go(onBatch)} />}
          </div>
        )}
        {(onAppUpdate || install.canInstall || install.ios) && (
          <div className="more-notes">
            {onAppUpdate && <Notice text={t.ui.updateReady} action={t.ui.updateAction} onAction={onAppUpdate} />}
            {install.canInstall && <Notice text={t.ui.canInstall} action={t.ui.installApp} onAction={install.onInstall} />}
            {install.ios && <p className="more-ios small muted">{t.ui.iosMore}</p>}
          </div>
        )}
        <div className="more-acts">
          <button type="button" className="btn" onClick={go(onCode)}>{t.ui.enterCode}</button>
          {onFind && <button type="button" className="btn" onClick={go(onFind)}>{t.ui.findPiece}</button>}
          {onParked && parkedN > 0 && <button type="button" className="btn" onClick={go(onParked)}>{t.ui.parkedMenu(parkedN)}</button>}
          {onReforge && reforgeN > 0 && <button type="button" className="btn" onClick={go(onReforge)}>{t.reforge.menu(reforgeN)}</button>}
          {onTransistone && transistoneN > 0 && <button type="button" className="btn" onClick={go(onTransistone)}>{t.transistone.menu(transistoneN)}</button>}
          <button type="button" className={news ? 'btn has-news' : 'btn'} onClick={go(onHelp)}>{t.ui.help}</button>
          <button type="button" className="btn" onClick={go(onTour)}>{t.tour.start}</button>
        </div>
        <section className="more-group" aria-label={t.ui.moreSettings}>
          <h4>{t.ui.moreSettings}</h4>
          <RosterOnlyToggle id="menu-roster" s={s} dispatch={dispatch} rosterSize={rosterSize} />
          <EvalSettings s={s} dispatch={dispatch} />
          <LangSwitch lang={lang} onLang={onLang} />
          <IconSwitch game={gameIcons} onChange={onIcons} />
        </section>
        <section className="more-group" aria-label={t.ui.moreData}>
          <h4>{t.ui.moreData}</h4>
          <Expand id="more-backup" title={t.ui.backup} open={backupOpen} onToggle={setBackupOpen}>
            {touring
              ? <p className="small muted">{t.ui.gearCodeTour}</p>
              : <BackupIO rosterApi={rosterApi} gear={gear} onBackup={onBackup} onDone={onClose} />}
          </Expand>
          <Expand id="more-about" title={t.ui.about} open={aboutOpen} onToggle={setAboutOpen}>
            <About lang={lang} appUpdate={!!onAppUpdate} />
          </Expand>
        </section>
        <p className="more-rights">{t.ui.rights}</p>
      </div>
    </Sheet>
  );
}
