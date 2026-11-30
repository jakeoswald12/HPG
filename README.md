# High Point Genetics

Customer, sale-day and herd records for High Point Genetics (Osceola, IA).

- **Sale day:** check-in with buyer numbers, a live clerk grid shared by every laptop, invoices that apply the volume discount (3rd bull 3% … up to 10%), the per-bull take-home credit and carried-over credits, then print.
- **Records:** people and ranches, purchase history, private treaty sales, credits, reports and the AAA mailing list export.
- **Voice:** a phone-friendly page where you ask questions or make changes (notes, pasture moves, statuses, contact fixes) by voice or text. Every change can be undone.

Stack: Next.js on Vercel, Supabase (Postgres + auth). Only signed-in emails on the staff list can see any data.
The original 2026 check-in app is kept in `legacy/` for reference.

Customer data never goes in this repository.
