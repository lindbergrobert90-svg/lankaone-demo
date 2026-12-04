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
  // Business portal (sender s3, the demo employer)
  const staff = [
    { id: "stf_priya", sender: "s3", email: "priya@ruwantextiles.example", name: "Priya Fernando (demo)", role: "admin", active: true, created: day(-200) + "T09:00:00Z" },
    { id: "stf_dilan", sender: "s3", email: "dilan@ruwantextiles.example", name: "Dilan Jayawardena (demo)", role: "preparer", active: true, created: day(-150) + "T09:00:00Z" },
  ];
  const batches = [];
  const schedules = {}; // document id -> pay date
  const remind = {};    // citizen id -> days before the due date (-1 = never)

  function deliver(cid, sid, type, title, issued, lines, invoice) {
    if (consent[cid + sid] === false) return null; // citizen chose paper
    const d = { id: "d" + (docs.length + 1), citizen: cid, sender_id: sid, type, title, issued, status: "delivered", unread: true, created: now(),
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
  const KEY = "lankaone-demo-state-v3";
  const sessions = {};
  let next = 0;
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify({ docs, previews, shares, consent, activity, sessions, next, staff, batches, schedules, remind })); } catch { /* storage off */ }
  }
  (function restore() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { saved = null; }
    if (!saved) return;
    docs.splice(0, docs.length, ...saved.docs);
    activity.splice(0, activity.length, ...saved.activity);
    shares.splice(0, shares.length, ...saved.shares);
    if (saved.staff) staff.splice(0, staff.length, ...saved.staff);
    if (saved.batches) batches.splice(0, batches.length, ...saved.batches);
    Object.assign(schedules, saved.schedules || {}); Object.assign(remind, saved.remind || {});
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
    title: d.title, issued: d.issued, status: d.status, unread: d.unread, invoice: d.invoice ? { ...d.invoice, scheduled_for: !d.invoice.paid && schedules[d.id] || undefined } : undefined });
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
      delete schedules[d.id];
      log(owner, "invoice.paid", d.id, "ok", (detail + " combined payment " + ref).trim());
    }
    if (list.length > 1) log(owner, "payments.batch", ref, "ok", (detail + " " + list.length + " bills").trim());
    return [200, { payment_ref: ref, paid: list.map((d) => d.id), total_cents: total, currency: "LKR", bills_paid: list.length }];
  }
  // Reminders and scheduled payments, same rules as the real backend.
  const daysTo = (iso) => Math.round((Date.parse(iso + "T00:00:00") - Date.parse(day(0) + "T00:00:00")) / 86400000);
  function reminders(cid) {
    const rd = remind[cid] ?? 3;
    let need = 0;
    const bills = visible(cid, false).filter((d) => d.invoice && !d.invoice.paid).map((d) => {
      const left = daysTo(d.invoice.due);
      const stage = left < 0 ? "overdue" : left === 0 ? "due_today" : rd >= 0 && left <= rd ? "due_soon" : "upcoming";
      if (stage !== "upcoming" && !schedules[d.id]) need++;
      return { id: d.id, sender_name: senders[d.sender_id].name, title: d.title, amount_cents: d.invoice.amount_cents,
        due: d.invoice.due, days_left: left, stage, scheduled_for: schedules[d.id] || undefined };
    }).sort((a, b) => a.due.localeCompare(b.due));
    return { remind_days: rd, need_action: need, bills };
  }
  // The real server checks every few minutes; the demo runs them on a button.
  function runScheduled(asIfDue) {
    let paid = 0;
    for (const [id, date] of Object.entries(schedules)) {
      const d = docs.find((x) => x.id === id);
      if (!d || d.invoice.paid) { delete schedules[id]; continue; }
      if (!asIfDue && date > day(0)) continue;
      const [code] = payBills(d.citizen, [id], "scheduled payment", false);
      if (code === 200) paid++;
    }
    return paid;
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
    if (path === "/v1/dev/staff-session" && method === "POST") {
      const st = staff.find((x) => x.email === String(body.email || "").trim().toLowerCase() && x.active);
      if (!st) return err(404, "not_found", "No portal access for this email. Try dilan@ruwantextiles.example or priya@ruwantextiles.example.");
      const tok = rid("tok_");
      sessions[tok] = st.id;
      return json(200, { token: tok, name: st.name });
    }
    const auth = ((init.headers || {}).Authorization || "").replace("Bearer ", "");
    if (path.startsWith("/v1/portal/")) return portalAPI(path, method, body, sessions[auth]);
    const cid = sessions[auth];
    if (!cid || cid.startsWith("stf_")) return err(401, "unauthorized", "please sign in");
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
    if (path === "/v1/me/reminders" && method === "GET") return json(200, reminders(cid));
    if (path === "/v1/me/reminders" && method === "PUT") {
      const n = Number(body.remind_days);
      if (!Number.isInteger(n) || n < -1 || n > 14) return err(400, "invalid", "remind_days must be -1 to 14");
      remind[cid] = n;
      log(cid, "reminders.changed", cid, "ok", n < 0 ? "off" : n + " days before");
      return json(200, reminders(cid));
    }
    if ((m = path.match(/^\/v1\/me\/documents\/(\w+)\/schedule$/))) {
      const d = visible(cid, false).find((x) => x.id === m[1]);
      if (!d || !d.invoice) return err(404, "not_found", "not found");
      if (method === "DELETE") {
        if (!schedules[d.id]) return err(404, "not_found", "no scheduled payment for this bill");
        delete schedules[d.id];
        log(cid, "payment.schedule_cancelled", d.id);
        return json(200, { document_id: d.id, status: "cancelled" });
      }
      if (method === "PUT") {
        if (d.invoice.paid) return err(409, "conflict", "invoice already paid");
        const date = String(body.date || "");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return err(400, "invalid", "date must be YYYY-MM-DD");
        if (date < day(0)) return err(400, "invalid", "the payment date cannot be in the past");
        if (date > d.invoice.due) return err(400, "invalid", "the payment date must be on or before the due date");
        schedules[d.id] = date;
        log(cid, "payment.scheduled", d.id, "ok", "pay on " + date);
        return json(200, { document_id: d.id, pay_date: date, status: "scheduled" });
      }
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

  // ---------- business portal (same rules as the real backend) ----------
  const PRICES = { payslip: 2500, invoice: 3000, letter: 4500, receipt: 800, contract: 15000 };
  const maskNIC = (v) => { const x = String(v || "").replace(/\s/g, "").toUpperCase(); return x.length > 4 ? "••••" + x.slice(-4) : "••••"; };
  const staffName = (id) => (staff.find((x) => x.id === id) || {}).name || "";
  const canDo = (st, ...roles) => st.role === "admin" || roles.includes(st.role);
  const monthKey = (iso) => iso.slice(0, 7);
  function itemStatus(b, i) {
    if (b.status !== "sent") return b.status;
    const r = b.results[i];
    if (!r) return "pending";
    if (r.status !== "delivered") return r.status === "failed" ? "failed" : "paper_needed";
    const d = docs.find((x) => x.id === r.document_id);
    if (!d) return "delivered";
    if (d.invoice && d.invoice.paid) return "paid";
    return d.unread ? "delivered" : "opened";
  }
  function batchView(b, withItems) {
    const v = { id: b.id, label: b.label, source: "portal", status: b.status, total: b.items.length, created: b.created,
      created_by: staffName(b.created_by), decided_by: staffName(b.decided_by) || undefined, decided_at: b.decided_at || undefined, counts: {} };
    const items = b.items.map((it, i) => ({ index: i, reference: it.reference, recipient: it.recipient, type: it.type, title: it.title,
      amount_cents: it.amount_cents || undefined, status: itemStatus(b, i), document_id: (b.results[i] || {}).document_id }));
    for (const it of items) v.counts[it.status] = (v.counts[it.status] || 0) + 1;
    if (withItems) v.items = items;
    return v;
  }
  function portalAPI(path, method, body, sid) {
    const st = staff.find((x) => x.id === sid && x.active);
    if (!st) return err(401, "unauthorized", "please sign in with your work account");
    const sender = senders[st.sender];
    let m;
    if (path === "/v1/portal/me") return json(200, { id: st.id, name: st.name, email: st.email, role: st.role, sender: { id: sender.id, name: sender.name, category: sender.category } });
    if (path === "/v1/portal/overview") {
      const months = [];
      for (let i = 5; i >= 0; i--) { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i); months.push({ month: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, delivered: 0 }); }
      // the demo employer's history: about 1,200 payslips a month before LankaOne grew
      const history = [1180, 1205, 1210, 1228, 1236];
      months.forEach((m, i) => { if (i < 5) m.delivered = history[i]; });
      const thisMonth = months[5].month;
      const mine = docs.filter((d) => d.sender_id === sender.id && monthKey(d.created || d.issued) === thisMonth);
      months[5].delivered = mine.length;
      const opened = mine.filter((d) => !d.unread).length;
      let paper = 0;
      for (const b of batches) if (b.sender === sender.id && monthKey(b.created) === thisMonth) paper += b.results.filter((r) => r.status !== "delivered" && r.status !== "failed").length;
      return json(200, { sender_name: sender.name, delivered_this_month: mine.length, opened_this_month: opened,
        paid_this_month: mine.filter((d) => d.invoice && d.invoice.paid).length, paper_needed_this_month: paper,
        open_rate: mine.length ? opened / mine.length : 0, awaiting_approval: batches.filter((b) => b.sender === sender.id && b.status === "awaiting_approval").length, months });
    }
    if (path === "/v1/portal/batches" && method === "GET") return json(200, { batches: batches.filter((b) => b.sender === sender.id).slice().reverse().map((b) => batchView(b, false)) });
    if (path === "/v1/portal/batches" && method === "POST") {
      if (!canDo(st, "preparer")) return err(403, "forbidden", "your role does not allow this");
      const items = body.items || [];
      if (!items.length || items.length > 500) return err(400, "invalid", "a batch holds 1 to 500 documents");
      const b = { id: rid("bat_"), sender: sender.id, label: (body.label || "").trim() || "Batch", status: "awaiting_approval", created: now(),
        created_by: st.id, results: [], items: items.map((it) => ({ reference: it.reference, recipient: maskNIC(it.recipient.nic), type: it.type, title: it.title,
          amount_cents: it.invoice ? it.invoice.amount_cents : 0, nic: it.recipient.nic, issued: it.issued, invoice: it.invoice || null, file: it.file })) };
      batches.push(b);
      return json(201, batchView(b, true));
    }
    if ((m = path.match(/^\/v1\/portal\/batches\/(\w+)$/))) {
      const b = batches.find((x) => x.id === m[1] && x.sender === sender.id);
      return b ? json(200, batchView(b, true)) : err(404, "not_found", "not found");
    }
    if ((m = path.match(/^\/v1\/portal\/batches\/(\w+)\/(approve|reject)$/)) && method === "POST") {
      const b = batches.find((x) => x.id === m[1] && x.sender === sender.id);
      if (!b) return err(404, "not_found", "not found");
      if (!canDo(st, "approver")) return err(403, "forbidden", "your role does not allow this");
      if (b.status !== "awaiting_approval") return err(409, "conflict", "this batch is no longer waiting for approval");
      if (b.created_by === st.id) return err(409, "conflict", "a batch must be approved by someone other than the person who prepared it");
      b.decided_by = st.id; b.decided_at = now();
      if (m[2] === "reject") { b.status = "rejected"; for (const it of b.items) { delete it.nic; delete it.file; } return json(200, batchView(b, true)); }
      for (const it of b.items) {
        const c = citizens[String(it.nic).replace(/\s/g, "").toUpperCase()];
        let res = { status: "no_mailbox" };
        if (c) {
          let lines = ["(PDF uploaded through LankaOne Business)"];
          try { lines = atob(it.file).match(/\((.*?)\) Tj/g).map((x) => x.slice(1, -4)).slice(2); } catch { /* not our sample */ }
          const d = deliver(c.id, sender.id, it.type, it.title, it.issued, lines.length ? lines : ["(PDF uploaded through LankaOne Business)"],
            it.invoice ? { amount_cents: it.invoice.amount_cents, due: it.invoice.due, reference: it.invoice.reference } : null);
          res = d ? { status: "delivered", document_id: d.id } : { status: "paper_preferred" };
        }
        b.results.push(res);
        delete it.nic; delete it.file; // like the real backend: NIC numbers are not kept after sending
      }
      b.status = "sent";
      return json(200, batchView(b, true));
    }
    if (path === "/v1/portal/staff" && method === "GET") return json(200, { staff: staff.filter((x) => x.sender === sender.id).map((x) => ({ id: x.id, email: x.email, name: x.name, role: x.role, active: x.active, created: x.created })) });
    if (path === "/v1/portal/staff" && method === "POST") {
      if (st.role !== "admin") return err(403, "forbidden", "your role does not allow this");
      const email = String(body.email || "").trim().toLowerCase();
      if (!email.includes("@") || !String(body.name || "").trim() || !["admin", "preparer", "approver", "viewer"].includes(body.role)) return err(400, "invalid", "a work email, a name and a role are required");
      if (staff.some((x) => x.email === email)) return err(400, "invalid", "this email already has portal access");
      const add = { id: rid("stf_"), sender: sender.id, email, name: body.name.trim(), role: body.role, active: true, created: now() };
      staff.push(add);
      return json(201, { id: add.id, email: add.email, role: add.role });
    }
    if ((m = path.match(/^\/v1\/portal\/staff\/(\w+)$/)) && method === "DELETE") {
      if (st.role !== "admin") return err(403, "forbidden", "your role does not allow this");
      const x = staff.find((y) => y.id === m[1] && y.sender === sender.id);
      if (!x) return err(404, "not_found", "not found");
      if (x.id === st.id) return err(400, "invalid", "you cannot remove yourself; ask another admin");
      x.active = false;
      return json(200, { id: x.id, active: false });
    }
    if (path === "/v1/portal/usage") {
      const thisMonth = new Date().toISOString().slice(0, 7);
      const count = {};
      for (const d of docs) if (d.sender_id === sender.id && monthKey(d.created || d.issued) === thisMonth) count[d.type] = (count[d.type] || 0) + 1;
      const lines = Object.entries(count).map(([type, n]) => ({ type, count: n, unit_cents: PRICES[type], total_cents: n * PRICES[type] }));
      return json(200, { month: thisMonth, lines, total_cents: lines.reduce((s, l) => s + l.total_cents, 0), note: "Sample prices for the pilot; your contract sets the real price list." });
    }
    return err(404, "not_found", "no such endpoint");
  }

  // Sample December payroll for the portal demo: two employees with
  // LankaOne, two without (they show up on the paper list).
  function samplePayroll() {
    const people = [["199012345678", "EMP-0447", 186500], ["198876543210", "EMP-0451", 172300], ["200455556666", "EMP-0460", 158900], ["199533334444", "EMP-0472", 149750]];
    const fmt = (c) => (c / 100).toLocaleString("en-LK", { minimumFractionDigits: 2 });
    let csv = "nic,reference,type,title,issued,file\r\n";
    const files = people.map(([nic, ref, net]) => {
      const name = `payslip-${ref.toLowerCase()}.pdf`;
      csv += `${nic},${ref},payslip,"Payslip, December 2026",${day(0)},${name}\r\n`;
      const bytes = Uint8Array.from(atob(pdf("Payslip, December 2026", [`Employee ${ref}`, "", "Basic salary           165,000.00",
        "Allowances              25,000.00", "Deductions            -" + fmt(190000 * 100 - net * 100 + 0).padStart(10), "", "Net pay                " + fmt(net * 100)])), (ch) => ch.charCodeAt(0));
      return new File([bytes], name, { type: "application/pdf" });
    });
    return { label: "December payroll", csv, files };
  }

  window.LANKAONE_DEMO = { preview: (id) => previews[id] || { title: "", lines: [] }, samplePayroll };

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
  function switchTo(value) {
    document.getElementById("signout").click();
    setTimeout(() => {
      const input = document.getElementById("devNic") || document.getElementById("devEmail");
      input.value = value;
      document.getElementById("signinDev").requestSubmit();
    }, 150);
  }
  const onPortal = () => !!document.getElementById("devEmail");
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
    if (onPortal()) {
      panel.append(
        para("You are in LankaOne Business, the portal for organisations. Dilan prepares batches; Priya approves them."),
        button("Switch to Dilan (prepares)", "ghost wide", () => switchTo("dilan@ruwantextiles.example")),
        button("Switch to Priya (approves)", "ghost wide", () => switchTo("priya@ruwantextiles.example")),
        para("After Priya approves, open the citizen app and sign in as Nimali to see the payslip arrive.", "note"),
        button("Open the citizen app", "accent", () => { location.href = "../index.html"; }),
        button("Reset demo", "ghost wide", () => { try { localStorage.removeItem(KEY); sessionStorage.clear(); } catch { /* ignore */ } location.reload(); }));
      box.append(panel, button("Demo controls", "demo-toggle", () => { panel.hidden = !panel.hidden; }));
      document.body.append(box);
      return;
    }
    panel.append(
      button("Open the business portal", "primary wide", () => { location.href = "portal/index.html"; }),
      para("Play the sender: deliver new mail to Nimali's mailbox."), send,
      para("Scheduled a bill? Skip ahead to its payment day:", "note"),
      button("Run scheduled payments now", "ghost wide", async () => {
        const n = runScheduled(true);
        save();
        if (window.__lankaoneReload) await window.__lankaoneReload();
        const t = document.getElementById("toast");
        if (t) { t.textContent = n ? `${n} scheduled payment${n > 1 ? "s" : ""} made` : "No scheduled payments yet"; t.hidden = false; setTimeout(() => { t.hidden = true; }, 2600); }
      }),
      para("Try family sharing: as Nimali, invite NIC 198876543210 on the Family page. Then switch to Kasun to accept and help.", "note"),
      button("Switch to Kasun (family member)", "ghost wide", () => switchTo("198876543210")),
      button("Switch to Nimali (mailbox owner)", "ghost wide", () => switchTo("199012345678")),
      button("Reset demo", "ghost wide", () => { try { localStorage.removeItem(KEY); sessionStorage.clear(); } catch { /* ignore */ } location.reload(); }));
    box.append(panel, button("Demo controls", "demo-toggle", () => { panel.hidden = !panel.hidden; }));
    document.body.append(box);
  }
  runScheduled(false); save();
  document.addEventListener("DOMContentLoaded", controls);
})();
