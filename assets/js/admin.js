/* Trang Quản trị: thống kê toàn hệ thống (chỉ email trong ADMIN_EMAILS) */
import { initShell, esc, icon, paint, toast, coverFor, avatar } from "./shell.js";
import { watchAllProjects, watchAllUsers, watchTasks, PROJECT_STATUS, isOverdue, tsMillis, dbError } from "./data.js";

const $ = (s) => document.querySelector(s);
let projects = [], users = [];
const tasksBy = {}, unsubs = {};
let page = 0;
const PAGE = 5;

const userMap = () => Object.fromEntries(users.map((u) => [u.id, { uid: u.id, ...u }]));
const pct = (pid) => { const t = tasksBy[pid] || []; return t.length ? Math.round(t.filter((x) => x.status === "done").length / t.length * 100) : 0; };
const fmtTs = (ts) => ts && ts.toDate ? ts.toDate().toLocaleDateString("vi-VN") : "—";
const weekAgo = () => Date.now() - 7 * 864e5;

function syncTasks() {
  const ids = new Set(projects.map((p) => p.id));
  Object.keys(unsubs).forEach((id) => { if (!ids.has(id)) { unsubs[id](); delete unsubs[id]; delete tasksBy[id]; } });
  projects.forEach((p) => { if (!unsubs[p.id]) unsubs[p.id] = watchTasks(p.id, (l) => { tasksBy[p.id] = l; render(); }, console.error); });
}

function render() {
  const all = Object.values(tasksBy).flat();
  const done = all.filter((t) => t.status === "done").length;
  const rate = all.length ? Math.round(done / all.length * 100) : 0;
  $("#aUsers").textContent = users.length;
  $("#aUsersSub").innerHTML = `<b>+${users.filter((u) => tsMillis(u.createdAt) > weekAgo()).length}</b> trong 7 ngày qua`;
  $("#aProjects").textContent = projects.length;
  $("#aProjectsSub").innerHTML = `<b>${projects.filter((p) => (p.status || "ACTIVE") === "ACTIVE").length}</b> đang thực hiện`;
  $("#aTasks").textContent = all.length;
  $("#aTasksSub").innerHTML = `<b>${all.filter((t) => t.status === "review").length}</b> đang chờ duyệt`;
  $("#aLate").textContent = all.filter(isOverdue).length;
  $("#aRate").textContent = rate + "%";
  $("#aRateBar").style.width = rate + "%";
  $("#aRateSub").textContent = `${done}/${all.length} việc hoàn thành`;
  renderProjects(); renderUsers();
}

function renderProjects() {
  const um = userMap();
  const pages = Math.max(1, Math.ceil(projects.length / PAGE));
  page = Math.min(page, pages - 1);
  $("#projNum").textContent = projects.length ? `${projects.length} dự án` : "";
  $("#aProjList").innerHTML = projects.slice(page * PAGE, page * PAGE + PAGE).map((p) => {
    const leaders = Object.entries(p.members).filter(([, r]) => r === "LEADER").map(([u]) => um[u]?.name || "—");
    const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE, cv = coverFor(p.id), v = pct(p.id);
    return `<tr class="clickable" data-href="project.html?id=${encodeURIComponent(p.id)}">
      <td><div class="proj-cell"><span class="thumb ${cv.cls}">${icon(cv.icon, "ic-sm")}</span>${esc(p.name)}</div></td>
      <td>${esc(leaders.join(", "))}</td><td>${p.memberIds.length}</td>
      <td><div class="meta-row" style="min-width:110px"><div class="progress" style="flex:1"><span style="width:${v}%"></span></div><b>${v}%</b></div></td>
      <td><span class="pill ${st.pill}">${st.label}</span></td></tr>`;
  }).join("") || `<tr><td colspan="5" class="empty">Chưa có dự án nào trong hệ thống.</td></tr>`;
  $("#aPager").innerHTML = pages > 1 ? Array.from({ length: pages }, (_, i) => `<span class="${i === page ? "on" : ""}" data-p="${i}"></span>`).join("") : "";
  $("#aPager").querySelectorAll("[data-p]").forEach((s) => (s.onclick = () => { page = +s.dataset.p; renderProjects(); }));
  $("#aProjList").querySelectorAll("tr[data-href]").forEach((tr) => (tr.onclick = () => (location.href = tr.dataset.href)));
  paint($("#aProjList"));
}

function renderUsers() {
  const q = $("#uSearch").value.trim().toLowerCase();
  const list = users.filter((u) => ((u.name || "") + " " + (u.email || "")).toLowerCase().includes(q))
    .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
  $("#aUserList").innerHTML = list.map((u) => {
    const n = projects.filter((p) => p.memberIds.includes(u.id)).length;
    const lead = projects.filter((p) => p.members[u.id] === "LEADER").length;
    return `<div class="member">${avatar({ uid: u.id, name: u.name }, "lg")}
      <div class="m-info"><b>${esc(u.name)}</b><small>${esc(u.email)}</small></div>
      <span class="m-tasks muted">${n} dự án${lead ? ` · lead ${lead}` : ""}</span>
      <span class="muted small-text">Tham gia ${fmtTs(u.createdAt)}</span></div>`;
  }).join("") || `<div class="empty">Không có người dùng phù hợp.</div>`;
}

function exportCsv() {
  const um = userMap();
  const rows = [["Dự án", "Trạng thái", "Trưởng nhóm", "Số thành viên", "Số công việc", "Hoàn thành", "Quá hạn", "Tiến độ (%)", "Bắt đầu", "Kết thúc"]];
  projects.forEach((p) => {
    const t = tasksBy[p.id] || [];
    rows.push([p.name, (PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE).label,
      Object.entries(p.members).filter(([, r]) => r === "LEADER").map(([u]) => um[u]?.name || "").join("; "),
      p.memberIds.length, t.length, t.filter((x) => x.status === "done").length, t.filter(isOverdue).length, pct(p.id), p.startDate || "", p.endDate || ""]);
  });
  const csv = "\ufeff" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `bao-cao-taskmanager-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Đã xuất báo cáo CSV", "file");
}

$("#uSearch").addEventListener("input", renderUsers);
$("#btnExport").addEventListener("click", exportCsv);
$("#qaExport").addEventListener("click", exportCsv);

(async () => {
  await initShell({ active: "admin", requireAdmin: true });
  watchAllProjects((l) => { projects = l; syncTasks(); render(); }, (e) => toast(dbError(e), "alert"));
  watchAllUsers((l) => { users = l; render(); }, (e) => toast(dbError(e), "alert"));
})();
