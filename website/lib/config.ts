// Public values only. Supabase row-level security protects everything; the website reaches data through
// a handful of security-definer functions (site_*) that expose only what is already printed in the sale book.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hellxmbtjmecycqauxvg.supabase.co";
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhlbGx4bWJ0am1lY3ljcWF1eHZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIyODI0NDcsImV4cCI6MjA4Nzg1ODQ0N30.TzZPgz5QhExSJl-RGRl2iL2u_0elZ7p7Uzo9hW50tPM";

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "https://highpointbulls.com";

/** The catalog shown on the site. Swap to 2027 when that sale's lots are loaded into the app. */
export const CATALOG_YEAR = 2026;

export const SALE = {
  number: "19th",
  title: "19th Annual Bull Sale",
  date: "2027-02-27T13:00:00-06:00",
  dateLabel: "Saturday, February 27, 2027",
  timeLabel: "1:00 PM CST",
  place: "At the ranch · Osceola, Iowa",
  bulls: "Selling 180+ Angus & SimAngus bulls",
  onlineBidding: {
    name: "DVAuction",
    url: "https://www.dvauction.com/events/288557-high-point-genetics-19th-annual-2-27-27",
    registerUrl: "https://www.dvauction.com/events/288557-high-point-genetics-19th-annual-2-27-27",
  },
  pdfUrl: "https://www.pasturetopublish.com/salebooks/ranch-637454504044176507/highpointgenetics02282026api/flip-book/#1",
};

export const CONTACT = {
  brian: { name: "Brian Oswald", phone: "(641) 223-2023", tel: "+16412232023" },
  mindy: { name: "Mindy Oswald", phone: "(641) 414-7055", tel: "+16414147055" },
  email: "highpointbulls@gmail.com",
  farm: { line1: "1071 Harken Hills Drive", line2: "Osceola, Iowa 50213" },
  mailing: { line1: "2039 Highway 69", line2: "Osceola, IA 50213" },
  mapUrl: "https://maps.google.com/?q=1071+Harken+Hills+Drive+Osceola+IA+50213",
};

export const SALE_PERKS = [
  "Modest to easy calving with breed leading growth and performance",
  "Easy-going dispositions",
  "Volume discounts",
  "Free delivery within 250 miles",
  "Fertility tested and soundness exam prior to the sale",
  "Shared first season breeding guaranty",
  "Genomic testing on all Angus bulls",
  "Excellent selection with many ½ and ¾ brothers",
];
