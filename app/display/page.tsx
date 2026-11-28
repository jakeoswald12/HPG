"use client";
import { useEffect, useState } from "react";
import type { PersonDraft } from "@/components/PersonForm";

type Msg = { type: "person"; draft: PersonDraft } | { type: "number"; number: number; name: string } | { type: "clear" };

export default function Display() {
  const [msg, setMsg] = useState<Msg | null>(null);
  useEffect(() => {
    const bc = new BroadcastChannel("hpg-display");
    bc.onmessage = (e) => setMsg(e.data);
    return () => bc.close();
  }, []);
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-white p-8 text-center">
      <img src="/logo.png" alt="High Point Genetics" className="h-28 w-auto" />
      {!msg || msg.type === "clear" ? (
        <p className="text-3xl text-neutral-500">Welcome! Please give your name to the person at the table.</p>
      ) : msg.type === "number" ? (
        <div>
          <div className="text-2xl uppercase tracking-widest text-neutral-500">Your buyer number</div>
          <div className="text-[12rem] font-black leading-none">{msg.number}</div>
          <div className="text-4xl">{msg.name}</div>
          <p className="mt-6 text-2xl text-neutral-500">Good luck today!</p>
        </div>
      ) : (
        <div className="w-full max-w-3xl space-y-3 text-left text-3xl">
          <p className="text-center text-xl uppercase tracking-widest text-neutral-500">Please check your information</p>
          <div className="rounded-2xl border-2 border-neutral-900 p-8 leading-relaxed">
            <div className="text-5xl font-bold">{msg.draft.first_name} {msg.draft.last_name}</div>
            {msg.draft.ranch && <div>{msg.draft.ranch}</div>}
            <div>{msg.draft.line1}</div>
            <div>{[msg.draft.city, msg.draft.state].filter(Boolean).join(", ")} {msg.draft.zip}</div>
            <div>{msg.draft.phone}</div>
            <div>{msg.draft.email}</div>
          </div>
        </div>
      )}
    </div>
  );
}
