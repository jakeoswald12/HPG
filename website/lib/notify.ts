import "server-only";
// Email (Resend) and text (Twilio). Until keys are set in Vercel, these return false and the page falls back
// to the visitor's own mail/text app so nothing is blocked.

export async function sendEmail(to: string, subject: string, html: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_FROM || "High Point Genetics <bulls@highpointbulls.com>", to, subject, html }),
  });
  return res.ok;
}

export async function sendText(to: string, body: string) {
  const sid = process.env.TWILIO_ACCOUNT_SID, tok = process.env.TWILIO_AUTH_TOKEN, from = process.env.TWILIO_FROM;
  if (!sid || !tok || !from) return false;
  const digits = to.replace(/\D/g, "");
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: { Authorization: "Basic " + Buffer.from(`${sid}:${tok}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ To: digits.length === 10 ? `+1${digits}` : `+${digits}`, From: from, Body: body }),
  });
  return res.ok;
}

export async function notifyBrian(subject: string, text: string) {
  const to = process.env.NOTIFY_EMAIL;
  if (!to) return false;
  return sendEmail(to, subject, `<pre style="font:15px/1.5 system-ui">${text.replace(/</g, "&lt;")}</pre>`);
}
