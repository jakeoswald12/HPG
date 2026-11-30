"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Download, Mail, Loader2 } from "lucide-react";
import Link from "next/link";
import { track, visitorId } from "@/lib/track";
import { useFavorites } from "@/components/Providers";

type Kind = "digital" | "mail";
const STATES = "AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY".split(" ");
const SAVED = "hp_contact";

export default function CatalogForms({ initial = "digital", gate = false, onDone }: { initial?: Kind; gate?: boolean; onDone?: (first: string) => void }) {
  const [kind, setKind] = useState<Kind>(initial);
  const { setKnown } = useFavorites();
  const [f, setF] = useState({ first: "", last: "", email: "", phone: "", line1: "", city: "", state: "IA", zip: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState<null | { kind: Kind; pdf: string | null }>(null);
  const [started, setStarted] = useState(false);

  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(SAVED) || "null"); if (s) setF((o) => ({ ...o, ...s })); } catch { /* */ } }, []);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    if (!started) { setStarted(true); track("form_start", { title: `catalog_${kind}` }); }
    setF((o) => ({ ...o, [k]: e.target.value }));
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr("");
    track("form_submit", { title: `catalog_${kind}` });
    const r = await fetch("/api/catalog-request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...f, kind, v: visitorId() }) })
      .then((r) => r.json()).catch(() => ({ error: "Connection problem — please try again." }));
    setBusy(false);
    if (r.error) { setErr(r.error); track("form_error", { title: `catalog_${kind}`, meta: { error: r.error } }); return; }
    try { localStorage.setItem(SAVED, JSON.stringify(f)); localStorage.setItem("hp_known", "1"); } catch { /* */ }
    setKnown(f.first);
    if (gate) { onDone?.(f.first); scrollTo({ top: 0 }); return; }
    setDone({ kind, pdf: r.pdf });
    if (r.pdf) window.open(r.pdf, "_blank", "noopener");
  }

  if (done) return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="card p-8 text-center sm:p-10">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sage/15 text-sage"><Check size={28} /></div>
      <h3 className="mt-5 font-display text-[30px]">{done.kind === "mail" ? "It's on its way." : "Your catalog is open."}</h3>
      <p className="mx-auto mt-3 max-w-md text-[16px] text-soil">
        {done.kind === "mail" ? `Thanks, ${f.first}. We'll drop a printed sale book in the mail to ${f.line1}. In the meantime, the whole offering is online.` : `Thanks, ${f.first}. The digital sale book opened in a new tab.`}
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        {done.pdf && <a href={done.pdf} target="_blank" rel="noreferrer" className="btn-ghost"><Download size={18} /> Open the sale book again</a>}
        <Link href="/bulls?start=1" className="btn" data-track="cta_find_bulls" data-track-meta='{"where":"catalog_thanks"}'>Find bulls for my herd</Link>
      </div>
    </motion.div>
  );

  return (
    <form onSubmit={submit} className="card overflow-hidden">
      <div className="grid grid-cols-2 border-b border-ink/[0.07] p-2">
        {([["digital", gate ? "Just the online catalog" : "Digital catalog", Download], ["mail", gate ? "Online + mail me a copy" : "Mail me a printed copy", Mail]] as const).map(([k, label, Icon]) => (
          <button key={k} type="button" onClick={() => { setKind(k); track("click", { title: "catalog_kind", meta: { kind: k } }); }}
            className={`relative flex items-center justify-center gap-2 rounded-2xl px-3 py-3.5 text-[14px] font-semibold transition sm:text-[15px] ${kind === k ? "text-white" : "text-soil hover:bg-bone"}`}>
            {kind === k && <motion.span layoutId="kind-pill" className="absolute inset-0 rounded-2xl bg-ink" transition={{ type: "spring", stiffness: 400, damping: 34 }} />}
            <Icon size={18} className="relative" /><span className="relative">{label}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-4 p-6 sm:grid-cols-2 sm:p-8">
        <label><span className="field-label">First name</span><input required autoComplete="given-name" className="field" value={f.first} onChange={set("first")} /></label>
        <label><span className="field-label">Last name</span><input required autoComplete="family-name" className="field" value={f.last} onChange={set("last")} /></label>
        <label><span className="field-label">Email</span><input required type="email" autoComplete="email" inputMode="email" className="field" value={f.email} onChange={set("email")} /></label>
        <label><span className="field-label">Phone</span><input required type="tel" autoComplete="tel" inputMode="tel" className="field" value={f.phone} onChange={set("phone")} /></label>
        <label className="sm:col-span-2"><span className="field-label">Mailing address</span><input required autoComplete="address-line1" className="field" value={f.line1} onChange={set("line1")} placeholder="Street or rural route" /></label>
        <div className="grid grid-cols-[1fr_90px_110px] gap-3 sm:col-span-2">
          <label><span className="field-label">City</span><input required autoComplete="address-level2" className="field" value={f.city} onChange={set("city")} /></label>
          <label><span className="field-label">State</span><select className="field !px-3" value={f.state} onChange={set("state")}>{STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label><span className="field-label">ZIP</span><input required autoComplete="postal-code" inputMode="numeric" className="field" value={f.zip} onChange={set("zip")} /></label>
        </div>
        <AnimatePresence>{err && <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-[14px] font-semibold text-ember sm:col-span-2">{err}</motion.p>}</AnimatePresence>
        <button disabled={busy} className="btn mt-1 sm:col-span-2 !min-h-14 !text-[16px]">
          {busy ? <Loader2 className="animate-spin" size={20} /> : kind === "mail" ? <Mail size={19} /> : <Download size={19} />}
          {gate ? (kind === "mail" ? "Open the catalog & mail me a copy" : "Open the catalog") : kind === "mail" ? "Mail me the sale book" : "Get the digital catalog"}
        </button>
        <p className="text-center text-[12.5px] text-dust sm:col-span-2">We&apos;ll only use this to send sale information. No spam, ever. <Link href="/privacy" className="underline">Privacy</Link></p>
      </div>
    </form>
  );
}
