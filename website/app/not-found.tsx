import Link from "next/link";
export default function NotFound() {
  return (
    <div className="container-x flex min-h-[70vh] flex-col items-center justify-center pt-[72px] text-center">
      <h1 className="font-display text-[48px]">Page not found</h1>
      <p className="mt-3 text-soil">This page doesn&apos;t exist.</p>
      <div className="mt-8 flex gap-3"><Link href="/" className="btn-ghost">Home</Link><Link href="/bulls" className="btn">See the bulls</Link></div>
    </div>
  );
}
