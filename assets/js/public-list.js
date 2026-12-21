/* Trang chủ: danh sách dự án công khai (dữ liệu thật từ publicProjects) */
import { listPublicProjects, PROJECT_STATUS } from "./data.js";
import { isConfigured } from "./auth.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ic = (n, c) => `<span class="ic ${c || ""}" data-icon="${n}"></span>`;
const COVERS = ["g1", "g2", "g3", "g4"];
const ICONS = ["folder", "kanban", "layers", "target", "rocket", "briefcase"];
const hash = (s) => { let h = 0; for (const c of String(s)) h = (h * 17 + c.charCodeAt(0)) >>> 0; return h; };
const grid = document.getElementById("pubGrid");
const SHOW = 8;

function card(p) {
  const total = Object.values(p.counts || {}).reduce((a, b) => a + b, 0);
  const pct = total ? Math.round(((p.counts && p.counts.done) || 0) / total * 100) : 0;
  const st = PROJECT_STATUS[p.status] || PROJECT_STATUS.ACTIVE;
  const h = hash(p.id);
  return `<a class="pub" href="public.html?id=${encodeURIComponent(p.id)}">
    <div class="pub-cover ${COVERS[h % COVERS.length]}"><span class="tag">${esc(st.label)}</span>${ic(ICONS[h % ICONS.length])}</div>
    <div class="pub-body">
      <h3>${esc(p.name)}</h3>
      <p>${esc(p.description || "Chưa có mô tả.")}</p>
      <div class="pub-meta"><span>${ic("users", "ic-xs")}${p.memberCount || 0} thành viên</span><span>${ic("check-square", "ic-xs")}${total} việc</span></div>
      <div class="pub-prog"><div class="progress"><span style="width:${pct}%"></span></div>${pct}%</div>
    </div>
  </a>`;
}

function empty(text) {
  grid.innerHTML = `<div class="pub-empty empty-state small">${ic("folder", "ic-lg")}<b>${text}</b><p>Đăng nhập, tạo dự án và bật <b>Công khai dự án</b> trong tab Cài đặt để dự án xuất hiện ở đây.</p><a class="btn btn-primary btn-sm" href="login.html?mode=register">Tạo tài khoản</a></div>`;
  window.TMIcons && window.TMIcons.paint(grid);
}

(async () => {
  if (!grid) return;
  if (!isConfigured) return empty("Chưa có dự án công khai");
  try {
    const list = await listPublicProjects();
    if (!list.length) return empty("Chưa có dự án công khai");
    grid.innerHTML = list.map((p, i) => card(p).replace('class="pub"', `class="pub" ${i >= SHOW ? "data-more hidden" : ""}`)).join("");
    window.TMIcons && window.TMIcons.paint(grid);
    const all = document.getElementById("pubAll");
    if (all && list.length > SHOW) {
      all.hidden = false;
      all.addEventListener("click", (e) => { e.preventDefault(); grid.querySelectorAll("[data-more]").forEach((x) => (x.hidden = false)); all.hidden = true; });
    }
  } catch (e) {
    console.warn("public projects", e);
    empty("Không tải được dự án công khai");
  }
})();
