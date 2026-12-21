# TaskManager – Quản lý công việc & tiến độ dự án

Đồ án môn **Nhập môn Công nghệ phần mềm** – Hệ thống quản lý công việc và tiến độ dự án cho nhóm nhỏ.

Web app chạy trên GitHub Pages (HTML/CSS/JS thuần) + **Firebase Authentication** (đăng nhập) + **Cloud Firestore** (dữ liệu, phân quyền). Giao diện dựng theo phần *IV. Thiết kế giao diện* trong báo cáo. Màu sắc và font chữ lấy cảm hứng từ mẫu landing page E‑Learning (tông tím – hồng gradient, font Poppins).

## Các trang

| Trang | File | Nội dung |
|---|---|---|
| Trang chủ | `index.html` | Khách vãng lai: giới thiệu, dự án mẫu, hướng dẫn |
| Đăng nhập / Đăng ký | `login.html` | Email + mật khẩu (Firebase Authentication), quên mật khẩu |
| Tổng quan | `dashboard.html` | Dự án của tôi (kèm vai trò từng dự án), lời mời, công việc được giao, tạo dự án |
| Dự án | `project.html?id=…` | Bảng Kanban, danh sách, thành viên, cài đặt – **giao diện thay đổi theo vai trò của bạn trong dự án** |
| Quản trị | `admin.html` | Thống kê toàn hệ thống, danh sách dự án & người dùng, xuất CSV (chỉ `ADMIN_EMAILS`) |

## Phân quyền

- **Vai trò hệ thống:** ADMIN (email trong `ADMIN_EMAILS` và trong `firestore.rules`) / USER.
- **Vai trò trong dự án** (mỗi người một vai trò riêng cho từng dự án – có thể là Thành viên ở dự án này nhưng Trưởng nhóm ở dự án khác):

| Quyền | Trưởng nhóm | Thành viên | Người xem |
|---|:-:|:-:|:-:|
| Xem bảng công việc | ✓ | ✓ | ✓ |
| Tạo công việc | ✓ (giao cho bất kỳ ai) | ✓ (chỉ cho mình) | |
| Kéo việc To-Do ↔ In Progress ↔ In Review | ✓ | ✓ (việc của mình) | |
| Duyệt việc sang Done / trả lại | ✓ | | |
| Sửa, xoá công việc | ✓ | | |
| Mời thành viên, đổi vai trò, xoá thành viên | ✓ | | |
| Sửa thông tin, đóng, xoá dự án | ✓ | | |
| Rời dự án | ✓ (khi còn trưởng nhóm khác) | ✓ | ✓ |

- Người tạo dự án tự động là Trưởng nhóm; dự án luôn có ít nhất 1 Trưởng nhóm.
- Khi tạo dự án, **hạn chót là bắt buộc và phải sau ngày hiện tại** (kiểm tra cả trên giao diện lẫn trong Security Rules).
- Mời bằng email → người được mời thấy lời mời ở trang Tổng quan → **Chấp nhận / Từ chối**.
- Quyền được kiểm tra **trên máy chủ** bằng Firestore Security Rules (`firestore.rules`), không chỉ ẩn nút trên giao diện.
- Dữ liệu cập nhật **thời gian thực** cho mọi thành viên đang mở dự án.

## Cơ sở dữ liệu (Cloud Firestore)

```
users/{uid}                    name, email, emailLower, createdAt, lastLoginAt
projects/{projectId}           name, description, startDate, endDate, status (ACTIVE|PAUSED|CLOSED),
                               createdBy, createdAt,
                               members { uid: LEADER|MEMBER|VIEWER }, memberIds [uid],
                               pendingInvites { email: role }
projects/{projectId}/tasks/{taskId}
                               title, description, status (todo|progress|review|done),
                               priority (high|mid|low), due, assigneeUid, createdBy, createdAt, updatedAt, updatedBy
invitations/{projectId}_{email}
                               projectId, projectName, email, role, status (PENDING|ACCEPTED|DECLINED),
                               invitedBy, invitedByName, createdAt, respondedAt
```

## Đăng nhập & cấu hình Firebase

- Đăng ký bằng **họ tên + email + mật khẩu** (≥ 8 ký tự, có chữ hoa/thường/số), tự gửi email xác minh.
- Đăng nhập, *Ghi nhớ đăng nhập*, **Quên mật khẩu** (gửi link đặt lại qua email), Đăng xuất.
- Các trang `dashboard / project / admin.html` yêu cầu đăng nhập; chưa đăng nhập sẽ chuyển về `login.html`.

Dự án Firebase hiện dùng: **nmcnpm-taskmanager**. Nếu muốn dùng project Firebase khác:

1. <https://console.firebase.google.com> → **Create a project**.
2. **Authentication → Sign-in method** → bật **Email/Password**; **Settings → Authorized domains** → thêm `glassesmoe.github.io`.
3. **Project settings → Your apps → Web (</>)** → copy `firebaseConfig` vào `assets/js/firebase-config.js`.
4. **Firestore Database → Create database**, rồi tab **Rules** → dán nội dung `firestore.rules` → **Publish**.
5. Đổi email quản trị ở **cả** `ADMIN_EMAILS` (firebase-config.js) **và** hàm `isAdmin()` trong `firestore.rules`.

> `firebaseConfig` của ứng dụng web là thông tin công khai, được phép đưa lên GitHub. Bảo mật dữ liệu nằm ở Security Rules.

## Cấu trúc

```
├── index.html
├── login.html
├── dashboard.html
├── project.html
├── firestore.rules
├── admin.html
└── assets/
    ├── css/style.css   # toàn bộ giao diện, biến màu ở :root
    └── js/
        ├── icons.js            # bộ icon SVG (data-icon="...")
        ├── app.js              # hành vi dùng chung + từng trang
        ├── firebase-config.js  # ĐIỀN cấu hình Firebase ở đây
        ├── auth.js             # đăng nhập / đăng ký / quên mật khẩu
        ├── login.js            # logic trang login.html
        ├── data.js             # đọc/ghi Firestore (dự án, công việc, lời mời)
        ├── shell.js            # khung sidebar/topbar, chặn trang khi chưa đăng nhập
        ├── dashboard.js        # trang Tổng quan
        ├── project.js          # trang Dự án (Kanban theo vai trò)
        └── admin.js            # trang Quản trị
```

## Chạy thử

Trang chạy online tại **https://glassesmoe.github.io/NMCNPM/**.

Chạy trên máy: phần đăng nhập dùng ES module nên **không mở trực tiếp bằng double‑click (file://)**. Hãy chạy một máy chủ tĩnh, ví dụ `npx serve .` hoặc `python -m http.server`, rồi mở `http://localhost:...`. Nhớ thêm `localhost` vào Authorized domains (Firebase mặc định đã có).
