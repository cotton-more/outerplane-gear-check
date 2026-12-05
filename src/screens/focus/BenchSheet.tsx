// «Разобрать скамейку» (HISTORY.md 0150 stage E, MODEL.md §17 item 6): the bench heroes' pieces as one batch plan, then
// the walk — the same components as «Партия» (BatchCheck «Проверь в игре», BatchPlan with «Не брать», BatchWalk with
// ticks). The plan (features/batch/bench benchPlan) takes ~1 s on a laptop, seconds on a phone: it is computed once per
// action — on opening, after «Не брать», when the gear changes — with «Считаю план…» meanwhile, never on every render.
// The walk's state («Не брать», ticks, plan or walk) is kept in 'ogc.benchWalk' until «Записать план».
// «Записать план» writes the plan made on the current store; the message's «Вернуть» undoes its operations (dropBack
// included: the bench pieces go back to their heroes as they were).
import { useEffect, useMemo, useState } from 'react';
import type { Ctx } from '@/game/context';
import { useT } from '@/i18n';
import { storage } from '@/shared/storage';
import { Sheet } from '@/shared/ui/Sheet';
import type { GearApi } from '@/features/gear/store/useGear';
import type { GearStore } from '@/features/gear/model/gear';
import type { GearMsg } from '@/features/gear/ui/gearMsg';
import type { PoolView } from '@/features/gear/pool';
import { benchPieces, benchPlan, benchTouchedOf, type BenchPlan } from '@/features/batch/bench';
import { skipKey, undoPlan } from '@/features/batch/plan';
import { walkOf, type Where } from '@/features/batch/walk';
import { touchedOf } from '@/features/batch/check';
import { BatchCheck } from '@/features/batch/ui/BatchCheck';
import { BatchPlan } from '@/features/batch/ui/BatchPlan';
import { BatchWalk } from '@/features/batch/ui/BatchWalk';
import { entriesSig, keepSaved, walkSig, type BenchSig } from './benchSig';

const KEY = 'benchWalk';
interface Saved { skip: string[]; done: string[]; walk: boolean; sig?: BenchSig }
const EMPTY: Saved = { skip: [], done: [], walk: false };
const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((k): k is string => typeof k === 'string') : []);
const read = (): Saved => {
  const x = storage.get<Partial<Saved> | null>(KEY, null);
  if (!x || typeof x !== 'object') return EMPTY;
  const s = x.sig;
  const rec = (m: unknown): Record<string, string> | null => (m && typeof m === 'object' && !Array.isArray(m)
    ? Object.fromEntries(Object.entries(m).filter((e): e is [string, string] => typeof e[1] === 'string')) : null);
  // an old sig (strings, not maps) counts as absent
  const sig = s && rec(s.entries) && rec(s.walk) ? { entries: rec(s.entries)!, walk: rec(s.walk)! } : undefined;
  return { skip: strings(x.skip), done: strings(x.done), walk: x.walk === true, ...(sig ? { sig } : {}) };
};

// the plan made on a store: computed after the busy state is painted; null — still busy (a new store or «Не брать»)
function usePlanned(ctx: Ctx, gear: GearApi, skip: readonly string[]): BenchPlan | null {
  const [got, setGot] = useState<{ bp: BenchPlan; ctx: Ctx; st: GearStore; key: string } | null>(null);
  const key = skip.join('\n');
  useEffect(() => {
    let off = false;
    // two frames: the «Считаю план…» line reaches the screen before the main thread is busy
    const a = requestAnimationFrame(() => requestAnimationFrame(() => {
      if (!off) setGot({ bp: benchPlan(ctx, gear.store, new Set(skip)), ctx, st: gear.store, key });
    }));
    return () => { off = true; cancelAnimationFrame(a); };
  }, [ctx, gear.store, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return got && got.ctx === ctx && got.st === gear.store && got.key === key ? got.bp : null;
}

export function BenchSheet({ ctx, gear, view, persist, say, onHero, onClose }: {
  ctx: Ctx; gear: GearApi; view: PoolView; persist: boolean; say: (m: GearMsg) => void; onHero: (id: string) => void; onClose: () => void;
}) {
  const t = useT();
  const [saved, setSaved] = useState(read);
  const save = (next: Saved) => { setSaved(next); if (persist) storage.set(KEY, next); };
  const bp = usePlanned(ctx, gear, saved.skip);
  const all = useMemo(() => benchPieces(ctx, gear.store).length, [ctx, gear.store]);
  // an entry of the walk: the bench hero's piece, still on her in the game or set aside (locked)
  const walk = useMemo(() => bp && walkOf(bp.plan, (n): Exclude<Where, { n: number }> | null => {
    const b = bp.from.get(n);
    const c = b && ctx.idx.CHAR[b.c];
    return b && c ? { off: b.piece, c, was: b.worn ? 'on' : 'stash' } : null;
  }), [bp, ctx]);
  const touched = useMemo(() => (bp ? touchedOf(bp.plan) : []), [bp]);
  const benchTouched = useMemo(() => (bp ? benchTouchedOf(ctx, bp.from) : []), [bp, ctx]);
  // the saved ticks and «Не брать» are for the plan they were made on (review 0153 S2): another plan — they are dropped
  const [changed, setChanged] = useState(0);
  useEffect(() => {
    if (!bp || !walk) return;
    const sig: BenchSig = { entries: entriesSig(bp.from), walk: walkSig(walk.steps, bp.from) };
    const was = saved.sig;
    if (!was) { save({ ...saved, sig }); return; }
    const k = keepSaved(was, sig, saved.skip, saved.done);
    if (!k.lost && JSON.stringify(was) === JSON.stringify(sig)) return;
    save({ ...saved, skip: k.skip, done: k.done, sig });
    if (k.lost) setChanged((n) => n + k.lost);
  }, [bp, walk]); // eslint-disable-line react-hooks/exhaustive-deps
  const keys = new Set(walk?.steps.map((s) => s.key) ?? []);
  const title = saved.walk && walk && bp?.from.size ? t.batch.walkTitle(saved.done.filter((k) => keys.has(k)).length, walk.steps.length) : t.focus.benchTitle;
  const record = () => {
    if (!bp) return;
    const p = bp.plan;
    gear.set(p.st);
    save(EMPTY);
    if (persist) storage.set(KEY, null);
    onClose();
    say({ text: t.focus.benchRecorded(p.counts.wear, p.counts.keep), note: '', tab: 'chars', undo: (x) => undoPlan(x, p) });
  };
  const stay = bp ? all - bp.from.size : 0; // bench Legendary nobody takes: they stay with their heroes
  return (
    <Sheet title={title} onClose={onClose} className="vdrawer batch-sheet batch-full bench-sheet">
      {!bp || !walk ? <p className="bench-busy" role="status">{t.focus.benchBusy}</p> : bp.from.size === 0 ? (
        stay > 0 ? <p className="muted small bench-stay">{t.focus.benchStay(stay)}</p> : null
      ) : saved.walk ? (
        <>
          {changed > 0 && <p className="muted small bench-stay bench-changed" role="status">{t.focus.benchChanged(changed)}</p>}
          <button type="button" className="linkbtn batch-back hit" onClick={() => save({ ...saved, walk: false })}>{t.focus.benchBack}</button>
          <BatchWalk ctx={ctx} done={saved.done} plan={bp.plan} walk={walk} note={t.batch.benchNote}
            onTick={(k) => save({ ...saved, done: saved.done.includes(k) ? saved.done.filter((x) => x !== k) : [...saved.done, k] })} onDone={record} />
        </>
      ) : (
        <>
          {changed > 0 && <p className="muted small bench-stay bench-changed" role="status">{t.focus.benchChanged(changed)}</p>}
          {stay > 0 && <p className="muted small bench-stay">{t.focus.benchStay(stay)}</p>}
          <BatchCheck ctx={ctx} store={gear.store} view={view} touched={touched} onHero={onHero} />
          <BatchCheck ctx={ctx} store={gear.store} view={view} touched={benchTouched} onHero={onHero} title={t.focus.benchCheck} anchor={false} />
          <BatchPlan ctx={ctx} plan={bp.plan} onSkip={(line, hero) => save({ ...saved, skip: [...saved.skip, skipKey(line, hero)] })}
            onGive={() => {}} onTwin={() => {}} onWalk={() => save({ ...saved, walk: true })}
            whose={(n) => { const b = bp.from.get(n); const c = b && ctx.idx.CHAR[b.c]; return b && c ? { c, worn: b.worn } : null; }} />
        </>
      )}
    </Sheet>
  );
}
