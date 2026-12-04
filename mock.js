// Demo only: a stand-in for the LankaOne API that runs inside the page, so the
// citizen app can be tried without a server. It answers the same endpoints
// with the same rules as the real backend, using fictional sample data.
"use strict";
(() => {
  const pad = (n) => String(n).padStart(2, "0");
  const day = (offset) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
  const now = () => new Date().toISOString();
  const rid = (p) => p + Math.random().toString(36).slice(2, 10);

  const senders = {
    s1: { id: "s1", name: "Island Grid Electricity (demo)", category: "Utilities" },
    s2: { id: "s2", name: "TeleLanka Mobile (demo)", category: "Telecom" },
    s3: { id: "s3", name: "Ruwan Textiles (Pvt) Ltd (demo)", category: "Employer" },
    s4: { id: "s4", name: "Lotus Hospital (demo)", category: "Healthcare" },
    s5: { id: "s5", name: "FreshMart Supermarket (demo)", category: "Retail" },
    s6: { id: "s6", name: "AquaLanka Water Board (demo)", category: "Utilities" },
    s7: { id: "s7", name: "Coral Insurance (demo)", category: "Insurance" },
    s8: { id: "s8", name: "SkyNet Broadband (demo)", category: "Telecom" },
  };
  const citizens = {
    "199012345678": { id: "c1", name: "Nimali Perera (demo)", verification: "nic_selfie", sludi_linked: false, member_since: day(-120) + "T09:00:00Z" },
    "198876543210": { id: "c2", name: "Kasun Silva (demo)", verification: "bank", sludi_linked: false, member_since: day(-30) + "T09:00:00Z" },
  };
  const byId = (cid) => Object.values(citizens).find((c) => c.id === cid);
  const consent = {};
  const activity = [];
  const log = (cid, action, subject, result = "ok", detail = "") => activity.unshift({ at: now(), action, subject, citizen: cid, result, detail });
  const docs = [];
  const previews = {};
  const shares = [];

  function deliver(cid, sid, type, title, issued, lines, invoice) {
    if (consent[cid + sid] === false) return null; // citizen chose paper
    const d = { id: "d" + (docs.length + 1), citizen: cid, sender_id: sid, type, title, issued, status: "delivered", unread: true,
      invoice: invoice ? { ...invoice, currency: "LKR", paid: false } : null };
    docs.push(d);
    previews[d.id] = { title, lines };
    log(cid, "document.delivered", d.id);
    return d;
  }
  log("c1", "citizen.registered", "c1");
  log("c2", "citizen.registered", "c2");
  deliver("c1", "s2", "invoice", "Mobile bill, November 2026", day(-4),
    ["Number 077 555 0142", "", "Monthly plan 40 GB     LKR 1,990.00", "Roaming data           LKR   150.00", "Taxes                  LKR   209.00", "", "Amount due             LKR 2,349.00"],
    { amount_cents: 234900, due: day(6), reference: "077 555 0142" });
  deliver("c1", "s3", "payslip", "Payslip, November 2026", day(-3),
    ["Employee 0447", "", "Basic salary           165,000.00", "Attendance allowance    25,000.00", "Overtime (14 h)         18,200.00",
      "EPF employee 8%        -13,200.00", "APIT                    -8,500.00", "", "Net pay                186,500.00", "", "Credited to Serendib Bank **** 4417"]);
  deliver("c1", "s8", "invoice", "Home broadband, December 2026", day(-3),
    ["Account SB-20931", "", "Fibre 100 Mbps         LKR 2,990.00", "Router rental          LKR   300.00", "Taxes                  LKR   200.00", "", "Amount due             LKR 3,490.00"],
    { amount_cents: 349000, due: day(9), reference: "SB-20931" });
  deliver("c1", "s4", "letter", "Appointment confirmed: 12 December, 9.30 am", day(-2),
    ["Your appointment with the general physician is confirmed", "for Saturday 12 December 2026 at 9.30 am,", "Room 4, OPD wing.", "", "Please bring your NIC."]);
  deliver("c1", "s5", "receipt", "Receipt, Nugegoda branch", day(-2),
    ["Bill 88123", "", "Rice, red kekulu 5 kg   1,450.00", "Coconut oil 1 l           985.00", "Vegetables and fruit    2,310.00",
      "Milk powder 400 g       1,240.00", "Household items           800.00", "", "Total paid (card **** 2201)  6,785.00"]);
  deliver("c1", "s1", "invoice", "Electricity bill, November 2026", day(-1),
    ["Account 40-2281-7719", "", "Units used: 212 kWh   LKR 6,940.00", "Fixed charge          LKR 1,000.00", "SSCL 2.5%             LKR   480.00", "", "Amount due            LKR 8,420.00"],
    { amount_cents: 842000, due: day(11), reference: "40-2281-7719" });

  // The demo remembers its sample data on this device, so it survives a
  // reload or closing the installed app. "Reset demo" starts again.
  const KEY = "lankaone-demo-state-v2";
  const sessions = {};
  let next = 0;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ docs, previews, shares, consent, activity, sessions, next })); } catch { /* storage off */ }
  }
  (function restore() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { saved = null; }
    if (!saved) return;
    docs.splice(0, docs.length, ...saved.docs);
    activity.splice(0, activity.length, ...saved.activity);
    shares.splice(0, shares.length, ...saved.shares);
    Object.assign(previews, saved.previews); Object.assign(consent, saved.consent); Object.assign(sessions, saved.sessions);
    next = saved.next || 0;
  })();

  // A small, valid one-page PDF (same layout as the real server's demo files).
  function pdf(title, lines) {
    const esc = (x) => x.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
    let c = `BT /F1 20 Tf 56 770 Td (${esc(title)}) Tj ET\n`;
    c += "BT /F1 9 Tf 56 750 Td (Sample document for the LankaOne demo. Not a real bill or record.) Tj ET\n";
    lines.forEach((l, i) => { c += `BT /F2 12 Tf 56 ${712 - i * 22} Td (${esc(l)}) Tj ET\n`; });
    const objs = ["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
      "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>", "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>",
      `<< /Length ${c.length} >>\nstream\n${c}endstream`];
    let out = "%PDF-1.4\n";
    const offs = objs.map((o, i) => { const at = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return at; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("");
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return btoa(out); // ASCII only, so string length equals byte length
  }

  // ---------- rules shared by own and helper access ----------
  const isHealth = (d) => senders[d.sender_id].category === "Healthcare";
  const usable = (s) => s.status === "active" && (!s.expires || Date.now() < Date.parse(s.expires));
  const helperDetail = (hid) => "helper: " + byId(hid).name;
  const view = (d) => ({ id: d.id, sender_id: d.sender_id, sender_name: senders[d.sender_id].name, verified_sender: true, type: d.type,
    title: d.title, issued: d.issued, status: d.status, unread: d.unread, invoice: d.invoice ? { ...d.invoice } : undefined });
  const visible = (owner, hideHealth) => docs.filter((d) => d.citizen === owner && !(hideHealth && isHealth(d)));

  function openDoc(owner, id, actor, detail, hideHealth) {
    const d = visible(owner, hideHealth).find((x) => x.id === id);
    if (!d) { log(owner, "document.open", id, "denied", detail); return null; }
    if (d.unread) { d.unread = false; if (d.status === "delivered") d.status = "opened"; }
    log(owner, "document.opened", d.id, "ok", detail);
    return d;
  }
  // All or nothing, like the real backend.
  function payBills(owner, ids, detail, hideHealth) {
    if (!Array.isArray(ids) || !ids.length || ids.length > 50) return [400, "choose 1 to 50 bills"];
    if (new Set(ids).size !== ids.length) return [400, "a bill is listed twice"];
    const list = [];
    for (const id of ids) {
      const d = visible(owner, hideHealth).find((x) => x.id === id);
      if (!d || !d.invoice) return [400, "bill " + id + " was not found in this mailbox"];
      if (d.invoice.paid) return [409, "invoice already paid"];
      list.push(d);
    }
    const ref = rid("pay_");
    let total = 0;
    for (const d of list) {
      d.invoice.paid = true; d.status = "paid"; total += d.invoice.amount_cents;
      log(owner, "invoice.paid", d.id, "ok", (detail + " combined payment " + ref).trim());
    }
    if (list.length > 1) log(owner, "payments.batch", ref, "ok", (detail + " " + list.length + " bills").trim());
    return [200, { payment_ref: ref, paid: list.map((d) => d.id), total_cents: total, currency: "LKR", bills_paid: list.length }];
  }
  function shareView(s, me) {
    const owner = s.owner === me;
    let status = s.status === "revoked" ? "ended" : s.status;
    if (s.status === "active" && !usable(s)) status = "expired";
    return { id: s.id, role: owner ? "owner" : "helper", person_name: byId(owner ? s.helper : s.owner).name, status,
      can_pay: s.can_pay, hide_health: s.hide_health, expires: s.expires || undefined, created: s.created };
  }

  // ---------- the fake API ----------
  const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
  const err = (status, error, message) => json(status, { error, message });

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const res = await handle(input, init || {});
    save();
    return res;
  };
  async function handle(input, init) {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const path = url.pathname.replace(/^.*?(\/v1\/|\/app\/)/, "$1");
    if (!path.startsWith("/v1/") && !path.startsWith("/app/")) return realFetch(input, init);
    const method = (init.method || "GET").toUpperCase();
    const body = init.body ? JSON.parse(init.body) : {};
    await new Promise((r) => setTimeout(r, 120)); // feel like a network

    if (path === "/app/config.json") return json(200, { mode: "dev", demo: true });
    if (path === "/v1/dev/session" && method === "POST") {
      const c = citizens[String(body.nic || "").replace(/\s/g, "").toUpperCase()];
      if (!c) return err(404, "not_found", "No mailbox for this NIC. Try 199012345678 or 198876543210.");
      const tok = rid("tok_");
      sessions[tok] = c.id;
      log(c.id, "citizen.signed_in", c.id);
      return json(200, { token: tok, citizen_id: c.id, name: c.name });
    }
    const auth = ((init.headers || {}).Authorization || "").replace("Bearer ", "");
    const cid = sessions[auth];
    if (!cid) return err(401, "unauthorized", "please sign in");
    const me = byId(cid);
    let m;

    // own mailbox
    if (path === "/v1/me") return json(200, { id: me.id, name: me.name, verification: me.verification, sludi_linked: me.sludi_linked, member_since: me.member_since });
    if (path === "/v1/me/documents") return json(200, { documents: visible(cid, false).map(view) });
    if (path === "/v1/me/senders") return json(200, { senders: Object.values(senders).map((s) => ({ ...s, digital: consent[cid + s.id] !== false, auto_pay: false })) });
    if (path === "/v1/me/activity") return json(200, { activity: activity.filter((a) => a.citizen === cid).slice(0, 100) });
    if ((m = path.match(/^\/v1\/me\/documents\/(\w+)$/))) {
      const d = openDoc(cid, m[1], cid, "", false);
      return d ? json(200, { ...view(d), file: pdf(previews[d.id].title, previews[d.id].lines), sha256: "demo" }) : err(404, "not_found", "not found");
    }
    if ((m = path.match(/^\/v1\/me\/documents\/(\w+)\/pay$/)) && method === "POST") {
      const [code, res] = payBills(cid, [m[1]], "", false);
      return code === 200 ? json(200, { status: "paid", payment_ref: res.payment_ref }) : err(code, "invalid", res);
    }
    if (path === "/v1/me/payments" && method === "POST") {
      const [code, res] = payBills(cid, body.document_ids, "", false);
      return code === 200 ? json(200, res) : err(code, "invalid", res);
    }
    if ((m = path.match(/^\/v1\/me\/senders\/(\w+)\/consent$/)) && method === "PUT") {
      consent[cid + m[1]] = !!body.digital;
      log(cid, "consent.changed", m[1]);
      return json(200, { sender_id: m[1], digital: !!body.digital, auto_pay: false });
    }

    // family sharing
    if (path === "/v1/me/sharing" && method === "GET") return json(200, { sharing: shares.filter((s) => s.owner === cid || s.helper === cid).map((s) => shareView(s, cid)) });
    if (path === "/v1/me/sharing" && method === "POST") {
      const helper = citizens[String((body.helper || {}).nic || "").replace(/\s/g, "")];
      if (!helper) return err(400, "invalid", "this person needs their own LankaOne mailbox before you can share with them (try 198876543210)");
      if (helper.id === cid) return err(409, "conflict", "you cannot share your mailbox with yourself");
      if (shares.some((s) => s.owner === cid && s.helper === helper.id && (s.status === "pending" || usable(s)))) return err(409, "conflict", "this person already has access or an open invitation");
      let expires = null;
      if (body.expires) {
        const end = new Date(body.expires + "T23:59:59");
        if (isNaN(end) || end <= new Date()) return err(400, "invalid", "the end date must be a future date");
        expires = end.toISOString();
      }
      const s = { id: rid("shr_"), owner: cid, helper: helper.id, can_pay: !!body.can_pay, hide_health: !!body.hide_health, status: "pending", created: now(), expires };
      shares.push(s);
      log(cid, "sharing.invited", s.id, "ok", "helper: " + helper.name + (s.can_pay ? " (read and pay)" : " (read)"));
      return json(201, { id: s.id, status: s.status });
    }
    if ((m = path.match(/^\/v1\/me\/sharing\/(\w+)\/(accept|decline)$/)) && method === "POST") {
      const s = shares.find((x) => x.id === m[1] && x.helper === cid);
      if (!s) return err(404, "not_found", "not found");
      if (s.status !== "pending") return err(409, "conflict", "this invitation is no longer open");
      s.status = m[2] === "accept" ? "active" : "declined";
      log(s.owner, m[2] === "accept" ? "sharing.accepted" : "sharing.declined", s.id, "ok", helperDetail(cid));
      return json(200, { id: s.id, status: s.status });
    }
    if ((m = path.match(/^\/v1\/me\/sharing\/(\w+)$/)) && method === "DELETE") {
      const s = shares.find((x) => x.id === m[1] && (x.owner === cid || x.helper === cid));
      if (!s) return err(404, "not_found", "not found");
      if (s.status === "pending" || s.status === "active") {
        s.status = "revoked";
        log(s.owner, "sharing.ended", s.id, "ok", helperDetail(s.helper) + " (ended by " + (cid === s.owner ? "owner" : "helper") + ")");
      }
      return json(200, { id: s.id, status: "ended" });
    }
    if ((m = path.match(/^\/v1\/shared\/(\w+)\/(.*)$/))) {
      const s = shares.find((x) => x.id === m[1] && x.helper === cid);
      if (!s || !usable(s)) return err(403, "forbidden", "this mailbox is not shared with you");
      const rest = m[2], detail = helperDetail(cid);
      if (rest === "documents") return json(200, { documents: visible(s.owner, s.hide_health).map(view) });
      let n;
      if ((n = rest.match(/^documents\/(\w+)$/))) {
        const d = openDoc(s.owner, n[1], cid, detail, s.hide_health);
        return d ? json(200, { ...view(d), file: pdf(previews[d.id].title, previews[d.id].lines), sha256: "demo" }) : err(404, "not_found", "not found");
      }
      const payIds = (n = rest.match(/^documents\/(\w+)\/pay$/)) ? [n[1]] : rest === "payments" ? body.document_ids : null;
      if (payIds && method === "POST") {
        if (!s.can_pay) return err(403, "forbidden", "you can read this mailbox but not pay from it");
        const [code, res] = payBills(s.owner, payIds, detail, s.hide_health);
        if (code !== 200) return err(code, "invalid", res);
        return json(200, rest === "payments" ? res : { status: "paid", payment_ref: res.payment_ref });
      }
    }
    return err(404, "not_found", "no such endpoint");
  }

  window.LANKAONE_DEMO = { preview: (id) => previews[id] || { title: "", lines: [] } };

  // ---------- demo controls: play the sender, or switch person ----------
  const extra = [
    () => deliver("c1", "s6", "invoice", "Water bill, November 2026", day(0),
      ["Account 12/44/0981", "", "Consumption 18 m3      LKR 1,620.00", "Service charge         LKR   340.00", "", "Amount due             LKR 1,960.00"],
      { amount_cents: 196000, due: day(10), reference: "12/44/0981" }),
    () => deliver("c1", "s3", "payslip", "Payslip, December 2026", day(0),
      ["Employee 0447", "", "Basic salary           165,000.00", "Attendance allowance    25,000.00", "Overtime (9 h)          11,700.00",
        "EPF employee 8%        -13,200.00", "APIT                    -8,100.00", "", "Net pay                180,400.00"]),
    () => deliver("c1", "s7", "invoice", "Motor insurance renewal 2027", day(0),
      ["Policy MC-7781", "", "Comprehensive cover, 1 Jan to 31 Dec 2027", "", "Premium                LKR 48,600.00"],
      { amount_cents: 4860000, due: day(20), reference: "MC-7781" }),
  ];
  const labels = ["Send a water bill", "Send December payslip", "Send an insurance bill"];
  function button(text, cls, onclick) {
    const b = document.createElement("button");
    b.type = "button"; b.className = cls; b.textContent = text; b.addEventListener("click", onclick);
    return b;
  }
  function para(text, cls) { const p = document.createElement("p"); if (cls) p.className = cls; p.textContent = text; return p; }
  function switchTo(nic) {
    document.getElementById("signout").click();
    setTimeout(() => {
      const input = document.getElementById("devNic");
      input.value = nic;
      document.getElementById("signinDev").requestSubmit();
    }, 150);
  }
  function controls() {
    const box = document.createElement("div");
    box.className = "demo-box";
    const panel = document.createElement("div");
    panel.className = "demo-panel"; panel.hidden = true;
    const send = button("", "accent", async () => {
      const d = extra[next++]();
      save();
      label();
      if (window.__lankaoneReload) await window.__lankaoneReload();
      const t = document.getElementById("toast");
      if (t) { t.textContent = d ? "New mail delivered to Nimali" : "Not delivered: this sender is set to Paper"; t.hidden = false; setTimeout(() => { t.hidden = true; }, 2600); }
    });
    const label = () => { send.textContent = next < extra.length ? labels[next] : "All demo mail sent"; send.disabled = next >= extra.length; };
    label();
    panel.append(
      para("Play the sender: deliver new mail to Nimali's mailbox."), send,
      para("Try family sharing: as Nimali, invite NIC 198876543210 on the Family page. Then switch to Kasun to accept and help.", "note"),
      button("Switch to Kasun (family member)", "ghost wide", () => switchTo("198876543210")),
      button("Switch to Nimali (mailbox owner)", "ghost wide", () => switchTo("199012345678")),
      button("Reset demo", "ghost wide", () => { try { localStorage.removeItem(KEY); sessionStorage.clear(); } catch { /* ignore */ } location.reload(); }));
    box.append(panel, button("Demo controls", "demo-toggle", () => { panel.hidden = !panel.hidden; }));
    document.body.append(box);
  }
  document.addEventListener("DOMContentLoaded", controls);
})();
