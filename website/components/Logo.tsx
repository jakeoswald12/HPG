import Image from "next/image";

/** The High Point Genetics logo (original artwork). `light` swaps to the white-type version for dark backgrounds. */
export default function Logo({ light = false, className = "h-9 w-auto" }: { light?: boolean; className?: string }) {
  return <Image src={light ? "/img/brand/logo-light.png" : "/img/brand/logo.png"} alt="High Point Genetics" width={954} height={318} priority className={className} />;
}
export function Mark({ className = "h-10 w-auto" }: { className?: string }) {
  return <Image src="/img/brand/logo.png" alt="High Point Genetics" width={954} height={318} className={className} />;
}
