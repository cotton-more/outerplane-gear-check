// Резервная копия одним кодом (DEVELOPMENT.md "Storage and URLs"): ростер и экипировка — «OGC-GEAR12-» и base62 с CRC-32
// (shared/bits). Номер после OGC-GEAR больше 2: выпущенные версии читают такой код как «новее — обнови страницу».
// В коде — весь ростер (и герои, которых нет в данных), у каждого героя с вещами — пул в прежнем порядке (вещь —
// запись SPEC 1 и дата) и надетое, у каждого закрепившего — закреплённый набор (stat-sets PLAN Д11): по имени билда и
// подписи связки (ключ без id героя), не по номеру в списке outerpedia. Имена и подписи — два словаря: у героев они
// повторяются («Speed», «13x4»), подписей мало — номер в словаре короткий.
// From OGC-GEAR5 — the hero's N («сколько крита нужно герою», crit): a flag and 7 bits, only for heroes who changed it from 100.
// From OGC-GEAR6 — the hero's in-game stars (1…6, transcend): a flag and 3 bits, after the N field; a hero with only stars is in the list too.
// From OGC-GEAR7 — the typed stat-screen EFF (HISTORY.md 0200-boss Q3): a flag and two 14-bit numbers (typed, the app's EFF then), after the stars.
// From OGC-GEAR9 — parked pieces (HISTORY.md 0200-boss E2b): after a hero's worn slots a flag, then one bit per pool piece.
// From OGC-GEAR8 — the hero's level (HISTORY.md 0205): a flag and 1 bit (0 — 100, 1 — 120), after the EFF; a hero with only a level is in the list too.
// From OGC-GEAR10 — a piece's Breakthrough is exact (HISTORY.md 0270): T0 is a real T0. The bits are the same; up to OGC-GEAR9 the «T4» toggle
// wrote T0 for «below T4, exact unknown» — read as «T?» (null).
// From OGC-GEAR11 — a piece's Transistone lock (0295): after the parked block a flag, then per pool piece a flag and, if set, the row
// (2 bits) of the one substat still open. Not in the hero code and not in the chat piece code.
// From OGC-GEAR12 — the hero's focus level chosen by hand (HISTORY.md 0150): a flag and 2 bits (0 core, 1 situational,
// 2 bench), after the level; a hero with only a focus level is in the list too. Not in the hero code.
// From OGC-GEAR13 — the hero has their Exclusive Equipment (HISTORY.md 0330): one flag bit after the focus level; a hero with only the EE
// mark is in the list too. Not in the hero code.
// Не переносится (решение 3): незнакомые поля, номера вещей (выдаются заново), порядок ростера, отдельные «жёлтые».
// Общая запись (вещь в пулах двух героев) становится двумя копиями.
// OGC-GEAR8 (no parking), OGC-GEAR7 (no level), OGC-GEAR6 (no EFF), OGC-GEAR5 (no stars), OGC-GEAR4 (no N) and OGC-GEAR3 (before pinning) still read: выбранный билд, «Не отдавать» и «Собираю / Не собираю» в нём пропускаются.
import { SLOTS, type Index } from '@/game/data';
import { BitReader, BitWriter, seal, unseal, widthOf } from '@/shared/bits';
import { MAX_SUBS } from '@/game/item/subs';
import { EFF_MAX, type GearStore, type Piece, type Worn } from '@/features/gear/model/gear';
import type { EffCal } from '@/game/stat/eff';
import { LEVELS, type Level } from '@/features/focus/levels';
import { readBody, readSlot, writeBody, writeSlot } from '@/features/gear/store/pieceCode';
import { readGearCode } from '@/features/gear/store/gearStore';
import { heroCodeIn } from '@/features/gear/store/heroCode';
import { parseRoster } from './rosterCode';

const VERSION = 13;
const FOCUS_BITS = 2; // LEVELS index: core, situ, bench
const OPEN_BITS = 2; // the open substat's row 0…3
const CRIT_BITS = 7; // N 0…100
const STAR_BITS = 3; // ★ 1…6
const EFF_BITS = 14; // EFF 1…EFF_MAX (9999)
const OLDEST = 3;
const DAY = 864e5;
const DAY0 = Date.UTC(2024, 0, 1);

// id героя числом (порядок по возрастанию — разницами) или строкой (незнакомый вид id — как есть)
const asNum = (id: string): number | null => (/^[1-9]\d{0,14}$/.test(id) ? Number(id) : null);
// дата записи YYYY-MM-DD → день с 2024-01-01 + 1; не дата или раньше — 0 (пусто: дату никто не читает)
const dayOf = (at: string): number => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(at)) return 0;
  const t = Date.parse(at + 'T00:00:00Z');
  return Number.isFinite(t) && t >= DAY0 ? Math.round((t - DAY0) / DAY) + 1 : 0;
};
const dateOf = (d: number): string => (d ? new Date(DAY0 + (d - 1) * DAY).toISOString().slice(0, 10) : '');

// хвост ключа после «id/» (билд, «Собираю» в OGC-GEAR3); закрепление «id/билд#подпись» → [билд, подпись]
const tail = (id: string, key: string): string | null => (key.startsWith(id + '/') ? key.slice(id.length + 1) : null);
const pinParts = (id: string, key: string): [string, string] | null => {
  const t = tail(id, key), at = t?.lastIndexOf('#') ?? -1;
  return t && at >= 0 ? [t.slice(0, at), t.slice(at + 1)] : null;
};

// the row of the piece's open substat as the piece body writes its rows (-1 — nothing locked)
const openRow = (p: Piece): number => (p.open === undefined ? -1 : Object.keys(p.lit).slice(0, MAX_SUBS).indexOf(p.open));

export function encodeBackup(st: GearStore, roster: readonly string[]): string {
  const pools = Object.entries(st.pools).filter(([, ids]) => ids.some((id) => st.pieces[id]));
  const pinOf = (id: string) => (st.pin?.[id] ? pinParts(id, st.pin[id]) : null);
  const pinners = Object.keys(st.pin ?? {}).filter((id) => pinOf(id));
  const critOf = (id: string): number | null => {
    const n = st.crit?.[id];
    return Number.isInteger(n) && n! >= 0 && n! < 100 ? n! : null;
  };
  const critters = Object.keys(st.crit ?? {}).filter((id) => critOf(id) !== null);
  const starsOf = (id: string): number | null => {
    const n = st.stars?.[id];
    return Number.isInteger(n) && n! >= 1 && n! <= 6 ? n! : null;
  };
  const starred = Object.keys(st.stars ?? {}).filter((id) => starsOf(id) !== null);
  const okEff = (n: unknown) => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= EFF_MAX;
  const effOf = (id: string): EffCal | null => {
    const e = st.eff?.[id];
    return e && okEff(e.typed) && okEff(e.at) ? e : null;
  };
  const typed = Object.keys(st.eff ?? {}).filter((id) => effOf(id) !== null);
  const levelled = Object.keys(st.lv ?? {}).filter((id) => st.lv![id] === 100 || st.lv![id] === 120);
  const focused = Object.keys(st.focus ?? {}).filter((id) => LEVELS.includes(st.focus![id]));
  const equipped = Object.keys(st.ee ?? {}).filter((id) => st.ee![id] === true);
  const heroes = [...new Set([...roster, ...pools.map(([id]) => id), ...pinners, ...critters, ...starred, ...typed, ...levelled, ...focused, ...equipped])];
  if (!heroes.length) return '';
  const nums = heroes.filter((id) => asNum(id) !== null).sort((a, z) => asNum(a)! - asNum(z)!);
  const strs = heroes.filter((id) => asNum(id) === null);
  const inRoster = new Set(roster);
  const poolOf = (id: string): Piece[] => (st.pools[id] ?? []).map((pid) => st.pieces[pid]).filter(Boolean);
  // словари: имена билдов, подписи наборов, даты
  const names = [...new Set(pinners.map((id) => pinOf(id)![0]))];
  const sigs = [...new Set(pinners.map((id) => pinOf(id)![1]))];
  const days = [...new Set(heroes.flatMap((id) => poolOf(id).map((p) => dayOf(p.at))))].sort((a, z) => a - z);
  const w = new BitWriter();
  w.vlq(names.length, 3);
  for (const s of names) w.str(s);
  w.vlq(sigs.length, 2);
  for (const s of sigs) w.str(s);
  w.vlq(days.length, 3);
  days.forEach((d, i) => w.vlq(d - (i ? days[i - 1] : 0), 4));
  w.vlq(nums.length, 5);
  nums.forEach((id, i) => w.vlq(asNum(id)! - (i ? asNum(nums[i - 1])! : 0), 4));
  w.vlq(strs.length, 2);
  for (const id of strs) w.str(id);
  const nameBits = widthOf(names.length), sigBits = widthOf(sigs.length), dayBits = widthOf(days.length);
  for (const id of [...nums, ...strs]) {
    w.put(inRoster.has(id) ? 1 : 0, 1);
    // пул и закрепление — признаком «есть» (у большинства героев ростера их нет), пул — затем числом без единицы
    const pool = poolOf(id);
    w.put(pool.length ? 1 : 0, 1);
    if (pool.length) w.vlq(pool.length - 1, 3);
    for (const p of pool) {
      writeSlot(w, p.slot);
      writeBody(w, p);
      w.put(days.indexOf(dayOf(p.at)), dayBits);
    }
    if (pool.length) {
      const worn = st.worn?.[id] ?? {};
      for (const { id: slot } of SLOTS) {
        const same = pool.filter((p) => p.slot === slot);
        const at = same.findIndex((p) => p.id === worn[slot]);
        w.put(at >= 0 ? 1 : 0, 1);
        if (at >= 0) w.put(at, widthOf(same.length));
      }
      const parked = pool.map((p) => !!st.park?.includes(p.id));
      w.put(parked.some(Boolean) ? 1 : 0, 1);
      if (parked.some(Boolean)) for (const x of parked) w.put(x ? 1 : 0, 1);
      const opens = pool.map((p) => openRow(p));
      w.put(opens.some((x) => x >= 0) ? 1 : 0, 1);
      if (opens.some((x) => x >= 0)) for (const x of opens) { w.put(x >= 0 ? 1 : 0, 1); if (x >= 0) w.put(x, OPEN_BITS); }
    }
    const pin = pinOf(id);
    w.put(pin ? 1 : 0, 1);
    if (pin) w.put(names.indexOf(pin[0]), nameBits).put(sigs.indexOf(pin[1]), sigBits);
    const crit = critOf(id);
    w.put(crit !== null ? 1 : 0, 1);
    if (crit !== null) w.put(crit, CRIT_BITS);
    const stars = starsOf(id);
    w.put(stars !== null ? 1 : 0, 1);
    if (stars !== null) w.put(stars, STAR_BITS);
    const eff = effOf(id);
    w.put(eff !== null ? 1 : 0, 1);
    if (eff !== null) w.put(eff.typed, EFF_BITS).put(eff.at, EFF_BITS);
    const lv = levelled.includes(id) ? st.lv![id] : null;
    w.put(lv !== null ? 1 : 0, 1);
    if (lv !== null) w.put(lv === 120 ? 1 : 0, 1);
    const focus = focused.includes(id) ? LEVELS.indexOf(st.focus![id]) : -1;
    w.put(focus >= 0 ? 1 : 0, 1);
    if (focus >= 0) w.put(focus, FOCUS_BITS);
    w.put(equipped.includes(id) ? 1 : 0, 1);
  }
  return `OGC-GEAR${VERSION}-${seal(w.bits)}`;
}

export interface Backup { roster: string[]; raw: GearStore }
// 'newer' — код сделала более новая версия; 'broken' — наш код, но повреждён или обрезан; null — не этот формат
// (старые OGC-GEAR1 / OGC-GEAR2 — тоже null: их читает features/gear/store/gearStore readGearCode)
export function decodeBackup(text: string): Backup | 'newer' | 'broken' | null {
  const s = text.replace(/\s+/g, '');
  const m = /^OGC-*GEAR(\d+)-+([\s\S]*)$/i.exec(s) ?? /^OGC-*GEAR(\d)([\s\S]*)$/i.exec(s);
  if (!m || Number(m[1]) < OLDEST) return null;
  if (Number(m[1]) > VERSION) return 'newer';
  const bits = unseal(m[2].replace(/-/g, ''));
  if (!bits) return 'broken';
  try {
    return read(new BitReader(bits), Number(m[1]));
  } catch {
    return 'broken';
  }
}

// v — версия кода: 3 — после пула выбранный билд и «Не отдавать», затем «Собираю»; всё это пропускаем; 4 — закрепление;
// 5 — plus the hero's N; 6 — plus the hero's stars; 7 — plus the typed EFF; 8 — plus the hero's level; 9 — plus parked pieces;
// 10 — exact Breakthrough; 11 — plus the Transistone lock; 12 — plus the focus level; 13 — plus the EE mark
function read(r: BitReader, v: number): Backup {
  const names: string[] = [], sigs: string[] = [];
  for (let n = r.vlq(3); n > 0; n--) names.push(r.str());
  if (v > 3) for (let n = r.vlq(2); n > 0; n--) sigs.push(r.str());
  const days: number[] = [];
  for (let n = r.vlq(3); n > 0; n--) days.push((days.at(-1) ?? 0) + r.vlq(4));
  const heroes: string[] = [];
  let prev = 0;
  for (let n = r.vlq(5); n > 0; n--) { prev += r.vlq(4); heroes.push(String(prev)); }
  for (let n = r.vlq(2); n > 0; n--) heroes.push(r.str());
  const nameBits = widthOf(names.length), sigBits = widthOf(sigs.length), dayBits = widthOf(days.length);
  const word = (list: string[], bits: number) => {
    const s = list[r.get(bits)];
    if (s === undefined) throw new RangeError('name');
    return s;
  };
  const name = () => word(names, nameBits);
  const st: GearStore = { v: 3, seq: 0, pieces: {}, pools: {}, btx: true }; // bt already read by the code's version (readBody exact)
  const roster: string[] = [];
  const worn: Record<string, Worn> = {}, pin: Record<string, string> = {}, crit: Record<string, number> = {}, stars: Record<string, number> = {};
  const eff: Record<string, EffCal> = {}, lv: Record<string, 100 | 120> = {}, focus: Record<string, Level> = {}, ee: Record<string, true> = {};
  const park: string[] = [];
  for (const id of heroes) {
    if (r.get(1)) roster.push(id);
    const pool: Piece[] = [];
    for (let n = r.get(1) ? r.vlq(3) + 1 : 0; n > 0; n--) {
      const slot = readSlot(r);
      const body = readBody(r, slot, v > 9);
      const day = days[r.get(dayBits)];
      if (day === undefined) throw new RangeError('day');
      pool.push({ id: 'p' + ++st.seq, ...body, at: dateOf(day) });
    }
    if (pool.length) {
      for (const p of pool) st.pieces[p.id] = p;
      st.pools[id] = pool.map((p) => p.id);
      const w: Worn = {};
      for (const { id: slot } of SLOTS) {
        if (!r.get(1)) continue;
        const same = pool.filter((p) => p.slot === slot);
        const p = same[r.get(widthOf(same.length))];
        if (!p) throw new RangeError('worn');
        w[slot] = p.id;
      }
      if (Object.keys(w).length) worn[id] = w;
      if (v > 8 && r.get(1)) for (const p of pool) if (r.get(1)) park.push(p.id);
      if (v > 10 && r.get(1)) {
        for (const p of pool) {
          if (!r.get(1)) continue;
          const k = Object.keys(p.lit)[r.get(OPEN_BITS)];
          if (k === undefined) throw new RangeError('open');
          p.open = k;
        }
      }
      if (v === 3) {
        if (r.get(1)) name(); // выбранный билд
        r.get(1);             // «Не отдавать»
      }
    }
    if (v === 3) {
      for (let n = r.get(1) ? r.vlq(2) + 1 : 0; n > 0; n--) { name(); r.get(1); } // «Собираю / Не собираю»
    } else if (r.get(1)) {
      const build = name();
      pin[id] = `${id}/${build}#${word(sigs, sigBits)}`;
    }
    if (v > 4 && r.get(1)) {
      const n = r.get(CRIT_BITS);
      if (n > 100) throw new RangeError('crit');
      crit[id] = n;
    }
    if (v > 5 && r.get(1)) {
      const n = r.get(STAR_BITS);
      if (n < 1 || n > 6) throw new RangeError('stars');
      stars[id] = n;
    }
    if (v > 6 && r.get(1)) {
      const typed = r.get(EFF_BITS), at = r.get(EFF_BITS);
      if (typed < 1 || typed > EFF_MAX || at < 1 || at > EFF_MAX) throw new RangeError('eff');
      eff[id] = { typed, at };
    }
    if (v > 7 && r.get(1)) lv[id] = r.get(1) ? 120 : 100;
    if (v > 11 && r.get(1)) {
      const l = LEVELS[r.get(FOCUS_BITS)];
      if (!l) throw new RangeError('focus');
      focus[id] = l;
    }
    if (v > 12 && r.get(1)) ee[id] = true;
  }
  if (r.left) throw new RangeError('tail');
  return {
    roster,
    raw: {
      ...st, ...(Object.keys(worn).length ? { worn } : {}), ...(Object.keys(pin).length ? { pin } : {}),
      ...(Object.keys(crit).length ? { crit } : {}), ...(Object.keys(stars).length ? { stars } : {}),
      ...(Object.keys(eff).length ? { eff } : {}), ...(Object.keys(lv).length ? { lv } : {}), ...(Object.keys(ee).length ? { ee } : {}),
      ...(Object.keys(focus).length ? { focus } : {}), ...(park.length ? { park } : {}),
    },
  };
}

// Что вставили в поле «Резервная копия» (SPEC 2.4): код копии (OGC-GEAR3 … OGC-GEAR12); старый код экипировки (OGC-GEAR1, OGC-GEAR2 — как
// есть, проверит loadGear); старый код ростера (slug или id через пробел, запятую, точку с запятой) — узнанные герои;
// код новее; новый код, но повреждён; код героя или ссылка показа; прочее
export type Pasted =
  | { kind: 'backup'; backup: Backup }
  | { kind: 'gear'; raw: unknown }
  | { kind: 'roster'; found: string[]; missed: string[] }
  | { kind: 'newer' | 'broken' | 'hero' | 'noHeroes' | 'bad' };

// похоже на список героев: slug и id через разделители (без них — одно слово строчными или число)
const LIST = /^[a-z0-9]+(?:-[a-z0-9]+)*(?:[\s,;]+[a-z0-9]+(?:-[a-z0-9]+)*)*$/i;
const WORD = /^(?:[a-z]+(?:-[a-z0-9]+)*|\d+)$/;

export function readPasted(idx: Index, text: string): Pasted {
  const s = text.trim();
  if (!s) return { kind: 'bad' };
  if (heroCodeIn(s)) return { kind: 'hero' };
  const b = decodeBackup(s);
  if (b === 'newer' || b === 'broken') return { kind: b };
  if (b) return { kind: 'backup', backup: b };
  const old = readGearCode(s);
  if (old === 'newer') return { kind: 'newer' };
  if (old !== null) return { kind: 'gear', raw: old };
  if (/^OGC/i.test(s)) return { kind: 'bad' };
  const { found, missed } = parseRoster(idx, s);
  if (found.length) return { kind: 'roster', found, missed };
  return LIST.test(s) && (/[\s,;]/.test(s) || WORD.test(s)) ? { kind: 'noHeroes' } : { kind: 'bad' };
}
