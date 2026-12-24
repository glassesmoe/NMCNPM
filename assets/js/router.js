/* =========================================================
   Điều hướng nội bộ cho các trang thông tin (điều khoản, hướng dẫn, trợ giúp,
   giới thiệu, trang chủ công khai) khi đang ở các trang sau đăng nhập.
   Trang được mở ngay trong tab hiện tại, không tải lại website: khung ứng dụng (.app)
   chỉ được ẩn đi nên dữ liệu đang nhập, bộ lọc, vị trí cuộn... còn nguyên khi quay lại.
   Địa chỉ trên thanh URL vẫn là địa chỉ thật, nên tải lại trang hay chia sẻ link đều được.
   ========================================================= */
const PAGES = new Set(["terms", "guide", "help", "about", "index"]);
const pageOf = (url) => (url.pathname.split("/").pop() || "index").replace(/\.html$/, "");
const dirOf = (url) => url.pathname.slice(0, url.pathname.lastIndexOf("/") + 1);
const isInfoPage = (url) => url.origin === location.origin && dirOf(url) === dirOf(location) && PAGES.has(pageOf(url));

let app = null;        // khung ứng dụng đang được giữ lại
let appUrl = "", appEntry = "", appTitle = "", appScroll = [];
let view = null;       // trang thông tin đang hiển thị (null = đang ở ứng dụng)
let viewPage = "", viewTitle = "";
let request = 0, runs = 0;
const cache = new Map();   // tên trang → HTML đã tải
const scrolls = new Map(); // mục lịch sử → vị trí cuộn

/* ---------- Lịch sử & vị trí cuộn ---------- */
let entry = "";
const newEntry = () => (entry = Date.now().toString(36) + Math.random().toString(36).slice(2, 7));
const saveScroll = () => scrolls.set(entry, window.scrollY);
function pushEntry(href) { history.pushState({ tmEntry: newEntry() }, "", href); }

function scrollToHash(hash) {
  let el = null;
  try { el = hash.length > 1 && view.querySelector("#" + CSS.escape(decodeURIComponent(hash.slice(1)))); } catch (_) { /* hash không hợp lệ */ }
  if (el) el.scrollIntoView(); else window.scrollTo(0, 0);
}

/* ---------- Hiện / ẩn ---------- */
async function loadPage(page) {
  if (!cache.has(page)) {
    const res = await fetch(page + ".html");
    if (!res.ok) throw new Error("HTTP " + res.status);
    cache.set(page, await res.text());
  }
  return new DOMParser().parseFromString(cache.get(page), "text/html");
}

function hideApp() {
  appTitle = document.title;
  // Phần tử bị ẩn có thể mất vị trí cuộn bên trong (cột Kanban, sidebar...) nên phải ghi lại
  appScroll = [...app.querySelectorAll("*")].filter((el) => el.scrollTop || el.scrollLeft).map((el) => [el, el.scrollTop, el.scrollLeft]);
  app.classList.remove("nav-open");
  app.style.display = "none";
}

function showApp() {
  view.remove();
  view = null; viewPage = "";
  document.title = appTitle;
  app.style.display = "";
  appScroll.forEach(([el, top, left]) => { el.scrollTop = top; el.scrollLeft = left; });
}

function showPage(page, doc) {
  const next = document.importNode(doc.querySelector(".guest"), true);
  if (view) view.remove(); else hideApp();
  view = next; viewPage = page; viewTitle = doc.title;
  document.title = viewTitle;
  document.body.appendChild(view);
  if (window.TMIcons) window.TMIcons.paint(view);
  // Chạy script riêng của trang; icons.js và app.js đã có sẵn trong ứng dụng
  doc.querySelectorAll('script[type="module"]').forEach((old) => {
    const s = document.createElement("script");
    s.type = "module";
    const src = old.getAttribute("src");
    if (src) s.src = src + "?run=" + ++runs; // module chỉ chạy một lần cho mỗi địa chỉ
    else s.textContent = old.textContent;
    view.appendChild(s);
  });
}

/* ---------- Chuyển trang ---------- */
async function open(url) {
  const page = pageOf(url), id = ++request;
  let doc;
  try { doc = await loadPage(page); }
  catch (e) { if (id === request) location.href = url.href; return; } // vẫn mở trong tab hiện tại
  if (id !== request) return;
  saveScroll();
  if (!view) { appUrl = location.href; appEntry = entry; }
  history.scrollRestoration = "manual";
  history.replaceState({ ...history.state, tmEntry: entry }, "");
  pushEntry(url.href);
  showPage(page, doc);
  scrollToHash(url.hash);
}

function backToApp() {
  request++;
  saveScroll();
  const top = scrolls.get(appEntry) || 0;
  pushEntry(appUrl);
  showApp();
  window.scrollTo(0, top);
}

function onClick(e) {
  if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  const a = e.target.closest("a[href]");
  if (!a || a.target || a.hasAttribute("download")) return;
  const url = new URL(a.href, location.href);

  // Nút "Vào ứng dụng": quay về đúng màn hình đang làm dở
  if (view && a.closest(".guest-top") && pageOf(url) === "dashboard") { e.preventDefault(); backToApp(); return; }
  if (!isInfoPage(url)) return;

  e.preventDefault();
  if (view && pageOf(url) === viewPage) {
    request++;
    if (url.href !== location.href) { saveScroll(); pushEntry(url.href); }
    scrollToHash(url.hash);
    return;
  }
  open(url);
}

async function onPopState() {
  const url = new URL(location.href), id = ++request;
  saveScroll();
  if (!view) appEntry = entry;
  entry = (history.state && history.state.tmEntry) || newEntry();
  const top = scrolls.get(entry);
  if (!isInfoPage(url)) {
    if (view) { showApp(); window.scrollTo(0, top || 0); }
    appUrl = url.href;
    return;
  }
  const page = pageOf(url);
  if (!view || page !== viewPage) {
    let doc;
    try { doc = await loadPage(page); } catch (_) { if (id === request) location.reload(); return; }
    if (id !== request) return;
    showPage(page, doc);
  }
  if (top === undefined) scrollToHash(url.hash); else window.scrollTo(0, top);
}

export function initRouter() {
  app = document.querySelector(".app");
  if (!app) return;
  window.TMRouter = true; // báo cho app.js: Back / Forward đã có router xử lý
  entry = appEntry = (history.state && history.state.tmEntry) || newEntry();
  appUrl = location.href;
  document.addEventListener("click", onClick);
  window.addEventListener("popstate", onPopState);
  // Rời khỏi website / tải lại: trả việc nhớ vị trí cuộn về cho trình duyệt
  window.addEventListener("pagehide", () => { history.scrollRestoration = "auto"; });
  // Dữ liệu realtime của ứng dụng có thể đổi tiêu đề khi đang xem trang khác → giữ lại cho lúc quay về
  new MutationObserver(() => {
    if (view && document.title !== viewTitle) { appTitle = document.title; document.title = viewTitle; }
  }).observe(document.querySelector("title"), { childList: true });
}
