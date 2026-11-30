// Public values (safe to ship to the browser). Access is enforced by Supabase row-level security.
export const SUPABASE_URL =
  process.env.NEXT_PUBLIC_SUPABASE_URL || "https://hellxmbtjmecycqauxvg.supabase.co";
export const SUPABASE_ANON_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImhlbGx4bWJ0am1lY3ljcWF1eHZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzIyODI0NDcsImV4cCI6MjA4Nzg1ODQ0N30.TzZPgz5QhExSJl-RGRl2iL2u_0elZ7p7Uzo9hW50tPM";

export const BUSINESS = {
  name: "High Point Genetics",
  address1: "2039 HWY 69",
  address2: "Osceola, IA 50213",
  web: "highpointbulls.com",
};

/** Jake runs the app's behind-the-scenes tools (e.g. Brian's style guide on Descriptions); Brian doesn't see them. */
export const JAKE_EMAIL = "jakeoswald12@gmail.com";
