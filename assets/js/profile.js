/* Trang Hồ sơ cá nhân: đổi tên, đổi mật khẩu, xác minh email */
import { initShell, esc, icon, paint, toast, avatarCls } from "./shell.js";
import { displayName, initials, changeDisplayName, changePassword, resendVerification, errorText, isAdmin } from "./auth.js";
import { ensureUserDoc, dbError } from "./data.js";

const $ = (s) => document.querySelector(s);
let ME = null;

function renderHead() {
  const name = displayName(ME);
  const av = $("#pfAvatar");
  av.className = "avatar xl " + avatarCls(ME.uid);
  av.textContent = initials(name);
  $("#pfName").textContent = name;
  $("#pfEmail").textContent = ME.email;
  $("#pfBadges").innerHTML =
    (isAdmin(ME) ? `<span class="pill pill-red">Quản trị viên hệ thống</span>` : `<span class="pill pill-purple">Người dùng</span>`) +
    (ME.emailVerified ? `<span class="pill pill-green">Email đã xác minh</span>` : `<span class="pill pill-amber">Email chưa xác minh</span>`);
  $("#pfNameInput").value = name;
  $("#pfEmailInput").value = ME.email;
  $("#verifyRow").innerHTML = ME.emailVerified
    ? `${icon("shield-check", "ic-sm")}<span>Email của bạn đã được xác minh.</span>`
    : `${icon("alert", "ic-sm")}<span>Email chưa được xác minh.</span><button type="button" class="link" id="btnVerify">Gửi lại email xác minh</button>`;
  $("#verifyRow").className = "verify-row " + (ME.emailVerified ? "ok" : "warn");
  paint($("#verifyRow"));
  const b = $("#btnVerify");
  if (b) b.addEventListener("click", async () => {
    b.disabled = true;
    try { await resendVerification(ME); toast("Đã gửi email xác minh – kiểm tra hộp thư (cả mục Spam).", "mail"); }
    catch (e) { toast(errorText(e), "alert"); b.disabled = false; }
  });
}

$("#nameForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = $("#pfNameInput").value.trim();
  if (name.length < 2) return toast("Tên cần ít nhất 2 ký tự.", "alert");
  const btn = e.target.querySelector("[type=submit]"); btn.disabled = true;
  try {
    await changeDisplayName(ME, name);
    await ensureUserDoc(ME);
    toast("Đã cập nhật tên hiển thị", "check-circle");
    setTimeout(() => location.reload(), 700);
  } catch (err) { toast(err.code && err.code.startsWith("auth/") ? errorText(err) : dbError(err), "alert"); }
  finally { btn.disabled = false; }
});

function score(p) {
  let s = 0;
  if (p.length >= 8) s++;
  if (/[a-z]/.test(p) && /[A-Z]/.test(p)) s++;
  if (/\d/.test(p)) s++;
  return s;
}
$("#pwForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const cur = $("#pwCur").value, n1 = $("#pwNew").value, n2 = $("#pwNew2").value;
  const err = !cur ? "Vui lòng nhập mật khẩu hiện tại." : n1.length < 8 ? "Mật khẩu mới cần ít nhất 8 ký tự." :
    score(n1) < 3 ? "Mật khẩu mới cần có chữ hoa, chữ thường và số." : n1 !== n2 ? "Mật khẩu nhập lại không khớp." :
    n1 === cur ? "Mật khẩu mới phải khác mật khẩu hiện tại." : "";
  $("#pwErr").textContent = err; $("#pwErr").hidden = !err;
  if (err) return;
  const btn = e.target.querySelector("[type=submit]"); btn.disabled = true; btn.textContent = "Đang xử lý...";
  try {
    await changePassword(ME, cur, n1);
    e.target.reset();
    toast("Đã đổi mật khẩu thành công", "lock");
  } catch (er) {
    $("#pwErr").textContent = er.code === "auth/invalid-credential" || er.code === "auth/wrong-password" ? "Mật khẩu hiện tại không đúng." : errorText(er);
    $("#pwErr").hidden = false;
  } finally { btn.disabled = false; btn.textContent = "Đổi mật khẩu"; }
});

let lastProjects = null;
function renderCounts() {
  if (!ME || !lastProjects) return;
  const list = lastProjects;
  {
      const roles = list.map((p) => p.members[ME.uid]);
      $("#pfProjects").textContent = list.length;
      $("#pfLeader").textContent = roles.filter((x) => x === "LEADER").length;
      $("#pfMember").textContent = roles.filter((x) => x === "MEMBER").length;
      $("#pfViewer").textContent = roles.filter((x) => x === "VIEWER").length;
  }
}

(async () => {
  const r = await initShell({ active: "profile", onProjects: (list) => { lastProjects = list; renderCounts(); } });
  ME = r.user;
  renderHead();
  renderCounts();
})();
