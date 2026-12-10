/* Lookups collect a tappable card for every record they return (a top-10 list makes 10 cards), but Jake and Brian
   only want cards for the records the answer actually talks about. This keeps the cards the answer mentions
   (by name, last name or tag), plus page/invoice buttons. If the answer names none of them: when a table is on
   screen its rows are already tappable, so no record cards; otherwise keep the first few (a single lookup). */

type CardLike = { kind: string; title: string; subtitle?: string };

const COMMON = new Set(["high", "point", "hpg", "the", "and", "lot", "tattoo", "ranch", "farms", "farm", "cattle"]);
const norm = (s: string) => ` ${s.toLowerCase().replace(/[$,]/g, "").replace(/[^a-z0-9]+/g, " ").trim()} `;

function mentioned(card: CardLike, text: string) {
  const title = norm(card.title).trim();
  if (!title) return false;
  if (text.includes(` ${title} `)) return true;
  const words = title.split(" ");
  if (card.kind === "person") {
    const last = words[words.length - 1];
    return last.length >= 3 && text.includes(` ${last} `);
  }
  // Animals and lots: the tag/tattoo or lot number, or a distinctive word of the name ("Provision", "Blackbird 3181").
  const tattoo = card.subtitle?.match(/Tattoo\s+(\S+)/i)?.[1];
  const keys = [...(tattoo ? [norm(tattoo).trim()] : []), ...words.filter((w) => !COMMON.has(w) && (/\d/.test(w) ? w.length >= 3 : w.length >= 4))];
  return keys.some((k) => k && text.includes(` ${k} `));
}

export function relevantCards<T extends CardLike>(cards: T[], answer: string, hasTable: boolean, fallback = 3): T[] {
  if (!cards.length) return cards;
  const text = norm(answer);
  const always = (c: T) => c.kind === "page" || c.kind === "invoice";
  const records = cards.filter((c) => !always(c));
  const hit = records.filter((c) => mentioned(c, text));
  const keep = new Set<T>(hit.length ? hit : hasTable ? [] : records.slice(0, fallback));
  return cards.filter((c) => always(c) || keep.has(c));
}
