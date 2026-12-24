/* Trang Đăng nhập / Đăng ký / Quên mật khẩu */
import { isConfigured, login, register, resetPassword, currentUser, homeFor, errorText } from "./auth.js";
import { ensureUserDoc, acceptTerms } from "./data.js";
import { checkText, describeHits, TERMS_VERSION } from "./moderation.js";

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/* Chỉ cho phép quay về trang nội bộ cùng thư mục */
function nextPage(user) {
  const n = params.get("next") || "";
  // chỉ cho phép trang nội bộ, có thể kèm ?id=... (vd: project.html?id=abc)
  if (/^(dashboard|project|admin|profile)\.html(\?id=[A-Za-z0-9_-]+)?$/.test(n)) {
    if (n.startsWith("admin.html") && homeFor(user) !== "admin.html") return "dashboard.html";
    return n;
  }
  return homeFor(user);
}

/* ---------- Thông báo ---------- */
function show(type, text) {
  const m = $("#msg");
  m.className = "auth-alert " + type;
  m.textContent = text;
  m.hidden = false;
}
function hideMsg() { $("#msg").hidden = true; }

/* ---------- Chuyển view ---------- */
function go(view) {
  hideMsg();
  document.querySelectorAll(".auth-view").forEach((f) => f.classList.toggle("active", f.dataset.view === view));
  document.querySelectorAll(".auth-tab").forEach((t) => t.classList.toggle("active", t.dataset.view === view));
  $(".auth-tabs").hidden = view === "forgot";
  document.title = { login: "Đăng nhập", register: "Đăng ký", forgot: "Quên mật khẩu" }[view] + " – TaskManager";
  history.replaceState(null, "", "?mode=" + view + (params.get("next") ? "&next=" + encodeURIComponent(params.get("next")) : ""));
  const first = document.querySelector(`.auth-view[data-view="${view}"] input`);
  if (first) first.focus();
}
document.querySelectorAll("[data-go]").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); go(a.dataset.go); }));
document.querySelectorAll(".auth-tab").forEach((t) => t.addEventListener("click", () => go(t.dataset.view)));

/* ---------- Hiện / ẩn mật khẩu ---------- */
document.querySelectorAll("[data-eye]").forEach((b) => b.addEventListener("click", () => {
  const inp = document.getElementById(b.dataset.eye);
  const show = inp.type === "password";
  inp.type = show ? "text" : "password";
  b.firstElementChild.dataset.icon = show ? "lock" : "eye";
  window.TMIcons.paint(b);
}));

/* ---------- Độ mạnh mật khẩu ---------- */
function score(p) {
  let s = 0;
  if (p.length >= 8) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  if (/[^A-Za-z0-9]/.test(p) || p.length >= 12) s++;
  return s;
}
$("#rPass").addEventListener("input", (e) => {
  const s = e.target.value ? score(e.target.value) : 0;
  const bar = $("#strength");
  bar.dataset.level = s;
  $("#strengthText").textContent = e.target.value
    ? ["Rất yếu", "Yếu", "Trung bình", "Khá mạnh", "Mạnh"][s] + " – nên có chữ hoa, chữ thường, số và ký tự đặc biệt."
    : "Dùng ít nhất 8 ký tự, có chữ hoa, chữ thường và số.";
});

/* ---------- Khoá nút khi đang gửi ---------- */
async function busy(form, fn) {
  const btn = form.querySelector("button[type=submit]");
  const label = btn.textContent;
  btn.disabled = true; btn.textContent = "Đang xử lý...";
  try { await fn(); }
  catch (err) { show("error", errorText(err)); }
  finally { btn.disabled = false; btn.textContent = label; }
}

/* ---------- Đăng nhập ---------- */
$("#vLogin").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("#lEmail").value, pass = $("#lPass").value;
  if (!EMAIL_RE.test(email.trim())) return show("error", "Email không hợp lệ.");
  if (!pass) return show("error", "Vui lòng nhập mật khẩu.");
  busy(e.target, async () => {
    const user = await login(email, pass, $("#lRemember").checked);
    show("success", "Đăng nhập thành công! Đang chuyển trang...");
    location.href = nextPage(user);
  });
});

/* ---------- Đăng ký ---------- */
$("#vRegister").addEventListener("submit", (e) => {
  e.preventDefault();
  const name = $("#rName").value.trim(), email = $("#rEmail").value, p1 = $("#rPass").value, p2 = $("#rPass2").value;
  if (name.length < 2) return show("error", "Vui lòng nhập họ và tên (ít nhất 2 ký tự).");
  const bad = checkText(name).block;
  if (bad.length) return show("error", `Tên hiển thị ${describeHits(bad)}. Vui lòng dùng tên phù hợp với Tiêu chuẩn cộng đồng.`);
  if (!EMAIL_RE.test(email.trim())) return show("error", "Email không hợp lệ.");
  if (p1.length < 8) return show("error", "Mật khẩu cần ít nhất 8 ký tự.");
  if (!(/[a-z]/.test(p1) && /[A-Z]/.test(p1) && /\d/.test(p1))) return show("error", "Mật khẩu cần có chữ hoa, chữ thường và chữ số.");
  if (p1 !== p2) return show("error", "Mật khẩu nhập lại không khớp.");
  if (!$("#rAgree").checked) return show("error", "Bạn cần đồng ý với Điều khoản sử dụng & Tiêu chuẩn cộng đồng.");
  busy(e.target, async () => {
    const user = await register(name, email, p1);
    try { await ensureUserDoc(user); await acceptTerms(user.uid, TERMS_VERSION); } catch (err) { console.warn("terms", err); }
    show("success", "Tạo tài khoản thành công! Đã gửi email xác minh tới " + user.email + ". Đang chuyển trang...");
    setTimeout(() => (location.href = nextPage(user)), 1200);
  });
});

/* ---------- Quên mật khẩu ---------- */
$("#vForgot").addEventListener("submit", (e) => {
  e.preventDefault();
  const email = $("#fEmail").value;
  if (!EMAIL_RE.test(email.trim())) return show("error", "Email không hợp lệ.");
  busy(e.target, async () => {
    await resetPassword(email);
    show("success", "Nếu email này đã đăng ký, bạn sẽ nhận được liên kết đặt lại mật khẩu trong vài phút. Hãy kiểm tra cả hộp thư Spam.");
  });
});

/* ---------- Khởi tạo ---------- */
(async () => {
  const mode = params.get("mode");
  go(["login", "register", "forgot"].includes(mode) ? mode : "login");
  if (!isConfigured) { $("#cfgAlert").hidden = false; return; }
  const user = await currentUser();
  if (user) location.replace(nextPage(user)); // đã đăng nhập thì vào thẳng
})();
