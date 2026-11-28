"use client";
import Link from "next/link";
import { useState } from "react";
import PersonPicker from "@/components/PersonPicker";
import { Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import PersonForm, { emptyDraft, savePerson, type PersonDraft } from "@/components/PersonForm";

export default function People() {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<PersonDraft>({ ...emptyDraft });
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="mx-auto max-w-4xl space-y-5 px-4 py-6 md:py-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="h1">People</h1>
        <div className="flex gap-2">
          <Link className="btn-ghost" href="/reports">Lists & reports</Link>
          <button className="btn" onClick={() => setAdding(!adding)}><Plus className="h-4 w-4" />Add person</button>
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
      <PersonPicker autoFocus onPick={(p) => router.push(`/people/${p.id}`)} />
      <p className="px-1 text-sm text-stone-500">Type at least two letters of a name or ranch, or the last 4 digits of a phone number.</p>
    </div>
  );
}
