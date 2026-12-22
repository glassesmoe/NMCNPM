/* Trang chủ: danh sách dự án công khai (dữ liệu thật từ publicProjects) */
import { listPublicProjects, PROJECT_STATUS } from "./data.js";
import { isConfigured } from "./auth.js";
import { matches, highlight } from "./search.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = (n, c) => `<span class="ic ${c || ""}" data-icon="${n}"></span>`;
const COVERS = ["g1", "g2", "g3", "g4"];
const ICONS = ["folder", "kanban", "layers", "target", "rocket", "briefcase"];
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 17 + c.charCodeAt(0)) >>> 0; return h; };
const grid = document.getElementById("pubGrid");
const SHOW = 8;
const $ = (id) => document.getElementById(id);
let all = [], showAll = false;
const pctOf = (p) => { const t = Object.values(p.counts || {}).reduce((a, b) => a + b, 0); return t ? Math.round(((p.counts && p.counts.done) || 0) / t * 100) : 0; };
const q = () => ($("pubQ") ? $("pubQ").value.trim() : "");

function card(p, query = "") {
  const total = Object.values(p.counts || {}).reduce((a, b) => a + b, 0);
  const pct = total ? Math.round(((p.counts && p.counts.done) || 0) / total * 100) : 0;
  const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE;
  const h = hash(p.id);
  return `<a class="pub" href="public.html?id=${encodeURIComponent(p.id)}">
    <div class="pub-cover ${COVERS[h % COVERS.length]}"><span class="tag">${esc(st.label)}</span>${ic(ICONS[h % ICONS.length])}</div>
    <div class="pub-body">
      <h3>${highlight(p.name, query)}</h3>
      <p>${p.description ? highlight(p.description, query) : "Chưa có mô tả."}</p>
      ${query && (p.leaderNames || []).some((n) => matches(query, n)) ? `<small class="hit-row">${ic("target", "ic-xs")}Trưởng nhóm: ${highlight(p.leaderNames.join(", "), query)}</small>` : ""}
      ${query ? (() => { const h = (p.tasks || []).filter((t) => matches(query, t.title)).slice(0, 2); return h.length ? `<small class="hit-row">${ic("check-square", "ic-xs")}${h.map((t) => highlight(t.title, query)).join(" · ")}</small>` : ""; })() : ""}
      <div class="pub-meta"><span>${ic("users", "ic-xs")}${p.memberCount || 0} thành viên</span><span>${ic("check-square", "ic-xs")}${total} việc</span></div>
      <div class="pub-prog"><div class="progress"><span style="width:${pct}%"></span></div>${pct}%</div>
    </div>
  </a>`;
}

function empty(text) {
  grid.innerHTML = `<div class="pub-empty empty-state small">${ic("folder", "ic-lg")}<b>${text}</b><p>Đăng nhập, tạo dự án và bật <b>Công khai dự án</b> trong tab Cài đặt để dự án xuất hiện ở đây.</p><a class="btn btn-primary btn-sm" href="login.html?mode=register">Tạo tài khoản</a></div>`;
  window.TMIcons && window.TMIcons.paint(grid);
}

function render() {
  const query = q(), st = $("pubStatus").value, pg = $("pubProg").value, sort = $("pubSort").value;
  let list = all.filter((p) => (st === "all" || (p.status || "ACTIVE") === st) &&
    (pg === "all" || (pg === "0" ? pctOf(p) === 0 : pg === "100" ? pctOf(p) === 100 : pctOf(p) > 0 && pctOf(p) < 100)) &&
    matches(query, p.name, p.description, p.leaderNames || [], (p.tasks || []).map((t) => t.title), (p.phases || []).map((x) => x.name)));
  if (sort === "progress") list.sort((a, b) => pctOf(b) - pctOf(a));
  if (sort === "members") list.sort((a, b) => (b.memberCount || 0) - (a.memberCount || 0));
  if (sort === "name") list.sort((a, b) => (a.name || "").localeCompare(b.name || "", "vi"));
  const filtering = query || st !== "all" || pg !== "all";
  $("pubCount").textContent = filtering ? `Tìm thấy ${list.length}/${all.length} dự án` : `${all.length} dự án`;
  const limit = showAll || filtering ? list.length : SHOW;
  grid.innerHTML = list.slice(0, limit).map((p) => card(p, query)).join("") ||
    `<div class="pub-empty empty-state small">${ic("search", "ic-lg")}<b>Không tìm thấy dự án phù hợp</b><p>Thử từ khoá khác hoặc bỏ bớt bộ lọc.</p></div>`;
  window.TMIcons && window.TMIcons.paint(grid);
  const more = $("pubAll");
  if (more) more.hidden = filtering || showAll || list.length <= SHOW;
}

(async () => {
  if (!grid) return;
  if (!isConfigured) return empty("Chưa có dự án công khai");
  try {
    all = await listPublicProjects();
    if (!all.length) { document.querySelector(".pub-tools")?.setAttribute("hidden", ""); return empty("Chưa có dự án công khai"); }
    ["pubQ", "pubStatus", "pubProg", "pubSort"].forEach((id) => $(id).addEventListener(id === "pubQ" ? "input" : "change", render));
    // Ô tìm kiếm ở thanh trên cùng đồng bộ với ô tìm kiếm của danh sách
    const top = $("pubSearch");
    if (top) top.addEventListener("input", () => { $("pubQ").value = top.value; render(); if (top.value) document.getElementById("public").scrollIntoView({ behavior: "smooth" }); });
    $("pubQ").addEventListener("input", () => { if (top) top.value = $("pubQ").value; });
    const more = $("pubAll");
    if (more) more.addEventListener("click", (e) => { e.preventDefault(); showAll = true; render(); });
    render();
  } catch (e) {
    console.warn("public projects", e);
    empty("Không tải được dự án công khai");
  }
})();
document.querySelectorAll("[data-focus-search]").forEach((a) => a.addEventListener("click", () => setTimeout(() => $("pubQ") && $("pubQ").focus(), 300)));
