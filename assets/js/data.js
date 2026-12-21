/* =========================================================
   Lớp dữ liệu Firestore
   users/{uid}                      – hồ sơ người dùng
   projects/{pid}                   – dự án, members: { uid: LEADER|MEMBER|VIEWER }
   projects/{pid}/tasks/{tid}       – công việc
   invitations/{pid}_{email}        – lời mời tham gia dự án
   ========================================================= */
import {
  getFirestore, collection, doc, addDoc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  query, where, onSnapshot, serverTimestamp, writeBatch, arrayUnion, arrayRemove, deleteField, FieldPath
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { app, isConfigured, displayName } from "./auth.js";

export const db = isConfigured ? getFirestore(app) : null;

/* ---------- Hằng số ---------- */
export const ROLES = {
  LEADER: { label: "Trưởng nhóm", pill: "pill-purple", icon: "target" },
  MEMBER: { label: "Thành viên", pill: "pill-blue", icon: "kanban" },
  VIEWER: { label: "Người xem", pill: "pill-gray", icon: "eye" }
};
export const STATUS = {
  todo: { label: "To-Do", color: "#a99fc4", pill: "pill-gray" },
  progress: { label: "In Progress", color: "#8b3dff", pill: "pill-purple" },
  review: { label: "In Review", color: "#f2a20c", pill: "pill-amber" },
  done: { label: "Done", color: "#16b27c", pill: "pill-green" }
};
export const PRIORITY = {
  high: { label: "Cao", pill: "pill-red", cls: "p-high" },
  mid: { label: "Trung bình", pill: "pill-amber", cls: "p-mid" },
  low: { label: "Thấp", pill: "pill-green", cls: "p-low" }
};
export const PROJECT_STATUS = {
  ACTIVE: { label: "Đang thực hiện", pill: "pill-purple" },
  PAUSED: { label: "Tạm dừng", pill: "pill-amber" },
  CLOSED: { label: "Đã đóng", pill: "pill-gray" }
};

/* ---------- Tiện ích ---------- */
export const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
export const isOverdue = (t) => !!t.due && t.status !== "done" && t.due < todayISO();
export const fmtDate = (iso) => { if (!iso) return "—"; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };
export const tsMillis = (ts) => (ts && ts.toMillis ? ts.toMillis() : 0);
const snapList = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

/* ---------- Người dùng ---------- */
export async function ensureUserDoc(user) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  const base = { name: displayName(user), email: user.email, emailLower: user.email.toLowerCase(), lastLoginAt: serverTimestamp() };
  if (!snap.exists()) await setDoc(ref, { ...base, createdAt: serverTimestamp() });
  else await updateDoc(ref, base);
}

const userCache = new Map();
export async function getUsers(uids) {
  const missing = uids.filter((u) => !userCache.has(u));
  await Promise.all(missing.map(async (u) => {
    try {
      const s = await getDoc(doc(db, "users", u));
      userCache.set(u, s.exists() ? { uid: u, ...s.data() } : { uid: u, name: "Người dùng", email: "" });
    } catch (_) { userCache.set(u, { uid: u, name: "Người dùng", email: "" }); }
  }));
  const out = {};
  uids.forEach((u) => (out[u] = userCache.get(u)));
  return out;
}
export const watchAllUsers = (cb, onErr) => onSnapshot(collection(db, "users"), (s) => cb(snapList(s)), onErr);

/* ---------- Dự án ---------- */
export function watchMyProjects(uid, cb, onErr) {
  return onSnapshot(query(collection(db, "projects"), where("memberIds", "array-contains", uid)),
    (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
}
export function watchAllProjects(cb, onErr) {
  return onSnapshot(collection(db, "projects"),
    (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
}
export function watchProject(pid, cb, onErr) {
  return onSnapshot(doc(db, "projects", pid), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), onErr);
}

export async function createProject(user, { name, description, startDate, endDate }) {
  const ref = await addDoc(collection(db, "projects"), {
    name: name.trim(), description: (description || "").trim(),
    startDate: startDate || "", endDate: endDate || "", status: "ACTIVE",
    createdBy: user.uid, createdAt: serverTimestamp(),
    members: { [user.uid]: "LEADER" }, memberIds: [user.uid], pendingInvites: {}
  });
  return ref.id;
}
export const updateProjectInfo = (pid, patch) => updateDoc(doc(db, "projects", pid), patch);

export async function deleteProject(pid) {
  const tasks = await getDocs(collection(db, "projects", pid, "tasks"));
  const batch = writeBatch(db);
  tasks.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, "projects", pid));
  await batch.commit();
}

export const changeRole = (pid, uid, role) =>
  updateDoc(doc(db, "projects", pid), new FieldPath("members", uid), role);

export const removeMember = (pid, uid) =>
  updateDoc(doc(db, "projects", pid), new FieldPath("members", uid), deleteField(), "memberIds", arrayRemove(uid));

export const leaveProject = removeMember;

/* ---------- Lời mời ---------- */
export const inviteId = (pid, email) => `${pid}_${email.toLowerCase()}`;

export async function inviteMember(project, user, email, role) {
  const e = email.trim().toLowerCase();
  const batch = writeBatch(db);
  batch.set(doc(db, "invitations", inviteId(project.id, e)), {
    projectId: project.id, projectName: project.name, email: e, role, status: "PENDING",
    invitedBy: user.uid, invitedByName: displayName(user), createdAt: serverTimestamp()
  });
  batch.update(doc(db, "projects", project.id), new FieldPath("pendingInvites", e), role);
  await batch.commit();
}

export async function cancelInvite(pid, email) {
  const batch = writeBatch(db);
  batch.delete(doc(db, "invitations", inviteId(pid, email)));
  batch.update(doc(db, "projects", pid), new FieldPath("pendingInvites", email), deleteField());
  await batch.commit();
}

export function watchMyInvites(email, cb, onErr) {
  const q = query(collection(db, "invitations"), where("email", "==", email.toLowerCase()), where("status", "==", "PENDING"));
  return onSnapshot(q, (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
}

export async function respondInvite(inv, user, accept) {
  const batch = writeBatch(db);
  batch.update(doc(db, "invitations", inv.id), { status: accept ? "ACCEPTED" : "DECLINED", respondedAt: serverTimestamp() });
  const pref = doc(db, "projects", inv.projectId);
  if (accept) {
    batch.update(pref,
      new FieldPath("members", user.uid), inv.role,
      "memberIds", arrayUnion(user.uid),
      new FieldPath("pendingInvites", inv.email), deleteField());
  } else {
    batch.update(pref, new FieldPath("pendingInvites", inv.email), deleteField());
  }
  await batch.commit();
}

/* ---------- Công việc ---------- */
export function watchTasks(pid, cb, onErr) {
  return onSnapshot(collection(db, "projects", pid, "tasks"),
    (s) => cb(snapList(s).sort((a, b) => tsMillis(a.createdAt) - tsMillis(b.createdAt))), onErr);
}
export const createTask = (pid, user, data) => addDoc(collection(db, "projects", pid, "tasks"), {
  title: data.title.trim(), description: (data.description || "").trim(),
  status: data.status || "todo", priority: data.priority || "mid", due: data.due || "",
  assigneeUid: data.assigneeUid || null,
  createdBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: user.uid
});
export const updateTask = (pid, tid, user, patch) =>
  updateDoc(doc(db, "projects", pid, "tasks", tid), { ...patch, updatedAt: serverTimestamp(), updatedBy: user.uid });
export const deleteTask = (pid, tid) => deleteDoc(doc(db, "projects", pid, "tasks", tid));

/* ---------- Lỗi Firestore → tiếng Việt ---------- */
export function dbError(err) {
  const code = (err && err.code) || "";
  if (code === "permission-denied") return "Bạn không có quyền thực hiện thao tác này.";
  if (code === "unavailable") return "Mất kết nối máy chủ. Vui lòng thử lại.";
  if (code === "not-found") return "Dữ liệu không còn tồn tại.";
  if (code === "failed-precondition") return "Thao tác chưa thực hiện được (thiếu chỉ mục hoặc dữ liệu đã đổi).";
  return "Có lỗi xảy ra" + (code ? ` (${code})` : "") + ".";
}
