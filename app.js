// LankaOne citizen web app.
//
// Security notes:
// - Everything a sender writes (names, titles) is untrusted. It is only ever
//   placed with textContent, never as HTML.
// - No inline scripts or styles: the server's content security policy forbids
//   them, which blocks injected code even if a bug lets some through.
// - The sign-in token lives in sessionStorage, so it is gone when the tab closes.
"use strict";
(() => {
  const TEXT = window.LANKAONE_TEXT;
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k) { try { return sessionStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch { /* private mode */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
  };
  const prefs = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* ignore */ } },
  };

  // ---------- language ----------
  let lang = prefs.get("lk-lang") || ({ si: "si", ta: "ta" }[(navigator.language || "en").slice(0, 2)] || "en");
  const locales = { en: "en-LK", si: "si-LK", ta: "ta-LK" };
  const t = (key, vars) => String(TEXT[lang][key] ?? TEXT.en[key] ?? key)
    .replace(/\{(\w+)\}/g, (_, v) => (vars && vars[v] != null ? vars[v] : ""));
  const money = (cents, cur) => new Intl.NumberFormat(locales[lang], { style: "currency", currency: cur || "LKR" }).format(cents / 100);
  const localDate = (iso) => { const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d); };
  const today = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
  const fmtDate = (d) => new Intl.DateTimeFormat(locales[lang], { day: "numeric", month: "short", year: "numeric" }).format(d);
  const fmtTime = (d) => new Intl.DateTimeFormat(locales[lang], { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(d);

  function applyLanguage() {
    document.documentElement.lang = lang;
    for (const el of document.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
    for (const el of document.querySelectorAll("[data-i18n-placeholder]")) el.placeholder = t(el.dataset.i18nPlaceholder);
    $("lang").value = lang;
    $("lang2").value = lang;
  }
  function setLanguage(l) { lang = l; prefs.set("lk-lang", l); applyLanguage(); if (state.me) render(); }

  // ---------- tiny DOM builder (text only, never HTML) ----------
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
    inbox: "M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z",
    topay: "M2 5h20v14H2zM2 10h20",
    senders: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6",
    security: "M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5zM8.5 12l2.5 2.5 4.5-5",
  };
  function icon(name) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24"); svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor"); svg.setAttribute("stroke-width", "2"); svg.setAttribute("aria-hidden", "true");
    const p = document.createElementNS(NS, "path"); p.setAttribute("d", ICONS[name]); svg.append(p);
    return svg;
  }
  const PALETTE = ["#c2410c", "#0369a1", "#7c3aed", "#0d5c57", "#1e3a8a", "#7d1535", "#15803d", "#be185d"];
  function senderLogo(id, name) {
    const clean = (name || "?").replace(/\(.*?\)/g, "").trim();
    const letters = clean.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
    let n = 0; for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
    const el = h("div", { class: "logo", "aria-hidden": "true", text: letters });
    el.style.background = PALETTE[n % PALETTE.length]; // CSSOM, allowed by the policy
    return el;
  }

  function toast(msg) {
    const el = $("toast"); el.textContent = msg; el.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { el.hidden = true; }, 3200);
  }

  // ---------- API ----------
  class StepUpNeeded extends Error {}
  async function api(path, opts = {}) {
    const res = await fetch(path, {
      method: opts.method || "GET",
      headers: { Authorization: "Bearer " + (state.token || ""), ...(opts.body ? { "Content-Type": "application/json" } : {}) },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: "no-store",
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && data.error === "step_up_required") throw new StepUpNeeded();
    if (res.status === 401) { signOut(t("sessionExpired")); throw new Error("signed out"); }
    if (!res.ok) throw new Error(data.message || t("errorGeneric"));
    return data;
  }

  // ---------- sign-in ----------
  const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const random = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));
  let discovery = null;
  async function discover() {
    if (!discovery) {
      const r = await fetch(state.config.issuer.replace(/\/$/, "") + "/.well-known/openid-configuration");
      discovery = await r.json();
    }
    return discovery;
  }
  // Authorization code flow with PKCE (no client secret in the browser).
  async function oidcLogin(extra = {}) {
    const d = await discover();
    const verifier = random(32);
    const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
    const st = random(16), nonce = random(16);
    store.set("lk-pkce", JSON.stringify({ verifier, state: st, nonce }));
    const q = new URLSearchParams({
      response_type: "code", client_id: state.config.client_id, redirect_uri: location.origin + "/",
      scope: "openid profile", code_challenge: challenge, code_challenge_method: "S256", state: st, nonce,
      ui_locales: lang, ...extra,
    });
    location.assign(d.authorization_endpoint + "?" + q);
  }
  async function oidcCallback(params) {
    const saved = JSON.parse(store.get("lk-pkce") || "{}");
    store.del("lk-pkce");
    history.replaceState(null, "", location.pathname + (store.get("lk-return") || "#inbox"));
    if (!saved.state || saved.state !== params.get("state")) throw new Error(t("signInFailed"));
    const d = await discover();
    const res = await fetch(d.token_endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ grant_type: "authorization_code", code: params.get("code"),
        redirect_uri: location.origin + "/", client_id: state.config.client_id, code_verifier: saved.verifier }),
    });
    const tok = await res.json();
    if (!res.ok || !tok.access_token) throw new Error(t("signInFailed"));
    if (tok.id_token) {
      const claims = JSON.parse(atob(tok.id_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
      if (claims.nonce !== saved.nonce) throw new Error(t("signInFailed"));
      store.set("lk-id-token", tok.id_token);
    }
    return tok.access_token;
  }
  async function devLogin(nic) {
    const res = await fetch("/v1/dev/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nic }) });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.message || t("signInFailed"));
    return data.token;
  }
  async function signOut(message) {
    const idToken = store.get("lk-id-token");
    for (const k of ["lk-token", "lk-id-token", "lk-pending-pay"]) store.del(k);
    state.token = null; state.me = null; state.docs = []; revokeBlobs();
    if (state.config.mode === "oidc" && idToken && !message) {
      const d = await discover().catch(() => null);
      if (d && d.end_session_endpoint) {
        location.assign(d.end_session_endpoint + "?" + new URLSearchParams({ id_token_hint: idToken, post_logout_redirect_uri: location.origin + "/" }));
        return;
      }
    }
    showSignIn(message || "");
  }
  function showSignIn(err) {
    $("app").hidden = true; $("signin").hidden = false;
    $("signinOidc").hidden = state.config.mode !== "oidc";
    $("signinDev").hidden = state.config.mode === "oidc";
    $("signinError").textContent = err || "";
  }

  // ---------- state and data ----------
  const state = { config: {}, token: null, me: null, docs: [], senders: [], activity: [], view: "inbox", sel: null, filter: "all", q: "", files: {} };
  function revokeBlobs() { for (const f of Object.values(state.files)) URL.revokeObjectURL(f.url); state.files = {}; }

  window.__lankaoneReload = () => loadAll();
  async function loadAll() {
    const [me, docs, senders] = await Promise.all([api("/v1/me"), api("/v1/me/documents"), api("/v1/me/senders")]);
    state.me = me; state.senders = senders.senders;
    state.docs = docs.documents.sort((a, b) => b.issued.localeCompare(a.issued)); // newest document date first
    $("signin").hidden = true; $("app").hidden = false;
    $("who").textContent = me.name;
    route();
    const pending = store.get("lk-pending-pay");
    if (pending) { store.del("lk-pending-pay"); const d = state.docs.find((x) => x.id === pending); if (d) openPay(d); }
  }
  const unpaid = () => state.docs.filter((d) => d.invoice && !d.invoice.paid);

  // ---------- routing: #inbox, #topay/doc_123, #senders, #security ----------
  function route() {
    const [view, sel] = location.hash.slice(1).split("/");
    state.view = ["inbox", "topay", "senders", "security"].includes(view) ? view : "inbox";
    state.sel = sel || null;
    if (state.view === "security") api("/v1/me/activity").then((a) => { state.activity = a.activity; render(); }).catch(() => {});
    render();
  }
  const go = (view, sel) => { location.hash = view + (sel ? "/" + sel : ""); };

  // ---------- rendering ----------
  function render() {
    renderNav(); renderList(); renderReader();
    $("reader").classList.toggle("open", !!state.sel);
  }
  function renderNav() {
    const views = [["inbox", state.docs.filter((d) => d.unread).length], ["topay", unpaid().length], ["senders", 0], ["security", 0]];
    for (const target of [$("rail"), $("tabs")]) {
      target.replaceChildren(...views.map(([v, n]) => h("a", { href: "#" + v, "aria-current": state.view === v ? "page" : null },
        icon(v), h("span", { text: t(v === "topay" ? "toPay" : v) }), n ? h("span", { class: "count", text: String(n) }) : null)));
    }
  }
  function statusTag(d) {
    if (!d.invoice) return null;
    if (d.invoice.paid) return h("span", { class: "tag ok", text: t("paid") });
    const days = Math.round((localDate(d.invoice.due) - today()) / 864e5);
    const label = days < 0 ? t("overdue") : days === 0 ? t("dueToday") : t("dueIn", { n: days });
    return h("span", { class: "tag due", text: label });
  }
  function renderList() {
    $("listTitle").textContent = t(state.view === "topay" ? "toPay" : state.view);
    const searchable = state.view === "inbox" || state.view === "topay";
    $("search").hidden = !searchable;
    const chips = state.view === "inbox" ? [["all", "all"], ["invoice", "bills"], ["payslip", "payslips"], ["letter", "letters"], ["receipt", "receipts"]] : [];
    $("chips").replaceChildren(...chips.map(([f, key]) => h("button", { type: "button", "aria-pressed": String(state.filter === f),
      onclick: () => { state.filter = f; renderList(); } }, t(key))));
    const items = $("items");
    if (state.view === "senders") return items.replaceChildren(h("p", { class: "note empty", text: t("sendersIntro") }), ...state.senders.map(senderRow));
    if (state.view === "security") return items.replaceChildren(profilePanel(),
      h("button", { class: "item", type: "button", onclick: () => go("security", "activity") }, h("div", { class: "logo" }, icon("security")),
        h("div", {}, h("b", { text: t("activity") })), h("div", { class: "side", text: "›" })));
    let list = state.view === "topay" ? unpaid() : state.docs;
    if (state.view === "inbox" && state.filter !== "all") list = list.filter((d) => d.type === state.filter);
    const q = state.q.trim().toLowerCase();
    if (q) list = list.filter((d) => (d.sender_name + " " + d.title).toLowerCase().includes(q));
    if (!list.length) return items.replaceChildren(h("p", { class: "empty", text: t(state.view === "topay" ? "emptyToPay" : "emptyInbox") }));
    items.replaceChildren(...list.map((d) => h("button", {
      class: "item" + (d.unread ? " unread" : ""), type: "button", "aria-current": String(state.sel === d.id),
      onclick: () => go(state.view, d.id),
    }, senderLogo(d.sender_id, d.sender_name),
      h("div", {}, h("b", { text: d.sender_name }), h("div", { class: "sub", text: d.title }), statusTag(d)),
      h("div", { class: "side" }, h("span", { class: "nw", text: fmtDate(localDate(d.issued)) }),
        d.invoice ? h("strong", { text: money(d.invoice.amount_cents, d.invoice.currency) }) : null))));
  }
  function senderRow(s) {
    const sw = h("button", { class: "switch", type: "button", role: "switch", "aria-checked": String(s.digital),
      "aria-label": s.name + ": " + t("digital"),
      onclick: async () => {
        try {
          await api("/v1/me/senders/" + encodeURIComponent(s.id) + "/consent", { method: "PUT", body: { digital: !s.digital, auto_pay: s.auto_pay } });
          s.digital = !s.digital; renderList(); toast(t(s.digital ? "consentDigital" : "consentPaper"));
        } catch (e) { toast(e.message); }
      } });
    return h("div", { class: "item" }, senderLogo(s.id, s.name),
      h("div", {}, h("b", { text: s.name }), h("div", { class: "sub", text: s.category })),
      h("div", { class: "side" }, sw, h("div", { text: t(s.digital ? "digital" : "paper") })));
  }
  function profilePanel() {
    const me = state.me;
    return h("div", { class: "panel" }, h("h2", { text: t("profile") }),
      h("dl", { class: "kv" },
        h("dt", { text: t("name") }), h("dd", { text: me.name }),
        h("dt", { text: t("verification") }), h("dd", { text: t("verif_" + me.verification) }),
        h("dt", { text: t("sludiLinked") }), h("dd", { text: t(me.sludi_linked ? "yes" : "no") }),
        h("dt", { text: t("memberSince") }), h("dd", { text: fmtDate(new Date(me.member_since)) })),
      h("p", { class: "note", text: t("neverLinks") }));
  }

  const ACTIONS = { "document.delivered": "act_delivered", "document.opened": "act_opened", "invoice.paid": "act_paid",
    "citizen.signed_in": "act_signed_in", "citizen.signed_up": "act_signed_up", "consent.changed": "act_consent",
    "citizen.sludi_linked": "act_sludi_linked", "citizen.registered": "act_registered" };
  function renderReader() {
    const r = $("reader");
    const back = h("button", { class: "back", type: "button", text: t("back"), onclick: () => go(state.view) });
    if (state.view === "security") {
      const rows = state.activity.map((a) => {
        const doc = state.docs.find((d) => d.id === a.subject);
        const label = a.result === "denied" ? t("act_denied") : ACTIONS[a.action] ? t(ACTIONS[a.action]) : a.action;
        return h("tr", { class: a.result === "ok" ? "" : "bad" }, h("td", { class: "nw", text: fmtTime(new Date(a.at)) }),
          h("td", {}, h("b", { text: label }), doc ? h("div", { class: "note", text: doc.sender_name + " · " + doc.title }) : null));
      });
      return r.replaceChildren(back, h("div", { class: "panel" }, h("h2", { text: t("activity") }),
        h("div", { class: "scroll" }, h("table", { class: "log" }, h("tbody", {}, rows)))));
    }
    const d = state.docs.find((x) => x.id === state.sel);
    if (!d) {
      return r.replaceChildren(h("div", { class: "welcome" }, h("h2", { text: t("welcome", { name: state.me.name.replace(/\s*\(demo\)/, "") }) }),
        h("p", { class: "muted", text: t(state.view === "senders" ? "sendersIntro" : "selectDoc") })));
    }
    const actions = h("div", { class: "actions" });
    if (d.invoice && !d.invoice.paid) actions.append(h("button", { class: "accent", type: "button",
      text: t("pay", { amount: money(d.invoice.amount_cents, d.invoice.currency) }), onclick: () => openPay(d) }));
    const meta = h("div", { class: "meta" }, h("div", {}, h("span", { text: t("issued") }), h("strong", { text: fmtDate(localDate(d.issued)) })));
    if (d.invoice) {
      meta.append(h("div", {}, h("span", { text: t("amount") }), h("strong", { text: money(d.invoice.amount_cents, d.invoice.currency) })),
        h("div", {}, h("span", { text: t("due") }), h("strong", { text: fmtDate(localDate(d.invoice.due)) })),
        h("div", {}, h("span", { text: t("status") }), statusTag(d)));
    }
    const frame = h("div", { class: "pdf-pages", role: "document", "aria-label": d.title, "aria-busy": "true" },
      h("p", { class: "muted", text: t("loadingDoc") }));
    r.replaceChildren(back,
      h("div", { class: "doc-head" }, senderLogo(d.sender_id, d.sender_name),
        h("div", {}, h("b", { text: d.sender_name }), d.verified_sender ? h("div", { class: "verified" }, icon("security"), t("verifiedSender")) : null),
        actions),
      h("h2", { class: "doc-title", text: d.title }), meta, frame);
    showFile(d, frame, actions);
  }
  async function showFile(d, frame, actions) {
    try {
      if (!state.files[d.id]) {
        const full = await api("/v1/me/documents/" + encodeURIComponent(d.id));
        const bytes = Uint8Array.from(atob(full.file), (c) => c.charCodeAt(0));
        state.files[d.id] = { bytes, url: URL.createObjectURL(new Blob([bytes], { type: "application/pdf" })) };
        if (d.unread) { d.unread = false; renderNav(); renderList(); }
      }
      if (state.sel !== d.id) return;
      const f = state.files[d.id];
      if (!state.config.demo) {
        const name = d.title.replace(/[^\p{L}\p{N} ._-]/gu, "") + ".pdf";
        actions.append(
          h("a", { class: "ghost", href: f.url, target: "_blank", rel: "noopener", text: t("openPdf") }),
          h("a", { class: "ghost", href: f.url, download: name, text: t("download") }));
      }
      await renderPDF(f.bytes, frame);
    } catch (e) { if (e.message !== "signed out") toast(e.message); }
  }

  // Draws the PDF inside the app (works on every phone); falls back to the
  // browser's own viewer if the PDF reader could not load.
  function pdfReader() {
    if (window.LankaOnePDF) return Promise.resolve(window.LankaOnePDF);
    return new Promise((resolve) => {
      window.addEventListener("lankaone-pdf-ready", () => resolve(window.LankaOnePDF), { once: true });
      setTimeout(() => resolve(window.LankaOnePDF || null), 6000);
    });
  }
  async function renderPDF(bytes, box) {
    const reader = await pdfReader();
    try {
      if (!reader) throw new Error("no reader");
      await reader.render(bytes.slice(), box); // a copy: PDF.js takes ownership of what it is given
    } catch (e) {
      console.warn("PDF reader failed, using the browser's viewer:", e);
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      box.replaceChildren(h("iframe", { class: "pdf", title: box.getAttribute("aria-label"), src: url }));
    }
    box.removeAttribute("aria-busy");
  }

  // ---------- paying ----------
  let paying = null;
  function openPay(d) {
    paying = d;
    $("payWhat").textContent = d.sender_name + " · " + d.title;
    $("payAmount").textContent = money(d.invoice.amount_cents, d.invoice.currency);
    $("payError").textContent = "";
    $("payConfirm").disabled = false;
    $("payDialog").showModal();
  }
  async function confirmPay() {
    const d = paying; if (!d) return;
    $("payConfirm").disabled = true;
    try {
      const res = await api("/v1/me/documents/" + encodeURIComponent(d.id) + "/pay", { method: "POST" });
      $("payDialog").close();
      d.invoice.paid = true; d.status = "paid";
      toast(t("paidToast", { ref: res.payment_ref }));
      render();
    } catch (e) {
      if (e instanceof StepUpNeeded && state.config.mode === "oidc") {
        // Ask the identity provider for a fresh, strong sign-in, then come back.
        store.set("lk-pending-pay", d.id);
        store.set("lk-return", "#" + state.view + "/" + d.id);
        $("payError").textContent = t("stepUp");
        const extra = { prompt: "login", max_age: "0" };
        if (state.config.step_up_acr) extra.acr_values = state.config.step_up_acr;
        setTimeout(() => oidcLogin(extra), 900);
        return;
      }
      $("payError").textContent = e.message;
      $("payConfirm").disabled = false;
    }
  }

  // ---------- start ----------
  async function start() {
    applyLanguage();
    $("lang").addEventListener("change", (e) => setLanguage(e.target.value));
    $("lang2").addEventListener("change", (e) => setLanguage(e.target.value));
    $("signout").addEventListener("click", () => signOut());
    $("search").addEventListener("input", (e) => { state.q = e.target.value; renderList(); });
    $("payConfirm").addEventListener("click", confirmPay);
    $("payDialog").addEventListener("close", () => { paying = null; });
    window.addEventListener("hashchange", () => { if (state.me) route(); });
    $("oidcLogin").addEventListener("click", () => { store.set("lk-return", location.hash || "#inbox"); oidcLogin().catch((e) => showSignIn(e.message)); });
    $("signinDev").addEventListener("submit", async (e) => {
      e.preventDefault();
      try { state.token = await devLogin($("devNic").value.trim()); store.set("lk-token", state.token); await loadAll(); }
      catch (err) { showSignIn(err.message); }
    });

    state.config = await fetch("app/config.json").then((r) => r.json()).catch(() => ({ mode: "dev" }));
    const params = new URLSearchParams(location.search);
    try {
      if (state.config.mode === "oidc" && params.has("code")) {
        state.token = await oidcCallback(params);
        store.set("lk-token", state.token);
      } else {
        state.token = store.get("lk-token");
      }
      if (state.token) await loadAll(); else showSignIn("");
    } catch (e) {
      if (e.message !== "signed out") showSignIn(navigator.onLine ? e.message : "");
    }
  }
  // Installable app: register the service worker (it never stores mail).
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("service worker:", e));
  }
  function offlineBanner() {
    let el = document.getElementById("offline");
    if (navigator.onLine) { if (el) el.remove(); return; }
    if (!el) { el = h("div", { id: "offline", class: "offline", role: "status", text: t("offline") }); document.body.prepend(el); }
  }
  window.addEventListener("online", offlineBanner);
  window.addEventListener("offline", offlineBanner);
  document.addEventListener("DOMContentLoaded", () => { offlineBanner(); start(); });
})();
