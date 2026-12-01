import { redirect } from "next/navigation";

// Calves was folded into the Breeding tab (Calving / Weaning on its switch).
export default function Calving() {
  redirect("/breeding?view=calving");
}
