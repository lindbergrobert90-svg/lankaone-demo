// Demo only: a stand-in for the LankaOne API that runs inside the page, so the
// citizen app can be tried without a server. It answers the same endpoints
// with the same rules as the real backend, using sample data.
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
  };
  const citizens = {
    "199012345678": { id: "c1", name: "Nimali Perera (demo)", verification: "nic_selfie", sludi_linked: false, member_since: day(-120) + "T09:00:00Z" },
    "198876543210": { id: "c2", name: "Kasun Silva (demo)", verification: "bank", sludi_linked: false, member_since: day(-30) + "T09:00:00Z" },
  };
  const consent = {};
  const activity = [];
  const log = (cid, action, subject, result = "ok") => activity.unshift({ at: now(), action, subject, citizen: cid, result });
  const docs = [];
  const previews = {};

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
  deliver("c1", "s4", "letter", "Appointment confirmed: 12 December, 9.30 am", day(-2),
    ["Your appointment with the general physician is confirmed", "for Saturday 12 December 2026 at 9.30 am,", "Room 4, OPD wing.", "", "Please bring your NIC."]);
  deliver("c1", "s5", "receipt", "Receipt, Nugegoda branch", day(-2),
    ["Bill 88123", "", "Rice, red kekulu 5 kg   1,450.00", "Coconut oil 1 l           985.00", "Vegetables and fruit    2,310.00",
      "Milk powder 400 g       1,240.00", "Household items           800.00", "", "Total paid (card **** 2201)  6,785.00"]);
  deliver("c1", "s1", "invoice", "Electricity bill, November 2026", day(-1),
    ["Account 40-2281-7719", "", "Units used: 212 kWh   LKR 6,940.00", "Fixed charge          LKR 1,000.00", "SSCL 2.5%             LKR   480.00", "", "Amount due            LKR 8,420.00"],
    { amount_cents: 842000, due: day(11), reference: "40-2281-7719" });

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

  // ---------- the fake API ----------
  const sessions = {};
  const json = (status, body) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
  const err = (status, error, message) => json(status, { error, message });
  const view = (d) => ({ id: d.id, sender_id: d.sender_id, sender_name: senders[d.sender_id].name, verified_sender: true, type: d.type,
    title: d.title, issued: d.issued, status: d.status, unread: d.unread, invoice: d.invoice ? { ...d.invoice } : undefined });

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === "string" ? input : input.url, location.href);
    const path = url.pathname.replace(/^.*?(\/v1\/|\/app\/)/, "$1");
    if (!path.startsWith("/v1/") && !path.startsWith("/app/")) return realFetch(input, init);
    const method = (init.method || "GET").toUpperCase();
    const body = init.body ? JSON.parse(init.body) : {};
    await new Promise((r) => setTimeout(r, 120)); // feel like a network

    if (path === "/app/config.json") return json(200, { mode: "dev", demo: true });
    if (path === "/v1/dev/session" && method === "POST") {
      const c = citizens[String(body.nic || "").replace(/\s/g, "").toUpperCase()];
      if (!c) return err(404, "not_found", "No mailbox for this NIC. Try 199012345678.");
      const tok = rid("tok_");
      sessions[tok] = c.id;
      log(c.id, "citizen.signed_in", c.id);
      return json(200, { token: tok, citizen_id: c.id, name: c.name });
    }
    const auth = ((init.headers || {}).Authorization || "").replace("Bearer ", "");
    const cid = sessions[auth];
    if (!cid) return err(401, "unauthorized", "please sign in");
    const me = Object.values(citizens).find((c) => c.id === cid);

    if (path === "/v1/me") return json(200, { id: me.id, name: me.name, verification: me.verification, sludi_linked: me.sludi_linked, member_since: me.member_since });
    if (path === "/v1/me/documents") return json(200, { documents: docs.filter((d) => d.citizen === cid).map(view) });
    if (path === "/v1/me/senders") return json(200, { senders: Object.values(senders).map((s) => ({ ...s, digital: consent[cid + s.id] !== false, auto_pay: false })) });
    if (path === "/v1/me/activity") return json(200, { activity: activity.filter((a) => a.citizen === cid).slice(0, 100) });

    let m = path.match(/^\/v1\/me\/documents\/([\w]+)$/);
    if (m) {
      const d = docs.find((x) => x.id === m[1] && x.citizen === cid);
      if (!d) { log(cid, "document.open", m[1], "denied"); return err(404, "not_found", "not found"); }
      if (d.unread) { d.unread = false; if (d.status === "delivered") d.status = "opened"; }
      log(cid, "document.opened", d.id);
      const pv = previews[d.id];
      return json(200, { ...view(d), file: pdf(pv.title, pv.lines), sha256: "demo" });
    }
    m = path.match(/^\/v1\/me\/documents\/([\w]+)\/pay$/);
    if (m && method === "POST") {
      const d = docs.find((x) => x.id === m[1] && x.citizen === cid);
      if (!d || !d.invoice) return err(404, "not_found", "not found");
      if (d.invoice.paid) return err(409, "conflict", "invoice already paid");
      d.invoice.paid = true; d.status = "paid";
      log(cid, "invoice.paid", d.id);
      return json(200, { status: "paid", payment_ref: rid("pay_") });
    }
    m = path.match(/^\/v1\/me\/senders\/([\w]+)\/consent$/);
    if (m && method === "PUT") {
      consent[cid + m[1]] = !!body.digital;
      log(cid, "consent.changed", m[1]);
      return json(200, { sender_id: m[1], digital: !!body.digital, auto_pay: false });
    }
    return err(404, "not_found", "no such endpoint");
  };

  window.LANKAONE_DEMO = { preview: (id) => previews[id] || { title: "", lines: [] } };

  // ---------- demo controls: play the sender ----------
  const extra = [
    () => deliver("c1", "s6", "invoice", "Water bill, November 2026", day(0),
      ["Account 12/44/0981", "", "Consumption 18 m3      LKR 1,620.00", "Service charge         LKR   340.00", "", "Amount due             LKR 1,960.00"],
      { amount_cents: 196000, due: day(10), reference: "12/44/0981" }),
    () => deliver("c1", "s3", "payslip", "Payslip, December 2026", day(0),
      ["Employee 0447", "", "Basic salary           165,000.00", "Attendance allowance    25,000.00", "Overtime (9 h)          11,700.00",
        "EPF employee 8%        -13,200.00", "APIT                    -8,100.00", "", "Net pay                180,400.00"]),
    () => deliver("c1", "s7", "letter", "Your motor policy renews on 1 January", day(0),
      ["Policy MC-7781", "", "Your comprehensive motor policy renews on 1 January 2027.", "The renewal premium is LKR 48,600.",
        "A renewal invoice will arrive in LankaOne two weeks before."]),
  ];
  let next = 0;
  function controls() {
    const box = document.createElement("div");
    box.className = "demo-box";
    const toggle = document.createElement("button");
    toggle.type = "button"; toggle.className = "demo-toggle"; toggle.textContent = "Demo controls";
    const panel = document.createElement("div");
    panel.className = "demo-panel"; panel.hidden = true;
    const p = document.createElement("p");
    p.textContent = "Play the sender: deliver new mail to Nimali's mailbox and watch it arrive.";
    const send = document.createElement("button");
    send.type = "button"; send.className = "accent";
    const label = () => { send.textContent = next < extra.length ? ["Send a water bill", "Send December payslip", "Send an insurance letter"][next] : "All demo mail sent"; send.disabled = next >= extra.length; };
    label();
    const note = document.createElement("p");
    note.className = "note";
    note.textContent = "Senders set to Paper on the Senders page will not deliver digitally.";
    send.addEventListener("click", async () => {
      const d = extra[next++]();
      label();
      if (window.__lankaoneReload && sessions && Object.keys(sessions).length) await window.__lankaoneReload();
      const t = document.getElementById("toast");
      if (t) { t.textContent = d ? "New mail delivered" : "Not delivered: this sender is set to Paper"; t.hidden = false; setTimeout(() => { t.hidden = true; }, 2600); }
    });
    toggle.addEventListener("click", () => { panel.hidden = !panel.hidden; });
    panel.append(p, send, note);
    box.append(panel, toggle);
    document.body.append(box);
  }
  document.addEventListener("DOMContentLoaded", controls);
})();
