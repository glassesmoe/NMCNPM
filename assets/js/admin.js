/* =========================================================
   Trang Quản trị (chỉ email trong ADMIN_EMAILS)
   Thống kê · Người dùng (khoá / mở khoá) · Dự án (xoá) · Thông báo hệ thống · Nhật ký hệ thống
   ========================================================= */
import { initShell, esc, icon, paint, toast, coverFor, avatar, confirmBox, timeAgo } from "./shell.js";
import { isAdmin } from "./auth.js";
import {
  watchAllProjects, watchAllUsers, watchTasks, deleteProject, banUser, unbanUser,
  watchAnnouncements, createAnnouncement, deleteAnnouncement, watchSystemLogs, logSystem,
  PROJECT_STATUS, isOverdue, tsMillis, fmtDate, dbError, isBannedNow,
  watchReports, closeReports, submitReport, issueWarning, watchAllWarnings, decideAppeal,
  adminHideProject, adminUnhideProject, getCommentDoc, deleteComment, scanAllComments
} from "./data.js";
import { matches, highlight } from "./search.js";
import { RULES, RULE, ruleLabel, suggestAction, BAN_OPTIONS, checkText, describeHits } from "./moderation.js";

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));
let ME = null;
let projects = [], users = [], logs = [], anns = [], reports = [], warnings = [];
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
function render() { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { renderStats(); renderOverview(); renderUsers(); renderProjects(); renderMod(); }); }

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
  $("#aBanned").textContent = users.filter(isBannedNow).length;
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
  const list = users.filter((u) => matches(q, u.name, u.email) &&
    (st === "all" || (st === "banned" ? isBannedNow(u) : st === "warned" ? (u.strikes || 0) > 0 : !isBannedNow(u))))
    .sort((a, b) => (isBannedNow(b) ? 1 : 0) - (isBannedNow(a) ? 1 : 0) || (b.strikes || 0) - (a.strikes || 0) || tsMillis(b.createdAt) - tsMillis(a.createdAt));
  $("#uNum").textContent = `(${list.length}/${users.length})`;
  $("#uList").innerHTML = list.map((u) => {
    const n = projects.filter((p) => p.memberIds.includes(u.id)).length;
    const lead = projects.filter((p) => p.members[u.id] === "LEADER").length;
    const admin = isAdmin({ email: u.email });
    const me = u.id === ME.uid;
    const banned = isBannedNow(u);
    const until = banned && u.bannedUntil && u.bannedUntil.toDate ? u.bannedUntil.toDate().toLocaleDateString("vi-VN") : "";
    const action = admin || me ? `<span class="muted small-text" style="margin:0">—</span>`
      : banned ? `<button class="btn btn-sm btn-ghost" data-unban="${u.id}">${icon("check", "ic-sm")}Mở khoá</button>`
      : `<button class="btn btn-sm btn-danger-ghost" data-ban="${u.id}">${icon("lock", "ic-sm")}Khoá</button>`;
    return `<tr class="${u.banned ? "row-banned" : ""}">
      <td><span class="person">${avatar({ uid: u.id, name: u.name })}<span><b>${esc(u.name)}</b><br><small class="muted">${esc(u.email)}</small></span></span></td>
      <td>${admin ? '<span class="pill pill-red">ADMIN</span>' : '<span class="pill pill-gray">USER</span>'}</td>
      <td>${n}${lead ? ` <small class="muted">(lead ${lead})</small>` : ""}</td>
      <td>${u.strikes ? `<span class="pill ${u.strikes >= 2 ? "pill-red" : "pill-amber"} no-dot" title="Số cảnh cáo còn hiệu lực">${u.strikes} cảnh cáo</span>` : '<span class="muted">0</span>'}</td>
      <td>${fmtTs(u.createdAt)}</td><td>${u.lastLoginAt ? timeAgo(u.lastLoginAt) : "—"}</td>
      <td>${banned ? `<span class="pill pill-red" title="${esc(u.bannedReason || "")}">${until ? "Khoá đến " + until : "Khoá vĩnh viễn"}</span>${u.bannedReason ? `<br><small class="muted">${esc(u.bannedReason)}</small>` : ""}` : '<span class="pill pill-green">Hoạt động</span>'}</td>
      <td style="text-align:right">${action}</td></tr>`;
  }).join("") || `<tr><td colspan="8" class="empty">Không có người dùng phù hợp.</td></tr>`;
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
  $("#banPreset").value = ""; $("#banReason").value = ""; $("#banDays").value = "7";
  $("#banModal").classList.add("open");
}
$("#banPreset").innerHTML += RULES.map((r) => `<option value="${r.code}">${r.code} · ${esc(r.title)}</option>`).join("");
$("#banDays").innerHTML = BAN_OPTIONS.filter((o) => o.v !== 0).map((o) => `<option value="${o.v}">${o.label}</option>`).join("");
$("#banPreset").addEventListener("change", () => { const r = RULE[$("#banPreset").value]; if (r) $("#banDays").value = r.sev >= 3 ? "-1" : "7"; });
$("#banForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const rule = $("#banPreset").value, detail = $("#banReason").value.trim(), days = +$("#banDays").value;
  if (!rule) return toast("Hãy chọn tiêu chuẩn bị vi phạm.", "alert");
  if (!detail) return toast("Vui lòng nhập lý do cụ thể.", "alert");
  const reason = `${ruleLabel(rule)}: ${detail}`;
  try {
    const strikesAfter = (banTarget.strikes || 0) + 1, actionText = days > 0 ? `Khoá ${days} ngày` : "Khoá vĩnh viễn";
    await issueWarning(ME, banTarget.id, { rule, reason: detail, actionText, banDays: days, contentType: "user", excerpt: "" }, strikesAfter);
    await banUser(banTarget.id, ME, reason, days);
    $("#banModal").classList.remove("open");
    toast(`Đã khoá ${banTarget.email}`, "lock");
    logSystem(ME, "ban", `đã khoá tài khoản ${banTarget.email} (${days > 0 ? days + " ngày" : "vĩnh viễn"}) – lý do: ${reason}`);
  } catch (err) { toast(dbError(err), "alert"); }
});

/* ---------- Dự án ---------- */
function renderProjects() {
  const um = userMap();
  const q = $("#pSearch").value.trim().toLowerCase();
  const um0 = userMap(), ps = $("#pStatus").value;
  const list = projects.filter((p) => matches(q, p.name, p.description, leadersOf(p, um0)) &&
    (ps === "all" || (ps === "public" ? p.isPublic : ps === "hidden" ? p.hiddenByAdmin : (p.status || "ACTIVE") === ps)));
  $("#pNum").textContent = `(${list.length})`;
  $("#pList").innerHTML = list.map((p) => {
    const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE, cv = coverFor(p.id), v = pct(p.id);
    return `<tr><td><a class="proj-cell" href="project.html?id=${encodeURIComponent(p.id)}"><span class="thumb ${cv.cls}">${icon(cv.icon, "ic-sm")}</span><span>${esc(p.name)}${p.hiddenByAdmin ? ' <span class="pill pill-red no-dot">Bị ẩn (vi phạm)</span>' : ""}${p.isPublic ? ' <span class="pill pill-green no-dot">Công khai</span>' : ""}</span></a></td>
      <td>${esc(leadersOf(p, um).join(", "))}</td><td>${p.memberIds.length}</td>
      <td><div class="meta-row" style="min-width:110px"><div class="progress" style="flex:1"><span style="width:${v}%"></span></div><b>${v}%</b></div></td>
      <td>${fmtDate(p.endDate)}</td><td><span class="pill ${st.pill}">${st.label}</span></td>
      <td style="text-align:right;white-space:nowrap">${p.hiddenByAdmin ? `<button class="btn btn-sm btn-ghost" data-unhide="${p.id}">${icon("eye", "ic-sm")}Gỡ ẩn</button>`
        : p.isPublic ? `<button class="btn btn-sm btn-ghost" data-hide="${p.id}">${icon("eye", "ic-sm")}Ẩn công khai</button>` : ""}
        <button class="btn btn-sm btn-danger-ghost" data-delp="${p.id}">${icon("trash", "ic-sm")}Xoá</button></td></tr>`;
  }).join("") || `<tr><td colspan="7" class="empty">Không có dự án.</td></tr>`;
  paint($("#pList"));
  $$("[data-hide]").forEach((b) => b.onclick = () => {
    const p = projects.find((x) => x.id === b.dataset.hide);
    openModeration(adHocGroup({ type: "project", projectId: p.id, projectName: p.name, excerpt: [p.name, p.description || ""].join("\n") }));
  });
  $$("[data-unhide]").forEach((b) => b.onclick = async () => {
    const p = projects.find((x) => x.id === b.dataset.unhide);
    if (!(await confirmBox("Gỡ ẩn dự án?", `Trưởng nhóm “${p.name}” sẽ bật lại được chế độ công khai.`, "Gỡ ẩn"))) return;
    try { await adminUnhideProject(p.id); toast("Đã gỡ ẩn dự án", "eye"); logSystem(ME, "moderation", `đã gỡ ẩn dự án “${p.name}”`); } catch (e) { toast(dbError(e), "alert"); }
  });
  $$("[data-delp]").forEach((b) => b.onclick = async () => {
    const p = projects.find((x) => x.id === b.dataset.delp);
    if (!(await confirmBox("Xoá dự án vi phạm?", `“${p.name}” cùng toàn bộ công việc, bình luận sẽ bị xoá vĩnh viễn.`, "Xoá dự án", true))) return;
    try { await deleteProject(p.id); toast("Đã xoá dự án", "trash"); logSystem(ME, "delete-project", `đã xoá dự án “${p.name}” (trưởng nhóm: ${leadersOf(p, um).join(", ")})`); }
    catch (e) { toast(dbError(e), "alert"); }
  });
}

/* ---------- Vi phạm & Kiểm duyệt ---------- */
const TYPE_TXT = { comment: "Bình luận", project: "Dự án", user: "Tài khoản" };
const TYPE_IC = { comment: "message", project: "folder", user: "user" };
const keyOf = (r) => r.type === "comment" ? `c:${r.projectId}/${r.taskId}/${r.commentId}` : r.type === "project" ? `p:${r.projectId}` : `u:${r.targetUid}`;
let modFilter = "open", scanHits = null, scanning = false, current = null, currentAppeal = null;

function groups() {
  const m = new Map();
  reports.forEach((r) => {
    const k = r.targetKey || keyOf(r);
    if (!m.has(k)) m.set(k, { key: k, type: r.type, items: [], open: [], t: r });
    const g = m.get(k); g.items.push(r); if (r.status === "OPEN") g.open.push(r);
  });
  return [...m.values()].map((g) => {
    g.latest = Math.max(...g.items.map((r) => tsMillis(r.createdAt)));
    g.sev = Math.max(...(g.open.length ? g.open : g.items).map((r) => (RULE[r.rule] || { sev: 1 }).sev));
    return g;
  });
}
function ownerOf(g) {
  if (g.type !== "project") return g.t.targetUid || "";
  const p = projects.find((x) => x.id === g.t.projectId);
  if (!p) return g.t.targetUid || "";
  return p.members[p.createdBy] === "LEADER" ? p.createdBy : (Object.entries(p.members).find(([, r]) => r === "LEADER") || [""])[0];
}
const userById = (id) => users.find((u) => u.id === id);
const ruleCounts = (list) => {
  const c = {}; list.forEach((r) => (c[r.rule] = (c[r.rule] || 0) + 1));
  return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<span class="pill ${(RULE[k] || {}).sev >= 3 ? "pill-red" : (RULE[k] || {}).sev === 2 ? "pill-amber" : "pill-blue"} no-dot" title="${esc((RULE[k] || {}).title || "")}">${k}${n > 1 ? " ×" + n : ""}</span>`).join("");
};
function targetHtml(t, type) {
  const name = type === "project" ? t.projectName : t.targetName;
  const ctx = type === "comment" ? `Dự án “${esc(t.projectName)}” › ${esc(t.taskTitle || "công việc")}` : type === "user" ? (t.projectName ? `Báo cáo từ dự án “${esc(t.projectName)}”` : "") : "";
  const link = type === "user" ? "" : `<a class="link small-text" href="project.html?id=${encodeURIComponent(t.projectId)}${t.taskId ? "&task=" + encodeURIComponent(t.taskId) : ""}" target="_blank" rel="noopener">Xem ngữ cảnh ↗</a>`;
  return `<div class="mod-target"><span class="mod-ic">${icon(TYPE_IC[type] || "flag", "ic-sm")}</span><div><b>${TYPE_TXT[type] || ""}: ${esc(name || "—")}</b>
    <small class="muted">${ctx}</small>${t.excerpt ? `<blockquote>${esc(t.excerpt.slice(0, 400))}</blockquote>` : ""}
    ${(t.files || []).length ? `<div class="mod-files">${t.files.map((f) => `<span class="pill pill-gray no-dot">${icon("paperclip", "ic-xs")}${esc(f)}</span>`).join("")}</div>` : ""}${link}</div></div>`;
}
function ownerLine(uid) {
  const u = userById(uid);
  if (!u) return `<small class="muted">Không xác định chủ sở hữu</small>`;
  return `<small class="muted">Người đăng / chủ sở hữu: <b>${esc(u.name)}</b> (${esc(u.email)}) · ${u.strikes || 0} cảnh cáo${isBannedNow(u) ? " · <b class='late'>đang bị khoá</b>" : ""}</small>`;
}

function renderMod() {
  if (!ME) return;
  const mq = $("#modQ").value.trim(), mr = $("#modRuleF").value, mt = $("#modTypeF").value;
  const gHit = (g) => (mt === "all" || g.type === mt) && (mr === "all" || g.items.some((r) => r.rule === mr || r.decidedRule === mr)) &&
    matches(mq, g.t.projectName, g.t.taskTitle, g.t.targetName, g.t.excerpt, g.t.files || [], g.items.map((r) => [r.detail, r.reporterName, r.note]), (userById(ownerOf(g)) || {}).email);
  const gs = groups().filter(gHit);
  const open = gs.filter((g) => g.open.length).sort((a, b) => b.sev - a.sev || b.open.length - a.open.length || b.latest - a.latest);
  const done = gs.filter((g) => !g.open.length).sort((a, b) => b.latest - a.latest);
  const appeals = warnings.filter((w) => w.appealStatus === "PENDING" && (mr === "all" || w.rule === mr) &&
    matches(mq, w.appeal, w.excerpt, (userById(w.uid) || {}).name, (userById(w.uid) || {}).email));
  $("#fOpen").textContent = open.length; $("#fAppeal").textContent = appeals.length; $("#fDone").textContent = done.length;
  const badge = open.length + appeals.length;
  $("#modCount").textContent = badge; $("#modCount").hidden = !badge;
  $("#btnModQueue").hidden = !badge; $("#modQueueNum").textContent = badge;
  $$("#modFilter .chip").forEach((c) => c.classList.toggle("active", c.dataset.f === modFilter));
  const box = $("#modList");
  if (modFilter === "open") {
    box.innerHTML = open.map((g) => {
      const reporters = new Set(g.open.filter((r) => !r.auto).map((r) => r.reporterUid)).size;
      const auto = g.open.some((r) => r.auto);
      const details = g.open.filter((r) => r.detail).slice(0, 3).map((r) => `<li>${esc(r.detail)}</li>`).join("");
      return `<div class="mod-card sev-${g.sev}">${targetHtml(g.t, g.type)}
        <div class="mod-side"><div class="mod-rules">${ruleCounts(g.open)}</div>
          <small class="muted">${reporters ? `${reporters} người báo cáo` : ""}${reporters && auto ? " · " : ""}${auto ? '<span class="pill pill-purple no-dot">Bộ lọc tự động</span>' : ""} · ${timeAgo({ toMillis: () => g.latest })}</small>
          ${details ? `<ul class="mod-details">${details}</ul>` : ""}${ownerLine(ownerOf(g))}
          <button class="btn btn-sm btn-primary" data-mod="${esc(g.key)}">${icon("octagon", "ic-sm")}Xử lý</button></div></div>`;
    }).join("") || `<div class="empty">${icon("shield-check", "ic-lg")}<br>Không có báo cáo nào đang chờ xử lý.</div>`;
  } else if (modFilter === "done") {
    box.innerHTML = done.slice(0, 100).map((g) => {
      const last = g.items.slice().sort((a, b) => tsMillis(b.resolvedAt) - tsMillis(a.resolvedAt))[0];
      const ok = last.status === "RESOLVED";
      return `<div class="mod-card done">${targetHtml(g.t, g.type)}<div class="mod-side"><div class="mod-rules">${ruleCounts(g.items)}</div>
        <span class="pill ${ok ? "pill-red" : "pill-gray"} no-dot">${ok ? "Có vi phạm" : "Không vi phạm"}</span>
        <small>${esc(last.actionText || "")}${last.note ? ` – ${esc(last.note)}` : ""}</small>
        <small class="muted">${esc(last.resolvedBy || "")} · ${timeAgo(last.resolvedAt)}</small></div></div>`;
    }).join("") || `<div class="empty">Chưa có báo cáo nào được xử lý.</div>`;
  } else if (modFilter === "appeal") {
    box.innerHTML = appeals.map((w) => {
      const u = userById(w.uid) || {};
      return `<div class="mod-card"><div class="mod-target"><span class="mod-ic">${icon("message", "ic-sm")}</span><div>
        <b>${esc(u.name || "Người dùng")} khiếu nại cảnh cáo ${esc(ruleLabel(w.rule))}</b><small class="muted">${esc(u.email || "")} · ${esc(w.actionText || "")} · cảnh cáo ${timeAgo(w.createdAt)}</small>
        ${w.excerpt ? `<blockquote>${esc(w.excerpt)}</blockquote>` : ""}<p class="small-text"><b>Lý do khiếu nại:</b> ${esc(w.appeal)}</p></div></div>
        <div class="mod-side"><small class="muted">Gửi ${timeAgo(w.appealAt)}</small><button class="btn btn-sm btn-primary" data-appeal-of="${esc(w.uid + "/" + w.id)}">Xem xét</button></div></div>`;
    }).join("") || `<div class="empty">Không có khiếu nại nào đang chờ.</div>`;
  } else {
    const openKeys = new Set(open.map((g) => g.key));
    box.innerHTML = `<div class="scan-head"><div><b>Quét nội dung đã chia sẻ</b><p class="muted small-text">Dùng bộ lọc tiêu chuẩn cộng đồng để rà soát toàn bộ bình luận, link, tên tệp, tên & mô tả dự án, tên công việc và tên người dùng.</p></div>
      <button class="btn btn-primary btn-sm" id="btnScan" ${scanning ? "disabled" : ""}>${icon("search", "ic-sm")}${scanning ? "Đang quét..." : scanHits ? "Quét lại" : "Bắt đầu quét"}</button></div>` +
      (scanHits ? (scanHits.length ? scanHits.map((h, i) => (mt !== "all" && h.target.type !== mt) || (mr !== "all" && h.code !== mr) || !matches(mq, h.target.projectName, h.target.targetName, h.target.excerpt, h.target.taskTitle) ? "" : `<div class="mod-card sev-${h.level === "block" ? 3 : 1}">${targetHtml(h.target, h.target.type)}
        <div class="mod-side"><span class="pill ${h.level === "block" ? "pill-red" : "pill-amber"} no-dot">${h.level === "block" ? "Vi phạm rõ ràng" : "Cần xem xét"}</span>
        <small>${esc(h.why)}</small>${ownerLine(h.target.targetUid)}
        ${openKeys.has(keyOf(h.target)) ? `<small class="muted">Đã có báo cáo đang chờ xử lý</small>` : `<button class="btn btn-sm btn-primary" data-scan="${i}">${icon("octagon", "ic-sm")}Xử lý</button>`}</div></div>`).join("")
        : `<div class="empty">${icon("shield-check", "ic-lg")}<br>Không phát hiện nội dung nghi vấn.</div>`) + `<p class="hint" style="padding:0 22px 16px">Đã quét ${scanHits.total} mục.</p>` : "");
    const b = $("#btnScan"); if (b) b.onclick = runScan;
  }
  paint(box);
  $$("[data-mod]").forEach((b) => b.onclick = () => openModeration(groups().find((g) => g.key === b.dataset.mod)));
  $$("[data-scan]").forEach((b) => b.onclick = () => openModeration(adHocGroup(scanHits[+b.dataset.scan].target, scanHits[+b.dataset.scan].code)));
  $$("[data-appeal-of]").forEach((b) => b.onclick = () => openAppeal(warnings.find((w) => w.uid + "/" + w.id === b.dataset.appealOf)));
}
$$("#modFilter .chip").forEach((c) => c.addEventListener("click", () => { modFilter = c.dataset.f; renderMod(); }));
$("#modRuleF").innerHTML += RULES.map((r) => `<option value="${r.code}">${r.code} · ${esc(r.title)}</option>`).join("");
$("#modQ").addEventListener("input", renderMod);
["#modRuleF", "#modTypeF"].forEach((s) => $(s).addEventListener("change", renderMod));

async function runScan() {
  scanning = true; renderMod();
  try {
    const hits = []; let total = 0;
    const pname = (pid) => (projects.find((p) => p.id === pid) || {}).name || "";
    const leader = (p) => p.members[p.createdBy] === "LEADER" ? p.createdBy : (Object.entries(p.members).find(([, r]) => r === "LEADER") || [""])[0];
    const add = (text, target) => {
      total++;
      const r = checkText(text);
      const list = r.block.length ? r.block : r.flag;
      if (list.length) hits.push({ level: r.block.length ? "block" : "flag", why: describeHits(list), code: list[0].code, target });
    };
    (await scanAllComments()).forEach((c) => {
      const task = (tasksBy[c.projectId] || []).find((t) => t.id === c.taskId) || {};
      add([c.text, ...(c.links || []).map((l) => `${l.name || ""} ${l.url}`), ...(c.files || []).map((f) => f.name)].join("\n"), {
        type: "comment", projectId: c.projectId, projectName: pname(c.projectId), taskId: c.taskId, taskTitle: task.title || "", commentId: c.id,
        targetUid: c.authorUid, targetName: c.authorName, excerpt: [c.text, ...(c.links || []).map((l) => l.url)].filter(Boolean).join("\n"), files: (c.files || []).map((f) => f.name) });
    });
    projects.forEach((p) => {
      const lu = leader(p), ln = (userById(lu) || {}).name || "";
      add([p.name, p.description || ""].join("\n"), { type: "project", projectId: p.id, projectName: p.name, targetUid: lu, targetName: ln, excerpt: [p.name, p.description || ""].join("\n") });
      (tasksBy[p.id] || []).forEach((t) => add(`${t.title}\n${t.description || ""}`, { type: "project", projectId: p.id, projectName: p.name, taskId: t.id, taskTitle: t.title, targetUid: t.createdBy || lu, targetName: (userById(t.createdBy) || {}).name || ln, excerpt: `Công việc: ${t.title}\n${t.description || ""}` }));
    });
    users.forEach((u) => { if (!isAdmin({ email: u.email })) add(u.name || "", { type: "user", targetUid: u.id, targetName: u.name, excerpt: `Tên hiển thị: ${u.name}` }); });
    hits.sort((a, b) => (a.level === "block" ? 0 : 1) - (b.level === "block" ? 0 : 1));
    scanHits = hits; scanHits.total = total;
    logSystem(ME, "moderation", `đã quét ${total} mục nội dung, phát hiện ${hits.length} mục nghi vấn`);
  } catch (e) { toast(dbError(e), "alert"); }
  finally { scanning = false; renderMod(); }
}

function adHocGroup(target, code) {
  const t = { ...target };
  if (t.type === "project" && !t.targetUid) { const p = projects.find((x) => x.id === t.projectId); if (p) { t.targetUid = p.createdBy; t.targetName = (userById(p.createdBy) || {}).name || ""; } }
  return { key: keyOf(t), type: t.type, items: [], open: [], t, adhoc: true, code };
}
const PREV_STRIKES = (uid) => (userById(uid) || {}).strikes || 0;
function openModeration(g) {
  if (!g) return;
  current = g;
  const owner = ownerOf(g);
  $("#modTarget").innerHTML = targetHtml(g.t, g.type) + `<div style="margin:6px 0 12px">${ownerLine(owner)}</div>`;
  paint($("#modTarget"));
  const top = g.code || (g.open.length ? Object.entries(g.open.reduce((c, r) => ((c[r.rule] = (c[r.rule] || 0) + 1), c), {})).sort((a, b) => b[1] - a[1])[0][0] : "TC1");
  $("#modRule").innerHTML = RULES.map((r) => `<option value="${r.code}" ${r.code === top ? "selected" : ""}>${r.code} · ${esc(r.title)}</option>`).join("");
  $("#modBan").innerHTML = BAN_OPTIONS.map((o) => `<option value="${o.v}">${o.label}</option>`).join("");
  $("#modRemoveWrap").hidden = g.type === "user";
  $("#modRemoveTxt").textContent = g.type === "comment" ? "Gỡ bình luận (kèm tệp đính kèm)" : g.t.taskId ? "Ẩn dự án khỏi trang công khai (nhắc trưởng nhóm sửa công việc vi phạm)" : "Ẩn dự án khỏi trang công khai";
  $("#modRemove").checked = g.type !== "user";
  $("#modNote").value = "";
  const ownerUser = userById(owner);
  $("#modWarn").disabled = !ownerUser || isAdmin({ email: ownerUser.email });
  $("#modWarn").checked = !$("#modWarn").disabled;
  suggest();
  $("#modModal").classList.add("open");
}
function suggest() {
  const owner = ownerOf(current), prev = PREV_STRIKES(owner), sev = (RULE[$("#modRule").value] || { sev: 1 }).sev;
  const sg = suggestAction(prev, sev);
  $("#modBan").value = String($("#modWarn").disabled ? 0 : sg.banDays);
  $("#modStrikeTxt").textContent = $("#modWarn").disabled ? "" : `(hiện có ${prev} cảnh cáo → lần ${prev + 1})`;
  $("#modSuggest").innerHTML = $("#modWarn").disabled ? "" : `Đề xuất theo <a class="link" href="terms.html#d7" target="_blank" rel="noopener">thang xử lý</a>: <b>${sg.banDays === -1 ? "khoá vĩnh viễn" : sg.banDays ? `cảnh cáo + khoá ${sg.banDays} ngày` : "gỡ nội dung + cảnh cáo"}</b> (vi phạm mức ${sev === 3 ? "nghiêm trọng" : sev === 2 ? "trung bình" : "nhẹ"}, lần thứ ${prev + 1}).`;
}
$("#modRule").addEventListener("change", suggest);

async function reportIdsFor(g, rule) {
  if (!g.adhoc) return g.open.map((r) => r.id);
  const r = await submitReport(ME, { ...g.t, rule, detail: "Quản trị viên phát hiện khi kiểm duyệt", byAdmin: true });
  return [r.id];
}
$("#modDismiss").addEventListener("click", async () => {
  const g = current; if (!g) return;
  if (g.adhoc) { $("#modModal").classList.remove("open"); return; }
  try {
    await closeReports(g.open.map((r) => r.id), ME, { status: "DISMISSED", rule: "", actionText: "Không vi phạm – giữ nguyên nội dung", note: $("#modNote").value });
    $("#modModal").classList.remove("open"); toast("Đã đánh dấu không vi phạm", "check-circle");
    logSystem(ME, "moderation", `kết luận không vi phạm: ${TYPE_TXT[g.type].toLowerCase()} “${g.type === "project" ? g.t.projectName : g.t.targetName}” (${g.open.length} báo cáo)`);
  } catch (e) { toast(dbError(e), "alert"); }
});
$("#modWarn").addEventListener("change", () => { if (!$("#modWarn").checked) $("#modStrikeTxt").textContent = ""; else suggest(); });
$("#modForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const g = current; if (!g) return;
  const rule = $("#modRule").value, note = $("#modNote").value.trim(), owner = ownerOf(g), ou = userById(owner);
  const remove = !$("#modRemoveWrap").hidden && $("#modRemove").checked;
  const warn = $("#modWarn").checked && !$("#modWarn").disabled;
  const banDays = ou && !isAdmin({ email: ou.email }) ? +$("#modBan").value : 0;
  if (!remove && !warn && !banDays) return toast("Hãy chọn ít nhất một biện pháp xử lý (gỡ nội dung, cảnh cáo hoặc khoá).", "alert");
  const btn = $("#modApply"); btn.disabled = true;
  const parts = [];
  try {
    if (remove && g.type === "comment") {
      const c = await getCommentDoc(g.t.projectId, g.t.taskId, g.t.commentId);
      if (c) { await deleteComment(g.t.projectId, g.t.taskId, c.id, c.files || []); parts.push("Gỡ bình luận"); }
      else parts.push("Bình luận đã bị xoá trước đó");
    } else if (remove && g.type === "project") {
      await adminHideProject(g.t.projectId, `${ruleLabel(rule)}${note ? " – " + note : ""}`);
      parts.push("Ẩn dự án khỏi trang công khai");
    }
    const strikesAfter = PREV_STRIKES(owner) + 1;
    if (warn) parts.push(`Cảnh cáo lần ${strikesAfter}`);
    if (banDays) parts.push(banDays > 0 ? `Khoá ${banDays} ngày` : "Khoá vĩnh viễn");
    const actionText = parts.join(" · ");
    const ids = await reportIdsFor(g, rule);
    if (warn) await issueWarning(ME, owner, { rule, reason: note, actionText, banDays, contentType: g.type, excerpt: g.t.excerpt, projectName: g.t.projectName, reportIds: ids }, strikesAfter);
    if (banDays) await banUser(owner, ME, `${ruleLabel(rule)}${note ? ": " + note : ""}`, banDays);
    await closeReports(ids, ME, { status: "RESOLVED", rule, actionText, note });
    $("#modModal").classList.remove("open");
    toast("Đã xử lý vi phạm: " + actionText, "octagon");
    logSystem(ME, banDays ? "ban" : "moderation", `đã xử lý vi phạm ${ruleLabel(rule)} – ${TYPE_TXT[g.type].toLowerCase()} “${g.type === "project" ? g.t.projectName : g.t.targetName}”${ou ? ` của ${ou.email}` : ""}: ${actionText}`);
    if (scanHits) scanHits = scanHits.filter((h) => keyOf(h.target) !== g.key);
    renderMod();
  } catch (err) { toast((parts.length ? `Đã thực hiện: ${parts.join(", ")}. ` : "") + dbError(err), "alert"); }
  finally { btn.disabled = false; }
});

function openAppeal(w) {
  if (!w) return;
  currentAppeal = w;
  const u = userById(w.uid) || {};
  $("#apTarget").innerHTML = `<p class="sub"><b>${esc(u.name || "")}</b> (${esc(u.email || "")}) khiếu nại cảnh cáo <b>${esc(ruleLabel(w.rule))}</b> – ${esc(w.actionText || "")}</p>
    ${w.excerpt ? `<blockquote class="rp-quote">${esc(w.excerpt)}</blockquote>` : ""}${w.reason ? `<p class="small-text"><b>Lý do cảnh cáo:</b> ${esc(w.reason)}</p>` : ""}
    <p class="small-text"><b>Lý do khiếu nại:</b> ${esc(w.appeal)}</p>
    <p class="hint">Chấp nhận: thu hồi cảnh cáo (còn ${Math.max(0, (u.strikes || 1) - 1)} cảnh cáo)${w.banDays && isBannedNow(u) ? " và mở khoá tài khoản" : ""}. Nội dung đã gỡ không tự khôi phục.</p>`;
  $("#apReply").value = "";
  $("#appealModal").classList.add("open");
}
async function decide(accept) {
  const w = currentAppeal; if (!w) return;
  const u = userById(w.uid) || {};
  try {
    await decideAppeal(ME, w, accept, $("#apReply").value, (u.strikes || 1) - 1, accept && !!w.banDays && isBannedNow(u));
    $("#appealModal").classList.remove("open");
    toast(accept ? "Đã chấp nhận khiếu nại, thu hồi cảnh cáo" : "Đã từ chối khiếu nại", accept ? "check-circle" : "close");
    logSystem(ME, "appeal", `đã ${accept ? "chấp nhận" : "từ chối"} khiếu nại của ${u.email || "người dùng"} về cảnh cáo ${ruleLabel(w.rule)}`);
  } catch (e) { toast(dbError(e), "alert"); }
}
$("#appealForm").addEventListener("submit", (e) => { e.preventDefault(); decide(true); });
$("#apReject").addEventListener("click", () => decide(false));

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
const LOG_ICON = { ban: "lock", unban: "check-circle", "delete-project": "trash", announcement: "bell", export: "file", moderation: "octagon", appeal: "message" };
function logItems(list, q = "") {
  return list.map((l) => `<li><span class="act-ic">${icon(LOG_ICON[l.action] || "activity", "ic-sm")}</span><div class="txt"><b>${highlight(l.actorEmail, q)}</b> ${highlight(l.text, q)}</div><time>${timeAgo(l.createdAt)}</time></li>`).join("");
}
function renderLogs() {
  const q = $("#logQ").value.trim(), act = $("#logAct").value;
  const list = logs.filter((l) => (act === "all" || l.action === act) && matches(q, l.actorEmail, l.text));
  $("#logNum").textContent = logs.length ? (q || act !== "all" ? `${list.length}/${logs.length} bản ghi` : `${logs.length} bản ghi`) : "";
  $("#logList").innerHTML = logItems(list.slice(0, 300), q) || `<li class="empty" style="border:none">Chưa có bản ghi nào.</li>`;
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
$("#logQ").addEventListener("input", renderLogs);
$("#logAct").addEventListener("change", renderLogs);
$("#uStatus").addEventListener("change", renderUsers);
$("#pSearch").addEventListener("input", renderProjects);
$("#pStatus").addEventListener("change", renderProjects);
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
  watchReports((l) => { reports = l; renderMod(); }, err);
  watchAllWarnings((l) => { warnings = l; renderMod(); }, err);
})();

$("#btnModQueue").addEventListener("click", () => document.querySelector('.tab[data-tab="aModTab"]').click());
