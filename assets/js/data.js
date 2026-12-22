/* =========================================================
   Lớp dữ liệu Firestore
   users/{uid}                      – hồ sơ người dùng
   projects/{pid}                   – dự án, members: { uid: LEADER|MEMBER|VIEWER }
   projects/{pid}/tasks/{tid}       – công việc
   invitations/{pid}_{email}        – lời mời tham gia dự án
   reports/{rid}                    – báo cáo vi phạm tiêu chuẩn cộng đồng
   users/{uid}/warnings/{wid}       – cảnh cáo vi phạm (kèm khiếu nại)
   ========================================================= */
import {
  getFirestore, collection, doc, addDoc, setDoc, getDoc, getDocs, updateDoc, deleteDoc,
  query, where, onSnapshot, serverTimestamp, writeBatch, arrayUnion, arrayRemove, deleteField, FieldPath, collectionGroup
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

/* Tìm tài khoản theo email (dùng khi mời thành viên). Trả về null nếu email chưa đăng ký trên website. */
export async function findUserByEmail(email) {
  const snap = await getDocs(query(collection(db, "users"), where("emailLower", "==", email.trim().toLowerCase())));
  if (!snap.docs.length) return null;
  const d = snap.docs[0];
  return { uid: d.id, ...d.data() };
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
  // Đánh dấu "đang xoá" để Security Rules cho phép dọn bình luận / tệp kể cả khi dự án đã đóng
  try { await updateDoc(doc(db, "projects", pid), { deleting: true }); } catch (_) { /* Admin không sửa được dự án – Rules đã cho phép Admin xoá */ }
  const refs = [];
  const tasks = await getDocs(collection(db, "projects", pid, "tasks"));
  for (const t of tasks.docs) {
    const cs = await getDocs(collection(db, "projects", pid, "tasks", t.id, "comments"));
    cs.docs.forEach((c) => refs.push(c.ref));
    refs.push(t.ref);
  }
  (await getDocs(collection(db, "projects", pid, "activity"))).docs.forEach((a) => refs.push(a.ref));
  for (const f of (await getDocs(collection(db, "projects", pid, "files"))).docs) {
    (await getDocs(collection(db, "projects", pid, "files", f.id, "chunks"))).docs.forEach((c) => refs.push(c.ref));
    refs.push(f.ref);
  }
  // Firestore giới hạn 500 thao tác / batch
  for (let i = 0; i < refs.length; i += 450) {
    const b = writeBatch(db);
    refs.slice(i, i + 450).forEach((r) => b.delete(r));
    await b.commit();
  }
  try { await deleteDoc(doc(db, "publicProjects", pid)); } catch (_) { /* không công khai */ }
  await deleteDoc(doc(db, "projects", pid));
}

export const changeRole = (pid, uid, role) =>
  updateDoc(doc(db, "projects", pid), new FieldPath("members", uid), role);

/* Xoá thành viên / rời dự án.
   Trong cùng một batch: gỡ người này khỏi các công việc đang được giao (assigneeUid = null),
   gửi thông báo (vẫn hợp lệ vì Security Rules đọc trạng thái trước batch) rồi xoá khỏi members. */
export async function removeMember(project, actor, uid, { tasks = [], notices = [] } = {}) {
  const pid = project.id;
  const pref = doc(db, "projects", pid);
  const mine = tasks.filter((t) => t.assigneeUid === uid);
  const unassign = (b, t) => b.update(doc(db, "projects", pid, "tasks", t.id), { assigneeUid: null, updatedAt: serverTimestamp(), updatedBy: actor.uid });
  // Nếu quá nhiều công việc, gỡ trước theo lô (người dùng vẫn còn là thành viên)
  let rest = mine;
  while (rest.length > 400) {
    const b = writeBatch(db); rest.slice(0, 400).forEach((t) => unassign(b, t)); await b.commit(); rest = rest.slice(400);
  }
  const batch = writeBatch(db);
  rest.forEach((t) => unassign(batch, t));
  notices.filter((n) => n.to && n.to !== actor.uid).forEach((n) => batch.set(doc(collection(db, "notifications")), {
    toUid: n.to, fromUid: actor.uid, fromName: displayName(actor), read: false, createdAt: serverTimestamp(),
    type: n.type, text: n.text, projectId: pid, taskId: null
  }));
  batch.update(pref, new FieldPath("members", uid), deleteField(), "memberIds", arrayRemove(uid));
  await batch.commit();
  return mine.length;
}

export const leaveProject = (project, user, opts) => removeMember(project, user, user.uid, opts);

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
  assigneeUid: data.assigneeUid || null, phaseId: data.phaseId || "",
  ...(data.status === "done" ? { doneDate: todayISO() } : {}),
  createdBy: user.uid, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), updatedBy: user.uid
});
/** Ngày hoàn thành (doneDate) dùng để thống kê "đúng hạn / trễ hạn"; ưu tiên doneDate, dự phòng updatedAt. */
export function doneDateOf(t) {
  if (t.status !== "done") return "";
  if (t.doneDate) return t.doneDate;
  const ms = tsMillis(t.updatedAt);
  return ms ? new Date(ms - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10) : "";
}
/** Việc đã xong: true = đúng hạn, false = trễ, null = không có hạn chót. */
export const onTime = (t) => (t.status === "done" && t.due ? (doneDateOf(t) || todayISO()) <= t.due : null);
/** Bổ sung doneDate khi chuyển sang Done, xoá khi đưa ra khỏi Done. */
export function withDoneDate(patch, prevStatus) {
  if (!("status" in patch)) return patch;
  if (patch.status === "done" && prevStatus !== "done") return { ...patch, doneDate: todayISO() };
  if (patch.status !== "done" && prevStatus === "done") return { ...patch, doneDate: "" };
  return patch;
}
export const updateTask = (pid, tid, user, patch) =>
  updateDoc(doc(db, "projects", pid, "tasks", tid), { ...patch, updatedAt: serverTimestamp(), updatedBy: user.uid });
export async function deleteTask(pid, tid) {
  const fs = await getDocs(query(collection(db, "projects", pid, "files"), where("taskId", "==", tid)));
  await deleteFiles(pid, fs.docs.map((d) => d.id));
  const cs = await getDocs(collection(db, "projects", pid, "tasks", tid, "comments"));
  const b = writeBatch(db);
  cs.docs.forEach((c) => b.delete(c.ref));
  b.delete(doc(db, "projects", pid, "tasks", tid));
  await b.commit();
}

/* ---------- Bình luận & đính kèm (link) ---------- */
export function watchComments(pid, tid, cb, onErr) {
  return onSnapshot(collection(db, "projects", pid, "tasks", tid, "comments"),
    (s) => cb(snapList(s).sort((a, b) => tsMillis(a.createdAt) - tsMillis(b.createdAt))), onErr);
}
export const addComment = (pid, tid, user, text, links, files) => addDoc(collection(db, "projects", pid, "tasks", tid, "comments"), {
  text: (text || "").trim(), links: links || [], files: files || [], authorUid: user.uid, authorName: displayName(user), createdAt: serverTimestamp()
});
export async function deleteComment(pid, tid, cid, files = []) {
  await deleteFiles(pid, files.map((f) => f.id));
  await deleteDoc(doc(db, "projects", pid, "tasks", tid, "comments", cid));
}

/* ---------- Tệp đính kèm (lưu trong Firestore) ----------
   Gói Spark không dùng được Cloud Storage, nên tệp được mã hoá base64 và chia thành
   nhiều phần ≤ 512 KB: projects/{pid}/files/{fileId} (thông tin) + .../chunks/{0000..} (dữ liệu). */
export const FILE_MAX_BYTES = 5 * 1024 * 1024;   // 5 MB mỗi tệp
export const FILE_MAX_PER_COMMENT = 3;
export const FILE_EXTS = ["doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "pdf", "txt", "zip", "rar", "png", "jpg", "jpeg", "gif"];
const CHUNK_CHARS = 699052;                        // 512 KB nhị phân → 699 052 ký tự base64 (chia hết cho 4)

function readBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(",")[1] || "");
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });
}

/** Tải một tệp lên; onProgress(sốPhầnĐãGhi, tổngSốPhần). Trả về {id, name, size, type}. */
export async function uploadFile(pid, tid, user, file, onProgress) {
  const b64 = await readBase64(file);
  const parts = [];
  for (let i = 0; i < b64.length; i += CHUNK_CHARS) parts.push(b64.slice(i, i + CHUNK_CHARS));
  if (!parts.length) parts.push("");
  const fref = doc(collection(db, "projects", pid, "files"));
  for (let i = 0; i < parts.length; i++) {
    await setDoc(doc(db, "projects", pid, "files", fref.id, "chunks", String(i).padStart(4, "0")), { i, data: parts[i], uploaderUid: user.uid });
    if (onProgress) onProgress(i + 1, parts.length);
  }
  const meta = { name: file.name.slice(0, 200), size: file.size, type: file.type || "", chunks: parts.length };
  await setDoc(fref, { ...meta, taskId: tid, uploaderUid: user.uid, uploaderName: displayName(user), createdAt: serverTimestamp() });
  return { id: fref.id, name: meta.name, size: meta.size, type: meta.type };
}

/** Ghép các phần và tải tệp về máy. */
export async function downloadFile(pid, f) {
  const snap = await getDocs(collection(db, "projects", pid, "files", f.id, "chunks"));
  if (!snap.docs.length) throw new Error("Tệp không còn tồn tại.");
  const parts = snap.docs.map((d) => d.data()).sort((a, b) => a.i - b.i).map((c) => {
    const bin = atob(c.data || ""); const arr = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
    return arr;
  });
  const url = URL.createObjectURL(new Blob(parts, { type: f.type || "application/octet-stream" }));
  const a = document.createElement("a"); a.href = url; a.download = f.name || "tai-lieu"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Xoá một số tệp khỏi một bình luận. Bình luận không còn nội dung, link hay tệp thì xoá luôn bình luận. */
export async function removeCommentFiles(pid, tid, comment, fileIds) {
  const drop = new Set(fileIds);
  const remain = (comment.files || []).filter((f) => !drop.has(f.id));
  const ref = doc(db, "projects", pid, "tasks", tid, "comments", comment.id);
  if (!remain.length && !(comment.text || "").trim() && !(comment.links || []).length) await deleteDoc(ref);
  else await updateDoc(ref, { files: remain });
  await deleteFiles(pid, [...drop]);
}

/** Tất cả tệp của dự án (realtime) – dùng cho tab Tài liệu. */
export const watchFiles = (pid, cb, onErr) => onSnapshot(collection(db, "projects", pid, "files"),
  (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
/** Đọc bình luận của nhiều công việc (tìm kiếm toàn dự án). */
export async function listProjectComments(pid, taskIds) {
  const out = [];
  for (let i = 0; i < taskIds.length; i += 8) {
    const parts = await Promise.all(taskIds.slice(i, i + 8).map((tid) => getDocs(collection(db, "projects", pid, "tasks", tid, "comments"))
      .then((s) => snapList(s).map((c) => ({ ...c, taskId: tid })))));
    parts.forEach((p) => out.push(...p));
  }
  return out.sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt));
}
export async function deleteFiles(pid, ids) {
  for (const id of ids || []) {
    const cs = await getDocs(collection(db, "projects", pid, "files", id, "chunks"));
    const b = writeBatch(db);
    cs.docs.forEach((c) => b.delete(c.ref));
    b.delete(doc(db, "projects", pid, "files", id));
    await b.commit();
  }
}

/* ---------- Thông báo ---------- */
export function watchNotifications(uid, cb, onErr) {
  return onSnapshot(query(collection(db, "notifications"), where("toUid", "==", uid)),
    (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
}
/** Gửi thông báo cho nhiều người (bỏ qua chính mình, bỏ trùng). Lỗi không chặn thao tác chính. */
export async function notify(user, toUids, data) {
  const targets = [...new Set(toUids.filter((u) => u && u !== user.uid))];
  if (!targets.length) return;
  const batch = writeBatch(db);
  targets.forEach((to) => batch.set(doc(collection(db, "notifications")), {
    toUid: to, fromUid: user.uid, fromName: displayName(user), read: false, createdAt: serverTimestamp(),
    type: data.type, text: data.text, projectId: data.projectId, taskId: data.taskId || null
  }));
  try { await batch.commit(); } catch (e) { console.warn("notify", e); }
}
export const markRead = (nid) => updateDoc(doc(db, "notifications", nid), { read: true });
export async function markAllRead(list) {
  const unread = list.filter((n) => !n.read);
  if (!unread.length) return;
  const batch = writeBatch(db);
  unread.forEach((n) => batch.update(doc(db, "notifications", n.id), { read: true }));
  await batch.commit();
}
export async function clearNotifications(list) {
  const batch = writeBatch(db);
  list.forEach((n) => batch.delete(doc(db, "notifications", n.id)));
  await batch.commit();
}

/* ---------- Nhật ký hoạt động ---------- */
export function watchActivity(pid, cb, onErr) {
  return onSnapshot(collection(db, "projects", pid, "activity"),
    (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
}
export async function logActivity(pid, user, type, text) {
  try {
    await addDoc(collection(db, "projects", pid, "activity"), {
      type, text, actorUid: user.uid, actorName: displayName(user), createdAt: serverTimestamp()
    });
  } catch (e) { console.warn("activity", e); }
}

/* ---------- Quản trị: khoá tài khoản ---------- */
export async function getMyUserDoc(uid) {
  const s = await getDoc(doc(db, "users", uid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}
/** Khoá tài khoản. days > 0: khoá có thời hạn; days <= 0 hoặc bỏ trống: khoá vĩnh viễn. */
export const banUser = (uid, admin, reason, days = -1) => updateDoc(doc(db, "users", uid), {
  banned: true, bannedReason: (reason || "").trim(), bannedAt: serverTimestamp(), bannedBy: admin.email,
  bannedUntil: days > 0 ? new Date(Date.now() + days * 864e5) : null
});
export const unbanUser = (uid) => updateDoc(doc(db, "users", uid), {
  banned: false, bannedReason: "", bannedAt: null, bannedBy: "", bannedUntil: null
});
/** Còn bị khoá không (khoá có thời hạn tự hết khi qua ngày mở khoá). */
export function isBannedNow(u) {
  if (!u || !u.banned) return false;
  const until = u.bannedUntil && u.bannedUntil.toMillis ? u.bannedUntil.toMillis() : 0;
  return !until || until > Date.now();
}

/* ---------- Điều khoản sử dụng ---------- */
export const acceptTerms = (uid, version) => updateDoc(doc(db, "users", uid), { termsVersion: version, termsAcceptedAt: serverTimestamp() });

/* ---------- Báo cáo vi phạm ----------
   reports/{rid}: { type: comment|project|user, targetKey, projectId, projectName, taskId, taskTitle, commentId,
                    targetUid, targetName, excerpt, files, rule, detail, reporterUid, reporterName, auto, status, ... } */
export const targetKeyOf = (r) => r.type === "comment" ? `c:${r.projectId}/${r.taskId}/${r.commentId}` : r.type === "project" ? `p:${r.projectId}` : `u:${r.targetUid}`;
export async function submitReport(user, data) {
  const r = {
    type: data.type, projectId: data.projectId || "", projectName: (data.projectName || "").slice(0, 120),
    taskId: data.taskId || "", taskTitle: (data.taskTitle || "").slice(0, 160), commentId: data.commentId || "",
    targetUid: data.targetUid || "", targetName: (data.targetName || "").slice(0, 80),
    excerpt: (data.excerpt || "").slice(0, 600), files: (data.files || []).slice(0, 3).map((f) => String(f).slice(0, 200)),
    rule: data.rule, detail: (data.detail || "").trim().slice(0, 500),
    reporterUid: user.uid, reporterName: displayName(user), auto: !!data.auto, byAdmin: !!data.byAdmin,
    status: "OPEN", createdAt: serverTimestamp()
  };
  r.targetKey = targetKeyOf(r);
  const ref = await addDoc(collection(db, "reports"), r);
  return { id: ref.id, ...r };
}
export const watchReports = (cb, onErr) => onSnapshot(collection(db, "reports"),
  (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
export const watchMyReports = (uid, cb, onErr) => onSnapshot(query(collection(db, "reports"), where("reporterUid", "==", uid)),
  (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
/** Đóng một nhóm báo cáo (cùng nội dung): status RESOLVED (vi phạm) | DISMISSED (không vi phạm). */
export async function closeReports(ids, admin, { status, rule, actionText, note }) {
  const b = writeBatch(db);
  ids.forEach((id) => b.update(doc(db, "reports", id), {
    status, decidedRule: rule || "", actionText: actionText || "", note: (note || "").slice(0, 500),
    resolvedBy: admin.email, resolvedAt: serverTimestamp()
  }));
  await b.commit();
}

/* ---------- Cảnh cáo & khiếu nại ---------- */
/** Ghi cảnh cáo cho người vi phạm. strikesAfter: số lần vi phạm sau khi ghi (Admin tính sẵn). */
export async function issueWarning(admin, targetUid, data, strikesAfter) {
  const b = writeBatch(db);
  const wref = doc(collection(db, "users", targetUid, "warnings"));
  b.set(wref, {
    rule: data.rule, reason: (data.reason || "").slice(0, 500), actionText: data.actionText || "", banDays: data.banDays || 0,
    contentType: data.contentType || "", excerpt: (data.excerpt || "").slice(0, 600), projectName: data.projectName || "",
    reportIds: data.reportIds || [], by: admin.email, createdAt: serverTimestamp(), seen: false,
    appeal: "", appealStatus: "", revoked: false
  });
  b.update(doc(db, "users", targetUid), { strikes: strikesAfter });
  await b.commit();
  return wref.id;
}
export const watchMyWarnings = (uid, cb, onErr) => onSnapshot(collection(db, "users", uid, "warnings"),
  (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
export async function markWarningsSeen(uid, list) {
  const b = writeBatch(db); let n = 0;
  list.filter((w) => !w.seen).forEach((w) => { b.update(doc(db, "users", uid, "warnings", w.id), { seen: true }); n++; });
  if (n) await b.commit();
}
export const appealWarning = (uid, wid, text) => updateDoc(doc(db, "users", uid, "warnings", wid), {
  appeal: text.trim().slice(0, 1000), appealStatus: "PENDING", appealAt: serverTimestamp()
});
/** Admin: mọi cảnh cáo trong hệ thống (collection group). */
export function watchAllWarnings(cb, onErr) {
  return onSnapshot(collectionGroup(db, "warnings"), (s) => cb(s.docs.map((d) => ({ id: d.id, uid: d.ref.path.split("/")[1], ...d.data() }))
    .sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
}
/** Admin: xử lý khiếu nại. accept → thu hồi cảnh cáo, giảm số lần vi phạm, mở khoá nếu đang bị khoá vì cảnh cáo này. */
export async function decideAppeal(admin, w, accept, reply, strikesAfter, unban) {
  const b = writeBatch(db);
  b.update(doc(db, "users", w.uid, "warnings", w.id), {
    appealStatus: accept ? "ACCEPTED" : "REJECTED", appealReply: (reply || "").slice(0, 500), appealBy: admin.email,
    appealDecidedAt: serverTimestamp(), revoked: !!accept, seen: false
  });
  if (accept) {
    const patch = { strikes: Math.max(0, strikesAfter) };
    if (unban) Object.assign(patch, { banned: false, bannedReason: "", bannedAt: null, bannedBy: "", bannedUntil: null });
    b.update(doc(db, "users", w.uid), patch);
  }
  await b.commit();
}

/* ---------- Kiểm duyệt nội dung (Admin) ---------- */
/** Ẩn dự án khỏi trang công khai vì vi phạm; Trưởng nhóm không bật lại được cho đến khi Admin gỡ ẩn. */
export async function adminHideProject(pid, reason) {
  await updateDoc(doc(db, "projects", pid), { isPublic: false, hiddenByAdmin: true, hiddenReason: (reason || "").slice(0, 300) });
  try { await deleteDoc(doc(db, "publicProjects", pid)); } catch (_) { /* chưa công khai */ }
}
export const adminUnhideProject = (pid) => updateDoc(doc(db, "projects", pid), { hiddenByAdmin: false, hiddenReason: "" });
export async function getCommentDoc(pid, tid, cid) {
  const s = await getDoc(doc(db, "projects", pid, "tasks", tid, "comments", cid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}
/** Admin: đọc toàn bộ bình luận (collection group) để quét nội dung vi phạm. */
export async function scanAllComments() {
  const s = await getDocs(collectionGroup(db, "comments"));
  return s.docs.map((d) => { const p = d.ref.path.split("/"); return { id: d.id, projectId: p[1], taskId: p[3], ...d.data() }; });
}

/* ---------- Quản trị: thông báo hệ thống ---------- */
export function watchAnnouncements(cb, onErr) {
  return onSnapshot(collection(db, "announcements"),
    (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
}
export const createAnnouncement = (admin, { title, body, level }) => addDoc(collection(db, "announcements"), {
  title: title.trim(), body: (body || "").trim(), level: level || "info",
  createdBy: admin.email, createdAt: serverTimestamp()
});
export const deleteAnnouncement = (id) => deleteDoc(doc(db, "announcements", id));

/* ---------- Quản trị: nhật ký hệ thống ---------- */
export function watchSystemLogs(cb, onErr) {
  return onSnapshot(collection(db, "systemLogs"),
    (s) => cb(snapList(s).sort((a, b) => tsMillis(b.createdAt) - tsMillis(a.createdAt))), onErr);
}
export async function logSystem(admin, action, text) {
  try { await addDoc(collection(db, "systemLogs"), { action, text, actorEmail: admin.email, actorUid: admin.uid, createdAt: serverTimestamp() }); }
  catch (e) { console.warn("systemLog", e); }
}

/* ---------- Dự án công khai ----------
   publicProjects/{pid}: bản tóm tắt chỉ đọc cho khách vãng lai
   (không lộ email, uid hay lời mời của dự án gốc) */
export async function listPublicProjects() {
  const s = await getDocs(collection(db, "publicProjects"));
  return snapList(s).sort((a, b) => tsMillis(b.updatedAt) - tsMillis(a.updatedAt));
}
export async function getPublicProject(pid) {
  const s = await getDoc(doc(db, "publicProjects", pid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}
export function buildPublicSnapshot(project, tasks, users) {
  const count = (st) => tasks.filter((t) => t.status === st).length;
  const leaders = Object.entries(project.members).filter(([, r]) => r === "LEADER").map(([u]) => (users[u] && users[u].name) || "");
  const phaseList = (project.phases || []).map((p) => {
    const t = tasks.filter((x) => x.phaseId === p.id);
    return { name: p.name, due: p.due || "", total: t.length, done: t.filter((x) => x.status === "done").length };
  });
  return {
    name: project.name, description: project.description || "", startDate: project.startDate || "", endDate: project.endDate || "",
    status: project.status || "ACTIVE", memberCount: project.memberIds.length, leaderNames: leaders.filter(Boolean),
    counts: { todo: count("todo"), progress: count("progress"), review: count("review"), done: count("done") },
    phases: phaseList,
    tasks: tasks.slice(0, 150).map((t) => ({
      title: t.title, status: t.status, priority: t.priority || "mid", due: t.due || "",
      assignee: t.assigneeUid ? ((users[t.assigneeUid] && users[t.assigneeUid].name) || "Thành viên") : "",
      phase: ((project.phases || []).find((p) => p.id === t.phaseId) || {}).name || ""
    }))
  };
}
export const savePublicSnapshot = (pid, snap) => setDoc(doc(db, "publicProjects", pid), { ...snap, updatedAt: serverTimestamp() });
export const deletePublicSnapshot = (pid) => deleteDoc(doc(db, "publicProjects", pid));

/* ---------- Lỗi Firestore → tiếng Việt ---------- */
export function dbError(err) {
  const code = (err && err.code) || "";
  if (code === "permission-denied") return "Bạn không có quyền thực hiện thao tác này.";
  if (code === "unavailable") return "Mất kết nối máy chủ. Vui lòng thử lại.";
  if (code === "not-found") return "Dữ liệu không còn tồn tại.";
  if (code === "failed-precondition") return "Thao tác chưa thực hiện được (thiếu chỉ mục hoặc dữ liệu đã đổi).";
  return "Có lỗi xảy ra" + (code ? ` (${code})` : "") + ".";
}
