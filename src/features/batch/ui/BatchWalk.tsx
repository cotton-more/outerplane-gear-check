// «Обход» (MODEL.md §8 item 7): the plan as steps to do in the game, four stages by game screen; each step has
// a ✓ (saved in the batch: the walk survives a reload). A piece the batch has no number for is named by its description.
// At the end — «Всё сделано — Записать план» with the same confirm as on the plan.
import { useMemo, useState, type ReactNode } from 'react';
import type { Char } from '@/game/data/types';
import type { ItemInput } from '@/game/item/item';
import { withHero } from '@/game/hero/HeroTag';
import { HeroFace } from '@/game/hero/HeroFace';
import type { Ctx } from '@/game/context';
import { isArmor } from '@/game/data';
import { useT, type Texts } from '@/i18n';
import { subsText } from '@/game/text';
import { AskSheet } from '@/shared/ui/AskSheet';
import { Toggle } from '@/shared/ui/Toggle';
import type { Plan } from '@/features/batch/plan';
import type { Feed, Kept, Step, Walk, Where } from '@/features/batch/walk';
import { hasWhy, whyOf, type Why } from '@/features/batch/why';
import { gameSub } from '@/game/item/subs';
import { partText } from '@/game/set/setName';
import { batchCaption, capLine, gameSubs, gradeTone, itemCaption, Painted, tierMark } from '@/features/gear/ui/pieceText';
import { formPiece } from '@/features/gear/verdict';
import { inputOfPiece } from '@/features/batch/plan';
import { SubToken } from '@/game/item/SubToken';
import { waitText, withItem, withWait } from './BatchPlan';
import { NopeNote } from './NopeNote';

// the caption line of a taken-off or set-aside piece: «Noblewoman's Guile · HP%», «Steel Sword · ATK% · T4» (Q4); armor —
// its set, «Speed Set» (it can be of any set, owner 2026-11-29); a piece of the batch has its caption in the title
// exact — a feed line: the piece's own T goes into the Breakthrough with it, so T1–T4 are named (owner 2026-12-26; elsewhere T4 only)
const capOf = (ctx: Ctx, t: Texts, x: ItemInput, exact = false): string => capLine(t, ctx.idx, formPiece(x), exact);

// what a lock step locks, under its row and place: a weapon or accessory by its caption, armor by its slot — «Шлем»,
// «Броня · T4» (owner 2026-11-28: six lock steps of one set read as six of a kind; the reserve line names the slot too late)
const lockCap = (ctx: Ctx, t: Texts, x: ItemInput): string => {
  const c = batchCaption(t, ctx.idx, formPiece(x));
  return isArmor(x.slot) ? c.charAt(0).toUpperCase() + c.slice(1) : c;
};

// a piece with no position, described once (no number to name it by): «Снятый шлем Caren — Speed Set (SPD 1, …)»,
// «Отложенный шлем Caren — Speed Set (…)», «Снятое оружие Delta — Noblewoman's Guile · HP% (SPD 2, …)»
const desc = (ctx: Ctx, t: Texts, w: Exclude<Where, { n: number }>, exact = false): string => {
  const what = capOf(ctx, t, inputOfPiece(w.off), exact);
  if (w.was === 'on') return t.batch.offOn(w.off.slot, w.c.name, subsText(w.off.lit), what);
  return w.was === 'stash' ? t.batch.offStash(w.off.slot, w.c.name, subsText(w.off.lit), what) : `${t.batch.off(w.off.slot, w.c.name, what)} (${subsText(w.off.lit)})`;
};

// the caption inside such a description, to colour it in a step's title
const paintOf = (ctx: Ctx, t: Texts, w: Exclude<Where, { n: number }>) => ({ what: capOf(ctx, t, inputOfPiece(w.off)), grade: w.off.grade });

// the same as a line of its own (the feed, the dismantle): the item's name and main in the grade's colour, like a PieceLine
// (owner 2026-10-10: «Снятый аксессуар Luna — Steel Necklace · HP%» — the item didn't stand out)
function DescLine({ ctx, t, w, feed }: { ctx: Ctx; t: Texts; w: Exclude<Where, { n: number }>; feed?: boolean }) {
  return <Painted text={desc(ctx, t, w, feed)} what={capOf(ctx, t, inputOfPiece(w.off), feed)} grade={w.off.grade} />;
}

// a step: its title (with the hero to find, tagged), the piece's caption in the title in the grade's colour (`paint`: an
// equip or a lock of a piece of the batch; a taken-off or set-aside piece described in the title), the caption line of a
// weapon or accessory, for whom the kept piece stays, lines under it, and — for an equip and a lock — the substats as a
// column, line for line as the game's middle panel shows them (owner 2026-10-08); an equip's own Breakthrough under them
// (`then`, owner 2026-11-28)
interface StepText { title: string; hero: Char | null; paint?: { what: string; grade: ItemInput['grade'] }; cap?: string; grade?: ItemInput['grade']; kept?: { text: string; c: Char | null; x: ItemInput }; more: ReactNode[]; subs?: string[]; bt?: Bt; then?: Then; off?: ReactNode; lockFirst?: ReactNode }
// the Breakthrough right after an equip: the pips, the set-aside ones to unlock, the feed piece by piece
interface Then { from: number | null; to: number | null; steps: number; unlock: number; takeOff: number; mats: ReactNode[] }
// a Breakthrough step (owner 2026-10-10, «target card + pips»): the target as a card — its item, all its substats and its
// tiers: the T it has as filled pips, the ones this feed adds in the gain colour, «T1 → T3» (HISTORY.md 0270). A «T?»
// target (an old record) has no start: only the added pips, «+2», or «T4» when the feed reaches it — and the feed hanging
// under it
interface Bt { piece: ItemInput; steps: number; from: number | null; to: number | null; mats: ReactNode[] }

const Chips = ({ x, tier }: { x: ItemInput; tier?: string }) => <span className="bt-chips">{tier && <b className="bt-t">{tier}</b>}{Object.entries(x.subs).map(([k, v]) => <SubToken key={k} stat={k} lit={v} />)}</span>;
// a piece of the feed: the item in the grade's colour (a weapon or accessory), then its substats as chips. Its own T goes into the
// Breakthrough with it (owner 2026-12-26), so T1–T4 are named: after the item's caption, for armor first among the chips
function MatLine({ ctx, x }: { ctx: Ctx; x: ItemInput }) {
  const armor = isArmor(x.slot);
  return <>{!armor && <span className={`gname ${gradeTone(x.grade)}`}>{itemCaption(ctx.idx, x)}{tierMark(x.bt, true)}</span>}<Chips x={x} tier={armor && x.bt ? `T${x.bt}` : undefined} /></>;
}
function Pips({ bt }: { bt: Pick<Bt, 'from' | 'to' | 'steps'> }) {
  const from = bt.from ?? 0, upTo = bt.to ?? Math.min(4, bt.steps);
  const to = bt.from !== null ? `T${bt.from} → T${upTo}` : upTo >= 4 ? 'T4' : `+${upTo}`;
  return <span className="bt-pips" aria-label={to}>{[1, 2, 3, 4].map((k) => <i key={k} className={k <= from ? 'have' : k <= upTo ? 'gain' : ''} />)}{to}</span>;
}
// an equip's own Breakthrough (owner 2026-11-28): «Затем Breakthrough» with the pips, then the feed — these pieces, not «any»
function ThenBt({ t, then }: { t: Texts; then: Then }) {
  return (
    <span className="bt-then">
      <span className="bt-top"><b>{t.batch.btThen}</b><Pips bt={then} /></span>
      {then.unlock > 0 && <span className="bstep-m">{t.batch.btUnlock(then.unlock)}</span>}
      {then.takeOff > 0 && <span className="bstep-m">{t.batch.takeOff(then.takeOff)}</span>}
      <span className="bt-feed" aria-label={t.batch.btFeed}>
        {then.mats.map((m, i) => <span key={i} className="bt-mat">{m}</span>)}
      </span>
    </span>
  );
}
function BtCard({ ctx, t, bt }: { ctx: Ctx; t: Texts; bt: Bt }) {
  const x = bt.piece;
  const pips = <Pips bt={bt} />;
  // armor has no item to name (the title says the slot): the pips go at the end of the substats' line
  return (
    <>
      <span className="bt-card">
        {isArmor(x.slot)
          ? <span className="bt-top"><Chips x={x} />{pips}</span>
          : <><span className="bt-top"><span className={`gname ${gradeTone(x.grade)}`}>{itemCaption(ctx.idx, x)}</span>{pips}</span><Chips x={x} /></>}
      </span>
      <span className="bt-feed" aria-label={t.batch.btFeed}>
        {bt.mats.map((m, i) => <span key={i} className="bt-mat">{m}</span>)}
      </span>
    </>
  );
}

// a piece of the dismantle or the feed (owner 2026-10-09): «Fire Grimoire · HP% · ATK% 2, DMG UP% 2, …» — name and main
// in the grade's colour (Epic blue, Legendary red), then the substats; no number, row or place: after the feed the
// game's list has moved, the piece is found by its stats (several identical — the first)
function PieceLine({ ctx, x }: { ctx: Ctx; x: ItemInput }) {
  const t4 = x.bt === 4;
  // armor: the substats alone («T4 · HP 1, EFF% 2»); a weapon or accessory: «Sublime Melody · HP% · T4 · DMG UP% 3, …»
  if (isArmor(x.slot)) return <>{t4 && <b>T4 · </b>}{subsText(x.subs)}</>;
  return <><span className={`gname ${gradeTone(x.grade)}`}>{itemCaption(ctx.idx, x)}</span>{t4 && <b>{'\u00A0·\u00A0T4'}</b>} · {subsText(x.subs)}</>;
}

// for whom a kept piece stays: «для Gnosis Domine», «для Valentine · запас»; the piece is in the title (row, place, #n)
// and, for a weapon or accessory, in the caption line above
function keptText(ctx: Ctx, t: Texts, k: Kept): { text: string; c: Char | null; x: ItemInput } {
  return { text: k.why === 'reserve' ? t.batch.keptReserve(k.c.name, waitText(t, ctx, k.c, k.input), k.input.slot) : t.batch.keptFor(k.c.name), c: k.c, x: k.input };
}
// the feed, piece by piece: «Noblewoman's Guile · HP% · HP 3, …»; a taken-off or set-aside one — its description
const matsOf = (ctx: Ctx, t: Texts, f: Feed): ReactNode[] =>
  f.mats.map(({ where: w, input: x }) => ('n' in w ? <MatLine ctx={ctx} x={x} /> : <DescLine ctx={ctx} t={t} w={w} feed />));
const thenOf = (ctx: Ctx, t: Texts, f: Feed | undefined): Then | undefined =>
  f && { from: f.from, to: f.to, steps: f.steps, unlock: f.unlock, takeOff: f.takeOff, mats: matsOf(ctx, t, f) };

// an equip step's last line: what becomes of the piece the game takes off the hero (owner 2026-11-29) — «Снятая броня —
// Epic: просто в инвентарь, ничего не делай», «Снятая броня — наденешь на Aisla (шаг ниже)»; the hero it names, tagged.
// A piece to lock is the exception: it is the step's FIRST line, «Надетая броня — сначала под замок: запас Kuro» — in the game
// the worn piece is locked before the new one goes on (owner 2027-01-02)
function offLine(ctx: Ctx, t: Texts, s: Extract<Step, { stage: 1 }>): ReactNode {
  const o = s.off;
  if (!o) return null;
  const b = t.batch;
  if (o.kind === 'lock') return withHero(b.lockFirst(s.slot, b.offLock(o.c.name, o.reserve)), o.c);
  const what = o.kind === 'epic' ? b.offEpic : o.kind === 'inventory' ? b.offInventory : o.kind === 'wear' ? b.offWear(o.c.name)
    : o.kind === 'junk' ? b.offJunk : o.here ? b.offFeedHere : b.offFeed(o.slot, o.c.name, o.stash);
  const line = withHero(b.offFate(s.slot, what), 'c' in o ? o.c : null);
  if (o.kind !== 'junk') return line;
  // a piece to dismantle is shown at once (owner 2026-12-19): by the last stage it is found by its stats, and a Legendary
  // must be recognised before it is lost — its name and substats as the game's panel shows them
  const x = inputOfPiece(o.piece);
  return <>{line}<span className="bstep-offp"><span className={`gname ${gradeTone(x.grade)}`}>{capOf(ctx, t, x)}</span><SubLines subs={gameSubs(ctx.idx, x.subs)} /></span>
    {o.nope && <NopeNote ctx={ctx} nope={o.nope} x={x} />}</>;
}

// «Против нынешней» (owner 2026-12-26): what the piece put on changes against the one the game takes off — the substats that
// moved as the game shows them («Speed +9 → +6») with their points by the hero's chain, the set, the passive. Information
// only: it says why a piece that is worse in the game's compare panel counts as better here
const signed = (t: Texts, pts: number): string => `${pts < 0 ? '−' : '+'}${t.fit.pts(Math.abs(pts))}`;
function WhyBlock({ ctx, t, w }: { ctx: Ctx; t: Texts; w: Why }) {
  const { idx } = ctx;
  const val = (key: string, n: number) => (n ? gameSub(idx, key, n).value : '—');
  const parts = t.fit.parts(w.parts.on.map((p) => partText(idx, p)), w.parts.off.map((p) => partText(idx, p)));
  const notes = [w.rankUp ? t.trade.passive : '', w.legend && !w.rankUp && w.total < 1 ? t.batch.whyLegend : ''].filter(Boolean);
  // the block is one grid — name | before | → | after | points — so every column lines up across the rows (owner 2026-12-26)
  const tone = Math.abs(w.total) < 0.05 ? 'bw-even' : w.total < 0 ? 'bw-loss' : undefined;
  return (
    <span className="bstep-why">
      <span className={['bw-h', tone].filter(Boolean).join(' ')}><b>{t.batch.why}</b><span className="sv">{t.trade.itemPts(w.total)}</span></span>
      {w.rows.map((r) => (
        <span key={r.key} className={r.pts < 0 ? 'bw-loss' : undefined}>
          <span className="bw-n">{gameSub(idx, r.key, 1).name}</span>
          <span className="bw-v"><span className="bw-a">{val(r.key, r.was)}</span>{' '}<span className="bw-ar">→</span>{' '}<span className="bw-b">{val(r.key, r.now)}</span></span>
          <span className="sv">{signed(t, r.pts)}</span>
        </span>
      ))}
      {(parts || Math.abs(w.set) >= 0.05) && (
        <span className={w.set < 0 ? 'bw-loss' : undefined}>
          <span className="bw-set">{[t.batch.whySet, parts].filter(Boolean).join(' · ')}</span>
          <span className="sv">{Math.abs(w.set) >= 0.05 ? signed(t, w.set) : ''}</span>
        </span>
      )}
      {notes.map((n) => <span key={n} className="bw-note">{n}</span>)}
    </span>
  );
}

// «LV 2 Effectiveness» on the left, «+5.0%» on the right — as the game's item panel lays them out (owner 2026-10-10)
function SubLines({ subs }: { subs: string[] }) {
  return <span className="bstep-subs">{subs.map((m) => { const i = m.lastIndexOf(' '); return <span key={m}><span>{m.slice(0, i)}</span>{' '}<span className="sv">{m.slice(i + 1)}</span></span>; })}</span>;
}

function stepText(ctx: Ctx, t: Texts, s: Step): StepText {
  switch (s.stage) {
    case 1: {
      // «Lambda → Steel Sword · ATK%», «Eliza → броня» (owner 2026-10-10, variant B): the piece's caption ends the title;
      // a piece taken off another hero or set aside is named by its hero, then its caption line
      const w = s.where;
      const then = thenOf(ctx, t, s.bt);
      const line = offLine(ctx, t, s);
      const [lockFirst, off] = s.off?.kind === 'lock' ? [line, null] : [null, line];
      if ('n' in w) {
        const what = batchCaption(t, ctx.idx, formPiece(s.input));
        return { title: t.batch.equipTo(s.c.name, what), hero: s.c, paint: { what, grade: s.input.grade }, grade: s.input.grade, more: [], subs: gameSubs(ctx.idx, s.subs), then, off, lockFirst };
      }
      return { title: t.batch.equipTo(s.c.name, t.batch.offAt(w.off.slot, w.c.name, w.was)), hero: s.c, cap: capOf(ctx, t, s.input), grade: s.input.grade,
        more: w.was === 'on' ? [withHero(t.batch.onNow(w.c.name), w.c)] : [], subs: gameSubs(ctx.idx, s.subs), then, off, lockFirst };
    }
    case 2: {
      if (!('n' in s.where)) {
        // a bench piece is named by its description, and keeps why it stays; one she still wears comes off her first
        const kept = s.kept ? keptText(ctx, t, s.kept) : undefined;
        // a set-aside record is locked in the game already (review 0153 Q5); a piece taken off a hero ('worn') still needs the lock
        const more = s.where.was === 'on' ? [withHero(t.batch.lockOff(s.where.c.name), s.where.c)]
          : s.where.was === 'stash' ? [t.batch.lockedAlready] : [];
        return { title: t.batch.lockStepAt(desc(ctx, t, s.where)), hero: s.where.c, paint: paintOf(ctx, t, s.where), kept, more };
      }
      // what to lock is the title — «Шлем», «Noblewoman's Guile · HP%» in the grade's colour (owner 2026-11-28: no row and
      // place, the piece is found by its substats under it)
      const what = s.kept ? lockCap(ctx, t, s.kept.input) : ''; // an entry's lock always has why (walk keptOf)
      return { title: what, hero: null, paint: s.kept ? { what, grade: s.kept.input.grade } : undefined, kept: s.kept ? keptText(ctx, t, s.kept) : undefined,
        more: [], subs: s.kept ? gameSubs(ctx.idx, s.kept.input.subs) : undefined };
    }
    case 3: {
      const tg = s.target;
      // a worn target is «Шлем Caren»; any other is named like a set-aside piece — by its hero and stats, no position
      const where = 'worn' in tg ? t.batch.btWorn(tg.slot, tg.worn.name) : desc(ctx, t, tg.where);
      const hero = 'worn' in tg ? tg.worn : tg.where.c;
      // the item of a worn weapon or accessory (armor: the title says it all; a set-aside target names it in the title)
      const cap = 'worn' in tg && s.piece ? capOf(ctx, t, s.piece) : '';
      const mats = matsOf(ctx, t, s);
      const unlock = [...(s.unlock ? [t.batch.btUnlock(s.unlock)] : []), ...(s.takeOff ? [t.batch.takeOff(s.takeOff)] : [])];
      const paint = 'worn' in tg ? undefined : paintOf(ctx, t, tg.where);
      if (s.piece) return { title: t.batch.btStep(where, s.n), hero, paint, more: unlock, bt: { piece: s.piece, steps: s.steps, from: s.from, to: s.to, mats } };
      return { title: t.batch.btStep(where, s.n), hero, paint, cap, grade: undefined, more: [...unlock, t.batch.btFeed, ...mats.map((m, i) => <span key={i}>{m}</span>)] };
    }
    case 4: {
      // each piece on its own line, what it is — «Sublime Melody · HP% · SPD 1, CHC 2, …»; the locked ones first need unlocking
      // (a piece with a reason — a Breakthrough in it — has it under its line; a taken-off one said it in its equip step)
      const lines = s.where.map((w, i) => {
        const line = 'n' in w ? <PieceLine ctx={ctx} x={s.inputs[i]} /> : <DescLine ctx={ctx} t={t} w={w} />;
        const nope = s.nopes[i];
        return nope ? <>{line}<NopeNote ctx={ctx} nope={nope} x={s.inputs[i]} /></> : line;
      });
      return { title: t.batch.junkTitle(s.where.length), hero: null, more: [...(s.unlock ? [t.batch.btUnlock(s.unlock)] : []), ...(s.takeOff ? [t.batch.takeOff(s.takeOff)] : []), ...lines, ...(s.left ? [t.batch.dzLeft] : [])] };
    }
  }
}

// done — the ticked steps' keys (saved with the batch, or with the bench walk); note — the line above the stages (the
// game's filter; «Разобрать скамейку» has its own)
export function BatchWalk({ ctx, done: ticked, plan, walk, note, onTick, onDone }: {
  ctx: Ctx; done: readonly string[]; plan: Plan; walk: Walk; note: string; onTick: (step: string) => void; onDone: () => void;
}) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  // the equip steps' comparisons, once per plan (a layout value and a profile each — not on every tick)
  const whys = useMemo(() => new Map(walk.steps.flatMap((s) => {
    const w = s.stage === 1 ? whyOf(ctx, plan, s.c, s.slot) : null;
    return hasWhy(w) ? [[s.key, w] as const] : [];
  })), [ctx, plan, walk]);
  const c = plan.counts;
  const stages = [1, 2, 3, 4] as const;
  // the confirm: how many steps are not ticked (only when some are), what will be recorded, the undo hint — one paragraph
  const keys = new Set(walk.steps.map((x) => x.key));
  const open = walk.steps.length - ticked.filter((k) => keys.has(k)).length;
  const ask = [open > 0 ? t.batch.recordUnticked(open, walk.steps.length) : '', t.batch.recordText(c.wear, c.keep), t.batch.recordUndo].filter(Boolean).join(' ');
  return (
    <div className="batch bwalk">
      <p className="muted small">{note}</p>
      {stages.map((st) => {
        const steps = walk.steps.filter((s) => s.stage === st);
        if (!steps.length) return null;
        return (
          <section key={st} className="bstage">
            <h4>{t.batch.stages[st - 1]}</h4>
            {st === 3 && <p className="muted small">{t.batch.btNote}</p>}
            <ol className="bgear-list">
              {steps.map((s) => {
                const { title, hero, paint, cap, grade, kept, more, subs, bt, then, off, lockFirst } = stepText(ctx, t, s);
                const done = ticked.includes(s.key);
                return (
                  <li key={s.key} className={`bgear-row bstep${done ? ' done' : ''}`}>
                    {/* the whole card is the checkbox's label: a tap anywhere ticks the step (a phone, a thumb) */}
                    <Toggle className="bstep-l" checked={done} label={title} onChange={() => onTick(s.key)}>
                      {/* the hero to find in the game, by face (owner 2026-12-26): the tag in the title narrows the roster
                          by class and element, the portrait is what the eye catches in the list */}
                      {hero && <HeroFace c={hero} round />}
                      <span className="bstep-t">
                        <span className="bstep-h">
                          <b>{paint ? withItem(title, hero, paint.what, paint.grade) : withHero(title, hero)}</b>
                        </span>
                        {cap && <span className={`bstep-m gname ${gradeTone(grade)}`}>{cap}</span>}
                        {kept && <span className="bstep-k">{withWait(kept.text, kept.c, t, ctx, kept.x)}</span>}
                        {more.map((m, i) => <span key={i} className="bstep-m">{m}</span>)}
                        {/* the worn piece to lock — first: in the game it is locked before the new one goes on (owner 2027-01-02) */}
                        {lockFirst && <span className="bstep-m bstep-off">{lockFirst}</span>}
                        {bt && <BtCard ctx={ctx} t={t} bt={bt} />}
                        {subs && <SubLines subs={subs} />}
                        {whys.has(s.key) && <WhyBlock ctx={ctx} t={t} w={whys.get(s.key)!} />}
                        {then && <ThenBt t={t} then={then} />}
                        {/* the piece the equip takes off — last: in the game it comes off with the equip (owner 2026-11-29) */}
                        {off && <span className="bstep-m bstep-off">{off}</span>}
                      </span>
                    </Toggle>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
      <div className="batch-acts">
        <button type="button" className="btn brec" onClick={() => setAsking(true)}>{t.batch.walkEnd}</button>
      </div>
      {asking && (
        <AskSheet title={t.batch.recordAsk} text={ask} yes={t.batch.recordYes} kind="batch-ask"
          onYes={() => { setAsking(false); onDone(); }} onClose={() => setAsking(false)} />
      )}
    </div>
  );
}
