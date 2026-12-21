# TaskManager – Giao diện tĩnh (HTML/CSS/JS)

Đồ án môn **Nhập môn Công nghệ phần mềm** – Hệ thống quản lý công việc và tiến độ dự án cho nhóm nhỏ.

Bản này là **giao diện tĩnh**, dựng theo phần *IV. Thiết kế giao diện* trong báo cáo. Màu sắc và font chữ lấy cảm hứng từ mẫu landing page E‑Learning (tông tím – hồng gradient, font Poppins).

## Các trang

| Trang | File | Vai trò |
|---|---|---|
| Trang chủ | `index.html` | Khách vãng lai: xem dự án công khai, hướng dẫn, đăng nhập (chọn vai trò demo) |
| Tổng quan hệ thống | `admin.html` | Quản trị viên (ADMIN) |
| Tổng quan trưởng nhóm | `leader.html` | Trưởng nhóm (LEADER) |
| Công việc của tôi | `member.html` | Thành viên (MEMBER): bảng Kanban kéo thả, Danh sách, Lịch |
| Tổng quan (chỉ đọc) | `viewer.html` | Người xem (VIEWER) |

## Tính năng demo (JavaScript thuần)

- Kéo thả thẻ công việc giữa 4 cột **To‑Do → In Progress → In Review → Done**; số liệu thống kê cập nhật theo.
- Thêm công việc mới, tìm kiếm, lọc theo độ ưu tiên, sắp xếp; dữ liệu lưu tạm trong `localStorage` (menu người dùng → *Khôi phục dữ liệu mẫu*).
- Chuyển tab Kanban / Danh sách / Lịch.
- Trưởng nhóm: tìm, lọc, sắp xếp dự án; bấm vào dự án để xem tiến độ và các giai đoạn.
- Quản trị viên: phân trang bảng *Dự án gần đây*.
- Thu gọn sidebar; responsive cho máy tính bảng và điện thoại.

## Cấu trúc

```
├── index.html
├── admin.html
├── leader.html
├── member.html
├── viewer.html
└── assets/
    ├── css/style.css   # toàn bộ giao diện, biến màu ở :root
    └── js/
        ├── icons.js    # bộ icon SVG (data-icon="...")
        └── app.js      # hành vi dùng chung + từng trang
```

## Chạy thử

Mở `index.html` bằng trình duyệt, hoặc bật **GitHub Pages** (Settings → Pages → Branch `main`, thư mục `/root`).
