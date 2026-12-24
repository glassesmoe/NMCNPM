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
| Hồ sơ | `profile.html` | Đổi tên hiển thị, đổi mật khẩu, gửi lại email xác minh, thống kê vai trò; Vi phạm & cảnh cáo (khiếu nại), báo cáo đã gửi |
| Điều khoản | `terms.html` | Điều khoản sử dụng & Tiêu chuẩn cộng đồng (TC1–TC9), kiểm duyệt, báo cáo, mức xử lý, khiếu nại |
| Quản trị | `admin.html` | Thống kê; Vi phạm & Kiểm duyệt (báo cáo, khiếu nại, quét nội dung); khoá / mở khoá tài khoản vi phạm; xoá dự án; thông báo hệ thống; nhật ký hệ thống; ma trận phân quyền; xuất CSV (chỉ `ADMIN_EMAILS`) |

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

- **Tìm kiếm & bộ lọc** (không phân biệt dấu: gõ "du an" vẫn ra "Dự án", nhiều từ khoá, tô sáng chỗ khớp – `assets/js/search.js`):
  - Trang chủ: tìm dự án công khai theo tên, mô tả, trưởng nhóm, tên công việc; lọc trạng thái, tiến độ; sắp xếp mới cập nhật / tiến độ / số thành viên / tên.
  - Tổng quan: tìm dự án của tôi (cả theo tên công việc bên trong); lọc vai trò, trạng thái, quá hạn, đang công khai; sắp xếp theo hạn chót, tiến độ, tên.
  - Dự án: lọc công việc theo từ khoá, người thực hiện, ưu tiên, trạng thái, hạn chót (quá hạn / 7 ngày tới / không hạn), giai đoạn; nhật ký hoạt động tìm theo nội dung và người thực hiện.
  - Tab **Tài liệu**: mọi tệp đính kèm của dự án, lọc theo loại tệp, người đăng, công việc, sắp xếp theo ngày / tên / dung lượng, tải xuống ngay; chế độ "Bình luận & link" tìm trong toàn bộ bình luận của dự án và mở đúng công việc chứa kết quả.
  - Trong mỗi công việc: tìm trong bình luận, tên tệp, link; lọc Có tệp / Có link / Của tôi.
  - Quản trị: tìm & lọc người dùng (có cảnh cáo), dự án (công khai, bị ẩn), báo cáo vi phạm (theo tiêu chuẩn, loại), nhật ký hệ thống (theo thao tác).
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
- **Trang Hướng dẫn, Trợ giúp, Giới thiệu** (`guide.html`, `help.html`, `about.html`): hướng dẫn sử dụng theo 4 chủ đề kèm ảnh minh hoạ (`assets/img/guide/`), câu hỏi thường gặp có ô tìm nhanh không phân biệt dấu, thông tin đồ án và nhóm thực hiện.
- **Dự án tạm dừng**: trạng thái "Tạm dừng" khoá thêm, sửa, xoá và kéo thả công việc (chặn cả ở giao diện và Security Rules) nhưng mọi người vẫn xem, bình luận và đính kèm tệp được; Trưởng nhóm chuyển lại "Đang thực hiện" để tiếp tục.
- **Quản trị tài khoản**: Admin khoá tài khoản vi phạm (kèm lý do) → người bị khoá thấy màn hình "Tài khoản đã bị khoá" và bị chặn đọc/ghi dữ liệu ở Security Rules; mở khoá lại được. Mọi thao tác quản trị ghi vào Nhật ký hệ thống.
- **Điều khoản & Tiêu chuẩn cộng đồng** (`terms.html`, dữ liệu quy tắc ở `assets/js/moderation.js`): 9 tiêu chuẩn TC1–TC9 (spam, quấy rối, khiêu dâm/bạo lực, lộ thông tin cá nhân, mạo danh/lừa đảo, mã độc/link nguy hiểm, bản quyền/gian lận, trái pháp luật, lạm dụng hệ thống) kèm mức độ. Đăng ký phải tích đồng ý; khi điều khoản đổi phiên bản, người dùng cũ phải đồng ý lại mới vào được ứng dụng.
- **Bộ lọc nội dung tự động**: khi đăng bình luận, tên/mô tả dự án, công việc, giai đoạn, tên hiển thị – chặn từ ngữ thô tục và link tải tệp chạy (.exe, .apk…); cảnh báo số điện thoại, CCCD/số thẻ, mật khẩu/OTP, link rút gọn, quảng cáo/cờ bạc, nội dung lặp. Người dùng vẫn đăng nội dung bị cảnh báo thì hệ thống tự gửi báo cáo cho Admin.
- **Báo cáo vi phạm**: nút cờ trên bình luận của người khác, nút báo cáo cạnh thành viên, nút "Báo cáo dự án" trên trang công khai; người báo cáo được ẩn danh với người bị báo cáo và theo dõi trạng thái trong Hồ sơ.
- **Kiểm duyệt (Admin)**: tab "Vi phạm & Kiểm duyệt" gom báo cáo theo nội dung, sắp theo mức độ; Admin kết luận theo tiêu chuẩn → gỡ bình luận / ẩn dự án khỏi trang công khai, ghi cảnh cáo, khoá 3/7/30 ngày hoặc vĩnh viễn (hệ thống đề xuất theo thang xử lý), hoặc đánh dấu "Không vi phạm". Nút "Quét nội dung" rà toàn bộ bình luận, dự án, công việc, tên người dùng bằng bộ lọc.
- **Cảnh cáo & khiếu nại**: người vi phạm nhận hộp thông báo cảnh cáo; mỗi cảnh cáo được khiếu nại một lần (kể cả khi đang bị khoá); Admin chấp nhận (thu hồi cảnh cáo, mở khoá) hoặc từ chối kèm phản hồi. Khoá có thời hạn tự hết khi đến ngày.
- **Thông báo hệ thống**: Admin gửi banner (Thông tin / Cảnh báo / Khẩn cấp) hiện cho mọi người dùng.
- **Dự án công khai**: Trưởng nhóm bật trong Cài đặt → dự án xuất hiện ở trang chủ cho khách vãng lai. Chỉ một bản tóm tắt (`publicProjects`) được công khai, không lộ email, bình luận, lời mời.
- **Ràng buộc thời gian**: hạn chót dự án phải sau hôm nay khi tạo; hạn chót công việc và giai đoạn không vượt hạn chót dự án; khi sửa hạn chót dự án không được sớm hơn công việc có hạn muộn nhất.

## Cơ sở dữ liệu (Cloud Firestore)

```
users/{uid}                    name, email, emailLower, createdAt, lastLoginAt, termsVersion, termsAcceptedAt,
                               banned, bannedReason, bannedAt, bannedBy, bannedUntil, strikes
users/{uid}/warnings/{id}      rule, reason, actionText, banDays, contentType, excerpt, projectName, reportIds, by, createdAt,
                               seen, appeal, appealStatus (PENDING|ACCEPTED|REJECTED), appealReply, revoked
reports/{id}                   type (comment|project|user), targetKey, projectId, taskId, commentId, targetUid, targetName,
                               excerpt, files, rule (TC1..TC9), detail, reporterUid, auto, byAdmin, status (OPEN|RESOLVED|DISMISSED),
                               actionText, note, resolvedBy, resolvedAt
projects/{projectId}           name, description, startDate, endDate, status (ACTIVE|PAUSED|CLOSED),
                               createdBy, createdAt,
                               members { uid: LEADER|MEMBER|VIEWER }, memberIds [uid],
                               pendingInvites { email: role }, phases [{id, name, due}], isPublic, hiddenByAdmin, hiddenReason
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
