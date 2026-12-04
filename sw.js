// LankaOne service worker: lets the app install and start without a network.
//
// It keeps only the app's own files. It never stores anything from /v1/
// (mail, account data) or the sign-in configuration: those always come fresh
// from the server, so nothing private is left in the phone's cache.
"use strict";
const CACHE = "lankaone-demo-v1"; // change on every release
const SHELL = ["./", "app.css", "demo.css", "app.js", "mock.js", "i18n.js", "pdfview.js", "icon.svg", "manifest.json",
  "vendor/pdfjs/pdf.min.js", "vendor/pdfjs/pdf.worker.min.js", "icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (url.pathname.includes("/v1/") || url.pathname.endsWith("/app/config.json")) return; // never cached
  // Network first, so updates arrive at once; the saved copy is only for offline.
  e.respondWith(fetch(e.request).then((res) => {
    if (res.ok && res.type === "basic") {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request.mode === "navigate" ? "./" : e.request, copy));
    }
    return res;
  }).catch(() => caches.match(e.request.mode === "navigate" ? "./" : e.request)));
});
