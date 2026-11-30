"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, X } from "lucide-react";
import Funnel from "@/components/people/Funnel";
import StatusSelect from "@/components/people/StatusSelect";
import { addNoteToMany, cachedPeople, onPeople, refreshPeople, setManyStatuses, type PersonRow } from "@/lib/people";
import BulkBar, { AllBox, bulkBtn } from "@/components/BulkBar";
import { money } from "@/lib/format";
import PersonForm, { emptyDraft, savePerson, type PersonDraft } from "@/components/PersonForm";
import { SortTh, compareValues, type SortState } from "@/components/Sortable";
import { ListPage, PAGE_SIZE, Pager, Segmented, TableBox } from "@/components/DataTable";
import MultiSelect from "@/components/MultiSelect";
import { STATUSES, currentStatus, type StatusKey } from "@/lib/status";

type Person = PersonRow;

const TEXT_KEYS = ["name", "ranch", "loc", "phone", "email"];

const get = (p: Person, key: string): unknown =>
  key === "name" ? `${p.last_name.trim() || p.first_name} ${p.first_name}` : key === "ranch" ? p.ranch : key === "loc" ? [p.state, p.city].filter(Boolean).join(" ")
  : key === "phone" ? p.phone : key === "email" ? p.email : key === "status" ? STATUSES.findIndex((s) => s.key === currentStatus(p)) : key === "head" ? p.head
  : key === "spent" ? Number(p.total_spent) : key === "sales" ? p.years_bought : key === "first" ? p.first_year : key === "last" ? p.last_year : null;

export default function People() {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<PersonDraft>({ ...emptyDraft });
  const [err, setErr] = useState<string | null>(null);

  const [rows, setRows] = useState<Person[] | null>(null);
  const [q, setQ] = useState("");
  const [kind, setKind] = useState<string[]>([]);
  const [recency, setRecency] = useState<"any" | "recent" | "lapsed">("any");
  const [state, setState] = useState("");
  const [sort, setSort] = useState<NonNullable<SortState>>({ key: "spent", dir: "desc" });
  const [page, setPage] = useState(0);
  const since = new Date().getFullYear() - 3;
  const [view, setViewState] = useState<"table" | "funnel">("table");
  const [moveErr, setMoveErr] = useState<string | null>(null);
  useEffect(() => { try { if (localStorage.getItem("hpg_people_view") === "funnel") setViewState("funnel"); } catch { /* default */ } }, []);
  const setView = (v: "table" | "funnel") => { setViewState(v); try { localStorage.setItem("hpg_people_view", v); } catch { /* fine */ } };
  useEffect(() => { if (!moveErr) return; const t = setTimeout(() => setMoveErr(null), 6000); return () => clearTimeout(t); }, [moveErr]);

  useEffect(() => { const c = cachedPeople(); if (c) setRows(c); const off = onPeople(setRows); refreshPeople().then(setRows); return off; }, []);
  useEffect(() => { setPage(0); }, [q, kind, recency, state, sort]);
  const [picks, setPicks] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<null | "status" | "note">(null);
  const [bulkMsg, setBulkMsg] = useState<string | null>(null);
  useEffect(() => { if (!bulkMsg) return; const t = setTimeout(() => setBulkMsg(null), 6000); return () => clearTimeout(t); }, [bulkMsg]);
  const pick = (id: string) => setPicks((cur) => { const n = new Set(cur); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const clearPicks = () => { setPicks(new Set()); setBulk(null); };

  const states = useMemo(() => [...new Set((rows ?? []).map((p) => p.state?.trim().toUpperCase()).filter((s): s is string => !!s))].sort(), [rows]);

  const shown = useMemo(() => {
    if (!rows) return [];
    const t = q.trim().toLowerCase();
    const digits = t.replace(/\D/g, "");
    return rows.filter((p) =>
      (!kind.length || kind.includes(currentStatus(p))) &&
      (recency === "any" || (recency === "recent" ? (p.last_year ?? 0) >= since : p.head > 0 && (p.last_year ?? 0) < since)) &&
      (!state || p.state?.trim().toUpperCase() === state) &&
      (!t || `${p.first_name} ${p.last_name}`.toLowerCase().includes(t) || [p.ranch, p.city, p.email].some((x) => (x ?? "").toLowerCase().includes(t))
        || (digits.length >= 4 && (p.phone ?? "").replace(/\D/g, "").includes(digits))))
      .sort((a, b) => compareValues(get(a, sort.key), get(b, sort.key), sort.dir) || compareValues(get(a, "name"), get(b, "name"), "asc"));
  }, [rows, q, kind, recency, state, sort, since]);

  const slice = shown.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const go = (p: number) => { setPage(Math.max(0, Math.min(pages - 1, p))); if (window.innerWidth < 768) window.scrollTo({ top: 0 }); };
  const toggle = (key: string) => setSort((s) => s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: TEXT_KEYS.includes(key) ? "asc" : "desc" });
  const filtered = q || kind.length > 0 || recency !== "any" || state;

  return (
    <ListPage>
      <h1 className="h1 page-title">People</h1>
      <div className="shrink-0 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-stone-400" />
            <input className="input pl-11" placeholder="Search name, ranch, town, email or last 4 of phone" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button className="btn shrink-0" onClick={() => setAdding(!adding)}><Plus className="h-4 w-4" />Add person</button>
        </div>
        {adding && (
          <div className="card space-y-3">
            <PersonForm draft={draft} onChange={setDraft} />
            <button className="btn" onClick={async () => {
              try { const { id } = await savePerson(draft); router.push(`/people/${id}`); } catch (e: unknown) { setErr(e instanceof Error ? e.message : String(e)); }
            }}>Save</button>
            {err && <p className="text-red-700">{err}</p>}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <MultiSelect className="w-56" placeholder="Any status" value={kind} onChange={setKind}
            options={STATUSES.map((st) => ({ key: st.key, label: st.label }))}
            summary={(sel) => sel.length === 1 ? sel[0].label : `${sel.length} statuses`} />
          <Segmented label="Last purchase" value={recency} onChange={setRecency} options={[["any", "Any time"], ["recent", `Bought since ${since}`], ["lapsed", `Not back since ${since}`]] as const} />
          <select className="input min-h-9 w-auto rounded-lg py-1.5 text-sm" value={state} onChange={(e) => setState(e.target.value)} aria-label="State">
            <option value="">All states</option>{states.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          {filtered && <button className="inline-flex items-center gap-1 px-2 text-sm text-stone-500 hover:text-stone-900" onClick={() => { setQ(""); setKind([]); setRecency("any"); setState(""); }}><X className="h-4 w-4" />Clear</button>}
          <div className="ml-auto flex items-center gap-3">
            {moveErr && <span className="text-sm text-red-700">Couldn&apos;t save: {moveErr}</span>}
            <Segmented label="View" value={view} onChange={setView} options={[["table", "Table"], ["funnel", "Funnel"]] as const} />
          </div>
        </div>
      </div>
      <BulkBar count={picks.size} noun="person" plural="people" onClear={clearPicks}
        panel={bulk === "status" ? <BulkStatus n={picks.size} onSave={async (to, reason) => { await setManyStatuses([...picks], to, reason); setBulkMsg(`Status changed for ${picks.size} ${picks.size === 1 ? "person" : "people"}.`); clearPicks(); }} />
          : bulk === "note" ? <BulkNote n={picks.size} onSave={async (note) => { await addNoteToMany([...picks], note); setBulkMsg(`Note added to ${picks.size} ${picks.size === 1 ? "person" : "people"}.`); clearPicks(); }} /> : undefined}>
        <button className={bulkBtn(bulk === "status")} onClick={() => setBulk(bulk === "status" ? null : "status")}>Change status</button>
        <button className={bulkBtn(bulk === "note")} onClick={() => setBulk(bulk === "note" ? null : "note")}>Add a note</button>
      </BulkBar>
      {bulkMsg && <p className="shrink-0 text-sm text-stone-600">{bulkMsg}</p>}
      {view === "funnel" ? (<>
        {rows ? <Funnel rows={shown} onError={setMoveErr} /> : <div className="py-6 text-center text-stone-500">Loading…</div>}
        <div className="shrink-0 text-sm text-stone-500">{shown.length.toLocaleString()} people · drag a card to another column to change their status</div>
      </>) : (<>
      <TableBox resetKey={`${page}|${q}|${kind.join()}|${recency}|${state}|${sort.key}|${sort.dir}`}>
        <table className="grid-t">
          <thead><tr>
            <th className="w-8"><AllBox total={shown.length} picked={shown.filter((p) => picks.has(p.person_id)).length} onAll={(on) => setPicks((cur) => { const n = new Set(cur); shown.forEach((p) => on ? n.add(p.person_id) : n.delete(p.person_id)); return n; })} /></th>
            <SortTh k="name" sort={sort} onSort={toggle}>Name</SortTh><SortTh k="ranch" sort={sort} onSort={toggle}>Ranch</SortTh><SortTh k="loc" sort={sort} onSort={toggle}>Location</SortTh>
            <SortTh k="phone" sort={sort} onSort={toggle}>Phone</SortTh><SortTh k="email" sort={sort} onSort={toggle}>Email</SortTh><SortTh k="status" sort={sort} onSort={toggle}>Status</SortTh>
            <SortTh k="head" sort={sort} onSort={toggle} right>Head</SortTh><SortTh k="spent" sort={sort} onSort={toggle} right>Spent</SortTh><SortTh k="sales" sort={sort} onSort={toggle} right>Sales</SortTh>
            <SortTh k="first" sort={sort} onSort={toggle} right>First</SortTh><SortTh k="last" sort={sort} onSort={toggle} right>Last</SortTh>
          </tr></thead>
          <tbody>
            {slice.map((p) => (
              <tr key={p.person_id} className={picks.has(p.person_id) ? "bg-stone-50" : ""}>
                <td><input type="checkbox" aria-label={`Select ${p.first_name} ${p.last_name}`} className="h-4 w-4 align-middle" checked={picks.has(p.person_id)} onChange={() => pick(p.person_id)} /></td>
                <td className="whitespace-nowrap"><Link className="font-medium underline" href={`/people/${p.person_id}`}>{p.first_name} {p.last_name}</Link></td>
                <td className="max-w-48 truncate text-stone-600" title={p.ranch ?? ""}>{p.ranch}</td>
                <td className="whitespace-nowrap text-stone-600">{[p.city, p.state].filter(Boolean).join(", ")}</td>
                <td className="whitespace-nowrap tabular-nums text-stone-600">{p.phone}</td>
                <td className="max-w-56 truncate text-stone-600" title={p.email ?? ""}>{p.email}</td>
                <td className="whitespace-nowrap"><StatusSelect p={p} onError={setMoveErr} /></td>
                <td className="text-right tabular-nums">{p.head || ""}</td>
                <td className="whitespace-nowrap text-right tabular-nums">{p.head ? money(Number(p.total_spent)) : ""}</td>
                <td className="text-right tabular-nums">{p.years_bought || ""}</td>
                <td className="text-right tabular-nums text-stone-600">{p.first_year ?? ""}</td>
                <td className="text-right tabular-nums text-stone-600">{p.last_year ?? ""}</td>
              </tr>
            ))}
            {rows && !slice.length && <tr><td colSpan={12} className="py-6 text-center text-stone-500">No one matches.</td></tr>}
            {!rows && <tr><td colSpan={12} className="py-6 text-center text-stone-500">Loading…</td></tr>}
          </tbody>
        </table>
      </TableBox>
      <Pager page={page} total={shown.length} onPage={go} noun="people" />
      </>)}
    </ListPage>
  );
}

function BulkStatus({ n, onSave }: { n: number; onSave: (to: StatusKey, reason: string | null) => Promise<void> }) {
  const [to, setTo] = useState<StatusKey>("warm");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="w-56"><span className="label">New status</span>
        <select className="input" value={to} onChange={(e) => setTo(e.target.value as StatusKey)}>{STATUSES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}</select></label>
      {to === "closed" && <label className="min-w-48 flex-1"><span className="label">Why closed</span><input className="input" placeholder="e.g. sold out, passed away" value={reason} onChange={(e) => setReason(e.target.value)} /></label>}
      <button className="btn" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { await onSave(to, reason.trim() || null); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } }}>{busy ? "Saving…" : `Set for ${n}`}</button>
      {err && <p className="w-full text-sm text-red-700">{err}</p>}
    </div>
  );
}

function BulkNote({ n, onSave }: { n: number; onSave: (note: string) => Promise<void> }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="space-y-2">
      <label className="block"><span className="label">Note for each of the {n}</span>
        <textarea className="input min-h-20" placeholder="e.g. Mailed 2027 sale catalog" value={note} onChange={(e) => setNote(e.target.value)} /></label>
      <button className="btn" disabled={busy || !note.trim()} onClick={async () => { setBusy(true); setErr(null); try { await onSave(note.trim()); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); } }}>{busy ? "Saving…" : "Add note"}</button>
      {err && <p className="text-sm text-red-700">{err}</p>}
    </div>
  );
}
