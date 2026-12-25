/* =========================================================
   Trang Dự án: Kanban · Danh sách · Lịch · Thành viên · Báo cáo · Hoạt động · Cài đặt
   Quyền hiển thị theo vai trò của người đang xem trong dự án.
   ========================================================= */
import { initShell, esc, icon, paint, toast, rolePill, coverFor, avatar, confirmBox, timeAgo, openReport, screenText, autoFlag } from "./shell.js";
import {
  watchProject, watchTasks, createTask, updateTask, deleteTask, getUsers,
  inviteMember, cancelInvite, findUserByEmail, changeRole, removeMember, leaveProject, updateProjectInfo, deleteProject,
  watchComments, addComment, deleteComment, removeCommentFiles, notify, watchActivity, logActivity,
  buildPublicSnapshot, savePublicSnapshot, deletePublicSnapshot,
  ROLES, STATUS, PRIORITY, PROJECT_STATUS, isOverdue, fmtDate, todayISO, dbError,
  doneDateOf, onTime, withDoneDate,
  uploadFile, downloadFile, FILE_MAX_BYTES, FILE_MAX_PER_COMMENT, FILE_EXTS, watchFiles, listProjectComments } from "./data.js";
import { matches, highlight, fileKind, FILE_KINDS } from "./search.js";

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const params = new URLSearchParams(location.search);
const PID = params.get("id");

let ME = null, ADMIN = false;
let project = null, tasks = [], users = {}, activity = [];
let myRole = "";              // LEADER | MEMBER | VIEWER | "" (admin chỉ xem)
let unsubTasks = null, unsubAct = null;
let openedFromLink = false;

/* ---------- Quyền ---------- */
const isLeader = () => myRole === "LEADER";
const isMember = () => myRole === "MEMBER";
const isClosed = () => !!project && project.status === "CLOSED";
const isPaused = () => !!project && project.status === "PAUSED";
// Công việc bị khoá khi dự án đã đóng hoặc đang tạm dừng (tạm dừng vẫn được bình luận)
const tasksLocked = () => isClosed() || isPaused();
const canReport = () => isLeader() || (!myRole && ADMIN);
function canMove(t, to) {
  if (tasksLocked()) return false;
  if (isLeader()) return true;
  if (isMember()) return t.assigneeUid === ME.uid && t.status !== "done" && to !== "done";
  return false;
}
const canDrag = (t) => !tasksLocked() && (isLeader() || (isMember() && t.assigneeUid === ME.uid && t.status !== "done"));
// Thành viên được sửa / xoá việc do chính mình tạo khi việc còn ở To-Do hoặc In Progress
const ownEditable = (t) => !!t && !tasksLocked() && isMember() && t.createdBy === ME.uid && t.assigneeUid === ME.uid && ["todo", "progress"].includes(t.status);
const canCreate = () => !tasksLocked() && (isLeader() || isMember());
const leaderIds = () => Object.entries(project.members).filter(([, r]) => r === "LEADER").map(([u]) => u);
const uname = (u) => (users[u] && users[u].name) || "Người dùng";
const phases = () => (project && Array.isArray(project.phases) ? project.phases : []);
const addDays = (iso, n) => { const [y, m, d] = iso.split("-").map(Number); const t = new Date(y, m - 1, d + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`; };

/* ---------- Trạng thái trang ---------- */
function showState(iconName, title, text) {
  $("#pView").hidden = true;
  const s = $("#pState");
  s.hidden = false;
  s.innerHTML = `${icon(iconName, "ic-lg")}<b>${esc(title)}</b>${text ? `<p>${text}</p>` : ""}<a class="btn btn-primary btn-sm" href="dashboard.html">Về trang Tổng quan</a>`;
  paint(s);
  document.documentElement.classList.remove("auth-pending");
}

/* =========================================================
   Header + phần theo vai trò
   ========================================================= */
async function renderHeader() {
  const p = project;
  document.title = `${p.name} – TaskManager`;
  const cv = coverFor(p.id);
  const cover = $("#pCover");
  cover.className = "cover-lg thumb " + cv.cls;
  cover.innerHTML = icon(cv.icon, "ic-lg");
  $("#crumbName").textContent = p.name;
  $("#pName").textContent = p.name;
  $("#pRole").innerHTML = myRole ? "" : `<span class="pill pill-red">Quản trị viên (chỉ xem)</span>`;
  const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE;
  $("#pStatus").innerHTML = `<span class="pill ${st.pill} no-dot">${st.label}</span>`;
  const meta = [myRole ? ROLES[myRole].label : "", p.isPublic ? "Công khai" : ""].filter(Boolean).join(" · ");
  $("#pMeta").textContent = meta; $("#pMeta").hidden = !meta;
  $("#pDesc").textContent = p.description || "Chưa có mô tả.";
  const late = p.endDate && p.endDate < todayISO() && p.status !== "CLOSED";
  $("#pDates").innerHTML = `${fmtDate(p.startDate)} – ${fmtDate(p.endDate)}${late ? ' <span class="late">· Đã quá hạn</span>' : ""}`;

  users = Object.assign(users, await getUsers(p.memberIds));
  const ids = p.memberIds.slice(0, 5);
  $("#pAvatars").innerHTML = ids.map((u) => avatar(users[u])).join("") + (p.memberIds.length > 5 ? `<span class="avatar more">+${p.memberIds.length - 5}</span>` : "");
  $("#memCount").textContent = p.memberIds.length;

  $("#btnInvite").hidden = !isLeader();
  $("#btnAddTask").hidden = !canCreate();
  $("#tabSettings").hidden = !isLeader();
  $("#tabReport").hidden = !canReport();
  $("#inviteBox").hidden = !isLeader();
  $("#btnLeave").hidden = !myRole;
  $("#btnLeaveTop").hidden = true; // nút Rời dự án chỉ đặt ở tab Thành viên

  const banner = $("#roleBanner");
  const msg = {
    MEMBER: `${icon("info", "ic-sm")}<span>Bạn là <b>Thành viên</b>: kéo thả các việc được giao cho bạn giữa To-Do, In Progress và In Review. Trưởng nhóm sẽ duyệt việc sang Done.</span>`,
    VIEWER: `${icon("eye", "ic-sm")}<span>Bạn đang ở <b>chế độ chỉ xem</b> – có thể theo dõi tiến độ nhưng không chỉnh sửa.</span>`,
    "": `${icon("shield", "ic-sm")}<span>Bạn đang xem với quyền <b>Quản trị viên hệ thống</b> (chỉ xem, không phải thành viên dự án).</span>`
  }[myRole];
  const closedMsg = `${icon("lock", "ic-sm")}<span>Dự án đã <b>đóng</b> – mọi công việc ở chế độ chỉ xem.${isLeader() ? " Bạn có thể mở lại dự án trong tab <b>Cài đặt</b>." : ""}</span>`;
  const pausedMsg = `${icon("clock", "ic-sm")}<span>Dự án đang <b>tạm dừng</b> – không thể thêm, sửa hay kéo thả công việc; mọi người vẫn xem và bình luận được.${isLeader() ? " Bạn có thể tiếp tục dự án trong tab <b>Cài đặt</b>." : ""}</span>`;
  const m = isClosed() ? closedMsg : isPaused() ? pausedMsg : msg;
  banner.hidden = !m;
  banner.className = "role-banner " + (isClosed() ? "rb-closed" : isPaused() ? "rb-paused" : myRole === "VIEWER" ? "rb-view" : myRole === "" ? "rb-admin" : "");
  banner.innerHTML = m || "";

  renderMembers();
  fillSettings();
  renderPhaseEditor();
  paint($("#pView"));
}

/* =========================================================
   Công việc: Kanban + Danh sách
   ========================================================= */
const addDaysISO = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const tq = () => $("#tSearch").value.trim();
function filtered() {
  const text = tq();
  const who = $("#tWho").value, pr = $("#tPrio").value, st = $("#tStatusF").value, du = $("#tDueF").value, ph = $("#tPhaseF").value;
  const today = todayISO(), week = addDaysISO(7);
  return tasks.filter((t) =>
    (pr === "all" || t.priority === pr) &&
    (st === "all" || t.status === st) &&
    (ph === "all" || (ph === "none" ? !t.phaseId : t.phaseId === ph)) &&
    (du === "all" || (du === "late" ? isOverdue(t) : du === "none" ? !t.due : (t.due && t.status !== "done" && t.due >= today && t.due <= week))) &&
    (who === "all" || (who === "mine" ? t.assigneeUid === ME.uid : who === "none" ? !t.assigneeUid : t.assigneeUid === who)) &&
    matches(text, t.title, t.description, t.assigneeUid ? uname(t.assigneeUid) : "", phaseName(t.phaseId)));
}
/* Bộ lọc giai đoạn, người thực hiện được dựng theo dữ liệu dự án */
function syncTaskFilters() {
  const ph = $("#tPhaseF"), cur = ph.value || "all";
  ph.hidden = !phases().length;
  ph.innerHTML = `<option value="all">Giai đoạn: Tất cả</option>` + phases().map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("") + `<option value="none">Chưa thuộc giai đoạn</option>`;
  ph.value = [...ph.options].some((o) => o.value === cur) ? cur : "all";
  const who = $("#tWho"), w = who.value || "all";
  who.innerHTML = `<option value="all">Tất cả công việc</option><option value="mine">Việc của tôi</option><option value="none">Chưa giao</option>` +
    project.memberIds.filter((u) => u !== ME.uid && project.members[u] !== "VIEWER").map((u) => `<option value="${u}">Giao cho: ${esc(uname(u))}</option>`).join("");
  who.value = [...who.options].some((o) => o.value === w) ? w : "all";
}
function renderTaskInfo() {
  const n = filtered().length, on = tq() || ["#tWho", "#tPrio", "#tStatusF", "#tDueF", "#tPhaseF"].some((s) => $(s).value && $(s).value !== "all");
  const box = $("#tInfo");
  box.hidden = !on;
  box.innerHTML = on ? `${icon("filter", "ic-sm")}Đang lọc: <b>${n}</b>/${tasks.length} công việc <button class="link" id="tClear">Xoá bộ lọc</button>` : "";
  paint(box);
  const c = $("#tClear");
  if (c) c.onclick = () => { $("#tSearch").value = ""; ["#tWho", "#tPrio", "#tStatusF", "#tDueF", "#tPhaseF"].forEach((s) => ($(s).value = "all")); renderTasks(); };
}
const phaseName = (id) => (phases().find((p) => p.id === id) || {}).name || "";

// Tên ngắn trên thẻ công việc: tên dài chỉ giữ hai chữ cuối (vd. "Văn An")
function shortName(n) { const w = String(n || "").trim().split(/\s+/); return n && n.length > 10 && w.length > 2 ? w.slice(-2).join(" ") : n; }

function taskCard(t) {
  const pr = PRIORITY[t.priority] || PRIORITY.mid;
  const late = isOverdue(t);
  const u = t.assigneeUid ? users[t.assigneeUid] : null;
  const mine = t.assigneeUid === ME.uid;
  const ph = phaseName(t.phaseId);
  const review = isLeader() && !tasksLocked() && t.status === "review"
    ? `<div class="review-actions"><button class="btn btn-sm btn-ghost" data-back="${t.id}">Trả lại</button><button class="btn btn-sm btn-primary" data-approve="${t.id}">${icon("check", "ic-sm")}Duyệt</button></div>` : "";
  return `<article class="task ${pr.cls} ${canDrag(t) ? "" : "readonly"} ${mine ? "is-mine" : ""}" ${canDrag(t) ? 'draggable="true"' : ""} data-id="${t.id}">
    <div class="task-top"><h4>${highlight(t.title, tq())}</h4>${mine ? `<span class="mine-tag">Của tôi</span>` : ""}</div>
    ${ph ? `<span class="phase-tag">${icon("flag", "ic-xs")}${esc(ph)}</span>` : ""}
    ${t.description ? `<p class="desc">${esc(t.description.length > 90 ? t.description.slice(0, 90) + "…" : t.description)}</p>` : ""}
    <div class="row ${late ? "overdue" : ""}">${icon("calendar", "ic-sm")}<span>${t.due ? "Hạn chót: " + fmtDate(t.due) : "Không có hạn"}${late ? " · Quá hạn" : ""}</span></div>
    <div class="task-foot"><span class="person">${u ? avatar(u) + `<span class="pn" title="${esc(u.name)}">${esc(shortName(u.name))}</span>` : `<span class="muted">Chưa giao</span>`}</span><span class="pill ${pr.pill}">${pr.label}</span></div>
    ${review}
  </article>`;
}

function renderBoard() {
  const list = filtered();
  $$("#board .col").forEach((col) => {
    const st = col.dataset.status;
    const items = list.filter((t) => t.status === st);
    $(".col-body", col).innerHTML = items.map(taskCard).join("") || `<div class="col-empty">Chưa có công việc</div>`;
    $(".num", col).textContent = tasks.filter((t) => t.status === st).length;
  });
  paint($("#board"));
  bindCards();
}

function renderList() {
  $("#listBody").innerHTML = filtered().map((t) => {
    const s = STATUS[t.status], pr = PRIORITY[t.priority] || PRIORITY.mid;
    const u = t.assigneeUid ? users[t.assigneeUid] : null;
    return `<tr data-id="${t.id}" class="clickable"><td><span class="task-title">${highlight(t.title, tq())}</span>${phaseName(t.phaseId) ? `<br><small class="muted">${esc(phaseName(t.phaseId))}</small>` : ""}</td>
      <td>${u ? `<span class="person">${avatar(u)}${esc(u.name)}</span>` : `<span class="muted">Chưa giao</span>`}</td>
      <td><span class="pill ${s.pill}">${s.label}</span></td><td><span class="pill ${pr.pill}">${pr.label}</span></td>
      <td class="${isOverdue(t) ? "late" : ""}">${t.due ? fmtDate(t.due) : "—"}</td></tr>`;
  }).join("") || `<tr><td colspan="5" class="empty">Chưa có công việc nào.</td></tr>`;
  paint($("#listBody"));
  $$("#listBody tr[data-id]").forEach((tr) => tr.addEventListener("click", () => openTask(tasks.find((t) => t.id === tr.dataset.id))));
}

function renderStats() {
  const total = tasks.length, done = tasks.filter((t) => t.status === "done").length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  $("#sTotal").textContent = total;
  $("#sDoing").textContent = tasks.filter((t) => t.status === "progress").length;
  $("#sReview").textContent = tasks.filter((t) => t.status === "review").length;
  $("#sLate").textContent = tasks.filter(isOverdue).length;
  $("#sLate").closest(".stat").classList.toggle("is-alert", tasks.filter(isOverdue).length > 0);
  $("#sPct").textContent = pct + "%";
  $("#sBar").style.width = pct + "%";
  $("#sDone").textContent = `${done}/${total} việc hoàn thành`;
}

const renderTasks = () => { if (project) syncTaskFilters(); renderBoard(); renderList(); renderStats(); renderCalendar(); renderReport(); syncPublic(); renderTaskInfo(); renderDocs(); };

/* ---------- Đồng bộ bản công khai (khi dự án bật công khai) ---------- */
let pubTimer = 0, lastPub = "";
function syncPublic(force) {
  if (!project || !project.isPublic || !(isLeader() || isMember())) return;
  clearTimeout(pubTimer);
  pubTimer = setTimeout(async () => {
    const snap = buildPublicSnapshot(project, tasks, users);
    const key = JSON.stringify(snap);
    if (!force && key === lastPub) return;
    try { await savePublicSnapshot(PID, snap); lastPub = key; } catch (e) { console.warn("public snapshot", e); }
  }, force ? 0 : 1200);
}

/* ---------- Kéo thả ---------- */
let dragId = null;
function bindCards() {
  $$("#board .task").forEach((el) => {
    el.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      openTask(tasks.find((t) => t.id === el.dataset.id));
    });
    if (el.getAttribute("draggable")) {
      el.addEventListener("dragstart", (e) => { dragId = el.dataset.id; el.classList.add("dragging"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", dragId); } catch (_) {} });
      el.addEventListener("dragend", () => { el.classList.remove("dragging"); $$("#board .col").forEach((c) => c.classList.remove("drag-over", "drag-deny")); });
    }
  });
  $$("[data-approve]").forEach((b) => b.onclick = () => moveTask(tasks.find((t) => t.id === b.dataset.approve), "done"));
  $$("[data-back]").forEach((b) => b.onclick = () => moveTask(tasks.find((t) => t.id === b.dataset.back), "progress"));
}
$$("#board .col").forEach((col) => {
  col.addEventListener("dragover", (e) => {
    const t = tasks.find((x) => x.id === dragId);
    if (!t) return;
    const ok = canMove(t, col.dataset.status);
    if (ok) e.preventDefault();
    col.classList.toggle("drag-over", ok);
    col.classList.toggle("drag-deny", !ok);
  });
  col.addEventListener("dragleave", (e) => { if (!col.contains(e.relatedTarget)) col.classList.remove("drag-over", "drag-deny"); });
  col.addEventListener("drop", (e) => {
    e.preventDefault();
    col.classList.remove("drag-over", "drag-deny");
    const t = tasks.find((x) => x.id === dragId);
    if (t && t.status !== col.dataset.status) moveTask(t, col.dataset.status);
  });
});

async function moveTask(t, to) {
  if (!t) return;
  if (!canMove(t, to)) {
    return toast(isClosed() ? "Dự án đã đóng – không thể thay đổi công việc." : isPaused() ? "Dự án đang tạm dừng – không thể thay đổi công việc." : isMember() && to === "done" ? "Chỉ trưởng nhóm mới duyệt việc sang Done." : "Bạn không có quyền di chuyển công việc này.", "lock");
  }
  const prev = t.status;
  t.status = to; renderTasks();            // cập nhật lạc quan
  try {
    await updateTask(PID, t.id, ME, withDoneDate({ status: to }, prev));
    const base = { projectId: PID, taskId: t.id };
    if (prev === "review" && to === "done" && isLeader()) {
      toast("Đã duyệt – chuyển sang Done", "check-circle");
      notify(ME, [t.assigneeUid], { ...base, type: "approve", text: `đã duyệt công việc “${t.title}” sang Done` });
      logActivity(PID, ME, "approve", `đã duyệt “${t.title}” sang Done`);
    } else if (prev === "review" && isLeader() && to !== "done") {
      toast("Đã trả lại công việc", "undo");
      notify(ME, [t.assigneeUid], { ...base, type: "return", text: `đã trả lại công việc “${t.title}” (${STATUS[to].label})` });
      logActivity(PID, ME, "return", `đã trả lại “${t.title}” về ${STATUS[to].label}`);
    } else {
      toast(`Đã chuyển “${t.title}” sang ${STATUS[to].label}`, "check-circle");
      if (to === "review" && !isLeader()) notify(ME, leaderIds(), { ...base, type: "review", text: `gửi “${t.title}” chờ bạn duyệt` });
      else if (isLeader() && t.assigneeUid) notify(ME, [t.assigneeUid], { ...base, type: "info", text: `đã chuyển “${t.title}” sang ${STATUS[to].label}` });
      logActivity(PID, ME, "move", `đã chuyển “${t.title}” từ ${STATUS[prev].label} sang ${STATUS[to].label}`);
    }
  } catch (e) { t.status = prev; renderTasks(); toast(dbError(e), "alert"); }
}

/* =========================================================
   Modal công việc + bình luận
   ========================================================= */
let editing = null;   // null = tạo mới
let unsubComments = null;
function assignable() {
  return project.memberIds.filter((u) => project.members[u] !== "VIEWER")
    .map((u) => users[u] || { uid: u, name: "Người dùng" })
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "vi"));
}
function dueError(due, prevDue) {
  if (!due) return "";
  if (due !== (prevDue || "") && due < todayISO()) return `Hạn chót công việc không được trước ngày hôm nay (${fmtDate(todayISO())}).`;
  if (project.endDate && due > project.endDate) return `Hạn chót công việc không được sau hạn chót dự án (${fmtDate(project.endDate)}).`;
  return "";
}
function showDueError(msg) { $("#fDueErr").textContent = msg; $("#fDueErr").hidden = !msg; $("#fDue").classList.toggle("invalid", !!msg); }

let presetCmQuery = "";
function openTask(t, presetStatus) {
  if (!t && t !== null && presetStatus === undefined) return;
  editing = t || null;
  const sel = $("#fAssignee");
  sel.innerHTML = `<option value="">— Chưa giao —</option>` + assignable().map((u) => `<option value="${u.uid}">${esc(u.name)}${u.uid === ME.uid ? " (tôi)" : ""}</option>`).join("");
  $("#fPhase").innerHTML = `<option value="">— Không thuộc giai đoạn —</option>` + phases().map((p) => `<option value="${esc(p.id)}">${esc(p.name)}</option>`).join("");
  $("#fPhaseWrap").hidden = !phases().length;
  $("#fTitle").value = t ? t.title : "";
  $("#fDesc").value = t ? t.description || "" : "";
  $("#fAssignee").value = t ? t.assigneeUid || "" : (isMember() ? ME.uid : "");
  $("#fStatus").value = t ? t.status : presetStatus || "todo";
  $("#fPriority").value = t ? t.priority || "mid" : "mid";
  $("#fDue").value = t ? t.due || "" : "";
  $("#fPhase").value = t ? t.phaseId || "" : "";
  $("#fDue").max = project.endDate || "";
  $("#fDue").min = t && t.due && t.due < todayISO() ? "" : todayISO();   // không chọn được ngày trước hôm nay
  showDueError("");

  // Quyền chỉnh trên form
  const own = ownEditable(t);
  const full = !tasksLocked() && (isLeader() || (!t && isMember()) || own);
  const statusOnly = !tasksLocked() && !!t && !own && isMember() && t.assigneeUid === ME.uid && t.status !== "done";
  ["#fTitle", "#fDesc", "#fPriority", "#fDue", "#fPhase"].forEach((s) => ($(s).disabled = !full));
  $("#fAssignee").disabled = !isLeader() || tasksLocked();
  $("#fStatus").disabled = !(full || statusOnly);
  $$("#fStatus option").forEach((o) => { o.disabled = isMember() && (o.value === "done" || (!t && o.value === "review")); });

  $("#tmTitle").textContent = t ? (full || statusOnly ? "Chi tiết công việc" : "Xem công việc") : "Thêm công việc";
  $("#tmBadge").innerHTML = t ? `<span class="pill ${STATUS[t.status].pill}">${STATUS[t.status].label}</span>` : "";
  const by = t && t.createdBy ? uname(t.createdBy) : "";
  $("#tmSub").textContent = t ? (by ? `Tạo bởi ${by}` : "") : (isMember() ? "Việc bạn tạo sẽ được giao cho chính bạn." : "Giao việc cho thành viên trong dự án.");
  $("#tmHint").textContent = isClosed() ? "Dự án đã đóng – chỉ xem. Trưởng nhóm có thể mở lại dự án trong tab Cài đặt." : isPaused() ? "Dự án đang tạm dừng – công việc chỉ xem được, bạn vẫn có thể bình luận. Trưởng nhóm có thể tiếp tục dự án trong tab Cài đặt." : !t ? (project.endDate ? `Hạn chót tối đa: ${fmtDate(project.endDate)} (hạn chót dự án).` : "") : own ? "Bạn tạo việc này nên có thể sửa hoặc xoá khi việc còn ở To-Do hoặc In Progress." : statusOnly ? "Bạn chỉ có thể đổi trạng thái của việc này (To-Do / In Progress / In Review)." :
    (!full ? (isMember() ? "Việc này không giao cho bạn nên bạn chỉ xem được." : myRole === "VIEWER" ? "Chế độ chỉ xem." : "") : "");
  $("#tmSave").hidden = !(full || statusOnly);
  $("#tmDelete").hidden = !(t && !tasksLocked() && (isLeader() || own));

  // Bình luận
  if (unsubComments) { unsubComments(); unsubComments = null; }
  $("#cmBox").hidden = !t;
  if (t) {
    const canWrite = !isClosed() && (isLeader() || isMember());
    $("#cmForm").hidden = !canWrite;
    $("#cmReadonly").hidden = canWrite || !myRole;
    $("#cmReadonly").textContent = isClosed() ? "Dự án đã đóng – không thể bình luận." : "Người xem chỉ đọc được bình luận.";
    $("#cmText").value = ""; $("#cmLinkUrl").value = ""; $("#cmLinkName").value = ""; $("#cmLinkRow").hidden = true;
    pendingFiles = []; renderPending();
    selecting = false; selected.clear(); $("#cmSelBar").hidden = true; $("#cmSelectBtn").hidden = true;
    $("#cmQ").value = presetCmQuery; presetCmQuery = ""; cmFilter = "all"; $$("#cmFilter [data-cf]").forEach((x) => x.classList.toggle("active", x.dataset.cf === "all"));
    $("#cmList").innerHTML = `<div class="cm-empty">Đang tải bình luận...</div>`;
    unsubComments = watchComments(PID, t.id, renderComments, (e) => { $("#cmList").innerHTML = `<div class="cm-empty">${esc(dbError(e))}</div>`; });
  }
  $("#taskModal").classList.add("open");
  if (full && !t) setTimeout(() => $("#fTitle").focus(), 60);
}
// Huỷ lắng nghe bình luận khi đóng modal
new MutationObserver(() => {
  if (!$("#taskModal").classList.contains("open") && unsubComments) { unsubComments(); unsubComments = null; }
}).observe($("#taskModal"), { attributes: true, attributeFilter: ["class"] });

function linkHost(url) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch (_) { return ""; } }
let lastComments = [];
let selecting = false;
const selected = new Set();           // khoá "commentId|fileId"
const canDelComment = (c) => (!isClosed() && (c.authorUid === ME.uid || isLeader())) || (ADMIN && !myRole);
function deletableFiles() {
  return lastComments.filter(canDelComment).flatMap((c) => (c.files || []).map((f) => ({ c, f, key: `${c.id}|${f.id}` })));
}
function updateSelBar() {
  const n = selected.size;
  $("#cmSelCount").textContent = n ? `Đã chọn ${n} tệp` : "Chưa chọn tệp nào";
  $("#cmSelDelete").disabled = !n;
  $("#cmSelDelete").lastChild.textContent = n ? `Xoá ${n} tệp` : "Xoá đã chọn";
  const all = deletableFiles();
  $("#cmSelAll").textContent = all.length && all.every((x) => selected.has(x.key)) ? "Bỏ chọn tất cả" : "Chọn tất cả";
}
function setSelecting(on) {
  selecting = on && !isClosed();
  if (!selecting) selected.clear();
  $("#cmSelBar").hidden = !selecting;
  renderComments(lastComments);
}
function commentTarget(c) {
  const ex = [c.text || "", ...(c.links || []).map((l) => (l.name ? l.name + " – " : "") + l.url)].filter(Boolean).join("\n");
  return { type: "comment", projectId: PID, projectName: project.name, taskId: editing.id, taskTitle: editing.title, commentId: c.id,
    targetUid: c.authorUid, targetName: c.authorName, excerpt: ex, files: (c.files || []).map((f) => f.name) };
}
let cmFilter = "all";
const cmQ = () => $("#cmQ").value.trim();
function cmVisible(c) {
  if (cmFilter === "files" && !(c.files || []).length) return false;
  if (cmFilter === "links" && !(c.links || []).length) return false;
  if (cmFilter === "mine" && c.authorUid !== ME.uid) return false;
  return matches(cmQ(), c.text, c.authorName, (c.links || []).map((l) => `${l.name || ""} ${l.url}`), (c.files || []).map((f) => f.name));
}
$("#cmQ").addEventListener("input", () => renderComments(lastComments));
$$("#cmFilter [data-cf]").forEach((b) => b.addEventListener("click", () => {
  cmFilter = b.dataset.cf; $$("#cmFilter [data-cf]").forEach((x) => x.classList.toggle("active", x === b)); renderComments(lastComments);
}));
function renderComments(all) {
  lastComments = all;
  const q = cmQ(), filtering = q || cmFilter !== "all";
  const list = all.filter(cmVisible);
  $("#cmFilter").hidden = all.length < 3 && !filtering;
  $("#cmFound").textContent = filtering ? `${list.length}/${all.length} bình luận` : "";
  // Bỏ các lựa chọn không còn tồn tại
  const valid = new Set(deletableFiles().map((x) => x.key));
  [...selected].forEach((k) => { if (!valid.has(k)) selected.delete(k); });
  if (selecting && !valid.size) { selecting = false; $("#cmSelBar").hidden = true; }
  $("#cmSelectBtn").hidden = selecting || !valid.size;
  $("#cmCount").textContent = all.length;
  $("#cmList").innerHTML = list.map((c) => {
    const mine = c.authorUid === ME.uid;
    const canDel = canDelComment(c);
    const links = (c.links || []).map((l) => `<a class="cm-file" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${icon("link", "ic-sm")}<span><b>${highlight(l.name || linkHost(l.url) || "Tài liệu", q)}</b><small>${highlight(linkHost(l.url), q)}</small></span></a>`).join("");
    const files = (c.files || []).map((f) => {
      const key = `${c.id}|${f.id}`;
      const pick = selecting && canDel ? `<label class="cm-pick" title="Chọn tệp này"><input type="checkbox" data-pick="${esc(key)}" ${selected.has(key) ? "checked" : ""}></label>` : "";
      const del = canDel && !selecting ? `<button type="button" class="cm-file-del" data-delfile="${esc(key)}" title="Xoá tệp ${esc(f.name)}">${icon("trash", "ic-sm")}</button>` : "";
      return `<div class="cm-file-row ${selected.has(key) ? "picked" : ""}">${pick}<button type="button" class="cm-file cm-doc" data-dl="${esc(key)}" title="Tải xuống ${esc(f.name)}">${fileBadge(f.name)}<span><b>${highlight(f.name, q)}</b><small>${fmtSize(f.size)} · Nhấn để tải xuống</small></span>${icon("download", "ic-sm")}</button>${del}</div>`;
    }).join("");
    return `<div class="cm ${mine ? "mine" : ""}">${avatar({ uid: c.authorUid, name: c.authorName })}
      <div class="cm-bubble"><div class="cm-meta"><b>${esc(c.authorName)}</b> ${rolePill(project.members[c.authorUid])}<small>${timeAgo(c.createdAt)}</small>
      ${!mine && !ADMIN && !selecting ? `<button type="button" class="cm-del cm-flag" data-flag="${c.id}" title="Báo cáo vi phạm">${icon("flag", "ic-xs")}</button>` : ""}
      ${canDel && !selecting ? `<button type="button" class="cm-del" data-del="${c.id}" title="Xoá bình luận">${icon("trash", "ic-xs")}</button>` : ""}</div>
      ${c.text ? `<p>${highlight(c.text, q).replace(/\n/g, "<br>")}</p>` : ""}${links}${files}</div></div>`;
  }).join("") || (filtering ? `<div class="cm-empty">Không có bình luận phù hợp với bộ lọc.</div>` : `<div class="cm-empty">Chưa có bình luận. Hãy trao đổi hoặc đính kèm tài liệu (Word, Excel, PDF...) cho công việc này.</div>`);
  paint($("#cmList"));
  const find = (key) => { const [cid, fid] = key.split("|"); const c = list.find((x) => x.id === cid); return { c, f: c && (c.files || []).find((y) => y.id === fid) }; };
  $$("#cmList [data-del]").forEach((b) => b.addEventListener("click", async () => {
    const c = list.find((x) => x.id === b.dataset.del);
    if (!c || !canDelComment(c)) return;
    const nf = (c.files || []).length;
    if (!(await confirmBox("Xoá bình luận?", `Bình luận${nf ? ` và ${nf} tệp đính kèm` : ""} sẽ bị xoá vĩnh viễn.`, "Xoá", true))) return;
    try { await deleteComment(PID, editing.id, c.id, c.files || []); toast("Đã xoá bình luận", "trash"); } catch (e) { toast(dbError(e), "alert"); }
  }));
  $$("#cmList [data-flag]").forEach((b) => b.addEventListener("click", () => {
    const c = list.find((x) => x.id === b.dataset.flag);
    if (c) openReport(commentTarget(c));
  }));
  $$("#cmList [data-delfile]").forEach((b) => b.addEventListener("click", async () => {
    const { c, f } = find(b.dataset.delfile);
    if (!c || !f || !canDelComment(c)) return;
    if (!(await confirmBox("Xoá tệp?", `“${f.name}” sẽ bị xoá vĩnh viễn khỏi bình luận.`, "Xoá tệp", true))) return;
    try { await removeCommentFiles(PID, editing.id, c, [f.id]); toast(`Đã xoá tệp “${f.name}”`, "trash"); } catch (e) { toast(dbError(e), "alert"); }
  }));
  $$("#cmList [data-pick]").forEach((cb) => cb.addEventListener("change", () => {
    cb.checked ? selected.add(cb.dataset.pick) : selected.delete(cb.dataset.pick);
    cb.closest(".cm-file-row").classList.toggle("picked", cb.checked);
    updateSelBar();
  }));
  $$("#cmList [data-dl]").forEach((b) => b.addEventListener("click", async () => {
    if (selecting) { const cb = b.parentElement.querySelector("[data-pick]"); if (cb) { cb.checked = !cb.checked; cb.dispatchEvent(new Event("change")); } return; }
    const { f } = find(b.dataset.dl);
    if (!f) return;
    const small = $("small", b), old = small.textContent; b.disabled = true; small.textContent = "Đang tải xuống...";
    try { await downloadFile(PID, f); } catch (e) { toast(e.message && !e.code ? e.message : dbError(e), "alert"); }
    finally { b.disabled = false; small.textContent = old; }
  }));
  if (selecting) updateSelBar();
  const box = $("#cmList"); if (!selecting && !filtering) box.scrollTop = box.scrollHeight; else if (filtering) box.scrollTop = 0;
}

$("#cmSelectBtn").addEventListener("click", () => setSelecting(true));
$("#cmSelCancel").addEventListener("click", () => setSelecting(false));
$("#cmSelAll").addEventListener("click", () => {
  const all = deletableFiles();
  const allOn = all.every((x) => selected.has(x.key));
  all.forEach((x) => (allOn ? selected.delete(x.key) : selected.add(x.key)));
  renderComments(lastComments);
});
$("#cmSelDelete").addEventListener("click", async () => {
  const picks = deletableFiles().filter((x) => selected.has(x.key));
  if (!picks.length) return;
  const names = picks.slice(0, 3).map((x) => `“${x.f.name}”`).join(", ") + (picks.length > 3 ? ` và ${picks.length - 3} tệp khác` : "");
  if (!(await confirmBox(`Xoá ${picks.length} tệp?`, `${names} sẽ bị xoá vĩnh viễn, không thể khôi phục.`, `Xoá ${picks.length} tệp`, true))) return;
  const btn = $("#cmSelDelete"); btn.disabled = true;
  const byComment = new Map();
  picks.forEach((x) => { if (!byComment.has(x.c.id)) byComment.set(x.c.id, { c: x.c, ids: [] }); byComment.get(x.c.id).ids.push(x.f.id); });
  let ok = 0;
  try {
    for (const { c, ids } of byComment.values()) { await removeCommentFiles(PID, editing.id, c, ids); ok += ids.length; }
    toast(`Đã xoá ${ok} tệp`, "trash");
    setSelecting(false);
  } catch (e) { toast(`${ok ? `Đã xoá ${ok} tệp. ` : ""}${dbError(e)}`, "alert"); }
  finally { btn.disabled = false; }
});

/* ---------- Đính kèm tệp ---------- */
let pendingFiles = [];
const extOf = (n) => (String(n).split(".").pop() || "").toLowerCase();
function fmtSize(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace(".0", "") + " MB" : Math.max(1, Math.round(b / 1024)) + " KB"; }
function fileBadge(name) {
  const e = extOf(name);
  const [t, c] = ["doc", "docx"].includes(e) ? ["W", "fb-word"] : ["xls", "xlsx", "csv"].includes(e) ? ["X", "fb-excel"] : ["ppt", "pptx"].includes(e) ? ["P", "fb-ppt"]
    : e === "pdf" ? ["PDF", "fb-pdf"] : ["zip", "rar"].includes(e) ? ["ZIP", "fb-zip"] : ["png", "jpg", "jpeg", "gif"].includes(e) ? ["IMG", "fb-img"] : ["TXT", "fb-txt"];
  return `<span class="file-badge ${c}">${t}</span>`;
}
function renderPending() {
  const box = $("#cmPending");
  box.hidden = !pendingFiles.length;
  box.innerHTML = pendingFiles.map((f, i) => `<span class="cm-chip">${fileBadge(f.name)}<span class="cm-chip-name">${esc(f.name)}</span><small>${fmtSize(f.size)}</small><button type="button" class="cm-chip-x" data-unpick="${i}" title="Bỏ tệp">${icon("close", "ic-xs")}</button></span>`).join("");
  paint(box);
  $$("#cmPending [data-unpick]").forEach((b) => b.addEventListener("click", () => { pendingFiles.splice(+b.dataset.unpick, 1); renderPending(); }));
}
$("#cmFileBtn").addEventListener("click", () => $("#cmFileInput").click());
$("#cmFileInput").addEventListener("change", (e) => {
  for (const f of [...e.target.files]) {
    if (!FILE_EXTS.includes(extOf(f.name))) { toast(`“${f.name}”: định dạng chưa hỗ trợ. Chỉ nhận Word, Excel, PowerPoint, PDF, TXT, CSV, ZIP/RAR và ảnh.`, "alert"); continue; }
    if (f.size > FILE_MAX_BYTES) { toast(`“${f.name}” lớn hơn 5 MB. Hãy nén lại hoặc dùng “Đính kèm link”.`, "alert"); continue; }
    if (pendingFiles.length >= FILE_MAX_PER_COMMENT) { toast(`Mỗi bình luận đính kèm tối đa ${FILE_MAX_PER_COMMENT} tệp.`, "alert"); break; }
    pendingFiles.push(f);
  }
  e.target.value = "";
  renderPending();
});

$("#cmAttach").addEventListener("click", () => { $("#cmLinkRow").hidden = !$("#cmLinkRow").hidden; if (!$("#cmLinkRow").hidden) $("#cmLinkUrl").focus(); });
["#cmLinkUrl", "#cmLinkName"].forEach((s) => $(s).addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); sendComment(); } }));
$("#cmText").addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); sendComment(); } });
$("#cmSend").addEventListener("click", sendComment);

async function sendComment() {
  if (!editing) return;
  const text = $("#cmText").value.trim();
  const url = $("#cmLinkUrl").value.trim(), name = $("#cmLinkName").value.trim();
  const links = [];
  if (url) {
    if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(url)) return toast("Link không hợp lệ – cần bắt đầu bằng http:// hoặc https://", "alert");
    links.push({ url, name: name.slice(0, 80) });
  }
  if (!text && !links.length && !pendingFiles.length) return $("#cmText").focus();
  const scr = await screenText([text, url, name, ...pendingFiles.map((f) => f.name)].filter(Boolean).join("\n"), "bình luận");
  if (!scr.ok) return;
  const btn = $("#cmSend"), label = btn.innerHTML; btn.disabled = true; $("#cmFileBtn").disabled = true;
  const t = editing;
  try {
    const files = [];
    for (let k = 0; k < pendingFiles.length; k++) {
      const f = pendingFiles[k];
      files.push(await uploadFile(PID, t.id, ME, f, (done, total) => {
        btn.textContent = `Đang tải lên ${pendingFiles.length > 1 ? `${k + 1}/${pendingFiles.length} · ` : ""}${Math.round((done / total) * 100)}%`;
      }));
    }
    btn.textContent = "Đang gửi...";
    const cref = await addComment(PID, t.id, ME, text, links, files);
    autoFlag(ME, { type: "comment", projectId: PID, projectName: project.name, taskId: t.id, taskTitle: t.title, commentId: cref.id,
      excerpt: [text, url].filter(Boolean).join("\n"), files: files.map((f) => f.name) }, scr.flags);
    $("#cmText").value = ""; $("#cmLinkUrl").value = ""; $("#cmLinkName").value = ""; $("#cmLinkRow").hidden = true;
    pendingFiles = []; renderPending();
    const what = files.length ? `${files.length} tệp` : "tài liệu";
    notify(ME, [t.assigneeUid, t.createdBy, ...leaderIds()], {
      projectId: PID, taskId: t.id, type: "comment",
      text: (links.length || files.length) && !text ? `đã đính kèm ${what} vào “${t.title}”` : `đã bình luận trong “${t.title}”: ${text.slice(0, 60)}${text.length > 60 ? "…" : ""}`
    });
  } catch (e) { toast(dbError(e), "alert"); }
  finally { btn.disabled = false; btn.innerHTML = label; $("#cmFileBtn").disabled = false; }
}

$("#fDue").addEventListener("change", () => showDueError(dueError($("#fDue").value, editing ? editing.due : "")));
$("#taskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("#tmSave");
  const title = $("#fTitle").value.trim();
  if (!title) return $("#fTitle").focus();
  const data = {
    title, description: $("#fDesc").value, assigneeUid: $("#fAssignee").value || null,
    status: $("#fStatus").value, priority: $("#fPriority").value, due: $("#fDue").value, phaseId: $("#fPhase").value
  };
  const full = isLeader() || (!editing && isMember()) || ownEditable(editing);
  if (full) { const err = dueError(data.due, editing ? editing.due : ""); showDueError(err); if (err) return $("#fDue").focus(); }
  if (full && !(await screenText(title + "\n" + data.description, "công việc")).ok) return;
  btn.disabled = true;
  try {
    if (!editing) {
      if (isMember()) { data.assigneeUid = ME.uid; if (!["todo", "progress"].includes(data.status)) data.status = "todo"; }
      const ref = await createTask(PID, ME, data);
      toast("Đã thêm công việc", "plus-circle");
      logActivity(PID, ME, "create", `đã tạo công việc “${data.title}”${data.assigneeUid && data.assigneeUid !== ME.uid ? ` và giao cho ${uname(data.assigneeUid)}` : ""}`);
      if (data.assigneeUid) notify(ME, [data.assigneeUid], { projectId: PID, taskId: ref.id, type: "assign", text: `đã giao cho bạn công việc “${data.title}”${data.due ? ` (hạn ${fmtDate(data.due)})` : ""}` });
    } else if (isLeader()) {
      const before = editing;
      await updateTask(PID, before.id, ME, withDoneDate({ title: data.title, description: data.description.trim(), assigneeUid: data.assigneeUid, status: data.status, priority: data.priority, due: data.due, phaseId: data.phaseId }, before.status));
      toast("Đã lưu công việc", "check-circle");
      if (data.assigneeUid && data.assigneeUid !== before.assigneeUid) {
        notify(ME, [data.assigneeUid], { projectId: PID, taskId: before.id, type: "assign", text: `đã giao cho bạn công việc “${data.title}”${data.due ? ` (hạn ${fmtDate(data.due)})` : ""}` });
        logActivity(PID, ME, "assign", `đã giao “${data.title}” cho ${uname(data.assigneeUid)}`);
      } else if (data.status !== before.status && before.status === "review" && data.status === "done") {
        notify(ME, [before.assigneeUid], { projectId: PID, taskId: before.id, type: "approve", text: `đã duyệt công việc “${data.title}” sang Done` });
        logActivity(PID, ME, "approve", `đã duyệt “${data.title}” sang Done`);
      } else logActivity(PID, ME, "edit", `đã cập nhật công việc “${data.title}”`);
    } else if (ownEditable(editing)) {
      const before = editing;
      const info = { title: data.title, description: data.description.trim(), priority: data.priority, due: data.due, phaseId: data.phaseId };
      const infoChanged = Object.keys(info).some((k) => (info[k] || "") !== (before[k] || ""));
      if (infoChanged) {
        await updateTask(PID, before.id, ME, info);
        logActivity(PID, ME, "edit", `đã cập nhật công việc “${data.title}”`);
      }
      if (data.status !== before.status) await moveTask({ ...before, ...info }, data.status);
      else toast("Đã lưu công việc", "check-circle");
    } else if (data.status !== editing.status) {
      await moveTask(editing, data.status);
    }
    $("#taskModal").classList.remove("open");
  } catch (err) { toast(dbError(err), "alert"); }
  finally { btn.disabled = false; }
});

$("#tmDelete").addEventListener("click", async () => {
  if (!editing) return;
  if (!(await confirmBox("Xoá công việc?", `“${editing.title}” và toàn bộ bình luận sẽ bị xoá vĩnh viễn.`, "Xoá", true))) return;
  const title = editing.title;
  try { await deleteTask(PID, editing.id); $("#taskModal").classList.remove("open"); toast("Đã xoá công việc", "trash"); logActivity(PID, ME, "delete", `đã xoá công việc “${title}”`); }
  catch (e) { toast(dbError(e), "alert"); }
});

$("#btnAddTask").addEventListener("click", () => openTask(null, "todo"));
$("#btnInvite").addEventListener("click", () => {
  document.querySelector('.tab[data-tab="tMembers"]').click();
  setTimeout(() => $("#iEmail").focus(), 50);
});
["#tSearch", "#tWho", "#tPrio", "#tStatusF", "#tDueF", "#tPhaseF"].forEach((s) => $(s).addEventListener(s === "#tSearch" ? "input" : "change", renderTasks));

/* =========================================================
   Lịch
   ========================================================= */
let calMonth = (() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); })();
function renderCalendar() {
  const y = calMonth.getFullYear(), m = calMonth.getMonth();
  $("#calTitle").textContent = `Tháng ${m + 1}, ${y}`;
  const start = (new Date(y, m, 1).getDay() + 6) % 7;     // Thứ 2 đầu tuần
  const days = new Date(y, m + 1, 0).getDate();
  const today = todayISO();
  const list = filtered();
  let html = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => `<div class="dow">${d}</div>`).join("");
  const cells = Math.ceil((start + days) / 7) * 7;
  for (let i = 0; i < cells; i++) {
    const d = i - start + 1;
    if (d < 1 || d > days) { html += `<div class="day out"></div>`; continue; }
    const iso = `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const evs = list.filter((t) => t.due === iso).map((t) => {
      const cls = t.status === "done" ? "ev-done" : (PRIORITY[t.priority] || PRIORITY.mid).cls;
      return `<div class="ev ${cls}" data-id="${t.id}" title="${esc(t.title)}">${t.status === "done" ? "✓ " : ""}${esc(t.title)}</div>`;
    }).join("");
    const end = project && project.endDate === iso ? `<div class="ev ev-deadline">${icon("flag", "ic-xs")}Hạn chót dự án</div>` : "";
    html += `<div class="day ${iso === today ? "today" : ""} ${iso < today ? "past" : ""}"><span class="n">${d}</span>${end}${evs}</div>`;
  }
  $("#calGrid").innerHTML = html;
  paint($("#calGrid"));
  $$("#calGrid .ev[data-id]").forEach((el) => el.addEventListener("click", () => openTask(tasks.find((t) => t.id === el.dataset.id))));
  const noDue = list.filter((t) => !t.due).length;
  $("#calNoDue").textContent = noDue ? `${noDue} công việc chưa có hạn chót nên không hiện trên lịch.` : "";
}
$("#calPrev").addEventListener("click", () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1); renderCalendar(); });
$("#calNext").addEventListener("click", () => { calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1); renderCalendar(); });
$("#calToday").addEventListener("click", () => { const d = new Date(); calMonth = new Date(d.getFullYear(), d.getMonth(), 1); renderCalendar(); });

/* =========================================================
   Báo cáo
   ========================================================= */
function phaseStats(ph) {
  const t = tasks.filter((x) => x.phaseId === ph.id);
  const done = t.filter((x) => x.status === "done").length;
  return { total: t.length, done, pct: t.length ? Math.round((done / t.length) * 100) : 0 };
}
function renderReport() {
  if (!project || !canReport()) return;
  const total = tasks.length, by = (s) => tasks.filter((t) => t.status === s).length;
  const done = by("done"), pct = total ? Math.round((done / total) * 100) : 0;
  $("#repSub").textContent = `Cập nhật lúc ${new Date().toLocaleString("vi-VN")} · ${total} công việc · ${project.memberIds.length} thành viên`;
  // Donut theo trạng thái
  const parts = ["done", "review", "progress", "todo"].map((s) => ({ s, n: by(s) }));
  let acc = 0;
  const stops = total ? parts.map(({ s, n }) => { const a = acc; acc += (n / total) * 100; return `${STATUS[s].color} ${a}% ${acc}%`; }).join(", ") : "#ece0ff 0 100%";
  $("#repDonut").style.background = `conic-gradient(${stops})`;
  $("#repPct").textContent = pct + "%";
  $("#repLegend").innerHTML = parts.map(({ s, n }) => `<div><span><i style="background:${STATUS[s].color}"></i>${STATUS[s].label}</span><b>${n}</b></div>`).join("") +
    `<div><span><i style="background:var(--red)"></i>Quá hạn</span><b>${tasks.filter(isOverdue).length}</b></div>`;
  // Đúng hạn / trễ hạn
  const doneDue = tasks.filter((t) => t.status === "done" && t.due);
  const ok = doneDue.filter((t) => onTime(t)).length, lateDone = doneDue.length - ok, lateOpen = tasks.filter(isOverdue).length;
  const otRate = doneDue.length ? Math.round((ok / doneDue.length) * 100) : 0;
  $("#repOnTime").innerHTML = `<div class="ot-grid">
    <div class="ot ok"><b>${ok}</b><span>Hoàn thành đúng hạn</span></div>
    <div class="ot warn"><b>${lateDone}</b><span>Hoàn thành trễ hạn</span></div>
    <div class="ot bad"><b>${lateOpen}</b><span>Đang quá hạn</span></div></div>
    <div class="meta-row"><div class="progress" style="flex:1"><span style="width:${otRate}%"></span></div><b>${otRate}%</b></div>
    <small class="muted">Tỷ lệ đúng hạn trên ${doneDue.length} việc đã hoàn thành có hạn chót</small>`;
  // Theo ưu tiên
  const maxP = Math.max(1, ...["high", "mid", "low"].map((p) => tasks.filter((t) => t.priority === p).length));
  $("#repPrio").innerHTML = ["high", "mid", "low"].map((p) => {
    const n = tasks.filter((t) => t.priority === p).length, d = tasks.filter((t) => t.priority === p && t.status === "done").length;
    return `<div class="bar-row"><span>${PRIORITY[p].label}</span><div class="bar"><span class="${PRIORITY[p].cls}" style="width:${(n / maxP) * 100}%"></span></div><b>${d}/${n}</b></div>`;
  }).join("");
  // Giai đoạn
  const ph = phases().slice().sort((a, b) => (a.due || "").localeCompare(b.due || ""));
  $("#repPhases").innerHTML = ph.map((p) => {
    const st = phaseStats(p);
    const cls = st.total && st.pct === 100 ? "done" : st.done > 0 || tasks.some((t) => t.phaseId === p.id && t.status !== "todo") ? "doing" : "";
    const late = p.due && p.due < todayISO() && st.pct < 100;
    return `<li class="${cls}"><span class="node">${icon("check", "ic-xs")}</span><div><b>${esc(p.name)}</b><small class="${late ? "late" : ""}">${p.due ? fmtDate(p.due) : "Chưa đặt hạn"}${late ? " · Trễ" : ""} · ${st.done}/${st.total} việc</small></div><div class="pct"><div class="progress thin"><span style="width:${st.pct}%"></span></div><em>${st.pct}%</em></div></li>`;
  }).join("");
  paint($("#repPhases"));
  $("#repPhasesHint").textContent = ph.length ? "" : (isLeader() ? "Chưa có giai đoạn – thêm ở tab Cài đặt." : "Dự án chưa chia giai đoạn.");
  // Thành viên
  $("#repMembers").innerHTML = project.memberIds.filter((u) => project.members[u] !== "VIEWER").map((u) => {
    const t = tasks.filter((x) => x.assigneeUid === u);
    const d = t.filter((x) => x.status === "done").length;
    const rate = t.length ? Math.round((d / t.length) * 100) : 0;
    const dd = t.filter((x) => x.status === "done" && x.due), okN = dd.filter((x) => onTime(x)).length;
    return `<tr><td><span class="person">${avatar(users[u] || { uid: u, name: "?" })}${esc(uname(u))}</span></td><td>${rolePill(project.members[u])}</td>
      <td>${t.length}</td><td>${t.filter((x) => x.status === "progress").length}</td><td>${t.filter((x) => x.status === "review").length}</td><td>${d}</td><td>${dd.length ? `${okN}/${dd.length}` : "—"}</td>
      <td class="${t.filter(isOverdue).length ? "late" : ""}">${t.filter(isOverdue).length}</td>
      <td><div class="meta-row" style="min-width:110px"><div class="progress" style="flex:1"><span style="width:${rate}%"></span></div><b>${rate}%</b></div></td></tr>`;
  }).join("") + (tasks.some((t) => !t.assigneeUid) ? `<tr><td colspan="2" class="muted">Chưa giao</td><td>${tasks.filter((t) => !t.assigneeUid).length}</td><td colspan="6"></td></tr>` : "");
  // Quá hạn / sắp đến hạn
  const soon = addDays(todayISO(), 7);
  const dueList = tasks.filter((t) => t.status !== "done" && t.due && t.due <= soon).sort((a, b) => a.due.localeCompare(b.due));
  $("#repDue").innerHTML = dueList.map((t) => `<tr class="clickable" data-id="${t.id}"><td>${esc(t.title)}</td><td>${t.assigneeUid ? esc(uname(t.assigneeUid)) : '<span class="muted">Chưa giao</span>'}</td>
    <td><span class="pill ${STATUS[t.status].pill}">${STATUS[t.status].label}</span></td><td class="${isOverdue(t) ? "late" : ""}">${fmtDate(t.due)}${isOverdue(t) ? " · Quá hạn" : ""}</td></tr>`).join("")
    || `<tr><td colspan="4" class="empty">Không có công việc quá hạn hoặc sắp đến hạn. 🎉</td></tr>`;
  $$("#repDue tr[data-id]").forEach((tr) => tr.addEventListener("click", () => openTask(tasks.find((t) => t.id === tr.dataset.id))));
}
$("#btnCsv").addEventListener("click", () => {
  const rows = [["Công việc", "Mô tả", "Giai đoạn", "Người thực hiện", "Trạng thái", "Ưu tiên", "Hạn chót", "Ngày hoàn thành", "Đúng hạn", "Quá hạn"]];
  tasks.forEach((t) => rows.push([t.title, t.description || "", phaseName(t.phaseId), t.assigneeUid ? uname(t.assigneeUid) : "", STATUS[t.status].label, (PRIORITY[t.priority] || PRIORITY.mid).label, t.due ? fmtDate(t.due) : "",
    doneDateOf(t) ? fmtDate(doneDateOf(t)) : "", onTime(t) === null ? "" : onTime(t) ? "Đúng hạn" : "Trễ hạn", isOverdue(t) ? "Có" : ""]));
  const csv = "\ufeff" + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `bao-cao-${(project.name || "du-an").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-")}-${todayISO()}.csv`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast("Đã xuất báo cáo CSV", "file");
});
$("#btnPrint").addEventListener("click", () => { document.body.classList.add("print-report"); window.print(); setTimeout(() => document.body.classList.remove("print-report"), 500); });

/* =========================================================
   Nhật ký hoạt động
   ========================================================= */
const ACT_ICON = { create: "plus-circle", move: "kanban", approve: "check-circle", return: "undo", assign: "user-plus", edit: "settings", delete: "trash", invite: "mail", join: "users", role: "shield", remove: "user-x", leave: "logout", project: "folder" };
function renderActivity() {
  const q = $("#actQ").value.trim(), sel = $("#actWho"), w = sel.value || "all";
  const actors = [...new Map(activity.map((a) => [a.actorUid, a.actorName])).entries()];
  sel.innerHTML = `<option value="all">Mọi người</option>` + actors.map(([u, n]) => `<option value="${esc(u)}">${esc(n)}</option>`).join("");
  sel.value = actors.some(([u]) => u === w) ? w : "all";
  const list = activity.filter((a) => (sel.value === "all" || a.actorUid === sel.value) && matches(q, a.actorName, a.text));
  $("#actNum").textContent = activity.length ? (q || sel.value !== "all" ? `${list.length}/${activity.length} hoạt động` : `${activity.length} hoạt động`) : "";
  $("#actList").innerHTML = list.slice(0, 200).map((a) => `<li><span class="act-ic">${icon(ACT_ICON[a.type] || "activity", "ic-sm")}</span>
    <div class="txt"><b>${highlight(a.actorName, q)}</b> ${highlight(a.text, q)}</div><time>${timeAgo(a.createdAt)}</time></li>`).join("")
    || `<li class="empty" style="border:none">${activity.length ? "Không có hoạt động phù hợp." : "Chưa có hoạt động nào."}</li>`;
  paint($("#actList"));
}

$("#actQ").addEventListener("input", renderActivity);
$("#actWho").addEventListener("change", renderActivity);

/* =========================================================
   Tài liệu: tìm mọi tệp & bình luận trong dự án
   ========================================================= */
let projFiles = [], projComments = null, docMode = "files", loadingCm = false;
const docQ = () => $("#docQ").value.trim();
function fillSelect(sel, opts, label) {
  const cur = sel.value || "all";
  sel.innerHTML = `<option value="all">${label}</option>` + opts.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("");
  sel.value = opts.some(([v]) => v === cur) ? cur : "all";
}
async function loadProjectComments() {
  if (loadingCm) return;
  loadingCm = true; renderDocs();
  try { projComments = await listProjectComments(PID, tasks.map((t) => t.id)); }
  catch (e) { toast(dbError(e), "alert"); projComments = []; }
  finally { loadingCm = false; renderDocs(); }
}
function renderDocs() {
  if (!project || !$("#docList")) return;
  const q = docQ(), kind = $("#docKind").value || "all", who = $("#docWho").value || "all", tk = $("#docTask").value || "all", sort = $("#docSort").value;
  const taskOf = (id) => tasks.find((t) => t.id === id);
  $("#fileCount").textContent = projFiles.length;
  $("#docFilesN").textContent = projFiles.length;
  $("#docCmN").textContent = projComments ? projComments.length : "…";
  $$("#docMode .chip").forEach((c) => c.classList.toggle("active", c.dataset.m === docMode));
  $("#docKind").hidden = docMode !== "files";
  if (docMode === "files") fillSelect($("#docKind"), Object.entries(FILE_KINDS).filter(([k]) => projFiles.some((f) => fileKind(f.name) === k)), "Loại tệp: Tất cả");
  const src = docMode === "files" ? projFiles : (projComments || []);
  fillSelect($("#docWho"), [...new Map(src.map((x) => docMode === "files" ? [x.uploaderUid, x.uploaderName] : [x.authorUid, x.authorName])).entries()], "Người đăng: Tất cả");
  fillSelect($("#docTask"), [...new Set(src.map((x) => x.taskId))].map((id) => [id, (taskOf(id) || {}).title || "(công việc đã xoá)"]), "Công việc: Tất cả");
  const box = $("#docList");
  let list, html;
  if (docMode === "files") {
    list = projFiles.filter((f) => (kind === "all" || fileKind(f.name) === kind) && (who === "all" || f.uploaderUid === who) && (tk === "all" || f.taskId === tk) &&
      matches(q, f.name, f.uploaderName, (taskOf(f.taskId) || {}).title));
    if (sort === "old") list = list.slice().reverse();
    if (sort === "name") list = list.slice().sort((a, b) => a.name.localeCompare(b.name, "vi"));
    if (sort === "size") list = list.slice().sort((a, b) => b.size - a.size);
    html = list.map((f) => { const t = taskOf(f.taskId); return `<div class="doc-row">${fileBadge(f.name)}
      <div class="doc-main"><b>${highlight(f.name, q)}</b><small>${fmtSize(f.size)} · ${highlight(f.uploaderName || "", q)} · ${timeAgo(f.createdAt)}</small></div>
      ${t ? `<button class="link doc-task" data-open-task="${esc(t.id)}" data-q="${esc(f.name)}">${icon("check-square", "ic-xs")}${highlight(t.title, q)}</button>` : `<span class="muted small-text">Công việc đã xoá</span>`}
      <button class="btn btn-sm btn-ghost" data-dlf="${esc(f.id)}">${icon("download", "ic-sm")}Tải xuống</button></div>`; }).join("");
  } else if (!projComments) {
    html = `<div class="empty-state small">${icon("message", "ic-lg")}<b>Tìm trong bình luận của ${tasks.length} công việc</b><p>Tải toàn bộ bình luận và link của dự án để tìm kiếm.</p>
      <button class="btn btn-primary btn-sm" id="docLoadCm" ${loadingCm ? "disabled" : ""}>${loadingCm ? "Đang tải..." : "Tải bình luận"}</button></div>`;
    list = [];
  } else {
    list = projComments.filter((c) => (who === "all" || c.authorUid === who) && (tk === "all" || c.taskId === tk) &&
      matches(q, c.text, c.authorName, (c.links || []).map((l) => `${l.name || ""} ${l.url}`), (c.files || []).map((f) => f.name), (taskOf(c.taskId) || {}).title));
    if (sort === "old") list = list.slice().reverse();
    html = `<div class="doc-refresh"><small class="muted">Đã tải ${projComments.length} bình luận${list.length > 300 ? " · hiển thị 300 kết quả đầu" : ""}</small><button class="link" id="docReload">${icon("undo", "ic-xs")}Tải lại</button></div>`;
    html += list.slice(0, 300).map((c) => { const t = taskOf(c.taskId);
      const links = (c.links || []).map((l) => `<a class="link small-text" href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${icon("link", "ic-xs")}${highlight(l.name || linkHost(l.url), q)}</a>`).join(" ");
      const fs = (c.files || []).map((f) => `<span class="pill pill-gray no-dot">${icon("paperclip", "ic-xs")}${highlight(f.name, q)}</span>`).join(" ");
      return `<div class="doc-row cm-row">${avatar({ uid: c.authorUid, name: c.authorName })}
        <div class="doc-main"><small><b>${highlight(c.authorName, q)}</b> · ${timeAgo(c.createdAt)}</small>${c.text ? `<p>${highlight(c.text.length > 300 ? c.text.slice(0, 300) + "…" : c.text, q)}</p>` : ""}${links || fs ? `<div class="doc-att">${links} ${fs}</div>` : ""}</div>
        ${t ? `<button class="link doc-task" data-open-task="${esc(t.id)}" data-q="${esc(q)}">${icon("check-square", "ic-xs")}${highlight(t.title, q)}</button>` : ""}</div>`; }).join("");
  }
  const filtering = q || [kind, who, tk].some((v) => v !== "all");
  $("#docInfo").hidden = !filtering || (docMode === "comments" && !projComments);
  $("#docInfo").innerHTML = `${icon("filter", "ic-sm")}Tìm thấy <b>${list.length}</b> ${docMode === "files" ? "tệp" : "bình luận"} <button class="link" id="docClear">Xoá bộ lọc</button>`;
  box.innerHTML = html || `<div class="empty">${filtering ? "Không có kết quả phù hợp." : docMode === "files" ? "Dự án chưa có tệp đính kèm nào. Đính kèm tệp trong bình luận của công việc." : "Dự án chưa có bình luận nào."}</div>`;
  paint(box); paint($("#docInfo"));
  const clr = $("#docClear"); if (clr) clr.onclick = () => { $("#docQ").value = ""; ["#docKind", "#docWho", "#docTask"].forEach((s) => ($(s).value = "all")); renderDocs(); };
  const lc = $("#docLoadCm"); if (lc) lc.onclick = loadProjectComments;
  const rl = $("#docReload"); if (rl) rl.onclick = loadProjectComments;
  $$("#docList [data-open-task]").forEach((b) => b.onclick = () => { const t = taskOf(b.dataset.openTask); if (t) { presetCmQuery = b.dataset.q || ""; openTask(t); } });
  $$("#docList [data-dlf]").forEach((b) => b.onclick = async () => {
    const f = projFiles.find((x) => x.id === b.dataset.dlf); if (!f) return;
    b.disabled = true;
    try { await downloadFile(PID, f); } catch (e) { toast(e.message && !e.code ? e.message : dbError(e), "alert"); } finally { b.disabled = false; }
  });
}
["#docQ", "#docKind", "#docWho", "#docTask", "#docSort"].forEach((s) => $(s).addEventListener(s === "#docQ" ? "input" : "change", renderDocs));
$$("#docMode .chip").forEach((c) => c.addEventListener("click", () => { docMode = c.dataset.m; ["#docWho", "#docTask"].forEach((s) => ($(s).value = "all")); renderDocs(); }));

/* =========================================================
   Thành viên
   ========================================================= */
function leaderCount() { return leaderIds().length; }

function renderMembers() {
  const order = { LEADER: 0, MEMBER: 1, VIEWER: 2 };
  const ids = project.memberIds.slice().sort((a, b) => order[project.members[a]] - order[project.members[b]] || uname(a).localeCompare(uname(b), "vi"));
  $("#memberList").innerHTML = ids.map((u) => {
    const info = users[u] || { uid: u, name: "Người dùng", email: "" };
    const role = project.members[u];
    const me = u === ME.uid;
    const n = tasks.filter((t) => t.assigneeUid === u && t.status !== "done").length;
    const roleCtl = isLeader() && !(me && leaderCount() === 1)
      ? `<select class="select select-sm" data-role-for="${u}">${Object.keys(ROLES).map((r) => `<option value="${r}" ${r === role ? "selected" : ""}>${ROLES[r].label}</option>`).join("")}</select>`
      : rolePill(role);
    const rm = isLeader() && !me ? `<button class="btn btn-sm btn-danger-soft" title="Xoá ${esc(info.name)} khỏi dự án" data-remove="${u}">${icon("user-x", "ic-sm")}Xoá khỏi dự án</button>` : "";
    const rp = !me && !ADMIN ? `<button class="icon-btn sm" title="Báo cáo tài khoản ${esc(info.name)}" data-report-user="${u}">${icon("flag", "ic-sm")}</button>` : "";
    return `<div class="member">${avatar(info, "lg")}
      <div class="m-info"><b>${esc(info.name)}${me ? ' <span class="muted">(bạn)</span>' : ""}</b><small>${esc(info.email || "")}</small></div>
      <span class="m-tasks muted">${n} việc đang làm</span>${roleCtl}${rm}${rp}</div>`;
  }).join("");

  const pend = Object.entries(project.pendingInvites || {});
  $("#pendingBox").innerHTML = pend.length ? `<h3 class="h3s">Đang chờ chấp nhận</h3>` + pend.map(([email, role]) =>
    `<div class="pending"><span class="ic ic-sm" data-icon="mail"></span><span class="p-email">${esc(email)}</span>${rolePill(role)}<button class="icon-btn sm" title="Huỷ lời mời" data-cancel="${esc(email)}">${icon("close", "ic-sm")}</button></div>`).join("") : "";

  paint($("#tMembers"));
  $$("[data-report-user]").forEach((b) => b.addEventListener("click", () => {
    const u = b.dataset.reportUser;
    openReport({ type: "user", projectId: PID, projectName: project.name, targetUid: u, targetName: uname(u), excerpt: `Tài khoản: ${uname(u)}${users[u] && users[u].email ? " (" + users[u].email + ")" : ""}` });
  }));
  $$("[data-role-for]").forEach((s) => s.addEventListener("change", async () => {
    const u = s.dataset.roleFor, to = s.value, from = project.members[u];
    if (from === "LEADER" && to !== "LEADER" && leaderCount() === 1) { s.value = from; return toast("Dự án cần ít nhất 1 trưởng nhóm.", "alert"); }
    try {
      await changeRole(PID, u, to);
      toast(`Đã đổi vai trò của ${uname(u)} thành ${ROLES[to].label}`, "shield");
      notify(ME, [u], { projectId: PID, type: "role", text: `đã đổi vai trò của bạn trong “${project.name}” thành ${ROLES[to].label}` });
      logActivity(PID, ME, "role", `đã đổi vai trò của ${uname(u)} từ ${ROLES[from].label} thành ${ROLES[to].label}`);
    } catch (e) { s.value = from; toast(dbError(e), "alert"); }
  }));
  $$("[data-remove]").forEach((b) => b.addEventListener("click", async () => {
    const u = b.dataset.remove, name = uname(u);
    if (project.members[u] === "LEADER" && leaderCount() === 1) return toast("Không thể xoá trưởng nhóm duy nhất.", "alert");
    const n = tasks.filter((t) => t.assigneeUid === u).length;
    if (!(await confirmBox("Xoá thành viên?", `${name} sẽ không còn truy cập dự án này.${n ? ` ${n} công việc đang giao cho người này sẽ chuyển về “Chưa giao” để phân công lại.` : ""}`, "Xoá khỏi dự án", true))) return;
    try {
      await removeMember(project, ME, u, { tasks, notices: [{ to: u, type: "removed", text: `đã xoá bạn khỏi dự án “${project.name}”` }] });
      toast(`Đã xoá ${name} khỏi dự án`, "user-x");
      logActivity(PID, ME, "remove", `đã xoá ${name} khỏi dự án${n ? ` (${n} công việc chuyển về Chưa giao)` : ""}`);
    } catch (e) { toast(dbError(e), "alert"); }
  }));
  $$("[data-cancel]").forEach((b) => b.addEventListener("click", async () => {
    try { await cancelInvite(PID, b.dataset.cancel); toast("Đã huỷ lời mời", "close"); } catch (e) { toast(dbError(e), "alert"); }
  }));
}

$("#inviteForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = $("#iEmail").value.trim().toLowerCase(), role = $("#iRole").value;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return toast("Email không hợp lệ.", "alert");
  if (Object.values(users).some((u) => (u.email || "").toLowerCase() === email && project.memberIds.includes(u.uid))) return toast("Người này đã là thành viên dự án.", "info");
  if ((project.pendingInvites || {})[email]) return toast("Email này đã được mời và đang chờ chấp nhận.", "info");
  const btn = e.target.querySelector("[type=submit]"); btn.disabled = true;
  try {
    // Chỉ gửi lời mời khi email đã có tài khoản trên website
    const target = await findUserByEmail(email);
    if (!target) return toast(`Tài khoản ${email} chưa tồn tại trên website. Hãy nhờ người này đăng ký tài khoản trước rồi mời lại.`, "alert");
    if (project.memberIds.includes(target.uid)) return toast("Người này đã là thành viên dự án.", "info");
    await inviteMember(project, ME, email, role); e.target.reset(); toast(`Đã gửi lời mời tới ${email}`, "mail"); logActivity(PID, ME, "invite", `đã mời ${email} làm ${ROLES[role].label}`);
  } catch (err) { toast(dbError(err), "alert"); }
  finally { btn.disabled = false; }
});

async function leave() {
  if (isLeader() && leaderCount() === 1) return toast("Bạn là trưởng nhóm duy nhất. Hãy chuyển quyền trưởng nhóm cho người khác trước khi rời.", "alert");
  const n = tasks.filter((t) => t.assigneeUid === ME.uid).length;
  if (!(await confirmBox("Rời dự án?", `Bạn sẽ không còn truy cập “${project.name}”.${n ? ` ${n} công việc đang giao cho bạn sẽ chuyển về “Chưa giao”.` : ""}`, "Rời dự án", true))) return;
  try {
    await logActivity(PID, ME, "leave", `đã rời dự án${n ? ` (${n} công việc chuyển về Chưa giao)` : ""}`);
    await leaveProject(project, ME, { tasks, notices: leaderIds().map((to) => ({ to, type: "leave", text: `đã rời dự án “${project.name}”` })) });
    location.href = "dashboard.html";
  } catch (e) { toast(dbError(e), "alert"); }
}
$("#btnLeave").addEventListener("click", leave);
$("#btnLeaveTop").addEventListener("click", leave);

/* =========================================================
   Cài đặt + giai đoạn
   ========================================================= */
function fillPublic() {
  if (!isLeader()) return;
  $("#sPublic").checked = !!project.isPublic;
  const url = new URL("public.html?id=" + encodeURIComponent(PID), location.href).href;
  $("#sPublicUrl").value = url;
  $("#sOpenPublic").href = url;
  $("#sPublicLink").hidden = !project.isPublic;
  const hb = $("#sHiddenNote");
  hb.hidden = !project.hiddenByAdmin;
  if (project.hiddenByAdmin) hb.innerHTML = `${icon("octagon", "ic-sm")}<span><b>Quản trị viên đã ẩn dự án khỏi trang công khai</b> vì vi phạm Tiêu chuẩn cộng đồng${project.hiddenReason ? `: ${esc(project.hiddenReason)}` : ""}. Hãy chỉnh sửa nội dung vi phạm; chỉ quản trị viên mới gỡ ẩn được.</span>`;
  paint(hb);
}
$("#sPublic").addEventListener("change", async (e) => {
  const on = e.target.checked;
  e.target.disabled = true;
  try {
    if (on) {
      if (project.hiddenByAdmin) { e.target.checked = false; toast("Dự án đã bị quản trị viên ẩn khỏi trang công khai vì vi phạm Tiêu chuẩn cộng đồng nên không bật công khai được.", "alert"); return; }
      await updateProjectInfo(PID, { isPublic: true });
      project.isPublic = true;
      await savePublicSnapshot(PID, buildPublicSnapshot(project, tasks, users));
      toast("Dự án đã được công khai", "eye");
      logActivity(PID, ME, "project", "đã bật công khai dự án");
    } else {
      await deletePublicSnapshot(PID);
      await updateProjectInfo(PID, { isPublic: false });
      toast("Đã tắt công khai dự án", "lock");
      logActivity(PID, ME, "project", "đã tắt công khai dự án");
    }
  } catch (err) { e.target.checked = !on; toast(dbError(err), "alert"); }
  finally { e.target.disabled = false; }
});
$("#sCopy").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText($("#sPublicUrl").value); toast("Đã sao chép link công khai", "link"); }
  catch (_) { $("#sPublicUrl").select(); toast("Nhấn Ctrl + C để sao chép", "link"); }
});

function fillSettings() {
  fillPublic();
  if (!isLeader() || document.activeElement?.closest("#settingsForm")) return;
  $("#sName").value = project.name || "";
  $("#sDesc").value = project.description || "";
  $("#sStart").value = project.startDate || "";
  $("#sEnd").value = project.endDate || "";
  $("#sEnd").min = project.endDate && project.endDate <= todayISO() ? "" : addDaysISO(1);
  $("#sStatus").value = project.status || "ACTIVE";
}
function settingsEndError() {
  const s = $("#sStart").value, en = $("#sEnd").value;
  if (!en) return "Dự án cần có hạn chót.";
  if (en !== (project.endDate || "") && en <= todayISO()) return `Hạn chót phải sau ngày hôm nay (${fmtDate(todayISO())}).`;
  if (s && en <= s) return "Hạn chót phải sau ngày bắt đầu.";
  const latest = tasks.map((t) => t.due).filter(Boolean).sort().pop();
  if (latest && en < latest) return `Hạn chót không được sớm hơn công việc có hạn muộn nhất (${fmtDate(latest)}).`;
  return "";
}
$("#sEnd").addEventListener("change", () => { const m = settingsEndError(); $("#sEndErr").textContent = m; $("#sEndErr").hidden = !m; $("#sEnd").classList.toggle("invalid", !!m); });
$("#settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#sName").value.trim();
  if (!name) return;
  const err = settingsEndError();
  $("#sEndErr").textContent = err; $("#sEndErr").hidden = !err; $("#sEnd").classList.toggle("invalid", !!err);
  if (err) return;
  const scr = await screenText(name + "\n" + $("#sDesc").value, "thông tin dự án");
  if (!scr.ok) return;
  try {
    await updateProjectInfo(PID, { name, description: $("#sDesc").value.trim(), startDate: $("#sStart").value, endDate: $("#sEnd").value, status: $("#sStatus").value });
    toast("Đã lưu thông tin dự án", "check-circle");
    autoFlag(ME, { type: "project", projectId: PID, projectName: name, excerpt: name + "\n" + $("#sDesc").value.trim() }, scr.flags);
    logActivity(PID, ME, "project", "đã cập nhật thông tin dự án");
  } catch (err2) { toast(dbError(err2), "alert"); }
});
$("#btnDelete").addEventListener("click", async () => {
  if (!(await confirmBox("Xoá vĩnh viễn dự án?", `“${project.name}” và toàn bộ ${tasks.length} công việc, bình luận, nhật ký sẽ bị xoá, không thể khôi phục.`, "Xoá dự án", true))) return;
  try { await deleteProject(PID); location.href = "dashboard.html"; } catch (e) { toast(dbError(e), "alert"); }
});

function renderPhaseEditor() {
  if (!isLeader()) return;
  const list = phases().slice().sort((a, b) => (a.due || "9").localeCompare(b.due || "9"));
  $("#phaseList").innerHTML = list.map((p) => {
    const st = phaseStats(p);
    return `<div class="ph-row"><span class="ic ic-sm" data-icon="flag"></span><b>${esc(p.name)}</b><small class="muted">${p.due ? fmtDate(p.due) : "Chưa đặt hạn"} · ${st.total} việc</small>
      <button type="button" class="icon-btn sm" data-del-phase="${esc(p.id)}" title="Xoá giai đoạn">${icon("close", "ic-sm")}</button></div>`;
  }).join("") || `<div class="muted small-text" style="margin:0 0 10px">Chưa có giai đoạn nào.</div>`;
  $("#phDate").max = project.endDate || "";
  $("#phDate").min = todayISO();
  paint($("#phaseList"));
  $$("[data-del-phase]").forEach((b) => b.addEventListener("click", async () => {
    const ph = phases().find((p) => p.id === b.dataset.delPhase);
    const used = tasks.filter((t) => t.phaseId === ph.id).length;
    if (!(await confirmBox("Xoá giai đoạn?", `“${ph.name}” sẽ bị xoá${used ? `; ${used} công việc sẽ không còn thuộc giai đoạn nào` : ""}.`, "Xoá", true))) return;
    try { await updateProjectInfo(PID, { phases: phases().filter((p) => p.id !== ph.id) }); toast("Đã xoá giai đoạn", "trash"); } catch (e) { toast(dbError(e), "alert"); }
  }));
}
$("#phaseForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#phName").value.trim(), due = $("#phDate").value;
  if (!name) return $("#phName").focus();
  if (due && due < todayISO()) return toast(`Hạn giai đoạn không được trước ngày hôm nay (${fmtDate(todayISO())}).`, "alert");
  if (due && project.endDate && due > project.endDate) return toast(`Hạn giai đoạn không được sau hạn chót dự án (${fmtDate(project.endDate)}).`, "alert");
  if (phases().length >= 12) return toast("Tối đa 12 giai đoạn.", "alert");
  if (!(await screenText(name, "giai đoạn")).ok) return;
  try {
    await updateProjectInfo(PID, { phases: phases().concat([{ id: "ph" + Date.now().toString(36), name, due }]) });
    e.target.reset(); toast("Đã thêm giai đoạn", "flag");
    logActivity(PID, ME, "project", `đã thêm giai đoạn “${name}”`);
  } catch (err) { toast(dbError(err), "alert"); }
});

/* =========================================================
   Khởi động
   ========================================================= */
(async () => {
  if (!PID) { await initShell({ active: "dashboard" }); return showState("folder", "Không tìm thấy dự án", "Đường dẫn thiếu mã dự án."); }
  const r = await initShell({ active: "project:" + PID });
  ME = r.user; ADMIN = r.admin;

  watchProject(PID, async (p) => {
    if (!p) return showState("folder", "Dự án không tồn tại", "Dự án có thể đã bị xoá.");
    project = p;
    myRole = p.members[ME.uid] || "";
    if (!myRole && !ADMIN) return showState("lock", "Bạn không còn là thành viên dự án này");
    $("#pState").hidden = true;
    $("#pView").hidden = false;
    await renderHeader();
    if (!unsubTasks) {
      unsubTasks = watchTasks(PID, async (list) => {
        tasks = list;
        const extra = [...new Set(list.map((t) => t.assigneeUid).concat(list.map((t) => t.createdBy)).filter((u) => u && !users[u]))];
        if (extra.length) Object.assign(users, await getUsers(extra));
        renderTasks(); renderMembers(); renderPhaseEditor();
        const tid = params.get("task");
        if (tid && !openedFromLink) { openedFromLink = true; const t = tasks.find((x) => x.id === tid); if (t) openTask(t); }
      }, (e) => toast(dbError(e), "alert"));
      unsubAct = watchActivity(PID, (list) => { activity = list; renderActivity(); }, (e) => console.warn("activity", e));
      watchFiles(PID, (list) => { projFiles = list; renderDocs(); }, (e) => console.warn("files", e));
    } else renderTasks();
  }, (err) => {
    if (err.code === "permission-denied") showState("lock", "Bạn không có quyền xem dự án này", "Chỉ thành viên của dự án mới xem được. Hãy nhờ trưởng nhóm gửi lời mời.");
    else showState("alert", "Không tải được dự án", esc(dbError(err)));
  });
})();

/* Ô tìm kiếm / bộ lọc chỉ áp dụng cho các tab công việc */
$$(".tabs .tab").forEach((tab) => tab.addEventListener("click", () => {
  const taskTab = ["tKanban", "tList", "tCal"].includes(tab.dataset.tab);
  $(".tabs-row .toolbar").style.display = taskTab ? "" : "none";
  $("#tInfo").classList.toggle("off", !taskTab);
}));
