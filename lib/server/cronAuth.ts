/** True when a request comes from Vercel Cron. Vercel sends the CRON_SECRET when one is set on the project;
    if none is set, it identifies itself as vercel-cron. Scheduled jobs only read data or send Brian's own
    summary, so a spoofed request can at worst run a job early. */
export function isCronRequest(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (secret) return req.headers.get("authorization") === `Bearer ${secret}`;
  return (req.headers.get("user-agent") ?? "").startsWith("vercel-cron");
}
