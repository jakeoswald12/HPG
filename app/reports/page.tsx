import { redirect } from "next/navigation";

// The Reports tab was removed; Balances due now lives on Sales History.
export default function Reports() {
  redirect("/history#unpaid");
}
