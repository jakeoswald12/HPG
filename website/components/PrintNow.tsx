"use client";
import { useEffect } from "react";
import { track } from "@/lib/track";
export default function PrintNow() {
  useEffect(() => { track("print_list"); const t = setTimeout(() => window.print(), 900); return () => clearTimeout(t); }, []);
  return <button onClick={() => window.print()} className="no-print btn mb-6">Print or save as PDF</button>;
}
