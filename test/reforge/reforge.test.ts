// «Reforge» (HISTORY.md 0290): the lucky 4ths of a worn 3-substat Epic — for the wearer and for another hero (all four in
// their chain, better than their worn only with the 4th); the list's pieces and order; the answer after a Reforge; «Отдать»
// (features/gear/pool moveTo) and its «Вернуть».
import { describe, expect, it } from 'vitest';
import { makeCtx } from '@/game/context';
import type { GearStore, Piece } from '@/features/gear/model/gear';
import { moveTo, poolView, undoMove } from '@/features/gear/pool';
import { answerOf, fourthsOf, LUCKY, luckyOf, reforgeRows } from '@/features/reforge/reforge';
import { piecePoints } from '@/features/gear/layout';
import { char, idx, mk } from '../gear/statSets';

const CAREN = char('Caren').id, RIN = char('Rin').id; // chains: DEF › CHC › CHD › SPD › DMG UP% and ATK › CHC › CHD › SPD › DMG UP%
const ROSTER = [CAREN, RIN];
const ctx = makeCtx(idx, { rosterOnly: true, stage: 'grow', lv120: false, quirks: true }, new Set(ROSTER));
const epic = (id: string, lit: Piece['lit'], slot: Piece['slot'] = 'helmet') => mk(id, slot, 'Speed', lit, 0, { grade: 'rare' });

// Caren wears c (Epic, 3 substats); Rin wears r in the same slot (or nothing)
function world(c: Piece, r: Piece | null, extra: Partial<GearStore> = {}): GearStore {
  const pieces = Object.fromEntries([c, ...(r ? [r] : [])].map((x) => [x.id, x]));
  return {
    v: 3, seq: 9, pieces,
    pools: { [CAREN]: [c.id], ...(r ? { [RIN]: [r.id] } : {}) },
    worn: { [CAREN]: { [c.slot]: c.id }, ...(r ? { [RIN]: { [r.slot]: r.id } } : {}) },
    ...extra,
  };
}
const MINE = epic('c', { CHC: 2, CHD: 1, SPD: 1 });
// Rin's helmet: 0.1 point below Caren's piece for Rin (DMG UP% at place 5 against SPD at place 4) — not better by 1 as it is
const RINS = epic('r', { CHC: 2, CHD: 1, 'DMG UP%': 1 });

describe('lucky 4ths', () => {
  it('for the wearer: a stat that adds ≥ 0.5 at 1 segment, in her chain order (% before flat); the rest are not', () => {
    const st = world(MINE, RINS);
    const view = poolView(ctx, st);
    const l = luckyOf(ctx, view, ROSTER, CAREN, MINE);
    expect(l.mine).toEqual(['DEF%', 'DEF']); // DEF axis is her first place: DEF% +1, flat DEF +0.5
    const P = view.hero(CAREN)!.P, now = piecePoints(P, MINE);
    for (const k of fourthsOf(ctx, MINE)) {
      const gain = piecePoints(P, { ...MINE, lit: { ...MINE.lit, [k]: 1 } }) - now;
      expect(l.mine.includes(k)).toBe(gain >= LUCKY);
    }
  });

  it('for another hero: all four in his chain, better than his worn only with the 4th — ATK% for Rin, not flat ATK (½)', () => {
    const l = luckyOf(ctx, poolView(ctx, world(MINE, RINS)), ROSTER, CAREN, MINE);
    expect(l.others).toEqual([{ stat: 'ATK%', heroes: [RIN] }]);
  });

  it('nobody else when the piece already beats his worn (an empty slot) or can never beat it', () => {
    expect(luckyOf(ctx, poolView(ctx, world(MINE, null)), ROSTER, CAREN, MINE).others).toEqual([]); // Rin's slot is empty
    const strong = epic('r', { CHC: 4, CHD: 3, SPD: 3, 'ATK%': 1 });
    expect(luckyOf(ctx, poolView(ctx, world(MINE, strong)), ROSTER, CAREN, MINE).others).toEqual([]);
    // a substat outside Rin's chain on the piece: no 4th makes all four fit
    const off = epic('c', { CHC: 2, CHD: 1, RES: 1 });
    expect(luckyOf(ctx, poolView(ctx, world(off, RINS)), ROSTER, CAREN, off).others).toEqual([]);
  });

  it('only an Epic with three substats has lucky 4ths', () => {
    const four = epic('c', { CHC: 2, CHD: 1, SPD: 1, 'DEF%': 1 });
    const legend = mk('c', 'helmet', 'Speed', { CHC: 2, CHD: 1, SPD: 1 }, 0);
    for (const p of [four, legend]) expect(luckyOf(ctx, poolView(ctx, world(p, RINS)), ROSTER, CAREN, p)).toEqual({ mine: [], others: [] });
  });
});

describe('the list', () => {
  it('worn 3-substat Epic of roster heroes with a lucky 4th, strongest for its wearer first', () => {
    const weak = epic('w', { RES: 1, EFF: 1, HP: 1 }, 'shoes');
    const st: GearStore = { ...world(MINE, RINS), pieces: { ...world(MINE, RINS).pieces, w: weak }, pools: { [CAREN]: ['c', 'w'], [RIN]: ['r'] }, worn: { [CAREN]: { helmet: 'c', shoes: 'w' }, [RIN]: { helmet: 'r' } } };
    const view = poolView(ctx, st);
    const rows = reforgeRows(ctx, view, ROSTER);
    expect(rows.map((r) => `${r.hero}:${r.piece.id}`)).toEqual([`${CAREN}:c`, `${RIN}:r`, `${CAREN}:w`].sort((a, z) => {
      const pts = (k: string) => { const [h, id] = k.split(':'); return piecePoints(view.hero(h)!.P, st.pieces[id]); };
      return pts(z) - pts(a);
    }));
    expect(rows[0].pts).toBeGreaterThanOrEqual(rows[rows.length - 1].pts);
    // a hero out of the roster is not listed, nor named for others
    const solo = reforgeRows(ctx, view, [CAREN]);
    expect(solo.every((r) => r.hero === CAREN && r.lucky.others.length === 0)).toBe(true);
  });
});

describe('the bench (focus levels, HISTORY.md 0150 stage F)', () => {
  const benched = (id: string) => ({ ...ctx, focus: new Map([[CAREN, 'core' as const], [RIN, 'core' as const], [id, 'bench' as const]]) });
  it('a bench wearer\'s pieces are not listed; a bench hero is never named for a lucky 4th', () => {
    const st = world(MINE, RINS);
    expect(reforgeRows(benched(CAREN), poolView(benched(CAREN), st), ROSTER).some((r) => r.hero === CAREN)).toBe(false);
    const c = benched(RIN);
    expect(luckyOf(c, poolView(c, st), ROSTER, CAREN, MINE).others).toEqual([]);
    expect(reforgeRows(c, poolView(c, st), ROSTER).every((r) => r.hero === CAREN)).toBe(true);
  });
  it('after a Reforge: her own piece is still answered (opened from her card), nobody suggests a piece to her', () => {
    const done = { ...MINE, lit: { ...MINE.lit, 'ATK%': 1, CHC: 3 } };
    const st = { ...world(MINE, RINS), pieces: { c: done, r: RINS } };
    const mine = benched(CAREN);
    expect(answerOf(mine, poolView(mine, st), ROSTER, CAREN, done, MINE)!.give.map((g) => g.hero)).toEqual([RIN]);
    const rin = benched(RIN);
    expect(answerOf(rin, poolView(rin, st), ROSTER, CAREN, done, MINE)!.give).toEqual([]);
  });
});

describe('after a Reforge', () => {
  it('the wearer now and before; every hero it beats, biggest gain first, an empty slot with no «before»', () => {
    const done = { ...MINE, lit: { ...MINE.lit, 'ATK%': 1, CHC: 3 } };
    const st = { ...world(MINE, RINS), pieces: { c: done, r: RINS } };
    const a = answerOf(ctx, poolView(ctx, st), ROSTER, CAREN, done, MINE)!;
    const P = poolView(ctx, st).hero(CAREN)!.P;
    expect(a.now).toBeCloseTo(piecePoints(P, done));
    expect(a.was).toBeCloseTo(piecePoints(P, MINE));
    expect(a.give.map((g) => g.hero)).toEqual([RIN]);
    expect(a.give[0].replaces?.id).toBe('r');
    expect(a.give[0].before).toBeCloseTo(piecePoints(poolView(ctx, st).hero(RIN)!.P, RINS));
    expect(a.give[0].gain).toBeGreaterThanOrEqual(1);
    const empty = answerOf(ctx, poolView(ctx, world(done, null, { pools: { [CAREN]: ['c'], [RIN]: [] } })), ROSTER, CAREN, done, MINE)!;
    expect(empty.give).toEqual([expect.objectContaining({ hero: RIN, replaces: null, before: null })]);
  });
});

describe('«Отдать» — moveTo / undoMove', () => {
  const st = world(MINE, RINS);
  it('the same record: out of the giver (slot empty), into the taker\'s pool and worn; «Вернуть» — the store as it was', () => {
    const r = moveTo(ctx, st, CAREN, RIN, 'c')!;
    expect(r.st.pools[CAREN]).toBeUndefined(); // her only piece: the empty pool goes (gc)
    expect(r.st.worn?.[CAREN]).toBeUndefined();
    expect(r.st.pools[RIN]).toContain('c');
    expect(r.st.worn?.[RIN]?.helmet).toBe('c');
    expect(r.wasWorn).toBe('r');
    expect(r.st.pieces.c).toBe(MINE);
    expect(undoMove(r.st, r)).toEqual(st);
  });
  it('nothing to do: the giver doesn\'t wear it, the same hero, the taker already holds it', () => {
    expect(moveTo(ctx, st, RIN, CAREN, 'c')).toBeNull();
    expect(moveTo(ctx, st, CAREN, CAREN, 'c')).toBeNull();
    expect(moveTo(ctx, { ...st, pools: { ...st.pools, [RIN]: ['r', 'c'] } }, CAREN, RIN, 'c')).toBeNull();
  });
  it('«Вернуть» doesn\'t undo what changed since: the giver\'s slot taken again — left alone', () => {
    const r = moveTo(ctx, st, CAREN, RIN, 'c')!;
    const other = epic('n', { CHC: 1, CHD: 1, SPD: 1 });
    const later: GearStore = { ...r.st, pieces: { ...r.st.pieces, n: other }, pools: { ...r.st.pools, [CAREN]: ['n'] }, worn: { ...r.st.worn, [CAREN]: { helmet: 'n' } } };
    const back = undoMove(later, r);
    expect(back.worn?.[CAREN]?.helmet).toBe('n');
    expect(back.pools[CAREN]).toEqual(['c', 'n']);
    expect(back.worn?.[RIN]?.helmet).toBe('r');
  });
});
