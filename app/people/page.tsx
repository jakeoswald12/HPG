"use client";
import Link from "next/link";
import { useState } from "react";
import PersonPicker from "@/components/PersonPicker";
import { useRouter } from "next/navigation";
import PersonForm, { emptyDraft, savePerson, type PersonDraft } from "@/components/PersonForm";

export default function People() {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<PersonDraft>({ ...emptyDraft });
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-4">
      <div className="flex items-center justify-between">
        <h1 className="h1">People</h1>
        <div className="flex gap-2">
          <Link className="btn-ghost" href="/reports">Lists & reports</Link>
          <button className="btn" onClick={() => setAdding(!adding)}>+ Add person</button>
        </div>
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
      <div className="card"><PersonPicker autoFocus onPick={(p) => router.push(`/people/${p.id}`)} /></div>
    </div>
  );
}
