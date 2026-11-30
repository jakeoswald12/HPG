import { redirect } from "next/navigation";
// The old Genetics tab moved into /analytics (now titled Genetics). Keep old links working.
export default function GeneticsMoved() { redirect("/analytics?d=card"); }
