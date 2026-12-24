/* =========================================================
   TaskManager – hành vi dùng chung + từng trang
   (trang được xác định bằng thuộc tính data-page trên <body>)
   ========================================================= */
(function () {
  "use strict";

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const icon = (n, cls) => `<span class="ic ${cls || ""}" data-icon="${n}"></span>`;
  const paint = (root) => window.TMIcons && window.TMIcons.paint(root);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- Toast ---------- */
  function toast(msg, ic) {
    let wrap = $(".toast-wrap");
    if (!wrap) { wrap = document.createElement("div"); wrap.className = "toast-wrap"; document.body.appendChild(wrap); }
    const t = document.createElement("div");
    t.className = "toast";
    t.innerHTML = icon(ic || "sparkles") + "<span>" + esc(msg) + "</span>";
    wrap.appendChild(t); paint(t);
    setTimeout(() => { t.style.transition = "opacity .3s"; t.style.opacity = "0"; }, 2400);
    setTimeout(() => t.remove(), 2800);
  }
  window.TMToast = toast;

  /* ---------- Modal ---------- */
  function openModal(id) { const m = document.getElementById(id); if (m) { m.classList.add("open"); const f = $("input, select", m); if (f) setTimeout(() => f.focus(), 60); } }

  /* ---------- Chung ---------- */
  function initShell() {
    const app = $(".app");
    const menuBtn = $("[data-toggle-sidebar]");
    if (app && menuBtn) {
      menuBtn.addEventListener("click", () => {
        if (window.matchMedia("(max-width: 900px)").matches) app.classList.toggle("nav-open");
        else app.classList.toggle("collapsed");
      });
      const scrim = $(".scrim");
      if (scrim) scrim.addEventListener("click", () => app.classList.remove("nav-open"));
    }

    // Menu người dùng
    $$("[data-dropdown]").forEach((btn) => {
      const dd = document.getElementById(btn.dataset.dropdown);
      btn.addEventListener("click", (e) => { e.stopPropagation(); dd.classList.toggle("open"); });
    });
    document.addEventListener("click", () => $$(".dropdown.open").forEach((d) => d.classList.remove("open")));

    // Điều hướng nội bộ (demo): đổi mục đang chọn
    $$(".nav a[href='#'], .guest-nav a[href='#']").forEach((a) => {
      a.addEventListener("click", (e) => {
        e.preventDefault();
        const box = a.closest(".nav, .guest-nav");
        $$("a", box).forEach((x) => x.classList.remove("active"));
        a.classList.add("active");
        const label = a.textContent.trim();
        if (label) toast("Mở mục: " + label, "compass");
        app && app.classList.remove("nav-open");
      });
    });

    // Nút demo
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-toast]");
      if (t) { e.preventDefault(); toast(t.dataset.toast, t.dataset.toastIcon); }
      const o = e.target.closest("[data-open]");
      if (o) { e.preventDefault(); openModal(o.dataset.open); }
      if (e.target.closest("[data-close]") || e.target.classList.contains("modal-backdrop")) {
        const m = e.target.closest(".modal-backdrop"); if (m) m.classList.remove("open");
      }
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") $$(".modal-backdrop.open").forEach((x) => x.classList.remove("open")); });
  }

  /* =========================================================
     Tabs (Kanban / Danh sách / Lịch)
     ========================================================= */
  function initTabs() {
    $$(".tabs").forEach((tabs) => {
      $$(".tab", tabs).forEach((tab) => tab.addEventListener("click", () => {
        $$(".tab", tabs).forEach((t) => t.classList.remove("active"));
        tab.classList.add("active");
        $$(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === tab.dataset.tab));
      }));
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initShell();
    initTabs();
    paint();
  });
})();
