/* =========================================================
   Bảo vệ các trang bên trong: chưa đăng nhập → về login.html
   Gắn thông tin người dùng vào giao diện:
     [data-user-name]      → tên hiển thị
     [data-user-email]     → email
     [data-user-initials]  → chữ viết tắt trên avatar
     [data-logout]         → nút đăng xuất
   <body data-require="admin"> chỉ cho email trong ADMIN_EMAILS.
   ========================================================= */
import { currentUser, isConfigured, isAdmin, displayName, initials, logout } from "./auth.js";

const next = encodeURIComponent(location.pathname.split("/").pop() || "member.html");

(async () => {
  if (!isConfigured) { location.replace("login.html?next=" + next); return; }
  const user = await currentUser();
  if (!user) { location.replace("login.html?next=" + next); return; }
  if (document.body.dataset.require === "admin" && !isAdmin(user)) { location.replace("member.html"); return; }

  const name = displayName(user);
  document.querySelectorAll("[data-user-name]").forEach((el) => (el.textContent = name));
  document.querySelectorAll("[data-user-email]").forEach((el) => (el.textContent = user.email));
  document.querySelectorAll("[data-user-initials]").forEach((el) => (el.textContent = initials(name)));
  document.querySelectorAll("[data-admin-only]").forEach((el) => (el.hidden = !isAdmin(user)));
  document.querySelectorAll("[data-logout]").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); logout(); }));

  document.documentElement.classList.remove("auth-pending");
})();
