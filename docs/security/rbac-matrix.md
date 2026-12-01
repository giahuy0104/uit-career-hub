# Ma trận phân quyền RBAC

Tài liệu này là nguồn đối chiếu quyền truy cập backend của UIT Career Hub trong phạm vi MVP một trường.

## Nguyên tắc bắt buộc

1. Mọi API nghiệp vụ dưới `/api/v1` yêu cầu Bearer access token, ngoại trừ đăng ký sinh viên, đăng nhập, làm mới phiên, đăng xuất và kích hoạt tài khoản doanh nghiệp theo contract xác thực.
2. Kiểm tra vai trò được thực hiện tại route trước khi parse payload hoặc gọi service.
3. `STUDENT` phải có `studentProfileId`; `COMPANY` phải có `companyId`. Đúng vai trò nhưng thiếu liên kết trả về `403 AUTH_CONTEXT_MISSING`.
4. Quyền sở hữu được kiểm tra lại trong service/repository. Tài nguyên thuộc sinh viên hoặc doanh nghiệp khác trả về `404` để không làm lộ sự tồn tại của bản ghi.
5. Mọi response `/api/v1` dùng `Cache-Control: private, no-store`. Helmet cung cấp các header bảo vệ trình duyệt cơ bản.
6. Sau khi kiểm tra JWT, mỗi request được bảo vệ phải đối chiếu user hiện tại trong database. User phải còn `ACTIVE`; role, `studentProfileId` và `companyId` phải khớp claim trong token.

## Quy ước phản hồi từ chối

| Trường hợp | HTTP | Mã lỗi |
|---|---:|---|
| Không có Bearer token | 401 | `AUTH_ACCESS_TOKEN_MISSING` |
| Token sai chữ ký, issuer, audience hoặc hết hạn | 401 | `AUTH_INVALID_ACCESS_TOKEN` |
| User không còn active, đổi role hoặc đổi liên kết sở hữu sau khi token được cấp | 401 | `AUTH_ACCESS_REVOKED` |
| Vai trò không được phép gọi endpoint | 403 | `AUTH_FORBIDDEN` |
| Đúng vai trò nhưng thiếu hồ sơ sinh viên/doanh nghiệp liên kết | 403 | `AUTH_CONTEXT_MISSING` |
| Truy cập tài nguyên thuộc chủ thể khác | 404 | mã `*_NOT_FOUND` tương ứng |

## Ma trận endpoint

| Phạm vi | Endpoint | STUDENT | UIT_ADMIN | COMPANY |
|---|---|:---:|:---:|:---:|
| Dùng chung | `GET /jobs`, `GET /jobs/{jobId}` | ✓ | ✓ | ✓ |
| Dùng chung | `/notifications`, unread count, read, read-all | ✓ | ✓ | ✓ |
| Sinh viên | `GET/PATCH /students/me`, danh sách/upload/download tài liệu, chọn CV mặc định | ✓ | — | — |
| Sinh viên | danh bạ đối tác `GET /companies`, `GET /companies/{id}` | ✓ | — | — |
| Sinh viên | `GET /students/me/dashboard` | ✓ | — | — |
| Sinh viên | `GET/PUT /students/me/job-preferences`, `GET /students/me/job-recommendations`, `POST .../ai-explanation` | ✓ | — | — |
| Dùng chung | `GET /taxonomy/options` | ✓ | — | ✓ |
| Sinh viên | `POST /students/me/job-events` | ✓ | — | — |
| UIT | `GET /uit/internship-supervision/risk` | — | ✓ | — |
| UIT | `PUT /uit/ai/features/{feature}` | — | ✓ | — |
| Doanh nghiệp | `POST /companies/me/jobs/tag-suggestions` | — | — | ✓ |
| Doanh nghiệp | `GET /companies/me/jobs/{jobId}/applicant-ranking` (chỉ tin của chính doanh nghiệp) | — | — | ✓ |
| Doanh nghiệp | `GET /companies/me/applications/{applicationId}/interview-slots` (chỉ hồ sơ gửi cho doanh nghiệp) | — | — | ✓ |
| Sinh viên | `POST /students/me/job-search` | ✓ | — | — |
| Sinh viên | `GET /students/me/profile-tips` | ✓ | — | — |
| Sinh viên | `POST /student/internships/{placementId}/weekly-logs/ai-feedback` (kỳ thực tập của chính mình) | ✓ | — | — |
| Dùng chung | `POST /ai/feedback` (chỉ kết quả AI mà chính người gọi được xem) | ✓ | ✓ | ✓ |
| Dùng chung | `POST /help/ask` (trợ lý hỏi đáp, chỉ từ tài liệu hướng dẫn) | ✓ | ✓ | ✓ |
| Sinh viên | `GET/POST /applications` và `GET /applications/{id}` | ✓ | — | — |
| Sinh viên | resubmit, withdraw, cancel interview, accept/decline offer | ✓ | — | — |
| Sinh viên | xem/gửi phiếu kỳ thực tập của chính mình `/applications/{id}/internship-evaluations` | ✓ | — | — |
| UIT | hàng đợi và quyết định duyệt tin `/uit/jobs/**` | — | ✓ | — |
| UIT | `GET /uit/jobs/{jobId}/checks`, `POST /uit/jobs/{jobId}/similar`, `POST /uit/jobs/{jobId}/ai-review` (chỉ tư vấn, không đổi trạng thái tin) | — | ✓ | — |
| UIT | `GET /uit/applications/{applicationId}/profile-review` (CV đọc trên máy chủ, không gửi AI) | — | ✓ | — |
| UIT | `GET /uit/student-documents/{documentId}/check` (đọc và phân loại trên máy chủ) | — | ✓ | — |
| UIT | `GET /uit/reports/placement-forecast` | — | ✓ | — |
| UIT | `POST /uit/placements/{placementId}/evaluation-summary` | — | ✓ | — |
| UIT | danh sách, tải xuống và xác minh tài liệu `/uit/student-documents/**` | — | ✓ | — |
| UIT | `GET /uit/dashboard` | — | ✓ | — |
| UIT | hàng đợi và quyết định hồ sơ `/uit/applications/**` | — | ✓ | — |
| UIT | mở bản chụp tài liệu trong đơn `/uit/applications/{id}/documents/{id}/download` | — | ✓ | — |
| UIT | xem và chuyển vòng đời thực tập `/uit/placements/**` | — | ✓ | — |
| UIT | quản lý đối tác và tài khoản tuyển dụng `/uit/companies/**` | — | ✓ | — |
| UIT | quản lý nhóm ngành/kỹ năng `/uit/taxonomy/**` | — | ✓ | — |
| UIT | xem và xuất báo cáo hồ sơ `/uit/reports/**` | — | ✓ | — |
| Doanh nghiệp | quản lý tin `/companies/me/jobs/**` | — | — | ✓ |
| Doanh nghiệp | `GET /companies/me/dashboard` | — | — | ✓ |
| Doanh nghiệp | xem/cập nhật hồ sơ `/companies/me/profile` | — | — | ✓ |
| Doanh nghiệp | danh sách và xử lý ứng viên `/companies/me/**` | — | — | ✓ |
| Doanh nghiệp | xem/gửi đánh giá placement thuộc đúng công ty `/companies/me/applications/{id}/internship-evaluations` | — | — | ✓ |
| Doanh nghiệp | mở tài liệu đơn đã được UIT chuyển và thuộc đúng công ty | — | — | ✓ |

Ký hiệu `—` nghĩa là middleware phải từ chối bằng `403`, không phụ thuộc payload gửi lên có hợp lệ hay không.

## Kiểm thử bảo vệ

- `backend/src/security/rbac-routes.test.ts`: kiểm tra HTTP thực tế cho toàn bộ endpoint giới hạn vai trò, token thiếu/sai, context thiếu, endpoint dùng chung và security headers.
- `backend/src/modules/dashboard/dashboard.integration.test.ts`: xác nhận số liệu thật được giới hạn đúng theo UIT, doanh nghiệp và sinh viên đăng nhập.
- `backend/src/middleware/auth.test.ts`: kiểm tra độc lập middleware role/context/ownership.
- `backend/src/modules/auth/auth.integration.test.ts`: xác nhận access token đã cấp bị từ chối ngay khi user chuyển sang `SUSPENDED`.
- `backend/src/modules/jobs/job.integration.test.ts`: xác nhận doanh nghiệp không đọc hoặc sửa tin của doanh nghiệp khác.
- `backend/src/modules/applications/application.integration.test.ts`: xác nhận sinh viên và doanh nghiệp không truy cập chéo hồ sơ, tài liệu hoặc đơn ứng tuyển.
- Cùng bộ application integration xác nhận lifecycle placement là UIT-only; phiếu hai phía chỉ mở sau `COMPLETED`, idempotent, không truy cập chéo công ty và không làm lộ nội dung phản hồi Student cho Company.
- `backend/src/modules/notifications/notification.integration.test.ts`: xác nhận người dùng chỉ đọc/cập nhật thông báo của mình.
- `backend/src/modules/companies/company.integration.test.ts`: xác nhận tạo đối tác, kích hoạt một lần, optimistic lock, phân quyền và quy tắc tạm ngưng/khôi phục tài khoản.
- `backend/src/modules/taxonomy/taxonomy.integration.test.ts`: xác nhận CRUD có audit/optimistic lock, UIT-only RBAC, chặn archive mục đang được job mở sử dụng và từ chối tham chiếu đã inactive.
- `backend/src/modules/reporting/reporting.integration.test.ts`: xác nhận bộ lọc/tổng hợp, CSV chống formula injection, cấu trúc XLSX, audit export và UIT-only RBAC.

## Rủi ro còn lại và giới hạn MVP

- Khóa/tạm ngưng tài khoản hoặc thay đổi role/liên kết sở hữu nay làm access token cũ bị từ chối ngay. Riêng logout chỉ thu hồi refresh token; access token cũ vẫn có thể dùng đến khi hết hạn tối đa 15 phút nếu user vẫn `ACTIVE`. Logout tức thì cần session version hoặc deny-list.
- Rate limit hiện tập trung vào đăng nhập, refresh và kích hoạt. Rate limit theo người dùng/IP cho API nghiệp vụ sẽ được bổ sung khi triển khai production.
- URL tải tài liệu đơn chỉ có hiệu lực ngắn hạn (mặc định 5 phút), không trả `storage_key` ra client và mỗi lần cấp URL đều được ghi audit. Doanh nghiệp chưa được UIT chuyển hồ sơ hoặc không sở hữu tin nhận `404`.
- Phân quyền chi tiết theo từng chức danh trong phòng UIT hoặc nhiều recruiter của doanh nghiệp chưa thuộc MVP; hiện các tài khoản cùng vai trò có cùng tập quyền trong phạm vi tổ chức của mình.

## Quyền đối với lịch phỏng vấn

- `STUDENT` được gọi `GET /students/me/interviews` và `POST /students/me/interviews/{id}/confirm`; repository luôn lọc theo `studentProfileId`.
- `COMPANY` được gọi `GET /companies/me/interviews`; truy vấn luôn lọc theo `companyId` của access token.
- Truy cập lịch của chủ thể khác trả `404`; các vai trò không đúng bị middleware trả `403`.
