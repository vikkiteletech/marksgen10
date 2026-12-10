/* Phone number login with the OTP shown on screen. Load after wagate.js. */
(() => {
  "use strict";
  const CH = window.CH; if (!CH) return;
  const { sb, $, A, D, tt } = CH;
  const ERR = { phone: "Enter a valid 10-digit mobile number", linked: "This number belongs to an email or Google account. Log in with that instead", wait: "Wait 30 seconds, then try again", wrong: "Wrong OTP", expired: "OTP expired. Get a new one", config: "Phone login is not set up on the server yet" };

  const css = document.createElement("style");
  css.textContent = `
#auth .ar{background:var(--bg);color:var(--ink)}
#auth .card.ac,.mbox:has(.gm-auth){background:var(--sf);color:var(--ink)}
#auth .ac h1,.gm-auth h2,.gm-auth label,#auth .ac label{color:var(--ink)}
.phx,.phx-mail{display:grid;gap:12px}.phx-mail[hidden],.phx [hidden]{display:none}
.phx p,.phx-or{margin:0;color:var(--mut);font-size:13.5px;text-align:center}
.phx label{font-weight:600;font-size:13.5px}
.phx-num{display:flex;border:1.5px solid var(--ln);border-radius:14px;overflow:hidden;background:var(--sf)}
.phx-num:focus-within,.phx-code:focus{border-color:var(--bl);box-shadow:0 0 0 3px var(--glow)}
.phx-num span{display:grid;place-items:center;padding:0 14px;background:var(--sf2);color:var(--ink);font-weight:700}
.phx input{width:100%;min-width:0;padding:13px;border:0;outline:0;background:var(--sf);color:var(--ink);font:inherit;font-size:17px}
.phx input::placeholder{color:var(--mut);opacity:1}
.phx .phx-code{border:1.5px solid var(--ln);border-radius:14px;text-align:center;letter-spacing:8px;font-size:22px;font-weight:700}
.phx-show{padding:12px;border:1.5px dashed var(--bl);border-radius:14px;background:var(--sf2);text-align:center;color:var(--mut);font-size:13.5px}
.phx-show b{display:block;color:var(--ink);font-size:30px;letter-spacing:9px;font-variant-numeric:tabular-nums}
.phx .btn,.phx-mail .btn{width:100%;justify-content:center}
.phx .btn.sec{display:flex;gap:8px;align-items:center;background:var(--sf);color:var(--ink);border:1px solid var(--ln)}
.phx .phx-link{background:none;border:0;color:var(--lk);font:600 13.5px inherit;cursor:pointer}`;
  document.head.appendChild(css);

  /* wrap the existing login page and pop-up: phone first, the old email form stays behind "Continue with email" */
  function mount(host, after, signup) {
    if (!host || host.querySelector(":scope > .phx")) return;
    const rest = [...host.children].filter(n => !after.includes(n));
    const google = rest.find(n => n.matches('[data-act="google"]'));
    const box = document.createElement("div"), mail = document.createElement("div");
    box.className = "phx"; mail.className = "phx-mail"; mail.hidden = true;
    box.innerHTML = `<div class="phx" data-step="num"><label>Mobile number</label>
      <div class="phx-num"><span>+91</span><input class="phx-phone" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="10-digit mobile number"></div>
      <button class="btn" data-act="phxsend">Get OTP</button><p>${signup ? "Your account is created when you verify the OTP." : "New number? We create your account automatically."}</p></div>
      <div class="phx" data-step="code" hidden><div class="phx-show" aria-live="polite">Your OTP<b></b></div>
      <input class="phx-code" inputmode="numeric" maxlength="6" autocomplete="off" placeholder="------" aria-label="Enter the OTP">
      <button class="btn" data-act="phxverify">Verify and continue</button><button class="phx-link" data-act="phxchange">Change number</button></div>
      <div class="phx-or">or</div>`;
    rest.forEach(n => mail.appendChild(n));
    if (google) box.appendChild(google);
    box.insertAdjacentHTML("beforeend", '<button class="btn sec" data-act="phxmail">Continue with email</button>');
    host.append(box, mail);
  }
  const scan = () => {
    const ac = document.querySelector("#auth .ac");
    if (ac) { const h = ac.querySelector("h1"); mount(ac, [...ac.children].slice(0, [...ac.children].indexOf(h) + 1), /create/i.test(h.textContent)); }
    const g = document.querySelector("#gmb");
    if (g) mount(g, [...g.querySelectorAll(":scope > .gm-tabs")], !!g.querySelector('.gm-tabs [data-a="signup"].on'));
    const nu = document.querySelector("#nu"), card = nu && nu.closest(".card");
    if (card && A.wagphone && !document.querySelector("#phx-acc")) {
      const ok = D.prof && D.prof.phone_verified_at;
      card.insertAdjacentHTML("afterend", `<div class="card mt" id="phx-acc"><h3>Mobile number</h3><p class="mut">${ok ? "Verified. Your blue tick is active." : "Verify your number to get a blue tick next to your name."}</p>${ok ? "" : '<button class="btn" data-act="phxacc">Verify number</button>'}</div>`);
    }
  };
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  scan();

  const root = () => document.querySelector("#modal .gm-auth") || document.querySelector("#auth .ac");
  const step = s => root().querySelectorAll("[data-step]").forEach(n => n.hidden = n.dataset.step !== s);
  let phone = "", busy = false;
  async function post(body) {
    if (busy) return null; busy = true;
    try {
      const r = await fetch("/api/phone-auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const d = await r.json();
      if (d.error) { tt(ERR[d.error] || "Something went wrong. Try again"); return null; }
      return d;
    } catch (e) { tt("Could not reach the server. Try again"); return null; }
    finally { busy = false; }
  }
  A.phxsend = async () => {
    phone = root().querySelector(".phx-phone").value.trim();
    if (!/^[6-9]\d{9}$/.test(phone)) return tt(ERR.phone);
    const d = await post({ action: "send", phone }); if (!d || !root()) return;
    root().querySelector(".phx-show b").textContent = d.code;
    step("code");
  };
  A.phxverify = async () => {
    const d = await post({ action: "verify", phone, code: root().querySelector(".phx-code").value.trim() });
    if (!d) return;
    const r = await sb.auth.setSession(d.session);
    if (r.error) return tt(r.error.message);
    if (location.hash.startsWith("#/login")) location.hash = "#/home";
    location.reload();
  };
  A.phxchange = () => step("num");
  A.phxmail = (a, el) => { const m = root().querySelector(".phx-mail"); m.hidden = !m.hidden; };
  A.phxacc = () => {
    A.wagphone();
    const back = document.querySelector('#wagv [data-act="wagback"]');
    if (back) { back.dataset.act = "wagdone"; back.textContent = "Cancel"; }
  };
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || !e.target.matches) return;
    if (e.target.matches(".phx-phone")) A.phxsend();
    if (e.target.matches(".phx-code")) A.phxverify();
  });
})();
