/* High Point Genetics: page-view counter and "Get the sale book" form for highpointbulls.com.
   Add once, site-wide:  <script src="https://hpg-eight.vercel.app/hpg-site.js" async></script>
   Form: put <div id="hpg-salebook"></div> where it should appear (with the script on the page). */
(function () {
  var API = "https://hpg-eight.vercel.app";
  var KEY = "hpg_vid";
  function vid() {
    var v = null;
    try { v = localStorage.getItem(KEY); } catch (e) {}
    if (!v) { var m = document.cookie.match(/(?:^|; )hpg_vid=([A-Za-z0-9_-]+)/); v = m && m[1]; }
    if (!v) {
      var a = new Uint8Array(12); (window.crypto || window.msCrypto).getRandomValues(a);
      v = Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
    }
    try { localStorage.setItem(KEY, v); } catch (e) {}
    document.cookie = "hpg_vid=" + v + "; path=/; max-age=" + 60 * 60 * 24 * 730 + "; SameSite=Lax";
    return v;
  }
  var V = vid();
  function send(path, body) {
    var s = JSON.stringify(body);
    if (navigator.sendBeacon && path === "/api/visit") { navigator.sendBeacon(API + path, s); return Promise.resolve(null); }
    return fetch(API + path, { method: "POST", headers: { "Content-Type": "text/plain" }, body: s }).then(function (r) { return r.json(); });
  }

  // Page view
  if (!/^(localhost|127\.)/.test(location.hostname)) {
    send("/api/visit", { v: V, path: location.pathname + location.hash, title: document.title, ref: document.referrer && document.referrer.indexOf(location.host) < 0 ? document.referrer : "" });
  }

  // Sale book form
  function form(el) {
    var now = new Date(), latest = now.getMonth() >= 2 ? now.getFullYear() : now.getFullYear() - 1;
    if (latest > 2026) latest = 2026; /* newest book on file; update as books are added */
    var years = []; for (var y = latest; y >= 2022; y--) years.push(y);
    el.innerHTML =
      '<form class="hpg-f" novalidate>' +
      '<div class="hpg-r"><input name="first" placeholder="First name" required><input name="last" placeholder="Last name"></div>' +
      '<input name="email" type="email" placeholder="Email" required>' +
      '<input name="phone" type="tel" placeholder="Phone (optional)">' +
      '<select name="year">' + years.map(function (y) { return '<option value="' + y + '">' + y + " sale book</option>"; }).join("") + "</select>" +
      '<button type="submit">Get the sale book</button>' +
      '<p class="hpg-m"></p>' +
      '<p class="hpg-n">We\'ll open the sale book right away and may follow up about the sale. This site remembers your visits so we can help you find the right bulls.</p>' +
      "</form>";
    var st = document.createElement("style");
    st.textContent = ".hpg-f{display:flex;flex-direction:column;gap:10px;max-width:440px;font-family:inherit}" +
      ".hpg-r{display:flex;gap:10px}.hpg-r input{flex:1;min-width:0}" +
      ".hpg-f input,.hpg-f select{font:inherit;font-size:16px;padding:12px 14px;border:1px solid #d6d3d1;border-radius:10px;background:#fff;color:#1c1917}" +
      ".hpg-f button{font:inherit;font-size:16px;font-weight:600;padding:13px 16px;border:0;border-radius:10px;background:#781b1b;color:#fff;cursor:pointer}" +
      ".hpg-f button:disabled{opacity:.6}.hpg-m{margin:0;font-size:14px;color:#9b1d2e}.hpg-n{margin:0;font-size:12px;color:#78716c;line-height:1.4}";
    el.appendChild(st);
    var f = el.querySelector("form");
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var d = {}; Array.prototype.forEach.call(f.elements, function (x) { if (x.name) d[x.name] = x.value; });
      var msg = f.querySelector(".hpg-m"), btn = f.querySelector("button");
      if (!d.first || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) { msg.textContent = "Please enter your name and a valid email."; return; }
      var w = window.open("about:blank", "_blank"); /* opened now so phones don't block it */
      btn.disabled = true; btn.textContent = "Opening…"; msg.textContent = "";
      send("/api/catalog", { v: V, first: d.first, last: d.last, email: d.email, phone: d.phone, year: Number(d.year) })
        .then(function (r) {
          if (r && r.url) { if (w) w.location = r.url; else location.href = r.url; f.innerHTML = '<p style="font-size:18px;margin:0">Thanks, ' + d.first.replace(/[<>&]/g, "") + '! The sale book is opening in a new tab. <a href="' + r.url + '" target="_blank" rel="noopener">Open it again</a>.</p>'; }
          else { if (w) w.close(); msg.textContent = (r && r.error) || "Something went wrong. Please try again."; btn.disabled = false; btn.textContent = "Get the sale book"; }
        })
        .catch(function () { if (w) w.close(); msg.textContent = "Something went wrong. Please try again."; btn.disabled = false; btn.textContent = "Get the sale book"; });
    });
  }
  function mount() { var el = document.getElementById("hpg-salebook"); if (el && !el.getAttribute("data-ready")) { el.setAttribute("data-ready", "1"); form(el); } }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();
  setTimeout(mount, 1500);
})();
