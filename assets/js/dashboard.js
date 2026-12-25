/* Trang Tổng quan: dự án của tôi, lời mời, công việc được giao */
import { initShell, esc, icon, paint, toast, rolePill, coverFor, avatar, screenText, autoFlag } from "./shell.js";
import { displayName } from "./auth.js";
import {
  watchTasks, createProject, respondInvite, getUsers, notify, logActivity, ROLES, STATUS, PRIORITY, PROJECT_STATUS,
  isOverdue, fmtDate, todayISO, tsMillis, dbError
} from "./data.js";
import { matches, highlight } from "./search.js";

const $ = (s) => document.querySelector(s);
let ME = null;
let projects = [];
const tasksBy = {};       // pid → tasks[]
const unsubs = {};        // pid → unsubscribe

/* ---------- Đồng bộ task của từng dự án ---------- */
function syncTaskWatchers() {
  const ids = new Set(projects.map((p) => p.id));
  Object.keys(unsubs).forEach((pid) => { if (!ids.has(pid)) { unsubs[pid](); delete unsubs[pid]; delete tasksBy[pid]; } });
  projects.forEach((p) => {
    if (unsubs[p.id]) return;
    unsubs[p.id] = watchTasks(p.id, (list) => { tasksBy[p.id] = list; render(); }, (e) => console.error(e));
  });
}

const progressOf = (pid) => {
  const t = tasksBy[pid] || [];
  return t.length ? Math.round((t.filter((x) => x.status === "done").length / t.length) * 100) : 0;
};

/* ---------- Hiển thị ---------- */
function renderStats() {
  const leading = projects.filter((p) => p.members[ME.uid] === "LEADER").length;
  const mine = projects.flatMap((p) => (tasksBy[p.id] || []).filter((t) => t.assigneeUid === ME.uid));
  const open = mine.filter((t) => t.status !== "done");
  const late = mine.filter(isOverdue);
  const all = projects.flatMap((p) => tasksBy[p.id] || []);
  const rate = all.length ? Math.round((all.filter((t) => t.status === "done").length / all.length) * 100) : 0;
  $("#stProjects").textContent = projects.length;
  $("#stProjectsSub").innerHTML = `<b>${leading}</b> dự án bạn là trưởng nhóm`;
  $("#stMine").textContent = open.length;
  $("#stMineSub").innerHTML = `<b>${mine.filter((t) => t.status === "review").length}</b> việc đang chờ duyệt`;
  $("#stLate").textContent = late.length;
  $("#stLate").closest(".stat").classList.toggle("is-alert", late.length > 0);
  $("#stRate").textContent = rate + "%";
  $("#stRateBar").style.width = rate + "%";
  $("#helloSub").textContent = projects.length
    ? `Bạn đang tham gia ${projects.length} dự án${leading ? `, làm trưởng nhóm ở ${leading} dự án` : ""}. Hãy theo dõi tiến độ và hoàn thành đúng hạn.`
    : "Bạn chưa tham gia dự án nào. Hãy tạo dự án đầu tiên hoặc chờ lời mời từ trưởng nhóm.";
}

function renderProjects() {
  const box = $("#projList");
  if (!projects.length) {
    box.innerHTML = `<div class="empty-state">${icon("folder-plus", "ic-lg")}<b>Chưa có dự án nào</b><p>Tạo dự án mới để bắt đầu – bạn sẽ là trưởng nhóm.</p><button class="btn btn-primary btn-sm" data-open="projectModal">${icon("plus", "ic-sm")}Tạo dự án</button></div>`;
    paint(box); return;
  }
  const text = $("#projSearch").value.trim();
  const role = $("#projRole").value, st = $("#projStatus").value, sort = $("#projSort").value;
  const late = (p) => p.endDate && p.endDate < todayISO() && p.status !== "CLOSED";
  let list = projects.filter((p) => (role === "all" || p.members[ME.uid] === role) &&
    (st === "all" || (st === "late" ? late(p) : st === "public" ? p.isPublic : (p.status || "ACTIVE") === st)) &&
    matches(text, p.name, p.description, (tasksBy[p.id] || []).map((t) => t.title)));
  if (sort === "progress") list = list.slice().sort((a, b) => progressOf(b.id) - progressOf(a.id));
  if (sort === "name") list = list.slice().sort((a, b) => (a.name || "").localeCompare(b.name || "", "vi"));
  if (sort === "due") list = list.slice().sort((a, b) => ((a.status === "CLOSED") - (b.status === "CLOSED")) || (a.endDate || "9999").localeCompare(b.endDate || "9999"));
  const filtering = text || role !== "all" || st !== "all";
  const info = $("#projInfo");
  info.hidden = !filtering;
  info.innerHTML = filtering ? `Tìm thấy <b>${list.length}</b>/${projects.length} dự án <button class="link" id="projClear">Xoá bộ lọc</button>` : "";
  const clr = $("#projClear");
  if (clr) clr.onclick = () => { $("#projSearch").value = ""; $("#projRole").value = "all"; $("#projStatus").value = "all"; renderProjects(); syncProjFilterUi(); };
  const taskHit = (p) => text ? (tasksBy[p.id] || []).filter((t) => matches(text, t.title)).slice(0, 3) : [];

  box.innerHTML = list.map((p) => {
    const cv = coverFor(p.id);
    const pct = progressOf(p.id);
    const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE;
    const ts = tasksBy[p.id] || [];
    const lateN = ts.filter(isOverdue).length;
    const meta = [ROLES[p.members[ME.uid]] ? ROLES[p.members[ME.uid]].label : "", p.isPublic ? "Công khai" : ""].filter(Boolean).join(" · ");
    return `<a class="pcard" href="project.html?id=${encodeURIComponent(p.id)}">
      <div class="pc-top"><span class="cover thumb ${cv.cls}">${icon(cv.icon)}</span>
        <div class="pc-name"><h3>${highlight(p.name, text)}</h3><small>${meta}</small></div>
        <span class="pill ${st.pill} no-dot">${st.label}</span></div>
      ${taskHit(p).length ? `<div class="hit-row">${icon("check-square", "ic-xs")}${taskHit(p).map((t) => highlight(t.title, text)).join(" · ")}</div>` : ""}
      <div class="pc-bar"><div class="progress"><span style="width:${pct}%"></span></div><b>${pct}%</b></div>
      <div class="pc-foot"><span>${icon("check-square", "ic-xs")}${ts.length} việc${lateN ? ` · <em class="late">${lateN} quá hạn</em>` : ""}</span><span>${icon("calendar", "ic-xs")}Hạn ${fmtDate(p.endDate)}</span></div>
    </a>`;
  }).join("") || `<div class="empty">Không có dự án phù hợp với bộ lọc.</div>`;
  paint(box);
}

function renderMyTasks() {
  const box = $("#myTasks");
  const today = todayISO(), week = addDays(today, 7);
  const mine = projects.flatMap((p) => (tasksBy[p.id] || [])
    .filter((t) => t.assigneeUid === ME.uid && t.status !== "done")
    .map((t) => ({ ...t, project: p })))
    .sort((a, b) => (a.due || "9999").localeCompare(b.due || "9999"));
  // Việc thành viên gửi lên, đang chờ chính mình (Trưởng nhóm) duyệt
  const toApprove = projects.filter((p) => p.members[ME.uid] === "LEADER" && (p.status || "ACTIVE") === "ACTIVE")
    .flatMap((p) => (tasksBy[p.id] || []).filter((t) => t.status === "review" && t.assigneeUid !== ME.uid).map((t) => ({ ...t, project: p })));
  const late = mine.filter(isOverdue);
  const soon = mine.filter((t) => !isOverdue(t) && t.due && t.due <= week);
  const rest = mine.filter((t) => !late.includes(t) && !soon.includes(t));
  $("#myTaskNum").textContent = mine.length ? `${mine.length} việc chưa xong` : "";
  const row = (t, kind) => {
    const s = STATUS[t.status];
    const isLate = isOverdue(t);
    const link = `project.html?id=${encodeURIComponent(t.project.id)}&task=${encodeURIComponent(t.id)}`;
    return `<a class="todo ${kind}" href="${link}">
      <div class="todo-main"><b>${esc(t.title)}</b><small>${icon("folder", "ic-xs")}${esc(t.project.name)}</small></div>
      <div class="todo-side"><span class="pill ${s.pill}">${s.label}</span>
      <small class="${isLate ? "late" : ""}">${icon("calendar", "ic-xs")}${t.due ? fmtDate(t.due) : "Không hạn"}</small></div>
      ${kind === "approve" ? `<span class="todo-cta">Duyệt ${icon("chevron-right", "ic-xs")}</span>` : ""}
    </a>`;
  };
  const group = (id, title, cls, items, kind, hint) => items.length ? `<section class="todo-group ${cls}" id="${id}">
      <h3>${title}<span class="gnum">${items.length}</span>${hint ? `<small>${hint}</small>` : ""}</h3>
      ${items.map((t) => row(t, kind)).join("")}</section>` : "";
  const html = group("grpLate", "Quá hạn", "g-late", late, "", "cần xử lý ngay") +
    group("grpApprove", "Chờ bạn duyệt", "g-approve", toApprove, "approve", "thành viên đã gửi lên In Review") +
    group("grpSoon", "Đến hạn trong 7 ngày", "g-soon", soon, "") +
    group("grpRest", "Các việc khác", "g-rest", rest, "");
  box.innerHTML = html || `<div class="empty-state small">${icon("check-circle", "ic-lg")}<b>Không có việc nào đang chờ bạn</b><p>Việc được giao cho bạn và việc cần bạn duyệt sẽ hiện ở đây.</p></div>`;
  paint(box);
}

function renderInvites(list) {
  const card = $("#invites");
  card.hidden = !list.length;
  $("#inviteNum").textContent = list.length;
  $("#inviteList").innerHTML = list.map((inv) => `
    <div class="invite" data-id="${esc(inv.id)}">
      <span class="thumb ${coverFor(inv.projectId).cls}">${icon("folder-plus")}</span>
      <div class="inv-text"><b>${esc(inv.invitedByName || "Trưởng nhóm")}</b> mời bạn tham gia <b>${esc(inv.projectName)}</b> với vai trò ${rolePill(inv.role)}</div>
      <div class="inv-actions">
        <button class="btn btn-ghost btn-sm" data-decline>Từ chối</button>
        <button class="btn btn-primary btn-sm" data-accept>${icon("check", "ic-sm")}Chấp nhận</button>
      </div>
    </div>`).join("");
  paint(card);
  $("#inviteList").querySelectorAll(".invite").forEach((row) => {
    const inv = list.find((i) => i.id === row.dataset.id);
    const act = async (accept) => {
      row.querySelectorAll("button").forEach((b) => (b.disabled = true));
      try {
        await respondInvite(inv, ME, accept);
        toast(accept ? `Đã tham gia “${inv.projectName}”` : "Đã từ chối lời mời", accept ? "check-circle" : "close");
        if (accept) {
          await logActivity(inv.projectId, ME, "join", `đã tham gia dự án với vai trò ${ROLES[inv.role].label}`);
          await notify(ME, [inv.invitedBy], { projectId: inv.projectId, type: "join", text: `đã chấp nhận lời mời và tham gia “${inv.projectName}”` });
        }
        if (accept) setTimeout(() => (location.href = "project.html?id=" + encodeURIComponent(inv.projectId)), 700);
      } catch (e) { toast(dbError(e), "alert"); row.querySelectorAll("button").forEach((b) => (b.disabled = false)); }
    };
    row.querySelector("[data-accept]").onclick = () => act(true);
    row.querySelector("[data-decline]").onclick = () => act(false);
  });
  if (location.hash === "#invites" && list.length) card.scrollIntoView({ behavior: "smooth" });
}

let raf = 0;
function render() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => { if (!ME) return; renderStats(); renderProjects(); renderMyTasks(); });
}

/* ---------- Tạo dự án ---------- */
// Hạn chót bắt buộc và phải sau ngày hôm nay (so theo giờ máy người dùng)
function addDays(iso, n) {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
}
function deadlineError() {
  const s = $("#pStart").value, en = $("#pEnd").value, today = todayISO();
  if (!en) return "Vui lòng chọn hạn chót cho dự án.";
  if (en <= today) return `Hạn chót phải sau ngày hôm nay (${fmtDate(today)}).`;
  if (s && en <= s) return "Hạn chót phải sau ngày bắt đầu.";
  return "";
}
function showDeadlineError(msg) {
  const box = $("#pEndErr");
  box.textContent = msg; box.hidden = !msg;
  $("#pEnd").classList.toggle("invalid", !!msg);
}
function refreshDateLimits() {
  const today = todayISO();
  const s = $("#pStart").value;
  $("#pEnd").min = addDays(s && s > today ? s : today, 1);   // không chọn được ngày ≤ hôm nay / ≤ ngày bắt đầu
  if ($("#pEnd").value) showDeadlineError(deadlineError());
}
$("#pStart").addEventListener("change", refreshDateLimits);
$("#pEnd").addEventListener("change", () => showDeadlineError(deadlineError()));
document.querySelectorAll('[data-open="projectModal"]').forEach((b) => b.addEventListener("click", () => { refreshDateLimits(); showDeadlineError(""); }));

$("#projectForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#pName").value.trim();
  if (!name) return $("#pName").focus();
  const err = deadlineError();
  showDeadlineError(err);
  if (err) return $("#pEnd").focus();
  const scr = await screenText(name + "\n" + $("#pDesc").value, "dự án");
  if (!scr.ok) return;
  const s = $("#pStart").value, en = $("#pEnd").value;
  const btn = e.target.querySelector("[type=submit]");
  btn.disabled = true; btn.textContent = "Đang tạo...";
  try {
    const id = await createProject(ME, { name, description: $("#pDesc").value, startDate: s, endDate: en });
    toast("Đã tạo dự án mới", "folder-plus");
    if (scr.flags.length) await new Promise((r) => { autoFlag(ME, { type: "project", projectId: id, projectName: name, excerpt: name + "\n" + $("#pDesc").value.trim() }, scr.flags); setTimeout(r, 600); });
    location.href = "project.html?id=" + encodeURIComponent(id);
  } catch (err2) {
    toast(err2 && err2.code === "permission-denied" ? "Không tạo được dự án: hạn chót phải sau ngày hôm nay." : dbError(err2), "alert");
    btn.disabled = false; btn.textContent = "Tạo dự án";
  }
});

["#projSearch", "#projRole", "#projStatus", "#projSort"].forEach((s) => $(s).addEventListener(s === "#projSearch" ? "input" : "change", renderProjects));
function syncProjFilterUi() {
  const n = ["#projRole", "#projStatus"].filter((x) => $(x).value !== "all").length + ($("#projSort").value !== "new" ? 1 : 0);
  $("#projFilterNum").textContent = n; $("#projFilterNum").hidden = !n;
  $("#btnProjFilter").classList.toggle("on", n > 0 || !$("#projFilters").hidden);
}
["#projRole", "#projStatus", "#projSort"].forEach((x) => $(x).addEventListener("change", syncProjFilterUi));
$("#btnProjFilter").addEventListener("click", () => { $("#projFilters").hidden = !$("#projFilters").hidden; syncProjFilterUi(); });

/* ---------- Khởi động ---------- */
(async () => {
  const { user } = await initShell({
    active: "dashboard",
    onProjects: (list) => { projects = list; syncTaskWatchers(); render(); },
    onInvites: renderInvites,
    onError: (e) => { $("#projList").innerHTML = `<div class="empty">Không tải được dự án: ${esc(dbError(e))}</div>`; }
  });
  ME = user;
  render();
  $("#helloName").textContent = displayName(user);
  $("#pStart").value = todayISO();
  refreshDateLimits();
  if (new URLSearchParams(location.search).get("new")) document.getElementById("projectModal").classList.add("open");
})();
