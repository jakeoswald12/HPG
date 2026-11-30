import { BUSINESS } from "@/lib/config";
import { money } from "@/lib/format";
import type { Line } from "@/lib/pricing";

export type ReceiptData = {
  date: string; name: string; ranch?: string; buyerNumber?: number | string; phone?: string;
  lines: (Line & { lot: string })[]; subtotal: number; takeHome: number; takeHomeLabel: string;
  other: number; otherNote?: string; credit: number; total: number; paid: number; checks?: string; papers?: boolean;
};

export default function Receipt({ r }: { r: ReceiptData }) {
  const due = r.total - r.paid;
  // Totals: price, then only the savings this buyer actually got, then what they owe. A $0 discount line is never shown,
  // so the buyer doesn't see savings they didn't qualify for.
  const volume = r.lines.reduce((a, l) => a + l.discount, 0);
  const savings = [
    { k: "Volume discount", v: volume },
    { k: r.takeHomeLabel || "Trucking discount", v: r.takeHome },
    { k: `Other discount${r.otherNote ? ` (${r.otherNote})` : ""}`, v: r.other },
    { k: "Credit from previous purchase", v: r.credit },
  ].filter((x) => x.v > 0);
  const saved = savings.reduce((a, x) => a + x.v, 0);
  return (
    <div className="print-page mx-auto min-w-[34rem] max-w-[8in] bg-white p-6 text-[13px] leading-snug text-black sm:p-10">
      <div className="text-center">
        <img src="/logo.png" alt="" className="mx-auto mb-1 h-14 w-auto" />
        <div className="mt-2">{r.date}</div>
      </div>
      <div className="mt-6 flex justify-between">
        <div><div><span className="font-semibold">Name:</span> {r.name}</div>{r.ranch && <div className="pl-12">{r.ranch}</div>}</div>
        <div className="text-right">{r.buyerNumber != null && <div><span className="font-semibold">Buyer #:</span> {r.buyerNumber}</div>}<div><span className="font-semibold">Cell phone:</span> {r.phone || "—"}</div></div>
      </div>
      <table className="mt-5 w-full border-collapse">
        <thead><tr className="border-b-2 border-black text-left"><th className="py-1 w-8"></th><th>Lot #</th><th className="text-right">Price</th>{volume > 0 && <><th className="text-right">Volume discount</th><th className="text-right">Net price</th></>}</tr></thead>
        <tbody>
          {r.lines.map((l, i) => (
            <tr key={i} className="border-b border-stone-300"><td className="py-1">{i + 1}</td><td>{l.lot}</td><td className="text-right">{money(l.price)}</td>
              {volume > 0 && <><td className="text-right">{l.discount ? `${money(l.discount)} (${l.pct}%)` : ""}</td><td className="text-right">{money(l.net)}</td></>}</tr>
          ))}
        </tbody>
      </table>
      <div className="ml-auto mt-3 w-80 space-y-1">
        <Row k="Price" v={money(r.subtotal)} />
        {savings.map((x) => <Row key={x.k} k={x.k} v={`−${money(x.v)}`} />)}
        {savings.length > 0 && <Row k="Total savings" v={`−${money(saved)}`} bold />}
        <div className="border-t-2 border-black pt-1"><Row k="Subtotal" v={money(r.total, true)} bold /></div>
        <Row k="Amount paid" v={money(r.paid, true)} />
        <Row k="Amount due" v={money(due, true)} bold />
        <Row k="Check #" v={r.checks || (r.paid ? "" : "Will pay later")} />
      </div>
      <div className="mt-10 flex justify-between text-stone-700">
        <div>{BUSINESS.address1}<br />{BUSINESS.address2}</div>
        <div className="text-right">Thank you for your business!<br />{BUSINESS.web}</div>
      </div>
    </div>
  );
}
function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return <div className={`flex justify-between ${bold ? "font-bold" : ""}`}><span>{k}</span><span>{v}</span></div>;
}
