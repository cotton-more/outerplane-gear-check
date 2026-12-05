// Focus levels on the page (HISTORY.md 0150 stage E): what «Мои», the card and the advice show, and the player's moves —
// a level from the card's sheet, «В ядро» / «Убрать из ядра» from an advice line, «Оставить как есть». Moves are saved in
// GearStore.focus (features/gear/model setFocus) with a message and «Вернуть». Composed here: the advice's «её вещи нужнее X»
// is a batch plan (features/batch/bench wantsOf), and the batch sits above focus.
import { useMemo, useState } from 'react';
import type { Ctx } from '@/game/context';
import type { Texts } from '@/i18n';
import { setFocus, type GearStore } from '@/features/gear/model/gear';
import type { GearApi } from '@/features/gear/store/useGear';
import type { GearMsg } from '@/features/gear/ui/gearMsg';
import { dropsIfCore, levelsOf, swapOut, type HeroLevel, type Level, type LevelInput, type Levels } from '@/features/focus/levels';
import { adviceOf, quieten, readQuiet, writeQuiet, type Advice } from '@/features/focus/advice';
import { wantsOf } from '@/features/batch/bench';

export interface FocusUi {
  // the levels as shown: null — hidden (no roster scope, touring); `known` false — no guide data (a note, no groups)
  levels: Levels | null;
  of: (id: string) => HeroLevel | undefined;
  autoOf: (id: string) => Level; // the level she would have with her own manual entry removed
  advice: Advice[];
  // moving her into the core: who drops ([] — nobody), or `{ swap }` — every place is a hand pick, she comes in instead of him
  intoCore: (id: string) => { drops: string[] } | { swap: string };
  move: (id: string, level: Level | null) => void; // null — back to automatic
  toCore: (id: string) => void;                     // «В ядро»: with the swap when the core is all hand picks
  quiet: (key: string) => void;                     // «Оставить как есть»
}

export function useFocus({ ctx, inp, levels, gear, t, say, persist }: {
  ctx: Ctx; inp: LevelInput | null; levels: Levels | null; gear: GearApi; t: Texts; say: (m: GearMsg) => void; persist: boolean;
}): FocusUi {
  const [quietKeys, setQuietKeys] = useState(readQuiet);
  const name = (id: string) => ctx.idx.CHAR[id]?.name ?? id;
  const lvName = (l: Level) => t.focus.level[l];
  // who'd use a weak core hero's pieces: a small plan over hers only (a weak line is a hand pick — rare)
  const advice = useMemo(() => (levels?.known ? adviceOf(levels, quietKeys, (id) => wantsOf(ctx, gear.store, id)) : []),
    [levels, quietKeys, ctx, gear.store]);
  const intoCore = (id: string): { drops: string[] } | { swap: string } => {
    if (!inp) return { drops: [] };
    const d = dropsIfCore(inp, id);
    if (d) return { drops: d };
    return { swap: swapOut(inp) ?? '' };
  };
  // one write and its message: the level now, and who dropped out of the core
  const write = (next: GearStore, id: string, text: string) => {
    const was = gear.store.focus;
    const before = new Set(levels?.core ?? []);
    gear.set(next);
    const after = inp ? new Set(levelsAfter(inp, next.focus ?? {})) : before;
    const out = [...before].filter((h) => !after.has(h) && h !== id).map(name);
    say({ text, note: out.length ? t.focus.dropped(out) : '', tab: 'chars', undo: (x) => withManual(x, was) });
  };
  const autoOf = (id: string): Level => {
    if (!inp) return levels?.of.get(id)?.auto ?? 'situ';
    const { [id]: _own, ...rest } = inp.manual;
    return levelsOf({ ...inp, manual: rest }).of.get(id)?.level ?? 'situ';
  };
  const move = (id: string, level: Level | null) => {
    const next = setFocus(gear.store, id, level);
    if (next === gear.store) return;
    if (level) { write(next, id, t.focus.moved(name(id), lvName(level))); return; }
    write(next, id, t.focus.movedAuto(name(id), lvName(autoOf(id))));
  };
  return {
    levels,
    of: (id) => levels?.of.get(id),
    autoOf,
    advice,
    intoCore,
    move,
    toCore: (id) => {
      const how = intoCore(id);
      // the swap: the hand pick goes back to automatic (no free place — she stays out), the new one comes in
      const base = 'swap' in how && how.swap ? setFocus(gear.store, how.swap, null) : gear.store;
      const next = setFocus(base, id, 'core');
      if (next !== gear.store) write(next, id, t.focus.moved(name(id), lvName('core')));
    },
    quiet: (key) => {
      const next = quieten(quietKeys, key);
      setQuietKeys(next);
      if (persist) writeQuiet(next);
    },
  };
}

// the core after a move (for the message): the same levels with the new manual entries
const levelsAfter = (inp: LevelInput, manual: Readonly<Record<string, Level>>) => levelsOf({ ...inp, manual }).core;

// «Вернуть»: only the manual levels go back — anything else changed since stays
function withManual(st: GearStore, focus: GearStore['focus']): GearStore {
  const next: GearStore = { ...st, focus };
  if (!focus || !Object.keys(focus).length) delete next.focus;
  return next;
}
