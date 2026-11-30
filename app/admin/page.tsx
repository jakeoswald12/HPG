"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase/client";
import { useMe, type SaleEvent } from "@/lib/hooks";
import { JAKE_EMAIL } from "@/lib/config";
import UsageAnalytics from "@/components/UsageAnalytics";

type Staff = { email: string; name: string | null; role: string };

export default function Admin() {
  const me = useMe();
  const [staff, setStaff] = useState<Staff[]>([]);
  const [events, setEvents] = useState<SaleEvent[]>([]);
  const [email, setEmail] = useState(""); const [name, setName] = useState(""); const [role, setRole] = useState("volunteer");
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  async function load() {
    const sb = supabase();
    setStaff((await sb.from("staff").select("*").order("role")).data ?? []);
    setEvents((await sb.from("sale_events").select("*").eq("kind", "auction").order("year", { ascending: false })).data ?? []);
  }
  useEffect(() => { load(); }, []);
  const isAdmin = me?.role === "admin";

  async function runImport(file: File) {
    setBusy(true); setLog([]);
    const add = (m: string) => setLog((l) => [...l, m]);
    try {
      const bundle = JSON.parse(await file.text());
      if (bundle.format !== "hpg-history-v1") throw new Error("That isn't the HPG history file.");
      const sb = supabase();
      const { count } = await sb.from("sales").select("id", { count: "exact", head: true }).eq("created_by", "import");
      if ((count ?? 0) > 0 && !confirm(`History looks like it's already been imported (${count} sales). Import again anyway?`)) { setBusy(false); return; }
      const labels: Record<string, string> = { ev: "sales", ra: "ranches", pe: "people", cp: "phones & emails", ad: "addresses", pr: "ranch links", rel: "households", bi: "buyer numbers", lo: "lots", in: "invoices", sa: "sales records", sb: "buyers on sales", cr: "credits", pl: "Amstutz settlement lines", ac: "history notes" };
      for (const k of bundle.order as string[]) {
        const rows = bundle.data[k] as unknown[];
        let done = 0;
        for (let i = 0; i < rows.length; i += 250) {
          const { data, error } = await sb.rpc("import_chunk", { kind: k, payload: rows.slice(i, i + 250) });
          if (error) throw new Error(`${labels[k]}: ${error.message}`);
          done += Number(data);
        }
        add(`✓ ${done.toLocaleString()} ${labels[k] ?? k}`);
      }
      add("Done. History for 2023–2026 is loaded.");
    } catch (e: unknown) { add("✗ " + (e instanceof Error ? e.message : String(e))); }
    finally { setBusy(false); load(); }
  }

  if (!me) return null;
  return (
    <div className="mx-auto w-full max-w-[1800px] space-y-5 px-4 md:px-5 py-6 md:py-8">
      <h1 className="h1 page-title">Admin</h1>
      {!isAdmin && <p className="card">Only admins can change these settings.</p>}
      {me.email === JAKE_EMAIL && <UsageAnalytics />}
      <div className="card space-y-3">
        <h2 className="h2">People with access</h2>
        <p className="text-sm text-stone-600">Add someone&apos;s email here, then have them sign in with that same email. The sign-in page emails them a code, and after that their phone or computer stays signed in. Volunteers can check in, clerk and invoice. Admins can also change settings and import data.</p>
        <table className="grid-t"><thead><tr><th>Email</th><th>Name</th><th>Role</th><th></th></tr></thead>
          <tbody>{staff.map((s) => <tr key={s.email}><td>{s.email}</td><td>{s.name}</td><td>{s.role}</td>
            <td>{isAdmin && s.email !== me.email && <button className="btn-danger py-0.5" onClick={async () => { if (confirm(`Remove ${s.email}?`)) { await supabase().from("staff").delete().eq("email", s.email); load(); } }}>Remove</button>}</td></tr>)}</tbody></table>
        {isAdmin && <div className="flex flex-wrap gap-2">
          <input className="input w-64" placeholder="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <input className="input w-48" placeholder="name" value={name} onChange={(e) => setName(e.target.value)} />
          <select className="input w-40" value={role} onChange={(e) => setRole(e.target.value)}><option value="volunteer">Volunteer</option><option value="admin">Admin</option></select>
          <button className="btn" onClick={async () => { if (!email) return; await supabase().from("staff").insert({ email: email.trim().toLowerCase(), name: name || null, role }); setEmail(""); setName(""); load(); }}>Add</button>
        </div>}
      </div>
      <div className="card space-y-3">
        <h2 className="h2">Sale settings</h2>
        {events.map((e) => <EventSettings key={e.id} ev={e} disabled={!isAdmin} />)}
      </div>
      {isAdmin && (
        <div className="card space-y-2">
          <h2 className="h2">Import sale history (one time)</h2>
          <p className="text-sm text-stone-600">Loads the cleaned contacts and the 2023–2026 sales, invoices, credits and Amstutz settlements from <b>hpg-history-import.json</b>.</p>
          <input type="file" accept=".json" disabled={busy} onChange={(e) => e.target.files?.[0] && runImport(e.target.files[0])} />
          <ul className="text-sm">{log.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </div>
      )}
      <div className="card space-y-2">
        <h2 className="h2">Sign out of this device</h2>
        <p className="text-sm text-stone-600">Devices stay signed in on their own, so you normally never need this. Only use it on a computer that isn&apos;t yours.</p>
        <button className="btn-danger" onClick={async () => {
          if (!confirm("Sign out of this device? You'll need an emailed code to get back in.")) return;
          await supabase().auth.signOut({ scope: "local" }); window.location.href = "/login";
        }}>Sign out of this device</button>
      </div>
    </div>
  );
}

function EventSettings({ ev, disabled }: { ev: SaleEvent; disabled: boolean }) {
  const [s, setS] = useState({ date: ev.sale_date ?? "", perBull: ev.settings?.take_home_credit_per_bull ?? 100, start: ev.settings?.volume_discount?.start_at ?? 3, max: ev.settings?.volume_discount?.max_pct ?? 10 });
  const [saved, setSaved] = useState(false);
  return (
    <div className="flex flex-wrap items-end gap-2 border-b pb-3">
      <div className="w-24 font-semibold">{ev.year}</div>
      <div><label className="label">Sale date</label><input className="input" type="date" disabled={disabled} value={s.date} onChange={(e) => setS({ ...s, date: e.target.value })} /></div>
      <div><label className="label">Take-home credit / bull</label><input className="input w-28" type="number" disabled={disabled} value={s.perBull} onChange={(e) => setS({ ...s, perBull: Number(e.target.value) })} /></div>
      <div><label className="label">Discount starts at bull #</label><input className="input w-24" type="number" disabled={disabled} value={s.start} onChange={(e) => setS({ ...s, start: Number(e.target.value) })} /></div>
      <div><label className="label">Max discount %</label><input className="input w-24" type="number" disabled={disabled} value={s.max} onChange={(e) => setS({ ...s, max: Number(e.target.value) })} /></div>
      {!disabled && <button className="btn" onClick={async () => {
        await supabase().from("sale_events").update({ sale_date: s.date || null, settings: { ...ev.settings, take_home_credit_per_bull: s.perBull, volume_discount: { start_at: s.start, max_pct: s.max } } }).eq("id", ev.id);
        setSaved(true); setTimeout(() => setSaved(false), 1500);
      }}>{saved ? "Saved" : "Save"}</button>}
    </div>
  );
}
