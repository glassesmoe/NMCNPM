# TaskManager – Quản lý công việc & tiến độ dự án

Đồ án môn **Nhập môn Công nghệ phần mềm** – Hệ thống quản lý công việc và tiến độ dự án cho nhóm nhỏ.

Web app chạy trên GitHub Pages (HTML/CSS/JS thuần) + **Firebase Authentication** (đăng nhập) + **Cloud Firestore** (dữ liệu, phân quyền). Giao diện dựng theo phần *IV. Thiết kế giao diện* trong báo cáo. Màu sắc và font chữ lấy cảm hứng từ mẫu landing page E‑Learning (tông tím – hồng gradient, font Poppins).

## Các trang

| Trang | File | Nội dung |
|---|---|---|
| Trang chủ | `index.html` | Khách vãng lai: giới thiệu, dự án mẫu, hướng dẫn |
| Đăng nhập / Đăng ký | `login.html` | Email + mật khẩu (Firebase Authentication), quên mật khẩu |
| Tổng quan | `dashboard.html` | Dự án của tôi (kèm vai trò từng dự án), lời mời, công việc được giao, tạo dự án |
| Dự án | `project.html?id=…` | Kanban · Danh sách · Lịch · Thành viên · Báo cáo · Hoạt động · Cài đặt – **giao diện thay đổi theo vai trò của bạn trong dự án** |
| Dự án công khai | `public.html?id=…` | Khách vãng lai xem tiến độ & bảng công việc (chỉ đọc) của dự án được bật công khai |
| Hồ sơ | `profile.html` | Đổi tên hiển thị, đổi mật khẩu, gửi lại email xác minh, thống kê vai trò |
| Quản trị | `admin.html` | Thống kê; khoá / mở khoá tài khoản vi phạm; xoá dự án; thông báo hệ thống; nhật ký hệ thống; ma trận phân quyền; xuất CSV (chỉ `ADMIN_EMAILS`) |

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

## Tính năng chính

- **Bình luận & tài liệu** trong mỗi công việc: trao đổi, đính kèm link tài liệu (Google Drive, OneDrive, GitHub…).
- **Thông báo** (chuông góc trên): được giao việc, việc được duyệt / bị trả lại, có việc chờ duyệt, bình luận mới, thành viên mới tham gia, đổi vai trò, lời mời.
- **Báo cáo** (Trưởng nhóm): biểu đồ trạng thái, ưu tiên, tiến độ từng giai đoạn, hiệu suất từng thành viên, việc quá hạn / sắp đến hạn; xuất CSV, in báo cáo.
- **Lịch**: công việc theo hạn chót, chuyển tháng, đánh dấu hạn chót dự án.
- **Giai đoạn dự án**: Trưởng nhóm tạo các giai đoạn, gán công việc vào giai đoạn; tiến độ giai đoạn tính tự động.
- **Nhật ký hoạt động**: ghi lại tạo / giao / chuyển / duyệt / xoá việc, mời, tham gia, đổi vai trò…
- **Đính kèm tệp trong bình luận**: Word, Excel, PowerPoint, PDF, TXT, CSV, ZIP/RAR, ảnh – tối đa 5 MB/tệp, 3 tệp/bình luận; nhấn vào tệp để tải xuống. Vì gói Spark không dùng được Cloud Storage, tệp được lưu ngay trong Firestore (`projects/{id}/files/{fileId}` + `chunks/` mỗi phần ≤ 512 KB). Người đăng hoặc Trưởng nhóm xoá được từng tệp (nút thùng rác) hoặc bấm "Chọn tệp để xoá" để tích nhiều tệp rồi xoá một lượt; xoá bình luận / công việc / dự án sẽ xoá luôn tệp. Dự án "Đã đóng" không xoá được bình luận và tệp.
- **Mời thành viên**: chỉ mời được email đã có tài khoản trên website; email chưa đăng ký sẽ báo "Tài khoản ... chưa tồn tại trên website" và không gửi lời mời.
- **Xoá thành viên / Rời dự án**: Trưởng nhóm bấm "Xoá khỏi dự án" trong tab Thành viên; ai cũng có nút "Rời dự án" ở đầu trang dự án. Các công việc đang giao cho người đó tự chuyển về "Chưa giao"; người bị xoá nhận thông báo, các trưởng nhóm nhận thông báo khi có người rời dự án. Trưởng nhóm duy nhất phải chuyển quyền trước khi rời.
- **Dự án đã đóng**: khi Trưởng nhóm chuyển trạng thái sang "Đã đóng", công việc và bình luận chuyển sang chỉ xem (chặn cả ở giao diện và Security Rules); mở lại bằng cách đổi trạng thái trong tab Cài đặt.
- **Quản trị tài khoản**: Admin khoá tài khoản vi phạm (kèm lý do) → người bị khoá thấy màn hình "Tài khoản đã bị khoá" và bị chặn đọc/ghi dữ liệu ở Security Rules; mở khoá lại được. Mọi thao tác quản trị ghi vào Nhật ký hệ thống.
- **Thông báo hệ thống**: Admin gửi banner (Thông tin / Cảnh báo / Khẩn cấp) hiện cho mọi người dùng.
- **Dự án công khai**: Trưởng nhóm bật trong Cài đặt → dự án xuất hiện ở trang chủ cho khách vãng lai. Chỉ một bản tóm tắt (`publicProjects`) được công khai, không lộ email, bình luận, lời mời.
- **Ràng buộc thời gian**: hạn chót dự án phải sau hôm nay khi tạo; hạn chót công việc và giai đoạn không vượt hạn chót dự án; khi sửa hạn chót dự án không được sớm hơn công việc có hạn muộn nhất.

## Cơ sở dữ liệu (Cloud Firestore)

```
users/{uid}                    name, email, emailLower, createdAt, lastLoginAt, banned, bannedReason, bannedAt, bannedBy
projects/{projectId}           name, description, startDate, endDate, status (ACTIVE|PAUSED|CLOSED),
                               createdBy, createdAt,
                               members { uid: LEADER|MEMBER|VIEWER }, memberIds [uid],
                               pendingInvites { email: role }, phases [{id, name, due}], isPublic
projects/{projectId}/tasks/{taskId}
                               title, description, status (todo|progress|review|done), phaseId,
                               priority (high|mid|low), due, assigneeUid, createdBy, createdAt, updatedAt, updatedBy
projects/{projectId}/tasks/{taskId}/comments/{commentId}
                               text, links [{url, name}], authorUid, authorName, createdAt
projects/{projectId}/activity/{activityId}
                               type, text, actorUid, actorName, createdAt
notifications/{id}             toUid, fromUid, fromName, type, text, projectId, taskId, read, createdAt
publicProjects/{projectId}     bản tóm tắt công khai: name, description, dates, status, memberCount, leaderNames,
                               counts, phases, tasks [{title, status, priority, due, assignee, phase}], updatedAt
announcements/{id}             title, body, level (info|warn|danger), createdBy, createdAt
systemLogs/{id}                action, text, actorEmail, actorUid, createdAt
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
├── profile.html
├── public.html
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
        ├── project.js          # trang Dự án (Kanban, lịch, báo cáo, bình luận… theo vai trò)
        ├── profile.js          # trang Hồ sơ
        ├── public.js           # trang xem dự án công khai
        ├── public-list.js      # danh sách dự án công khai ở trang chủ
        └── admin.js            # trang Quản trị
```

## Chạy thử

Trang chạy online tại **https://glassesmoe.github.io/NMCNPM/**.

Chạy trên máy: phần đăng nhập dùng ES module nên **không mở trực tiếp bằng double‑click (file://)**. Hãy chạy một máy chủ tĩnh, ví dụ `npx serve .` hoặc `python -m http.server`, rồi mở `http://localhost:...`. Nhớ thêm `localhost` vào Authorized domains (Firebase mặc định đã có).
