# Dữ liệu demo cho 8 tính năng AI/ML trên bản public

Tài liệu này ghi lại dữ liệu demo đang có trên bản public (https://uit-career-hub-web-041204.vercel.app) để trình bày 8 tính năng AI/ML. Phần lớn dữ liệu đến từ seed; một số dòng được thêm tay ngày 09/12/2026 vì seed chưa đủ để tính năng hiện kết quả. Những dòng thêm tay **không** nằm trong file seed nào: tạo lại database sẽ mất chúng.

> Không chạy `db:demo:reset`, seed development hay `ml/demo/risk-demo.sql` trên production để "khôi phục" dữ liệu này.

## Tài khoản dùng để demo

| Vai trò | Tài khoản | Dùng cho |
|---|---|---|
| UIT | `admin.career@uit.edu.vn` | Báo cáo, giám sát thực tập, danh mục kỹ năng |
| Doanh nghiệp | `hr@mayxanh.demo` (Máy Xanh Data, demo) | Tin nháp, câu hỏi phỏng vấn, lời nhắn từ chối |

Mật khẩu không ghi trong repo (repo công khai). Các tài khoản seed/demo dùng chung một mật khẩu; tài khoản admin có mật khẩu riêng. Đổi lại mật khẩu trước khi hệ thống dùng thật.

## Từng tính năng

| Tính năng | Vai trò | Ở đâu | Dữ liệu |
|---|---|---|---|
| AI nhận xét số liệu báo cáo | UIT | Báo cáo tuyển dụng → "Nhận xét bằng AI" | Seed: 19 hồ sơ, 11 sinh viên, 5 placement |
| Khoảng trống kỹ năng | UIT | Báo cáo tuyển dụng | Seed: 15 tin, 9 sinh viên khai kỹ năng |
| Hồ sơ dễ bị doanh nghiệp bỏ quên | UIT | Báo cáo tuyển dụng | Seed: 6 hồ sơ chờ doanh nghiệp, 2 hồ sơ FPT chờ 124 ngày (91%) |
| Nhật ký có nội dung gần giống | UIT | Quản lý thực tập → chọn Dương Văn Lực hoặc Trịnh Gia Bảo | **Thêm tay**, xem bên dưới |
| Kỹ năng có thể bị trùng | UIT | Danh mục & kỹ năng → tab Kỹ năng → "Kiểm tra" | **Thêm tay**, xem bên dưới |
| Góp ý tin nháp | Doanh nghiệp | Tin tuyển dụng → Tạo tin → "AI góp ý & viết lại" | Không cần dữ liệu; nhập mô tả, yêu cầu rồi bấm Hủy |
| Gợi ý câu hỏi phỏng vấn | Doanh nghiệp | Ứng viên → "Xem" Lý Thanh Tùng → "Gợi ý câu hỏi" | Seed: hồ sơ đang sàng lọc |
| Soạn lời nhắn từ chối | Doanh nghiệp | Ứng viên → "Không phù hợp" → "Soạn lời nhắn" | Seed; bấm **Hủy** sau khi xem để không từ chối thật |

## Dữ liệu thêm tay

### Nhật ký giống nhau

Sinh viên DEMO-07 Dương Văn Lực (Sông Hàn Software, demo) có tuần 3 và tuần 5 đang ở trạng thái nháp. Hai tuần này được chuyển sang `SUBMITTED` với nội dung gần như chép nhật ký tuần 3 của DEMO-05 Trịnh Gia Bảo. Mỗi tuần có thêm một dòng `internship_weekly_log_submissions` và một dòng lịch sử `SUBMIT`, giống khi sinh viên tự nộp.

| Nhật ký | id |
|---|---|
| Lực, tuần 3 | `e984494f-d2fd-8edc-3d99-d3455ecb6fbf` |
| Lực, tuần 5 | `eed3c434-53bc-850a-cb66-74c9212ea15a` |

Kết quả (ngưỡng 60%):

| Độ giống | Cặp |
|---|---|
| 93% | Lực tuần 3 – Bảo tuần 3 |
| 78% | Lực tuần 5 – Bảo tuần 3 |
| 78% | Lực tuần 5 – Lực tuần 3 (cùng sinh viên) |

Ảnh hưởng phụ: hai nhật ký hiện "chờ doanh nghiệp xác nhận" trong tài khoản Sông Hàn Software, và cảnh báo sớm của Lực tính thêm hai tuần đã nộp.

### Kỹ năng trùng

Thêm ba kỹ năng đang hoạt động và gán ReactJS cho sinh viên DEMO-02 Hồ Ngọc Ánh:

| Kỹ năng thêm | slug | Trùng với | Loại |
|---|---|---|---|
| ReactJS | `react-js` | React | Cùng cách viết |
| NodeJS | `node-js` | Node.js | Cùng cách viết |
| Học máy | `hoc-may` | Machine Learning | Cùng nghĩa (94%, embedding) |

Ba kỹ năng này doanh nghiệp và sinh viên thật cũng chọn được khi chúng còn hoạt động.

## Gỡ dữ liệu thêm tay

- Kỹ năng: trong Danh mục & kỹ năng, bấm "Ngừng hoạt động" cho ReactJS, NodeJS, Học máy (ReactJS cần bỏ khỏi hồ sơ DEMO-02 trước nếu hệ thống chặn).
- Nhật ký: đưa hai id ở trên về `DRAFT` với `current_submission_no = 0`, xóa dòng `internship_weekly_log_submissions` và dòng lịch sử `SUBMIT` tương ứng. Sao lưu Neon branch trước khi xóa.
