import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import Providers from "@/components/Providers";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import CookieNotice from "@/components/CookieNotice";
import { SITE_URL } from "@/lib/config";

const fraunces = localFont({ variable: "--font-fraunces", display: "swap", src: [
  { path: "./fonts/fraunces-latin-full-normal.woff2", style: "normal", weight: "100 900" },
  { path: "./fonts/fraunces-latin-full-italic.woff2", style: "italic", weight: "100 900" },
] });
const manrope = localFont({ variable: "--font-manrope", display: "swap", src: [{ path: "./fonts/manrope-latin-wght-normal.woff2", weight: "200 800" }] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "High Point Genetics · Angus & SimAngus Bulls · Osceola, Iowa", template: "%s · High Point Genetics" },
  description: "Registered Angus and SimAngus bulls with modest birth weights, breed-leading growth and easy dispositions. Annual bull sale at the ranch in Osceola, Iowa.",
  openGraph: { type: "website", siteName: "High Point Genetics", images: ["/img/site/pw102317-7557.jpg"] },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#fbf9f4" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${fraunces.variable} ${manrope.variable}`}>
      <body>
        <Providers>
          <Nav />
          <main className="min-h-[60vh]">{children}</main>
          <Footer />
          <CookieNotice />
        </Providers>
      </body>
    </html>
  );
}
