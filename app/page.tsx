"use client";
import Ask from "@/components/Ask";
import NotStaff from "@/components/NotStaff";
import { useMe } from "@/lib/hooks";

// The home page is the Ask screen: say or type a question, or tap a shortcut.
export default function Home() {
  const me = useMe();
  if (!me) return null;
  if (!me.staff) return <NotStaff email={me.email} />;
  return <Ask name={me.name} />;
}
