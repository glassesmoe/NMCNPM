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

  /* ---------- Lưu trữ nhẹ (an toàn nếu trình duyệt chặn) ---------- */
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* bỏ qua */ } }
  };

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
     Dữ liệu mẫu
     ========================================================= */
  const PRIORITY = {
    high: { label: "Cao", pill: "pill-red", cls: "p-high" },
    mid: { label: "Trung bình", pill: "pill-amber", cls: "p-mid" },
    low: { label: "Thấp", pill: "pill-green", cls: "p-low" }
  };
  const STATUS = {
    todo: { label: "To-Do", color: "#a99fc4", pill: "pill-gray" },
    progress: { label: "In Progress", color: "#8b3dff", pill: "pill-purple" },
    review: { label: "In Review", color: "#f2a20c", pill: "pill-amber" },
    done: { label: "Done", color: "#16b27c", pill: "pill-green" }
  };

  const MEMBER_TASKS = [
    { id: "t1", title: "Thiết kế giao diện trang chủ", project: "Website bán hàng", due: "2026-08-20", priority: "high", status: "todo", people: ["MB", "LA"] },
    { id: "t2", title: "Sửa lỗi đăng nhập", project: "Website bán hàng", due: "2026-08-18", priority: "mid", status: "todo", people: ["MB", "QH"] },
    { id: "t3", title: "Chuẩn bị tài liệu thuyết trình", project: "Dự án Marketing", due: "2026-08-22", priority: "low", status: "todo", people: ["MB", "TV"] },
    { id: "t4", title: "Phát triển API thanh toán", project: "Website bán hàng", due: "2026-08-16", priority: "high", status: "progress", people: ["MB", "TK"] },
    { id: "t5", title: "Làm video giới thiệu sản phẩm", project: "Dự án Marketing", due: "2026-08-17", priority: "mid", status: "progress", people: ["MB", "LD"] },
    { id: "t6", title: "Hệ thống đào tạo trực tuyến", project: "Dự án Marketing", due: "2026-08-16", priority: "high", status: "review", people: ["MB", "MA"] },
    { id: "t7", title: "Tối ưu tốc độ tải trang", project: "Website bán hàng", due: "2026-08-19", priority: "mid", status: "review", people: ["MB", "HM"] },
    { id: "t8", title: "Quản lý nhân sự", project: "Dự án nhân sự", due: "2026-08-10", priority: "low", status: "done", people: ["MB", "MP"] }
  ];
  const TODAY = new Date("2026-08-18T09:00:00"); // mốc "hôm nay" của dữ liệu demo

  const fmt = (iso) => { const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };
  const avatarCls = (s) => "c" + ((s.charCodeAt(0) + s.charCodeAt(s.length - 1)) % 5 + 1);
  const avatars = (list) => `<div class="avatars">${list.map((p) => `<span class="avatar ${avatarCls(p)}">${esc(p)}</span>`).join("")}</div>`;

  /* =========================================================
     Trang Thành viên – Kanban kéo thả
     ========================================================= */
  function initMember() {
    const KEY = "tm.member.tasks.v1";
    let tasks = store.get(KEY, null) || MEMBER_TASKS.map((t) => Object.assign({}, t));
    const save = () => store.set(KEY, tasks);
    const q = { text: "", priority: "all", sort: "default" };

    function visible() {
      let list = tasks.filter((t) =>
        (q.priority === "all" || t.priority === q.priority) &&
        (t.title + " " + t.project).toLowerCase().includes(q.text.toLowerCase())
      );
      if (q.sort === "due") list = list.slice().sort((a, b) => a.due.localeCompare(b.due));
      if (q.sort === "priority") { const o = { high: 0, mid: 1, low: 2 }; list = list.slice().sort((a, b) => o[a.priority] - o[b.priority]); }
      return list;
    }

    function card(t) {
      const p = PRIORITY[t.priority];
      const overdue = t.status !== "done" && new Date(t.due + "T23:59:59") < TODAY;
      return `<article class="task ${p.cls}" draggable="true" data-id="${t.id}">
        <div class="task-top"><h4>${esc(t.title)}</h4><button class="kebab" data-toast="Tuỳ chọn cho “${esc(t.title)}”" aria-label="Tuỳ chọn">${icon("more", "ic-sm")}</button></div>
        <div class="row">${icon("folder", "ic-sm")}<span>${esc(t.project)}</span></div>
        <div class="row ${overdue ? "overdue" : ""}">${icon("calendar", "ic-sm")}<span>Hạn chót: ${fmt(t.due)}${overdue ? " · Quá hạn" : ""}</span></div>
        <div class="task-foot">${avatars(t.people)}<span class="pill ${p.pill}">${p.label}</span></div>
      </article>`;
    }

    function renderBoard() {
      const list = visible();
      $$(".col[data-status]").forEach((col) => {
        const st = col.dataset.status;
        const items = list.filter((t) => t.status === st);
        $(".col-body", col).innerHTML = items.map(card).join("") || `<div class="empty" style="padding:14px;font-size:12px">Kéo công việc vào đây</div>`;
        $(".num", col).textContent = tasks.filter((t) => t.status === st).length;
      });
      paint($(".kanban"));
      bindDrag();
    }

    function renderList() {
      const tb = $("#listBody");
      if (!tb) return;
      tb.innerHTML = visible().map((t) => {
        const p = PRIORITY[t.priority], s = STATUS[t.status];
        return `<tr><td><span class="task-title">${esc(t.title)}</span></td><td>${esc(t.project)}</td>
          <td><span class="pill ${s.pill}">${s.label}</span></td><td><span class="pill ${p.pill}">${p.label}</span></td>
          <td>${fmt(t.due)}</td><td>${avatars(t.people)}</td></tr>`;
      }).join("") || `<tr><td colspan="6" class="empty">Không có công việc phù hợp.</td></tr>`;
    }

    function renderCalendar() {
      const grid = $("#calGrid");
      if (!grid) return;
      const y = 2026, m = 7; // tháng 8/2026
      const first = new Date(y, m, 1);
      const start = (first.getDay() + 6) % 7; // Thứ 2 là đầu tuần
      const days = new Date(y, m + 1, 0).getDate();
      const dows = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
      let html = dows.map((d) => `<div class="dow">${d}</div>`).join("");
      const list = visible();
      for (let i = 0; i < 42; i++) {
        const d = i - start + 1;
        if (d < 1 || d > days) { if (i >= 35 && d > days) break; html += `<div class="day out"></div>`; continue; }
        const iso = `${y}-08-${String(d).padStart(2, "0")}`;
        const evs = list.filter((t) => t.due === iso).map((t) => `<div class="ev ${PRIORITY[t.priority].cls}" title="${esc(t.title)}">${esc(t.title)}</div>`).join("");
        html += `<div class="day ${d === TODAY.getDate() ? "today" : ""}"><span class="n">${d}</span>${evs}</div>`;
      }
      grid.innerHTML = html;
    }

    function renderStats() {
      const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
      set("stTotal", tasks.length);
      set("stDoing", tasks.filter((t) => t.status === "progress" || t.status === "review").length);
      set("stDone", tasks.filter((t) => t.status === "done").length);
      set("stLate", tasks.filter((t) => t.status !== "done" && new Date(t.due + "T23:59:59") < TODAY).length);
    }

    function renderAll() { renderBoard(); renderList(); renderCalendar(); renderStats(); }

    let dragId = null;
    function bindDrag() {
      $$(".task[draggable]").forEach((el) => {
        el.addEventListener("dragstart", (e) => { dragId = el.dataset.id; el.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", dragId); } catch (_) {} });
        el.addEventListener("dragend", () => { el.classList.remove("dragging"); $$(".col").forEach((c) => c.classList.remove("drag-over")); });
      });
    }
    $$(".col[data-status]").forEach((col) => {
      col.addEventListener("dragover", (e) => { e.preventDefault(); col.classList.add("drag-over"); });
      col.addEventListener("dragleave", (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove("drag-over"); });
      col.addEventListener("drop", (e) => {
        e.preventDefault(); col.classList.remove("drag-over");
        const t = tasks.find((x) => x.id === dragId);
        if (!t || t.status === col.dataset.status) return;
        t.status = col.dataset.status; save(); renderAll();
        toast(`Đã chuyển “${t.title}” sang ${STATUS[t.status].label}`, "check-circle");
      });
    });

    // Thêm công việc
    let addTo = "todo";
    $$("[data-add]").forEach((b) => b.addEventListener("click", () => { addTo = b.dataset.add; const s = $("#fStatus"); if (s) s.value = addTo; openModal("taskModal"); }));
    const form = $("#taskForm");
    if (form) form.addEventListener("submit", (e) => {
      e.preventDefault();
      const title = $("#fTitle").value.trim();
      if (!title) { $("#fTitle").focus(); return; }
      tasks.push({
        id: "t" + Date.now(), title, project: $("#fProject").value, due: $("#fDue").value || "2026-08-30",
        priority: $("#fPriority").value, status: $("#fStatus").value, people: ["MB"]
      });
      save(); renderAll(); form.reset(); $("#taskModal").classList.remove("open");
      toast("Đã thêm công việc mới", "plus-circle");
    });

    // Tìm kiếm / lọc / sắp xếp
    const s = $("#taskSearch"); if (s) s.addEventListener("input", () => { q.text = s.value; renderAll(); });
    const top = $("#topSearch"); if (top) top.addEventListener("input", () => { q.text = top.value; if (s) s.value = top.value; renderAll(); });
    const f = $("#prioFilter"); if (f) f.addEventListener("change", () => { q.priority = f.value; renderAll(); });
    const so = $("#sortBy"); if (so) so.addEventListener("change", () => { q.sort = so.value; renderAll(); });

    const reset = $("#resetBoard");
    if (reset) reset.addEventListener("click", () => { tasks = MEMBER_TASKS.map((t) => Object.assign({}, t)); save(); renderAll(); toast("Đã khôi phục dữ liệu mẫu", "layers"); });

    renderAll();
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

  /* =========================================================
     Trang Leader – danh sách dự án + tiến độ
     ========================================================= */
  function initLeader() {
    const list = $("#projList");
    if (!list) return;
    const items = $$(".proj", list);
    const search = $("#projSearch"), status = $("#projStatus"), sort = $("#projSort");

    function apply() {
      const text = (search.value || "").toLowerCase();
      const st = status.value;
      let shown = items.filter((el) => el.dataset.name.toLowerCase().includes(text) && (st === "all" || el.dataset.status === st));
      if (sort.value === "progress") shown.sort((a, b) => b.dataset.progress - a.dataset.progress);
      else if (sort.value === "name") shown.sort((a, b) => a.dataset.name.localeCompare(b.dataset.name, "vi"));
      else shown.sort((a, b) => items.indexOf(a) - items.indexOf(b));
      items.forEach((el) => (el.style.display = "none"));
      shown.forEach((el) => { el.style.display = ""; list.appendChild(el); });
      $("#projEmpty").style.display = shown.length ? "none" : "block";
    }
    [search, status, sort].forEach((el) => el.addEventListener(el.tagName === "INPUT" ? "input" : "change", apply));

    function select(el) {
      items.forEach((x) => x.classList.remove("selected"));
      el.classList.add("selected");
      const d = el.dataset;
      $("#pgName").textContent = d.name;
      $("#pgDonut").style.setProperty("--p", d.progress);
      $("#pgPct").textContent = d.progress + "%";
      $("#pgDates").textContent = d.dates;
      $("#pgMembers").textContent = d.members + " thành viên";
      $("#pgStatus").textContent = d.statusLabel;
      const phases = JSON.parse(d.phases);
      $$("#pgPhases li").forEach((li, i) => {
        const v = phases[i];
        li.className = v >= 100 ? "done" : v > 0 ? "doing" : "";
        $(".progress > span", li).style.width = v + "%";
        $(".pct em", li).textContent = v + "%";
      });
    }
    items.forEach((el) => el.addEventListener("click", () => select(el)));
    apply();
  }

  /* =========================================================
     Trang Admin – phân trang bảng dự án
     ========================================================= */
  function initAdmin() {
    const pages = [
      [["Website bán hàng", "Nguyễn Văn A", "pill-purple", "Đang thực hiện", ""], ["Ứng dụng quản lý công việc", "Trần Thị B", "pill-green", "Hoàn thành", "t2"], ["Hệ thống đào tạo trực tuyến", "Lê Phúc C", "pill-purple", "Đang thực hiện", "t3"], ["Quản lý nhân sự", "Phan Ngọc D", "pill-amber", "Tạm dừng", "t4"]],
      [["Dự án Marketing", "Phạm Hoàng E", "pill-purple", "Đang thực hiện", "t2"], ["Cổng thông tin sinh viên", "Đỗ Minh F", "pill-gray", "Chờ duyệt", "t3"], ["Ứng dụng đặt lịch khám", "Vũ Thu G", "pill-green", "Hoàn thành", ""], ["Hệ thống kho hàng", "Ngô Gia H", "pill-purple", "Đang thực hiện", "t4"]],
      [["Website du lịch", "Bùi Lan I", "pill-amber", "Tạm dừng", "t3"], ["App ghi chú nhóm", "Hồ Quang K", "pill-green", "Hoàn thành", ""], ["Trang tuyển dụng", "Mai Anh L", "pill-purple", "Đang thực hiện", "t2"], ["Bảng điều khiển IoT", "Trịnh Huy M", "pill-gray", "Chờ duyệt", "t4"]]
    ];
    const body = $("#recentProjects");
    if (!body) return;
    function render(i) {
      body.innerHTML = pages[i].map((r) => `<tr><td><div class="proj-cell"><span class="thumb ${r[4]}">${icon("folder", "ic-sm")}</span>${esc(r[0])}</div></td><td>${esc(r[1])}</td><td><span class="pill ${r[2]}">${r[3]}</span></td></tr>`).join("");
      paint(body);
      $$("#adminPager span").forEach((s, k) => s.classList.toggle("on", k === i));
    }
    $$("#adminPager span").forEach((s, k) => s.addEventListener("click", () => render(k)));
    render(0);
  }

  /* =========================================================
     Trang Người xem – bảng chỉ đọc
     ========================================================= */
  function initViewer() {
    $$(".task.readonly").forEach((el) => el.addEventListener("click", () => toast("Bạn đang ở chế độ chỉ xem – không thể chỉnh sửa.", "lock")));
  }

  /* =========================================================
     Trang Khách – tìm dự án công khai
     ========================================================= */
  function initGuest() {
    const s = $("#pubSearch");
    if (!s) return;
    s.addEventListener("input", () => {
      const v = s.value.toLowerCase();
      let n = 0;
      $$(".pub").forEach((c) => { const ok = c.textContent.toLowerCase().includes(v); c.style.display = ok ? "" : "none"; n += ok; });
      $("#pubEmpty").style.display = n ? "none" : "block";
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initShell();
    initTabs();
    const page = document.body.dataset.page;
    if (page === "member") initMember();
    if (page === "leader") initLeader();
    if (page === "admin") initAdmin();
    if (page === "viewer") initViewer();
    if (page === "guest") initGuest();
    paint();
  });
})();
