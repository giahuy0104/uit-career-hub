# Database

PostgreSQL schema được quản lý bằng SQL migration; không sửa trực tiếp schema development/production qua Neon Console.

## Thư mục

```text
database/
├── migrations/
│   ├── 0001_initial_mvp_schema.sql
│   ├── ...
│   ├── 0010_email_delivery_outbox.sql
│   ├── 0016_internship_placement_lifecycle.sql
│   └── 0017_internship_evaluations.sql
└── seeds/
    ├── development.sql
    └── demo-reset.sql
```

Migration runner lưu version, checksum và thời gian áp dụng trong `schema_migrations`. File migration đã áp dụng không được chỉnh sửa; hãy tạo version mới.

Migration `0010` tạo transactional outbox `email_deliveries`. Chỉ các notification thuộc phạm vi
email hiện tại được trigger enqueue; dữ liệu notification cũ không được backfill để tránh gửi email
lịch sử ngoài ý muốn khi bật provider lần đầu.

Migration `0011` bổ sung mã số thuế duy nhất, optimistic version cho doanh nghiệp và nguyên nhân tạm
ngưng tài khoản. Đây là nền tảng cho UIT quản lý đối tác, tạo link kích hoạt một lần và khôi phục đúng
các tài khoản bị tạm ngưng theo doanh nghiệp mà không mở nhầm tài khoản đã bị UIT khóa riêng.

Migration `0015` chỉ bổ sung các index phục vụ báo cáo hồ sơ theo thời gian, khoa/ngành/khóa và
doanh nghiệp/loại cơ hội. Migration không đổi enum, constraint hoặc state machine hiện có.

Migration `0016` tạo aggregate `internship_placements` và history riêng cho vòng đời
`HIRED → STARTED → COMPLETED`. Application vẫn giữ `HIRED` terminal; dữ liệu `HIRED` cũ được backfill
an toàn từ offer và application history, không reset hoặc ghi đè dữ liệu production.

Migration `0017` tạo `internship_evaluations` cho phiếu Company và Student sau `COMPLETED`. Database khóa điểm
trong khoảng 1–5, một phiếu cho mỗi vai trò/placement và một command cho mỗi placement; phiếu chỉ có API tạo/đọc,
không có API sửa hoặc xóa.

Migration `0020` thêm hạ tầng trợ lý AI (Gemini): `ai_settings` (một dòng, công tắc bật/tắt do UIT điều khiển),
`ai_call_logs` (thời gian, người gọi, chức năng, độ trễ, token; không lưu nội dung gửi cho AI) và `ai_suggestions`
(kết quả đã tạo, khóa theo hash nội dung để không gọi lại AI khi nội dung chưa đổi). AI không ghi vào bảng kế hoạch hay nhật ký.

Migration `0021` thêm `ai_daily_usage` (một dòng mỗi người/ngày theo giờ Việt Nam) để giữ lượt gọi AI một cách nguyên tử:
lượt được trừ bằng một câu upsert có điều kiện trước khi gọi Gemini, nên các request đồng thời không thể cùng dùng lượt cuối.

Migration `0022` bổ sung index theo người nhận và thời điểm tạo để SSE lấy snapshot thông báo mới nhất mà không
phải quét toàn bộ hộp thư của người dùng. Bản nháp của migration này từng mang số `0020`.

Migration `0023` thêm kỹ năng (`student_skills`), nhóm ngành và loại cơ hội sinh viên quan tâm, cùng chức năng AI
`JOB_MATCH`. Điểm phù hợp do hệ thống tính, AI chỉ giải thích.

Migration `0024` thêm `job_interaction_events` (hiển thị, xem, bấm gợi ý) để huấn luyện lại mô hình xếp hạng bằng hành vi thật. Chi tiết học máy: `ml/README.md`.

Migration `0025` thêm cài đặt riêng từng chức năng AI (`ai_feature_settings`), hạn mức riêng (`ai_feature_daily_usage`) và đánh giá hữu ích (`ai_feedback`). Công tắc chung trong `ai_settings` vẫn là công tắc tổng.

Migration `0026` thêm `text_embeddings` (vector embedding của tin, kỹ năng, nhóm ngành; tính lại khi nội dung đổi) và hai chức năng AI `SKILL_SUGGEST`, `SEMANTIC_SEARCH`.

Migration `0027` gom danh mục tên chức năng AI cho mọi bảng AI (thêm `APPLICANT_RANKER`, `JOB_MODERATION`, `PROFILE_REVIEW`, `PROFILE_TIPS`, `EVALUATION_SUMMARY` của Đợt C) để các PR sau không phải sửa lại cùng ràng buộc; `ai_suggestions` nay dùng chung danh sách. Chỉ thêm dòng cài đặt cho `APPLICANT_RANKER`.

Migration `0028` làm việc tương tự cho Đợt D (`DUPLICATE_JOBS`, `LOG_FEEDBACK`, `DOCUMENT_CHECK`, `INTERVIEW_SLOTS`, `PLACEMENT_FORECAST`, `HELP_ASSISTANT`) và cho `text_embeddings` thêm loại `HELP_CHUNK` (đoạn tài liệu hướng dẫn của trợ lý hỏi đáp).

Migration `0029` làm việc tương tự cho Đợt E (`REPORT_NARRATIVE`, `SKILL_GAP`, `JOB_DRAFT_REVIEW`, `INTERVIEW_QUESTIONS`, `LOG_SIMILARITY`, `SKILL_DUPLICATES`, `REJECTION_NOTE`, `STALLED_APPLICATIONS`).

Migration `0031` thêm `SCHOOL_ASSISTANT` (trợ lý thông tin nhà trường cho doanh nghiệp và cán bộ UIT, chỉ trả lời từ uit.edu.vn).

## Lệnh

```powershell
pnpm db:migrate
pnpm db:seed
pnpm db:setup
pnpm db:demo:check
```

- `db:migrate` yêu cầu `DATABASE_URL_DIRECT` khi runtime URL là Neon pooler.
- `db:seed` chỉ dành cho development và dùng dữ liệu cố định với `ON CONFLICT DO NOTHING`.
- `DATABASE_URL_TEST` phải là branch/database riêng; không dùng URL production cho test.

## Khôi phục checkpoint demo

`db:seed` chỉ bổ sung bản ghi còn thiếu và không đưa các trạng thái đã thay đổi về ban đầu. Trước buổi bảo vệ, dùng lệnh reset có chốt an toàn:

```powershell
$env:ALLOW_DEMO_RESET = "true"
pnpm db:demo:reset
$env:ALLOW_DEMO_RESET = "false"
pnpm db:demo:check
```

- Lệnh reset bị chặn trong `NODE_ENV=production` và khi chưa bật `ALLOW_DEMO_RESET`.
- Reset chỉ tác động đến các tài khoản, doanh nghiệp, tin và hồ sơ có định danh demo cố định; không dùng `TRUNCATE` hoặc `DROP`.
- Reset xóa refresh token của tài khoản demo, nên cần đăng nhập lại trên các cửa sổ trình bày.
- `db:demo:check` là lệnh chỉ đọc, kiểm tra tài khoản, tin, ba đơn, offer và thông báo có đúng checkpoint hay không.
- Kịch bản trình bày nằm tại `docs/demo/e2e-defense-script.md`.

## Tài khoản/định danh demo

Các định danh demo nằm trong `database/seeds/development.sql` và chỉ được dùng trên database development/E2E riêng. Mật khẩu test phải được nạp qua biến môi trường E2E, không ghi vào tài liệu hoặc cấu hình production. Không chạy seed development trên production.

## Dữ liệu demo các chức năng AI

`database/seeds/demo-showcase.sql` thêm hai doanh nghiệp giả định (`DEMO-SONGHAN`, `DEMO-MAYXANH`), chín sinh viên `DEMO-01`…`DEMO-09` (email `demo.<tên>@student.uit.edu.vn`), mười tin và các đơn, kỳ thực tập ở nhiều giai đoạn để trình bày xếp hạng ứng viên, kiểm duyệt tin (thu phí, đăng trùng), cảnh báo rủi ro, dự báo, góp ý nhật ký và tóm tắt đánh giá.

- Chỉ thêm dữ liệu, không sửa hoặc xoá dữ liệu thật; chạy lại nhiều lần không sinh bản trùng (id cố định theo `md5('showcase:<khoá>')`).
- Cần tài khoản `admin.career@uit.edu.vn` của seed gốc; dừng nếu email demo đã thuộc tài khoản khác.
- Được chạy trên public để demo; khi đó nên đổi mật khẩu các tài khoản demo.

## Kịch bản ba đơn

Sinh viên `20521067` có:

- VNG Backend: `OFFER_PENDING_STUDENT`.
- FPT Data Engineer: `COMPANY_REVIEWING`.
- VNG Frontend: `UIT_REVIEWING`.

Kịch bản demo cho sinh viên accept offer VNG, UIT confirm placement, sau đó hai đơn đang hoạt động còn lại chuyển `WITHDRAWN` với `reason_code = ACCEPTED_OTHER_JOB` trong cùng transaction.
