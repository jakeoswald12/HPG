"use client";
import { supabase } from "@/lib/supabase/client";
import { load, invalidate } from "@/lib/cache";
import { loadAll } from "@/lib/animals";
import { addDays, todayISO, type BreedingEvent, type Calving, type PastureBull, type Sire, type Weaning } from "@/lib/repro";
import type { RecordIn, ShownRow } from "@/lib/server/records";

/* Everything the Breeding and Calving & Weaning tabs show, in one cached load (a few thousand rows at most). */
export type Submission = { id: string; kind: "breeding" | "calving_weaning"; filename: string; row_count: number; label: string | null; created_by: string | null; created_at: string; sent_at: string | null };
export type Repro = { sires: Sire[]; bulls: PastureBull[]; events: BreedingEvent[]; calvings: Calving[]; weanings: Weaning[]; submissions: Submission[]; templates: { kind: string; fetched_at: string }[] };

const KEY = "repro";
async function loadRepro(): Promise<Repro> {
  const since = addDays(todayISO(), -3 * 365);
  const sb = supabase();
  const [sires, bulls, events, calvings, weanings, subs, tpl] = await Promise.all([
    loadAll<Sire>("breeding_sires", "*"),
    loadAll<PastureBull>("pasture_bulls", "*"),
    loadAll<BreedingEvent>("breeding_events", "*", (q) => (q as unknown as { gte: (c: string, v: string) => unknown }).gte("event_on", since)),
    loadAll<Calving>("calvings", "*", (q) => (q as unknown as { gte: (c: string, v: string) => unknown }).gte("born_on", since)),
    loadAll<Weaning>("weanings", "*", (q) => (q as unknown as { gte: (c: string, v: string) => unknown }).gte("weighed_on", since)),
    sb.from("aaa_submissions").select("*").order("created_at", { ascending: false }).limit(30),
    sb.from("aaa_templates").select("kind,fetched_at"),
  ]);
  return { sires, bulls, events, calvings, weanings, submissions: (subs.data ?? []) as Submission[], templates: (tpl.data ?? []) as { kind: string; fetched_at: string }[] };
}
export const reproData = (force = false) => load<Repro>(KEY, loadRepro, force);
export const reloadRepro = () => { invalidate(KEY); return reproData(true); };

/** Save records typed into a form (same matching as Voice). `check` = preview only. */
export async function saveRecords(records: RecordIn[], check = false): Promise<{ saved?: number; preview?: ShownRow[]; problems?: { input: RecordIn; error: string }[]; error?: string }> {
  const r = await fetch("/api/records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ records, check }) });
  const j = await r.json().catch(() => ({ error: "Couldn't save." }));
  if (!r.ok && !j.error) j.error = `Couldn't save (${r.status}).`;
  if (!check && j.saved) await reloadRepro();
  return j;
}

export async function deleteRow(table: "breeding_events" | "calvings" | "weanings" | "pasture_bulls", id: string) {
  const { error } = await supabase().from(table).delete().eq("id", id);
  if (error) throw new Error(error.message);
  await reloadRepro();
}
export async function updateRow(table: "breeding_events" | "calvings" | "weanings" | "pasture_bulls" | "breeding_sires", id: string, patch: Record<string, unknown>) {
  const { error } = await supabase().from(table).update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  await reloadRepro();
}
export async function approveBatch(batch_id: string, action: "approve" | "discard") {
  const r = await fetch("/api/records/approve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ batch_id, action }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn't save.");
  await reloadRepro();
}
export async function addSire(s: { name: string; reg_no?: string | null; kind: "ai" | "herd"; animal_id?: string | null; assn?: string }) {
  const { data, error } = await supabase().from("breeding_sires").insert({ ...s, reg_no: s.reg_no?.trim() || null, assn: s.assn ?? "AAA" }).select("*").single();
  if (error) throw new Error(/duplicate/.test(error.message) ? "That bull is already on the list." : error.message);
  await reloadRepro();
  return data as Sire;
}
export async function turnBull(pasture_id: string, sire_id: string, on: string) {
  const { data } = await supabase().auth.getUser();
  const { error } = await supabase().from("pasture_bulls").insert({ pasture_id, sire_id, turned_in: on, created_by: data.user?.email ?? null });
  if (error) throw new Error(error.message);
  await reloadRepro();
}

/* ---------- AAA files ---------- */
export type AaaCheck = { rows: number; cows?: number; problems: { who: string; issue: string; fix?: string; href?: string }[]; preview: Record<string, string | number | null>[] };
export async function aaaCheck(kind: "breeding" | "calving_weaning", season: string, all = false): Promise<AaaCheck> {
  const r = await fetch(`/api/aaa/${kind}?season=${season}${all ? "&all=1" : ""}`);
  const j = await r.json();
  if (!r.ok) throw new Error(j.error ?? "Couldn't check.");
  return j;
}
export async function aaaDownload(kind: "breeding" | "calving_weaning", season: string, all = false) {
  const r = await fetch(`/api/aaa/${kind}?season=${season}&download=1${all ? "&all=1" : ""}`);
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn't make the file.");
  const blob = await r.blob();
  const name = (r.headers.get("Content-Disposition") ?? "").match(/filename="([^"]+)"/)?.[1] ?? "aaa.xlsx";
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  await reloadRepro();
  return r.headers.get("X-Submission-Id");
}
export async function aaaMarkSent(kind: "breeding" | "calving_weaning", submission_id: string) {
  const r = await fetch(`/api/aaa/${kind}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ submission_id }) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? "Couldn't mark it.");
  await reloadRepro();
}
