# Học máy trong UIT Career Hub

Hai mô hình học máy được huấn luyện offline bằng Python, xuất ra JSON và chạy trực tiếp trong backend Java
(không cần thêm server). Gemini chỉ viết lời giải thích; điểm số và thứ tự do các mô hình này quyết định.

| Mô hình | Bài toán | Dùng ở đâu | File |
|---|---|---|---|
| Xếp hạng việc làm (AI3 v2) | Dự đoán khả năng sinh viên ứng tuyển một tin | Sinh viên › Việc làm › Phù hợp với bạn | `backend/src/main/resources/ml/job-ranker.json` |
| Cảnh báo sớm thực tập | Dự đoán kỳ thực tập kết thúc không tốt | UIT › Quản lý thực tập | `backend/src/main/resources/ml/internship-risk.json` |

## Chạy lại

```powershell
python -m venv ml\.venv
ml\.venv\Scripts\python -m pip install -r ml\requirements.txt
ml\.venv\Scripts\python ml\train_ranker.py
ml\.venv\Scripts\python ml\train_risk.py
```

Mỗi script: mô phỏng dữ liệu → chia train/validation/test → huấn luyện Logistic Regression và LightGBM → chọn
mô hình tốt hơn **trên tập validation** → báo cáo trên **tập test** → ghi mô hình, số liệu (`ml/reports/*.json`),
biểu đồ (`ml/reports/*.png`) và các ca đối chiếu cho test Java. Hạt giống ngẫu nhiên cố định nên chạy lại ra đúng số.

`MlParityTest` (Java) kiểm tra cùng một dữ liệu thô cho ra **cùng đặc trưng và cùng xác suất** ở Python và Java
(sai khác < 1e-9). Đổi đặc trưng ở `features.py` thì phải đổi `JobRankingFeatures` / `InternshipRiskFeatures`.

## Dữ liệu

Hệ thống chưa có đủ dữ liệu thật để huấn luyện, nên cả hai thí nghiệm dùng **dữ liệu mô phỏng** có quy luật ẩn
biết trước. Kết quả chứng minh mô hình học được những tín hiệu mà cách làm cũ bỏ qua; **không** khẳng định độ
chính xác trên người dùng thật.

- **Xếp hạng:** 1.600 sinh viên, 320 tin, 24.000 lượt hiển thị (mỗi sinh viên 15 tin có trùng ít nhất 1 kỹ năng).
  Quyết định ứng tuyển phụ thuộc kỹ năng, nhóm ngành khai báo, **sở thích thật chỉ lộ qua lịch sử ứng tuyển**,
  độ nổi tiếng của doanh nghiệp và độ mới của tin. Tỉ lệ ứng tuyển 22,8%.
- **Cảnh báo sớm:** 2.400 kỳ thực tập với hai biến ẩn "mức chăm chỉ" và "nhu cầu hỗ trợ" sinh ra nhật ký
  (số tuần nộp, trễ, bị yêu cầu sửa, độ dài 15–30 từ như dữ liệu demo thật, lặp nội dung, nêu khó khăn).
  Tỉ lệ kết thúc không tốt 24,8%.

Hệ thống đã bắt đầu ghi hành vi thật vào `job_interaction_events` (hiển thị, xem, bấm gợi ý; nhãn "ứng tuyển"
lấy từ `applications`). Khi đủ dữ liệu, chạy lại với `--data <file.csv>` để huấn luyện trên dữ liệu thật.

## Đặc trưng

**Xếp hạng (14):** tỉ lệ kỹ năng bắt buộc / nên có đã có, Jaccard kỹ năng, số kỹ năng của tin, đúng nhóm ngành,
có khai báo nhóm ngành, đúng loại cơ hội, có khai báo loại cơ hội, số ngày từ khi đăng, số ngày tới hạn,
ln(1 + số đơn vào doanh nghiệp trong 30 ngày), tỉ lệ đơn cũ cùng nhóm ngành, số kỹ năng của sinh viên, điểm công thức cũ.
Không dùng tên, giới tính, GPA, MSSV.

**Cảnh báo sớm (9):** tỉ lệ tuần đã nộp, tỉ lệ nộp trễ, tỉ lệ bị yêu cầu sửa, số từ trung bình, xu hướng độ dài,
mức lặp nội dung giữa hai tuần liền nhau (Jaccard), tỉ lệ tuần nêu khó khăn, số ngày chưa nộp, số lần kế hoạch bị
yêu cầu sửa. Cần ít nhất 2 tuần đã nộp mới chấm điểm.

## Kết quả (tập test)

### Xếp hạng việc làm (302 sinh viên)

| Cách xếp | NDCG@5 | NDCG@10 | Precision@5 |
|---|---|---|---|
| Ngẫu nhiên | 0,303 | 0,456 | 0,234 |
| Công thức cũ (50/20/20/10) | 0,614 | 0,715 | 0,459 |
| Logistic Regression **(đang dùng)** | **0,678** | **0,766** | 0,495 |
| LightGBM | 0,675 | 0,762 | **0,497** |

Bootstrap ghép cặp theo sinh viên (2.000 lần), chênh lệch NDCG@5:

| So sánh | Trung bình | Khoảng tin cậy 95% |
|---|---|---|
| Logistic Regression − công thức | +0,065 | [+0,041; +0,088] |
| LightGBM − công thức | +0,061 | [+0,037; +0,086] |
| LightGBM − Logistic Regression | −0,003 | [−0,017; +0,011] |

Học máy tốt hơn công thức có ý nghĩa thống kê. Hai mô hình học máy ngang nhau vì quy luật mô phỏng gần tuyến tính;
validation chọn Logistic Regression, đơn giản và dễ giải thích hơn.

Bỏ bớt đặc trưng (LightGBM, NDCG@5): đủ 0,675 · bỏ lịch sử 0,659 · bỏ độ nổi tiếng 0,662 · bỏ độ mới 0,670.

### Cảnh báo sớm (480 kỳ thực tập)

| Cách chấm | AUC | PR-AUC | Phát hiện trong 20% điểm cao nhất |
|---|---|---|---|
| Hiện tại: tỉ lệ nhật ký thiếu | 0,749 | 0,509 | 49,5% |
| Logistic Regression | **0,834** | **0,600** | 53,2% |
| LightGBM **(đang dùng)** | 0,821 | 0,583 | **54,1%** |

Validation chọn LightGBM (AUC 0,882 so với 0,871) dù trên test Logistic Regression nhỉnh hơn; giữ nguyên quy tắc
"chọn trên validation" để không làm đẹp kết quả bằng tập test. Ngưỡng lấy từ validation: **Nguy cơ cao** ≥ 0,564
(15% cao nhất), **Cần theo dõi** ≥ 0,279. Trên test, nhóm "Nguy cơ cao" đúng 64,2% và bắt được 38,7% ca xấu.

Hệ số Logistic Regression (đã chuẩn hóa) cho thấy nhật ký ngắn là tín hiệu mạnh nhất (−1,08), tiếp theo là nêu
khó khăn (+0,36), thiếu tuần (−0,33), bị yêu cầu sửa (+0,31), nộp trễ (+0,21).

## Giải thích từng dự đoán

- Logistic Regression: đóng góp của đặc trưng i là hệ_số_i × giá_trị_chuẩn_hóa_i.
- LightGBM: phương pháp Saabas, cộng thay đổi giá trị kỳ vọng tại mỗi nhánh rẽ trên đường đi của cây.

Cả hai cộng lại đúng bằng log-odds (có test). Giao diện chỉ hiện tối đa 3 lý do có đóng góp ≥ 0,1.

## Giới hạn

- Dữ liệu mô phỏng do nhóm tự đặt quy luật; mô hình tốt trên đó chưa chắc tốt với người dùng thật.
- Đặc trưng xếp hạng tính tại thời điểm xuất, không tái tạo đúng thời điểm sinh viên nhìn thấy tin.
- Cảnh báo sớm chỉ để ưu tiên theo dõi, không tự thay đổi hồ sơ hay chặn ai.
- Chưa có mô-đun tự nhận diện kỹ năng từ văn bản (cần dataset có giấy phép).

## Xếp hạng ứng viên cho doanh nghiệp (Đợt C)

Mô hình xếp hạng việc làm chấm một cặp (sinh viên, tin). Đọc theo chiều ngược lại, cùng mô hình đó xếp các sinh viên
đã ứng tuyển một tin (`APPLICANT_RANKER`, `GET /companies/me/jobs/{jobId}/applicant-ranking`):

- Đặc trưng giữ nguyên 14 cột, tính bằng cùng mã Java (`JobRankingFeatures`), nên không cần huấn luyện lại.
- Lịch sử ứng tuyển chỉ tính các hồ sơ gửi **trước** hồ sơ này, đúng như lúc sinh viên chọn tin.
- Ngày đăng, hạn nộp và độ phổ biến của doanh nghiệp giống nhau với mọi ứng viên của một tin, nên thứ tự do kỹ năng,
  nhóm ngành, loại cơ hội và lịch sử quyết định. Lý do hiện cho doanh nghiệp chỉ gồm các yếu tố đó.
- UIT tắt chức năng thì xếp theo công thức điểm kỹ năng và nhóm ngành.

Giới hạn: mô hình học sở thích của sinh viên (có chọn tin hay không), chưa học kết quả tuyển dụng. Điểm cao nghĩa là
hồ sơ khai báo hợp với tin, không phải "ứng viên giỏi hơn". Khi có đủ hồ sơ được nhận / không nhận thật, có thể huấn
luyện mô hình riêng với nhãn là kết quả tuyển dụng; đánh giá "Thứ tự này hợp lý?" của doanh nghiệp được lưu để đo việc đó.

## Trợ lý hỏi đáp về quy trình (Đợt D)

`HELP_ASSISTANT`, nút "Hỏi đáp" trên thanh trên cùng cho cả ba vai trò. Trợ lý chỉ trả lời từ tài liệu
`backend/src/main/resources/help/huong-dan.md` (23 mục, mỗi mục bắt đầu bằng `## `; UIT có thể sửa, hệ thống tự
tính lại vector của mục đã đổi). Cách làm (truy xuất rồi sinh câu trả lời, RAG):

1. Câu hỏi được chuyển thành vector embedding và so với vector của từng mục.
2. Nếu mục gần nhất có cosine dưới **0,686**, trợ lý trả lời "hướng dẫn chưa có thông tin" và **không gọi
   Gemini**, nên không bịa câu trả lời ngoài tài liệu.
3. Nếu không, 3 mục gần nhất được gửi cho Gemini; Gemini chỉ được trả lời từ các mục đó, nói rõ khi chúng không đủ,
   và trả về số mục đã dùng để giao diện hiện nguồn.

**Đánh giá** (`ml/evaluate_help.py`): Gemini viết 3 câu hỏi người dùng có thể hỏi cho mỗi mục (69 câu) và
30 câu hỏi tài liệu không trả lời được (học phí, điểm thi, chuyện ngoài lề...), lưu ở
`ml/datasets/help_questions_vi.jsonl`. Chia đôi: ngưỡng chọn theo F1 trên một nửa, kết quả trên nửa kia:

| Chỉ số (nửa test) | Giá trị |
|---|---|
| Mục đúng nằm ở vị trí 1 (Recall@1) | 0,771 |
| **Mục đúng nằm trong 3 mục gửi cho Gemini (Recall@3)** | **1,000** |
| Nhận ra câu hỏi trả lời được: precision / recall / F1 | 0,944 / 0,971 / 0,958 |
| Câu hỏi ngoài phạm vi bị từ chối ngay, không gọi Gemini | 86% |

Câu hỏi ngoài phạm vi lọt qua ngưỡng vẫn được Gemini trả lời là không có trong hướng dẫn. Giới hạn: câu hỏi do AI viết;
tài liệu hướng dẫn mô tả cách dùng hệ thống, chưa có quy chế thực tập chính thức của UIT.

## Dự báo số sinh viên có chỗ thực tập (Đợt D)

`PLACEMENT_FORECAST`, khung đầu trang Báo cáo tuyển dụng. Với mỗi sinh viên đã nộp hồ sơ trong 120 ngày mà chưa có
chỗ, mô hình cho xác suất có chỗ trước ngày UIT chọn. Báo cáo cộng các xác suất (cộng số đã có chỗ) thành số dự kiến,
khoảng 90% tính từ phương sai tổng các biến Bernoulli độc lập, và liệt kê 10 sinh viên khả năng thấp nhất để hỗ trợ trước.

- **12 đặc trưng** (`PlacementForecastFeatures`): số hồ sơ, còn đang xét, đã chuyển doanh nghiệp, đã phỏng vấn, có offer,
  không đạt, giai đoạn xa nhất, số tuần từ hồ sơ đầu, số tuần còn lại, GPA, số kỹ năng, có CV đã xác minh.
- **Dữ liệu** (`ml/train_forecast.py`): mô phỏng mùa tuyển 16 tuần (6.000 sinh viên, 0,330 có chỗ):
  mỗi sinh viên có "mức sẵn sàng" ẩn quyết định GPA, kỹ năng, tốc độ nộp hồ sơ và khả năng qua từng vòng; chụp lại
  tại một tuần ngẫu nhiên. Có `--data` để huấn luyện lại bằng mùa tuyển thật.
- **Chọn mô hình** theo Brier score trên validation (tổng xác suất cần xác suất đúng, không chỉ thứ tự): lightgbm.

| Tập test | AUC | Brier |
|---|---|---|
| "Đã có phỏng vấn thì có chỗ" | 0,666 | 0,297 |
| Logistic Regression | 0,898 | 0,120 |
| **LightGBM (đang dùng)** | **0,905** | **0,116** |

Kiểm tra cả nhóm: 200 nhóm 150 sinh viên lấy từ tập test, khoảng 90% chứa đúng số thật
**94%** số lần, sai số trung bình **2,102%** số sinh viên.

Giới hạn: quy luật mô phỏng do nhóm đặt nên số liệu trên chỉ chứng minh cách làm, chưa phải độ chính xác với dữ liệu
UIT; khoảng tin cậy giả định các sinh viên độc lập (thực tế cùng cạnh tranh một số vị trí). Kết quả chỉ dùng để lập kế
hoạch hỗ trợ, không đánh giá sinh viên.

## Gợi ý giờ phỏng vấn (Đợt D)

`INTERVIEW_SLOTS`, hàng nút "Giờ trống gợi ý" trong form mời phỏng vấn của doanh nghiệp. Đây là **quy tắc**, không
phải AI: ngày thường trong 10 ngày làm việc tới, các mốc 9:30, 14:30, 10:30, 15:30, 8:30, 13:30, 16:30 (ưu tiên theo
thứ tự này), cách hiện tại ít nhất 20 giờ, tối đa 2 mốc mỗi ngày, 6 mốc tất cả. Mốc bị bỏ nếu cách buổi phỏng vấn đang
hiệu lực của ứng viên (ở bất kỳ doanh nghiệp nào) dưới 2 giờ, hoặc của chính doanh nghiệp dưới 1 giờ. Chỉ so thời gian
đã đặt, không cho doanh nghiệp biết ứng viên đang phỏng vấn ở đâu. Bấm một mốc chỉ điền vào form, chưa đặt lịch.

Giới hạn: hệ thống chưa biết lịch học của sinh viên và thời lượng buổi phỏng vấn (mặc định coi mỗi buổi chiếm khoảng
1 giờ).

## Kiểm tra loại tài liệu khi xác minh (Đợt D)

`DOCUMENT_CHECK`, khung "Kiểm tra tài liệu tự động" ở màn hình Xác minh tài liệu (thay dòng cố định "Cần đối chiếu nội
dung PDF thủ công"). PDF được đọc trên máy chủ bằng PDFBox, rồi một mô hình **Logistic Regression đa lớp** trong backend
đoán loại: CV, bảng điểm, giấy xác nhận sinh viên, hay tài liệu khác. Kèm theo: tệp có họ tên sinh viên không, bảng
điểm/giấy xác nhận có MSSV không. Không gửi gì cho dịch vụ AI, không lưu nội dung.

- **Dữ liệu** (`ml/train_documents.py`): chưa có bộ tài liệu thật có giấy phép, nên Gemini viết 30 tài liệu mỗi loại với
  tên và mã số hư cấu (`ml/datasets/documents_synthetic_vi.jsonl`). Chia 60/20/20 theo từng loại
  (72/24/24).
- **Đặc trưng**: có/không có từng từ (chữ thường, `\w+`), 400 từ chọn bằng chi-squared trên tập train.
- **Chọn mô hình**: C theo macro-F1 trên validation; hòa thì lấy log-loss thấp hơn để xác suất dùng được (C = 10.0).
- **Tin cậy**: loại đoán khác loại khai và xác suất ≥ 60% thì báo "không khớp", dưới 60% thì báo "chưa chắc".
- Java chạy cùng mô hình; `DocumentClassifierParityTest` so xác suất với Python đến 1e-9.

| Tập test (24 tài liệu) | Độ chính xác | Macro F1 |
|---|---|---|
| Từ khóa | 0,625 | 0,604 |
| **Logistic Regression (đang dùng)** | **0,958** | **0,958** |

Giới hạn: tài liệu do AI viết sạch hơn bản scan thật; tập test nhỏ (6 tài liệu mỗi loại) nên con số chỉ để tham khảo;
PDF dạng ảnh scan không có chữ để đọc. Khi chưa bật R2, tệp được lưu trong Postgres (bảng `stored_objects`, tối đa 4 MB mỗi tệp)
nên chức năng vẫn đọc được tệp sinh viên tải lên.

## Góp ý nhật ký tuần cho sinh viên (Đợt D)

`LOG_FEEDBACK`, nút "Nhờ AI góp ý" dưới form nhật ký tuần của sinh viên (giống AI1 với kế hoạch). Gemini đọc bản nháp
đang có trong form (chưa cần lưu), so với vị trí, mục tiêu trong kế hoạch và nhật ký tuần trước đã nộp, rồi chỉ ra
phần còn chung chung, kết quả chưa đo được, nội dung lặp tuần trước, khó khăn chưa nói đã thử gì, kế hoạch chưa cụ thể.
Tối đa 5 góp ý, mỗi góp ý gắn với một mục của nhật ký. Không sửa nhật ký, không chấm điểm; dữ liệu cá nhân được che.

## Phát hiện tin tuyển dụng trùng lặp (Đợt D)

`DUPLICATE_JOBS`, nút "Tìm tin tương tự" khi UIT duyệt tin. So vector embedding của tin đang duyệt với tin đã gửi của
**mọi** doanh nghiệp trong 12 tháng; trùng khi cosine ≥ ngưỡng. Quy tắc trùng từ (Jaccard) ở phần duyệt tin chỉ so trong
cùng doanh nghiệp và chỉ bắt được bản chép gần nguyên văn.

**Chọn ngưỡng** (`ml/calibrate_duplicates.py`): Gemini viết lại 80 tin tổng hợp thành bản "đăng lại" (đổi tiêu đề, đảo
câu, dùng từ khác; lưu ở `ml/datasets/job_reposts_vi.jsonl`). Cặp dương là (tin gốc, bản đăng lại); cặp âm là hai tin
khác nhau, kể cả cùng nhóm ngành. Chia theo tin gốc thành hai nửa; ngưỡng chọn theo F1 trên nửa validation.

| Tập test (13.167 cặp, 42 bản đăng lại) | Precision | Recall | F1 |
|---|---|---|---|
| Trùng từ, Jaccard ≥ 0,8 (quy tắc cũ) | 1,000 | 0,190 | 0,320 |
| **Embedding, cosine ≥ 0,943 (đang dùng)** | **0,902** | **0,881** | **0,892** |

Trung vị cosine của bản đăng lại là 0,958, còn 99% cặp tin khác nhau cùng nhóm ngành
dưới 0,931: hai nhóm gần nhau nên ngưỡng cao, chấp nhận bỏ sót vài bản viết lại nhiều.

Giới hạn: bản đăng lại do AI viết, chưa phải dữ liệu thật; mỗi lần gọi chỉ tính thêm tối đa 60 vector mới.

## Nhận xét báo cáo học kỳ (Đợt E)

`REPORT_NARRATIVE`, nút "Nhận xét bằng AI" dưới các ô số liệu của trang Báo cáo (UIT). Máy chủ tính số liệu theo bộ lọc
đang chọn: tổng hồ sơ, theo trạng thái, theo khoa, 8 doanh nghiệp nhiều hồ sơ nhất, theo loại cơ hội, số hồ sơ chờ
doanh nghiệp quá 14 ngày và chờ UIT duyệt quá 3 ngày. Gemini chỉ nhận các con số này (không có tên, MSSV, không có nội
dung ô tìm kiếm) và viết một câu chính, 3-5 nhận xét có số liệu, tối đa 3 điểm đáng lo và 3 việc nên làm. Prompt yêu cầu
không bịa số; dưới 10 hồ sơ thì phải nói rõ số liệu còn ít. Kết quả lưu đệm theo bộ lọc nên xem lại cùng bộ lọc không tốn lượt.

## Khoảng trống kỹ năng (Đợt E)

`SKILL_GAP`, khối "Khoảng trống kỹ năng" trên trang Báo cáo, theo khoa và khoá đang chọn trong bộ lọc. Chỉ là thống kê
trên máy chủ, không có mô hình và không gọi Gemini:

- tỉ lệ cần = số tin (đang tuyển, hoặc gửi duyệt trong 180 ngày và không bị từ chối) gắn kỹ năng ÷ tổng số tin đó;
- tỉ lệ có = số sinh viên đang học có kỹ năng ÷ số sinh viên **đã khai báo ít nhất một kỹ năng** (hồ sơ trống không nói
  lên điều gì nên không tính vào mẫu số);
- khoảng trống = tỉ lệ cần − tỉ lệ có. Trang hiện 8 kỹ năng thiếu nhất, các kỹ năng chưa sinh viên nào có, và các kỹ
  năng sinh viên đã có nhiều (có nhiều hơn mức tin cần từ 15 điểm phần trăm).

Dưới 20 sinh viên khai báo kỹ năng thì trang ghi rõ tỉ lệ còn dao động. Kết quả phụ thuộc vào việc sinh viên tự khai báo
kỹ năng, nên đây là tín hiệu để Phòng và khoa xem xét, không phải đánh giá năng lực.

## Trợ lý viết tin cho doanh nghiệp (Đợt E)

`JOB_DRAFT_REVIEW`, khối "Kiểm tra trước khi gửi UIT" trong form tạo/sửa tin của doanh nghiệp. "Kiểm tra nhanh" chạy
đúng bộ quy tắc UIT dùng khi duyệt (`JobPostChecks`: thiếu kỹ năng, mô tả ngắn, liên hệ ngoài hệ thống, thu phí, hứa
hẹn bất thường, gần trùng tin cũ...) nên doanh nghiệp sửa trước, bớt bị trả về. "AI góp ý & viết lại" gửi thêm nội dung
tin (đã che email, số điện thoại) cho Gemini để nhận tối đa 5 điểm nên sửa và bản viết lại phần mô tả, yêu cầu. Prompt
cấm thêm phụ cấp, công nghệ hay quyền lợi tin không nói tới, cấm yêu cầu phân biệt hoặc thu phí. Bản gợi ý chỉ điền vào
form khi doanh nghiệp bấm "Dùng bản gợi ý"; doanh nghiệp vẫn tự sửa và gửi.

## Gợi ý câu hỏi phỏng vấn (Đợt E)

`INTERVIEW_QUESTIONS`, nút "Gợi ý câu hỏi" trong chi tiết ứng viên của doanh nghiệp (khi đang sàng lọc hoặc đã mời phỏng
vấn). Máy chủ tính kỹ năng khớp và còn thiếu bằng cùng công thức với xếp hạng ứng viên, rồi gửi Gemini mô tả, yêu cầu
của tin (đã che liên hệ) và ba danh sách kỹ năng: khớp, còn thiếu, kỹ năng khác sinh viên có. Không gửi họ tên, MSSV hay
liên hệ của sinh viên. Kết quả gồm tối đa 3 điểm nên tập trung và 6-8 câu hỏi, mỗi câu có loại (kỹ thuật, kinh nghiệm,
cách làm việc), kỹ năng liên quan và "câu trả lời tốt nên có gì". Prompt cấm hỏi tuổi, giới tính, hôn nhân, tôn giáo,
quê quán, sức khoẻ; với kỹ năng còn thiếu thì hỏi mức độ đã biết, không bắt bẻ.

## Phát hiện nhật ký giống nhau (Đợt E)

`LOG_SIMILARITY`, thẻ "Nhật ký có nội dung gần giống" trong màn hình giám sát thực tập của UIT, dưới thẻ cảnh báo sớm.
Máy chủ lấy bản nộp hiện tại (tóm tắt công việc và kết quả) của mọi nhật ký đã nộp, chuyển chữ thường, bỏ dấu câu
(giữ dấu tiếng Việt vì nó phân biệt từ), cắt thành các cụm 3 từ liên tiếp rồi so hai nhật ký bằng tỉ lệ cụm chung
(Jaccard). Cặp từ 60% trở lên được báo, kèm loại: giống nhật ký của sinh viên khác, hoặc giống tuần trước của chính
sinh viên đó. Nhật ký dưới 12 từ bị bỏ qua vì quá ngắn để phân biệt với câu thường gặp; cụm xuất hiện trong hơn 40
nhật ký coi là câu mẫu và không dùng để tìm cặp, nhờ đó không phải so mọi cặp. Chỉ là quy tắc, không gọi Gemini; kết
quả là lý do để đọc lại hai nhật ký, không phải kết luận sao chép.

## Kỹ năng trùng trong danh mục (Đợt E)

`SKILL_DUPLICATES`, khung "Kỹ năng có thể bị trùng" ở tab Kỹ năng của trang quản lý danh mục (UIT). Hai cách so:
cách viết (bỏ dấu, hoa thường, khoảng trắng, dấu câu và đuôi "js": "ReactJS" = "React.js" = "react") và nghĩa
(cosine giữa embedding tên kỹ năng ≥ 0,93, ví dụ "Machine Learning" và "Học máy"). Embedding dùng lại bảng
`text_embeddings` loại `SKILL` mà gợi ý kỹ năng đã lưu, chỉ tính thêm phần còn thiếu (giới hạn mỗi lần). Khi Gemini
tắt, lỗi hoặc hết lượt vẫn trả các cặp theo cách viết. Kỹ năng được dùng nhiều hơn (tin + sinh viên) được gợi ý giữ;
UIT bấm "Xem" để lọc bảng tới kỹ năng còn lại rồi tự ngừng hoạt động nó. Hệ thống không tự gộp hay sửa dữ liệu.

## Soạn lời nhắn từ chối (Đợt E)

`REJECTION_NOTE`, nút "Soạn lời nhắn" trong hộp thoại "không phù hợp" của doanh nghiệp (từ chối khi sàng lọc hoặc
sau phỏng vấn). Máy chủ gửi Gemini vị trí, giai đoạn, kỹ năng khớp và kỹ năng tin cần mà sinh viên chưa khai báo
(cùng cách tính với gợi ý câu hỏi phỏng vấn) và lý do doanh nghiệp đã gõ trong ô (đã che email, số điện thoại).
Không gửi họ tên, MSSV hay liên hệ của sinh viên. Kết quả là lời nhắn 3-5 câu (cảm ơn, nói rõ chưa phù hợp, 1-2 điểm
cụ thể nên bổ sung, động viên) và tối đa 3 gợi ý học thêm. Prompt cấm chê bai, so sánh với ứng viên khác, hứa tuyển
sau và nhắc thông tin cá nhân. Doanh nghiệp bấm "Dùng lời nhắn này" để đưa vào ô lý do, sửa rồi tự gửi.

## Hồ sơ dễ bị doanh nghiệp bỏ quên (Đợt E)

`STALLED_APPLICATIONS`, khung "Hồ sơ dễ bị doanh nghiệp bỏ quên" trong trang báo cáo của UIT. Câu hỏi: hồ sơ đang chờ
doanh nghiệp (đã chuyển hoặc đã mở nhưng chưa quyết định) có còn nằm yên sau 14 ngày nữa không? UIT dùng xác suất để
biết nên nhắc doanh nghiệp nào trước. Báo cáo cũ chỉ đếm hồ sơ "chờ quá 14 ngày".

Chín đặc trưng (`StalledApplicationFeatures`): số ngày đã chờ, doanh nghiệp đã mở hồ sơ chưa, số hồ sơ doanh nghiệp đang
tồn, số hồ sơ được chuyển cho doanh nghiệp trong 180 ngày qua, trung vị số ngày doanh nghiệp trả lời, tỉ lệ hồ sơ phải chờ
quá 14 ngày, số ngày từ lần cuối doanh nghiệp thao tác, số ngày đến hạn tin, số vị trí. Doanh nghiệp có dưới 3 hồ sơ
trước đó dùng giá trị mặc định của lúc huấn luyện.

Dữ liệu thật chưa đủ nên `ml/train_stalled.py` mô phỏng: mỗi doanh nghiệp có độ "nhanh nhạy" ẩn; thời gian trả lời theo
phân phối log-normal (càng chờ lâu càng dễ bị bỏ quên), có xác suất không bao giờ trả lời; UIT chỉ thấy bằng chứng nhiễu
qua lịch sử. Nhãn là thời gian chờ vượt thêm 14 ngày. Huấn luyện hồi quy logistic và LightGBM, chọn theo Brier trên tập
kiểm định; ngưỡng HIGH là 20% xác suất cao nhất, MEDIUM là 30% kế tiếp.

| Trên tập kiểm tra (mô phỏng) | AUC | Brier |
|---|---|---|
| Quy tắc "đã chờ quá 14 ngày" | 0,657 | 0,352 |
| Hồi quy logistic | 0,765 | 0,198 |
| LightGBM (được chọn) | 0,771 | 0,194 |

Nhóm HIGH chiếm khoảng 19% hồ sơ, 83% trong đó thật sự bị để thêm 14 ngày. Một điều mô hình học được: doanh nghiệp
thường trả lời trong vài ngày mà im lặng 25 ngày thì dễ đã quên hồ sơ hơn doanh nghiệp vốn luôn mất vài tuần
(`StalledApplicationsParityTest` giữ hành vi này). Khi có dữ liệu thật: `python ml/train_stalled.py --data <csv>`.

## Tóm tắt đánh giá cuối kỳ thực tập (Đợt C)

`EVALUATION_SUMMARY`, nút "Tóm tắt bằng AI" dưới phần Phiếu đánh giá trong màn hình Quản lý kỳ thực tập của UIT.
Gemini đọc phiếu của doanh nghiệp (4 điểm 1-5, có đề xuất hay không, điểm mạnh, cần cải thiện), phản hồi của sinh viên
nếu có, và tối đa 20 tuần nhật ký đã nộp (mỗi phần cắt còn 300 ký tự). Kết quả gồm tóm tắt, tối đa 4 điểm mạnh và 4 điểm
cần cải thiện, **mức thống nhất** giữa phiếu doanh nghiệp, tự đánh giá và nhật ký (thống nhất / khác vài điểm / mâu
thuẫn, kèm căn cứ), và tối đa 3 việc UIT nên kiểm tra thêm. Họ tên, MSSV, email của sinh viên và người hướng dẫn được
che trước khi gửi; kết quả không ghi vào hồ sơ và AI không chấm điểm học phần.

## Gợi ý sinh viên hoàn thiện hồ sơ (Đợt C)

`PROFILE_TIPS`, hiện trong phần Kỹ năng ở trang Hồ sơ & CV. Đây là **phân tích phản thực (counterfactual)** trên mô
hình xếp hạng đang chạy, không cần huấn luyện thêm:

1. Tập tin quan tâm: các tin sinh viên đã xem, bấm từ gợi ý hoặc ứng tuyển trong 90 ngày (tối đa 30 tin). Chưa có thì
   dùng tin đang tuyển trong nhóm ngành quan tâm, rồi đến mọi tin đang tuyển.
2. Ứng viên: mọi kỹ năng các tin đó cần mà sinh viên chưa khai.
3. Với mỗi kỹ năng, mô hình chấm lại từng tin khi hồ sơ có thêm kỹ năng đó. `gainPoints` = mức phù hợp tăng trung bình
   (thang 0-100); `newMatches` = số tin đang tuyển từ "không gợi ý" thành "được gợi ý".
4. Hiện tối đa 5 kỹ năng, xếp theo `gainPoints`. Bấm "Thêm" chỉ đưa vào ô chọn; sinh viên vẫn tự bấm lưu.

Giới hạn: mô hình đo mức hồ sơ khớp tin, không đo sinh viên có thật sự biết kỹ năng; giao diện nhắc chỉ thêm kỹ năng
mình có. Tập tin quan tâm nhỏ (vài tin) thì gợi ý dao động nhiều.

## Hỗ trợ UIT duyệt tin tuyển dụng (Đợt C)

Hai lớp, cả hai chỉ tư vấn; UIT vẫn tự phê duyệt, yêu cầu sửa hoặc từ chối:

1. **Quy tắc** (`JobPostChecks`, luôn chạy, không gọi AI, hiện ngay khi mở tin):

   | Mã | Mức | Khi nào |
   |---|---|---|
   | `PAYMENT_REQUEST` | Cao | Có cụm "đặt cọc", "nộp phí", "chuyển khoản", "phí hồ sơ/đào tạo"... (so trên chữ bỏ dấu) |
   | `TOO_GOOD_TO_BE_TRUE` | Cao | "việc nhẹ lương cao", "thu nhập khủng", "kiếm tiền online", "đa cấp"... |
   | `DEADLINE_PASSED` | Cao | Hạn nộp đã qua |
   | `OUTSIDE_CONTACT` | Vừa | Email, số điện thoại, Zalo/Telegram/Facebook trong nội dung |
   | `SHORT_DESCRIPTION`, `SHORT_REQUIREMENTS` | Vừa | Mô tả dưới 200 ký tự, yêu cầu dưới 80 ký tự |
   | `MISSING_SKILLS`, `DEADLINE_SOON`, `MANY_POSITIONS` | Vừa | Chưa gắn kỹ năng; hạn dưới 7 ngày; trên 30 vị trí |
   | `MISSING_CATEGORY`, `MISSING_BENEFITS`, `DEADLINE_FAR` | Thấp | Thiếu nhóm ngành; thiếu quyền lợi; hạn quá 6 tháng |
   | `NEAR_DUPLICATE` | Thấp | Từ trùng (Jaccard) ≥ 80% với một tin khác của cùng doanh nghiệp |

2. **Gemini đọc tin** (`JOB_MODERATION`, khi UIT bấm "Nhờ AI đọc tin"): mức rủi ro LOW/MEDIUM/HIGH, tối đa 6 vấn đề
   (mô tả chung chung, dấu hiệu lừa đảo, không khớp nội dung, yêu cầu phân biệt, mâu thuẫn, thiếu thông tin) kèm trích
   dẫn, và tối đa 3 câu hỏi có thể gửi doanh nghiệp. Email và số điện thoại được che trước khi gửi (quy tắc đã báo).

Giới hạn: bảng tin chưa có cột lương nên chưa kiểm tra "lương bất thường" bằng số; quy tắc từ khóa có thể báo nhầm
(ví dụ "không thu phí") và bỏ sót cách viết khác, vì vậy chỉ là gợi ý để UIT đọc kỹ hơn.

## Hỗ trợ UIT duyệt hồ sơ sinh viên (Đợt C)

`PROFILE_REVIEW`, hiện trong màn hình Duyệt hồ sơ sinh viên. **CV không rời máy chủ:** file PDF được tải từ kho lưu trữ
vào bộ nhớ, PDFBox đọc lớp chữ (tối đa 10 trang), so với hồ sơ rồi bỏ đi; không gửi cho Gemini hay dịch vụ nào khác
và không lưu nội dung CV. Vì không gọi AI bên ngoài nên chức năng này không có hạn mức lượt.

| Nhóm | Kiểm tra |
|---|---|
| Hồ sơ | Tình trạng học tập khác "đang học" (cao); chưa khai kỹ năng; thiếu GPA, số điện thoại |
| Tài liệu | Không kèm CV (cao); CV chưa được xác minh; không kèm bảng điểm |
| So với tin | Kỹ năng bắt buộc của tin mà sinh viên chưa khai |
| Đọc CV | Không đọc được chữ (ảnh scan, tệp hỏng, có mật khẩu); CV không có họ tên (so không dấu, không phân biệt thứ tự) hoặc MSSV trong hồ sơ; kỹ năng đã khai mà CV không nhắc; kỹ năng có trong CV mà hồ sơ chưa khai |

Giới hạn: CV dạng ảnh scan không đọc được (cần OCR, chưa làm); so khớp kỹ năng theo tên trong danh mục nên cách viết
khác (ví dụ "SpringBoot") có thể bị bỏ sót.

## Hiểu văn bản tin tuyển dụng (Đợt B)

| Chức năng | Ai dùng | Cách làm |
|---|---|---|
| Gợi ý kỹ năng, nhóm ngành khi viết tin | Doanh nghiệp | Embedding Gemini (`gemini-embedding-2`, 768 chiều) + Logistic Regression chấm từng cặp (tin, nhãn) |
| Tìm việc theo nghĩa | Sinh viên | Embedding câu tìm kiếm so với embedding tin đang tuyển; tỉ lệ pha với điểm từ khóa chọn trên validation |

**Dữ liệu:** `ml/datasets/jobs_synthetic_vi.jsonl`, 253 tin tiếng Việt do Gemini sinh (`ml/generate_jobs.py`), 30 kỹ năng,
8 nhóm ngành. 53% số kỹ năng đúng được nhắc **gián tiếp** (không ghi đúng tên), để so cách hiểu nghĩa với cách khớp
từ khóa. Mỗi tin kèm một câu sinh viên có thể gõ để tìm. Chia 152 / 51 / 50 tin (train / validation / test).

**Đặc trưng của cặp (tin, nhãn) — 7:** độ giống ngữ nghĩa của cả tin và của tiêu đề với tên nhãn, có nhắc đúng tên,
tỉ lệ từ của nhãn xuất hiện, độ giống so với trung bình **bộ 30 nhãn tham chiếu**, tỉ lệ nhãn tham chiếu kém giống hơn,
và `label_z`: tin này giống nhãn hơn mức nhãn đó thường giống một tin bao nhiêu (z-score trên **40 tin tham chiếu**).
Hai bộ tham chiếu được lưu cùng mô hình, nên các đặc trưng có cùng ý nghĩa dù danh mục kỹ năng của UIT có 5 hay 50 mục,
và kỹ năng UIT thêm sau vẫn được gợi ý mà không phải huấn luyện lại.

**Vì sao thêm `label_z` (1/12/2026):** khi chạy thật, tin Backend chỉ nói Java vẫn được gợi ý Python 75%. Nguyên nhân:
vài nhãn chung (Java, Python, "Kiểm thử tự động", Node.js, Docker) giống **mọi** tin CNTT (cosine trung bình ~0,765 so với
~0,745 của Kotlin, Vue.js), nên đặc trưng so theo từng tin không đủ. `label_z` chuẩn hóa theo từng nhãn.

### Kết quả (tập test)

| Gợi ý kỹ năng | Precision | Recall | F1 | Bắt được kỹ năng nhắc gián tiếp |
|---|---|---|---|---|
| Khớp từ khóa (cách hiện tại) | 1,000 | 0,469 | 0,638 | 0% |
| Chỉ độ giống embedding | 0,567 | 0,559 | 0,563 | 28% |
| Logistic Regression 6 đặc trưng (bản trước) | 0,722 | 0,671 | 0,696 | 38% |
| **Logistic Regression 7 đặc trưng, thêm `label_z` (đang dùng)** | **0,752** | 0,636 | 0,689 | 32% |

Chọn bản mới vì F1 trên validation cao hơn (0,735 so với 0,701) và precision cao hơn: gợi ý sai các nhãn chung trên tập
test giảm hẳn ("Kiểm thử tự động" 9 → 0, Java 5 → 0). Đổi lại recall giảm nhẹ và vài nhãn hẹp (Vue.js, TypeScript,
Kubernetes) bị gợi ý sai thêm vài lần; F1 trên test gần như không đổi. Thử trên local với Gemini thật: tin Backend Java
không còn gợi ý Python, vẫn suy ra được Spring Boot (86%).

Thử thêm: không có hai đặc trưng tham chiếu F1 0,658 (gián tiếp 9%); LightGBM với cùng đặc trưng ngang Logistic
Regression (0,71), nên giữ mô hình đơn giản hơn.

| Đoán nhóm ngành (1 nhãn/tin) | Độ chính xác |
|---|---|
| Khớp từ khóa | 0,34 |
| **Độ giống embedding (validation chọn, đang dùng)** | **0,78** |
| Logistic Regression | 0,72 |

| Tìm theo nghĩa (50 câu, mỗi câu tìm đúng 1 tin trong 50) | Recall@1 | Recall@5 | MRR |
|---|---|---|---|
| Từ khóa (tỉ lệ từ của câu có trong tin) | 0,400 | 0,780 | 0,557 |
| **Embedding (validation chọn tỉ lệ pha = 1,0, đang dùng)** | **0,500** | **0,940** | **0,661** |

Lần chạy đầu chỉ đánh giá được 29/50 câu (MRR embedding 0,671, từ khóa 0,525) vì gói miễn phí giới hạn **1.000 lượt
embedding mỗi ngày** và đã dùng hết khi chuẩn bị dữ liệu. Bảng trên là lần chạy lại đủ 50 câu; mô hình đang dùng không
đổi. `ml/train_text.py` tiếp tục từ bộ nhớ đệm `ml/data/text-embeddings.json` nên chạy lại chỉ embedding phần còn thiếu.

### Giới hạn
- Dữ liệu do AI sinh, đa dạng hơn mẫu câu nhưng chưa phải tin thật.
- Câu tìm kiếm và nội dung tin được gửi tới Gemini; gói miễn phí cho Google dùng nội dung để cải thiện sản phẩm.
  Không gửi thông tin sinh viên.
- Gói miễn phí: 1.000 lượt embedding mỗi ngày cho cả project. Hệ thống lưu vector của tin (chỉ tính lại khi nội dung
  đổi) và nhớ câu tìm kiếm đã gặp, nhưng web public nhiều người dùng sẽ cần gói trả phí hoặc đặt hạn mức riêng.
- Gemini lỗi, tắt hoặc hết lượt thì giao diện quay về tìm theo từ khóa và chọn kỹ năng thủ công.

## Huấn luyện lại bằng dữ liệu thật

Backend xuất dữ liệu đã dùng trong hệ thống ra CSV, tính đặc trưng bằng **chính mã Java** mà mô hình đang chạy
(không lệch giữa lúc huấn luyện và lúc dùng):

```powershell
cd backend
$env:ML_EXPORT_DIR = "..\ml\data"
java -jar target\career-hub-api-0.0.1-SNAPSHOT.jar db:ml:export
cd ..
ml\.venv\Scripts\python ml\train_ranker.py --data ml\data\ranker.csv
anker.csv
ml\.venv\Scripts\python ml\train_risk.py --data ml\data\risk.csv
isk.csv
```

- `ranker.csv`: mỗi cặp (sinh viên, tin) từng được hiển thị trong "Phù hợp với bạn"; nhãn 1 nếu sinh viên ứng tuyển
  trong 14 ngày sau lần hiển thị đầu. Lịch sử ứng tuyển, độ nổi tiếng, độ mới tính tại thời điểm hiển thị; kỹ năng và
  mong muốn của sinh viên là giá trị hiện tại (hệ thống không lưu lịch sử các trường này).
- `risk.csv`: các kỳ thực tập đã hoàn thành có phiếu đánh giá của doanh nghiệp; nhãn 1 nếu điểm tổng ≤ 2 hoặc doanh
  nghiệp không khuyến nghị.
- `ml/data/` không được commit (dữ liệu thật). Mô hình mới chỉ thay file JSON trong `backend/src/main/resources/ml/`.

## Theo dõi chất lượng sau khi triển khai

Trang UIT › Trợ lý AI › Từng chức năng hiển thị cho mỗi chức năng: công tắc riêng, hạn mức riêng (chức năng Gemini),
số lượt gọi, tỉ lệ người dùng đánh giá hữu ích (nút 👍/👎 ở mọi kết quả AI), số liệu kiểm tra offline của mô hình
và với xếp hạng việc làm là tỉ lệ bấm và tỉ lệ ứng tuyển thực tế sau khi được gợi ý.

## Demo trên máy local

`ml/demo/risk-demo.sql` thêm 4 sinh viên thực tập với nhật ký tốt / trung bình / đáng lo / mới bắt đầu.
**Chỉ chạy trên database local:**

```powershell
Get-Content ml\demo\risk-demo.sql | docker exec -i uit-career-hub-postgres psql -U uit_user -d uit_career_hub_main
```
