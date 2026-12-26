// A hero in a phrase that sends the player to find them in the game (batch plan and walk, owner 2026-10-08): the class
// icon in the element's colour (owner 2026-10-10: the name in plain colour — one cue is enough) — the game's roster
// filters by element and class, so these two narrow the search; no portrait in the phrase (less on screen) — a walk step shows the face beside its text.
import type { ReactNode } from 'react';
import type { Char } from '@/game/data/types';
import { ClassIcon } from '@/game/icons/Img';

export function HeroTag({ c }: { c: Pick<Char, 'name' | 'element' | 'class'> }) {
  return <span className="htag"><b>{c.name}</b><ClassIcon cls={c.class} el={c.element} /></span>;
}

type Tagged = Pick<Char, 'name' | 'element' | 'class'>;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// «Надень на Rin — вместо шлема» with Rin as a tag: the first occurrence of each given hero's name as a whole word is
// replaced — not the «K» of «Cradle's Key» or the «Snow» of «Snow-white Embrace» (a letter or a hyphen next to it;
// «Rin's» is fine). A longer name wins over a shorter one inside it («Core Fusion Rin» over «Rin»)
export function withHeroes(text: string, cs: readonly Tagged[]): ReactNode {
  const found: { i: number; c: Tagged }[] = [];
  for (const c of [...new Map(cs.map((x) => [x.name, x])).values()].sort((a, b) => b.name.length - a.name.length)) {
    const re = new RegExp(`(^|[^\\p{L}\\p{N}-])${esc(c.name)}(?![\\p{L}\\p{N}-])`, 'gu');
    for (let m = re.exec(text); m; m = re.exec(text)) {
      const i = m.index + m[1].length;
      if (found.some((f) => i < f.i + f.c.name.length && f.i < i + c.name.length)) continue;
      found.push({ i, c });
      break;
    }
  }
  if (!found.length) return text;
  found.sort((a, b) => a.i - b.i);
  const out: ReactNode[] = [];
  let at = 0;
  found.forEach(({ i, c }, k) => {
    // the tag and the characters stuck to it (no plain space between: «'s», «)», «-а») are one no-wrap unit, so «Kappa» is
    // never left alone on a line with «'s helmet» on the next; a no-break-spaced run («Caren · запас») goes with it
    // («'s» takes the next word along: «Core Fusion Eternal / 's armor», not «'s» alone on a line)
    const end = i + c.name.length, limit = found[k + 1]?.i ?? text.length;
    const rest = text.slice(end, limit);
    const before = /[^ ]*$/.exec(text.slice(at, i))![0];
    const after = /^[^ ]*/.exec(rest)![0] + (/^['’]s(?= \S)/.test(rest) ? /^ [^ ]*/.exec(rest.slice(2))![0] : '');
    out.push(text.slice(at, i - before.length), <span key={k} className="nw">{before}<HeroTag c={c} />{after && <span className="nwx">{after}</span>}</span>);
    at = end + after.length;
  });
  out.push(text.slice(at));
  return <>{out}</>;
}

export const withHero = (text: string, c: Tagged | null): ReactNode => (c ? withHeroes(text, [c]) : text);
