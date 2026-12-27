// A hero's power estimate (game/stat/power, HISTORY.md 0330) against the in-game stat screens of five of the owner's heroes
// (`../fixtures/hero-power.json`: the profile as update.py builds it, the worn pieces, the screen's numbers and CP).
// The pieces are read at +10, and some of the owner's worn pieces are not enhanced (a piece at +0 gives a fifth of its main),
// so the tests pin the stats that are made of +10 pieces and the hero's own layers (exact), and say where the model is off.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createIndex } from '@/game/data';
import type { Char, Dataset } from '@/game/data/types';
import { makeCtx } from '@/game/context';
import { combatPower, EE_CONST, powerOf, powerStats, SKILL_CONST, type PowerStats } from '@/game/stat/power';
import { eeGives } from '@/game/hero/Stars';
import type { StatPiece } from '@/game/stat/total';

type Game = { star: number; cp: number; s: Omit<PowerStats, 'PEN'> };
const FX: { heroes: Record<string, { char: Char; pieces: StatPiece[]; game: Game }> } =
  JSON.parse(readFileSync(new URL('../fixtures/hero-power.json', import.meta.url), 'utf8'));
const D: Dataset = JSON.parse(readFileSync(new URL('../fixtures/data.json', import.meta.url), 'utf8'));
const idx = createIndex({ ...D, chars: [...D.chars.filter((c) => !FX.heroes[c.name]), ...Object.values(FX.heroes).map((h) => h.char)] });
const ctxFor = (name: string, quirks = true, ee = false) =>
  makeCtx(idx, { rosterOnly: false, stage: 'grow', lv120: false, quirks }, new Set(), undefined, undefined, { [FX.heroes[name].char.id]: FX.heroes[name].game.star },
    undefined, ee ? { [FX.heroes[name].char.id]: true } : undefined);
const stats = (name: string): PowerStats => {
  const h = FX.heroes[name];
  return powerStats(ctxFor(name), idx.CHAR[h.char.id], h.pieces)!;
};

describe('the CP formula on the stat screen\'s final stats', () => {
  it('stats + 500 per ★ + the skills constant land within 5 % of the game (skills, EE and talisman are the gap; Drakhan has few skill levels)', () => {
    for (const [name, h] of Object.entries(FX.heroes)) {
      const cp = combatPower({ PEN: 0, ...h.game.s }, h.game.star);
      expect(Math.abs(cp - h.game.cp) / h.game.cp, name).toBeLessThan(0.05);
    }
  });
  it('without stars and the constant it is the game\'s number minus what the formula cannot see: Ame 34 119', () => {
    expect(combatPower({ PEN: 0, ...FX.heroes.Ame.game.s }, 0) - SKILL_CONST).toBe(34119);
  });
});

describe('final stats from the profile and the worn pieces', () => {
  it('Ame: SPD, EFF, RES, DEF and DMG RED are the game\'s (DEF 11 short: the codex), ATK is above by the codex and affinity left out', () => {
    const s = stats('Ame'), g = FX.heroes.Ame.game.s;
    expect([s.SPD, s.EFF, s.RES, s.RED]).toEqual([g.SPD, g.EFF, g.RES, g.RED]);
    expect(g.DEF - s.DEF).toBe(11);
    expect(s.ATK).toBe(3628); // 1405 · (1 + 30 % transcend + 28 % gear) + 1080 flat, × 1.1 Mage passive
  });
  it('Viella: CHC, CHD, DMG UP, DMG RED and EFF are the game\'s; her transcend SPD +10 for the team is not counted', () => {
    const s = stats('Viella'), g = FX.heroes.Viella.game.s;
    expect([s.CHC, s.CHD, s.UP, s.RED, s.EFF]).toEqual([g.CHC, g.CHD, g.UP, g.RED, g.EFF]);
    expect(g.SPD - s.SPD).toBe(10);
  });
  it('Drakhan (Striker): CHC with the class +5 and CHD with the transcend row are the game\'s; ATK with the quirk buff ×1.15', () => {
    const s = stats('Drakhan'), g = FX.heroes.Drakhan.game.s;
    expect([s.CHC, s.CHD, s.UP, s.SPD]).toEqual([g.CHC, g.CHD, g.UP, g.SPD]);
    // her weapon and accessory are worn unenhanced in the game (ATK 3248): at +10 the model is far above
    expect(s.ATK).toBeGreaterThan(g.ATK * 1.5);
  });
  it('Caren (4 pieces, ★5): SPD, CHC, CHD, DMG UP, DEF and RES are the game\'s', () => {
    const s = stats('Caren'), g = FX.heroes.Caren.game.s;
    expect([s.SPD, s.CHC, s.CHD, s.UP, s.RED, s.DEF, s.RES]).toEqual([g.SPD, g.CHC, g.CHD, g.UP, g.RED, g.DEF - 7, g.RES]);
  });
  it('powerOf: the estimate is the CP of those stats at the hero\'s ★; no profile (an old snapshot) — null', () => {
    const h = FX.heroes.Viella, c = idx.CHAR[h.char.id];
    const p = powerOf(ctxFor('Viella'), c, h.pieces)!;
    expect(p.cp).toBe(combatPower(p.stats, 6));
    expect(powerOf(ctxFor('Viella'), { ...c, res: undefined }, h.pieces)).toBeNull();
    expect(powerOf(ctxFor('Viella'), { ...c, flat: { ...c.flat, ATK: null } }, h.pieces)).toBeNull();
  });
});

// The Exclusive Equipment (HISTORY.md 0330, owner's Hilde: «+35 % HP» was +25 % of her power): with the mark on, the hero's permanent EE
// rows count like the class passive and the CP formula's EE constant is added; without it nothing changes
describe('the hero\'s EE', () => {
  const stats = (name: string, ee: boolean) => powerStats(ctxFor(name, true, ee), idx.CHAR[FX.heroes[name].char.id], FX.heroes[name].pieces)!;
  it('Viella (EE: HP +30 %): HP ×(1000 + 100 class + 300)/(1000 + 100), the other stats as they were', () => {
    const a = stats('Viella', false), b = stats('Viella', true);
    expect(Math.abs(b.HP - (a.HP * 1400) / 1100)).toBeLessThanOrEqual(1);
    expect([b.ATK, b.DEF, b.SPD, b.RES, b.EFF]).toEqual([a.ATK, a.DEF, a.SPD, a.RES, a.EFF]);
  });
  it('Ember (EE: EFF +100 %): EFF doubles its premium step; Hilde-like case — the power grows by the stats plus EE_CONST', () => {
    const a = stats('Ember', false), b = stats('Ember', true);
    expect(b.EFF).toBeGreaterThan(a.EFF * 1.9);
    const h = FX.heroes.Viella, c = idx.CHAR[h.char.id];
    const cp = (ee: boolean) => powerOf(ctxFor('Viella', true, ee), c, h.pieces)!.cp;
    expect(cp(true) - cp(false)).toBeGreaterThanOrEqual(EE_CONST);
    expect(combatPower(stats('Viella', false), 6, true) - combatPower(stats('Viella', false), 6)).toBe(EE_CONST);
  });
  it('a hero whose EE gives no stat: the mark adds only the constant; the hint lists the rows', () => {
    const a = stats('Ame', false), b = stats('Ame', true);
    expect(b).toEqual(a);
    expect(powerOf(ctxFor('Ame', true, true), idx.CHAR[FX.heroes.Ame.char.id], FX.heroes.Ame.pieces)!.cp - powerOf(ctxFor('Ame'), idx.CHAR[FX.heroes.Ame.char.id], FX.heroes.Ame.pieces)!.cp).toBe(EE_CONST);
    expect(eeGives({ ee: { r: { HP: 350 } } })).toEqual(['+35 % HP']);
    expect(eeGives({ ee: { r: { ATK: 300, DEF: 300 }, a: { SPD: 40, CHD: 500 } } })).toEqual(['+30 % ATK', '+30 % DEF', '+40 SPD', '+50 % CHD']);
    expect(eeGives({})).toEqual([]);
  });
});

