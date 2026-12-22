/* =========================================================
   Điều khoản sử dụng & Tiêu chuẩn cộng đồng
   - Danh sách quy tắc (mã TC1..TC9) dùng chung cho trang điều khoản, báo cáo vi phạm, trang quản trị
   - Bộ lọc nội dung tự động (checkText): chặn ngôn từ thô tục / mã độc, gắn cờ dữ liệu cá nhân, link đáng ngờ
   ========================================================= */

export const TERMS_VERSION = "1.0";
export const TERMS_DATE = "22/12/2026";

// sev: 1 = nhẹ, 2 = trung bình, 3 = nghiêm trọng (có thể khoá vĩnh viễn ngay)
export const RULES = [
  { code: "TC1", title: "Spam & quảng cáo", sev: 1, desc: "Đăng lặp lại cùng một nội dung, quảng cáo, rao bán, kêu gọi đầu tư, chuỗi tin nhắn rác không liên quan đến công việc của dự án." },
  { code: "TC2", title: "Quấy rối, xúc phạm, thù ghét", sev: 2, desc: "Chửi bới, lăng mạ, đe doạ, bắt nạt thành viên khác; phân biệt đối xử vì giới tính, dân tộc, tôn giáo, vùng miền, khuyết tật." },
  { code: "TC3", title: "Nội dung khiêu dâm, bạo lực", sev: 3, desc: "Hình ảnh, tệp hoặc văn bản đồi truỵ, khiêu dâm, máu me, cổ vũ bạo lực hay tự gây hại." },
  { code: "TC4", title: "Lộ thông tin cá nhân", sev: 2, desc: "Đăng số điện thoại, CCCD, địa chỉ, số tài khoản, mật khẩu… của người khác khi chưa được đồng ý; chia sẻ dữ liệu nội bộ của dự án ra ngoài." },
  { code: "TC5", title: "Mạo danh, lừa đảo", sev: 3, desc: "Giả làm người khác, giả làm quản trị viên; lừa lấy mật khẩu, mã OTP, tiền hoặc thông tin của thành viên." },
  { code: "TC6", title: "Mã độc, tệp & link nguy hiểm", sev: 3, desc: "Đính kèm tệp chứa virus, link lừa đảo (phishing), link rút gọn che giấu đích đến, tệp cài đặt chương trình lạ." },
  { code: "TC7", title: "Vi phạm bản quyền, gian lận học thuật", sev: 1, desc: "Đăng tài liệu, phần mềm có bản quyền khi không được phép; mua bán, chia sẻ bài làm để gian lận." },
  { code: "TC8", title: "Nội dung trái pháp luật", sev: 3, desc: "Nội dung vi phạm pháp luật Việt Nam: cờ bạc, ma tuý, vũ khí, tuyên truyền chống phá, xuyên tạc." },
  { code: "TC9", title: "Lạm dụng hệ thống", sev: 2, desc: "Tạo nhiều tài khoản để né khoá, cố tình làm quá tải hệ thống, dò quét lỗ hổng, báo cáo sai sự thật nhiều lần." }
];
export const RULE = Object.fromEntries(RULES.map((r) => [r.code, r]));
export const ruleLabel = (code) => (RULE[code] ? `${code} · ${RULE[code].title}` : code || "—");

// Thang xử lý theo số lần vi phạm (cảnh cáo còn hiệu lực)
export const PENALTIES = [
  { n: 1, text: "Gỡ nội dung + Cảnh cáo lần 1" },
  { n: 2, text: "Gỡ nội dung + Cảnh cáo lần 2 + Khoá 7 ngày" },
  { n: 3, text: "Khoá tài khoản vĩnh viễn" }
];
export function suggestAction(prevStrikes, sev) {
  if (sev >= 3) return { warn: true, banDays: prevStrikes >= 1 ? -1 : 30 };
  const n = prevStrikes + 1;
  if (n >= 3) return { warn: true, banDays: -1 };
  if (n === 2) return { warn: true, banDays: 7 };
  return { warn: true, banDays: 0 };
}
export const BAN_OPTIONS = [
  { v: 0, label: "Không khoá" }, { v: 3, label: "Khoá 3 ngày" }, { v: 7, label: "Khoá 7 ngày" },
  { v: 30, label: "Khoá 30 ngày" }, { v: -1, label: "Khoá vĩnh viễn" }
];

/* ---------- Bộ lọc nội dung tự động ---------- */
const strip = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
// Từ ngữ thô tục phổ biến → chặn đăng. Tiếng Việt so khớp CÓ dấu (tránh nhầm "lớn", "các", "buổi"...),
// viết tắt / tiếng Anh so khớp không dấu. Chỉ khớp nguyên từ.
const VI_BAD = ["địt", "lồn", "buồi", "cặc", "đéo", "đụ", "đĩ", "óc chó", "thằng chó", "con chó đẻ", "đồ ngu", "ngu như bò", "súc vật", "mẹ mày", "bố mày"];
const ACRO_BAD = ["dmm", "dcm", "dkm", "vcl", "vkl", "clgt", "cmm", "fuck", "fucking", "shit", "bitch", "motherfucker"];
const wordRe = (list) => new RegExp(`(^|[^\\p{L}\\p{N}])(${list.map((w) => w.replace(/ /g, "\\s+")).join("|")})(?=$|[^\\p{L}\\p{N}])`, "iu");
const VI_RE = wordRe(VI_BAD), ACRO_RE = wordRe(ACRO_BAD);
const SCAM_RE = /(nap the|nhan thuong|trung thuong|kiem tien online|dau tu sinh loi|lai suat \d+%|vay tien nhanh|ca do|casino|ca cuoc|nha cai|lo de|xoc dia)/i;
const SHORT_RE = /https?:\/\/(bit\.ly|tinyurl\.com|t\.co|goo\.gl|cutt\.ly|is\.gd|shorturl\.at|rb\.gy|tiny\.cc|ow\.ly)\//i;
const EXE_RE = /https?:\/\/\S+\.(exe|msi|bat|cmd|scr|apk|vbs|jar|ps1)(\?|$|\s)/i;
const PHONE_RE = /(^|\D)(0|\+84)(3|5|7|8|9)\d{8}(?!\d)/;
const CCCD_RE = /(^|\D)0\d{11}(?!\d)/;
const CARD_RE = /(^|\D)(\d[ -]?){15,18}\d(?!\d)/;
const PASS_RE = /(mat khau|password|pass|otp|ma xac (nhan|thuc))\s*(la|:|=)\s*\S+/i;

/**
 * Kiểm tra văn bản trước khi đăng.
 * Trả về { block: [{code, why}], flag: [{code, why}] }
 *  - block: vi phạm rõ ràng → không cho đăng
 *  - flag : có thể vi phạm → hỏi lại người dùng; nếu vẫn đăng thì tự gửi báo cáo cho Admin xem xét
 */
export function checkText(raw) {
  const s = strip(raw), out = { block: [], flag: [] };
  if (!s.trim()) return out;
  if (VI_RE.test(String(raw).toLowerCase().normalize("NFC")) || ACRO_RE.test(s)) out.block.push({ code: "TC2", why: "chứa từ ngữ thô tục / xúc phạm" });
  if (EXE_RE.test(raw)) out.block.push({ code: "TC6", why: "chứa link tải tệp chạy chương trình (.exe, .apk, .bat...)" });
  if (SCAM_RE.test(s)) out.flag.push({ code: "TC1", why: "có dấu hiệu quảng cáo, cờ bạc hoặc lừa đảo" });
  if (SHORT_RE.test(raw)) out.flag.push({ code: "TC6", why: "dùng link rút gọn che giấu trang đích" });
  if (PASS_RE.test(s)) out.flag.push({ code: "TC4", why: "có thể đang chia sẻ mật khẩu / mã OTP" });
  else if (CCCD_RE.test(raw) || CARD_RE.test(raw.replace(/\b\d{4}-\d{2}-\d{2}\b/g, ""))) out.flag.push({ code: "TC4", why: "có dãy số giống CCCD / số thẻ / số tài khoản" });
  else if (PHONE_RE.test(raw.replace(/\s|\./g, ""))) out.flag.push({ code: "TC4", why: "có số điện thoại" });
  if (/(.{6,})\1{3,}/.test(s) || /(.)\1{14,}/.test(s)) out.flag.push({ code: "TC1", why: "lặp lại ký tự / nội dung nhiều lần" });
  return out;
}
export const describeHits = (list) => list.map((h) => `${h.why} (${ruleLabel(h.code)})`).join("; ");
