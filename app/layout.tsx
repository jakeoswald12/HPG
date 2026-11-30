import type { Metadata, Viewport } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import UsageTracker from "@/components/UsageTracker";

export const metadata: Metadata = {
  title: "High Point Genetics",
  description: "Customers, bulls and sale day for High Point Genetics",
  appleWebApp: { capable: true, title: "HPG", statusBarStyle: "default" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Pages without the sidebar (login, display, print) drop its left offset before first paint. */}
        <script dangerouslySetInnerHTML={{ __html: `try{var d=document.documentElement,p=location.pathname;if(/^\\/(login|display)/.test(p)||p.indexOf("/print")>-1)d.dataset.nav="off"}catch(e){}` }} />
      </head>
      <body>
        <Nav />
        <UsageTracker />
        <main>{children}</main>
      </body>
    </html>
  );
}
