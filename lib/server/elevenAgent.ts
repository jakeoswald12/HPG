import { createHash } from "node:crypto";
import { z } from "zod";
import { assistantPrompt, buildAssistant } from "@/lib/server/assistantTools";
import { VOICES } from "@/lib/voices";

/* The live Voice conversation runs on an ElevenLabs agent ("HPG Voice"). ElevenLabs handles the listening,
   turn-taking, interruptions and Doug's/Betty's voice; every lookup or change it makes is a "client tool"
   that the phone passes to /api/voice/tool, which runs the same tools as the typed assistant.

   The agent is set up from code: on the first session after a deploy, if the prompt or tools changed,
   it's updated in place (the config hash is kept in the agent's tags). Nothing to click in ElevenLabs. */

const API = "https://api.elevenlabs.io/v1/convai";
const NAME = "HPG Voice";
type Json = Record<string, unknown>;

/** Turns a tool's input schema into the shape ElevenLabs accepts. Anything it can't describe
    (free-form objects like table rows) is passed as a JSON string and parsed back in /api/voice/tool. */
function toEleven(node: Json, name: string): Json {
  if (Array.isArray(node.type)) { // ["string", "null"]: ElevenLabs can't send null, so it's just left out
    const real = (node.type as string[]).filter((t) => t !== "null");
    return toEleven({ ...node, type: real.length === 1 ? real[0] : "json" }, name);
  }
  const desc = (node.description as string | undefined) ?? name.replace(/_/g, " ");
  const anyOf = node.anyOf as Json[] | undefined;
  if (anyOf) {
    const real = anyOf.filter((x) => x.type !== "null");
    if (real.length === 1) return toEleven({ ...real[0], description: node.description ?? real[0].description }, name);
    return { type: "string", description: `${desc} (as JSON)` };
  }
  const props = node.properties as Record<string, Json> | undefined;
  if (node.type === "object" && props && Object.keys(props).length) {
    const nullable = (s: Json) => (Array.isArray(s.anyOf) && (s.anyOf as Json[]).some((x) => x.type === "null")) || (Array.isArray(s.type) && (s.type as string[]).includes("null"));
    return {
      type: "object", description: desc,
      properties: Object.fromEntries(Object.entries(props).map(([k, v]) => [k, toEleven(v, k)])),
      required: ((node.required as string[] | undefined) ?? []).filter((k) => !nullable(props[k])),
    };
  }
  if (node.type === "object") return { type: "string", description: `${desc} (a JSON object)` };
  if (node.type === "array" && node.items) return { type: "array", description: desc, items: toEleven(node.items as Json, `${name} item`) };
  if (["string", "number", "integer", "boolean"].includes(node.type as string)) {
    const out: Json = { type: node.type, description: desc };
    if (node.type === "string" && Array.isArray(node.enum)) out.enum = node.enum;
    return out;
  }
  return { type: "string", description: `${desc} (as JSON)` };
}

const SCREEN_ONLY = new Set(["show_table", "show_chart", "open_page", "offer_choices", "report_gap"]);

export function toolList() {
  const { tools } = buildAssistant(null as never, "", () => "");
  return Object.entries(tools).map(([name, t]) => {
    const schema = z.toJSONSchema((t as unknown as { inputSchema: z.ZodType }).inputSchema, { io: "input", unrepresentable: "any" }) as Json;
    const params = toEleven(schema, name);
    return {
      type: "client", name, description: (t as { description?: string }).description ?? name,
      parameters: params.type === "object" ? params : { type: "object", properties: {}, required: [] },
      expects_response: true, response_timeout_secs: 60,
      // Lookups and changes: Doug says a few words ("Let me pull that up") before the tool runs, so there's no dead air.
      // Screen-only tools (tables, charts, choices) don't need it.
      pre_tool_speech: SCREEN_ONLY.has(name) ? "off" : "force",
    };
  });
}

function config() {
  return {
    name: NAME,
    conversation_config: {
      agent: {
        first_message: "Doug here. What do you need?",
        language: "en",
        prompt: {
          prompt: assistantPrompt("{{today}}", true) + "\nYou're talking with {{user_name}}.",
          llm: "claude-sonnet-5-5",
          temperature: 0.3,
          ...SPEED.prompt,
          tools: [
            ...toolList(),
            { type: "system", name: "end_call", description: "Hang up when Brian says that's all, we're done, goodbye, or similar, after a short sign-off.", params: { system_tool_type: "end_call" } },
          ],
        },
      },
      tts: { model_id: "eleven_flash_v2", voice_id: VOICES.doug.id },
      asr: { keywords: ["Angus", "SimAngus", "heifer", "preg check", "open", "AI'd", "tattoo", "EPD", "CED", "Marb", "weaning", "pasture", "Harken Hills", "Osceola"] },
      turn: { turn_timeout: 10, ...SPEED.turn },
      conversation: { max_duration_seconds: 3600 },
    },
    platform_settings: {
      overrides: { conversation_config_override: { tts: { voice_id: true }, agent: { first_message: true } } },
    },
  };
}

/* Speed settings. Same model (Claude Sonnet), so answers are just as good; it just skips the slow
   "think it over" pass, runs lookups side by side, and starts working while Brian is finishing his sentence.
   If ElevenLabs ever rejects one of these, the agent is saved without them (see ensureAgent). */
const SPEED = {
  prompt: { reasoning_effort: "none", thinking_budget: 0, enable_reasoning_summary: false, enable_parallel_tool_calls: true },
  turn: {
    speculative_turn: true,
    // If an answer is still being worked on after 3 seconds, say a short filler instead of going quiet.
    soft_timeout_config: {
      timeout_seconds: 3, message: "One sec.", additional_soft_timeout_messages: ["Still pulling that up.", "Almost got it."],
      use_llm_generated_message: false, max_soft_timeouts_per_generation: 3, pause_after_filler: true, disable_until_first_user_message: true,
    },
  },
};
function withoutSpeed(cfg: ReturnType<typeof config>) {
  const c = structuredClone(cfg) as Json & { conversation_config: { agent: { prompt: Json }; turn: Json } };
  for (const k of Object.keys(SPEED.prompt)) delete c.conversation_config.agent.prompt[k];
  for (const k of Object.keys(SPEED.turn)) delete c.conversation_config.turn[k];
  return c;
}

let cached: { id: string; hash: string } | null = null;

async function call(path: string, init: RequestInit = {}) {
  const key = process.env.ELEVENLABS_API_KEY;
  if (!key) throw new Error("ELEVENLABS_API_KEY isn't set on the server.");
  const r = await fetch(`${API}${path}`, { ...init, headers: { "xi-api-key": key, "Content-Type": "application/json", ...(init.headers ?? {}) }, signal: AbortSignal.timeout(20_000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`ElevenLabs ${r.status}: ${JSON.stringify(j).slice(0, 500)}`);
  return j as Json;
}

/** Finds (or creates) the HPG Voice agent and makes sure it has the current prompt and tools. */
export async function ensureAgent() {
  const cfg = config();
  const hash = "cfg-" + createHash("sha1").update(JSON.stringify(cfg)).digest("hex").slice(0, 12);
  if (cached?.hash === hash) return cached.id;
  const id = process.env.ELEVENLABS_AGENT_ID
    ?? ((await call(`/agents?search=${encodeURIComponent(NAME)}&page_size=30`)).agents as { agent_id: string; name: string; tags?: string[] }[] | undefined)
      ?.find((a) => a.name === NAME)?.agent_id;
  if (!id) {
    const made = await call("/agents/create", { method: "POST", body: JSON.stringify({ ...cfg, tags: [hash] }) })
      .catch((e) => { console.error("agent create with speed settings failed, retrying without", e); return call("/agents/create", { method: "POST", body: JSON.stringify({ ...withoutSpeed(cfg), tags: [hash] }) }); });
    cached = { id: made.agent_id as string, hash };
    return cached.id;
  }
  const cur = await call(`/agents/${id}`);
  if (!((cur.tags as string[] | undefined) ?? []).includes(hash)) {
    await call(`/agents/${id}`, { method: "PATCH", body: JSON.stringify({ ...cfg, tags: [hash] }) })
      .catch((e) => { console.error("agent update with speed settings failed, retrying without", e); return call(`/agents/${id}`, { method: "PATCH", body: JSON.stringify({ ...withoutSpeed(cfg), tags: [hash] }) }); });
  }
  cached = { id, hash };
  return id;
}

export async function signedUrl(agentId: string) {
  const j = await call(`/conversation/get-signed-url?agent_id=${agentId}`);
  return j.signed_url as string;
}

/** ElevenLabs can't send null or free-form objects, so fill in nulls and parse the JSON strings back. */
export function repair(v: unknown, s: Json): unknown {
  if (Array.isArray(s.type)) {
    const types = s.type as string[];
    if (types.includes("null") && (v === undefined || v === "" || v === "null")) return null;
    const real = types.filter((t) => t !== "null");
    return real.length === 1 ? repair(v, { ...s, type: real[0] }) : parseMaybe(v);
  }
  const anyOf = s.anyOf as Json[] | undefined;
  if (anyOf) {
    if (v === undefined || v === "" || v === "null") return anyOf.some((x) => x.type === "null") ? null : v;
    const real = anyOf.filter((x) => x.type !== "null");
    return real.length === 1 ? repair(v, real[0]) : parseMaybe(v);
  }
  if (s.type === "object") {
    const o = parseMaybe(v);
    if (!o || typeof o !== "object" || Array.isArray(o)) return o;
    const props = (s.properties as Record<string, Json> | undefined) ?? {};
    const res: Json = { ...(o as Json) };
    for (const [k, ps] of Object.entries(props)) {
      const fixed = repair(res[k], ps);
      if (fixed !== undefined) res[k] = fixed; else delete res[k];
    }
    return res;
  }
  if (s.type === "array") { const arr = parseMaybe(v); return Array.isArray(arr) && s.items ? arr.map((x) => repair(x, s.items as Json)) : arr; }
  if ((s.type === "number" || s.type === "integer") && typeof v === "string" && v.trim() !== "" && !isNaN(Number(v))) return Number(v);
  if (s.type === "boolean" && typeof v === "string") return v === "true";
  return v;
}
function parseMaybe(v: unknown) { if (typeof v !== "string") return v; try { return JSON.parse(v); } catch { return v; } }
