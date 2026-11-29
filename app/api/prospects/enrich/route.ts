import { generateText, Output, isStepCount, gateway, tool } from "ai";
import { z } from "zod";
import { serverSupabase } from "@/lib/supabase/server";

/* Finds each ranch's OWN website and reads its contact details (contact page / footer).
   No other sources: directories, social pages and people-search sites are not used. */

export const maxDuration = 300;
const MODEL = "anthropic/claude-haiku-5.5";
const NOT_RANCH_SITES = ["-facebook.com", "-instagram.com", "-angus.org", "-pasturetopublish.com", "-angus.to", "-linkedin.com", "-yelp.com", "-bbb.org", "-manta.com", "-whitepages.com", "-spokeo.com", "-beenverified.com", "-truepeoplesearch.com", "-fastpeoplesearch.com", "-radaris.com", "-mylife.com", "-zoominfo.com", "-dnb.com", "-opencorporates.com", "-bizapedia.com"];

const schema = z.object({
  found: z.boolean().describe("true only if you found this ranch's own website and confirmed it is the same ranch (same town/state)"),
  website: z.string().nullable(),
  contact_name: z.string().nullable().describe("Owner/manager name(s) as listed on the website"),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  mailing_address: z.string().nullable().describe("Ranch mailing/street address as shown on the website"),
  source_url: z.string().nullable().describe("Website page the details came from"),
  note: z.string().nullable().describe("One short line: what you found, or why not"),
});

function pageText(html: string) {
  const mailto = [...html.matchAll(/mailto:([^"'?>\s]+)/gi)].map((m) => m[1]);
  const tel = [...html.matchAll(/tel:([^"'>\s]+)/gi)].map((m) => m[1]);
  const links = [...html.matchAll(/href="([^"#]+)"[^>]*>([^<]{0,40})</gi)].filter((m) => /contact|about|location|find us|visit/i.test(m[1] + " " + m[2])).map((m) => m[1]).slice(0, 8);
  const text = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
  return { text: text.slice(0, 6000) + (text.length > 6000 ? " … " + text.slice(-2500) : ""), emails: [...new Set(mailto)], phones: [...new Set(tel)], contactLinks: [...new Set(links)] };
}

const readPage = tool({
  description: "Open a page on the ranch's own website and return its text, mailto/tel links and links to contact/about pages.",
  inputSchema: z.object({ url: z.string() }),
  execute: async ({ url }) => {
    try {
      const u = new URL(url);
      if (!/^https?:$/.test(u.protocol) || /facebook|instagram|angus\.org|pasturetopublish/.test(u.hostname)) return { error: "Only the ranch's own website can be read." };
      const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; HPG contact lookup)" }, signal: AbortSignal.timeout(12000), redirect: "follow" });
      if (!r.ok) return { error: `HTTP ${r.status}` };
      return { url: r.url, ...pageText(await r.text()) };
    } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  },
});

const DATA_BROKERS = ["-whitepages.com", "-spokeo.com", "-beenverified.com", "-truepeoplesearch.com", "-fastpeoplesearch.com", "-radaris.com", "-mylife.com", "-peoplefinders.com", "-intelius.com", "-thatsthem.com", "-411.com", "-anywho.com", "-peoplelooker.com", "-instantcheckmate.com", "-truthfinder.com", "-ussearch.com", "-clustrmaps.com", "-nuwber.com", "-zabasearch.com", "-familytreenow.com"];
const BROKER_RE = /whitepages|spokeo|beenverified|truepeoplesearch|fastpeoplesearch|radaris|mylife|peoplefinders|intelius|thatsthem|411\.com|anywho|peoplelooker|instantcheckmate|truthfinder|ussearch|clustrmaps|nuwber|zabasearch|familytreenow/i;

const deepSchema = schema.extend({
  found: z.boolean().describe("true if you found contact details (from any allowed source) that clearly belong to this ranch in this town/state"),
  source_type: z.string().nullable().describe("Where the details came from, e.g. 'state Angus association directory', 'sale catalog', 'ranch Facebook page', 'ag newspaper ad', 'Secretary of State filing'"),
  confidence: z.enum(["high", "medium", "low"]).describe("high = published by or for the ranch and clearly matches town/state; medium = one credible source; low = uncertain match"),
});

const readAnyPage = tool({
  description: "Open a public web page and return its text, mailto/tel links and contact-page links.",
  inputSchema: z.object({ url: z.string() }),
  execute: async ({ url }) => {
    try {
      const u = new URL(url);
      if (!/^https?:$/.test(u.protocol) || BROKER_RE.test(u.hostname)) return { error: "That site can't be used." };
      const r = await fetch(u, { headers: { "user-agent": "Mozilla/5.0 (compatible; HPG contact lookup)" }, signal: AbortSignal.timeout(12000), redirect: "follow" });
      if (!r.ok) return { error: `HTTP ${r.status}` };
      return { url: r.url, ...pageText(await r.text()) };
    } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
  },
});

async function deepLookup(p: P & { lookup_note?: string | null }) {
  const { output } = await generateText({
    model: MODEL,
    tools: { search: gateway.tools.perplexitySearch({ maxResults: 8, maxTokensPerPage: 768, country: "US", searchDomainFilter: DATA_BROKERS }), read_page: readAnyPage },
    stopWhen: isStepCount(9),
    output: Output.object({ schema: deepSchema }),
    system:
      "You find the business contact details of a US cattle ranch that has no website of its own. Use whatever public business sources are most reliable: " +
      "state or national breed association member directories, sale catalogs and sale-day ads, ag newspaper and magazine ads, the ranch's business Facebook page, " +
      "extension or show listings, and state business filings (registered or mailing address). Prefer sources published by or for the ranch. " +
      "Never use people-search or data-broker sites. Confirm the town and state match; a same-named ranch elsewhere is a different business. " +
      "Never guess an email or phone; copy exactly as published. Prefer a ranch or P.O. box mailing address; leave fields null if not clearly published.",
    prompt: `Ranch: ${p.name}\nLocation: ${[p.city, p.state].filter(Boolean).join(", ")}\n` +
      (p.lookup_note ? `Earlier website search found: ${p.lookup_note}\n` : "") +
      "Find the owner/contact name, email, phone and mailing address. Search several angles (ranch name + town, owner name + 'Angus', state Angus association directory, sale catalogs/ads), and open the most promising pages.",
  });
  return output;
}

type P = { id: number; name: string; city: string | null; state: string | null; website: string | null };

async function lookup(p: P) {
  const { output } = await generateText({
    model: MODEL,
    tools: { search: gateway.tools.perplexitySearch({ maxResults: 6, maxTokensPerPage: 512, country: "US", searchDomainFilter: NOT_RANCH_SITES }), read_page: readPage },
    stopWhen: isStepCount(7),
    output: Output.object({ schema }),
    system:
      "You find a US cattle ranch's own website and read its contact details from it (usually the contact page or the footer). " +
      "Use ONLY the ranch's own website as the source. Do not take details from directories, news, social media, sale reports or people-search sites. " +
      "Confirm the website belongs to this ranch (same name and same town/state); a similarly named ranch elsewhere is a different business. " +
      "If the ranch has no website of its own, set found=false. Never guess an email or phone; copy them exactly as shown.",
    prompt: `Ranch: ${p.name}\nLocation: ${[p.city, p.state].filter(Boolean).join(", ")}\n${p.website ? `Known website: ${p.website}\n` : ""}` +
      "Steps: search for the ranch's website (skip if known), open it with read_page, then open its contact or about page if the details aren't on the home page. Return owner/contact name, email, phone and mailing address.",
  });
  return output;
}

export async function POST(req: Request) {
  const sb = await serverSupabase();
  const { data: auth } = await sb.auth.getUser();
  if (!auth.user) return Response.json({ error: "Sign in first" }, { status: 401 });
  const { batch = 6, ids, mode = "website", from = "top", spread = false } = (await req.json().catch(() => ({}))) as { batch?: number; ids?: number[]; mode?: "website" | "deep"; from?: "top" | "bottom"; spread?: boolean };
  const take = spread ? 80 : Math.min(batch, 12);
  const asc = from === "bottom";
  const deep = mode === "deep";

  let q = sb.from("breed_prospects").select("id,name,city,state,website,lookup_note");
  q = ids?.length ? q.in("id", ids)
    : deep ? q.in("lookup_status", ["no_website", "website_no_contact"]).order("priority", { ascending: asc }).limit(take)
    : q.eq("lookup_status", "pending").order("priority", { ascending: asc }).limit(take);
  const { data: rows, error } = await q;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  // spread: several workers share one queue by each taking a random handful from the next 80, so they rarely collide
  let list = (rows ?? []) as (P & { lookup_note: string | null })[];
  if (spread) list = list.map((r) => [Math.random(), r] as const).sort((a, b) => a[0] - b[0]).slice(0, Math.min(batch, 12)).map(([, r]) => r);
  if (list.length) await sb.from("breed_prospects").update({ lookup_status: deep ? "deep_working" : "working" }).in("id", list.map((r) => r.id));

  const results = await Promise.all(list.map(async (p) => {
    const before = deep ? (p.lookup_note ?? "") : "";
    try {
      if (deep) {
        const r = await deepLookup(p);
        const ok = r.confidence !== "low" && !!(r.email || r.phone || r.mailing_address);
        const st = ok ? "found_other" : "not_found";
        await sb.from("breed_prospects").update({
          contact_name: r.contact_name, email: r.email, phone: r.phone, mailing_address: r.mailing_address, source_url: r.source_url,
          lookup_note: [r.source_type && `Source: ${r.source_type} (${r.confidence} confidence)`, r.note, before && `Website search: ${before}`].filter(Boolean).join(" | ").slice(0, 1500),
          lookup_status: st, updated_at: new Date().toISOString(),
        }).eq("id", p.id);
        return { id: p.id, status: st };
      }
      const r = await lookup(p);
      const ok = r.found && !!(r.email || r.phone || r.mailing_address);
      await sb.from("breed_prospects").update({
        website: r.website ?? p.website, contact_name: r.contact_name, email: r.email, phone: r.phone, mailing_address: r.mailing_address,
        source_url: r.source_url, lookup_note: r.note, lookup_status: ok ? "found" : r.found ? "website_no_contact" : "no_website", updated_at: new Date().toISOString(),
      }).eq("id", p.id);
      return { id: p.id, status: ok ? "found" : r.found ? "website_no_contact" : "no_website" };
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      await sb.from("breed_prospects").update({ lookup_status: deep ? "no_website" : "pending", lookup_note: deep ? before : "error: " + m.slice(0, 200) }).eq("id", p.id);
      return { id: p.id, status: "error", error: m.slice(0, 300) };
    }
  }));
  return Response.json({ results });
}
