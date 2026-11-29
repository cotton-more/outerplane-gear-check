import { useEffect, useState } from 'react';
import { fineHover } from '@/shared/layout/useLayout';

// The search of a picker sheet (ItemPicker, SetPicker). It gets focus only with a mouse and keyboard (fineHover): on a
// phone the on-screen keyboard would cover most of the sheet in split screen. Typing that leaves exactly one option picks
// it, as if it were tapped: first it lights up (motion.css m-pick, `soon`), then after SOON ms it is picked (owner: 300 ms
// was too short to notice) — an instant pick looks like a glitch. Typing on cancels it (setSoon with the new single one or null).
export const SOON = 750;

export function useTypePick(onPick: (key: string) => void) {
  const [focus] = useState(fineHover);
  const [soon, setSoon] = useState<string | null>(null);
  useEffect(() => {
    if (!soon) return;
    const id = setTimeout(() => onPick(soon), SOON);
    return () => clearTimeout(id);
  }, [soon]); // eslint-disable-line react-hooks/exhaustive-deps
  return { focus, soon, setSoon };
}
