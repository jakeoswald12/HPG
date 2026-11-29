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
  const { batch = 6, ids } = (await req.json().catch(() => ({}))) as { batch?: number; ids?: number[] };

  let q = sb.from("breed_prospects").select("id,name,city,state,website");
  q = ids?.length ? q.in("id", ids) : q.eq("lookup_status", "pending").order("priority", { ascending: false }).limit(Math.min(batch, 12));
  const { data: rows, error } = await q;
  if (error) return Response.json({ error: error.message }, { status: 500 });
  const list = (rows ?? []) as P[];
  if (list.length) await sb.from("breed_prospects").update({ lookup_status: "working" }).in("id", list.map((r) => r.id));

  const results = await Promise.all(list.map(async (p) => {
    try {
      const r = await lookup(p);
      const ok = r.found && !!(r.email || r.phone || r.mailing_address);
      await sb.from("breed_prospects").update({
        website: r.website ?? p.website, contact_name: r.contact_name, email: r.email, phone: r.phone, mailing_address: r.mailing_address,
        source_url: r.source_url, lookup_note: r.note, lookup_status: ok ? "found" : r.found ? "website_no_contact" : "no_website", updated_at: new Date().toISOString(),
      }).eq("id", p.id);
      return { id: p.id, status: ok ? "found" : r.found ? "website_no_contact" : "no_website" };
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      await sb.from("breed_prospects").update({ lookup_status: "pending", lookup_note: "error: " + m.slice(0, 200) }).eq("id", p.id);
      return { id: p.id, status: "error", error: m.slice(0, 300) };
    }
  }));
  return Response.json({ results });
}
