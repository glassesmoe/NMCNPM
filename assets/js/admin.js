/* =========================================================
   Trang Quản trị (chỉ email trong ADMIN_EMAILS)
   Thống kê · Người dùng (khoá / mở khoá) · Dự án (xoá) · Thông báo hệ thống · Nhật ký hệ thống
   ========================================================= */
import { initShell, esc, icon, paint, toast, coverFor, avatar, confirmBox, timeAgo } from "./shell.js";
import { isAdmin } from "./auth.js";
import {
  watchAllProjects, watchAllUsers, watchTasks, deleteProject, banUser, unbanUser,
  watchAnnouncements, createAnnouncement, deleteAnnouncement, watchSystemLogs, logSystem,
  PROJECT_STATUS, isOverdue, tsMillis, fmtDate, dbError
} from "./data.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
let ME = null;
let projects = [], users = [], logs = [], anns = [];
const tasksBy = {}, unsubs = {};

const userMap = () => Object.fromEntries(users.map((u) => [u.id, { uid: u.id, ...u }]));
const pct = (pid) => { const t = tasksBy[pid] || []; return t.length ? Math.round(t.filter((x) => x.status === "done").length / t.length * 100) : 0; };
const fmtTs = (ts) => ts && ts.toDate ? ts.toDate().toLocaleDateString("vi-VN") : "—";
const weekAgo = () => Date.now() - 7 * 864e5;
const leadersOf = (p, um) => Object.entries(p.members).filter(([, r]) => r === "LEADER").map(([u]) => um[u]?.name || "—");

function syncTasks() {
  const ids = new Set(projects.map((p) => p.id));
  Object.keys(unsubs).forEach((id) => { if (!ids.has(id)) { unsubs[id](); delete unsubs[id]; delete tasksBy[id]; } });
  projects.forEach((p) => { if (!unsubs[p.id]) unsubs[p.id] = watchTasks(p.id, (l) => { tasksBy[p.id] = l; render(); }, console.error); });
}

let raf = 0;
function render() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { renderStats(); renderOverview(); renderUsers(); renderProjects(); }); }

function renderStats() {
  const all = Object.values(tasksBy).flat();
  const done = all.filter((t) => t.status === "done").length;
  const rate = all.length ? Math.round(done / all.length * 100) : 0;
  $("#aUsers").textContent = users.length;
  $("#aUsersSub").innerHTML = `<b>+${users.filter((u) => tsMillis(u.createdAt) > weekAgo()).length}</b> trong 7 ngày qua`;
  $("#aProjects").textContent = projects.length;
  $("#aProjectsSub").innerHTML = `<b>${projects.filter((p) => (p.status || "ACTIVE") === "ACTIVE").length}</b> đang thực hiện · <b>${projects.filter((p) => p.isPublic).length}</b> công khai`;
  $("#aTasks").textContent = all.length;
  $("#aTasksSub").innerHTML = `<b>${all.filter(isOverdue).length}</b> việc quá hạn`;
  $("#aBanned").textContent = users.filter((u) => u.banned).length;
  $("#aLateSub").textContent = "tài khoản vi phạm";
  $("#aRate").textContent = rate + "%";
  $("#aRateBar").style.width = rate + "%";
  $("#aRateSub").textContent = `${done}/${all.length} việc hoàn thành`;
}

/* ---------- Tổng quan ---------- */
function renderOverview() {
  const um = userMap();
  $("#ovProjects").innerHTML = projects.slice(0, 5).map((p) => {
    const cv = coverFor(p.id), st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE, v = pct(p.id);
    return `<a class="member" href="project.html?id=${encodeURIComponent(p.id)}"><span class="thumb ${cv.cls}">${icon(cv.icon, "ic-sm")}</span>
      <div class="m-info"><b>${esc(p.name)}</b><small>Trưởng nhóm: ${esc(leadersOf(p, um).join(", "))} · ${p.memberIds.length} thành viên</small></div>
      <div class="meta-row" style="width:120px"><div class="progress" style="flex:1"><span style="width:${v}%"></span></div><b>${v}%</b></div>
      <span class="pill ${st.pill}">${st.label}</span></a>`;
  }).join("") || `<div class="empty">Chưa có dự án nào.</div>`;
  paint($("#ovProjects"));
  $("#ovLogs").innerHTML = logItems(logs.slice(0, 6)) || `<li class="empty" style="border:none">Chưa có hoạt động quản trị.</li>`;
  paint($("#ovLogs"));
}

/* ---------- Người dùng ---------- */
function renderUsers() {
  const q = $("#uSearch").value.trim().toLowerCase(), st = $("#uStatus").value;
  const list = users.filter((u) => ((u.name || "") + " " + (u.email || "")).toLowerCase().includes(q) &&
    (st === "all" || (st === "banned" ? u.banned : !u.banned)))
    .sort((a, b) => (b.banned ? 1 : 0) - (a.banned ? 1 : 0) || tsMillis(b.createdAt) - tsMillis(a.createdAt));
  $("#uNum").textContent = `(${list.length}/${users.length})`;
  $("#uList").innerHTML = list.map((u) => {
    const n = projects.filter((p) => p.memberIds.includes(u.id)).length;
    const lead = projects.filter((p) => p.members[u.id] === "LEADER").length;
    const admin = isAdmin({ email: u.email });
    const me = u.id === ME.uid;
    const action = admin || me ? `<span class="muted small-text" style="margin:0">—</span>`
      : u.banned ? `<button class="btn btn-sm btn-ghost" data-unban="${u.id}">${icon("check", "ic-sm")}Mở khoá</button>`
      : `<button class="btn btn-sm btn-danger-ghost" data-ban="${u.id}">${icon("lock", "ic-sm")}Khoá</button>`;
    return `<tr class="${u.banned ? "row-banned" : ""}">
      <td><span class="person">${avatar({ uid: u.id, name: u.name })}<span><b>${esc(u.name)}</b><br><small class="muted">${esc(u.email)}</small></span></span></td>
      <td>${admin ? '<span class="pill pill-red">ADMIN</span>' : '<span class="pill pill-gray">USER</span>'}</td>
      <td>${n}${lead ? ` <small class="muted">(lead ${lead})</small>` : ""}</td>
      <td>${fmtTs(u.createdAt)}</td><td>${u.lastLoginAt ? timeAgo(u.lastLoginAt) : "—"}</td>
      <td>${u.banned ? `<span class="pill pill-red" title="${esc(u.bannedReason || "")}">Bị khoá</span>${u.bannedReason ? `<br><small class="muted">${esc(u.bannedReason)}</small>` : ""}` : '<span class="pill pill-green">Hoạt động</span>'}</td>
      <td style="text-align:right">${action}</td></tr>`;
  }).join("") || `<tr><td colspan="7" class="empty">Không có người dùng phù hợp.</td></tr>`;
  paint($("#uList"));
  $$("[data-ban]").forEach((b) => b.onclick = () => openBan(users.find((u) => u.id === b.dataset.ban)));
  $$("[data-unban]").forEach((b) => b.onclick = async () => {
    const u = users.find((x) => x.id === b.dataset.unban);
    if (!(await confirmBox("Mở khoá tài khoản?", `${u.name} (${u.email}) sẽ dùng lại được hệ thống.`, "Mở khoá"))) return;
    try { await unbanUser(u.id); toast(`Đã mở khoá ${u.email}`, "check-circle"); logSystem(ME, "unban", `đã mở khoá tài khoản ${u.email}`); }
    catch (e) { toast(dbError(e), "alert"); }
  });
}

let banTarget = null;
function openBan(u) {
  banTarget = u;
  $("#banSub").textContent = `${u.name} – ${u.email}`;
  $("#banPreset").value = ""; $("#banReason").value = "";
  $("#banModal").classList.add("open");
}
$("#banPreset").addEventListener("change", () => { if ($("#banPreset").value) $("#banReason").value = $("#banPreset").value; });
$("#banForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const reason = $("#banReason").value.trim();
  if (!reason) return toast("Vui lòng nhập lý do khoá.", "alert");
  try {
    await banUser(banTarget.id, ME, reason);
    $("#banModal").classList.remove("open");
    toast(`Đã khoá ${banTarget.email}`, "lock");
    logSystem(ME, "ban", `đã khoá tài khoản ${banTarget.email} – lý do: ${reason}`);
  } catch (err) { toast(dbError(err), "alert"); }
});

/* ---------- Dự án ---------- */
function renderProjects() {
  const um = userMap();
  const q = $("#pSearch").value.trim().toLowerCase();
  const list = projects.filter((p) => (p.name || "").toLowerCase().includes(q));
  $("#pNum").textContent = `(${list.length})`;
  $("#pList").innerHTML = list.map((p) => {
    const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE, cv = coverFor(p.id), v = pct(p.id);
    return `<tr><td><a class="proj-cell" href="project.html?id=${encodeURIComponent(p.id)}"><span class="thumb ${cv.cls}">${icon(cv.icon, "ic-sm")}</span><span>${esc(p.name)}${p.isPublic ? ' <span class="pill pill-green no-dot">Công khai</span>' : ""}</span></a></td>
      <td>${esc(leadersOf(p, um).join(", "))}</td><td>${p.memberIds.length}</td>
      <td><div class="meta-row" style="min-width:110px"><div class="progress" style="flex:1"><span style="width:${v}%"></span></div><b>${v}%</b></div></td>
      <td>${fmtDate(p.endDate)}</td><td><span class="pill ${st.pill}">${st.label}</span></td>
      <td style="text-align:right"><button class="btn btn-sm btn-danger-ghost" data-delp="${p.id}">${icon("trash", "ic-sm")}Xoá</button></td></tr>`;
  }).join("") || `<tr><td colspan="7" class="empty">Không có dự án.</td></tr>`;
  paint($("#pList"));
  $$("[data-delp]").forEach((b) => b.onclick = async () => {
    const p = projects.find((x) => x.id === b.dataset.delp);
    if (!(await confirmBox("Xoá dự án vi phạm?", `“${p.name}” cùng toàn bộ công việc, bình luận sẽ bị xoá vĩnh viễn.`, "Xoá dự án", true))) return;
    try { await deleteProject(p.id); toast("Đã xoá dự án", "trash"); logSystem(ME, "delete-project", `đã xoá dự án “${p.name}” (trưởng nhóm: ${leadersOf(p, um).join(", ")})`); }
    catch (e) { toast(dbError(e), "alert"); }
  });
}

/* ---------- Thông báo hệ thống ---------- */
const LEVEL = { info: ["Thông tin", "pill-blue"], warn: ["Cảnh báo", "pill-amber"], danger: ["Khẩn cấp", "pill-red"] };
function renderAnns() {
  $("#annList").innerHTML = anns.map((a) => `<div class="ann-item"><div><b>${esc(a.title)}</b> <span class="pill ${LEVEL[a.level]?.[1] || "pill-blue"}">${LEVEL[a.level]?.[0] || "Thông tin"}</span>
    ${a.body ? `<p>${esc(a.body)}</p>` : ""}<small class="muted">${esc(a.createdBy || "")} · ${timeAgo(a.createdAt)}</small></div>
    <button class="icon-btn sm" data-del-ann="${a.id}" title="Gỡ thông báo">${icon("trash", "ic-sm")}</button></div>`).join("")
    || `<div class="empty">Chưa có thông báo hệ thống nào.</div>`;
  paint($("#annList"));
  $$("[data-del-ann]").forEach((b) => b.onclick = async () => {
    const a = anns.find((x) => x.id === b.dataset.delAnn);
    if (!(await confirmBox("Gỡ thông báo?", `“${a.title}” sẽ không hiện với người dùng nữa.`, "Gỡ", true))) return;
    try { await deleteAnnouncement(a.id); toast("Đã gỡ thông báo", "trash"); logSystem(ME, "announcement", `đã gỡ thông báo “${a.title}”`); } catch (e) { toast(dbError(e), "alert"); }
  });
}
$("#annForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const title = $("#annTitle").value.trim();
  if (!title) return $("#annTitle").focus();
  try {
    await createAnnouncement(ME, { title, body: $("#annBody").value, level: $("#annLevel").value });
    e.target.reset(); toast("Đã gửi thông báo tới toàn bộ người dùng", "send");
    logSystem(ME, "announcement", `đã gửi thông báo hệ thống “${title}”`);
  } catch (err) { toast(dbError(err), "alert"); }
});

/* ---------- Nhật ký hệ thống ---------- */
const LOG_ICON = { ban: "lock", unban: "check-circle", "delete-project": "trash", announcement: "bell", export: "file" };
function logItems(list) {
  return list.map((l) => `<li><span class="act-ic">${icon(LOG_ICON[l.action] || "activity", "ic-sm")}</span><div class="txt"><b>${esc(l.actorEmail)}</b> ${esc(l.text)}</div><time>${timeAgo(l.createdAt)}</time></li>`).join("");
}
function renderLogs() {
  $("#logNum").textContent = logs.length ? `${logs.length} bản ghi` : "";
  $("#logList").innerHTML = logItems(logs.slice(0, 200)) || `<li class="empty" style="border:none">Chưa có bản ghi nào.</li>`;
  paint($("#logList"));
  renderOverview();
}

/* ---------- Xuất CSV ---------- */
function exportCsv() {
  const um = userMap();
  const rows = [["Dự án", "Trạng thái", "Công khai", "Trưởng nhóm", "Số thành viên", "Số công việc", "Hoàn thành", "Quá hạn", "Tiến độ (%)", "Bắt đầu", "Hạn chót"]];
  projects.forEach((p) => {
    const t = tasksBy[p.id] || [];
    rows.push([p.name, (PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE).label, p.isPublic ? "Có" : "", leadersOf(p, um).join("; "),
      p.memberIds.length, t.length, t.filter((x) => x.status === "done").length, t.filter(isOverdue).length, pct(p.id), p.startDate || "", p.endDate || ""]);
  });
  const csv = "\ufeff" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `bao-cao-he-thong-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Đã xuất báo cáo CSV", "file");
  logSystem(ME, "export", "đã xuất báo cáo thống kê CSV");
}

$("#uSearch").addEventListener("input", renderUsers);
$("#uStatus").addEventListener("change", renderUsers);
$("#pSearch").addEventListener("input", renderProjects);
$("#btnExport").addEventListener("click", exportCsv);
$("#qaExport").addEventListener("click", exportCsv);
document.addEventListener("click", (e) => {
  const g = e.target.closest("[data-goto]");
  if (g) { document.querySelector(`.tab[data-tab="${g.dataset.goto}"]`).click(); window.scrollTo({ top: 0, behavior: "smooth" }); }
});

(async () => {
  const r = await initShell({ active: "admin", requireAdmin: true });
  ME = r.user;
  const err = (e) => toast(dbError(e), "alert");
  watchAllProjects((l) => { projects = l; syncTasks(); render(); }, err);
  watchAllUsers((l) => { users = l; render(); }, err);
  watchAnnouncements((l) => { anns = l; renderAnns(); }, err);
  watchSystemLogs((l) => { logs = l; renderLogs(); }, err);
})();
