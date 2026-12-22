/* Trang xem dự án công khai (không cần đăng nhập) */
import { getPublicProject, PROJECT_STATUS, PRIORITY, fmtDate, todayISO } from "./data.js";
import { currentUser } from "./auth.js";
import { openReport, setReporter, confirmBox } from "./shell.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = (n, c) => `<span class="ic ${c || ""}" data-icon="${n}"></span>`;
const paint = (r) => window.TMIcons && window.TMIcons.paint(r);
const PID = new URLSearchParams(location.search).get("id");
const COVERS = ["", "t2", "t3", "t4"], ICONS = ["folder", "kanban", "layers", "target", "rocket", "briefcase"];
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 17 + c.charCodeAt(0)) >>> 0; return h; };
const initials = (n) => { const p = String(n).trim().split(/\s+/); return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : (p[0] || "?").slice(0, 2)).toUpperCase(); };

function fail(title, text) {
  $("#pvState").innerHTML = `${ic("lock", "ic-lg")}<b>${esc(title)}</b><p>${esc(text)}</p><a class="btn btn-primary btn-sm" href="index.html#public">Xem dự án công khai khác</a>`;
  $("#crumb").textContent = "Không tìm thấy";
  paint($("#pvState"));
}

function render(p) {
  document.title = `${p.name} – Dự án công khai – TaskManager`;
  $("#crumb").textContent = p.name;
  const h = hash(PID);
  const cover = $("#pvCover");
  cover.className = "cover-lg thumb " + COVERS[h % COVERS.length];
  cover.innerHTML = ic(ICONS[h % ICONS.length], "ic-lg");
  $("#pvName").textContent = p.name;
  $("#pvDesc").textContent = p.description || "Chưa có mô tả.";
  $("#pvDates").textContent = `${fmtDate(p.startDate)} – ${fmtDate(p.endDate)}`;
  $("#pvMembers").textContent = `${p.memberCount || 0} thành viên`;
  $("#pvLeader").textContent = (p.leaderNames || []).length ? "Trưởng nhóm: " + p.leaderNames.join(", ") : "";
  const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE;
  $("#pvStatus").innerHTML = `<span class="pill ${st.pill}">${st.label}</span>`;

  const c = p.counts || {}, total = (c.todo || 0) + (c.progress || 0) + (c.review || 0) + (c.done || 0);
  const pct = total ? Math.round((c.done || 0) / total * 100) : 0;
  $("#vTotal").textContent = total; $("#vTodo").textContent = c.todo || 0; $("#vDoing").textContent = c.progress || 0; $("#vReview").textContent = c.review || 0;
  $("#vPct").textContent = pct + "%"; $("#vBar").style.width = pct + "%"; $("#vDone").textContent = `${c.done || 0}/${total} việc hoàn thành`;

  const today = todayISO();
  document.querySelectorAll("#pvBoard .col").forEach((col) => {
    const items = (p.tasks || []).filter((t) => t.status === col.dataset.status);
    col.querySelector(".num").textContent = items.length;
    col.querySelector(".col-body").innerHTML = items.map((t) => {
      const pr = PRIORITY[t.priority] || PRIORITY.mid;
      const late = t.due && t.status !== "done" && t.due < today;
      return `<article class="task readonly ${pr.cls}">
        <div class="task-top"><h4>${esc(t.title)}</h4></div>
        ${t.phase ? `<span class="phase-tag">${ic("flag", "ic-xs")}${esc(t.phase)}</span>` : ""}
        <div class="row ${late ? "overdue" : ""}">${ic("calendar", "ic-sm")}<span>${t.due ? "Hạn chót: " + fmtDate(t.due) : "Không có hạn"}${late ? " · Quá hạn" : ""}</span></div>
        <div class="task-foot"><span class="person">${t.assignee ? `<span class="avatar c${(hash(t.assignee) % 5) + 1}">${esc(initials(t.assignee))}</span>${esc(t.assignee)}` : '<span class="muted">Chưa giao</span>'}</span><span class="pill ${pr.pill}">${pr.label}</span></div>
      </article>`;
    }).join("") || `<div class="col-empty">Chưa có công việc</div>`;
  });

  const ph = (p.phases || []).slice().sort((a, b) => (a.due || "").localeCompare(b.due || ""));
  $("#pvPhases").innerHTML = ph.map((x) => {
    const v = x.total ? Math.round(x.done / x.total * 100) : 0;
    const cls = x.total && v === 100 ? "done" : x.done > 0 ? "doing" : "";
    return `<li class="${cls}"><span class="node">${ic("check", "ic-xs")}</span><div><b>${esc(x.name)}</b><small>${x.due ? fmtDate(x.due) : "Chưa đặt hạn"} · ${x.done}/${x.total} việc</small></div><div class="pct"><div class="progress thin"><span style="width:${v}%"></span></div><em>${v}%</em></div></li>`;
  }).join("");
  $("#pvPhasesHint").textContent = ph.length ? "" : "Dự án chưa chia giai đoạn.";
  const up = p.updatedAt && p.updatedAt.toDate ? p.updatedAt.toDate().toLocaleString("vi-VN") : "";
  $("#pvUpdated").textContent = up ? `Cập nhật lần cuối: ${up}` : "";

  $("#pvReport").onclick = async () => {
    const u = await currentUser();
    if (!u) { if (await confirmBox("Cần đăng nhập", "Bạn cần đăng nhập để báo cáo vi phạm. Đăng nhập ngay?", "Đăng nhập")) location.href = "login.html?next=" + encodeURIComponent("public.html?id=" + PID); return; }
    setReporter(u);
    openReport({ type: "project", projectId: PID, projectName: p.name, targetUid: "", targetName: (p.leaderNames || [])[0] || "",
      excerpt: [p.name, p.description || "", ...(p.tasks || []).slice(0, 5).map((t) => "• " + t.title)].join("\n") });
  };
  $("#pvState").hidden = true;
  $("#pvView").hidden = false;
  paint($("#pvView"));
}

(async () => {
  if (!PID) return fail("Không tìm thấy dự án", "Đường dẫn thiếu mã dự án.");
  try {
    const p = await getPublicProject(PID);
    if (!p) return fail("Dự án không công khai", "Dự án này không tồn tại hoặc trưởng nhóm đã tắt chế độ công khai.");
    render(p);
  } catch (e) {
    console.warn(e);
    fail("Không tải được dự án", "Vui lòng thử lại sau.");
  }
})();
