/* =========================================================
   Xác thực Email/Mật khẩu với Firebase Authentication
   ========================================================= */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  updateProfile, sendPasswordResetEmail, sendEmailVerification, signOut,
  setPersistence, browserLocalPersistence, browserSessionPersistence,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { firebaseConfig, ADMIN_EMAILS } from "./firebase-config.js";

export const isConfigured = !!firebaseConfig.apiKey && !firebaseConfig.apiKey.startsWith("DAN_");

export let app = null;
export let auth = null;
if (isConfigured) {
  app = initializeApp(firebaseConfig);
  auth = getAuth(app);
  auth.languageCode = "vi";
}

/* ---------- Vai trò ---------- */
export function isAdmin(user) {
  return !!user && ADMIN_EMAILS.map((e) => e.toLowerCase()).includes((user.email || "").toLowerCase());
}
export function homeFor(user) { return isAdmin(user) ? "admin.html" : "dashboard.html"; }

/* ---------- Thông báo lỗi tiếng Việt ---------- */
const MESSAGES = {
  "app/not-configured": "Chưa cấu hình Firebase – hãy điền thông tin trong assets/js/firebase-config.js.",
  "auth/invalid-email": "Email không hợp lệ.",
  "auth/missing-email": "Vui lòng nhập email.",
  "auth/missing-password": "Vui lòng nhập mật khẩu.",
  "auth/user-disabled": "Tài khoản này đã bị khoá. Hãy liên hệ quản trị viên.",
  "auth/user-not-found": "Email hoặc mật khẩu không đúng.",
  "auth/wrong-password": "Email hoặc mật khẩu không đúng.",
  "auth/invalid-credential": "Email hoặc mật khẩu không đúng.",
  "auth/invalid-login-credentials": "Email hoặc mật khẩu không đúng.",
  "auth/email-already-in-use": "Email này đã được đăng ký. Hãy đăng nhập hoặc dùng email khác.",
  "auth/weak-password": "Mật khẩu quá yếu – cần ít nhất 6 ký tự.",
  "auth/password-does-not-meet-requirements": "Mật khẩu chưa đáp ứng yêu cầu bảo mật.",
  "auth/requires-recent-login": "Vui lòng đăng nhập lại rồi thử lại.",
  "auth/too-many-requests": "Bạn thử quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.",
  "auth/network-request-failed": "Không kết nối được máy chủ. Kiểm tra mạng và thử lại.",
  "auth/operation-not-allowed": "Đăng nhập bằng Email/Mật khẩu chưa được bật trong Firebase.",
  "auth/unauthorized-domain": "Tên miền này chưa được cho phép trong Firebase (Authorized domains).",
  "auth/configuration-not-found": "Firebase chưa bật Authentication cho project này.",
  "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "API key Firebase không hợp lệ – kiểm tra firebase-config.js."
};
export function errorText(err) {
  const code = (err && err.code) || "";
  return MESSAGES[code] || "Có lỗi xảy ra" + (code ? ` (${code})` : "") + ". Vui lòng thử lại.";
}

/* ---------- Hành động ---------- */
function need() { if (!auth) throw { code: "app/not-configured" }; return auth; }

export async function login(email, password, remember) {
  const a = need();
  await setPersistence(a, remember ? browserLocalPersistence : browserSessionPersistence);
  const cred = await signInWithEmailAndPassword(a, email.trim(), password);
  return cred.user;
}

export async function register(name, email, password) {
  const a = need();
  const cred = await createUserWithEmailAndPassword(a, email.trim(), password);
  if (name) await updateProfile(cred.user, { displayName: name.trim() });
  try { await sendEmailVerification(cred.user); } catch (_) { /* không chặn đăng ký */ }
  return cred.user;
}

/* ---------- Hồ sơ ---------- */
export async function changeDisplayName(user, name) { await updateProfile(user, { displayName: name.trim() }); }
export async function changePassword(user, currentPw, newPw) {
  const cred = EmailAuthProvider.credential(user.email, currentPw);
  await reauthenticateWithCredential(user, cred);
  await updatePassword(user, newPw);
}
export const resendVerification = (user) => sendEmailVerification(user);

export function resetPassword(email) { return sendPasswordResetEmail(need(), email.trim()); }

export async function logout() { if (auth) await signOut(auth); location.replace("login.html"); }

/* Trả về user hiện tại (hoặc null) sau khi Firebase khôi phục phiên */
export function currentUser() {
  return new Promise((resolve) => {
    if (!auth) return resolve(null);
    const off = onAuthStateChanged(auth, (u) => { off(); resolve(u); });
  });
}

export function displayName(user) {
  return (user && (user.displayName || (user.email || "").split("@")[0])) || "Người dùng";
}
export function initials(name) {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  const s = parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0];
  return s.toUpperCase();
}
