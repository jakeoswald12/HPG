import { redirect } from "next/navigation";

// Ask is the home page now; keep old links and home-screen shortcuts working.
export default function Brian() { redirect("/"); }
