/* =========================================================
   Khung giao diện dùng chung cho các trang sau đăng nhập:
   kiểm tra đăng nhập, dựng sidebar + topbar, danh sách dự án, lời mời.
   ========================================================= */
import { currentUser, isConfigured, isAdmin, displayName, initials, logout } from "./auth.js";
import { ensureUserDoc, getMyUserDoc, watchMyProjects, watchMyInvites, watchNotifications, watchAnnouncements, markRead, markAllRead, clearNotifications, ROLES, tsMillis,
  isBannedNow, acceptTerms, submitReport, watchMyWarnings, markWarningsSeen, appealWarning } from "./data.js";
import { RULES, RULE, ruleLabel, TERMS_VERSION, checkText, describeHits } from "./moderation.js";
import { initRouter } from "./router.js";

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
      <a href="dashboard.html" class="logo"><span class="logo-mark">${icon("logo")}</span><span class="logo-name">TaskManager</span></a>
    </div>
    <nav class="nav">
      <a href="dashboard.html" class="${active === "dashboard" ? "active" : ""}">${icon("home")}<span>Tổng quan</span></a>
      <a href="dashboard.html#invites">${icon("mail")}<span>Lời mời</span><span class="count" data-invite-count hidden>0</span></a>
      ${admin ? `<a href="admin.html" class="${active === "admin" ? "active" : ""}">${icon("shield")}<span>Quản trị hệ thống</span></a>` : ""}
      <div class="nav-label nav-label-row"><span>Dự án của tôi</span><a href="dashboard.html?new=1" class="nav-add" title="Tạo dự án">${icon("plus", "ic-sm")}</a></div>
      <div class="nav-projects" data-nav-projects><div class="nav-empty">Đang tải...</div></div>
    </nav>
    <div class="nav-foot">
      <a href="terms.html">${icon("book")}<span>Điều khoản & Tiêu chuẩn</span></a>
      <a href="guide.html">${icon("compass")}<span>Hướng dẫn sử dụng</span></a>
      <a href="help.html">${icon("help")}<span>Trợ giúp</span></a>
      <a href="index.html">${icon("home")}<span>Trang chủ công khai</span></a>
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
        <a href="profile.html#violations">${icon("octagon", "ic-sm")}Vi phạm & báo cáo</a>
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
// Quay lại bằng nút Back sau khi đăng xuất: trình duyệt có thể hiện lại trang từ bộ nhớ đệm (bfcache)
// → kiểm tra lại phiên, nếu đã đăng xuất thì chuyển về trang Đăng nhập.
window.addEventListener("pageshow", async (e) => {
  if (!e.persisted) return;
  const u = await currentUser();
  if (!u) location.replace("login.html");
});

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
    if (isBannedNow(me)) { showBanned(me, user); return new Promise(() => {}); }
    // Chưa đồng ý điều khoản phiên bản hiện tại → bắt buộc đồng ý trước khi dùng tiếp
    if (me && me.termsVersion !== TERMS_VERSION && !(opts.skipTerms)) {
      const ok = await termsGate(!!me.termsVersion);
      if (!ok) { logout(); return new Promise(() => {}); }
      try { await acceptTerms(user.uid, TERMS_VERSION); } catch (e) { console.warn("terms", e); }
    }
  } catch (e) { console.warn("ban check", e); }

  const app = document.querySelector(".app");
  const side = document.getElementById("sidebar");
  const top = document.getElementById("topbar");
  side.innerHTML = renderSidebar(opts.active, admin);
  top.innerHTML = renderTopbar(user, admin, opts.topbarSlot);
  paint(side); paint(top);
  initRouter(); // mở các trang thông tin ngay trong tab hiện tại, giữ nguyên trạng thái trang đang làm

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
        <span class="np-text"><span class="np-name">${esc(p.name)}</span><small class="np-role r-${role}">${role ? ROLES[role].label : ""}</small></span></a>`;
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

  // Cảnh cáo vi phạm / kết quả khiếu nại chưa xem → hiện hộp thông báo
  watchMyWarnings(user.uid, (list) => showWarnings(user, list), (e) => console.warn("warnings", e));
  REPORTER = user;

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

function showBanned(me, user) {
  const until = me.bannedUntil && me.bannedUntil.toDate ? me.bannedUntil.toDate() : null;
  document.body.innerHTML = `<div class="banned-screen"><div class="banned-card">
    <span class="banned-ic">${icon("lock", "ic-lg")}</span>
    <h1>Tài khoản đã bị khoá</h1>
    <p>Tài khoản <b>${esc(me.email)}</b> đã bị quản trị viên khoá ${until ? `<b>đến ${until.toLocaleString("vi-VN")}</b>` : "<b>vĩnh viễn</b>"} vì vi phạm
      <a class="link" href="terms.html" target="_blank" rel="noopener">Điều khoản & Tiêu chuẩn cộng đồng</a>.</p>
    ${me.bannedReason ? `<div class="banned-reason"><small>Lý do</small>${esc(me.bannedReason)}</div>` : ""}
    <div id="banAppeal"></div>
    <button class="btn btn-primary" id="bannedOut">${icon("logout", "ic-sm")}Đăng xuất</button>
  </div></div>`;
  document.documentElement.classList.remove("auth-pending");
  paint(document.body);
  document.getElementById("bannedOut").onclick = () => askLogout();
  // Khiếu nại cảnh cáo gắn với lần khoá gần nhất
  watchMyWarnings(user.uid, (list) => {
    const w = list.find((x) => !x.revoked && (x.banDays || 0) !== 0) || list.find((x) => !x.revoked);
    const box = document.getElementById("banAppeal");
    if (!box) return;
    if (!w) { box.innerHTML = `<p class="muted">Nếu bạn cho rằng đây là nhầm lẫn, hãy liên hệ quản trị viên hệ thống.</p>`; return; }
    box.innerHTML = appealHtml(w);
    paint(box); bindAppeal(box, user, w);
  }, () => {});
}

/* ---------- Khiếu nại ---------- */
const APPEAL_ST = { PENDING: ["Đang chờ xem xét", "pill-amber"], ACCEPTED: ["Đã chấp nhận – cảnh cáo được thu hồi", "pill-green"], REJECTED: ["Bị từ chối – giữ nguyên xử lý", "pill-red"] };
export function appealHtml(w) {
  if (w.appealStatus) {
    const [t, c] = APPEAL_ST[w.appealStatus] || ["", "pill-gray"];
    return `<div class="appeal-box"><div class="appeal-st">Khiếu nại: <span class="pill ${c}">${t}</span></div>
      <p class="small-text"><b>Nội dung khiếu nại:</b> ${esc(w.appeal)}</p>${w.appealReply ? `<p class="small-text"><b>Phản hồi của quản trị viên:</b> ${esc(w.appealReply)}</p>` : ""}</div>`;
  }
  return `<div class="appeal-box"><label class="small-text" for="ap-${w.id}"><b>Khiếu nại quyết định này</b> (một lần cho mỗi cảnh cáo)</label>
    <textarea id="ap-${w.id}" rows="3" maxlength="1000" placeholder="Trình bày lý do bạn cho rằng quyết định chưa đúng..."></textarea>
    <button class="btn btn-sm btn-outline" data-appeal="${w.id}">${icon("send", "ic-sm")}Gửi khiếu nại</button></div>`;
}
export function bindAppeal(root, user, w) {
  const b = root.querySelector(`[data-appeal="${w.id}"]`);
  if (!b) return;
  b.onclick = async () => {
    const t = root.querySelector(`#ap-${w.id}`).value.trim();
    if (t.length < 10) return toast("Vui lòng trình bày lý do khiếu nại (ít nhất 10 ký tự).", "alert");
    b.disabled = true;
    try { await appealWarning(user.uid, w.id, t); toast("Đã gửi khiếu nại. Quản trị viên sẽ xem xét và phản hồi.", "send"); }
    catch (e) { b.disabled = false; toast("Không gửi được khiếu nại.", "alert"); }
  };
}

/* ---------- Đồng ý điều khoản ---------- */
function termsGate(updated) {
  return new Promise((resolve) => {
    const m = document.createElement("div");
    m.className = "modal-backdrop open"; m.id = "termsModal";
    m.innerHTML = `<div class="modal modal-wide terms-modal">
      <h3>${updated ? "Điều khoản sử dụng đã được cập nhật" : "Điều khoản sử dụng & Tiêu chuẩn cộng đồng"}</h3>
      <p class="sub">Để tiếp tục dùng TaskManager, bạn cần đọc và đồng ý với Điều khoản sử dụng (phiên bản ${TERMS_VERSION}). Tóm tắt các hành vi bị cấm:</p>
      <ul class="terms-mini">${RULES.map((r) => `<li><b>${r.code}</b> ${esc(r.title)}</li>`).join("")}</ul>
      <p class="hint">Vi phạm sẽ bị gỡ nội dung, cảnh cáo hoặc khoá tài khoản tuỳ mức độ. <a class="link" href="terms.html" target="_blank" rel="noopener">Đọc toàn văn điều khoản</a></p>
      <label class="check"><input type="checkbox" id="termsChk"> Tôi đã đọc và đồng ý với Điều khoản sử dụng & Tiêu chuẩn cộng đồng</label>
      <div class="modal-actions"><button class="btn btn-ghost" data-no>Đăng xuất</button><button class="btn btn-primary" data-yes disabled>Đồng ý và tiếp tục</button></div></div>`;
    document.body.appendChild(m);
    document.documentElement.classList.remove("auth-pending");
    paint(m);
    const yes = m.querySelector("[data-yes]");
    m.querySelector("#termsChk").onchange = (e) => (yes.disabled = !e.target.checked);
    yes.onclick = () => { m.remove(); resolve(true); };
    m.querySelector("[data-no]").onclick = () => { m.remove(); resolve(false); };
  });
}

/* ---------- Hộp thông báo cảnh cáo ---------- */
let warnShown = new Set();
function showWarnings(user, list) {
  const fresh = list.filter((w) => !w.seen && !warnShown.has(w.id + (w.appealStatus || "")));
  if (!fresh.length) return;
  fresh.forEach((w) => warnShown.add(w.id + (w.appealStatus || "")));
  let m = document.getElementById("warnModal");
  if (!m) { m = document.createElement("div"); m.className = "modal-backdrop"; m.id = "warnModal"; document.body.appendChild(m); }
  const items = fresh.map((w) => {
    if (w.appealStatus === "ACCEPTED" || w.appealStatus === "REJECTED") {
      const ok = w.appealStatus === "ACCEPTED";
      return `<div class="warn-item ${ok ? "ok" : ""}"><b>${ok ? "Khiếu nại được chấp nhận" : "Khiếu nại bị từ chối"}</b> – cảnh cáo ${esc(ruleLabel(w.rule))}
        ${ok ? "đã được thu hồi." : "được giữ nguyên."}${w.appealReply ? `<p>${esc(w.appealReply)}</p>` : ""}</div>`;
    }
    return `<div class="warn-item"><b>${esc(ruleLabel(w.rule))}</b> · ${esc(w.actionText || "Cảnh cáo")}
      ${w.excerpt ? `<blockquote>${esc(w.excerpt)}</blockquote>` : ""}${w.reason ? `<p>${esc(w.reason)}</p>` : ""}<small class="muted">${esc(w.projectName || "")} ${timeAgo(w.createdAt)}</small></div>`;
  }).join("");
  m.innerHTML = `<div class="modal"><h3 class="warn-title">${icon("octagon")}Thông báo từ quản trị viên</h3>
    <p class="sub">Nội dung hoặc tài khoản của bạn đã được xem xét theo <a class="link" href="terms.html" target="_blank" rel="noopener">Tiêu chuẩn cộng đồng</a>.</p>
    ${items}<p class="hint">Vi phạm nhiều lần sẽ dẫn đến khoá tài khoản. Nếu cho rằng quyết định chưa đúng, bạn có thể khiếu nại trong <b>Hồ sơ → Vi phạm & báo cáo</b>.</p>
    <div class="modal-actions"><a class="btn btn-ghost" href="profile.html#violations">Xem chi tiết / khiếu nại</a><button class="btn btn-primary" data-yes>Tôi đã hiểu</button></div></div>`;
  paint(m);
  m.classList.add("open");
  m.querySelector("[data-yes]").onclick = () => { m.classList.remove("open"); markWarningsSeen(user.uid, fresh).catch(() => {}); };
}

/* ---------- Báo cáo vi phạm (dùng chung) ----------
   target: { type: comment|project|user, projectId, projectName, taskId, taskTitle, commentId, targetUid, targetName, excerpt, files } */
let REPORTER = null;
export function setReporter(u) { REPORTER = u; }
export function openReport(target) {
  if (!REPORTER) { location.href = "login.html?next=" + encodeURIComponent(location.pathname.split("/").pop() + location.search); return; }
  let m = document.getElementById("reportModal");
  if (!m) { m = document.createElement("div"); m.className = "modal-backdrop"; m.id = "reportModal"; document.body.appendChild(m); }
  const what = { comment: "bình luận", project: "dự án", user: "tài khoản" }[target.type];
  m.innerHTML = `<form class="modal modal-wide"><h3>Báo cáo vi phạm</h3>
    <p class="sub">Báo cáo ${what} <b>${esc(target.type === "project" ? target.projectName : target.targetName)}</b> cho quản trị viên. Người bị báo cáo sẽ không biết ai đã báo cáo.</p>
    ${target.excerpt ? `<blockquote class="rp-quote">${esc(target.excerpt.slice(0, 300))}</blockquote>` : ""}
    <div class="field"><label>Nội dung này vi phạm tiêu chuẩn nào? *</label><div class="rp-rules">
      ${RULES.map((r) => `<label class="rp-rule"><input type="radio" name="rpRule" value="${r.code}"><span><b>${r.code} · ${esc(r.title)}</b><small>${esc(r.desc)}</small></span></label>`).join("")}
    </div></div>
    <div class="field"><label for="rpDetail">Mô tả thêm (không bắt buộc)</label><textarea id="rpDetail" rows="2" maxlength="500" placeholder="VD: người này gửi tin quảng cáo nhiều lần trong dự án..."></textarea></div>
    <p class="hint">Báo cáo sai sự thật nhiều lần cũng là vi phạm (TC9). <a class="link" href="terms.html" target="_blank" rel="noopener">Xem tiêu chuẩn cộng đồng</a></p>
    <div class="modal-actions"><button type="button" class="btn btn-ghost" data-no>Huỷ</button><button type="submit" class="btn btn-danger">${icon("flag", "ic-sm")}Gửi báo cáo</button></div></form>`;
  paint(m);
  m.classList.add("open");
  const close = () => m.classList.remove("open");
  m.querySelector("[data-no]").onclick = close;
  m.onclick = (e) => { if (e.target === m) close(); };
  m.querySelector("form").onsubmit = async (e) => {
    e.preventDefault();
    const r = m.querySelector("[name=rpRule]:checked");
    if (!r) return toast("Hãy chọn tiêu chuẩn bị vi phạm.", "alert");
    const btn = m.querySelector("[type=submit]"); btn.disabled = true;
    try {
      await submitReport(REPORTER, { ...target, rule: r.value, detail: m.querySelector("#rpDetail").value });
      close(); toast("Đã gửi báo cáo. Cảm ơn bạn đã giúp cộng đồng an toàn hơn!", "flag");
    } catch (err) { btn.disabled = false; toast(err && err.code === "permission-denied" ? "Không gửi được báo cáo này." : "Có lỗi khi gửi báo cáo.", "alert"); }
  };
}

/**
 * Kiểm tra nội dung trước khi đăng theo tiêu chuẩn cộng đồng.
 * Trả về { ok, flags }: ok=false → không đăng. flags: các dấu hiệu nghi vấn người dùng vẫn chọn đăng (để gửi báo cáo tự động).
 */
export async function screenText(text, what = "nội dung") {
  const r = checkText(text);
  if (r.block.length) {
    await infoBox("Không thể đăng " + what, `Nội dung ${describeHits(r.block)}. Vui lòng sửa lại theo Tiêu chuẩn cộng đồng.`);
    return { ok: false, flags: [] };
  }
  if (r.flag.length) {
    const go = await confirmBox("Kiểm tra lại nội dung", `Nội dung ${describeHits(r.flag)}. Nếu vẫn đăng, nội dung sẽ được gửi cho quản trị viên xem xét. Bạn có muốn đăng không?`, "Vẫn đăng");
    return { ok: go, flags: go ? r.flag : [] };
  }
  return { ok: true, flags: [] };
}
/** Gửi báo cáo tự động (do bộ lọc gắn cờ) – chính người đăng là người gửi. */
export function autoFlag(user, target, flags) {
  if (!flags || !flags.length) return;
  submitReport(user, { ...target, targetUid: user.uid, targetName: displayName(user), rule: flags[0].code, detail: "Bộ lọc tự động: " + describeHits(flags), auto: true }).catch((e) => console.warn("autoflag", e));
}
async function infoBox(title, message) {
  const p = confirmBox(title, message, "Đã hiểu");
  const m = document.getElementById("confirmModal"), no = m.querySelector("[data-no]");
  no.hidden = true; m.querySelector("[data-yes]").focus();
  await p; no.hidden = false;
}
