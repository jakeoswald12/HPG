import { NextResponse } from "next/server";

// Short link printed as a QR code on mailers: highpointbulls.com/m/AB12CD → the site, tagged to that person.
export function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  return params.then(({ code }) => {
    const u = new URL(req.url);
    const to = new URL("/bulls", u.origin);
    to.searchParams.set("hp", code.toUpperCase());
    to.searchParams.set("utm_source", "mailer");
    to.searchParams.set("utm_medium", "qr");
    to.searchParams.set("utm_campaign", u.searchParams.get("c") ?? "2027-save-the-date");
    return NextResponse.redirect(to, 302);
  });
}
