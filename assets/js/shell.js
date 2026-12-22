/* =========================================================
   Khung giao diện dùng chung cho các trang sau đăng nhập:
   kiểm tra đăng nhập, dựng sidebar + topbar, danh sách dự án, lời mời.
   ========================================================= */
import { currentUser, isConfigured, isAdmin, displayName, initials, logout } from "./auth.js";
import { ensureUserDoc, getMyUserDoc, watchMyProjects, watchMyInvites, watchNotifications, watchAnnouncements, markRead, markAllRead, clearNotifications, ROLES, tsMillis } from "./data.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const icon = (n, cls) => `<span class="ic ${cls || ""}" data-icon="${n}"></span>`;
export const paint = (root) => window.TMIcons && window.TMIcons.paint(root);
export const toast = (m, i) => window.TMToast && window.TMToast(m, i);

const AV = ["c1", "c2", "c3", "c4", "c5"];
export function avatarCls(key) { let h = 0; for (const c of String(key)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return AV[h % AV.length]; }
export function avatar(u, extra) {
  const name = (u && (u.name || u.email)) || "?";
  return `<span class="avatar ${avatarCls((u && u.uid) || name)} ${extra || ""}" title="${esc(name)}">${esc(initials(name))}</span>`;
}
export const rolePill = (role) => role && ROLES[role] ? `<span class="pill ${ROLES[role].pill}">${ROLES[role].label}</span>` : "";

const COVERS = ["", "t2", "t3", "t4"];
const COVER_ICONS = ["folder", "kanban", "layers", "target", "rocket", "briefcase"];
export function coverFor(id) { let h = 0; for (const c of String(id)) h = (h * 17 + c.charCodeAt(0)) >>> 0; return { cls: COVERS[h % COVERS.length], icon: COVER_ICONS[h % COVER_ICONS.length] }; }

/* Thời gian tương đối */
export function timeAgo(ts) {
  const ms = tsMillis(ts);
  if (!ms) return "vừa xong";
  const s = Math.max(0, (Date.now() - ms) / 1000);
  if (s < 60) return "vừa xong";
  if (s < 3600) return Math.floor(s / 60) + " phút trước";
  if (s < 86400) return Math.floor(s / 3600) + " giờ trước";
  if (s < 86400 * 7) return Math.floor(s / 86400) + " ngày trước";
  return new Date(ms).toLocaleDateString("vi-VN");
}
const NOTIF = {
  assign: { icon: "user-plus", cls: "ic-blue" },
  review: { icon: "shield-check", cls: "ic-amber" },
  approve: { icon: "check-circle", cls: "ic-green" },
  return: { icon: "undo", cls: "ic-red" },
  comment: { icon: "message", cls: "ic-purple" },
  join: { icon: "users", cls: "ic-green" },
  role: { icon: "shield", cls: "ic-purple" },
  removed: { icon: "user-x", cls: "ic-red" },
  leave: { icon: "logout", cls: "ic-amber" },
  info: { icon: "bell", cls: "ic-purple" }
};

/* Hộp thoại xác nhận dùng chung */
export function confirmBox(title, message, okText = "Xác nhận", danger = false) {
  return new Promise((resolve) => {
    let m = document.getElementById("confirmModal");
    if (!m) {
      m = document.createElement("div");
      m.className = "modal-backdrop"; m.id = "confirmModal";
      m.innerHTML = `<div class="modal"><h3></h3><p class="sub"></p><div class="modal-actions"><button class="btn btn-ghost" data-no>Huỷ</button><button class="btn" data-yes></button></div></div>`;
      document.body.appendChild(m);
    }
    m.querySelector("h3").textContent = title;
    m.querySelector(".sub").textContent = message;
    const yes = m.querySelector("[data-yes]"), no = m.querySelector("[data-no]");
    yes.textContent = okText; yes.className = "btn " + (danger ? "btn-danger" : "btn-primary");
    const done = (v) => { m.classList.remove("open"); yes.onclick = no.onclick = m.onclick = null; resolve(v); };
    yes.onclick = () => done(true); no.onclick = () => done(false);
    m.onclick = (e) => { if (e.target === m) done(false); };
    const onKey = (e) => { if (e.key === "Escape") { document.removeEventListener("keydown", onKey); if (m.classList.contains("open")) done(false); } };
    document.addEventListener("keydown", onKey);
    m.classList.add("open");
    no.focus();
  });
}

/* Xác nhận trước khi đăng xuất */
export async function askLogout() {
  document.querySelectorAll(".dropdown.open, .user-menu.open").forEach((d) => d.classList.remove("open"));
  if (await confirmBox("Đăng xuất?", "Bạn có chắc chắn muốn đăng xuất khỏi TaskManager không?", "Đăng xuất", true)) logout();
}

/* ---------- Dựng khung ---------- */
function renderSidebar(active, admin) {
  return `
    <div class="sidebar-brand">
      <a href="dashboard.html" class="logo"><span class="logo-mark">${icon("logo")}</span><span class="logo-name">TaskManager</span><span class="mvp">MVP</span></a>
    </div>
    <nav class="nav">
      <a href="dashboard.html" class="${active === "dashboard" ? "active" : ""}">${icon("home")}<span>Tổng quan</span></a>
      <a href="dashboard.html#invites">${icon("mail")}<span>Lời mời</span><span class="count" data-invite-count hidden>0</span></a>
      ${admin ? `<a href="admin.html" class="${active === "admin" ? "active" : ""}">${icon("shield")}<span>Quản trị hệ thống</span></a>` : ""}
      <div class="nav-label nav-label-row"><span>Dự án của tôi</span><a href="dashboard.html?new=1" class="nav-add" title="Tạo dự án">${icon("plus", "ic-sm")}</a></div>
      <div class="nav-projects" data-nav-projects><div class="nav-empty">Đang tải...</div></div>
    </nav>
    <div class="nav-foot">
      <a href="index.html">${icon("help")}<span>Trang giới thiệu</span></a>
      <a href="login.html" data-logout>${icon("logout")}<span>Đăng xuất</span></a>
    </div>`;
}

function renderTopbar(user, admin, slot) {
  const name = displayName(user);
  return `
    <button class="icon-btn" data-toggle-sidebar aria-label="Thu gọn menu">${icon("menu")}</button>
    <div class="topbar-slot">${slot || ""}</div>
    <div class="spacer"></div>
    <div class="notif-wrap">
      <button class="icon-btn" data-notif-btn aria-label="Thông báo">${icon("bell")}<span class="notif-count" data-notif-count hidden>0</span></button>
      <div class="dropdown notif-panel" data-notif-panel>
        <div class="np-head"><b>Thông báo</b><div><button class="link" data-read-all>Đánh dấu đã đọc</button></div></div>
        <div class="np-list" data-notif-list><div class="np-empty">Đang tải...</div></div>
        <div class="np-foot"><button class="link muted" data-clear-read>Xoá thông báo đã đọc</button></div>
      </div>
    </div>
    <div class="user-menu">
      <button class="user-chip" data-dd>
        <span class="avatar lg ${avatarCls(user.uid)}">${esc(initials(name))}</span>
        <span class="who"><b>${esc(name)}</b><small>${admin ? "Quản trị viên" : "Người dùng"}</small></span>
        ${icon("chevron-down", "ic-sm muted")}
      </button>
      <div class="dropdown" data-dd-menu>
        <div class="dd-email">${esc(user.email)}</div>
        <hr>
        <a href="dashboard.html">${icon("home", "ic-sm")}Tổng quan</a>
        <a href="profile.html">${icon("user", "ic-sm")}Hồ sơ cá nhân</a>
        ${admin ? `<a href="admin.html">${icon("shield", "ic-sm")}Quản trị hệ thống</a>` : ""}
        <hr>
        <a href="login.html" data-logout>${icon("logout", "ic-sm")}Đăng xuất</a>
      </div>
    </div>`;
}

/**
 * Khởi tạo trang. Trả về { user, admin } khi đã đăng nhập.
 * opts.active: "dashboard" | "admin" | "project:<id>"
 * opts.requireAdmin: true → chỉ admin
 * opts.onProjects(list), opts.onInvites(list): nhận dữ liệu realtime
 */
export async function initShell(opts = {}) {
  const here = location.pathname.split("/").pop() + location.search;
  const next = encodeURIComponent(here || "dashboard.html");
  if (!isConfigured) { location.replace("login.html?next=" + next); return new Promise(() => {}); }
  const user = await currentUser();
  if (!user) { location.replace("login.html?next=" + next); return new Promise(() => {}); }
  const admin = isAdmin(user);
  if (opts.requireAdmin && !admin) { location.replace("dashboard.html"); return new Promise(() => {}); }

  try { await ensureUserDoc(user); } catch (e) { console.warn("users doc", e); }

  // Tài khoản bị khoá → chặn toàn bộ ứng dụng
  try {
    const me = await getMyUserDoc(user.uid);
    if (me && me.banned) { showBanned(me); return new Promise(() => {}); }
  } catch (e) { console.warn("ban check", e); }

  const app = document.querySelector(".app");
  const side = document.getElementById("sidebar");
  const top = document.getElementById("topbar");
  side.innerHTML = renderSidebar(opts.active, admin);
  top.innerHTML = renderTopbar(user, admin, opts.topbarSlot);
  paint(side); paint(top);

  // Thu gọn / mở sidebar
  top.querySelector("[data-toggle-sidebar]").addEventListener("click", () => {
    if (window.matchMedia("(max-width: 900px)").matches) app.classList.toggle("nav-open");
    else app.classList.toggle("collapsed");
  });
  const scrim = document.querySelector(".scrim");
  if (scrim) scrim.addEventListener("click", () => app.classList.remove("nav-open"));

  // Menu người dùng
  const dd = top.querySelector("[data-dd-menu]");
  top.querySelector("[data-dd]").addEventListener("click", (e) => { e.stopPropagation(); dd.classList.toggle("open"); });
  document.addEventListener("click", () => dd.classList.remove("open"));
  document.querySelectorAll("[data-logout]").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); askLogout(); }));

  // Danh sách dự án trong sidebar (realtime)
  const navBox = side.querySelector("[data-nav-projects]");
  watchMyProjects(user.uid, (list) => {
    navBox.innerHTML = list.length ? list.map((p) => {
      const role = p.members[user.uid];
      const cv = coverFor(p.id);
      const act = opts.active === "project:" + p.id ? "active" : "";
      return `<a href="project.html?id=${encodeURIComponent(p.id)}" class="nav-proj ${act}" title="${esc(p.name)}">
        <span class="np-dot thumb ${cv.cls}">${esc((p.name || "?").trim()[0] || "?").toUpperCase()}</span>
        <span class="np-name">${esc(p.name)}</span><span class="np-role r-${role}">${role ? ROLES[role].label : ""}</span></a>`;
    }).join("") : `<div class="nav-empty">Chưa có dự án nào.</div>`;
    if (opts.onProjects) opts.onProjects(list);
  }, (err) => { navBox.innerHTML = `<div class="nav-empty">Không tải được dự án.</div>`; console.error(err); if (opts.onError) opts.onError(err); });

  // Thông báo + lời mời (realtime)
  const panel = top.querySelector("[data-notif-panel]");
  top.querySelector("[data-notif-btn]").addEventListener("click", (e) => { e.stopPropagation(); dd.classList.remove("open"); panel.classList.toggle("open"); });
  panel.addEventListener("click", (e) => e.stopPropagation());
  document.addEventListener("click", () => panel.classList.remove("open"));
  let invites = [], notes = [];
  const renderNotif = () => {
    const unread = notes.filter((n) => !n.read).length + invites.length;
    const badge = top.querySelector("[data-notif-count]");
    badge.textContent = unread > 9 ? "9+" : unread; badge.hidden = !unread;
    const list = top.querySelector("[data-notif-list]");
    const inv = invites.map((i) => `<a class="np-item unread" href="dashboard.html#invites">
        <span class="np-ic ic-invite">${icon("mail", "ic-sm")}</span>
        <span class="np-body"><span><b>${esc(i.invitedByName || "Trưởng nhóm")}</b> mời bạn tham gia <b>${esc(i.projectName)}</b></span><small>${timeAgo(i.createdAt)} · Lời mời</small></span></a>`);
    const ns = notes.slice(0, 30).map((n) => {
      const t = NOTIF[n.type] || NOTIF.info;
      const href = n.projectId && n.type !== "removed" ? `project.html?id=${encodeURIComponent(n.projectId)}${n.taskId ? "&task=" + encodeURIComponent(n.taskId) : ""}` : "dashboard.html";
      return `<a class="np-item ${n.read ? "" : "unread"}" href="${href}" data-nid="${esc(n.id)}">
        <span class="np-ic ${t.cls}">${icon(t.icon, "ic-sm")}</span>
        <span class="np-body"><span><b>${esc(n.fromName || "")}</b> ${esc(n.text)}</span><small>${timeAgo(n.createdAt)}</small></span></a>`;
    });
    list.innerHTML = inv.concat(ns).join("") || `<div class="np-empty">${icon("bell", "ic-lg")}<span>Chưa có thông báo nào</span></div>`;
    paint(list);
    list.querySelectorAll("[data-nid]").forEach((a) => a.addEventListener("click", () => { const n = notes.find((x) => x.id === a.dataset.nid); if (n && !n.read) markRead(n.id).catch(() => {}); }));
    document.querySelectorAll("[data-invite-count]").forEach((el) => { el.textContent = invites.length; el.hidden = !invites.length; });
  };
  top.querySelector("[data-read-all]").addEventListener("click", () => markAllRead(notes).catch((e) => toast("Không cập nhật được thông báo", "alert")));
  top.querySelector("[data-clear-read]").addEventListener("click", () => {
    const read = notes.filter((n) => n.read);
    if (!read.length) return toast("Không có thông báo đã đọc", "info");
    clearNotifications(read).then(() => toast("Đã xoá thông báo đã đọc", "trash")).catch(() => toast("Không xoá được thông báo", "alert"));
  });
  watchMyInvites(user.email, (inv) => { invites = inv; renderNotif(); if (opts.onInvites) opts.onInvites(inv); }, (err) => console.error("invites", err));
  watchNotifications(user.uid, (list) => { notes = list; renderNotif(); }, (err) => console.error("notifications", err));

  // Thông báo hệ thống từ Admin (banner, ẩn được)
  watchAnnouncements((list) => renderAnnouncement(list), (e) => console.warn("announcements", e));

  document.documentElement.classList.remove("auth-pending");
  return { user, admin };
}

function dismissed() { try { return JSON.parse(localStorage.getItem("tm.dismissedAnn") || "[]"); } catch (_) { return []; } }
function renderAnnouncement(list) {
  let bar = document.getElementById("annBar");
  const a = list.find((x) => !dismissed().includes(x.id));
  if (!a) { if (bar) bar.remove(); return; }
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "annBar";
    const main = document.querySelector(".main");
    main.insertBefore(bar, main.firstChild);
  }
  const ic = { info: "info", warn: "alert", danger: "alert" }[a.level] || "info";
  bar.className = "ann-bar ann-" + (a.level || "info");
  bar.innerHTML = `${icon(ic)}<div><b>${esc(a.title)}</b>${a.body ? `<span>${esc(a.body)}</span>` : ""}<small>Thông báo hệ thống · ${timeAgo(a.createdAt)}</small></div><button class="icon-btn sm" aria-label="Ẩn" data-ann-close>${icon("close", "ic-sm")}</button>`;
  paint(bar);
  bar.querySelector("[data-ann-close]").onclick = () => {
    try { localStorage.setItem("tm.dismissedAnn", JSON.stringify(dismissed().concat([a.id]).slice(-50))); } catch (_) {}
    renderAnnouncement(list);
  };
}

function showBanned(me) {
  document.body.innerHTML = `<div class="banned-screen"><div class="banned-card">
    <span class="banned-ic">${icon("lock", "ic-lg")}</span>
    <h1>Tài khoản đã bị khoá</h1>
    <p>Tài khoản <b>${esc(me.email)}</b> đã bị quản trị viên tạm khoá nên không thể sử dụng hệ thống.</p>
    ${me.bannedReason ? `<div class="banned-reason"><small>Lý do</small>${esc(me.bannedReason)}</div>` : ""}
    <p class="muted">Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ quản trị viên hệ thống.</p>
    <button class="btn btn-primary" id="bannedOut">${icon("logout", "ic-sm")}Đăng xuất</button>
  </div></div>`;
  paint(document.body);
  document.getElementById("bannedOut").onclick = () => askLogout();
  document.documentElement.classList.remove("auth-pending");
}
