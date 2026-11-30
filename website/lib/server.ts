import "server-only";

export const geo = (h: Headers) => {
  const dec = (v: string | null) => { try { return v ? decodeURIComponent(v) : undefined; } catch { return v ?? undefined; } };
  return { city: dec(h.get("x-vercel-ip-city")), region: h.get("x-vercel-ip-country-region") ?? undefined, country: h.get("x-vercel-ip-country") ?? undefined };
};

export function client(h: Headers) {
  const ua = h.get("user-agent") ?? "";
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || undefined;
  const device = /iPad|Tablet/i.test(ua) ? "Tablet" : /iPhone|Android.+Mobile|Mobile/i.test(ua) ? "Phone" : "Computer";
  const browser = /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : /FBAN|FBAV/.test(ua) ? "Facebook" : "Other";
  const os = /iPhone|iPad|iOS/.test(ua) ? "iOS" : /Android/.test(ua) ? "Android" : /Mac OS X/.test(ua) ? "macOS" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Other";
  return { ip, ua: ua.slice(0, 400), device, browser, os };
}
