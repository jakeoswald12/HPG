import Link from "next/link";
export default function NotFound() {
  return (
    <div className="container-x flex min-h-[70vh] flex-col items-center justify-center pt-[72px] text-center">
      <p className="eyebrow">404</p>
      <h1 className="mt-3 font-display text-[48px]">This one got through the gate.</h1>
      <p className="mt-3 text-soil">The page you&apos;re after isn&apos;t here.</p>
      <div className="mt-8 flex gap-3"><Link href="/" className="btn-ghost">Home</Link><Link href="/bulls" className="btn">See the bulls</Link></div>
    </div>
  );
}
