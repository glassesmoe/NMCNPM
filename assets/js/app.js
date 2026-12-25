/* =========================================================
   TaskManager – hành vi dùng chung + từng trang
   (trang được xác định bằng thuộc tính data-page trên <body>)
   ========================================================= */
(function () {
  "use strict";

  /* Ô chọn ngày: trình duyệt hiển thị theo ngôn ngữ máy (vd. 12/28/2026);
     phủ một lớp chữ dd/mm/yyyy để mọi nơi trong website cùng một định dạng. */
  function initDates() {
    const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
    document.querySelectorAll('input[type="date"]').forEach((inp) => {
      if (inp.dataset.dateFmt) return;
      inp.dataset.dateFmt = "1";
      const wrap = document.createElement("span"); wrap.className = "date-wrap";
      inp.parentNode.insertBefore(wrap, inp); wrap.appendChild(inp);
      const txt = document.createElement("span"); txt.className = "date-text"; wrap.appendChild(txt);
      const sync = () => {
        const v = desc.get.call(inp);
        if (v && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const [y, m, d] = v.split("-"); txt.textContent = d + "/" + m + "/" + y; txt.classList.remove("empty"); }
        else { txt.textContent = "dd/mm/yyyy"; txt.classList.add("empty"); }
      };
      Object.defineProperty(inp, "value", { configurable: true, get() { return desc.get.call(this); }, set(v) { desc.set.call(this, v); sync(); } });
      ["input", "change", "blur"].forEach((ev) => inp.addEventListener(ev, sync));
      inp.addEventListener("click", () => { try { inp.showPicker && inp.showPicker(); } catch (_) {} });
      if (inp.form) inp.form.addEventListener("reset", () => setTimeout(sync, 0));
      sync();
    });
  }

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

    // Thông báo nhanh (data-toast) và mở / đóng hộp thoại (data-open, data-close)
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

  /* Trang thông tin mở từ menu dùng chung lịch sử với trang ứng dụng (router.js). Nếu đã tải lại (F5) ở đó
     thì trình duyệt chỉ đổi địa chỉ khi bấm Back / Forward → tải đúng trang của địa chỉ mới. */
  const loaded = location.pathname + location.search;
  window.addEventListener("popstate", () => {
    if (!window.TMRouter && location.pathname + location.search !== loaded) location.reload();
  });

  document.addEventListener("DOMContentLoaded", () => {
    initShell();
    initTabs();
    paint();
    initDates();
  });
})();
