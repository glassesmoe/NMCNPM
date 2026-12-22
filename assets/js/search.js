/* =========================================================
   Tiện ích tìm kiếm dùng chung
   - Không phân biệt hoa thường và dấu tiếng Việt: "du an" khớp "Dự án"
   - Nhiều từ khoá: mọi từ đều phải xuất hiện (thứ tự bất kỳ)
   - highlight(): tô sáng phần khớp trong văn bản (trả về HTML đã escape)
   ========================================================= */
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escChar = (c) => ESC[c] || c;
const normChar = (c) => c.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");

export const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
export const tokens = (q) => norm(q).split(/\s+/).filter(Boolean);

/** Mọi từ khoá của q đều có trong một trong các trường. */
export function matches(q, ...fields) {
  const t = tokens(q);
  if (!t.length) return true;
  const hay = norm(fields.flat().filter((x) => x != null).join(" \u0001 "));
  return t.every((w) => hay.includes(w));
}

/** Escape HTML và bọc các đoạn khớp từ khoá bằng <mark>. */
export function highlight(text, q) {
  const s = String(text ?? "");
  const t = tokens(q);
  if (!t.length || !s) return [...s].map(escChar).join("");
  // Chuỗi chuẩn hoá + bản đồ vị trí về chuỗi gốc
  const chars = [...s];
  let n = ""; const map = [];
  chars.forEach((c, i) => { const k = normChar(c); for (let j = 0; j < k.length; j++) { n += k[j]; map.push(i); } });
  const on = new Array(chars.length).fill(false);
  t.forEach((w) => {
    let from = 0, at;
    while ((at = n.indexOf(w, from)) !== -1) {
      for (let k = at; k < at + w.length; k++) on[map[k]] = true;
      from = at + w.length;
    }
  });
  let out = "", open = false;
  chars.forEach((c, i) => {
    if (on[i] && !open) { out += "<mark>"; open = true; }
    if (!on[i] && open) { out += "</mark>"; open = false; }
    out += escChar(c);
  });
  return open ? out + "</mark>" : out;
}

/** Nhóm loại tệp theo phần mở rộng (dùng cho bộ lọc tài liệu). */
export function fileKind(name) {
  const e = (String(name).split(".").pop() || "").toLowerCase();
  if (["doc", "docx"].includes(e)) return "word";
  if (["xls", "xlsx", "csv"].includes(e)) return "excel";
  if (["ppt", "pptx"].includes(e)) return "ppt";
  if (e === "pdf") return "pdf";
  if (["png", "jpg", "jpeg", "gif"].includes(e)) return "image";
  if (["zip", "rar"].includes(e)) return "zip";
  return "other";
}
export const FILE_KINDS = { word: "Word", excel: "Excel / CSV", ppt: "PowerPoint", pdf: "PDF", image: "Ảnh", zip: "Nén (ZIP/RAR)", other: "Khác (TXT...)" };
