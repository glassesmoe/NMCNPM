# TaskManager – Giao diện tĩnh (HTML/CSS/JS)

Đồ án môn **Nhập môn Công nghệ phần mềm** – Hệ thống quản lý công việc và tiến độ dự án cho nhóm nhỏ.

Bản này là **giao diện tĩnh**, dựng theo phần *IV. Thiết kế giao diện* trong báo cáo. Màu sắc và font chữ lấy cảm hứng từ mẫu landing page E‑Learning (tông tím – hồng gradient, font Poppins).

## Các trang

| Trang | File | Vai trò |
|---|---|---|
| Trang chủ | `index.html` | Khách vãng lai: xem dự án công khai, hướng dẫn |
| Đăng nhập / Đăng ký | `login.html` | Email + mật khẩu (Firebase Authentication), quên mật khẩu |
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

## Đăng nhập & Đăng ký (Firebase Authentication)

- Đăng ký bằng **họ tên + email + mật khẩu** (≥ 8 ký tự, có chữ hoa/thường/số), tự gửi email xác minh.
- Đăng nhập, *Ghi nhớ đăng nhập*, **Quên mật khẩu** (gửi link đặt lại qua email), Đăng xuất.
- Các trang `admin/leader/member/viewer.html` yêu cầu đăng nhập; chưa đăng nhập sẽ chuyển về `login.html`.
- Tài khoản mới mặc định là **Thành viên** (`member.html`). Email trong `ADMIN_EMAILS` vào được trang Quản trị.

### Cấu hình (làm 1 lần)

1. Vào <https://console.firebase.google.com> → **Create a project**.
2. **Build → Authentication → Get started → Sign-in method** → bật **Email/Password**.
3. **Authentication → Settings → Authorized domains → Add domain** → `glassesmoe.github.io`.
4. **Project settings → Your apps → Web (</>)** → đăng ký app → copy `firebaseConfig`.
5. Dán vào `assets/js/firebase-config.js` (thêm email quản trị vào `ADMIN_EMAILS` nếu cần), commit & push.

> `firebaseConfig` của ứng dụng web là thông tin công khai, được phép đưa lên GitHub. Bảo mật nằm ở cấu hình Authentication và Authorized domains.

## Cấu trúc

```
├── index.html
├── login.html
├── admin.html
├── leader.html
├── member.html
├── viewer.html
└── assets/
    ├── css/style.css   # toàn bộ giao diện, biến màu ở :root
    └── js/
        ├── icons.js            # bộ icon SVG (data-icon="...")
        ├── app.js              # hành vi dùng chung + từng trang
        ├── firebase-config.js  # ĐIỀN cấu hình Firebase ở đây
        ├── auth.js             # đăng nhập / đăng ký / quên mật khẩu
        ├── login.js            # logic trang login.html
        └── guard.js            # chặn trang khi chưa đăng nhập
```

## Chạy thử

Trang chạy online tại **https://glassesmoe.github.io/NMCNPM/**.

Chạy trên máy: phần đăng nhập dùng ES module nên **không mở trực tiếp bằng double‑click (file://)**. Hãy chạy một máy chủ tĩnh, ví dụ `npx serve .` hoặc `python -m http.server`, rồi mở `http://localhost:...`. Nhớ thêm `localhost` vào Authorized domains (Firebase mặc định đã có).
