// LankaOne Business: the portal for organisations that send mail.
//
// Like the citizen app: everything from the server is placed as text, never
// as HTML; no inline scripts; the sign-in token lives in sessionStorage.
"use strict";
(() => {
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
  };
  const money = (cents) => new Intl.NumberFormat("en-LK", { style: "currency", currency: "LKR" }).format(cents / 100);
  const fmtDate = (d) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d));
  const fmtTime = (d) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(d));
  const pad = (n) => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid instanceof Node ? kid : String(kid));
    return el;
  }
  const ICONS = {
    overview: "M3 13h4v8H3zM10 9h4v12h-4zM17 4h4v17h-4z",
    send: "M3 11l18-8-8 18-2-8z",
    batches: "M4 6h16M4 12h16M4 18h10",
    team: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c.8-3.5 3.6-5.5 7-5.5s6.2 2 7 5.5M16 3.2a4 4 0 0 1 0 7.6M18 15.8c2 .7 3.4 2.5 4 5.2",
    usage: "M4 4h16v16H4zM8 9h8M8 13h8M8 17h5",
  };
  function icon(name) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    for (const [k, v] of Object.entries({ viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "2", "aria-hidden": "true" })) svg.setAttribute(k, v);
    const p = document.createElementNS(NS, "path"); p.setAttribute("d", ICONS[name]); svg.append(p);
    return svg;
  }
  function toast(msg) {
    const el = $("toast"); el.textContent = msg; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3400);
  }

  // ---------- API and sign-in ----------
  class StepUpNeeded extends Error {}
  const state = { config: {}, token: null, me: null, view: "overview", sel: null, upload: null };
  async function api(path, opts = {}) {
    const res = await fetch(path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + (state.token || ""), ...(opts.body ? { "Content-Type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined, cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.error === "step_up_required") throw new StepUpNeeded();
    if (res.status === 401) { signOut("Your session ended. Please sign in again."); throw new Error("signed out"); }
    if (!res.ok) throw new Error(data.message || "Something went wrong. Please try again.");
    return data;
  }
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const random = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
  let discovery = null;
  async function discover() {
    if (!discovery) discovery = await (await fetch(state.config.issuer.replace(/\/$/, "") + "/.well-known/openid-configuration")).json();
    return discovery;
  }
  const redirectURI = () => location.origin + location.pathname;
  async function oidcLogin(extra = {}) {
    const d = await discover();
    const verifier = random(32), st = random(16), nonce = random(16);
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    store.set("lkp-pkce", JSON.stringify({ verifier, state: st, nonce }));
    location.assign(d.authorization_endpoint + "?" + new URLSearchParams({ response_type: "code", client_id: state.config.portal_client_id,
      redirect_uri: redirectURI(), scope: "openid profile email", code_challenge: challenge, code_challenge_method: "S256", state: st, nonce, ...extra }));
  }
  async function oidcCallback(params) {
    const saved = JSON.parse(store.get("lkp-pkce") || "{}");
    store.del("lkp-pkce");
    history.replaceState(null, "", location.pathname + (store.get("lkp-return") || "#overview"));
    if (!saved.state || saved.state !== params.get("state")) throw new Error("Sign-in failed.");
    const d = await discover();
    const res = await fetch(d.token_endpoint, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code: params.get("code"), redirect_uri: redirectURI(),
        client_id: state.config.portal_client_id, code_verifier: saved.verifier }) });
    const tok = await res.json();
    if (!res.ok || !tok.access_token) throw new Error("Sign-in failed.");
    if (tok.id_token) {
      const claims = JSON.parse(atob(tok.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (claims.nonce !== saved.nonce) throw new Error("Sign-in failed.");
    }
    return tok.access_token;
  }
  function signOut(message) {
    store.del("lkp-token"); state.token = null; state.me = null; state.upload = null;
    showSignIn(message || "");
  }
  function showSignIn(err) {
    $("app").hidden = true; $("signin").hidden = false;
    $("signinOidc").hidden = state.config.mode !== "oidc";
    $("signinDev").hidden = state.config.mode === "oidc";
    $("signinError").textContent = err || "";
  }

  // ---------- frame ----------
  const VIEWS = [["overview", "Overview"], ["send", "Send"], ["batches", "Batches"], ["team", "Team"], ["usage", "Usage"]];
  const ROLE = { admin: "Admin", preparer: "Prepares batches", approver: "Approves batches", viewer: "Views reports" };
  const can = (...roles) => state.me.role === "admin" || roles.includes(state.me.role);
  async function load() {
    state.me = await api("/v1/portal/me");
    $("signin").hidden = true; $("app").hidden = false;
    $("who").textContent = `${state.me.name} · ${state.me.sender.name}`;
    route();
  }
  function route() {
    const [view, sel] = location.hash.slice(1).split("/");
    state.view = VIEWS.some(([v]) => v === view) ? view : "overview";
    state.sel = sel || null;
    for (const nav of [$("rail"), $("tabs")]) {
      nav.replaceChildren(...VIEWS.map(([v, label]) => h("a", { href: "#" + v, "aria-current": state.view === v ? "page" : null }, icon(v), h("span", { text: label }))));
    }
    const page = { overview: overviewPage, send: sendPage, batches: state.sel ? batchPage : batchesPage, team: teamPage, usage: usagePage }[state.view];
    const box = $("content");
    const put = box.replaceChildren.bind(box);
    box.replaceChildren = (...kids) => put(...kids.flat().filter((k) => k != null && k !== false && k !== ""));
    box.replaceChildren(h("p", { class: "muted", text: "Loading…" }));
    page(box).catch((e) => { if (e.message !== "signed out") box.replaceChildren(h("p", { class: "error", text: e.message })); });
  }
  const go = (view, sel) => { location.hash = view + (sel ? "/" + sel : ""); };

  const STATUS = {
    awaiting_approval: ["Waiting for approval", "due"], sent: ["Sent", "ok"], rejected: ["Rejected", "bad"], sending: ["Sending", "quiet"],
    delivered: ["Delivered", "ok"], opened: ["Opened", "ok"], paid: ["Paid", "ok"], recalled: ["Recalled", "quiet"],
    paper_needed: ["Needs paper", "due"], failed: ["Failed", "bad"], pending: ["Pending", "quiet"],
  };
  const tag = (s) => { const [label, cls] = STATUS[s] || [s, "quiet"]; return h("span", { class: "tag " + cls, text: label }); };
  const TYPES = { payslip: "Payslip", invoice: "Bill", letter: "Letter", receipt: "Receipt", contract: "Contract" };

  // ---------- overview ----------
  async function overviewPage(box) {
    const [o, list] = await Promise.all([api("/v1/portal/overview"), api("/v1/portal/batches")]);
    const max = Math.max(1, ...o.months.map((m) => m.delivered));
    const monthName = (m) => new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric" }).format(new Date(m + "-01T12:00:00"));
    const recent = list.batches.slice(0, 5);
    box.replaceChildren(
      h("h1", { text: o.sender_name }),
      h("p", { class: "lead", text: "Documents sent through LankaOne this month, and what happened to them." }),
      o.awaiting_approval ? h("div", { class: "callout" }, h("b", { text: `${o.awaiting_approval} ${o.awaiting_approval === 1 ? "batch is" : "batches are"} waiting for approval` }),
        h("button", { class: "primary small", type: "button", text: "Review", onclick: () => go("batches") })) : "",
      h("div", { class: "kpis" },
        kpi(o.delivered_this_month, "delivered this month"),
        kpi(Math.round(o.open_rate * 100) + "%", "opened by the recipient"),
        kpi(o.paid_this_month, "bills paid through LankaOne"),
        kpi(o.paper_needed_this_month, "need a paper copy")),
      h("div", { class: "grid2" },
        h("section", { class: "panel" }, h("h2", { text: "Delivered per month" }),
          h("div", { class: "bars" }, o.months.map((m, i) => h("div", { class: "bar-row" }, h("span", { text: monthName(m.month) }),
            h("div", { class: "bar-track" }, sizedBar(m.delivered / max, i === o.months.length - 1)),
            h("span", { text: String(m.delivered) }))))),
        h("section", { class: "panel" }, h("h2", { text: "Recent batches" }),
          recent.length ? batchTable(recent, true) : h("p", { class: "muted", text: "No batches yet. Start on the Send page." }))));
  }
  const kpi = (value, label) => h("div", { class: "kpi" }, h("b", { text: String(value) }), h("span", { text: label }));
  function sizedBar(share, now) {
    const el = h("div", { class: "bar-fill" + (now ? " now" : "") });
    el.style.width = (share * 100).toFixed(1) + "%"; // CSSOM, allowed by the policy
    return el;
  }

  // ---------- send ----------
  const TEMPLATE = "nic,reference,type,title,issued,file,amount,due,payee_account,invoice_ref\r\n" +
    `199012345678,EMP-0447,payslip,"Payslip, December 2026",${today()},payslip-0447.pdf,,,,\r\n` +
    `198876543210,ACC-2281,invoice,"Electricity bill, December 2026",${today()},bill-2281.pdf,8420.00,2026-12-31,COLLECTIONS-01,40-2281\r\n`;
  function parseCSV(text) {
    text = text.replace(/^\ufeff/, ""); // Excel adds a byte-order mark
    const rows = []; let row = [], cell = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cell); cell = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
      else cell += c;
    }
    if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
    const nonEmpty = rows.filter((r) => r.some((x) => x.trim() !== ""));
    if (!nonEmpty.length) return [];
    const head = nonEmpty[0].map((x) => x.trim().toLowerCase());
    return nonEmpty.slice(1).map((r) => Object.fromEntries(head.map((k, i) => [k, (r[i] || "").trim()])));
  }
  const masked = (v) => { const x = String(v || "").replace(/\s/g, "").toUpperCase(); return x.length > 4 ? "••••" + x.slice(-4) : "••••"; };
  const toB64 = (buf) => { const u = new Uint8Array(buf); let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };

  // Checks every row in the browser first, so problems show before anything is uploaded.
  async function buildUpload(rows, files) {
    const byName = new Map([...files].map((f) => [f.name.toLowerCase(), f]));
    const used = new Set();
    const out = [];
    for (const [i, r] of rows.entries()) {
      const problems = [];
      const type = (r.type || "").toLowerCase();
      if (!/^\d{9}[VvXx]$|^\d{12}$/.test((r.nic || "").replace(/\s/g, ""))) problems.push("NIC must be 12 digits, or 9 digits and V/X");
      if (!TYPES[type]) problems.push("type must be payslip, invoice, letter, receipt or contract");
      if (!r.title) problems.push("title is missing");
      const issued = r.issued || today();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(issued)) problems.push("issued must be a date like 2026-12-01");
      const file = byName.get((r.file || "").toLowerCase());
      let data = null;
      if (!file) problems.push(r.file ? `file ${r.file} was not chosen` : "file name is missing");
      else if (file.size > 10 * 1024 * 1024) problems.push("file is over 10 MB");
      else {
        data = new Uint8Array(await file.arrayBuffer());
        if (String.fromCharCode(...data.subarray(0, 5)) !== "%PDF-") problems.push("file is not a PDF");
        used.add(file.name.toLowerCase());
      }
      let invoice = null;
      if (type === "invoice") {
        const amount = Math.round(parseFloat(String(r.amount || "").replace(/,/g, "")) * 100);
        if (!(amount > 0)) problems.push("bills need an amount");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(r.due || "")) problems.push("bills need a due date like 2026-12-31");
        if (!r.payee_account) problems.push("bills need a payee account");
        invoice = { amount_cents: amount, currency: "LKR", due: r.due, payee_account: r.payee_account, reference: r.invoice_ref || r.reference };
      }
      out.push({ row: i + 1, reference: r.reference || "", recipient: masked(r.nic), type, title: r.title || "", file: r.file || "",
        amount: invoice ? invoice.amount_cents : null, problems,
        item: problems.length ? null : { recipient: { nic: r.nic.replace(/\s/g, "") }, reference: r.reference || "", type, title: r.title,
          issued, file: toB64(data), ...(invoice ? { invoice } : {}) } });
    }
    const unused = [...files].filter((f) => !used.has(f.name.toLowerCase())).map((f) => f.name);
    return { rows: out, unused };
  }

  async function sendPage(box) {
    if (!can("preparer")) {
      box.replaceChildren(h("h1", { text: "Send documents" }), h("p", { class: "lead", text: "Your role lets you view and approve batches, not prepare them. Ask a colleague who prepares batches, or an admin." }));
      return;
    }
    const csvIn = h("input", { type: "file", id: "csv", accept: ".csv,text/csv" });
    const pdfIn = h("input", { type: "file", id: "pdfs", accept: "application/pdf,.pdf", multiple: true });
    const label = h("input", { type: "text", id: "label", placeholder: "e.g. December payroll", maxlength: "100" });
    const preview = h("div", {});
    const template = h("a", { class: "ghost as-link", href: URL.createObjectURL(new Blob([TEMPLATE], { type: "text/csv" })), download: "lankaone-template.csv", text: "Download CSV template" });
    async function check() {
      if (!csvIn.files[0]) return;
      preview.replaceChildren(h("p", { class: "muted", text: "Checking…" }));
      try {
        const rows = parseCSV(await csvIn.files[0].text());
        state.upload = await buildUpload(rows, pdfIn.files);
        renderPreview(preview, label);
      } catch (e) { preview.replaceChildren(h("p", { class: "error", text: e.message })); }
    }
    csvIn.addEventListener("change", check);
    pdfIn.addEventListener("change", check);
    const sample = state.config.demo && window.LANKAONE_DEMO && window.LANKAONE_DEMO.samplePayroll
      ? h("button", { class: "accent", type: "button", text: "Use the sample December payroll", onclick: async () => {
        const s = window.LANKAONE_DEMO.samplePayroll();
        label.value = s.label;
        state.upload = await buildUpload(parseCSV(s.csv), s.files);
        renderPreview(preview, label);
      } }) : null;
    box.replaceChildren(
      h("h1", { text: "Send documents" }),
      h("p", { class: "lead", text: "Upload a CSV list and the PDF files it names. Every row is checked first. A colleague who approves batches then releases it; nothing is delivered before that." }),
      h("div", { class: "panel steps" },
        sample,
        h("div", { class: "field" }, h("label", { for: "label", text: "Batch name" }), label),
        h("div", { class: "field" }, h("label", { for: "csv", text: "1. The list (CSV)" }), csvIn,
          h("p", { class: "note", text: "Columns: nic, reference, type, title, issued, file, and for bills: amount, due, payee_account, invoice_ref." })),
        h("div", { class: "field" }, h("label", { for: "pdfs", text: "2. The PDF files" }), pdfIn),
        h("div", { class: "row" }, template)),
      preview);
  }
  function renderPreview(box, labelInput) {
    const u = state.upload;
    const bad = u.rows.filter((r) => r.problems.length);
    const ok = u.rows.length - bad.length;
    const total = u.rows.reduce((s, r) => s + (r.amount || 0), 0);
    const submit = h("button", { class: "primary", type: "button", disabled: !ok || bad.length > 0,
      text: bad.length ? "Fix the problems first" : `Submit ${ok} ${ok === 1 ? "document" : "documents"} for approval`,
      onclick: async () => {
        submit.disabled = true;
        try {
          const b = await api("/v1/portal/batches", { method: "POST", body: { label: labelInput.value, items: u.rows.map((r) => r.item) } });
          state.upload = null;
          toast("Batch saved. A colleague who approves batches must now release it.");
          go("batches", b.id);
        } catch (e) { toast(e.message); submit.disabled = false; }
      } });
    box.replaceChildren(h("section", { class: "panel" },
      h("h2", { text: "Check before sending" }),
      h("div", { class: "summary" }, h("span", { class: "tag ok", text: `${ok} ready` }), bad.length ? h("span", { class: "tag bad", text: `${bad.length} with problems` }) : null,
        total ? h("span", { class: "tag quiet", text: `Bills total ${money(total)}` }) : null,
        u.unused.length ? h("span", { class: "tag due", text: `${u.unused.length} PDF${u.unused.length === 1 ? "" : "s"} not in the list` }) : null),
      h("div", { class: "table-scroll" }, h("table", { class: "data" },
        h("thead", {}, h("tr", {}, ["Row", "Reference", "Recipient", "Type", "Title", "File"].map((x) => h("th", { text: x })), h("th", { class: "num", text: "Amount" }), h("th", { text: "Check" }))),
        h("tbody", {}, u.rows.map((r) => h("tr", { class: r.problems.length ? "problem" : "" },
          h("td", { text: String(r.row) }), h("td", { text: r.reference }), h("td", { text: r.recipient }), h("td", { text: TYPES[r.type] || r.type }),
          h("td", { text: r.title }), h("td", { text: r.file }), h("td", { class: "num", text: r.amount ? money(r.amount) : "" }),
          h("td", { text: r.problems.length ? r.problems.join("; ") : "OK" })))))),
      h("div", { class: "actions-bar" }, submit)));
  }

  // ---------- batches ----------
  function batchTable(list, compact) {
    return h("div", { class: "table-scroll" }, h("table", { class: "data" },
      h("thead", {}, h("tr", {}, h("th", { text: "Batch" }), compact ? null : h("th", { text: "Prepared" }), h("th", { class: "num", text: "Documents" }), h("th", { text: "Status" }))),
      h("tbody", {}, list.map((b) => h("tr", { class: "link", tabindex: "0", onclick: () => go("batches", b.id), onkeydown: (e) => { if (e.key === "Enter") go("batches", b.id); } },
        h("td", {}, h("b", { text: b.label }), h("div", { class: "note", text: b.source === "api" ? "Sent through the API" : fmtDate(b.created) })),
        compact ? null : h("td", { text: b.created_by ? `${b.created_by}, ${fmtTime(b.created)}` : fmtTime(b.created) }),
        h("td", { class: "num", text: String(b.total) }), h("td", {}, tag(b.status)))))));
  }
  async function batchesPage(box) {
    const { batches } = await api("/v1/portal/batches");
    box.replaceChildren(h("h1", { text: "Batches" }),
      h("p", { class: "lead", text: "Every batch, who prepared and approved it, and what happened to each document." }),
      h("div", { class: "panel" }, batches.length ? batchTable(batches, false) : h("p", { class: "muted", text: "No batches yet." })));
  }
  async function batchPage(box) {
    const b = await api("/v1/portal/batches/" + encodeURIComponent(state.sel));
    const actions = h("div", { class: "actions-bar" });
    if (b.status === "awaiting_approval") {
      if (!can("approver")) actions.append(h("p", { class: "note", text: "Waiting for a colleague who approves batches." }));
      else if (b.created_by === state.me.name) actions.append(h("p", { class: "note", text: "You prepared this batch, so a different person must approve it." }));
      else actions.append(
        h("button", { class: "primary", type: "button", text: `Approve and send ${b.total} ${b.total === 1 ? "document" : "documents"}`, onclick: () => decide(b, true) }),
        h("button", { class: "ghost", type: "button", text: "Reject", onclick: () => decide(b, false) }));
    }
    const paper = b.items.filter((i) => i.status === "paper_needed");
    const paperCSV = "reference,recipient,type,title\r\n" + paper.map((i) => [i.reference, i.recipient, i.type, i.title].map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    box.replaceChildren(
      h("p", {}, h("a", { href: "#batches", text: "‹ All batches" })),
      h("h1", { text: b.label }),
      h("p", { class: "meta-line", text: [b.source === "api" ? "Sent through the API" : `Prepared by ${b.created_by}, ${fmtTime(b.created)}`,
        b.decided_by ? `${b.status === "rejected" ? "Rejected" : "Approved"} by ${b.decided_by}, ${fmtTime(b.decided_at)}` : ""].filter(Boolean).join(" · ") }),
      h("div", { class: "summary" }, tag(b.status), ...Object.entries(b.counts).filter(([s]) => s !== b.status).map(([s, n]) => h("span", { class: "tag quiet", text: `${n} ${(STATUS[s] || [s])[0].toLowerCase()}` }))),
      actions,
      paper.length ? h("section", { class: "panel" }, h("h2", { text: `${paper.length} ${paper.length === 1 ? "person needs" : "people need"} a paper copy` }),
        h("p", { class: "note", text: "They have no LankaOne mailbox, or chose paper post from you. Post these as usual; the reference is your own." }),
        h("a", { class: "ghost as-link", href: URL.createObjectURL(new Blob([paperCSV], { type: "text/csv" })), download: "paper-list.csv", text: "Download paper list (CSV)" })) : null,
      h("section", { class: "panel" }, h("h2", { text: "Documents" }),
        h("div", { class: "table-scroll" }, h("table", { class: "data" },
          h("thead", {}, h("tr", {}, ["#", "Reference", "Recipient", "Type", "Title"].map((x) => h("th", { text: x })), h("th", { class: "num", text: "Amount" }), h("th", { text: "Status" }))),
          h("tbody", {}, b.items.map((i) => h("tr", {}, h("td", { text: String(i.index + 1) }), h("td", { text: i.reference || "" }), h("td", { text: i.recipient || "" }),
            h("td", { text: TYPES[i.type] || i.type || "" }), h("td", { text: i.title || "" }), h("td", { class: "num", text: i.amount_cents ? money(i.amount_cents) : "" }),
            h("td", {}, tag(i.status), i.error ? h("div", { class: "note", text: i.error }) : null))))))));
  }
  function decide(b, approve) {
    $("confirmTitle").textContent = approve ? `Send ${b.total} ${b.total === 1 ? "document" : "documents"}?` : "Reject this batch?";
    $("confirmText").textContent = approve
      ? `“${b.label}” will be signed and delivered to the recipients' LankaOne mailboxes now. This cannot be undone, but you can recall a document within 72 hours if it has not been opened.`
      : `“${b.label}” will be deleted and nothing will be sent.`;
    $("confirmError").textContent = "";
    const ok = $("confirmOk");
    ok.textContent = approve ? "Approve and send" : "Reject";
    ok.disabled = false;
    ok.onclick = async () => {
      ok.disabled = true;
      try {
        await api(`/v1/portal/batches/${encodeURIComponent(b.id)}/${approve ? "approve" : "reject"}`, { method: "POST" });
        $("confirm").close();
        toast(approve ? "Sent. Recipients will see it in LankaOne." : "Batch rejected. Nothing was sent.");
        route();
      } catch (e) {
        if (e instanceof StepUpNeeded && state.config.mode === "oidc") {
          $("confirmError").textContent = "Please confirm it's you before sending.";
          store.set("lkp-return", location.hash);
          setTimeout(() => oidcLogin({ prompt: "login", max_age: "0" }), 900);
          return;
        }
        $("confirmError").textContent = e.message; ok.disabled = false;
      }
    };
    $("confirm").showModal();
  }

  // ---------- team ----------
  async function teamPage(box) {
    const { staff } = await api("/v1/portal/staff");
    const admin = can();
    const rows = staff.filter((s) => s.active).map((s) => h("tr", {}, h("td", {}, h("b", { text: s.name }), h("div", { class: "note", text: s.email })),
      h("td", { text: ROLE[s.role] || s.role }),
      h("td", {}, admin && s.id !== state.me.id ? h("button", { class: "ghost small", type: "button", text: "Remove", onclick: async () => {
        try { await api("/v1/portal/staff/" + encodeURIComponent(s.id), { method: "DELETE" }); toast(`${s.name} can no longer sign in.`); route(); } catch (e) { toast(e.message); }
      } }) : null)));
    const form = admin ? addStaffForm() : h("p", { class: "note", text: "Only admins can add or remove people." });
    box.replaceChildren(h("h1", { text: "Team" }),
      h("p", { class: "lead", text: "People at your organisation who use LankaOne Business. A batch is always prepared by one person and approved by another." }),
      h("div", { class: "grid2" },
        h("section", { class: "panel" }, h("h2", { text: "People" }), h("div", { class: "table-scroll" }, h("table", { class: "data" },
          h("thead", {}, h("tr", {}, h("th", { text: "Name" }), h("th", { text: "Role" }), h("th", { text: "" }))), h("tbody", {}, rows)))),
        h("section", { class: "panel" }, h("h2", { text: "Add a person" }), form)));
  }
  function addStaffForm() {
    const name = h("input", { type: "text", id: "sName", required: true, maxlength: "100" });
    const email = h("input", { type: "email", id: "sEmail", required: true });
    const role = h("select", { id: "sRole" }, Object.entries(ROLE).map(([v, l]) => h("option", { value: v, text: l })));
    role.value = "preparer";
    const err = h("p", { class: "error", role: "alert" });
    return h("form", { class: "steps", onsubmit: async (e) => {
      e.preventDefault(); err.textContent = "";
      try {
        await api("/v1/portal/staff", { method: "POST", body: { name: name.value, email: email.value, role: role.value } });
        toast(`${name.value} can now sign in with ${email.value}.`); route();
      } catch (x) { err.textContent = x.message; }
    } },
      h("div", { class: "field" }, h("label", { for: "sName", text: "Name" }), name),
      h("div", { class: "field" }, h("label", { for: "sEmail", text: "Work email" }), email),
      h("div", { class: "field" }, h("label", { for: "sRole", text: "Role" }), role),
      err, h("div", {}, h("button", { class: "primary", type: "submit", text: "Add person" })));
  }

  // ---------- usage ----------
  async function usagePage(box) {
    const u = await api("/v1/portal/usage");
    const month = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric" }).format(new Date(u.month + "-01T12:00:00"));
    box.replaceChildren(h("h1", { text: "Usage" }), h("p", { class: "lead", text: `Documents delivered in ${month} and what they cost.` }),
      h("section", { class: "panel" }, h("div", { class: "table-scroll" }, h("table", { class: "data" },
        h("thead", {}, h("tr", {}, h("th", { text: "Type" }), h("th", { class: "num", text: "Documents" }), h("th", { class: "num", text: "Price each" }), h("th", { class: "num", text: "Total" }))),
        h("tbody", {}, (u.lines || []).map((l) => h("tr", {}, h("td", { text: TYPES[l.type] || l.type }), h("td", { class: "num", text: String(l.count) }),
          h("td", { class: "num", text: money(l.unit_cents) }), h("td", { class: "num", text: money(l.total_cents) }))),
          h("tr", {}, h("td", {}, h("b", { text: "Total" })), h("td", {}), h("td", {}), h("td", { class: "num" }, h("b", { text: money(u.total_cents) })))))),
        h("p", { class: "note", text: u.note })));
  }

  // ---------- start ----------
  async function start() {
    $("signout").addEventListener("click", () => signOut());
    window.addEventListener("hashchange", () => { if (state.me) route(); });
    $("oidcLogin").addEventListener("click", () => { store.set("lkp-return", location.hash || "#overview"); oidcLogin().catch((e) => showSignIn(e.message)); });
    $("signinDev").addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        const res = await fetch("/v1/dev/staff-session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: $("devEmail").value.trim() }) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.message || "Sign-in failed.");
        state.token = data.token; store.set("lkp-token", data.token);
        await load();
      } catch (err) { showSignIn(err.message); }
    });
    state.config = await fetch("/app/config.json").then((r) => r.json()).catch(() => ({ mode: "dev" }));
    const params = new URLSearchParams(location.search);
    try {
      if (state.config.mode === "oidc" && params.has("code")) { state.token = await oidcCallback(params); store.set("lkp-token", state.token); }
      else state.token = store.get("lkp-token");
      if (state.token) await load(); else showSignIn("");
    } catch (e) { if (e.message !== "signed out") showSignIn(e.message); }
  }
  document.addEventListener("DOMContentLoaded", start);
})();
