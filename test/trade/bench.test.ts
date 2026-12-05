// «Обмен вещами» and the focus levels (MODEL.md §7 item 10, HISTORY.md 0150 stage F): a bench hero is a donor — what she
// loses doesn't count, and her worn piece comes first among equally cheap sources; levels off (no World.bench) — as before.
import { describe, expect, it } from 'vitest';
import { candidates, holderLoss } from '@/features/trade/model/cands';
import type { World } from '@/features/trade/model/model';
import { heroPlan } from '@/features/trade/model/plan';
import { teamPlan } from '@/features/trade/model/team';
import { pickableOf } from '@/features/trade/model/turn';
import { worldOf } from '@/features/trade/model/world';
import { ctx, HERO, piece, store, synthWorld, type SynthHero } from './helpers';

type Items = Parameters<typeof synthWorld>[0]['items'];
const mk = (items: Items, heroes: Record<string, SynthHero>, bench?: string[]): World => {
  const w = synthWorld({ items, heroes });
  return bench ? { ...w, bench: new Set(bench) } : w;
};
const took = (w: World, to = 'R') => Object.fromEntries(heroPlan(w, { to }).plan.changes.map((c) => [c.slot, c.cand.item.id]));

describe('bench heroes are donors', () => {
  // R wears r (5); K (fighting) wears k (R: 7.5, K loses 5); L wears l (R: 7, L loses 2)
  const world = (bench?: string[]) => mk({ r: { slot: 'weapon' }, k: { slot: 'weapon' }, l: { slot: 'weapon' } }, {
    R: { worn: { weapon: 'r' }, value: { r: 5, k: 7.5, l: 7 } },
    K: { worn: { weapon: 'k' }, value: { k: 5 } },
    L: { worn: { weapon: 'l' }, value: { l: 2 } },
  }, bench);

  it('levels off: the better piece inside the window (K\'s +2.5), as before', () => {
    expect(took(world())).toEqual({ weapon: 'k' });
  });
  it('L on the bench: her piece (+2, inside the 1-point window) comes first — K keeps his', () => {
    expect(took(world(['L']))).toEqual({ weapon: 'l' });
    const c = candidates(world(['L']), { to: 'R' }).weapon!;
    expect(c.find((x) => x.item.id === 'l')).toMatchObject({ donor: true, loss: 0, cost: 3 });
    expect(c.find((x) => x.item.id === 'k')!.donor).toBeUndefined();
  });
  it('outside the window the better piece still wins: a donor is a tie-break, not a bar', () => {
    const w = mk({ r: { slot: 'weapon' }, k: { slot: 'weapon' }, l: { slot: 'weapon' } }, {
      R: { worn: { weapon: 'r' }, value: { r: 5, k: 9, l: 7 } },
      K: { worn: { weapon: 'k' }, value: { k: 5 } },
      L: { worn: { weapon: 'l' }, value: { l: 2 } },
    }, ['L']);
    expect(took(w)).toEqual({ weapon: 'k' });
  });
  it('her loss is 0: two equal pieces — the bench one goes, even if she would lose more', () => {
    const w = (bench?: string[]) => mk({ k1: { slot: 'weapon' }, l1: { slot: 'weapon' } }, {
      R: { value: { k1: 7, l1: 7 } },
      K: { worn: { weapon: 'k1' }, value: { k1: 2 } },
      L: { worn: { weapon: 'l1' }, value: { l1: 5 } },
    }, bench);
    expect(took(w())).toEqual({ weapon: 'k1' });       // K loses less
    expect(took(w(['L']))).toEqual({ weapon: 'l1' });  // L is a donor
    const ww = w(['L']);
    expect(holderLoss(ww, ww.heroes.find((h) => h.id === 'L')!, ww.gauge('L')!, 'weapon')).toBe(0);
  });
  it('a bench hero the player puts in a team receives like anyone (the team trade is his choice)', () => {
    const w = mk({ a: { slot: 'weapon' }, b: { slot: 'weapon' } }, {
      L: { worn: { weapon: 'a' }, value: { a: 2, b: 9 } },
      R: { worn: { weapon: 'b' }, value: { b: 5, a: 1 } },
      E1: { value: {} },
    }, ['L']);
    const tp = teamPlan(w, { team: ['L', 'E1'] })!;
    expect(tp.members.find((m) => m.to === 'L')!.after.slots.weapon!.item.id).toBe('b');
  });
});

describe('a team with a bench member (review 0153 N1)', () => {
  // two equal weapons: K's (R: 7, K loses 2) and L's (R: 7, L loses 5); L is in the team R+L, so she is no donor there
  const world = (bench?: string[]) => mk({ k1: { slot: 'weapon' }, l1: { slot: 'weapon' } }, {
    R: { value: { k1: 7, l1: 7 } },
    K: { worn: { weapon: 'k1' }, value: { k1: 2 } },
    L: { worn: { weapon: 'l1' }, value: { l1: 5, k1: 1 } },
  }, bench);
  it('the plan is the same as in the world without her bench level', () => {
    const inp = { team: ['R', 'L'] };
    expect(teamPlan(world(['L']), inp)).toEqual(teamPlan(world(), inp));
  });
  it('other bench heroes stay donors; the team\'s own are removed from the set', () => {
    const inp = { team: ['R', 'L'] };
    expect(teamPlan(world(['L', 'K']), inp)).toEqual(teamPlan(world(['K']), inp));
  });
});

describe('the app side: worldOf and «Кого переодеть?»', () => {
  const on = { ...ctx, focus: new Map([[HERO.rin, 'bench' as const], [HERO.karen, 'core' as const]]) };
  it('worldOf marks the bench heroes from Ctx.focus; levels off — no set', () => {
    const st = store({ [HERO.rin]: { pool: [piece('helmet', 'Speed')] }, [HERO.karen]: { pool: [piece('helmet', 'Life')] } });
    expect([...worldOf(on, st, Object.keys(st.pools)).bench ?? []]).toEqual([HERO.rin]);
    expect(worldOf(ctx, st, Object.keys(st.pools)).bench).toBeUndefined();
  });
  it('the picker leaves a bench hero out, unless the card opened the trade for her', () => {
    const roster = [HERO.karen, HERO.rin];
    expect(pickableOf(ctx, roster, new Set(), null)).toEqual(roster);
    expect(pickableOf(on, roster, new Set(), null)).toEqual([HERO.karen]);
    expect(pickableOf(on, roster, new Set(), HERO.rin)).toEqual(roster);
  });
});
