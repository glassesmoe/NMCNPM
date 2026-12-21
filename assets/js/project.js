/* Trang Dự án: bảng Kanban + thành viên + cài đặt, quyền theo vai trò của người đang xem */
import { initShell, esc, icon, paint, toast, rolePill, coverFor, avatar, confirmBox } from "./shell.js";
import {
  watchProject, watchTasks, createTask, updateTask, deleteTask, getUsers,
  inviteMember, cancelInvite, changeRole, removeMember, leaveProject, updateProjectInfo, deleteProject,
  ROLES, STATUS, PRIORITY, PROJECT_STATUS, isOverdue, fmtDate, dbError
} from "./data.js";

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
const params = new URLSearchParams(location.search);
const PID = params.get("id");

let ME = null, ADMIN = false;
let project = null, tasks = [], users = {};
let myRole = "";              // LEADER | MEMBER | VIEWER | "" (admin chỉ xem)
let unsubTasks = null;
let openedFromLink = false;

/* ---------- Quyền ---------- */
const isLeader = () => myRole === "LEADER";
const isMember = () => myRole === "MEMBER";
function canMove(t, to) {
  if (isLeader()) return true;
  if (isMember()) return t.assigneeUid === ME.uid && t.status !== "done" && to !== "done";
  return false;
}
const canDrag = (t) => isLeader() || (isMember() && t.assigneeUid === ME.uid && t.status !== "done");
const canCreate = () => isLeader() || isMember();

/* ---------- Trạng thái trang ---------- */
function showState(iconName, title, text) {
  $("#pView").hidden = true;
  const s = $("#pState");
  s.hidden = false;
  s.innerHTML = `${icon(iconName, "ic-lg")}<b>${esc(title)}</b>${text ? `<p>${text}</p>` : ""}<a class="btn btn-primary btn-sm" href="dashboard.html">Về trang Tổng quan</a>`;
  paint(s);
  document.documentElement.classList.remove("auth-pending");
}

/* ---------- Header + phần theo vai trò ---------- */
async function renderHeader() {
  const p = project;
  document.title = `${p.name} – TaskManager`;
  const cv = coverFor(p.id);
  const cover = $("#pCover");
  cover.className = "cover-lg thumb " + cv.cls;
  cover.innerHTML = icon(cv.icon, "ic-lg");
  $("#crumbName").textContent = p.name;
  $("#pName").textContent = p.name;
  $("#pRole").innerHTML = myRole ? rolePill(myRole) : `<span class="pill pill-red">Quản trị viên (chỉ xem)</span>`;
  const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE;
  $("#pStatus").innerHTML = `<span class="pill ${st.pill} no-dot">${st.label}</span>`;
  $("#pDesc").textContent = p.description || "Chưa có mô tả.";
  $("#pDates").textContent = `${fmtDate(p.startDate)} – ${fmtDate(p.endDate)}`;

  users = await getUsers(p.memberIds);
  const ids = p.memberIds.slice(0, 5);
  $("#pAvatars").innerHTML = ids.map((u) => avatar(users[u])).join("") + (p.memberIds.length > 5 ? `<span class="avatar more">+${p.memberIds.length - 5}</span>` : "");
  $("#memCount").textContent = p.memberIds.length;

  $("#btnInvite").hidden = !isLeader();
  $("#btnAddTask").hidden = !canCreate();
  $("#tabSettings").hidden = !isLeader();
  $("#inviteBox").hidden = !isLeader();
  $("#btnLeave").hidden = !myRole;

  const banner = $("#roleBanner");
  const msg = {
    MEMBER: `${icon("info", "ic-sm")}<span>Bạn là <b>Thành viên</b>: kéo thả các việc được giao cho bạn giữa To-Do, In Progress và In Review. Trưởng nhóm sẽ duyệt việc sang Done.</span>`,
    VIEWER: `${icon("eye", "ic-sm")}<span>Bạn đang ở <b>chế độ chỉ xem</b> – có thể theo dõi tiến độ nhưng không chỉnh sửa.</span>`,
    "": `${icon("shield", "ic-sm")}<span>Bạn đang xem với quyền <b>Quản trị viên hệ thống</b> (chỉ xem, không phải thành viên dự án).</span>`
  }[myRole];
  banner.hidden = !msg;
  banner.className = "role-banner " + (myRole === "VIEWER" ? "rb-view" : myRole === "" ? "rb-admin" : "");
  banner.innerHTML = msg || "";

  renderMembers();
  fillSettings();
  paint($("#pView"));
}

/* ---------- Công việc ---------- */
function filtered() {
  const text = $("#tSearch").value.trim().toLowerCase();
  const who = $("#tWho").value, pr = $("#tPrio").value;
  return tasks.filter((t) =>
    (pr === "all" || t.priority === pr) &&
    (who === "all" || (who === "mine" ? t.assigneeUid === ME.uid : !t.assigneeUid)) &&
    ((t.title || "") + " " + (t.description || "")).toLowerCase().includes(text));
}

function taskCard(t) {
  const pr = PRIORITY[t.priority] || PRIORITY.mid;
  const late = isOverdue(t);
  const u = t.assigneeUid ? users[t.assigneeUid] : null;
  const mine = t.assigneeUid === ME.uid;
  const review = isLeader() && t.status === "review"
    ? `<div class="review-actions"><button class="btn btn-sm btn-ghost" data-back="${t.id}">Trả lại</button><button class="btn btn-sm btn-primary" data-approve="${t.id}">${icon("check", "ic-sm")}Duyệt</button></div>` : "";
  return `<article class="task ${pr.cls} ${canDrag(t) ? "" : "readonly"} ${mine ? "is-mine" : ""}" ${canDrag(t) ? 'draggable="true"' : ""} data-id="${t.id}">
    <div class="task-top"><h4>${esc(t.title)}</h4>${mine ? `<span class="mine-tag">Của tôi</span>` : ""}</div>
    ${t.description ? `<p class="desc">${esc(t.description.length > 90 ? t.description.slice(0, 90) + "…" : t.description)}</p>` : ""}
    <div class="row ${late ? "overdue" : ""}">${icon("calendar", "ic-sm")}<span>${t.due ? "Hạn chót: " + fmtDate(t.due) : "Không có hạn"}${late ? " · Quá hạn" : ""}</span></div>
    <div class="task-foot"><span class="person">${u ? avatar(u) + esc(u.name) : `<span class="muted">Chưa giao</span>`}</span><span class="pill ${pr.pill}">${pr.label}</span></div>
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
    return `<tr data-id="${t.id}" class="clickable"><td><span class="task-title">${esc(t.title)}</span></td>
      <td>${u ? `<span class="person">${avatar(u)}${esc(u.name)}</span>` : `<span class="muted">Chưa giao</span>`}</td>
      <td><span class="pill ${s.pill}">${s.label}</span></td><td><span class="pill ${pr.pill}">${pr.label}</span></td>
      <td class="${isOverdue(t) ? "late" : ""}">${t.due ? fmtDate(t.due) : "—"}</td></tr>`;
  }).join("") || `<tr><td colspan="5" class="empty">Chưa có công việc nào.</td></tr>`;
  $$("#listBody tr[data-id]").forEach((tr) => tr.addEventListener("click", () => openTask(tasks.find((t) => t.id === tr.dataset.id))));
}

function renderStats() {
  const total = tasks.length, done = tasks.filter((t) => t.status === "done").length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  $("#sTotal").textContent = total;
  $("#sDoing").textContent = tasks.filter((t) => t.status === "progress").length;
  $("#sReview").textContent = tasks.filter((t) => t.status === "review").length;
  $("#sLate").textContent = tasks.filter(isOverdue).length;
  $("#sPct").textContent = pct + "%";
  $("#sBar").style.width = pct + "%";
  $("#sDone").textContent = `${done}/${total} việc hoàn thành`;
}

const renderTasks = () => { renderBoard(); renderList(); renderStats(); };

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
  $$("[data-approve]").forEach((b) => b.onclick = () => moveTask(tasks.find((t) => t.id === b.dataset.approve), "done", "Đã duyệt – chuyển sang Done"));
  $$("[data-back]").forEach((b) => b.onclick = () => moveTask(tasks.find((t) => t.id === b.dataset.back), "progress", "Đã trả lại – chuyển về In Progress"));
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

async function moveTask(t, to, msg) {
  if (!t) return;
  if (!canMove(t, to)) {
    return toast(isMember() && to === "done" ? "Chỉ trưởng nhóm mới duyệt việc sang Done." : "Bạn không có quyền di chuyển công việc này.", "lock");
  }
  const prev = t.status;
  t.status = to; renderTasks();            // cập nhật lạc quan
  try { await updateTask(PID, t.id, ME, { status: to }); toast(msg || `Đã chuyển “${t.title}” sang ${STATUS[to].label}`, "check-circle"); }
  catch (e) { t.status = prev; renderTasks(); toast(dbError(e), "alert"); }
}

/* ---------- Modal công việc ---------- */
let editing = null;   // null = tạo mới
function assignable() {
  return project.memberIds.filter((u) => project.members[u] !== "VIEWER")
    .map((u) => users[u] || { uid: u, name: "Người dùng" })
    .sort((a, b) => (a.name || "").localeCompare(b.name || "", "vi"));
}
function openTask(t, presetStatus) {
  editing = t || null;
  const f = $("#taskForm");
  const sel = $("#fAssignee");
  sel.innerHTML = `<option value="">— Chưa giao —</option>` + assignable().map((u) => `<option value="${u.uid}">${esc(u.name)}${u.uid === ME.uid ? " (tôi)" : ""}</option>`).join("");
  $("#fTitle").value = t ? t.title : "";
  $("#fDesc").value = t ? t.description || "" : "";
  $("#fAssignee").value = t ? t.assigneeUid || "" : (isMember() ? ME.uid : "");
  $("#fStatus").value = t ? t.status : presetStatus || "todo";
  $("#fPriority").value = t ? t.priority || "mid" : "mid";
  $("#fDue").value = t ? t.due || "" : "";

  // Quyền chỉnh trên form
  const full = isLeader() || (!t && isMember());
  const statusOnly = !!t && isMember() && t.assigneeUid === ME.uid && t.status !== "done";
  ["#fTitle", "#fDesc", "#fPriority", "#fDue"].forEach((s) => ($(s).disabled = !full));
  $("#fAssignee").disabled = !isLeader();
  $("#fStatus").disabled = !(full || statusOnly);
  $$("#fStatus option").forEach((o) => {
    o.disabled = isMember() && (o.value === "done" || (!t && o.value === "review"));
  });

  $("#tmTitle").textContent = t ? (full || statusOnly ? "Chi tiết công việc" : "Xem công việc") : "Thêm công việc";
  $("#tmBadge").innerHTML = t ? `<span class="pill ${STATUS[t.status].pill}">${STATUS[t.status].label}</span>` : "";
  const by = t && users[t.createdBy] ? users[t.createdBy].name : "";
  $("#tmSub").textContent = t ? (by ? `Tạo bởi ${by}` : "") : (isMember() ? "Việc bạn tạo sẽ được giao cho chính bạn." : "Giao việc cho thành viên trong dự án.");
  $("#tmHint").textContent = !t ? "" : statusOnly ? "Bạn chỉ có thể đổi trạng thái của việc này (To-Do / In Progress / In Review)." :
    (!full ? (isMember() ? "Việc này không giao cho bạn nên bạn chỉ xem được." : myRole === "VIEWER" ? "Chế độ chỉ xem." : "") : "");
  $("#tmSave").hidden = !(full || statusOnly);
  $("#tmDelete").hidden = !(t && isLeader());
  $("#taskModal").classList.add("open");
  if (full) setTimeout(() => $("#fTitle").focus(), 60);
}

$("#taskForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("#tmSave");
  const title = $("#fTitle").value.trim();
  if (!title) return $("#fTitle").focus();
  const data = {
    title, description: $("#fDesc").value, assigneeUid: $("#fAssignee").value || null,
    status: $("#fStatus").value, priority: $("#fPriority").value, due: $("#fDue").value
  };
  btn.disabled = true;
  try {
    if (!editing) {
      if (isMember()) { data.assigneeUid = ME.uid; if (!["todo", "progress"].includes(data.status)) data.status = "todo"; }
      await createTask(PID, ME, data);
      toast("Đã thêm công việc", "plus-circle");
    } else if (isLeader()) {
      await updateTask(PID, editing.id, ME, { title: data.title, description: data.description.trim(), assigneeUid: data.assigneeUid, status: data.status, priority: data.priority, due: data.due });
      toast("Đã lưu công việc", "check-circle");
    } else if (data.status !== editing.status) {
      await moveTask(editing, data.status);
    }
    $("#taskModal").classList.remove("open");
  } catch (err) { toast(dbError(err), "alert"); }
  finally { btn.disabled = false; }
});

$("#tmDelete").addEventListener("click", async () => {
  if (!editing) return;
  if (!(await confirmBox("Xoá công việc?", `“${editing.title}” sẽ bị xoá vĩnh viễn.`, "Xoá", true))) return;
  try { await deleteTask(PID, editing.id); $("#taskModal").classList.remove("open"); toast("Đã xoá công việc", "close"); }
  catch (e) { toast(dbError(e), "alert"); }
});

$("#btnAddTask").addEventListener("click", () => openTask(null));
$("#btnInvite").addEventListener("click", () => {
  document.querySelector('.tab[data-tab="tMembers"]').click();
  setTimeout(() => $("#iEmail").focus(), 50);
});
["#tSearch", "#tWho", "#tPrio"].forEach((s) => $(s).addEventListener(s === "#tSearch" ? "input" : "change", renderTasks));

/* ---------- Thành viên ---------- */
function leaderCount() { return Object.values(project.members).filter((r) => r === "LEADER").length; }

function renderMembers() {
  const order = { LEADER: 0, MEMBER: 1, VIEWER: 2 };
  const ids = project.memberIds.slice().sort((a, b) => order[project.members[a]] - order[project.members[b]] || (users[a]?.name || "").localeCompare(users[b]?.name || "", "vi"));
  $("#memberList").innerHTML = ids.map((u) => {
    const info = users[u] || { uid: u, name: "Người dùng", email: "" };
    const role = project.members[u];
    const me = u === ME.uid;
    const n = tasks.filter((t) => t.assigneeUid === u && t.status !== "done").length;
    const roleCtl = isLeader() && !(me && leaderCount() === 1)
      ? `<select class="select select-sm" data-role-for="${u}">${Object.keys(ROLES).map((r) => `<option value="${r}" ${r === role ? "selected" : ""}>${ROLES[r].label}</option>`).join("")}</select>`
      : rolePill(role);
    const rm = isLeader() && !me ? `<button class="icon-btn sm" title="Xoá khỏi dự án" data-remove="${u}">${icon("close", "ic-sm")}</button>` : "";
    return `<div class="member">${avatar(info, "lg")}
      <div class="m-info"><b>${esc(info.name)}${me ? ' <span class="muted">(bạn)</span>' : ""}</b><small>${esc(info.email || "")}</small></div>
      <span class="m-tasks muted">${n} việc đang làm</span>${roleCtl}${rm}</div>`;
  }).join("");

  // Lời mời đang chờ
  const pend = Object.entries(project.pendingInvites || {});
  $("#pendingBox").innerHTML = pend.length ? `<h3 class="h3s">Đang chờ chấp nhận</h3>` + pend.map(([email, role]) =>
    `<div class="pending"><span class="ic ic-sm" data-icon="mail"></span><span class="p-email">${esc(email)}</span>${rolePill(role)}<button class="icon-btn sm" title="Huỷ lời mời" data-cancel="${esc(email)}">${icon("close", "ic-sm")}</button></div>`).join("") : "";

  paint($("#tMembers"));
  $$("[data-role-for]").forEach((s) => s.addEventListener("change", async () => {
    const u = s.dataset.roleFor, to = s.value, from = project.members[u];
    if (from === "LEADER" && to !== "LEADER" && leaderCount() === 1) { s.value = from; return toast("Dự án cần ít nhất 1 trưởng nhóm.", "alert"); }
    try { await changeRole(PID, u, to); toast(`Đã đổi vai trò của ${users[u]?.name || "thành viên"} thành ${ROLES[to].label}`, "shield"); }
    catch (e) { s.value = from; toast(dbError(e), "alert"); }
  }));
  $$("[data-remove]").forEach((b) => b.addEventListener("click", async () => {
    const u = b.dataset.remove, name = users[u]?.name || "thành viên";
    if (project.members[u] === "LEADER" && leaderCount() === 1) return toast("Không thể xoá trưởng nhóm duy nhất.", "alert");
    if (!(await confirmBox("Xoá thành viên?", `${name} sẽ không còn truy cập dự án này.`, "Xoá", true))) return;
    try { await removeMember(PID, u); toast(`Đã xoá ${name} khỏi dự án`, "user-x"); } catch (e) { toast(dbError(e), "alert"); }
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
  try { await inviteMember(project, ME, email, role); e.target.reset(); toast(`Đã gửi lời mời tới ${email}`, "mail"); }
  catch (err) { toast(dbError(err), "alert"); }
  finally { btn.disabled = false; }
});

$("#btnLeave").addEventListener("click", async () => {
  if (isLeader() && leaderCount() === 1) return toast("Bạn là trưởng nhóm duy nhất. Hãy chuyển quyền trưởng nhóm cho người khác trước khi rời.", "alert");
  if (!(await confirmBox("Rời dự án?", `Bạn sẽ không còn truy cập “${project.name}”.`, "Rời dự án", true))) return;
  try { await leaveProject(PID, ME.uid); location.href = "dashboard.html"; } catch (e) { toast(dbError(e), "alert"); }
});

/* ---------- Cài đặt ---------- */
function fillSettings() {
  if (!isLeader() || document.activeElement?.closest("#settingsForm")) return;
  $("#sName").value = project.name || "";
  $("#sDesc").value = project.description || "";
  $("#sStart").value = project.startDate || "";
  $("#sEnd").value = project.endDate || "";
  $("#sStatus").value = project.status || "ACTIVE";
}
$("#settingsForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#sName").value.trim();
  if (!name) return;
  if ($("#sStart").value && $("#sEnd").value && $("#sEnd").value < $("#sStart").value) return toast("Ngày kết thúc phải sau ngày bắt đầu.", "alert");
  try {
    await updateProjectInfo(PID, { name, description: $("#sDesc").value.trim(), startDate: $("#sStart").value, endDate: $("#sEnd").value, status: $("#sStatus").value });
    toast("Đã lưu thông tin dự án", "check-circle");
  } catch (err) { toast(dbError(err), "alert"); }
});
$("#btnDelete").addEventListener("click", async () => {
  if (!(await confirmBox("Xoá vĩnh viễn dự án?", `“${project.name}” và toàn bộ ${tasks.length} công việc sẽ bị xoá, không thể khôi phục.`, "Xoá dự án", true))) return;
  try { await deleteProject(PID); location.href = "dashboard.html"; } catch (e) { toast(dbError(e), "alert"); }
});

/* ---------- Khởi động ---------- */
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
        renderTasks(); renderMembers();
        const tid = params.get("task");
        if (tid && !openedFromLink) { openedFromLink = true; const t = tasks.find((x) => x.id === tid); if (t) openTask(t); }
      }, (e) => toast(dbError(e), "alert"));
    } else renderTasks();
  }, (err) => {
    if (err.code === "permission-denied") showState("lock", "Bạn không có quyền xem dự án này", "Chỉ thành viên của dự án mới xem được. Hãy nhờ trưởng nhóm gửi lời mời.");
    else showState("alert", "Không tải được dự án", esc(dbError(err)));
  });
})();
